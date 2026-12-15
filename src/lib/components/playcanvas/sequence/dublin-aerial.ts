import type { ImageSourceSpecification } from 'maplibre-gl';

// Both the flight and MapLibre place the same north-up survey on the ground.
// Pixel (1920, 2048) is McKenny's Bridge, also the local street control point.
const origin = { latitude: 53.3375543, longitude: -6.2403177 };
const metres = (6371008.8 * Math.PI) / 180;
const eastMetres = metres * Math.cos((origin.latitude * Math.PI) / 180);

export const aerial = {
	path: '/studio-media/dublin-aerial.webp',
	credit: 'https://doi.org/10.17609/N8MQ0N',
	width: 3840,
	height: 3584,
	x: 1920,
	y: 2048,
	resolution: 0.22
};

export function streetOrigin(map: typeof origin) {
	return [
		(map.longitude - origin.longitude) * eastMetres,
		(origin.latitude - map.latitude) * metres
	];
}

function corner(x: number, y: number): [number, number] {
	return [
		origin.longitude + ((x - aerial.x) * aerial.resolution) / eastMetres,
		origin.latitude - ((y - aerial.y) * aerial.resolution) / metres
	];
}

export const aerialCorners: ImageSourceSpecification['coordinates'] = [
	corner(0, 0),
	corner(aerial.width, 0),
	corner(aerial.width, aerial.height),
	corner(0, aerial.height)
];

export function nearDublinSurvey(map: typeof origin) {
	const [east, south] = streetOrigin(map);
	return Math.hypot(east, south) < 450;
}
