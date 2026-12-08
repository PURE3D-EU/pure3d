import { solarPosition, worldSunDirection } from '../authoring/solar';
import { MAX_SEQUENCE_SECONDS } from './sequence-model';
import { evaluateInspection } from './inspection/inspection';
import { sampleSvxTransition } from './svx-reading';
import { blendSequenceVisual } from './svx-visual';
import type {
	EvaluatedInstance,
	EvaluatedSequence,
	SequenceCamera,
	SequenceDocument,
	SequenceEasing,
	SequenceEvaluationOptions,
	SequenceInterval,
	SequenceKey,
	SequencePoint
} from './sequence-model';

type Blend<T> = (from: T, to: T, progress: number) => T;

const mix: Blend<number> = (from, to, p) => from + (to - from) * p;
const point: Blend<SequencePoint> = (from, to, p) => [
	mix(from[0], to[0], p),
	mix(from[1], to[1], p),
	mix(from[2], to[2], p)
];
const angle: Blend<number> = (from, to, p) =>
	from + (((((to - from + 180) % 360) + 360) % 360) - 180) * p;
const colour: Blend<string> = (from, to, p) =>
	'#' +
	[1, 3, 5]
		.map((index) =>
			Math.round(
				mix(parseInt(from.slice(index, index + 2), 16), parseInt(to.slice(index, index + 2), 16), p)
			)
				.toString(16)
				.padStart(2, '0')
		)
		.join('');
const view: Blend<SequenceCamera | null> = (from, to, p) =>
	from && to
		? {
				position: point(from.position, to.position, p),
				target: point(from.target, to.target, p),
				fov:
					from.fov === undefined && to.fov === undefined
						? undefined
						: mix(from.fov ?? 45, to.fov ?? 45, p)
			}
		: from;

/** Manual reader selection is explicit. Otherwise the latest timed marker owns the step. */
export function activeSequenceStop(document: SequenceDocument, time: number, manualId?: string) {
	const manual = document.stops.find((stop) => stop.time === null && stop.id === manualId);
	if (manual) return manual;
	let result: SequenceDocument['stops'][number] | undefined;
	for (const stop of document.stops)
		if (stop.time !== null && stop.time <= time && (!result || stop.time >= result.time!))
			result = stop;
	return result;
}

const presets = {
	'ease-in': [0.42, 0, 1, 1],
	'ease-out': [0, 0, 0.58, 1],
	'ease-in-out': [0.42, 0, 0.58, 1]
};

/** CSS-style Bézier easing: solve x for the curve parameter, then read y. */
export function sequenceEase(easing: SequenceEasing | undefined, progress: number): number {
	const p = Math.min(1, Math.max(0, progress));
	if (p === 0 || p === 1 || !easing || easing === 'linear') return p;
	if (easing === 'cut') return 0;
	const [x1, y1, x2, y2] = typeof easing === 'string' ? presets[easing] : easing.points;
	const cubic = (a: number, b: number, t: number) =>
		3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 22; i++) {
		const mid = (lo + hi) / 2;
		if (cubic(x1, x2, mid) < p) lo = mid;
		else hi = mid;
	}
	return cubic(y1, y2, (lo + hi) / 2);
}

function sample<T>(
	time: number,
	baseline: T,
	keys: SequenceKey<T>[] | undefined,
	blend?: Blend<T>,
	stopKeys: SequenceKey<T>[] = []
): { value: T; since: number } {
	let left: SequenceKey<T> | undefined;
	let right: SequenceKey<T> | undefined;
	const find = (key: SequenceKey<T>) => {
		if (key.time <= time) {
			if (!left || left.time <= key.time) left = key;
		} else if (!right || key.time <= right.time) right = key;
	};
	// Authored keys win ties over stop snapshots. No reliance on editor array ordering.
	for (const key of stopKeys) find(key);
	for (const key of keys ?? []) find(key);
	const from = left ?? { value: baseline, time: 0 };
	if (!blend || !right || from.time === time || right.easing === 'cut')
		return { value: from.value, since: from.time };
	return {
		value: blend(
			from.value,
			right.value,
			sequenceEase(right.easing, (time - from.time) / (right.time - from.time))
		),
		since: from.time
	};
}

