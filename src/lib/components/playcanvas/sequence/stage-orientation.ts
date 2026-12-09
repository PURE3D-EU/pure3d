import type { SequenceCamera, SequencePoint } from './sequence-model';

const dot = (a: SequencePoint, b: SequencePoint) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (vector: SequencePoint): SequencePoint | undefined => {
	const length = Math.hypot(...vector);
	return Number.isFinite(length) && length > 1e-8
		? [vector[0] / length, vector[1] / length, vector[2] / length]
		: undefined;
};
const cross = (a: SequencePoint, b: SequencePoint): SequencePoint => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const degrees = 180 / Math.PI;

export function cameraBasis(view: SequenceCamera) {
	const forward = unit(view.target.map((value, i) => value - view.position[i]) as SequencePoint);
	if (!forward) return;
	const reference: SequencePoint = Math.abs(forward[1]) > 0.99999 ? [0, 0, 1] : [0, 1, 0];
	const right = unit(cross(forward, view.up ?? reference)) ?? unit(cross(forward, reference))!;
	return { forward, right, up: cross(right, forward) };
}

/** Match the stage grid and solar convention: north is -Z at zero, rotating towards -X. */
export function sceneCompass(view: SequenceCamera, north: number) {
	const basis = cameraBasis(view);
	if (!basis) return;
	const { forward, up } = basis;
	const across = Math.hypot(forward[0], forward[2]);
	// At a pole the camera has no horizontal sightline. Read the screen-up direction instead.
	const polar = across < 0.005;
	const poleSign = forward[1] < 0 ? 1 : -1;
	const yaw = polar
		? Math.atan2(up[0] * poleSign, -up[2] * poleSign)
		: Math.atan2(forward[0], -forward[2]);
	const horizonRight = !polar && unit(cross(forward, [0, 1, 0]));
	const roll = horizonRight
		? Math.atan2(dot(up, horizonRight), dot(up, cross(horizonRight, forward)))
		: 0;
	// The horizontal plane is inverted when viewed from below. Ease into its screen basis
	// near the upper pole, where yaw has no unique value.
	const flip = 1 - 2 * Math.max(0, (forward[1] - 0.98) / 0.02);
	return {
		bearing: (((yaw * degrees + north) % 360) + 360) % 360,
		rotation: -yaw * degrees - north - roll * degrees * flip,
		pole: polar ? (poleSign === 1 ? 'Screen up points' : 'Screen down points') : undefined
	};
}

export function northFromView(view: SequenceCamera) {
	const heading = sceneCompass(view, 0);
	if (!heading) return;
	const north = heading.bearing > 180 ? 360 - heading.bearing : -heading.bearing;
	return Math.round(north * 100) / 100;
}
