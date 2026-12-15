import type {
	Application,
	Asset,
	BoundingBox,
	ContainerResource,
	GSplatResource
} from 'playcanvas';
import { MercatorCoordinate, type CustomRenderMethodInput } from 'maplibre-gl';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { GeoAsset, Placement } from './geo-map-model';
import { configureAuthoringDraco } from './draco-decoder';

/**
 * The GPU world is in local metres (east, up, south), never absolute Mercator coordinates.
 * The complete map view is recovered in doubles before writing camera-relative float matrices.
 */
export async function createWorldEngine(
	canvas: HTMLCanvasElement,
	host: HTMLElement,
	source: GeoAsset,
	signal: AbortSignal,
	fail: (message: string) => void
) {
	const pc = await import('playcanvas');
	if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
	configureAuthoringDraco(pc);
	let app: Application | undefined;
	let loaded: Asset | undefined;
	let disposed = false;
	let rejectLoad: (() => void) | undefined;
	let timeout: ReturnType<typeof setTimeout> | undefined;
	const listeners = new AbortController();
	const destroy = () => {
		if (disposed) return;
		disposed = true;
		clearTimeout(timeout);
		rejectLoad?.();
		listeners.abort();
		app?.destroy();
		loaded?.unload();
	};
	signal.addEventListener('abort', destroy, { once: true });
	try {
		const viewer = new pc.Application(canvas, {
			graphicsDeviceOptions: {
				alpha: true,
				premultipliedAlpha: true,
				antialias: source.kind === 'mesh'
			}
		});
		app = viewer;
		viewer.autoRender = false;
		viewer.setCanvasFillMode(pc.FILLMODE_NONE);
		viewer.setCanvasResolution(pc.RESOLUTION_AUTO);
		viewer.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
		viewer.scene.ambientLight = new pc.Color(0.5, 0.5, 0.5);
		const light = new pc.Entity('World light', viewer);
		light.addComponent('light', { type: 'directional', intensity: 1.5 });
		light.setEulerAngles(45, 30, 0);
		viewer.root.addChild(light);
		const camera = new pc.Entity('Map camera', viewer);
		camera.addComponent('camera', {
			clearColor: new pc.Color(0, 0, 0, 0),
			toneMapping: pc.TONEMAP_ACES
		});
		viewer.root.addChild(camera);
		const projection = new pc.Mat4();
		const transform = new pc.Mat4();
		camera.camera!.calculateProjection = (matrix) => matrix.copy(projection);
		camera.camera!.calculateTransform = (matrix) => matrix.copy(transform);
		canvas.addEventListener(
			'webglcontextlost',
			(event) => {
				event.preventDefault();
				fail('The world graphics context was lost. Reload the world view to restart it.');
				destroy();
			},
			{ signal: listeners.signal }
		);
		const asset = await new Promise<Asset>((resolve, reject) => {
			rejectLoad = () => reject(new DOMException('Cancelled', 'AbortError'));
			timeout = setTimeout(
				() => reject(new Error('The world asset took too long to load.')),
				90_000
			);
			viewer.assets.loadFromUrlAndFilename(
				source.url,
				source.filename || source.url.split('?')[0].split('/').pop() || source.name,
				source.kind === 'mesh' ? 'container' : 'gsplat',
				(error, result) => {
					if (disposed) {
						result?.unload();
						return;
					}
					clearTimeout(timeout);
					if (error || !result?.resource)
						reject(
							new Error(
								'The native asset could not load in the world view. Check its connection and format.'
							)
						);
					else {
						loaded = result;
						resolve(result);
					}
				}
			);
		});
		rejectLoad = undefined;
		if (disposed) throw new DOMException('Cancelled', 'AbortError');
		// The Studio stage can render concurrently. Its app may be current after the await.
		const placement = new pc.Entity('Hand placement', viewer);
		const ground = new pc.Entity('Visual ground offset', viewer);
		viewer.root.addChild(placement);
		placement.addChild(ground);
		let bounds: BoundingBox;
		if (source.kind === 'mesh') {
			const model = (asset.resource as ContainerResource).instantiateRenderEntity();
			ground.addChild(model);
			const meshes = model.findComponents('render').flatMap((render) => render.meshInstances);
			if (!meshes.length) throw new Error('The GLB contains no renderable mesh.');
			bounds = meshes[0].aabb.clone();
			for (const mesh of meshes.slice(1)) bounds.add(mesh.aabb);
		} else {
			const splat = new pc.Entity('Native world splat', viewer);
			splat.addComponent('gsplat', { asset });
			// Match the existing viewer's publication-specific upright transforms, before grounding.
			const upright =
				source.filename === 'knock-community-hall.sog' ||
				source.url === 'https://d28zzqy0iyovbz.cloudfront.net/623a62c9/v1/meta.json' ||
				source.url === 'https://d28zzqy0iyovbz.cloudfront.net/4a6133a8/v1/lod-meta.json' ||
				source.url === 'https://d28zzqy0iyovbz.cloudfront.net/f6906885/v4/meta.json';
			if (upright) splat.setLocalEulerAngles(0, 0, 180);
			ground.addChild(splat);
			bounds = (asset.resource as GSplatResource).aabb.clone();
			if (upright) bounds.setFromTransformedAabb(bounds.clone(), splat.getWorldTransform());
		}
		const radius = bounds.halfExtents.length();
		if (
			![radius, bounds.center.x, bounds.center.y, bounds.center.z].every(Number.isFinite) ||
			radius <= 0
		)
			throw new Error('The native asset has invalid framing bounds.');
		ground.setLocalPosition(
			-bounds.center.x,
			-bounds.center.y + bounds.halfExtents.y,
			-bounds.center.z
		);
		let width = 0;
		let height = 0;
		const localToMercator = new Matrix4();
		const mapProjection = new Matrix4();
		const mapClip = new Matrix4();
		const localView = new Matrix4();
		const inverseView = new Matrix4();
		const position = new Vector3();
		const rotation = new Quaternion();
		const cameraScale = new Vector3();
		const pcRotation = new pc.Quat();
		viewer.start();
		return {
			radius,
			height: bounds.halfExtents.y * 2,
			render(options: CustomRenderMethodInput, value: Placement, altitude: number) {
				if (disposed) return;
				if (width !== host.clientWidth || height !== host.clientHeight) {
					width = Math.max(host.clientWidth, 1);
					height = Math.max(host.clientHeight, 1);
					viewer.resizeCanvas(width, height);
				}
				const origin = MercatorCoordinate.fromLngLat([value.longitude, value.latitude]);
				const unit = origin.meterInMercatorCoordinateUnits();
				localToMercator.set(unit, 0, 0, origin.x, 0, 0, unit, origin.y, 0, unit, 0, 0, 0, 0, 0, 1);
				mapProjection.fromArray(options.projectionMatrix);
				localView
					.copy(mapProjection)
					.invert()
					.multiply(mapClip.fromArray(options.defaultProjectionData.mainMatrix))
					.multiply(localToMercator);
				// Map camera space is in pixels; remove its uniform pixels/metre scale.
				const pixelsPerMetre = Math.hypot(...localView.elements.slice(0, 3));
				if (!Number.isFinite(pixelsPerMetre) || pixelsPerMetre <= 0) return;
				const elements = localView.elements;
				for (let column = 0; column < 4; column++)
					for (let row = 0; row < 3; row++) elements[column * 4 + row] /= pixelsPerMetre;
				inverseView.copy(localView).invert();
				inverseView.decompose(position, rotation, cameraScale);
				camera.setPosition(position.x, position.y, position.z);
				pcRotation.set(rotation.x, rotation.y, rotation.z, rotation.w);
				camera.setRotation(pcRotation);
				transform.set(inverseView.elements);
				// Homogeneous normalisation keeps the exact map projection in metre camera space.
				const adjusted = mapProjection.elements;
				for (let row = 0; row < 4; row++) adjusted[12 + row] /= pixelsPerMetre;
				projection.set(adjusted);
				camera.camera!.fov = (options.fov * 180) / Math.PI;
				camera.camera!.nearClip = options.nearZ / pixelsPerMetre;
				camera.camera!.farClip = options.farZ / pixelsPerMetre;
				placement.setLocalPosition(0, altitude, 0);
				placement.setLocalEulerAngles(0, -value.heading, 0);
				placement.setLocalScale(value.scale, value.scale, value.scale);
				// Camera entity and overrides agree: native splat sorting and LoD use this same pose.
				viewer.render();
			},
			destroy
		};
	} catch (error) {
		destroy();
		throw error;
	}
}
