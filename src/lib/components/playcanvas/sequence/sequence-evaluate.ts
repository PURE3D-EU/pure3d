import { Matrix4, Quaternion, Vector3 } from 'three';
import { solarPosition, worldSunDirection } from '../authoring/solar';
import { sunTimeInstant, sunTimeParts } from './sun-time';
import { MAX_SEQUENCE_SECONDS } from './sequence-model';
import { evaluateInspection } from './inspection/inspection';
import { sampleSvxTransition } from './svx-reading';
import { modelTagDisplay } from './svx-tags';
import { blendSequenceVisual, mergeSequenceVisual } from './svx-visual';
import type { SequenceAssetSelections } from './svx-assets/choices';
import type { SequencePresentation } from './svx-presentation/presentation';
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
const cameraFov = (from: SequenceCamera, to: SequenceCamera, p: number) =>
	from.fov === undefined && to.fov === undefined ? undefined : mix(from.fov ?? 45, to.fov ?? 45, p);
const view: Blend<SequenceCamera | null> = (from, to, p) =>
	from && to
		? from.up || to.up
			? blendSvxCamera(from, to, p)
			: {
					position: point(from.position, to.position, p),
					target: point(from.target, to.target, p),
					fov: cameraFov(from, to, p)
				}
		: from;

/** Reconstruct a smooth view basis rather than linearly blending a pair of opposed up vectors. */
function blendSvxCamera(from: SequenceCamera, to: SequenceCamera, factor: number): SequenceCamera {
	const pose = (camera: SequenceCamera) => {
		const position = new Vector3(...camera.position);
		const target = new Vector3(...camera.target);
		const backward = position.clone().sub(target).normalize();
		const fallback = new Vector3(...(Math.abs(backward.y) > 0.99999 ? [0, 0, 1] : [0, 1, 0]));
		const up = camera.up ? new Vector3(...camera.up).normalize() : fallback;
		const basis = new Matrix4().lookAt(
			position,
			target,
			up.lengthSq() < 0.000001 || Math.abs(up.dot(backward)) > 0.99999 ? fallback : up
		);
		return {
			distance: position.distanceTo(target),
			rotation: new Quaternion().setFromRotationMatrix(basis)
		};
	};
	const a = pose(from);
	const b = pose(to);
	const rotation = a.rotation.slerp(b.rotation, factor);
	const target = point(from.target, to.target, factor);
	const position = new Vector3(0, 0, mix(a.distance, b.distance, factor))
		.applyQuaternion(rotation)
		.add(new Vector3(...target))
		.toArray();
	const up = new Vector3(0, 1, 0).applyQuaternion(rotation).toArray();
	return { position, target, up, fov: cameraFov(from, to, factor) };
}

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

function mergeAssetSelections(base?: SequenceAssetSelections, patch?: SequenceAssetSelections) {
	if (!base || !patch) return patch ?? base;
	if (!patch.models) return { ...base, ...patch };
	const models = { ...base.models };
	for (const [id, row] of Object.entries(patch.models)) models[id] = { ...models[id], ...row };
	return { ...base, ...patch, models };
}

function mergePresentation(base?: SequencePresentation, patch?: SequencePresentation) {
	if (!base || !patch) return patch ?? base;
	return {
		interface: patch.interface ? { ...base.interface, ...patch.interface } : base.interface,
		ar: patch.ar ? { ...base.ar, ...patch.ar } : base.ar
	};
}

function displayTags(frame: EvaluatedSequence): EvaluatedSequence {
	return {
		...frame,
		instances: frame.instances.map((instance) => {
			const tag = instance.tagState;
			return tag
				? {
						...instance,
						...modelTagDisplay(
							instance.modelTags,
							tag.activeTags,
							tag.visible,
							tag.opacity,
							tag.materialOverride
						)
					}
				: instance;
		})
	};
}

