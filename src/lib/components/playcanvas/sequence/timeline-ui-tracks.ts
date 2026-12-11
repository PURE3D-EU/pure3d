import type {
	SequenceAnimation,
	SequenceAudioClip,
	SequenceDocument,
	SequenceEnvironment,
	SequenceInstance,
	SequenceKey,
	SequenceStoryClip
} from './sequence-model';
import { labelSunTime } from './sun-time';

type ModelTrack = keyof Omit<SequenceInstance['tracks'], 'animation'>;
type EnvironmentTrack = keyof SequenceEnvironment;
export type TimelineTrack =
	| { kind: 'model'; instanceId: string; field: ModelTrack }
	| { kind: 'animation'; instanceId: string }
	| { kind: 'environment'; field: EnvironmentTrack }
	| { kind: 'sun-time' }
	| { kind: 'camera' | 'stops' | 'audio' | 'story' };

export type TimelineValue =
	| SequenceEnvironment[EnvironmentTrack]
	| SequenceInstance['baseline'][ModelTrack]
	| NonNullable<SequenceDocument['camera']>;
export type TimelineKey = SequenceKey<TimelineValue>;
export type ItemId = string | number;
export type TimelineItem = {
	id: ItemId;
	start: number;
	end?: number;
	label: string;
	key?: TimelineKey;
	animation?: SequenceAnimation;
	wait?: boolean;
	linked?: boolean;
	level: number;
};

export const modelTracks = Object.entries({
	position: 'Position',
	rotation: 'Rotation',
	scale: 'Scale',
	opacity: 'Opacity',
	visible: 'Visibility'
}) as [ModelTrack, string][];

export const environmentTracks = Object.entries({
	background: 'Background',
	ambient: 'Ambient light',
	keyIntensity: 'Key light',
	keyAzimuth: 'Key azimuth',
	keyElevation: 'Key elevation',
	exposure: 'Exposure',
	grid: 'Grid',
	ground: 'Ground',
	north: 'North offset',
	location: 'Location',
	sun: 'Simulated sun',
	soundtrack: 'Soundtrack'
}) as [EnvironmentTrack, string][];

export function trackId(track: TimelineTrack) {
	if (track.kind === 'model') return `model:${track.field}:${track.instanceId}`;
	if (track.kind === 'animation') return `animation:${track.instanceId}`;
	return track.kind === 'environment' ? `environment:${track.field}` : track.kind;
}

export function instanceFor(doc: SequenceDocument, track: TimelineTrack) {
	return 'instanceId' in track
		? doc.instances.find(({ id }) => id === track.instanceId)
		: undefined;
}

export function keyframes(doc: SequenceDocument, track: TimelineTrack): TimelineKey[] {
	if (track.kind === 'camera') return doc.cameraKeys;
	if (track.kind === 'sun-time') return doc.sunTimeKeys ?? [];
	if (track.kind === 'environment') return doc.environmentTracks[track.field] ?? [];
	if (track.kind === 'model') return instanceFor(doc, track)?.tracks[track.field] ?? [];
	return [];
}

export function writeKeys(doc: SequenceDocument, track: TimelineTrack, keys: TimelineKey[]) {
	// Each row only reads and writes values of its own property.
	const sorted = keys.toSorted((a, b) => a.time - b.time);
	if (track.kind === 'camera')
		return { ...doc, cameraKeys: sorted as SequenceDocument['cameraKeys'] };
	if (track.kind === 'sun-time')
		return { ...doc, sunTimeKeys: sorted.length ? (sorted as SequenceKey<number>[]) : undefined };
	if (track.kind === 'environment')
		return { ...doc, environmentTracks: { ...doc.environmentTracks, [track.field]: sorted } };
	if (track.kind === 'model')
		return {
			...doc,
			instances: doc.instances.map((instance) =>
				instance.id === track.instanceId
					? { ...instance, tracks: { ...instance.tracks, [track.field]: sorted } }
					: instance
			)
		};
	return doc;
}

type AnimationTrack = Extract<TimelineTrack, { kind: 'animation' }>;
function animationKeys(doc: SequenceDocument, track: AnimationTrack) {
	return (instanceFor(doc, track)?.tracks.animation ?? []).toSorted((a, b) => a.time - b.time);
}

