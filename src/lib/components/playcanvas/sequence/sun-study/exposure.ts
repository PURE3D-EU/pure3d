import {
	solarPosition,
	validCoordinates,
	validSolarDate,
	worldSunDirection
} from '../../authoring/solar';
import { exposureRaycaster, makeExposureBvh, type ExposureBvh } from './exposure-bvh';

export const MAX_EXPOSURE_TRIANGLES = 600_000;
export const MAX_EXPOSURE_PROBES = 4096;
export const SUN_EXPOSURE_STEP_MINUTES = 10;

export type SunExposureOptions = {
	/** Immutable packed world-space triangles (nine XYZ scalars each, in metres).
	 * Include every supported visible opaque blocker; winding identifies exposed fronts.
	 * Use a new buffer on any placement, visibility or geometry change. */
	triangles: Float32Array;
	latitude: number;
	longitude: number;
	/** YYYY-MM-DD in UTC; use 1440 to end at the following midnight. */
	date: string;
	/** Same heading in degrees as SequenceEnvironment.north. */
	northOffset: number;
	startMinute: number;
	endMinute: number;
	signal?: AbortSignal;
	onProgress?: (fraction: number) => void;
};

export type ExposureResult = {
	/** One XYZ triple per sample; positions in scene metres. */
	positions: Float32Array;
	normals: Float32Array;
	/** One estimated number of direct-sun minutes per sample. Divide by 60 for hours. */
	minutes: Float32Array;
	/** One sRGB byte triple per sample. */
	colours: Uint8Array;
	intervalMinutes: number;
	stepMinutes: number;
	timeSamples: number;
	triangleCount: number;
	legend: { minutes: number; colour: string }[];
};

type Point = [number, number, number];
type Prepared = { area: Float64Array; bvh: ExposureBvh };
// The stage owns the snapshot. Releasing/replacing its array also drops the acceleration cache.
const preparedBySnapshot = new WeakMap<Float32Array, Prepared>();
const palette: Point[] = [
	[68, 1, 84],
	[59, 82, 139],
	[33, 145, 140],
	[94, 201, 98],
	[253, 231, 37]
];

function checkpoints({ signal, onProgress }: SunExposureOptions) {
	const scheduler = (globalThis as typeof globalThis & {
		scheduler?: { yield?: () => Promise<void> };
	}).scheduler;
	let deadline = performance.now() + 8;
	return (fraction: number) => {
		signal?.throwIfAborted();
		if (performance.now() < deadline) return;
		onProgress?.(fraction);
		const rest = scheduler?.yield?.() ?? new Promise<void>((resolve) => setTimeout(resolve, 0));
		return rest.then(() => {
			signal?.throwIfAborted();
			deadline = performance.now() + 8;
		});
	};
}

function faceNormal(data: Float32Array, a: number, out: Point) {
	const ux = data[a + 3] - data[a];
	const uy = data[a + 4] - data[a + 1];
	const uz = data[a + 5] - data[a + 2];
	const vx = data[a + 6] - data[a];
	const vy = data[a + 7] - data[a + 1];
	const vz = data[a + 8] - data[a + 2];
	out[0] = uy * vz - uz * vy;
	out[1] = uz * vx - ux * vz;
	out[2] = ux * vy - uy * vx;
	return Math.hypot(...out);
}

async function prepare(
	triangles: Float32Array,
	check: ReturnType<typeof checkpoints>
): Promise<Prepared> {
	const cached = preparedBySnapshot.get(triangles);
	if (cached) return cached;
	const count = triangles.length / 9;
	const area = new Float64Array(count);
	const normal: Point = [0, 0, 0];
	let total = 0;
	for (let i = 0; i < count; i++) {
		const offset = i * 9;
		for (let j = offset; j < offset + 9; j++)
			if (!Number.isFinite(triangles[j]))
				throw new Error('The scene contains non-finite world-space triangle coordinates.');
		total += faceNormal(triangles, offset, normal);
		area[i] = total;
		if ((i & 1023) === 0) {
			const rest = check((i / count) * 0.1);
			if (rest) await rest;
		}
	}
	if (!total) throw new Error('The scene has no non-degenerate opaque triangle surfaces to sample.');
	const bvh = await makeExposureBvh(triangles, (n) => check(0.1 + n * 0.4));
	const result = { area, bvh };
	preparedBySnapshot.set(triangles, result);
	return result;
}

const fraction = (n: number) => n % 1;
const hex = (rgb: Point) => '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('');

/**
 * Weighted time bins, area-stratified triangle probes and positive-length world occlusion rays.
 * Assumes static opaque geometry and a geometric horizon. No atmosphere, weather or heat model.
 */
