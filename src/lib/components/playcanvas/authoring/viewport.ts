import type {
	Application,
	Asset,
	BoundingBox,
	ContainerResource,
	GSplatResource
} from 'playcanvas';
import { configureAuthoringDraco } from './draco-decoder';
import { solarPosition, worldSunDirection, type ViewportSolar } from './solar';

export type Point = [number, number, number];
export type Viewpoint = { position: Point; target: Point };
export type ViewportAsset = {
	kind: 'mesh' | 'splat';
	url: string;
	name: string;
	filename?: string;
};
export type ViewportLight = { intensity: number; azimuth: number; exposure: number };

export async function createViewport(
	canvas: HTMLCanvasElement,
	host: HTMLElement,
	source: ViewportAsset,
	signal: AbortSignal,
	project: (point: { x: number; y: number; visible: boolean } | null) => void,
	fail: (message: string) => void
) {
	const pc = await import('playcanvas');
	if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
	configureAuthoringDraco(pc);
	let app: Application | undefined;
	let loaded: Asset | undefined;
	let observer: ResizeObserver | undefined;
	let picker: InstanceType<typeof pc.Picker> | undefined;
	let timeout: ReturnType<typeof setTimeout> | undefined;
	let cancelled: (() => void) | undefined;
	let disposed = false;
	let poseListener: EventTarget | null = null;
	let requestPose: (() => void) | undefined;
	const listeners = new AbortController();
	const destroy = () => {
		if (disposed) return;
		disposed = true;
		if (requestPose) poseListener?.removeEventListener('requestpose', requestPose);
		poseListener = null;
		clearTimeout(timeout);
		cancelled?.();
		listeners.abort();
		observer?.disconnect();
		picker?.destroy();
		app?.destroy();
		loaded?.unload();
	};
	signal.addEventListener('abort', destroy, { once: true });
	try {
		const viewer = new pc.Application(canvas, {
			graphicsDeviceOptions: { alpha: false, antialias: source.kind === 'mesh' }
		});
		app = viewer;
		viewer.setCanvasFillMode(pc.FILLMODE_NONE);
		viewer.setCanvasResolution(pc.RESOLUTION_AUTO);
		viewer.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
		viewer.scene.ambientLight = new pc.Color(0.35, 0.35, 0.35);
		const camera = new pc.Entity('Authoring camera');
		camera.addComponent('camera', {
			clearColor: new pc.Color(0.094, 0.094, 0.094),
			fov: 45,
			toneMapping: pc.TONEMAP_ACES
		});
		viewer.root.addChild(camera);
		const keyLight = new pc.Entity('Authoring light');
		keyLight.addComponent('light', { type: 'directional', intensity: 1.5 });
		viewer.root.addChild(keyLight);
		let manualLight: ViewportLight = { intensity: 1, azimuth: 45, exposure: 1 };
		let solar: ViewportSolar | null = null;
		const updateLighting = () => {
			const intensity = Math.max(0, Number.isFinite(manualLight.intensity) ? manualLight.intensity : 1);
			const sun = solar && Number.isFinite(solar.heading)
				? solarPosition(solar.latitude, solar.longitude, solar.date, solar.minutesUTC)
				: null;
			if (source.kind === 'mesh' && solar && sun) {
				const towardSun = new pc.Vec3(...worldSunDirection(solar, sun));
				keyLight.setRotation(new pc.Quat().setFromDirections(pc.Vec3.DOWN, towardSun.mulScalar(-1)));
				keyLight.light!.intensity = intensity * Math.max(0, sun.up);
				const ambient = 0.035 + 0.315 * Math.sqrt(Math.max(0, sun.up));
				viewer.scene.ambientLight = new pc.Color(ambient, ambient, ambient);
			} else {
				keyLight.light!.intensity = intensity;
				keyLight.setEulerAngles(45, Number.isFinite(manualLight.azimuth) ? manualLight.azimuth : 0, 0);
				viewer.scene.ambientLight = new pc.Color(0.35, 0.35, 0.35);
			}
			viewer.scene.exposure = Math.max(0.1, Math.min(3,
				Number.isFinite(manualLight.exposure) ? manualLight.exposure : 1));
		};
		const target = new pc.Vec3();
		let radius = 1;
		let anchor: Point | null = null;
		let pickEnabled = false;
		let onpick: (point: Point) => void = () => {};
		let busy = false;
		const resize = () =>
			viewer.resizeCanvas(Math.max(host.clientWidth, 1), Math.max(host.clientHeight, 1));
		observer = new ResizeObserver(resize);
		observer.observe(host);
		resize();
		canvas.addEventListener(
			'webglcontextlost',
			(event) => {
				event.preventDefault();
				fail('The graphics context was lost. Retry to restart the viewport.');
				destroy();
			},
			{ signal: listeners.signal }
		);
		const asset = await new Promise<Asset>((resolve, reject) => {
			cancelled = () => reject(new DOMException('Cancelled', 'AbortError'));
			timeout = setTimeout(() => reject(new Error('The asset took too long to load.')), 90_000);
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
					if (error || !result?.resource) reject(new Error('The asset could not be loaded.'));
					else {
						loaded = result;
						resolve(result);
					}
				}
			);
		});
		cancelled = undefined;
		if (disposed) throw new DOMException('Cancelled', 'AbortError');
		let bounds: BoundingBox;
		const beeCapture =
			source.url === 'https://d28zzqy0iyovbz.cloudfront.net/4a6133a8/v1/lod-meta.json';
		const hallCapture = source.filename === 'knock-community-hall.sog';
		const footwearCapture =
			source.url === 'https://d28zzqy0iyovbz.cloudfront.net/f6906885/v4/meta.json';
		const uprightCapture = beeCapture || hallCapture || footwearCapture;
		if (source.kind === 'mesh') {
			const model = (asset.resource as ContainerResource).instantiateRenderEntity();
			viewer.root.addChild(model);
			const meshes = model.findComponents('render').flatMap((render) => render.meshInstances);
			if (!meshes.length) throw new Error('The asset contains no renderable mesh.');
			bounds = meshes[0].aabb.clone();
			for (const mesh of meshes.slice(1)) bounds.add(mesh.aabb);
		} else {
			const splat = new pc.Entity('Gaussian splat');
			splat.addComponent('gsplat', { asset });
			if (uprightCapture) splat.setLocalEulerAngles(0, 0, 180);
			viewer.root.addChild(splat);
			bounds = (asset.resource as GSplatResource).aabb.clone();
			if (uprightCapture) bounds.setFromTransformedAabb(bounds.clone(), splat.getWorldTransform());
		}
		radius = bounds.halfExtents.length();
		if (!Number.isFinite(radius) || radius <= 0) throw new Error('The asset has invalid bounds.');
		const position = (): Point => {
			const p = camera.getPosition();
			return [p.x, p.y, p.z];
		};
		let lastPose: number[] | null = null;
		const emitPose = (force = false) => {
			if (!poseListener || disposed) return;
			const p = position();
			const f = camera.forward;
			const u = camera.up;
			const values = [...p, f.x, f.y, f.z, u.x, u.y, u.z];
			if (!force && lastPose?.every((value, index) => value === values[index])) return;
			lastPose = values;
			poseListener.dispatchEvent(new CustomEvent('pose', {
				detail: { position: p, forward: [f.x, f.y, f.z], up: [u.x, u.y, u.z] }
			}));
		};
		requestPose = () => emitPose(true);
		let transition: {
			start: number;
			duration: number;
			from: Viewpoint;
			to: Viewpoint;
			rotation: InstanceType<typeof pc.Quat>;
			direction: InstanceType<typeof pc.Vec3>;
			fromDistance: number;
			toDistance: number;
		} | null = null;
		let requestedView = '';
		const snapshot = (): Viewpoint => ({
			position: position(), target: [target.x, target.y, target.z]
		});
		const capture = () => {
			transition = null;
			return snapshot();
		};
		const applyCamera = (view: Viewpoint) => {
			target.set(...view.target);
			const p = new pc.Vec3(...view.position);
			camera.setPosition(p);
			camera.lookAt(target);
			const distance = p.distance(target);
			camera.camera!.nearClip = Math.max(radius * 0.00001, distance / 10000);
			camera.camera!.farClip = Math.max(radius * 100, distance + radius * 20);
			emitPose();
		};
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
		const restore = (view: Viewpoint, transitionMs = 0) => {
			if (![...view.position, ...view.target].every(Number.isFinite)) return;
			const destination: Viewpoint = { position: [...view.position], target: [...view.target] };
			const endOffset = new pc.Vec3(...view.position).sub(new pc.Vec3(...view.target));
			if (endOffset.length() < radius * 0.00001) return;
			const key = [...view.position, ...view.target].join(',');
			const duration = Number.isFinite(transitionMs)
				? Math.min(2000, Math.max(0, transitionMs)) : 0;
			if (duration > 0 && key === requestedView) return;
			requestedView = key;
			transition = null;
			const from = snapshot();
			const startOffset = new pc.Vec3(...from.position).sub(target);
			if (!duration || reducedMotion.matches || document.hidden ||
				startOffset.length() < radius * 0.00001) {
				applyCamera(destination);
				return;
			}
			// Orbit the interpolated look target rather than cutting a straight line through it.
			transition = {
				start: performance.now(), duration, from, to: destination,
				fromDistance: startOffset.length(), toDistance: endOffset.length(),
				direction: startOffset.clone().normalize(),
				rotation: new pc.Quat().setFromDirections(
					startOffset.clone().normalize(), endOffset.clone().normalize()
				)
			};
		};
		const finishTransition = () => {
			const destination = transition?.to;
			transition = null;
			if (destination) applyCamera(destination);
		};
		reducedMotion.addEventListener('change', () => {
			if (reducedMotion.matches) finishTransition();
		}, { signal: listeners.signal });
		document.addEventListener('visibilitychange', () => {
			if (document.hidden) finishTransition();
		}, { signal: listeners.signal });
		const frame = () => {
			if (footwearCapture) {
				camera.camera!.horizontalFov = true;
				camera.camera!.fov = 15;
				restore({
					position: [-73.30989837646484, 40.60110855102539, 50.03781509399414],
					target: [-0.6426928386860737, 1.1505697267634432, -7.121151491361232]
				});
				return;
			}
			if (beeCapture) {
				// The publication camera clips this native LoD placement; frame the bee from outside.
				camera.camera!.horizontalFov = false;
				camera.camera!.fov = 45;
				restore({
					position: [17, 14, 24],
					target: [0, -1.5, 0]
				});
				return;
			}
			const aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
			const halfFov = Math.atan(Math.tan(Math.PI / 8) * Math.min(aspect, 1));
			const centre = bounds.center.clone();
			if (hallCapture) centre.y += radius * 0.08;
			const p = (hallCapture ? new pc.Vec3(-1, 0.8, 1.5) : new pc.Vec3(1, 0.5, 1.5))
				.normalize()
				.mulScalar((radius * (hallCapture ? 0.6 : 1.15)) / Math.sin(halfFov))
				.add(centre);
			restore({
				position: [p.x, p.y, p.z],
				target: [centre.x, centre.y, centre.z]
			});
		};
		const orbit = (yaw: number, pitch: number, zoom = 1) => {
			const offset = camera.getPosition().clone().sub(target);
			const distance = Math.min(radius * 1000, Math.max(radius * 0.001, offset.length() * zoom));
			const theta = Math.atan2(offset.x, offset.z) + yaw;
			const phi = Math.max(
				0.01,
				Math.min(Math.PI - 0.01, Math.acos(offset.y / offset.length()) + pitch)
			);
			const p = new pc.Vec3(
				distance * Math.sin(phi) * Math.sin(theta),
				distance * Math.cos(phi),
				distance * Math.sin(phi) * Math.cos(theta)
			).add(target);
			restore({ position: [p.x, p.y, p.z], target: [target.x, target.y, target.z] });
		};
		const pan = (dx: number, dy: number) => {
			const scale = camera.getPosition().distance(target) * 0.002;
			const delta = camera.right
				.clone()
				.mulScalar(-dx * scale)
				.add(camera.up.clone().mulScalar(dy * scale));
			const p = camera.getPosition().clone().add(delta);
			target.add(delta);
			restore({ position: [p.x, p.y, p.z], target: [target.x, target.y, target.z] });
		};
		picker = new pc.Picker(viewer, 1, 1, true);
		let drag: { id: number; x: number; y: number; startX: number; startY: number } | null = null;
		canvas.addEventListener(
			'pointerdown',
			(event) => {
				if (event.button !== 0 && event.button !== 2) return;
				transition = null;
				canvas.focus();
				canvas.setPointerCapture(event.pointerId);
				drag = {
					id: event.pointerId,
					x: event.clientX,
					y: event.clientY,
					startX: event.clientX,
					startY: event.clientY
				};
			},
			{ signal: listeners.signal }
		);
		canvas.addEventListener(
			'pointermove',
			(event) => {
				if (!drag || drag.id !== event.pointerId) return;
				const dx = event.clientX - drag.x;
				const dy = event.clientY - drag.y;
				if (event.shiftKey || event.buttons === 2) {
					pan(dx, dy);
				} else if (!pickEnabled) orbit(-dx * 0.006, -dy * 0.006);
				drag.x = event.clientX;
				drag.y = event.clientY;
			},
			{ signal: listeners.signal }
		);
		canvas.addEventListener(
			'pointercancel',
			() => {
				drag = null;
			},
			{ signal: listeners.signal }
		);
		canvas.addEventListener('contextmenu', (event) => event.preventDefault(), {
			signal: listeners.signal
		});
		canvas.addEventListener(
			'wheel',
			(event) => {
				event.preventDefault();
				orbit(0, 0, Math.exp(Math.max(-1, Math.min(1, event.deltaY * 0.001))));
			},
			{ passive: false, signal: listeners.signal }
		);
		canvas.addEventListener(
			'pointerup',
			(event) => {
				const clicked =
					drag && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5;
				drag = null;
				if (!clicked || !pickEnabled || busy || !picker) return;
				busy = true;
				const rect = canvas.getBoundingClientRect();
				try {
					picker.resize(viewer.graphicsDevice.width, viewer.graphicsDevice.height);
					picker.prepare(camera.camera!, viewer.scene);
				} catch {
					busy = false;
					fail('GPU picking could not start. Retry or use the anchor coordinate fields.');
					return;
				}
				void picker
					.getWorldPointAsync(
						((event.clientX - rect.left) * viewer.graphicsDevice.width) / rect.width,
						((event.clientY - rect.top) * viewer.graphicsDevice.height) / rect.height
					)
					.then((point) => {
						if (!disposed && point) onpick([point.x, point.y, point.z]);
					})
					.catch(() => {
						if (!disposed) fail('GPU picking failed. Retry or use the anchor coordinate fields.');
					})
					.finally(() => {
						busy = false;
					});
			},
			{ signal: listeners.signal }
		);
		viewer.autoRender = false;
		viewer.on('update', () => {
			if (transition) {
				const move = transition;
				const t = Math.min(1, (performance.now() - move.start) / move.duration);
				if (t >= 1) finishTransition();
				else {
					const eased = t * t * (3 - 2 * t);
					const focus = new pc.Vec3(...move.from.target).lerp(
						new pc.Vec3(...move.from.target), new pc.Vec3(...move.to.target), eased
					);
					const direction = new pc.Quat().slerp(pc.Quat.IDENTITY, move.rotation, eased)
						.transformVector(move.direction);
					const distance = move.fromDistance + (move.toDistance - move.fromDistance) * eased;
					const p = direction.mulScalar(distance).add(focus);
					applyCamera({
						position: [p.x, p.y, p.z], target: [focus.x, focus.y, focus.z]
					});
				}
			}
			const rect = canvas.getBoundingClientRect();
			viewer.renderNextFrame = !document.hidden && rect.bottom > 0 && rect.top < window.innerHeight;
			if (!anchor) {
				project(null);
				return;
			}
			const point = new pc.Vec3(...anchor);
			const p = camera.camera!.worldToScreen(point);
			const front = point.clone().sub(camera.getPosition()).dot(camera.forward) > 0;
			project({
				x: p.x,
				y: p.y,
				visible: front && p.x >= 0 && p.y >= 0 && p.x <= rect.width && p.y <= rect.height
			});
		});
		frame();
		viewer.start();
		return {
			destroy,
			capture,
			restore,
			frame,
			orbit,
			pan,
			setPoseListener: (listener: EventTarget | null) => {
				if (requestPose) poseListener?.removeEventListener('requestpose', requestPose);
				poseListener = disposed ? null : listener;
				lastPose = null;
				if (requestPose) poseListener?.addEventListener('requestpose', requestPose);
				emitPose(true);
			},
			setSolar: (value: ViewportSolar | null) => {
				solar = value;
				updateLighting();
			},
			setAnchor: (value: Point | null) => {
				anchor = value;
			},
			setPicking: (enabled: boolean, callback: (point: Point) => void) => {
				pickEnabled = enabled;
				onpick = callback;
			},
			setLight: (light: ViewportLight) => {
				manualLight = { ...light };
				updateLighting();
			}
		};
	} catch (error) {
		destroy();
		throw error;
	}
}
