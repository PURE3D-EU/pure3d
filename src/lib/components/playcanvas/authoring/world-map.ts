import * as maplibre from 'maplibre-gl';
import { base } from '$app/paths';
import { aerial, aerialCorners } from '../sequence/dublin-aerial';
import { configureMapWorker } from './geo-map-worker';
import type { Placement } from './geo-map-model';
import { createWorldEngine, type WorldLighting, type WorldSource } from './world-map-engine';
import 'maplibre-gl/dist/maplibre-gl.css';

export async function createWorldMap(
	container: HTMLElement,
	canvas: HTMLCanvasElement,
	source: WorldSource,
	onpick: (latitude: number, longitude: number) => void,
	status: (message: string) => void,
	fail: (message: string) => void,
	satellite = false,
	wheelZoom = false,
	dublinSurvey = false
) {
	configureMapWorker();
	const surveyCredit = dublinSurvey
		? `<a href="${aerial.credit}" target="_blank" rel="noopener noreferrer">Dublin aerial mosaic · Laefer et al. · 2015</a> · `
		: '';
	const map = new maplibre.Map({
		container,
		style: {
			version: 8,
			projection: { type: 'mercator' },
			sources: {
				imagery: {
					type: 'raster',
					tiles: [
						'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
					],
					tileSize: 256,
					maxzoom: 14,
					attribution:
						surveyCredit +
						'<a href="https://cloudless.eox.at" target="_blank" rel="noopener noreferrer">EOxCloudless</a> by EOX IT Services GmbH · Contains modified Copernicus Sentinel data 2016 · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>'
				},
				osm: {
					type: 'raster',
					tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
					tileSize: 256,
					maxzoom: 19,
					attribution:
						'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
				}
			},
			layers: [
				{
					id: 'streets',
					type: 'raster',
					source: 'osm',
					layout: { visibility: satellite ? 'none' : 'visible' }
				},
				{
					id: 'satellite',
					type: 'raster',
					source: 'imagery',
					layout: { visibility: satellite ? 'visible' : 'none' }
				}
			]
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
	if (!wheelZoom) map.scrollZoom.disable();
	map.setCenterClampedToGround(false);
	let value: Placement | null = null;
	let lighting: WorldLighting | undefined;
	let altitude = 0;
	let engine: Awaited<ReturnType<typeof createWorldEngine>> | undefined;
	let abort: AbortController | undefined;
	let visible = true;
	let closed = false;
	let framed = false;
	const frame = (full = false) => {
		if (!value) return;
		const unit = maplibre.MercatorCoordinate.fromLngLat([
			value.longitude,
			value.latitude
		]).meterInMercatorCoordinateUnits();
		const fov = (map.getVerticalFieldOfView() * Math.PI) / 180;
		const aspect = Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1);
		const halfFov = Math.atan(Math.tan(fov / 2) * Math.min(aspect, 1));
		const extent = Math.max((engine?.radius ?? 10) * value.scale, 0.00001);
		// Start at street scale for a district, or closer for an individual building.
		const radius = source.modelOrigin && !full ? Math.min(80, extent * 0.1) : extent;
		const distance = (radius * 1.5) / Math.sin(halfFov);
		const cameraPixels = Math.max(container.clientHeight, 1) / (2 * Math.tan(fov / 2));
		const zoom = Math.max(0, Math.min(30, Math.log2(cameraPixels / (512 * unit * distance))));
		map.setCenterElevation(
			altitude + (source.modelOrigin ? 0 : ((engine?.height ?? 0) * value.scale) / 2)
		);
		map.jumpTo({
			center: [value.longitude, value.latitude],
			zoom,
			pitch: source.modelOrigin ? 46 : 55
		});
		map.triggerRepaint();
	};
	const pause = () => {
		if (!document.hidden && visible) map.triggerRepaint();
	};
	document.addEventListener('visibilitychange', pause);
	const resize = new ResizeObserver(() => {
		if (container.clientWidth && container.clientHeight) map.resize();
	});
	resize.observe(container);
	const visibility = new IntersectionObserver((entries) => {
		visible = entries[entries.length - 1].isIntersecting;
		pause();
	});
	visibility.observe(container);
	function setSatellite(enabled: boolean) {
		satellite = enabled;
		if (!map.getLayer('satellite')) return;
		map.setLayoutProperty('satellite', 'visibility', enabled ? 'visible' : 'none');
		if (map.getLayer('dublin-aerial')) {
			map.setLayoutProperty('dublin-aerial', 'visibility', enabled ? 'visible' : 'none');
		}
		map.setLayoutProperty('streets', 'visibility', enabled ? 'none' : 'visible');
	}
	map.on('error', (event) => {
		if ('sourceId' in event && event.sourceId === 'dublin-aerial') {
			status('Local aerial imagery unavailable. Showing satellite imagery.');
			return;
		}
		if ('sourceId' in event && event.sourceId === 'imagery') {
			status('Satellite unavailable. Switch to Streets to try another map.');
			return;
		}
		fail(
			'The basemap connection or graphics failed. Authored placement is unchanged; coordinate controls remain available.'
		);
	});
	map.on('click', (event) => onpick(event.lngLat.lat, event.lngLat.wrap().lng));
	map.on('load', () => {
		if (closed) return;
		if (dublinSurvey) {
			map.addSource('dublin-aerial', {
				type: 'image',
				url: base + aerial.path,
				coordinates: aerialCorners
			});
			map.addLayer({
				id: 'dublin-aerial',
				type: 'raster',
				source: 'dublin-aerial',
				layout: { visibility: satellite ? 'visible' : 'none' },
				paint: {
					'raster-fade-duration': 0,
					'raster-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 15, 1]
				}
			});
		}
		setSatellite(satellite);
		map.addLayer({
			id: 'native-world-camera',
			type: 'custom',
			renderingMode: '3d',
			render(_gl, options) {
				if (!engine || !value || !visible || document.hidden) return;
				try {
					engine.render(options, value, altitude, lighting);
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
		setSatellite,
		update(next: Placement | null, elevation = 0, currentLighting?: WorldLighting) {
			const changed =
				!value || value.latitude !== next?.latitude || value.longitude !== next?.longitude;
			value = next;
			lighting = currentLighting;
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
							source.modelOrigin
								? 'Scroll to zoom. Drag to pan. Ctrl + drag to tilt.'
								: `${source.kind === 'splat' ? 'Native Gaussian splat' : 'Native mesh'} on a pitched, flat basemap. Bounds grounding is visual hand placement, not registration. Scroll to zoom in the tour.`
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
			pause();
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