export async function computeSunExposure(options: SunExposureOptions): Promise<ExposureResult> {
	const { triangles, latitude, longitude, date, northOffset, startMinute, endMinute, signal } =
		options;
	signal?.throwIfAborted();
	if (
		typeof latitude !== 'number' ||
		typeof longitude !== 'number' ||
		!validCoordinates(latitude, longitude) ||
		typeof date !== 'string' ||
		!validSolarDate(date) ||
		!Number.isFinite(northOffset) ||
		!Number.isInteger(startMinute) ||
		!Number.isInteger(endMinute) ||
		startMinute < 0 ||
		endMinute > 1440 ||
		startMinute >= endMinute
	)
		throw new Error('Choose a valid location, north heading, UTC date and same-day time interval.');
	const triangleCount = triangles instanceof Float32Array ? triangles.length / 9 : 0;
	if (!Number.isInteger(triangleCount) || triangleCount < 1)
		throw new Error('This sunlight study needs a complete, non-empty world triangle buffer.');
	if (triangleCount > MAX_EXPOSURE_TRIANGLES)
		throw new Error(
			`This sunlight study supports up to ${MAX_EXPOSURE_TRIANGLES.toLocaleString('en-GB')} triangles.`
		);
	const intervalMinutes = endMinute - startMinute;
	const stepMinutes = Math.min(SUN_EXPOSURE_STEP_MINUTES, intervalMinutes);
	const timeSamples = Math.ceil(intervalMinutes / stepMinutes);
	const daylight: { direction: Point; inverse: Point; weight: number }[] = [];
	for (let start = startMinute; start < endMinute; start += stepMinutes) {
		const weight = Math.min(stepMinutes, endMinute - start);
		const minutesUTC = start + Math.floor(weight / 2);
		const position = solarPosition(latitude, longitude, date, minutesUTC);
		if (!position || position.up <= 0) continue;
		const direction = worldSunDirection(
			{ latitude, longitude, date, minutesUTC, heading: northOffset },
			position
		);
		daylight.push({
			direction,
			inverse: [1 / direction[0], 1 / direction[1], 1 / direction[2]],
			weight
		});
	}

	const check = checkpoints(options);
	options.onProgress?.(0);
	const { area, bvh } = await prepare(triangles, check);
	signal?.throwIfAborted();
	options.onProgress?.(0.5);
	const blocked = exposureRaycaster(triangles, bvh);
	const totalArea = area[area.length - 1];
	const samples = Math.min(MAX_EXPOSURE_PROBES, Math.max(256, triangleCount * 8));
	const positions = new Float32Array(samples * 3);
	const normals = new Float32Array(samples * 3);
	const colours = new Uint8Array(samples * 3);
	const minutes = new Float32Array(samples);
	const origin: Point = [0, 0, 0];
	const normal: Point = [0, 0, 0];
	let face = 0;
	for (let probe = 0; probe < samples; probe++) {
		// Stratify by physical area, not by vertex density. Irrational steps distribute probes
		// across barycentric coordinates, even if an entire interval lands on one large face.
		const target = ((probe + 0.5) / samples) * totalArea;
		while (face < triangleCount - 1 && area[face] <= target) {
			face++;
			if ((face & 1023) === 0) {
				const rest = check(0.5 + (0.5 * probe) / samples);
				if (rest) await rest;
			}
		}
		const offset = face * 9;
		const length = faceNormal(triangles, offset, normal);
		const r = Math.sqrt(fraction((probe + 1) * 0.6180339887498949));
		const s = fraction((probe + 1) * 0.414213562373095);
		const out = probe * 3;
		for (let axis = 0; axis < 3; axis++) {
			origin[axis] =
				(1 - r) * triangles[offset + axis] +
				r * (1 - s) * triangles[offset + 3 + axis] +
				r * s * triangles[offset + 6 + axis];
			normal[axis] /= length;
			positions[out + axis] = origin[axis];
			normals[out + axis] = normal[axis];
		}
		let light = 0;
		for (const { direction, inverse, weight } of daylight) {
			const facing =
				normal[0] * direction[0] + normal[1] * direction[1] + normal[2] * direction[2];
			if (facing > 1e-10 && !blocked(origin, direction, inverse, face)) light += weight;
			const rest = check(0.5 + (0.5 * probe) / samples);
			if (rest) await rest;
		}
		minutes[probe] = light;
		const scale = (light / intervalMinutes) * (palette.length - 1);
		const base = Math.min(Math.floor(scale), palette.length - 2);
		const mix = scale - base;
		for (let axis = 0; axis < 3; axis++)
			colours[out + axis] = Math.round(
				palette[base][axis] * (1 - mix) + palette[base + 1][axis] * mix
			);
		const rest = check(0.5 + (0.5 * (probe + 1)) / samples);
		if (rest) await rest;
	}
	signal?.throwIfAborted();
	options.onProgress?.(1);
	return {
		positions,
		normals,
		minutes,
		colours,
		intervalMinutes,
		stepMinutes,
		timeSamples,
		triangleCount,
		legend: palette.map((rgb, i) => ({
			minutes: (intervalMinutes * i) / (palette.length - 1),
			colour: hex(rgb)
		}))
	};
}
