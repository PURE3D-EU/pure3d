import type { SequenceCamera, SequenceKey, SequencePoint, TourMap } from './sequence-model';
import { streetOrigin } from './dublin-aerial';

const radians = Math.PI / 180;

export const flightDuration = 7;

export function dublinFlight(
	map: TourMap,
	start: number,
	arrival: SequenceCamera
): SequenceKey<SequenceCamera>[] {
	const [east, south] = streetOrigin(map);
	const heading = map.heading * radians;
	const c = Math.cos(heading) / map.scale;
	const s = Math.sin(heading) / map.scale;
	// Look over the Liffey first. Move the target with the zoom to keep the bridge in view.
	const x = (-1050 - east) * c + (-850 - south) * s;
	const z = (1050 + east) * s + (-850 - south) * c;
	const [tx, ty, tz] = arrival.target;
	const [dx, dy, dz] = arrival.position.map((v, i) => v - arrival.target[i]);
	const near = Math.hypot(dx, dy, dz);
	const far = 5800 / map.scale;
	const turn = Math.atan2(dx, dz) - heading;
	const bearing = Math.atan2(Math.sin(turn), Math.cos(turn));
	// Ordinary timeline keys keep the descent editable, seekable and in sync with playback.
	return Array.from({ length: 14 }, (_, i) => {
		const time = start + i / 2;
		if (i === 13) return { time, value: arrival, easing: 'linear' };
		const t = i / 13;
		const p = t * t * (3 - 2 * t);
		const distance = far * Math.pow(near / far, p);
		const offset = (distance - near) / (far - near);
		const target: SequencePoint = [tx + (x - tx) * offset, ty, tz + (z - tz) * offset];
		const yaw = heading + p * bearing;
		const tilt = 0.035 * (1 - p) + p * Math.acos(dy / near);
		const horizontal = distance * Math.sin(tilt);
		const position: SequencePoint = [
			target[0] + horizontal * Math.sin(yaw),
			ty + distance * Math.cos(tilt),
			target[2] + horizontal * Math.cos(yaw)
		];
		return {
			time,
			value: { position, target, fov: arrival.fov },
			easing: i ? 'linear' : 'cut'
		};
	});
}

export function flightOpacity(progress: number) {
	const fade = Math.min(1, Math.max(0, (progress - 0.65) / 0.27));
	return 1 - fade * fade * (3 - 2 * fade);
}