const copyPoint = (value: SequencePoint): SequencePoint => [...value];
const seconds = (value: number, maximum: number) =>
	Math.min(maximum, Math.max(0, Number.isNaN(value) ? 0 : value));

/** Evaluate a validated document or typed editor draft; no playback history or engine state. */
export function evaluateSequence(
	document: SequenceDocument,
	playhead: number,
	options: SequenceEvaluationOptions = {}
): EvaluatedSequence {
	const time = seconds(playhead, document.duration);
	const activeStop = activeSequenceStop(document, time, options.manualStopId);
	const manual = activeStop?.time === null ? activeStop : undefined;
	const inspection = evaluateInspection(document.inspection, activeStop?.id);
	const manualTime = seconds(options.manualTime ?? 0, MAX_SEQUENCE_SECONDS);
	const stopKeys = <T>(
		select: (stop: SequenceDocument['stops'][number]) => T | undefined,
		cameraTrack = false
	) =>
		document.stops.flatMap((stop): SequenceKey<T>[] => {
			if (stop.time === null) return [];
			const value = select(stop);
			return value === undefined
				? []
				: [{ time: stop.time, value, easing: (cameraTrack && stop.cameraEasing) || 'cut' }];
		});
	const timelineCamera =
		manual?.camera !== undefined
			? manual.camera
			: sample(
					time,
					document.camera,
					document.cameraKeys,
					view,
					stopKeys((stop) => stop.camera, true)
				).value;
	const camera = inspection?.camera ?? timelineCamera;
	const getEnv = <K extends keyof SequenceDocument['environment']>(
		field: K,
		blend?: Blend<SequenceDocument['environment'][K]>
	) => {
		const override: SequenceDocument['environment'][K] | undefined = manual?.environment?.[field];
		return override === undefined
			? sample<SequenceDocument['environment'][K]>(
					time,
					document.environment[field],
					document.environmentTracks[field],
					blend,
					stopKeys<SequenceDocument['environment'][K]>((stop) => stop.environment?.[field])
				)
			: { value: override, since: time - manualTime };
	};
	const soundtrack = getEnv('soundtrack');
	const location = getEnv('location').value;
	const sun = getEnv('sun').value;
	const environment = {
		grid: getEnv('grid').value,
		ground: getEnv('ground').value,
		background: getEnv('background', colour).value,
		ambient: getEnv('ambient', mix).value,
		keyIntensity: getEnv('keyIntensity', mix).value,
		keyAzimuth: getEnv('keyAzimuth', angle).value,
		keyElevation: getEnv('keyElevation', mix).value,
		exposure: getEnv('exposure', mix).value,
		north: getEnv('north', angle).value,
		location: location && { ...location },
		sun: sun && { ...sun },
		soundtrack: soundtrack.value && { ...soundtrack.value }
	};
	const solar =
		sun?.enabled && location ? { ...location, ...sun, heading: environment.north } : null;
	const solarPoint =
		solar && solarPosition(solar.latitude, solar.longitude, solar.date, solar.minutesUTC);
	const instances = document.instances.map(
		({ baseline, tracks, asset, ...instance }): EvaluatedInstance => {
			const animation = sample(time, null, tracks.animation);
			const override =
				activeStop?.objects && Object.hasOwn(activeStop.objects, instance.id)
					? activeStop.objects[instance.id]
					: undefined;
			return {
				...instance,
				asset: { ...asset },
				position: copyPoint(
					override?.position ?? sample(time, baseline.position, tracks.position, point).value
				),
				rotation: copyPoint(
					override?.rotation ?? sample(time, baseline.rotation, tracks.rotation, point).value
				),
				scale: copyPoint(
					override?.scale ?? sample(time, baseline.scale, tracks.scale, point).value
				),
				opacity: override?.opacity ?? sample(time, baseline.opacity, tracks.opacity, mix).value,
				visible: override?.visible ?? sample(time, baseline.visible, tracks.visible).value,
				// Renderer wraps or clamps this absolute sample against the resolved clip's duration.
				animation: animation.value && {
					...animation.value,
					time: animation.value.offset + (time - animation.since) * animation.value.speed
				}
			};
		}
	);

	const manualIds = new Set(
		document.stops.filter((stop) => stop.time === null).map((stop) => stop.id)
	);
	const cueTime = ({ start, end, stopId }: SequenceInterval) => {
		const clock =
			stopId && manualIds.has(stopId) ? (stopId === manual?.id ? manualTime : -1) : time;
		return clock >= start && clock < end ? clock - start : null;
	};
	const destination: EvaluatedSequence = {
		time,
		activeStopId: activeStop?.id ?? null,
		inspection,
		visual: manual?.visual ?? sample(time, document.visual, undefined, undefined, stopKeys((stop) => stop.visual)).value,
		camera: camera && {
			...camera,
			position: copyPoint(camera.position),
			target: copyPoint(camera.target)
		},
		environment,
		sunDirection: solar && solarPoint ? worldSunDirection(solar, solarPoint) : null,
		instances,
		stops: document.stops
			.filter((stop) => stop === manual || stop.time === time)
			.map(({ id, label, time, mode }) => ({ id, label, time, mode })),
		activeAudio: document.audio.flatMap((clip) => {
			const time = cueTime(clip);
			return time === null
				? []
				: [{ ...clip, position: clip.position && copyPoint(clip.position), time }];
		}),
		activeStory: document.story
			.filter((clip) => cueTime(clip) !== null)
			.map((clip) => ({ ...clip, anchor: clip.anchor && copyPoint(clip.anchor) })),
		soundtrack: soundtrack.value && { ...soundtrack.value, time: time - soundtrack.since }
	};
	if (!manual?.transition || !options.transitionFrom || options.transitionSeconds === undefined)
		return destination;
	const { progress, factor, switched } = sampleSvxTransition(manual.transition, options.transitionSeconds);
	if (progress >= 1) return destination;
	const from = options.transitionFrom;
	const current = switched ? destination : from;
	const a = from.environment;
	const b = destination.environment;
	const previous = new Map(from.instances.map((instance) => [instance.id, instance]));
	const instances = destination.instances.map((next) => {
		const prior = previous.get(next.id);
		if (!prior) return next;
		return {
			...(switched ? next : prior),
			position: point(prior.position, next.position, factor),
			rotation: prior.rotation.map((n, i) => angle(n, next.rotation[i], factor)) as SequencePoint,
			scale: point(prior.scale, next.scale, factor).map((n) => Math.max(0.000001, n)) as SequencePoint,
			opacity: Math.min(1, Math.max(0, mix(prior.opacity, next.opacity, factor)))
		};
	});
	return {
		...current,
		time,
		camera: from.camera && destination.camera ? view(from.camera, destination.camera, factor) : current.camera,
		instances,
		visual: blendSequenceVisual(from.visual, destination.visual, factor, switched),
		sunDirection: from.sunDirection && destination.sunDirection
			? point(from.sunDirection, destination.sunDirection, factor)
			: current.sunDirection,
		environment: {
			...current.environment,
			background: colour(a.background, b.background, Math.min(1, Math.max(0, factor))),
			ambient: Math.max(0, mix(a.ambient, b.ambient, factor)),
			keyIntensity: Math.max(0, mix(a.keyIntensity, b.keyIntensity, factor)),
			keyAzimuth: angle(a.keyAzimuth, b.keyAzimuth, factor),
			keyElevation: mix(a.keyElevation, b.keyElevation, factor),
			exposure: Math.max(0.1, mix(a.exposure, b.exposure, factor)),
			north: angle(a.north, b.north, factor)
		}
	};
}
