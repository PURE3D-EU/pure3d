import type { Application, BoundingBox, Vec3 } from 'playcanvas';
import { solarPosition, worldSunDirection, type ViewportSolar } from '../authoring/solar';
import type { SequencePoint } from './sequence-model';
import type { StageProjectedMarker } from './stage-types';

const cardinals = ['N', 'E', 'S', 'W'];
const turn = Math.PI * 2;

/** Cached world-space line work. Only the dot and the elapsed/future split follow the clock. */
export function createStageSunGuides(pc: typeof import('playcanvas'), app: Application) {
	const origin = new pc.Vec3();
	const disc = new pc.Vec3();
	const horizon: Vec3[] = [];
	const labels: Vec3[] = [];
	const arc: { minute: number; a: Vec3; b: Vec3 }[] = [];
	let samples: { minute: number; a: SequencePoint; b: SequencePoint }[] = [];
	const past: Vec3[] = [];
	const future: Vec3[] = [];
	const ringColour = new pc.Color(0.52, 0.6, 0.57, 0.67);
	const elapsedColour = new pc.Color(1, 0.63, 0.19, 1);
	const futureColour = new pc.Color(0.56, 0.6, 0.59, 0.7);
	let radius = 0;
	let cache = '';
	let solarCache = '';
	let split = -1;

	function sync(solar: ViewportSolar, bounds: BoundingBox, groundY: number) {
		const { x, y, z } = bounds.center;
		const half = bounds.halfExtents;
		radius = Math.max(0.00001, Math.hypot(half.x, half.z) * 1.28, half.y * 2.25);
		const base = Math.max(y - half.y, groundY) + radius * 0.007;
		const solarKey = `${solar.latitude},${solar.longitude},${solar.heading},${solar.date}`;
		const key = `${x},${base},${z},${radius},${solarKey}`;
		if (key === cache) return;
		cache = key;
		split = -1;
		origin.set(x, base, z);
		const north = (solar.heading * Math.PI) / 180;
		const ring = (angle: number, scale = 1) =>
			new pc.Vec3(-Math.sin(angle) * radius * scale, 0, -Math.cos(angle) * radius * scale).add(origin);
		for (let dot = 0; dot < 112; dot++) {
			horizon[dot * 2] = ring(north + dot * turn / 112);
			horizon[dot * 2 + 1] = ring(north + (dot + 0.32) * turn / 112);
		}
		// In the stage basis E is +X at zero heading, so bearings subtract here.
		for (let i = 0; i < 4; i++) labels[i] = ring(north - i * turn / 4, 1.11);
		if (solarCache !== solarKey) {
			solarCache = solarKey;
			samples = [];
			const at = (minute: number) => {
				const position = solarPosition(solar.latitude, solar.longitude, solar.date, minute);
				return position && position.up >= 0 ? worldSunDirection(solar, position) : undefined;
			};
			for (let minute = 0; minute <= 1439; minute += 8) {
				const a = at(minute);
				const b = at(Math.min(minute + 3, 1439));
				if (a && b) samples.push({ minute, a, b });
			}
		}
		arc.length = 0;
		for (const { minute, a, b } of samples)
			arc.push({
				minute,
				a: new pc.Vec3(...a).mulScalar(radius).add(origin),
				b: new pc.Vec3(...b).mulScalar(radius).add(origin)
			});
	}

	function draw(
		solar: ViewportSolar,
		direction: SequencePoint,
		project: (id: string, label: string, point: Vec3) => StageProjectedMarker | null,
		output: StageProjectedMarker[]
	) {
		const minute = Math.floor(solar.minutesUTC / 8) * 8;
		if (minute !== split) {
			split = minute;
			past.length = future.length = 0;
			for (const dash of arc) (dash.minute <= minute ? past : future).push(dash.a, dash.b);
		}
		app.drawLines(horizon, ringColour);
		if (future.length) app.drawLines(future, futureColour);
		if (past.length) app.drawLines(past, elapsedColour);
		for (let i = 0; i < cardinals.length; i++) {
			const p = project(`sun-cardinal-${i}`, cardinals[i], labels[i]);
			if (p) output.push(p);
		}
		if (direction[1] > 0) {
			disc.set(...direction).normalize().mulScalar(radius).add(origin);
			const p = project('sun-disc', 'Sun', disc);
			if (p) output.push(p);
		}
	}
	return { sync, draw };
}