export function animationRanges(doc: SequenceDocument, track: AnimationTrack): TimelineItem[] {
	const keys = animationKeys(doc, track);
	return keys.flatMap(({ time, value }, i) =>
		value
			? [
					{
						id: time,
						start: time,
						end: keys[i + 1]?.time ?? doc.duration,
						label: value.clip,
						animation: value,
						level: 0
					}
				]
			: []
	);
}

export function writeAnimation(
	doc: SequenceDocument,
	track: AnimationTrack,
	old: TimelineItem | undefined,
	next?: { start: number; end: number; value: SequenceAnimation }
): SequenceDocument {
	if (
		next &&
		animationRanges(doc, track).some(
			(other) =>
				other.id !== old?.id && next.start < (other.end ?? other.start) && next.end > other.start
		)
	)
		throw new Error('Animation ranges for the same model cannot overlap.');
	const original = animationKeys(doc, track);
	let keys = original;
	if (old) {
		const before = original[original.findIndex(({ time }) => time === old.start) - 1];
		keys = original.filter(
			({ time, value }) => time !== old.start && !(time === old.end && value === null)
		);
		// Moving a clip must not extend an adjacent clip into the vacated range.
		if (before?.value) keys.push({ time: old.start, value: null, easing: 'cut' });
	}
	if (next) {
		keys = keys.filter(
			({ time, value }) =>
				time !== next.start && !(value === null && time > next.start && time < next.end)
		);
		keys.push({ time: next.start, value: next.value, easing: 'cut' });
		if (!keys.some(({ time }) => time === next.end))
			keys.push({ time: next.end, value: null, easing: 'cut' });
	}
	return {
		...doc,
		instances: doc.instances.map((instance) =>
			instance.id === track.instanceId
				? {
						...instance,
						tracks: { ...instance.tracks, animation: keys.toSorted((a, b) => a.time - b.time) }
					}
				: instance
		)
	};
}

export function cuesFor(
	doc: SequenceDocument,
	kind: 'audio' | 'story',
	manualStopId: string | null
) {
	return doc[kind].filter((cue) => {
		const stop = cue.stopId ? doc.stops.find(({ id }) => id === cue.stopId) : undefined;
		return stop?.time === null ? cue.stopId === manualStopId : manualStopId === null;
	});
}

export function cueLabel(cue: SequenceAudioClip | SequenceStoryClip) {
	if ('title' in cue) return cue.title;
	try {
		return decodeURIComponent(
			new URL(cue.url).pathname.split('/').filter(Boolean).at(-1) ?? 'Audio'
		);
	} catch {
		return 'Audio';
	}
}

export function timelineItems(
	doc: SequenceDocument,
	track: TimelineTrack,
	manualStopId: string | null
): TimelineItem[] {
	if (track.kind === 'audio' || track.kind === 'story') {
		const ends: number[] = [];
		return cuesFor(doc, track.kind, manualStopId)
			.toSorted((a, b) => a.start - b.start)
			.map((cue) => {
				const found = ends.findIndex((end) => end <= cue.start);
				const level = found < 0 ? ends.length : found;
				ends[level] = cue.end;
				return { ...cue, label: cueLabel(cue), linked: !!cue.stopId, level };
			});
	}
	if (manualStopId) return [];
	if (track.kind === 'stops') {
		const levels = new Map<number, number>();
		return doc.stops
			.filter(({ time }) => time !== null)
			.toSorted((a, b) => a.time! - b.time!)
			.map((stop) => {
				const start = stop.time!;
				const level = levels.get(start) ?? 0;
				levels.set(start, level + 1);
				return { id: stop.id, start, label: stop.label, wait: stop.mode === 'wait', level };
			});
	}
	if (track.kind === 'animation') return animationRanges(doc, track);
	return keyframes(doc, track).map((key) => ({
		id: key.time,
		start: key.time,
		label: track.kind === 'sun-time' && typeof key.value === 'number' ? labelSunTime(key.value) : 'Keyframe',
		key,
		level: 0
	}));
}
