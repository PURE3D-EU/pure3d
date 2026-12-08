import * as maplibre from 'maplibre-gl';
import { configureMapWorker } from './geo-map-worker';
import type { GeoAsset, Placement } from './geo-map-model';
import { createWorldEngine } from './world-map-engine';
import 'maplibre-gl/dist/maplibre-gl.css';

export async function createWorldMap(
	container: HTMLElement,
	canvas: HTMLCanvasElement,
	source: GeoAsset,
	onpick: (latitude: number, longitude: number) => void,
	status: (message: string) => void,
	fail: (message: string) => void
) {
	configureMapWorker();
	const map = new maplibre.Map({
		container,
		style: {
			version: 8,
			projection: { type: 'mercator' },
			sources: {
				osm: {
					type: 'raster',
					tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
					tileSize: 256,
					maxzoom: 19,
					attribution:
						'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
				}
			},
			layers: [{ id: 'flat-basemap', type: 'raster', source: 'osm' }]
		},
		center: [0, 0],
		zoom: 1,
		maxZoom: 30,
		maxPitch: 80,
		renderWorldCopies: false,
		attributionControl: { compact: false },
		transformRequest: (url) => ({
			url,
			credentials: 'same-origin',
			referrerPolicy: 'strict-origin-when-cross-origin'
		})
	});
	map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), 'top-right');
	map.scrollZoom.disable();
	map.setCenterClampedToGround(false);
	let value: Placement | null = null;
	let altitude = 0;
	let engine: Awaited<ReturnType<typeof createWorldEngine>> | undefined;
	let abort: AbortController | undefined;
	let visible = true;
	let closed = false;
	let framed = false;
	const frame = () => {
		if (!value) return;
		const unit = maplibre.MercatorCoordinate.fromLngLat([
			value.longitude,
			value.latitude
		]).meterInMercatorCoordinateUnits();
		const fov = (map.getVerticalFieldOfView() * Math.PI) / 180;
		const aspect = Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1);
		const halfFov = Math.atan(Math.tan(fov / 2) * Math.min(aspect, 1));
		const radius = Math.max((engine?.radius ?? 10) * value.scale, 0.00001);
		const distance = (radius * 1.5) / Math.sin(halfFov);
		const cameraPixels = Math.max(container.clientHeight, 1) / (2 * Math.tan(fov / 2));
		const zoom = Math.max(0, Math.min(30, Math.log2(cameraPixels / (512 * unit * distance))));
		map.setCenterElevation(altitude + ((engine?.height ?? 0) * value.scale) / 2);
		map.jumpTo({ center: [value.longitude, value.latitude], zoom, pitch: 55 });
		map.triggerRepaint();
	};
	const pause = () => {
		if (!document.hidden && visible) map.triggerRepaint();
	};
	document.addEventListener('visibilitychange', pause);
	const resize = new ResizeObserver(() => map.resize());
	resize.observe(container);
	const visibility = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		pause();
	});
	visibility.observe(container);
	map.on('error', () =>
		fail(
			'The basemap connection or graphics failed. Authored placement is unchanged; coordinate controls remain available.'
		)
	);
	map.on('click', (event) => onpick(event.lngLat.lat, event.lngLat.wrap().lng));
	map.on('load', () => {
		if (closed) return;
		map.addLayer({
			id: 'native-world-camera',
			type: 'custom',
			renderingMode: '3d',
			render(_gl, options) {
				if (!engine || !value || !visible || document.hidden) return;
				try {
					engine.render(options, value, altitude);
					// Native splat workers and streamed LoD settle asynchronously, even with a still map.
					map.triggerRepaint();
				} catch (error) {
					fail(error instanceof Error ? error.message : 'The world renderer failed.');
					abort?.abort();
					engine = undefined;
				}
			}
		});
	});
	const clearCanvas = () => {
		const gl = canvas.getContext('webgl2');
		if (gl && !gl.isContextLost()) {
			gl.clearColor(0, 0, 0, 0);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		}
	};
	return {
		update(next: Placement | null, elevation = 0) {
			const changed =
				!value || value.latitude !== next?.latitude || value.longitude !== next?.longitude;
			value = next;
			altitude = elevation;
			if (!value) {
				abort?.abort();
				abort = undefined;
				engine = undefined;
				framed = false;
				clearCanvas();
				status(
					'Click the map, use its centre, or enter coordinates to place and load the native asset.'
				);
				return;
			}
			if (!abort) {
				const current = new AbortController();
				abort = current;
				status('Loading the native asset into the geographic world…');
				void createWorldEngine(canvas, container, source, current.signal, fail)
					.then((result) => {
						if (closed || current.signal.aborted) {
							result.destroy();
							return;
						}
						engine = result;
						status(
							`${source.kind === 'splat' ? 'Native Gaussian splat' : 'Native mesh'} on a pitched, flat basemap. Bounds grounding is visual hand placement, not registration. Map imagery is overzoomed beyond level 19.`
						);
						if (!framed) {
							frame();
							framed = true;
						}
						map.triggerRepaint();
					})
					.catch((error) => {
						if (!current.signal.aborted && !closed) {
							fail(error instanceof Error ? error.message : 'The world asset failed to load.');
							abort = undefined;
						}
					});
			}
			if (changed && engine) frame();
			map.triggerRepaint();
		},
		frame,
		placeCentre() {
			const centre = map.getCenter().wrap();
			onpick(centre.lat, centre.lng);
		},
		top() {
			map.jumpTo({ pitch: 0, bearing: 0 });
		},
		pitch() {
			map.jumpTo({ pitch: 55 });
		},
		destroy() {
			closed = true;
			abort?.abort();
			resize.disconnect();
			visibility.disconnect();
			document.removeEventListener('visibilitychange', pause);
			map.remove();
		}
	};
}
