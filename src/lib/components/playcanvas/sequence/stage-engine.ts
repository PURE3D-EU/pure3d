import type {
	Asset,
	BoundingBox,
	Entity,
	GSplatComponent,
	Material,
	MeshInstance,
	Plane,
	Texture,
	Vec3
} from 'playcanvas';
import { configureAuthoringDraco } from '../authoring/draco-decoder';
import type { ViewportSolar } from '../authoring/solar';
import type { EvaluatedInstance, SequencePoint } from './sequence-model';
import { makeStageAsset, resolvedStageUrl } from './stage-assets';
import { createStageIbl } from './stage-ibl';
import { createStageLights } from './stage-lights';
import { createExposureProbes, snapshotSunTriangles } from './stage-sun-exposure';
import { createStageSunGuides } from './stage-sun-guides';
import { PRESENTATION_ASPECT } from './stage-types';
import type {
	StageAsset,
	StageAssetInfo,
	StageCamera,
	StageProjectedMarker,
	StageProps,
	StageTool
} from './stage-types';

type Slot = {
	key: string;
	entity: Entity;
	release?: () => void;
	render?: ReturnType<typeof makeStageAsset>;
	bounds?: BoundingBox;
	metrics?: string;
	zone?: { key: string; release?: () => void; failed?: boolean };
};
type Load = {
	asset: Asset;
	result: Promise<Asset>;
	cancel: () => void;
	users: number;
};
type Projected = {
	story: StageProjectedMarker[];
	markers: StageProjectedMarker[];
	tapes: StageProjectedMarker[];
	sun: StageProjectedMarker[];
};
type Status = { loading: number; failed: { id: string; label: string }[] };

function tuple(v: Vec3): SequencePoint {
	return [v.x, v.y, v.z];
}