/** Change only the light on the current view. Never seek the camera, actors or sound. */
export function previewSunTime(
	document: SequenceDocument,
	frame: EvaluatedSequence,
	minutesUTC: number
): EvaluatedSequence {
	const { location, sun, north } = frame.environment;
	if (!sun?.enabled || !location) return frame;
	const instant = sunTimeInstant(sun.date, minutesUTC);
	const position = solarPosition(location.latitude, location.longitude, sun.date, minutesUTC);
	if (instant === null || !position) return frame;
	const settings = { ...sun, minutesUTC };
	const environment = { ...frame.environment, sun: settings };
	const keys = document.sunTimeKeys;
	// A single linear day study also has an unambiguous colour and exposure track.
	if (keys?.length === 2 && (!keys[1].easing || keys[1].easing === 'linear')) {
		const [start, end] = keys;
		const first = sunTimeParts(start.value);
		const last = sunTimeParts(end.value);
		if (first.date === sun.date && last.date === sun.date && end.value > start.value) {
			const ratio = (minutesUTC - first.minutesUTC) / (last.minutesUTC - first.minutesUTC);
			const at = mix(start.time, end.time, Math.min(1, Math.max(0, ratio)));
			// A daylight-to-night study has no authored dawn. Blend the two endpoints by
			// solar elevation so midnight and the first authored minute stay continuous.
			let darkness = 0;
			if (ratio < 0) {
				const elevationAt = (minute: number) =>
					solarPosition(location.latitude, location.longitude, sun.date, minute)?.elevation;
				const morning = elevationAt(first.minutesUTC);
				const night = elevationAt(last.minutesUTC);
				if (morning && morning > 0 && night && night < 0) {
					const twilight = Math.max(night, -9);
					darkness = Math.min(
						1,
						Math.max(0, (morning - position.elevation) / (morning - twilight))
					);
				}
			}
			function light<T>(initial: T, keys: SequenceKey<T>[], blend: Blend<T>) {
				const value = sample(at, initial, keys, blend).value;
				return darkness
					? blend(value, sample(end.time, initial, keys, blend).value, darkness)
					: value;
			}
			const tracks = document.environmentTracks;
			if (tracks.background?.length)
				environment.background = light(document.environment.background, tracks.background, colour);
			for (const field of ['ambient', 'keyIntensity', 'exposure'] as const) {
				if (tracks[field]?.length)
					environment[field] = light(document.environment[field], tracks[field], mix);
			}
		}
	}
	return {
		...frame,
		environment,
		sunTimeUTC: instant,
		sunDirection: worldSunDirection({ ...location, ...settings, heading: north }, position)
	};
}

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
	const baseSun = getEnv('sun').value;
	const firstSunKey = document.sunTimeKeys?.[0];
	// This is main-ruler time, so waits and manual reading do not run the solar clock.
	// An explicitly authored manual-step Sun setting still wins, including turning it off.
	const sunTimeUTC =
		firstSunKey && manual?.environment?.sun === undefined
			? Math.round(sample(time, firstSunKey.value, document.sunTimeKeys, mix).value)
			: undefined;
	const sun =
		baseSun && sunTimeUTC !== undefined ? { ...baseSun, ...sunTimeParts(sunTimeUTC) } : baseSun;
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
			const opacity =
				override?.opacity ?? sample(time, baseline.opacity, tracks.opacity, mix).value;
			const visible = override?.visible ?? sample(time, baseline.visible, tracks.visible).value;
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
				opacity,
				visible,
				tagState: instance.modelTags
					? {
							visible,
							opacity,
							activeTags: options.activeTags,
							materialOverride:
								activeStop?.modelTagOverrides &&
								Object.hasOwn(activeStop.modelTagOverrides, instance.id)
									? activeStop.modelTagOverrides[instance.id]
									: instance.modelTags.materialOverride
						}
					: undefined,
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
		visual: mergeSequenceVisual(document.visual, activeStop?.visual),
		assetSelections: mergeAssetSelections(document.assetSelections, activeStop?.assetSelections),
		presentation: mergePresentation(document.presentation, activeStop?.presentation),
		camera: camera && {
			...camera,
			position: copyPoint(camera.position),
			target: copyPoint(camera.target),
			up: camera.up && copyPoint(camera.up)
		},
		environment,
		sunDirection: solar && solarPoint ? worldSunDirection(solar, solarPoint) : null,
		sunTimeUTC,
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
		return displayTags(destination);
	const { progress, factor, switched } = sampleSvxTransition(
		manual.transition,
		options.transitionSeconds
	);
	if (progress >= 1) return displayTags(destination);
	const from = options.transitionFrom;
	const current = switched ? destination : from;
	const a = from.environment;
	const b = destination.environment;
	const previous = new Map(from.instances.map((instance) => [instance.id, instance]));
	const blendedInstances = destination.instances.map((next) => {
		const prior = previous.get(next.id);
		if (!prior) return next;
		const resolved = switched ? next : prior;
		const rawVisible = resolved.tagState?.visible ?? resolved.visible;
		const rawOpacity = Math.min(
			1,
			Math.max(
				0,
				mix(
					prior.tagState?.opacity ?? prior.opacity,
					next.tagState?.opacity ?? next.opacity,
					factor
				)
			)
		);
		return {
			...resolved,
			position: point(prior.position, next.position, factor),
			rotation: prior.rotation.map((n, i) => angle(n, next.rotation[i], factor)) as SequencePoint,
			scale: point(prior.scale, next.scale, factor).map((n) =>
				Math.max(0.000001, n)
			) as SequencePoint,
			opacity: rawOpacity,
			visible: rawVisible,
			tagState: resolved.tagState && {
				...resolved.tagState,
				opacity: rawOpacity,
				visible: rawVisible
			}
		};
	});
	return displayTags({
		...current,
		time,
		camera:
			from.camera && destination.camera
				? blendSvxCamera(from.camera, destination.camera, factor)
				: current.camera,
		instances: blendedInstances,
		visual: blendSequenceVisual(from.visual, destination.visual, factor, switched),
		sunDirection:
			!firstSunKey && from.sunDirection && destination.sunDirection
				? point(from.sunDirection, destination.sunDirection, factor)
				: current.sunDirection,
		environment: {
			...current.environment,
			background: colour(a.background, b.background, Math.min(1, Math.max(0, factor))),
			ambient: Math.max(0, mix(a.ambient, b.ambient, factor)),
			keyIntensity: Math.max(0, mix(a.keyIntensity, b.keyIntensity, factor)),
			keyAzimuth: angle(a.keyAzimuth, b.keyAzimuth, factor),
			keyElevation: mix(a.keyElevation, b.keyElevation, factor),
			exposure: Math.max(0.01, mix(a.exposure, b.exposure, factor)),
			north: angle(a.north, b.north, factor)
		}
	});
}
