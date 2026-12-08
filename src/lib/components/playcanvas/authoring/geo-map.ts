import * as maplibregl from 'maplibre-gl';
import { configureMapWorker } from './geo-map-worker';
import { modelLayer, type GeoAsset, type Placement } from './geo-map-model';
import 'maplibre-gl/dist/maplibre-gl.css';

export async function createGeoMap(
	container: HTMLElement,
	initial: Placement | null,
	onpick: (latitude: number, longitude: number) => void,
	status: (message: string) => void,
	onerror: (message: string) => void
) {
	configureMapWorker();
	const map = new maplibregl.Map({
		container,
		style: {
			version: 8,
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
			layers: [{ id: 'basemap', type: 'raster', source: 'osm' }]
		},
		center: initial ? [initial.longitude, initial.latitude] : [0, 0],
		zoom: initial ? 18 : 1,
		pitch: initial ? 55 : 0,
		maxPitch: 75,
		maxZoom: 24,
		attributionControl: { compact: false },
		transformRequest: (url) => ({
			url,
			credentials: 'same-origin',
			referrerPolicy: 'strict-origin-when-cross-origin'
		})
	});
	map.addControl(new maplibregl.NavigationControl(), 'top-right');
	map.scrollZoom.disable();
	const marker = new maplibregl.Marker({ color: '#c4e3bf', rotationAlignment: 'map' });
	marker.getElement().setAttribute('aria-label', 'Authored asset anchor');
	let position: Placement | null = initial;
	let asset: GeoAsset | null = null;
	let loaded = false;
	let closed = false;
	const model = modelLayer(map, status);
	map.on('error', () =>
		onerror(
			'Map tiles or graphics are unavailable. Coordinates remain editable below; no location has been changed.'
		)
	);
	map.on('click', (event) => onpick(event.lngLat.lat, event.lngLat.wrap().lng));
	map.on('load', () => {
		if (closed) return;
		loaded = true;
		map.addLayer(model.layer);
		model.update(position, asset);
	});
	const observer = new ResizeObserver(() => map.resize());
	observer.observe(container);
	return {
		update(next: Placement | null, nextAsset: GeoAsset | null) {
			const changed =
				!position || position.latitude !== next?.latitude || position.longitude !== next?.longitude;
			position = next;
			asset = nextAsset;
			if (next) {
				marker.setLngLat([next.longitude, next.latitude]).setRotation(next.heading).addTo(map);
				if (changed)
					map.jumpTo({
						center: [next.longitude, next.latitude],
						zoom: Math.max(map.getZoom(), 18),
						pitch: 55
					});
			} else marker.remove();
			if (loaded) model.update(position, asset);
		},
		centre() {
			if (position)
				map.jumpTo({ center: [position.longitude, position.latitude], zoom: 22, pitch: 55 });
		},
		destroy() {
			closed = true;
			observer.disconnect();
			marker.remove();
			map.remove();
		}
	};
}
