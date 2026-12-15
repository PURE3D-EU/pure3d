import { MercatorCoordinate, type CustomLayerInterface, type Map } from 'maplibre-gl';
import {
	AmbientLight,
	Box3,
	Camera,
	DirectionalLight,
	Group,
	LoadingManager,
	Matrix4,
	Mesh,
	Scene,
	Texture,
	Vector3,
	WebGLRenderer
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export type Placement = {
	latitude: number;
	longitude: number;
	heading: number;
	scale: number;
};
export type GeoAsset = {
	mapBackdrop?: string;
	kind: 'mesh' | 'splat';
	url: string;
	name: string;
	filename?: string;
};

function disposeObject(root: Group) {
	root.traverse((object) => {
		if (!(object instanceof Mesh)) return;
		object.geometry.dispose();
		for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
			for (const value of Object.values(material)) {
				if (value instanceof Texture) {
					value.dispose();
					const image = value.source.data;
					if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
				}
			}
			material.dispose();
		}
	});
}

export function modelLayer(map: Map, status: (message: string) => void) {
	const scene = new Scene();
	const camera = new Camera();
	const root = new Group();
	scene.add(root, new AmbientLight(0xffffff, 2));
	const light = new DirectionalLight(0xffffff, 3);
	light.position.set(0, -70, 100);
	scene.add(light);
	let renderer: WebGLRenderer | undefined;
	let placement: Placement | null = null;
	let assetUrl = '';
	let controller: AbortController | undefined;
	let closed = false;
	let generation = 0;
	function clear() {
		for (const child of [...root.children]) {
			root.remove(child);
			disposeObject(child as Group);
		}
	}
	const layer: CustomLayerInterface = {
		id: 'authored-model',
		type: 'custom',
		renderingMode: '3d',
		onAdd(_map, gl) {
			renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
			renderer.autoClear = false;
		},
		render(_gl, options) {
			if (!renderer || !placement || !root.children.length) return;
			const origin = MercatorCoordinate.fromLngLat([placement.longitude, placement.latitude], 0);
			const unit = origin.meterInMercatorCoordinateUnits() * placement.scale;
			// GLB metres, Y up. Heading rotates clockwise about the map's vertical axis.
			const transform = new Matrix4()
				.makeTranslation(origin.x, origin.y, origin.z)
				.scale(new Vector3(unit, -unit, unit))
				.multiply(new Matrix4().makeRotationX(Math.PI / 2))
				.multiply(new Matrix4().makeRotationY((-placement.heading * Math.PI) / 180));
			camera.projectionMatrix
				.fromArray(options.defaultProjectionData.mainMatrix)
				.multiply(transform);
			renderer.resetState();
			renderer.render(scene, camera);
			renderer.resetState();
		},
		onRemove() {
			closed = true;
			generation++;
			controller?.abort();
			clear();
			renderer?.dispose();
		}
	};
	return {
		layer,
		update(next: Placement | null, asset: GeoAsset | null) {
			placement = next;
			const url = next && asset?.kind === 'mesh' ? asset.url : '';
			if (url === assetUrl) {
				map.triggerRepaint();
				return;
			}
			assetUrl = url;
			const current = ++generation;
			controller?.abort();
			clear();
			map.triggerRepaint();
			if (!url) {
				status(
					!next
						? 'Assign a location to preview the asset on the map.'
						: asset
							? 'Splat asset anchor only. No splat geometry or surveyed footprint on this map.'
							: 'No asset selected.'
				);
				return;
			}
			controller = new AbortController();
			const signal = controller.signal;
			status('Loading the original GLB into this browser…');
			void (async () => {
				let model: Group | undefined;
				try {
					const parsedUrl = new URL(url, location.href);
					if (
						!['https:', 'blob:'].includes(parsedUrl.protocol) &&
						parsedUrl.origin !== location.origin
					)
						throw new Error('Unsupported asset URL.');
					const response = await fetch(parsedUrl, {
						signal,
						credentials: 'omit',
						referrerPolicy: 'no-referrer'
					});
					if (!response.ok) throw new Error('The model download failed.');
					const limit = 100 * 1024 * 1024;
					if (Number(response.headers.get('content-length')) > limit) {
						await response.body?.cancel();
						throw new Error('Map preview supports GLB files up to 100 MiB.');
					}
					if (!response.body) throw new Error('The model response has no readable body.');
					const reader = response.body.getReader();
					const chunks: Uint8Array[] = [];
					let length = 0;
					try {
						while (true) {
							const { done, value } = await reader.read();
							if (done) break;
							length += value.byteLength;
							if (length > limit) {
								await reader.cancel();
								throw new Error('Map preview supports GLB files up to 100 MiB.');
							}
							chunks.push(value);
						}
					} finally {
						reader.releaseLock();
					}
					const combined = new Uint8Array(length);
					let offset = 0;
					for (const chunk of chunks) {
						combined.set(chunk, offset);
						offset += chunk.byteLength;
					}
					chunks.length = 0;
					const bytes = combined.buffer;
					if (bytes.byteLength < 12 || new DataView(bytes).getUint32(0, true) !== 0x46546c67)
						throw new Error('Map preview requires a self-contained GLB up to 100 MiB.');
					if (signal.aborted) return;
					const manager = new LoadingManager();
					manager.setURLModifier((resource) => {
						if (!resource.startsWith('blob:') && !resource.startsWith('data:'))
							throw new Error('External GLB resources are not loaded by the map preview.');
						return resource;
					});
					const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
					model = (await loader.parseAsync(bytes, '')).scene;
					if (closed || current !== generation) {
						disposeObject(model);
						return;
					}
					// Centre horizontally and rest on the ground, without normalising native dimensions.
					const bounds = new Box3().setFromObject(model);
					if (bounds.isEmpty()) throw new Error('The GLB contains no visible geometry.');
					const centre = bounds.getCenter(new Vector3());
					model.position.sub(new Vector3(centre.x, bounds.min.y, centre.z));
					root.add(model);
					status('Original GLB rendered on the map. Hand placement, not geographic registration.');
					map.triggerRepaint();
				} catch (error) {
					if (model && !model.parent) disposeObject(model);
					if (!closed && current === generation && !signal.aborted)
						status(
							`${error instanceof Error ? error.message : 'Model preview unavailable.'} Asset anchor retained; use the main viewer for this rendition.`
						);
				}
			})();
		}
	};
}