export async function createStage(
	canvas: HTMLCanvasElement,
	host: HTMLElement,
	signal: AbortSignal,
	showStatus: (status: Status) => void,
	showHint: (hint: string) => void,
	project: (points: Projected) => void,
	fatal: (message: string) => void
) {
	const pc = await import('playcanvas');
	signal.throwIfAborted();
	configureAuthoringDraco(pc);
	const app = new pc.Application(canvas, {
		graphicsDeviceOptions: { alpha: true, antialias: true }
	});
	const lifecycle = new AbortController();
	const listeners = { signal: lifecycle.signal };
	let disposed = false;
	app.setCanvasFillMode(pc.FILLMODE_NONE);
	app.setCanvasResolution(pc.RESOLUTION_AUTO);
	app.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
	app.scene.gsplat.enableIds = true;

	const camera = new pc.Entity('Sequence camera');
	camera.addComponent('camera', { toneMapping: pc.TONEMAP_ACES, fov: 45 });
	app.root.addChild(camera);
	const optics = camera.camera!;
	// Environment lighting must not replace the authored solid/gradient backdrop.
	optics.layers = optics.layers.filter((layer) => layer !== pc.LAYERID_SKYBOX);
	const target = new pc.Vec3();
	const light = new pc.Entity('Sequence key light');
	light.addComponent('light', {
		type: 'directional',
		shadowResolution: 2048,
		shadowType: pc.SHADOW_PCF3,
		shadowBias: 0.05,
		normalOffsetBias: 0.01,
		shadowIntensity: 0.68
	});
	app.root.addChild(light);
	const keyLight = light.light!;
	const keyDirection = new pc.Vec3();
	const keyRotation = new pc.Quat();
	const solarShadowBounds = new pc.BoundingBox();
	const shadowMin = new pc.Vec3();
	const shadowMax = new pc.Vec3();
	const sunGuides = createStageSunGuides(pc, app);
	const exposureProbes = createExposureProbes(pc, app);
	let guideSolar: ViewportSolar | undefined;
	let exposureSnapshot: { key: string; triangles: Float32Array } | undefined;
	const authoredLights = createStageLights(pc, app);
	let iblError = false;
	const authoredIbl = createStageIbl(
		pc,
		app,
		(url, filename) => getLoad(resolvedStageUrl(url), 'texture', 'Environment lighting', filename),
		(failed) => {
			iblError = failed;
			status();
		}
	);
	const ground = new pc.Entity('Ground at Y=0 metres');
	const groundMaterial = new pc.StandardMaterial();
	let floorFade: Texture | undefined;
	groundMaterial.useLighting = false;
	groundMaterial.diffuse = pc.Color.BLACK;
	groundMaterial.update();
	ground.addComponent('render', { type: 'plane', material: groundMaterial });
	app.root.addChild(ground);
	// Multiplication leaves the existing neutral ground unchanged outside the actual shadow.
	const shadowMaterial = new pc.StandardMaterial();
	shadowMaterial.shadowCatcher = true;
	shadowMaterial.blendType = pc.BLEND_MULTIPLICATIVE;
	shadowMaterial.depthWrite = false;
	// Offset in depth-buffer units; a tiny world-space lift flickers on large scenes.
	shadowMaterial.depthBias = -4;
	shadowMaterial.slopeDepthBias = -1;
	shadowMaterial.update();
	const shadowGround = new pc.Entity('Sun study shadow receiver');
	shadowGround.addComponent('render', {
		type: 'plane',
		material: shadowMaterial,
		castShadows: false,
		receiveShadows: true
	});
	shadowGround.enabled = false;
	for (const mesh of shadowGround.render!.meshInstances) mesh.pick = false;
	app.root.addChild(shadowGround);
	function makeFloorFade() {
		const size = 64;
		const texture = new pc.Texture(app.graphicsDevice, {
			name: 'Scene floor edge fade',
			width: size,
			height: size,
			format: pc.PIXELFORMAT_RGBA8,
			addressU: pc.ADDRESS_CLAMP_TO_EDGE,
			addressV: pc.ADDRESS_CLAMP_TO_EDGE
		});
		const data = texture.lock();
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				const u = (2 * x) / (size - 1) - 1;
				const v = (2 * y) / (size - 1) - 1;
				const pixel = 4 * (y * size + x);
				data[pixel] = data[pixel + 1] = data[pixel + 2] = 255;
				data[pixel + 3] = Math.round(Math.max(0, 1 - u * u - v * v) * 255);
			}
		}
		texture.unlock();
		return texture;
	}
	const world = app.scene.layers.getLayerById(pc.LAYERID_WORLD)!;
	const sortModes = [world.opaqueSortMode, world.transparentSortMode] as const;
	const sortDepth = new WeakMap<MeshInstance, number>();
	world.customCalculateSortValues = (
		meshes: MeshInstance[],
		_count: number,
		position: Vec3,
		forward: Vec3
	) => {
		for (const mesh of meshes) {
			const { x, y, z } = mesh.aabb.center;
			sortDepth.set(
				mesh,
				(x - position.x) * forward.x + (y - position.y) * forward.y + (z - position.z) * forward.z
			);
		}
	};
	world.customSortCallback = (a: MeshInstance, b: MeshInstance) => {
		const transparent = (a.material?.blendType ?? pc.BLEND_NONE) !== pc.BLEND_NONE;
		const depth = (sortDepth.get(a) ?? 0) - (sortDepth.get(b) ?? 0);
		return a.drawOrder - b.drawOrder || (transparent ? -depth : depth) || a.id - b.id;
	};
	for (const mesh of ground.render!.meshInstances) mesh.drawOrder = -1;
	const picker = new pc.Picker(app, 1, 1, true);
	const makeLayer = (name: string) => pc.Gizmo.createLayer(app, name);
	const gizmos = {
		move: new pc.TranslateGizmo(optics, makeLayer('Sequence move')),
		rotate: new pc.RotateGizmo(optics, makeLayer('Sequence rotate')),
		scale: new pc.ScaleGizmo(optics, makeLayer('Sequence scale'))
	};
	gizmos.rotate.coordSpace = 'local';
	gizmos.scale.lowerBoundScale = new pc.Vec3(0.000001, 0.000001, 0.000001);
	for (const gizmo of Object.values(gizmos)) {
		gizmo.mouseButtons[1] = gizmo.mouseButtons[2] = false;
	}

	const loads = new Map<string, Load>();
	const slots = new Map<string, Slot>();
	const owners = new WeakMap<MeshInstance | GSplatComponent, string>();
	const loading = new Set<string>();
	const failures = new Map<string, string>();
	let props: StageProps | undefined;
	let byId = new Map<string, EvaluatedInstance>();
	let radius = 1;
	let autoFrame = true;
	let oriented = false;
	let initialFit = true;
	let sceneKey = '';
	let pauseAutoOrbit = false;
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	let lastCamera = '';
	let lastEnvironment = '';
	let lastLens: number | undefined;
	let section: Plane | undefined;
	let lastSection = '';
	let lastProjected = '';
	let lastStatus = '';
	let lastTool: StageTool | undefined;
	let lastSelection: string | null | undefined;
	let lastPickRequest = '';
	let attached: Entity | undefined;
	let gizmoDrag: { id: string; pose: string } | null = null;
	let cameraDrag: {
		id: number;
		x: number;
		y: number;
		startX: number;
		startY: number;
		moved: boolean;
		touch: boolean;
		second?: { id: number; x: number; y: number };
	} | null = null;
	let picking: { revision: number; focus: boolean } | undefined;
	let canFocus = false;
	let pickRevision = 0;
	let first: { id: string; pose: string; world: Vec3; source: Vec3 } | null = null;
	const measurementNumber = new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 4 });

	function sourceScale(instance: EvaluatedInstance) {
		const resolverScale = props?.assets[instance.id]?.metresPerUnit;
		return instance.calibrated || (instance.sourceUnits && instance.sourceUnits !== 'unknown')
			? instance.metresPerUnit
			: (resolverScale ?? instance.metresPerUnit);
	}

	function inspectionFor(id: string) {
		const objects = props?.frame.inspection?.objects;
		return objects && Object.hasOwn(objects, id) ? objects[id] : undefined;
	}

	function status() {
		const value = {
			loading: loading.size,
			failed: [
				...Array.from(failures, ([id, label]) => ({ id, label })),
				...(iblError ? [{ id: 'environment:ibl', label: 'environment lighting' }] : []),
				...Array.from(slots).flatMap(([id, slot]) =>
					slot.zone?.failed
						? [{ id: `${id}:zone`, label: `${byId.get(id)?.label ?? 'Model'} overlay` }]
						: []
				)
			]
		};
		const key = JSON.stringify(value);
		if (key !== lastStatus) {
			lastStatus = key;
			showStatus(value);
		}
	}

	function captureCamera(): StageCamera {
		return {
			position: tuple(camera.getPosition()),
			target: tuple(target),
			fov: optics.fov,
			...(oriented ? { up: tuple(camera.up) } : {})
		};
	}

	function clipPlanes() {
		const clip = props?.frame.visual?.clip;
		if (clip) {
			optics.nearClip = clip.near;
			optics.farClip = clip.far;
			return;
		}
		const distance = camera.getPosition().distance(target);
		optics.nearClip = Math.max(0.000001, distance * 0.0002);
		optics.farClip = Math.max(distance + radius * 20, distance * 4, optics.nearClip * 10);
	}

	function fitShadowDistance(bounds = worldBounds()) {
		const authored = props?.frame.visual?.lights?.some((light) => light.type !== 'point' && light.castShadows);
		if (!authored) return;
		const direction = camera.forward;
		const end = bounds
			? bounds.center.clone().sub(camera.getPosition()).dot(direction) +
				Math.abs(direction.x) * bounds.halfExtents.x +
				Math.abs(direction.y) * bounds.halfExtents.y +
				Math.abs(direction.z) * bounds.halfExtents.z
			: camera.getPosition().distance(target) + radius;
		authoredLights.setShadowDistance(
			Math.min(optics.farClip, Math.max(optics.nearClip * 1.01, end * 1.05))
		);
	}

	function reportCamera() {
		props?.oncamera?.({ ...captureCamera(), up: tuple(camera.up) });
	}

	function applyCamera(view: StageCamera) {
		const position = new pc.Vec3(...view.position);
		const look = new pc.Vec3(...view.target);
		if (!Number.isFinite(position.distance(look)) || position.distance(look) < 0.000001) return;
		const direction = look.clone().sub(position).normalize();
		const fallback = Math.abs(direction.y) > 0.99999 ? pc.Vec3.BACK : pc.Vec3.UP;
		const up = view.up && new pc.Vec3(...view.up).normalize();
		oriented = !!up && up.lengthSq() > 0.000001 && Math.abs(up.dot(direction)) < 0.99999;
		target.copy(look);
		camera.setPosition(position);
		camera.lookAt(target, oriented ? up! : fallback);
		optics.fov = Math.max(1, Math.min(150, view.fov ?? 45));
		authoredLights.updateYaw(Math.atan2(-direction.x, -direction.z));
		clipPlanes();
		fitShadowDistance();
		reportCamera();
	}
	applyCamera({ position: [3, 2, 4], target: [0, 0, 0] });

	function worldBounds(id?: string | null) {
		let bounds: BoundingBox | undefined;
		for (const [objectId, slot] of slots) {
			if (!slot.render || (id ? objectId !== id : !slot.entity.enabled)) continue;
			const box = gizmoDrag?.id === objectId ? slot.render.worldBounds() : slot.bounds;
			if (!box) continue;
			if (bounds) bounds.add(box);
			else bounds = box.clone();
		}
		return bounds;
	}

	function frameView(id?: string | null, followBounds = false) {
		const bounds = worldBounds(id);
		if (!bounds) return;
		const size = Math.max(0.00001, bounds.halfExtents.length());
		const halfFov = Math.atan(
			Math.tan((optics.fov * Math.PI) / 360) *
				Math.min(
					1,
					props?.presentation
						? PRESENTATION_ASPECT
						: canvas.clientWidth / Math.max(1, canvas.clientHeight)
				)
		);
		const length = (size * 1.15) / Math.max(0.001, Math.sin(halfFov));
		const position = new pc.Vec3(1, 0.6, 1.5).normalize().mulScalar(length).add(bounds.center);
		autoFrame = followBounds;
		if (optics.projection === pc.PROJECTION_ORTHOGRAPHIC)
			optics.orthoHeight = (size * 1.15) / Math.min(1, Math.max(0.01, optics.aspectRatio));
		if (followBounds && position.equals(camera.getPosition()) && bounds.center.equals(target))
			return;
		applyCamera({ position: tuple(position), target: tuple(bounds.center), fov: optics.fov });
	}

	/** Keep the view basis, including roll, when fitting the projected bounds. */
	function fitToCamera(bounds: BoundingBox, opening: boolean) {
		const half = bounds.halfExtents;
		const extent = ({ x, y, z }: Vec3) =>
			Math.abs(x) * half.x + Math.abs(y) * half.y + Math.abs(z) * half.z;
		const aspect = props?.presentation
			? PRESENTATION_ASPECT
			: canvas.clientWidth / Math.max(1, canvas.clientHeight);
		const span = Math.max(extent(camera.right) / Math.max(0.01, aspect), extent(camera.up));
		const orthographic = optics.projection === pc.PROJECTION_ORTHOGRAPHIC;
		const depth = extent(camera.forward);
		// Preserve the imported fit-on-load composition. Manual fits leave room for handles
		// and include the nearest face, even when the object is deep or very narrow.
		const fit = span / Math.tan((optics.fov * Math.PI) / 360);
		const distance = orthographic
			? Math.max(camera.getPosition().distance(target), opening ? 0 : depth * 1.15)
			: opening
				? fit + depth / 2
				: Math.max(0.00001, fit * 1.15 + depth * 1.01);
		if (orthographic) optics.orthoHeight = Math.max(0.000001, span * 1.1);
		const position = bounds.center.clone().add(camera.forward.clone().mulScalar(-distance));
		applyCamera({ ...captureCamera(), position: tuple(position), target: tuple(bounds.center) });
	}

	function focusView(id?: string | null) {
		if (gizmoDrag) return;
		const editor = !props?.presentation && !props?.readonly;
		if (editor && id && !slots.get(id)?.entity.enabled) return;
		initialFit = false;
		pauseAutoOrbit = true;
		if (!editor) return frameView(id);
		const bounds = worldBounds(id);
		if (!bounds) return;
		autoFrame = false;
		fitToCamera(bounds, false);
	}

	function restoreCamera() {
		pauseAutoOrbit = false;
		if (lastLens !== undefined) optics.orthoHeight = lastLens;
		if (props?.frame.camera) {
			autoFrame = false;
			applyCamera(props.frame.camera);
			initialFit = true;
			refreshView();
		} else {
			optics.fov = 45;
			autoFrame = true;
			refreshView();
		}
	}

	function orbit(yaw: number, pitch: number, zoom = 1, mode: 'drag' | 'idle' | 'view' = 'drag') {
		const navigation = props?.frame.visual?.orbit;
		if (navigation?.enabled === false) return;
		autoFrame = false;
		if (mode !== 'idle') {
			initialFit = false;
			pauseAutoOrbit = true;
		}
		const offset = camera.getPosition().clone().sub(target);
		const rad = Math.PI / 180;
		const len = offset.length();
		const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
		const ortho = optics.projection === pc.PROJECTION_ORTHOGRAPHIC;
		const zoomed = clamp(
			len * zoom,
			navigation?.minDistance ?? 0.00001,
			navigation?.maxDistance ?? Math.max(radius * 1e4, len)
		);
		const distance = ortho ? len : zoomed;
		if (ortho && zoom !== 1)
			optics.orthoHeight = clamp(optics.orthoHeight * zoom, 0.000001, Math.max(1, radius * 1e4));
		let theta = mode === 'view' ? yaw : Math.atan2(offset.x, offset.z) + yaw;
		if (navigation?.minYaw !== undefined || navigation?.maxYaw !== undefined) {
			const midpoint = (((navigation.minYaw ?? -180) + (navigation.maxYaw ?? 180)) * rad) / 2;
			theta += Math.round((midpoint - theta) / (2 * Math.PI)) * 2 * Math.PI;
			theta = clamp(theta, (navigation.minYaw ?? -360) * rad, (navigation.maxYaw ?? 360) * rad);
		}
		const phi = clamp(
			mode === 'view' ? pitch : Math.acos(clamp(offset.y / len, -1, 1)) + pitch,
			Math.max(0.00001, (90 + (navigation?.minPitch ?? -89.5)) * rad),
			Math.min(Math.PI - 0.00001, (90 + (navigation?.maxPitch ?? 89.5)) * rad)
		);
		const p = new pc.Vec3(
			distance * Math.sin(phi) * Math.sin(theta),
			distance * Math.cos(phi),
			distance * Math.sin(phi) * Math.cos(theta)
		).add(target);
		const up = oriented && mode !== 'view'
			? new pc.Quat()
					.setFromDirections(camera.forward, target.clone().sub(p).normalize())
					.transformVector(camera.up)
			: undefined;
		applyCamera({ position: tuple(p), target: tuple(target), fov: optics.fov, up: up && tuple(up) });
	}

	function lookTowards(bearing: number, pitch: number) {
		if (!props || props.readonly || props.presentation || gizmoDrag) return;
		const rad = Math.PI / 180;
		orbit((props.frame.environment.north - bearing) * rad, (90 + pitch) * rad, 1, 'view');
	}

	function pan(dx: number, dy: number) {
		if (props?.frame.visual?.orbit?.enabled === false) return;
		autoFrame = false;
		initialFit = false;
		pauseAutoOrbit = true;
		const metresPerPixel =
			(2 *
				(optics.projection === pc.PROJECTION_ORTHOGRAPHIC
					? optics.orthoHeight
					: camera.getPosition().distance(target) * Math.tan((optics.fov * Math.PI) / 360))) /
			Math.max(1, canvas.clientHeight);
		const delta = camera.right
			.clone()
			.mulScalar(-dx)
			.add(camera.up.clone().mulScalar(dy))
			.mulScalar(metresPerPixel);
		const p = camera.getPosition().clone().add(delta);
		applyCamera({
			...captureCamera(),
			position: tuple(p),
			target: tuple(target.clone().add(delta))
		});
	}

	function removeLoad(key: string, entry: Load) {
		if (loads.get(key) !== entry || entry.users || entry.asset.loading) return;
		loads.delete(key);
		entry.asset.unload();
		app.assets.remove(entry.asset);
	}

	function getLoad(
		url: string,
		type: 'container' | 'gsplat' | 'texture',
		name: string,
		filename?: string
	) {
		const key = `${type}:${url}`;
		const cached = loads.get(key);
		if (cached) {
			cached.users += 1;
			return register(cached);
		}
		const asset = new pc.Asset(name, type, {
			url,
			filename: filename || new URL(url).pathname.split('/').pop() || name
		});
		let cancel = () => {};
		const result = new Promise<Asset>((resolve, reject) => {
			const clean = () => {
				handle.off();
				errorHandle.off();
				clearTimeout(timer);
			};
			const handle = asset.once('load', () => {
				clean();
				resolve(asset);
			});
			const errorHandle = asset.once('error', () => {
				clean();
				reject(new Error('The asset could not be loaded.'));
			});
			const timer = setTimeout(() => reject(new Error('Asset loading timed out.')), 90_000);
			cancel = () => {
				clean();
				reject(new DOMException('Cancelled', 'AbortError'));
			};
		});
		const entry = { asset, result, cancel, users: 1 };
		loads.set(key, entry);
		// If all placements leave while a network load is in flight, release it when the engine settles.
		asset.once('load', () => removeLoad(key, entry));
		asset.once('error', () => removeLoad(key, entry));
		app.assets.add(asset);
		app.assets.load(asset);
		return register(entry);

		function register(entry: Load) {
			return {
				result: entry.result,
				release: () => {
					entry.users -= 1;
					removeLoad(key, entry);
				}
			};
		}
	}

	function disposeSlot(id: string) {
		const slot = slots.get(id);
		if (!slot) return;
		slots.delete(id);
		loading.delete(id);
		failures.delete(id);
		if (attached === slot.entity) {
			gizmoDrag = null;
			for (const gizmo of Object.values(gizmos)) gizmo.detach();
			attached = undefined;
		}
		slot.render?.destroy();
		slot.entity.destroy();
		slot.zone?.release?.();
		slot.release?.();
		if (!disposed) props?.onasset?.(id, null);
	}

	function currentPose(id: string) {
		const instance = byId.get(id);
		const slot = slots.get(id);
		if (!instance || !slot?.render || !slot.entity.enabled || !props) return '';
		return `${props.frame.time}:${instance.animation?.clip}:${instance.animation?.time}:${slot.key}:${sourceScale(instance)}:${instance.position}:${instance.rotation}:${instance.scale}:${JSON.stringify(inspectionFor(id)?.clip)}`;
	}

	function applyAppearance(id: string) {
		const instance = byId.get(id);
		if (!instance) return;
		const visual = props?.frame.visual;
		const inspection = inspectionFor(id);
		const shader = visual?.shader;
		const material = inspection?.material ?? (shader === 'default' ? undefined : shader);
		const nativeMaterial =
			visual?.materials && Object.hasOwn(visual.materials, id) ? visual.materials[id] : undefined;
		const render = slots.get(id)?.render;
		const order =
			visual?.renderOrder && Object.hasOwn(visual.renderOrder, id) ? visual.renderOrder[id] : 0;
		if (render) {
			for (const mesh of render.meshInstances) mesh.drawOrder = order;
			render.setAppearance(
				instance.opacity,
				material ? { ...inspection, material } : inspection,
				visual?.section?.excluded?.includes(id) ? undefined : section,
				nativeMaterial ?? undefined,
				instance.tagState?.materialOverride ?? !!nativeMaterial
			);
		}
	}

	function syncZoneMap(id: string, slot: Slot, source?: StageAsset) {
		if (!slot.render || slot.render.splat) return;
		const options = source?.zoneMap;
		const key = options ? JSON.stringify(options) : '';
		if (key === (slot.zone?.key ?? '')) return;
		slot.render.selectZoneMap();
		slot.zone?.release?.();
		slot.zone = undefined;
		if (!options) return;
		const zone: NonNullable<Slot['zone']> = { key };
		slot.zone = zone;
		try {
			const url = resolvedStageUrl(options.url);
			const entry = getLoad(url, 'texture', `${source?.name ?? 'Model'} overlay`, options.filename);
			zone.release = entry.release;
			void entry.result
				.then(({ resource }) => {
					if (disposed || slots.get(id) !== slot || slot.zone !== zone) return;
					if (!(resource instanceof pc.Texture)) throw new Error('Unsupported overlay texture.');
					slot.render?.selectZoneMap(resource as Texture, options.luminanceMask);
					applyAppearance(id);
				})
				.catch(() => {
					if (disposed || slots.get(id) !== slot || slot.zone !== zone) return;
					zone.failed = true;
					status();
				});
		} catch {
			zone.failed = true;
		}
	}

	function applyInstance(id: string, instance: EvaluatedInstance) {
		const slot = slots.get(id);
		const render = slot?.render;
		if (!slot || !render) return;
		const source = props?.assets[id];
		render.selectVariant(source?.variant);
		syncZoneMap(id, slot, source);
		const units = sourceScale(instance);
		slot.entity.enabled = instance.visible && instance.opacity > 0;
		render.native.setLocalScale(units, units, units);
		if (gizmoDrag?.id === id && gizmoDrag.pose !== currentPose(id)) cancelDrag();
		if (gizmoDrag?.id !== id) {
			slot.entity.setLocalPosition(...instance.position);
			slot.entity.setLocalEulerAngles(...instance.rotation);
			slot.entity.setLocalScale(...instance.scale);
			const metrics = `${units}:${instance.position}:${instance.rotation}:${instance.scale}`;
			if (slot.metrics !== metrics) {
				slot.metrics = metrics;
				slot.bounds = render.worldBounds();
				const info: StageAssetInfo = {
					dimensionsMetres: render.dimensions(instance.scale, units),
					minimumY: slot.bounds.getMin().y,
					clips: render.clips,
					variantNames: render.variantNames
				};
				props?.onasset?.(id, info);
			}
		}
		applyAppearance(id);
		if (slot.entity.enabled) render.setAnimation(instance.animation);
	}

	function populate(instance: EvaluatedInstance, source: StageAsset, key: string, url: string) {
		const { id } = instance;
		const entity = new pc.Entity(instance.label);
		app.root.addChild(entity);
		const slot: Slot = { key, entity };
		slots.set(id, slot);
		loading.add(id);
		const entry = getLoad(
			url,
			source.kind === 'mesh' ? 'container' : 'gsplat',
			source.name,
			source.filename
		);
		slot.release = entry.release;
		void entry.result
			.then((asset) => {
				if (disposed || slots.get(id) !== slot) return;
				slot.render = makeStageAsset(pc, entity, source, asset);
				for (const mesh of slot.render.meshInstances) owners.set(mesh, id);
				if (slot.render.splat) owners.set(slot.render.splat, id);
				const current = byId.get(id);
				if (current) applyInstance(id, current);
			})
			.catch(() => {
				if (!disposed && slots.get(id) === slot) failures.set(id, source.name);
			})
			.finally(() => {
				if (disposed || slots.get(id) !== slot) return;
				loading.delete(id);
				refreshView();
				status();
			});
	}

	function clearPick() {
		pickRevision += 1;
		first = null;
		showHint('');
	}

	function cancelDrag() {
		if (!gizmoDrag) return;
		const { id } = gizmoDrag;
		gizmoDrag = null;
		for (const gizmo of Object.values(gizmos)) gizmo.detach();
		attached = undefined;
		const instance = byId.get(id);
		if (instance) applyInstance(id, instance);
	}

	function exposureGeometryKey() {
		return JSON.stringify([
			!!gizmoDrag,
			props?.frame.visual?.section,
			props?.frame.visual?.shader,
			props?.frame.inspection?.objects,
			props?.frame.instances.filter(({ visible }) => visible).map((instance) => [
				instance.id, slots.get(instance.id)?.key, sourceScale(instance),
				instance.position, instance.rotation, instance.scale, instance.opacity, instance.animation
			])
		]);
	}

	function invalidateSunGeometry() {
		if (!exposureSnapshot) return;
		exposureSnapshot = undefined;
		exposureProbes.sync(undefined);
		props?.onsungeometrychange?.();
	}

	function sunExposureGeometry() {
		if (!props || disposed || loading.size || gizmoDrag)
			throw new Error('Wait for the scene to finish loading or moving before analysing sunlight.');
		const { frame } = props;
		if (frame.visual?.section?.enabled || frame.inspection?.objects ||
			(frame.visual?.shader && frame.visual.shader !== 'default'))
			throw new Error('Switch off slices and diagnostic shading before analysing sunlight.');
		const key = exposureGeometryKey();
		if (key === exposureSnapshot?.key) return exposureSnapshot.triangles;
		const meshes: MeshInstance[] = [];
		for (const instance of frame.instances) {
			if (!instance.visible || instance.opacity === 0) continue;
			const render = slots.get(instance.id)?.render;
			if (!render)
				throw new Error('All visible models must be loaded before analysing sunlight.');
			if (render.splat || instance.opacity !== 1 || instance.animation)
				throw new Error('Hide splats and translucent models, and stop model animation before analysing sunlight.');
			meshes.push(...render.meshInstances);
		}
		const triangles = snapshotSunTriangles(pc, meshes);
		exposureSnapshot = { key, triangles };
		return triangles;
	}

	function refreshView() {
		const bounds = worldBounds();
		if (exposureSnapshot && exposureSnapshot.key !== exposureGeometryKey()) invalidateSunGeometry();
		exposureProbes.sync(exposureSnapshot ? props?.sunExposure : undefined, bounds?.halfExtents.length());
		const ibl = props?.frame.visual?.ibl;
		authoredIbl.sync(
			ibl &&
				[...slots.values()].some(
					({ entity, render }) =>
						entity.enabled &&
						render &&
						!render.splat &&
						(!ibl.legacyMappedMeshesOnly || render.hasReflectiveTextures())
				)
				? ibl
				: undefined
		);
		const settings = props?.frame.visual?.section;
		let coordinate: number | undefined;
		if (settings?.enabled && bounds)
			coordinate =
				bounds.getMin()[settings.axis] + bounds.halfExtents[settings.axis] * settings.position * 2;
		const key =
			coordinate === undefined
				? ''
				: `${settings!.axis}:${settings!.invert}:${coordinate}:${settings!.excluded}`;
		if (lastSection !== key) {
			lastSection = key;
			section = undefined;
			if (coordinate !== undefined && settings) {
				const normal = new pc.Vec3();
				const point = new pc.Vec3();
				normal[settings.axis] = settings.invert ? 1 : -1;
				point[settings.axis] = coordinate;
				section = new pc.Plane().setFromPointNormal(point, normal);
			}
			for (const id of slots.keys()) applyAppearance(id);
			clearPick();
		}
		const floor = props?.frame.visual?.floor;
		if (floor) {
			if (floor.autoSize && bounds) {
				const { x, z } = bounds.center;
				const size = 2 * Math.max(bounds.halfExtents.x, bounds.halfExtents.y, bounds.halfExtents.z);
				ground.setLocalPosition(x, bounds.getMin().y, z);
				ground.setLocalScale(size * 2, 1, size * 2);
			} else {
				ground.setLocalPosition(...floor.position);
				ground.setLocalScale(floor.radius * 2, 1, floor.radius * 2);
			}
		} else ground.setLocalPosition(0, 0, 0);
		guideSolar = undefined;
		const env = props?.frame.environment;
		if (props?.showSunGuides && props.frame.sunDirection && env?.sun && env.location && bounds) {
			guideSolar = { ...env.location, ...env.sun, heading: env.north };
			sunGuides.sync(guideSolar, bounds, ground.enabled ? ground.getLocalPosition().y : -Infinity);
		}
		shadowGround.enabled = !!bounds && !floor && ground.enabled && keyLight.castShadows;
		if (shadowGround.enabled && bounds) {
			const span = Math.max(0.00001, bounds.halfExtents.length());
			shadowGround.setLocalPosition(bounds.center.x, ground.getLocalPosition().y, bounds.center.z);
			shadowGround.setLocalScale(span * 16, 1, span * 16);
		}
		if (keyLight.castShadows && bounds) {
			// Fit casters and their projected ground footprint, not the current camera frustum.
			// Cap the footprint near sunrise/sunset to preserve useful shadow-map resolution.
			const span = Math.max(0.00001, bounds.halfExtents.length());
			const pad = span * 0.05;
			shadowMin.copy(bounds.getMin()).addScalar(-pad);
			shadowMax.copy(bounds.getMax()).addScalar(pad);
			const sun = props?.frame.sunDirection;
			if (sun && sun[1] > 0 && ground.enabled && (!floor || floor.receiveShadow)) {
				const y = ground.getLocalPosition().y;
				const reach = Math.min(span * 7, Math.max(0, bounds.getMax().y - y) / sun[1]);
				const x = -sun[0] * reach;
				const z = -sun[2] * reach;
				shadowMin.x += Math.min(0, x);
				shadowMin.y = Math.min(shadowMin.y, y - pad);
				shadowMin.z += Math.min(0, z);
				shadowMax.x += Math.max(0, x);
				shadowMax.z += Math.max(0, z);
			}
			solarShadowBounds.setMinMax(shadowMin, shadowMax);
			keyLight.shadowBounds = solarShadowBounds;
		}
		if (bounds) {
			radius = Math.max(
				0.00001,
				bounds.halfExtents.length(),
				Math.max(...tuple(bounds.getMin()).map(Math.abs)),
				Math.max(...tuple(bounds.getMax()).map(Math.abs))
			);
		}
		clipPlanes();
		fitShadowDistance(bounds);
		if (
			bounds &&
			initialFit &&
			!loading.size &&
			!props?.frame.activeStopId &&
			props?.frame.camera &&
			props.frame.visual?.orbit?.enabled &&
			props.frame.visual.orbit.fitOnLoad
		) {
			// Only the scene opening uses load-time extents; a captured step always keeps its pose.
			initialFit = false;
			fitToCamera(bounds, true);
		}
		if (autoFrame && !loading.size && !props?.frame.camera) frameView(null, !!props?.presentation);
		const selected = props?.selectedId ? slots.get(props.selectedId) : undefined;
		const tool = props?.tool;
		const gizmo =
			!props?.readonly &&
			!props?.surfacePick &&
			(tool === 'move' || tool === 'rotate' || tool === 'scale')
				? gizmos[tool]
				: null;
		const next = gizmo && selected?.render && selected.entity.enabled ? selected.entity : undefined;
		if (attached !== next) {
			gizmoDrag = null;
			for (const item of Object.values(gizmos)) item.detach();
			attached = next;
			if (next) gizmo?.attach([next]);
		}
	}

	function sync(next: StageProps) {
		if (disposed) return;
		if (next.presentation !== props?.presentation) {
			cameraDrag = null;
			optics.aspectRatioMode = next.presentation ? pc.ASPECT_MANUAL : pc.ASPECT_AUTO;
			if (next.presentation) optics.aspectRatio = PRESENTATION_ASPECT;
		}
		const key = next.frame.instances
			.map((instance) => `${instance.id}:${instance.asset.id}`)
			.join('|');
		if (
			sceneKey !== key ||
			props?.frame.visual?.orbit?.autoRotate !== next.frame.visual?.orbit?.autoRotate
		)
			pauseAutoOrbit = false;
		if (
			sceneKey !== key ||
			(!props?.frame.visual?.orbit?.fitOnLoad && next.frame.visual?.orbit?.fitOnLoad)
		) {
			initialFit = true;
			sceneKey = key;
		}
		const firstSync = !props;
		props = next;
		const visual = next.frame.visual;
		const customOrder =
			visual?.renderOrder && Object.values(visual.renderOrder).some((order) => order !== 0);
		world.opaqueSortMode = customOrder ? pc.SORTMODE_CUSTOM : sortModes[0];
		world.transparentSortMode = customOrder ? pc.SORTMODE_CUSTOM : sortModes[1];
		const height = visual?.orthographicHeight ?? undefined;
		if (lastLens !== height) {
			lastLens = height;
			optics.projection =
				lastLens === undefined ? pc.PROJECTION_PERSPECTIVE : pc.PROJECTION_ORTHOGRAPHIC;
			if (lastLens !== undefined) optics.orthoHeight = lastLens;
		}
		byId = new Map(next.frame.instances.map((instance) => [instance.id, instance]));
		const tool = next.readonly ? 'navigate' : (next.tool ?? 'select');
		const selection = next.readonly ? null : next.selectedId;
		const pickRequest =
			!next.readonly && next.surfacePick
				? JSON.stringify([next.surfacePick.id, next.surfacePick.instanceId])
				: '';
		if (lastTool !== tool || lastSelection !== selection || lastPickRequest !== pickRequest) {
			if (cameraDrag?.second) cameraDrag = null;
			cancelDrag();
			for (const gizmo of Object.values(gizmos)) gizmo.detach();
			attached = undefined;
			clearPick();
			lastTool = tool;
			lastSelection = selection;
			lastPickRequest = pickRequest;
		}
		const desired = new Map<string, { key: string; url: string; source: StageAsset }>();
		for (const instance of byId.values()) {
			const source = next.assets[instance.id];
			if (!source) continue;
			try {
				const url = resolvedStageUrl(source.url);
				desired.set(instance.id, {
					url,
					source,
					key: JSON.stringify([url, source.kind, source.filename, source.initialRotation])
				});
			} catch {
				failures.set(instance.id, source.name);
			}
		}
		for (const [id, slot] of slots) if (desired.get(id)?.key !== slot.key) disposeSlot(id);
		for (const id of failures.keys()) if (!byId.has(id)) failures.delete(id);
		for (const [id, { key, url, source }] of desired) {
			const instance = byId.get(id)!;
			if (slots.has(id)) applyInstance(id, instance);
			else {
				failures.delete(id);
				populate(instance, source, key, url);
			}
		}
		if (first && first.pose !== currentPose(first.id)) clearPick();
		const env = next.frame.environment;
		const envKey = JSON.stringify([
			env.background,
			env.ambient,
			env.keyIntensity,
			env.keyAzimuth,
			env.keyElevation,
			env.exposure,
			env.ground,
			env.north,
			visual?.backdrop?.style,
			visual?.toneMapping,
			visual?.floor,
			visual?.lights
		]);
		if (envKey !== lastEnvironment) {
			lastEnvironment = envKey;
			const sky = new pc.Color().fromString(env.background);
			optics.clearColor = visual?.backdrop?.edge ? new pc.Color(0, 0, 0, 0) : sky;
			optics.toneMapping = visual?.toneMapping === false ? pc.TONEMAP_LINEAR : pc.TONEMAP_ACES;
			const floor = visual?.floor;
			groundMaterial.useLighting = !!floor;
			groundMaterial.diffuse = floor ? new pc.Color().fromString(floor.colour) : pc.Color.BLACK;
			groundMaterial.gloss = 0;
			groundMaterial.emissive = floor
				? pc.Color.BLACK
				: sky.clone().lerp(sky, pc.Color.BLACK, 0.13);
			groundMaterial.opacity = floor?.opacity ?? 1;
			groundMaterial.opacityMap = floor ? (floorFade ??= makeFloorFade()) : null;
			groundMaterial.opacityMapChannel = 'a';
			groundMaterial.blendType = floor ? pc.BLEND_NORMAL : pc.BLEND_NONE;
			groundMaterial.depthWrite = !floor;
			ground.render!.receiveShadows = floor?.receiveShadow ?? false;
			ground.render!.castShadows = false;
			groundMaterial.update();
			ground.enabled = env.ground && groundMaterial.opacity > 0;
			app.scene.ambientLight = new pc.Color(env.ambient, env.ambient, env.ambient);
			app.scene.exposure = env.exposure;
			authoredLights.sync(visual?.lights);
		}
		// Native sunlight supplements an imported direct rig only when explicitly enabled.
		const sun = next.frame.sunDirection;
		light.enabled = sun ? sun[1] > 0 : visual?.lights === undefined;
		keyLight.castShadows = !!sun && sun[1] > 0 && env.keyIntensity > 0 && env.sun?.castShadows === true;
		if (light.enabled) {
			if (sun) keyDirection.set(...sun);
			else {
				const azimuth = ((env.keyAzimuth - env.north) * Math.PI) / 180;
				const elevation = (env.keyElevation * Math.PI) / 180;
				keyDirection.set(
					Math.sin(azimuth) * Math.cos(elevation),
					Math.sin(elevation),
					-Math.cos(azimuth) * Math.cos(elevation)
				);
			}
			keyLight.intensity = env.keyIntensity * (sun ? Math.max(0, keyDirection.y) : 1);
			light.setRotation(
				keyRotation.setFromDirections(pc.Vec3.DOWN, keyDirection.normalize().mulScalar(-1))
			);
		}
		const authored = next.frame.camera;
		const cameraKey = JSON.stringify([!!next.presentation, next.frame.activeStopId, authored]);
		if (cameraKey !== lastCamera) {
			lastCamera = cameraKey;
			if (authored) {
				autoFrame = false;
				applyCamera(authored);
			} else restoreCamera();
		}
		refreshView();
		if (firstSync) reportCamera();
		status();
	}

	const changedFields = { move: 'position', rotate: 'rotation', scale: 'scale' } as const;
	for (const mode of ['move', 'rotate', 'scale'] as const) {
		const gizmo = gizmos[mode];
		gizmo.on(pc.TransformGizmo.EVENT_TRANSFORMSTART, () => {
			invalidateSunGeometry();
			const id = props?.selectedId;
			if (id && !props?.readonly) gizmoDrag = { id, pose: currentPose(id) };
		});
		gizmo.on(pc.TransformGizmo.EVENT_TRANSFORMEND, () => {
			const drag = gizmoDrag;
			gizmoDrag = null;
			if (!drag || drag.pose !== currentPose(drag.id) || !attached) return;
			const value =
				mode === 'move'
					? attached.getLocalPosition()
					: mode === 'rotate'
						? attached.getLocalEulerAngles()
						: attached.getLocalScale();
			const field = changedFields[mode];
			const instance = byId.get(drag.id)!;
			const result = tuple(value).map((component, index) =>
				mode === 'rotate'
					? component + 360 * Math.round((instance.rotation[index] - component) / 360)
					: component
			) as SequencePoint;
			applyInstance(drag.id, instance);
			if (
				result.every(Number.isFinite) &&
				result.some((component, i) => Math.abs(component - instance[field][i]) > 1e-8)
			) {
				props?.ontransform?.(drag.id, { [field]: result });
			}
		});
	}

	async function pick(event: MouseEvent, focus = false) {
		if (!props || props.readonly || picking) return;
		const request = props.surfacePick;
		if (!request && lastTool === 'navigate') return;
		const calibration = !request && lastTool === 'calibrate';
		const id = calibration ? props.selectedId : request?.instanceId;
		const pose = calibration && id ? currentPose(id) : '';
		if (calibration && !pose) {
			showHint('Select a visible object before measuring.');
			return;
		}
		const rect = canvas.getBoundingClientRect();
		const x = ((event.clientX - rect.left) * app.graphicsDevice.width) / rect.width;
		const y = ((event.clientY - rect.top) * app.graphicsDevice.height) / rect.height;
		if (x < 0 || y < 0 || x >= app.graphicsDevice.width || y >= app.graphicsDevice.height) return;
		const candidates = new Map(
			(calibration || request
				? Array.from(slots).filter(
						([candidate, slot]) => (!id || id === candidate) && slot.entity.enabled && slot.render
					)
				: []
			).map(([candidate, slot]) => [
				candidate,
				{
					slot,
					pose: currentPose(candidate),
					inverse: slot.render!.native.getWorldTransform().clone().invert()
				}
			])
		);
		const revision = pickRevision;
		const time = props.frame.time;
		const pending = { revision, focus };
		picking = pending;
		try {
			picker.resize(app.graphicsDevice.width, app.graphicsDevice.height);
			// Blended display materials normally do not write depth. The picking pass must
			// still return the frontmost surface, independent of display blend order.
			const meshes = Array.from(slots.values()).flatMap(
				({ render }) => render?.meshInstances ?? []
			);
			const translucent = new Set(
				meshes
					.map((mesh) => mesh.material)
					.filter((material): material is Material => !!material && !material.depthWrite)
			);
			try {
				for (const material of translucent) material.depthWrite = true;
				picker.prepare(optics, app.scene, [world]);
			} finally {
				for (const material of translucent) material.depthWrite = false;
			}
			const [hits, point] = await Promise.all([
				picker.getSelectionAsync(x, y),
				calibration || request ? picker.getWorldPointAsync(x, y) : null
			]);
			if (disposed || revision !== pickRevision || props.readonly) return;
			const owner = hits[0] && owners.get(hits[0]);
			const candidate = owner ? candidates.get(owner) : undefined;
			if (request) {
				if (
					owner &&
					candidate &&
					candidate.slot === slots.get(owner) &&
					candidate.pose === currentPose(owner)
				) {
					if (candidate.slot.render?.splat) {
						showHint('Surface picks need a mesh. Gaussian splats have no mesh surface.');
						return;
					}
					if (point) {
						const local = tuple(candidate.inverse.transformPoint(point));
						if (local.every((value) => Number.isFinite(value) && Math.abs(value) <= 1e9)) {
							showHint('');
							props.onsurfacepick?.({ instanceId: owner, point: local, worldPoint: tuple(point) });
							return;
						}
					}
				}
				showHint(
					id ? 'Choose a visible surface of the requested model.' : 'Choose a visible mesh surface.'
				);
				return;
			}
			if (!calibration) {
				props.onselect?.(owner ?? null);
				if (pending.focus && owner) focusView(owner);
				return;
			}
			if (!id || pose !== currentPose(id)) {
				showHint('Pause the sequence before measuring.');
				return;
			}
			if (owner !== id || !point || !candidate || candidate.slot !== slots.get(owner)) {
				showHint('Choose a visible surface of the selected object.');
				return;
			}
			const source = candidate.inverse.transformPoint(point);
			if (!first || first.id !== id || first.pose !== pose) {
				first = { id, pose, world: point, source };
				showHint('Choose the second point on the same object.');
				return;
			}
			const sourceDistance = source.distance(first.source);
			const worldDistanceMetres = point.distance(first.world);
			if (
				!Number.isFinite(sourceDistance) ||
				sourceDistance <= 0 ||
				!Number.isFinite(worldDistanceMetres) ||
				worldDistanceMetres <= 0
			) {
				showHint('Choose two different points on the selected object.');
				return;
			}
			props.onmeasure?.({
				id,
				time,
				sourceDistance,
				worldDistanceMetres,
				sourcePoints: [tuple(first.source), tuple(source)],
				worldPoints: [tuple(first.world), tuple(point)]
			});
			first = null;
			showHint('Two points measured. Enter the known distance to calibrate.');
		} catch {
			if (!disposed && revision === pickRevision)
				showHint('Surface picking is unavailable. Use the object controls.');
		} finally {
			picking = undefined;
		}
	}

	canvas.addEventListener(
		'pointerdown',
		(event) => {
			canFocus = false;
			if (event.defaultPrevented || (event.button !== 0 && event.button !== 2)) return;
			const touch = event.pointerType === 'touch';
			if (cameraDrag) {
				if (
					touch &&
					cameraDrag.touch &&
					!cameraDrag.second &&
					!props?.presentation &&
					!props?.readonly &&
					!lastPickRequest &&
					(lastTool === 'select' || lastTool === 'navigate') &&
					props?.frame.visual?.orbit?.enabled !== false
				) {
					canvas.setPointerCapture(event.pointerId);
					cameraDrag.moved = true;
					cameraDrag.second = { id: event.pointerId, x: event.clientX, y: event.clientY };
				}
				return;
			}
			pauseAutoOrbit = true;
			canvas.focus({ preventScroll: true });
			canvas.setPointerCapture(event.pointerId);
			cameraDrag = {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				startX: event.clientX,
				startY: event.clientY,
				moved: false,
				touch
			};
		},
		listeners
	);
	canvas.addEventListener(
		'pointermove',
		(event) => {
			if (cameraDrag?.second) {
				const second = cameraDrag.second;
				if (event.pointerId !== cameraDrag.id && event.pointerId !== second.id) return;
				const point = event.pointerId === second.id ? second : cameraDrag;
				const other = point === second ? cameraDrag : second;
				const before = Math.hypot(point.x - other.x, point.y - other.y);
				// Moving one contact shifts the gesture centre by half its displacement.
				pan((event.clientX - point.x) / 2, (event.clientY - point.y) / 2);
				point.x = event.clientX;
				point.y = event.clientY;
				const after = Math.hypot(point.x - other.x, point.y - other.y);
				if (before > 4 && after > 4 && before !== after) orbit(0, 0, before / after);
				return;
			}
			if (cameraDrag?.id !== event.pointerId) return;
			const dx = event.clientX - cameraDrag.x;
			const dy = event.clientY - cameraDrag.y;
			cameraDrag.moved ||=
				Math.hypot(event.clientX - cameraDrag.startX, event.clientY - cameraDrag.startY) >= 5;
			// A slightly unsteady click should select the object without nudging the camera.
			if (!cameraDrag.moved && !props?.presentation && !props?.readonly) return;
			if (event.shiftKey || event.buttons === 2) pan(dx, dy);
			else if (lastTool !== 'calibrate' && (!lastPickRequest || cameraDrag.moved))
				orbit(-dx * 0.006, -dy * 0.006);
			cameraDrag.x = event.clientX;
			cameraDrag.y = event.clientY;
		},
		listeners
	);
	canvas.addEventListener(
		'pointerup',
		(event) => {
			if (cameraDrag?.second?.id === event.pointerId) {
				cameraDrag = null;
				return;
			}
			if (cameraDrag?.id !== event.pointerId) return;
			const drag = cameraDrag;
			cameraDrag = null;
			if (
				event.button === 0 &&
				!drag.moved &&
				Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5
			) {
				canFocus = lastTool === 'select' && !lastPickRequest;
				void pick(event);
			}
		},
		listeners
	);
	canvas.addEventListener(
		'dblclick',
		(event) => {
			if (
				!canFocus ||
				!props ||
				props.presentation ||
				props.readonly ||
				props.surfacePick ||
				lastTool !== 'select' ||
				props.frame.visual?.orbit?.enabled === false ||
				event.button !== 0 ||
				event.shiftKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.altKey
			)
				return;
			// The second pointer-up may still be reading back the GPU selection.
			if (picking?.revision === pickRevision) picking.focus = true;
			else void pick(event, true);
		},
		listeners
	);
	const cancelPointer = () => {
		cameraDrag = null;
		cancelDrag();
		refreshView();
	};
	canvas.addEventListener('pointercancel', cancelPointer, { ...listeners, capture: true });
	canvas.addEventListener('lostpointercapture', cancelPointer, listeners);
	canvas.addEventListener('contextmenu', (event) => event.preventDefault(), listeners);
	canvas.addEventListener(
		'wheel',
		(event) => {
			if (gizmoDrag || props?.frame.visual?.orbit?.enabled === false) return;
			event.preventDefault();
			orbit(0, 0, Math.exp(Math.max(-1, Math.min(1, event.deltaY * 0.001))));
		},
		{ ...listeners, passive: false }
	);

	function resizeAperture() {
		const { width, height } = host.getBoundingClientRect();
		app.resizeCanvas(Math.max(width, 1), Math.max(height, 1));
		if (width > 0 && height > 0 && initialFit) refreshView();
	}
	const resize = new ResizeObserver(resizeAperture);
	resize.observe(host);
	resizeAperture();
	let intersecting = true;
	const visible = new IntersectionObserver(([entry]) => {
		intersecting = entry.isIntersecting;
	});
	visible.observe(host);
	const gridMinor = new pc.Color(0.34, 0.38, 0.42, 0.45);
	const gridMajor = new pc.Color(0.22, 0.29, 0.34, 0.6);
	const northLine = new pc.Color(0.12, 0.49, 0.56);
	const marker = new pc.Color(1, 0.72, 0.25);
	const tapeColour = new pc.Color(1, 0.82, 0.27);
	const selectionOutline = new pc.Color(0.11, 0.7, 0.48);
	const edges = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];

	function anchorWorld(id: string, local: SequencePoint, includeHidden = false) {
		const slot = slots.get(id);
		return slot?.render && (includeHidden || slot.entity.enabled)
			? slot.render.native.getWorldTransform().transformPoint(new pc.Vec3(...local))
			: null;
	}

	function projectPoint(id: string, label: string, point: Vec3): StageProjectedMarker | null {
		const depth = point.clone().sub(camera.getPosition()).dot(camera.forward);
		if (depth < optics.nearClip || depth > optics.farClip) return null;
		const { width, height } = app.graphicsDevice.clientRect;
		const { x, y } = optics.worldToScreen(point);
		return x >= 0 && y >= 0 && x <= width && y <= height ? { id, label, x, y } : null;
	}

	function drawCross(point: Vec3, colour: InstanceType<typeof pc.Color>, size: number) {
		for (const direction of [pc.Vec3.RIGHT, pc.Vec3.UP, pc.Vec3.BACK]) {
			const arm = direction.clone().mulScalar(size);
			app.drawLine(point.clone().sub(arm), point.clone().add(arm), colour, false);
		}
	}

	function tapeLabel(instance: EvaluatedInstance, sceneDistance: number, sourceDistance: number) {
		const fmt = (value: number) => measurementNumber.format(value);
		const source = `${fmt(sourceDistance)} source units`;
		const scene = `${fmt(sceneDistance)} m`;
		if (instance.calibrated) return `${scene} (calibrated scale) · ${source}`;
		const unit = instance.sourceUnits;
		if (unit && unit !== 'unknown')
			return `${scene} (declared ${unit}, not calibrated) · ${source}`;
		if (props?.assets[instance.id]?.metresPerUnit !== undefined)
			return `${scene} (catalogue scale, not calibrated) · ${source}`;
		return `${source} · ${scene} in scene (assumed scale)`;
	}

	app.autoRender = false;
	app.on('update', (delta: number) => {
		app.renderNextFrame = intersecting && !document.hidden;
		if (!app.renderNextFrame || !props) return;
		const env = props.frame.environment;
		const visual = props.frame.visual;
		if (
			props.allowAutoOrbit &&
			!props.frame.activeStopId &&
			visual?.orbit?.autoRotate &&
			visual.orbit.enabled &&
			!pauseAutoOrbit &&
			!reducedMotion.matches &&
			!loading.size &&
			!cameraDrag &&
			!gizmoDrag &&
			!props.surfacePick &&
			(props.tool === 'select' || props.tool === 'navigate')
		)
			orbit(((10 * Math.PI) / 180) * Math.min(delta, 0.05), 0, 1, 'idle');
		if (gizmoDrag && (visual?.section?.enabled || visual?.floor?.autoSize || props.showSunGuides))
			refreshView();
		const distance = camera.getPosition().distance(target);
		const span = optics.projection === pc.PROJECTION_ORTHOGRAPHIC ? optics.orthoHeight : distance;
		const step = 2 * 10 ** Math.floor(Math.log10(Math.max(span / 12, 0.00001)));
		const extent = Math.max(
			optics.farClip,
			Math.abs(target.x) + 32 * step,
			Math.abs(target.z) + 32 * step
		);
		if (!visual?.floor) ground.setLocalScale(extent * 2, 1, extent * 2);
		const gridOpacity = visual?.gridOpacity ?? 1;
		if (env.grid && gridOpacity > 0) {
			const colour = visual?.gridColour && new pc.Color().fromString(visual.gridColour);
			const minor = colour ? colour.clone() : gridMinor;
			const major = colour ? colour.clone() : gridMajor;
			if (colour) {
				minor.a = gridOpacity * 0.38;
				major.a = gridOpacity * 0.65;
			}
			const height = step * 0.001;
			const ox = Math.round(target.x / step);
			const oz = Math.round(target.z / step);
			for (let i = -30; i <= 30; i++) {
				const x = (ox + i) * step;
				const z = (oz + i) * step;
				app.drawLine(
					new pc.Vec3(x, height, (oz - 30) * step),
					new pc.Vec3(x, height, (oz + 30) * step),
					(ox + i) % 5 === 0 ? major : minor
				);
				app.drawLine(
					new pc.Vec3((ox - 30) * step, height, z),
					new pc.Vec3((ox + 30) * step, height, z),
					(oz + i) % 5 === 0 ? major : minor
				);
			}
			const north = (env.north * Math.PI) / 180;
			app.drawLine(
				new pc.Vec3(0, height, 0),
				new pc.Vec3(-Math.sin(north) * step * 4, height, -Math.cos(north) * step * 4),
				visual?.gridColour ? major : northLine
			);
		}
		if (first) {
			drawCross(first.world, marker, distance * 0.008);
		}
		const draft = props.tapeStart;
		const draftPoint = draft && !props.readonly && anchorWorld(draft.instanceId, draft.point);
		if (draftPoint) {
			drawCross(draftPoint, tapeColour, distance * 0.008);
		}
		const selection = !props.readonly && props.selectedId ? slots.get(props.selectedId) : null;
		if (selection?.entity.enabled && selection.bounds) {
			if (gizmoDrag) selection.render?.refreshClip();
			const box = gizmoDrag ? selection.render!.worldBounds() : selection.bounds;
			const min = box.getMin();
			const max = box.getMax();
			const points = edges.map(
				(i) => new pc.Vec3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)
			);
			app.drawLines(points, selectionOutline);
		}
		const points: Projected = { story: [], markers: [], tapes: [], sun: [] };
		if (guideSolar && props.frame.sunDirection)
			sunGuides.draw(guideSolar, props.frame.sunDirection, projectPoint, points.sun);
		for (const story of props.frame.activeStory) {
			if (!story.anchor) continue;
			const p = projectPoint(story.id, story.label || story.title, new pc.Vec3(...story.anchor));
			if (p) points.story.push(p);
		}
		for (const marker of props.markers ?? []) {
			// Annotation visibility is resolved independently of the model geometry.
			const worldPoint = anchorWorld(marker.instanceId, marker.point, true);
			const render = slots.get(marker.instanceId)?.render;
			if (!worldPoint || render?.clipsPoint(worldPoint)) continue;
			const colour = marker.colour;
			const validColour = colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : undefined;
			let point = projectPoint(marker.id, marker.label, worldPoint);
			if (marker.stem && !render?.splat) {
				const a = anchorWorld(marker.instanceId, marker.stem.from, true);
				const b = anchorWorld(marker.instanceId, marker.stem.to, true);
				if (a && b) {
					const tip = projectPoint(marker.id, marker.label, b);
					if (tip) {
						app.drawLine(
							a,
							b,
							validColour ? new pc.Color().fromString(validColour) : northLine,
							false
						);
						point = tip;
					}
				}
			}
			if (!point) continue;
			point.colour = validColour;
			points.markers.push(point);
		}
		if (visual?.tape?.enabled) {
			const a = new pc.Vec3(...visual.tape.from);
			const b = new pc.Vec3(...visual.tape.to);
			app.drawLine(a, b, tapeColour, false);
			for (const [point, direction] of [
				[a, visual.tape.fromDirection],
				[b, visual.tape.toDirection]
			] as const) {
				if (direction)
					app.drawLine(
						point,
						point.clone().add(new pc.Vec3(...direction).mulScalar(span * 0.02)),
						tapeColour,
						false
					);
				else drawCross(point, tapeColour, span * 0.008);
			}
			const label = `${measurementNumber.format(a.distance(b))} m (authored scene tape)`;
			const position = projectPoint('scene-tape', label, new pc.Vec3().lerp(a, b, 0.5));
			if (position) points.tapes.push(position);
		}
		for (const [id, effect] of Object.entries(props.frame.inspection?.objects ?? {})) {
			const instance = byId.get(id);
			if (!instance || !effect.tape || slots.get(id)?.render?.splat) continue;
			const [from, to] = effect.tape;
			const a = anchorWorld(id, from);
			const b = anchorWorld(id, to);
			if (!a || !b) continue;
			app.drawLine(a, b, tapeColour, false);
			drawCross(a, tapeColour, distance * 0.008);
			drawCross(b, tapeColour, distance * 0.008);
			const label = tapeLabel(
				instance,
				a.distance(b),
				new pc.Vec3(...from).distance(new pc.Vec3(...to))
			);
			const position = projectPoint(id, label, new pc.Vec3().lerp(a, b, 0.5));
			if (position) points.tapes.push(position);
		}
		const key = JSON.stringify(points);
		if (key !== lastProjected) {
			lastProjected = key;
			project(points);
		}
	});

	function destroy() {
		if (disposed) return;
		disposed = true;
		authoredLights.destroy();
		authoredIbl.destroy();
		invalidateSunGeometry();
		exposureProbes.destroy();
		lifecycle.abort();
		resize.disconnect();
		visible.disconnect();
		gizmoDrag = null;
		for (const id of slots.keys()) disposeSlot(id);
		for (const entry of loads.values()) entry.cancel();
		loads.clear();
		picker.destroy();
		groundMaterial.destroy();
		shadowMaterial.destroy();
		floorFade?.destroy();
		app.destroy();
		signal.removeEventListener('abort', destroy);
	}
	signal.addEventListener('abort', destroy, { once: true });
	canvas.addEventListener(
		'webglcontextlost',
		(event) => {
			event.preventDefault();
			fatal('The graphics context was lost.');
			destroy();
		},
		listeners
	);
	app.start();
	return {
		sync,
		destroy,
		frameSelection: () => focusView(props?.selectedId),
		frameScene: () => focusView(),
		lookTowards,
		captureCamera,
		sunExposureGeometry,
		modelPoint(instanceId: string, localPoint: SequencePoint) {
			const world = anchorWorld(instanceId, localPoint, true);
			return world ? tuple(world) : undefined;
		},
		restoreCamera,
		orbit,
		pan,
		cancel: () => {
			if (!gizmoDrag && !cameraDrag && !picking && !first && !props?.surfacePick) return false;
			cancelPointer();
			clearPick();
			if (!props?.readonly && props?.surfacePick) props.onsurfacecancel?.();
			return true;
		},
		retry: () => {
			if (iblError) {
				iblError = false;
				authoredIbl.retry();
			}
			for (const id of failures.keys()) disposeSlot(id);
			failures.clear();
			for (const slot of slots.values()) {
				if (!slot.zone?.failed) continue;
				slot.zone.release?.();
				slot.zone = undefined;
			}
			if (props) sync(props);
		}
	};
}
