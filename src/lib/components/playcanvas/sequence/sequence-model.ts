import { validSolarDate, type SunSettings } from '../authoring/solar';
import { publicUrl, type Tour } from '../authoring/tour-model';
import { MAX_STUDIO_CONTENT_HTML_LENGTH, sanitizeStudioContent } from '../content/studio-content';
import { readTourLibrary, type TourLibrary } from './library/tour-library';
import { validateSequenceVisual, type SequenceVisual } from './svx-visual';
import { readSvxTransition, type SvxTransition } from './svx-reading';
import { validateSequencePresentation, type SequencePresentation } from './svx-presentation/presentation';
import { validateSequenceAssetSelections, type SequenceAssetSelections } from './svx-assets/choices';
import { readSequenceSourceActions, type SequenceSourceAction } from './svx-actions';
import { readSvxModelTags, type SvxModelTags } from './svx-tags';
import { validSunTimeInstant } from './sun-time';
import {
	validateInspection,
	type SequenceInspection,
	type StepInspection
} from './inspection/inspection';

export const SEQUENCE_VERSION = 1;
export const MAX_SEQUENCE_SECONDS = 86_400;
export const MAX_SEQUENCE_BYTES = 2_000_000;
export const SNAPSHOT_FEATURES = [
	'navigation', 'reader', 'interface', 'viewer', 'tape', 'slicer', 'audio', 'models', 'environment'
] as const;
export type SnapshotFeature = (typeof SNAPSHOT_FEATURES)[number];
export const LEGACY_SNAPSHOT_FEATURES: readonly SnapshotFeature[] = ['navigation', 'models', 'environment'];

export type SequencePoint = [number, number, number];
export type SequenceCamera = { position: SequencePoint; target: SequencePoint; fov?: number; up?: SequencePoint };
/** Resolve only through the active workspace's asset registry, never as a URL. */
export type SequenceAssetRef = { kind: 'catalogue' | 'local' | 'edition' | 'published'; id: string };
export type SequenceEasing =
	| 'linear'
	| 'cut'
	| 'ease-in'
	| 'ease-out'
	| 'ease-in-out'
	| { type: 'cubic-bezier'; points: [number, number, number, number] };
/** Time is in seconds. Easing belongs to the segment entering this key. */
export type SequenceKey<T> = { time: number; value: T; easing?: SequenceEasing };
export type SequenceAnimation = { clip: string; speed: number; loop: boolean; offset: number };
export type SequenceTransform = {
	position: SequencePoint;
	rotation: SequencePoint;
	scale: SequencePoint;
	opacity: number;
	visible: boolean;
};
export type SequenceTracks<T> = { [K in keyof T]?: SequenceKey<T[K]>[] };
export type SequenceSourceUnits = 'unknown' | 'metres' | 'centimetres' | 'millimetres';
export type SequenceInstance = {
	id: string;
	label: string;
	asset: SequenceAssetRef;
	/** World coordinates are metres (+Y up); rotation uses PlayCanvas Euler angles in degrees. */
	baseline: SequenceTransform;
	/** Metres represented by one native asset unit, independent of animated scale. */
	metresPerUnit: number;
	sourceUnits?: SequenceSourceUnits;
	calibrated?: boolean;
	modelTags?: SvxModelTags;
	tracks: SequenceTracks<SequenceTransform & { animation: SequenceAnimation | null }>;
};
export type SequenceAudioSource = {
	url: string;
	transcript: string;
	credit: string;
	volume: number;
	loop: boolean;
};
export type SequenceEnvironment = {
	grid: boolean;
	ground: boolean;
	background: string;
	ambient: number;
	keyIntensity: number;
	keyAzimuth: number;
	keyElevation: number;
	exposure: number;
	north: number;
	location: { latitude: number; longitude: number } | null;
	sun: SunSettings | null;
	soundtrack: SequenceAudioSource | null;
};
export type TourMap = {
	instanceId: string;
	/** Use the asset's own origin instead of the bottom centre of its bounds. */
	modelOrigin?: boolean;
	/** Local atlas composited over the camera track, in seconds from this timed stop. */
	flyIn?: { atlas: 'dublin'; duration: number };
	place: string;
	latitude: number;
	longitude: number;
	heading: number;
	scale: number;
};
export type SequenceStop = {
	map?: TourMap;
	id: string;
	label: string;
	/** Null is a manual stop selected by the reader, not a synthetic timestamp. */
	time: number | null;
	mode: 'wait' | 'continue';
	camera?: SequenceCamera | null;
	cameraEasing?: SequenceEasing;
	transition?: SvxTransition;
	visual?: SequenceVisual;
	presentation?: SequencePresentation;
	assetSelections?: SequenceAssetSelections;
	modelTagOverrides?: Record<string, boolean>;
	environment?: Partial<SequenceEnvironment>;
	/** Optional per-step overrides. Instances missing from a snapshot follow their tracks. */
	objects?: Record<string, Partial<SequenceTransform>>;
};
export type SequenceInterval = {
	id: string;
	/** Absolute seconds, except for cues linked to manual stops (stop-local seconds). */
	start: number;
	end: number;
	stopId?: string;
};
export type SequenceAudioClip = SequenceInterval &
	SequenceAudioSource & {
		mode?: 'narration' | 'spatial';
		/** A model anchor uses raw asset coordinates; otherwise position is in scene metres. */
		instanceId?: string;
		position?: SequencePoint;
		radius?: number;
	};
export type SequenceStoryClip = SequenceInterval & {
	title: string;
	/** Plain-text fallback; never interpret this field as markup. */
	text: string;
	html?: string;
	label?: string;
	anchor?: SequencePoint;
	image?: string;
	alt?: string;
	citation?: string;
	source?: string;
	period?: string;
	place?: string;
};
export type SequenceDocument = {
	version: typeof SEQUENCE_VERSION;
	title: string;
	/** Absent preserves the original Studio capture; an empty selection captures no groups. */
	captureFeatures?: SnapshotFeature[];
	duration: number;
	instances: SequenceInstance[];
	camera: SequenceCamera | null;
	cameraKeys: SequenceKey<SequenceCamera>[];
	environment: SequenceEnvironment;
	environmentTracks: SequenceTracks<SequenceEnvironment>;
	/** Absolute UTC Unix milliseconds. Authored keys are whole minutes. */
	sunTimeKeys?: SequenceKey<number>[];
	visual?: SequenceVisual;
	presentation?: SequencePresentation;
	assetSelections?: SequenceAssetSelections;
	stops: SequenceStop[];
	audio: SequenceAudioClip[];
	story: SequenceStoryClip[];
	library?: TourLibrary;
	sourceActions?: SequenceSourceAction[];
	inspection?: SequenceInspection;
};

/** Evaluator contract: evaluateSequence(document, seconds, { manualStopId?, manualTime? })
 * returns a new scene snapshot. Transport owns pausing/continuing at wait markers.
 */
export type SequenceEvaluationOptions = {
	manualStopId?: string;
	manualTime?: number;
	transitionFrom?: EvaluatedSequence;
	transitionSeconds?: number;
	activeTags?: readonly string[];
};
export type EvaluatedAnimation = SequenceAnimation & { time: number };
export type EvaluatedInstance = Omit<SequenceInstance, 'baseline' | 'tracks'> &
	SequenceTransform & {
		animation: EvaluatedAnimation | null;
		/** Pre-filter pose and the tag selection used to evaluate a transient presentation. */
		tagState?: {
			visible: boolean; opacity: number; activeTags?: readonly string[]; materialOverride?: boolean
		};
	};
export type EvaluatedSequence = {
	time: number;
	camera: SequenceCamera | null;
	environment: SequenceEnvironment;
	visual?: SequenceVisual;
	presentation?: SequencePresentation;
	assetSelections?: SequenceAssetSelections;
	sunDirection: SequencePoint | null;
	/** Present for the sampled timeline track; never saved as an evaluated frame. */
	sunTimeUTC?: number;
	instances: EvaluatedInstance[];
	stops: SequenceStop[];
	activeStopId?: string | null;
	inspection?: StepInspection;
	activeAudio: (SequenceAudioClip & { time: number })[];
	activeStory: SequenceStoryClip[];
	soundtrack: (SequenceAudioSource & { time: number }) | null;
};

export function defaultSequenceTransform(): SequenceTransform {
	return { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], opacity: 1, visible: true };
}

const DEFAULT_AMBIENT_LIGHT = 1;

export function defaultSequenceEnvironment(): SequenceEnvironment {
	return {
		grid: true,
		ground: true,
		background: '#e5e5e5',
		ambient: DEFAULT_AMBIENT_LIGHT,
		keyIntensity: 1,
		keyAzimuth: 45,
		keyElevation: 45,
		exposure: 1,
		north: 0,
		location: null,
		sun: null,
		soundtrack: null
	};
}

export function createSequenceInstance(
	id: string,
	asset: SequenceAssetRef,
	label = id
): SequenceInstance {
	return {
		id,
		label,
		asset: { ...asset },
		baseline: defaultSequenceTransform(),
		metresPerUnit: 1,
		sourceUnits: 'unknown',
		calibrated: false,
		tracks: {}
	};
}

export function createSequence(title = 'Untitled sequence'): SequenceDocument {
	return {
		version: SEQUENCE_VERSION,
		title,
		duration: 30,
		instances: [],
		camera: null,
		cameraKeys: [],
		environment: defaultSequenceEnvironment(),
		environmentTracks: {},
		stops: [],
		audio: [],
		story: []
	};
}

type Read<T> = (value: unknown, path: string) => T;
type Readers<T> = { [K in keyof T]-?: Read<T[K]> };

function invalid(path: string, expected: string): never {
	throw new Error(`${path}: ${expected}.`);
}

function object(value: unknown, path: string): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value))
		invalid(path, 'expected an object');
	return value as Record<string, unknown>;
}

function shape<T>(value: unknown, path: string, readers: Readers<T>, partial: true): Partial<T>;
function shape<T>(value: unknown, path: string, readers: Readers<T>): T;
function shape<T>(value: unknown, path: string, readers: Readers<T>, partial = false): Partial<T> {
	const source = object(value, path);
	const result: Partial<T> = {};
	for (const key of Object.keys(readers) as (keyof T & string)[]) {
		const input = Object.hasOwn(source, key) ? source[key] : undefined;
		if (partial && input === undefined) continue;
		const field = readers[key](input, `${path}.${key}`);
		if (field !== undefined) result[key] = field;
	}
	return result;
}

const numeric =
	(min: number, max: number): Read<number> =>
	(value, path) => {
		if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
			invalid(path, `expected a number from ${min} to ${max}`);
		return value;
	};
const text =
	(max: number, required = false): Read<string> =>
	(value, path) => {
		if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
			invalid(path, `expected ${required ? 'non-empty ' : ''}text of at most ${max} characters`);
		return value;
	};
const choices =
	<const T extends string>(...options: T[]): Read<T> =>
	(value, path) => {
		if (!options.includes(value as T)) invalid(path, `expected ${options.join(' or ')}`);
		return value as T;
	};
const boolean: Read<boolean> = (value, path) => {
	if (typeof value !== 'boolean') invalid(path, 'expected true or false');
	return value;
};
const optional =
	<T>(read: Read<T>): Read<T | undefined> =>
	(value, path) =>
		value === undefined ? undefined : read(value, path);
const nullable =
	<T>(read: Read<T>): Read<T | null> =>
	(value, path) =>
		value === null ? null : read(value, path);
const array =
	<T>(limit: number, read: Read<T>): Read<T[]> =>
	(value, path) => {
		if (!Array.isArray(value) || value.length > limit)
			invalid(path, `expected a list of up to ${limit} entries`);
		return Array.from(value, (entry, i) => read(entry, `${path}[${i}]`));
	};
const identifier: Read<string> = (value, path) => {
	if (
		typeof value !== 'string' ||
		value.length > 100 ||
		!/^[a-z0-9]/i.test(value) ||
		/[^a-z0-9_-]/i.test(value)
	)
		invalid(path, 'expected a stored identifier, not a path or URL');
	return value;
};
const url: Read<string> = (value, path) => {
	const safe = typeof value === 'string' && publicUrl(value);
	if (!safe || !/^https:\/\/[^/]/i.test(safe))
		invalid(path, 'expected an absolute HTTPS URL without credentials');
	return safe;
};
const storyHtml: Read<string | undefined> = optional((value, path) => {
	const read = text(MAX_STUDIO_CONTENT_HTML_LENGTH);
	return read(sanitizeStudioContent(read(value, path)), path) || undefined;
});
const point =
	(min: number, max: number): Read<SequencePoint> =>
	(value, path) => {
		const result = array(3, numeric(min, max))(value, path);
		if (result.length !== 3) invalid(path, 'expected three coordinates');
		return [result[0], result[1], result[2]];
	};

const coordinate = point(-1e9, 1e9);
const degrees = numeric(-360, 360);
const opacity = numeric(0, 1);
const time = numeric(0, MAX_SEQUENCE_SECONDS);
const camera: Read<SequenceCamera> = (value, path) => {
	const pose = shape<SequenceCamera>(value, path, {
		position: coordinate,
		target: coordinate,
		fov: optional(numeric(1, 150)),
		up: optional(coordinate)
	});
	if (!pose.up) return pose;
	const [x, y, z] = pose.target.map((value, i) => value - pose.position[i]);
	const magnitude = Math.hypot(...pose.up);
	const look = Math.hypot(x, y, z);
	if (magnitude <= 1e-12 || look <= 1e-12)
		invalid(`${path}.up`, 'expected a usable camera up vector and look direction');
	const up = pose.up.map((component) => component / magnitude) as SequencePoint;
	const dot = (x * up[0] + y * up[1] + z * up[2]) / look;
	if (Math.abs(dot) > 1 - 1e-8) invalid(`${path}.up`, 'must not be parallel to the camera look direction');
	return { ...pose, up };
};
const transformReaders: Readers<SequenceTransform> = {
	position: coordinate,
	rotation: point(-36_000, 36_000),
	scale: point(0.000001, 10_000),
	opacity,
	visible: boolean
};
const animation: Read<SequenceAnimation> = (value, path) =>
	shape<SequenceAnimation>(value, path, {
		clip: text(300, true),
		speed: numeric(0.01, 100),
		loop: boolean,
		offset: time
	});
const audioReaders: Readers<SequenceAudioSource> = {
	url,
	transcript: text(20_000),
	credit: text(4000),
	volume: opacity,
	loop: boolean
};
const sun: Read<SunSettings> = (value, path) => {
	const result = shape<SunSettings>(value, path, {
		enabled: boolean,
		date: text(10),
		minutesUTC: numeric(0, 1439),
		castShadows: optional(boolean),
		shadowIntensity: optional(opacity),
		showPath: optional(boolean),
		showInReader: optional(boolean)
	});
	if (!validSolarDate(result.date) || !Number.isInteger(result.minutesUTC))
		invalid(path, 'expected a real YYYY-MM-DD date and a whole UTC minute');
	return result;
};
const environmentReaders: Readers<SequenceEnvironment> = {
	grid: boolean,
	ground: boolean,
	background(value, path) {
		if (typeof value !== 'string' || value.length !== 7 || !/^#[a-f0-9]{6}$/i.test(value))
			invalid(path, 'expected a six-digit hex colour');
		return value;
	},
	ambient: numeric(0, 5),
	keyIntensity: numeric(0, 10),
	keyAzimuth: degrees,
	keyElevation: numeric(-90, 90),
	exposure: numeric(0.01, 16),
	north: degrees,
	location: nullable((value, path) =>
		shape(value, path, { latitude: numeric(-90, 90), longitude: numeric(-180, 180) })
	),
	sun: nullable(sun),
	soundtrack: nullable((value, path) => shape<SequenceAudioSource>(value, path, audioReaders))
};
const easing: Read<SequenceEasing> = (value, path) => {
	if (typeof value === 'string')
		return choices('linear', 'cut', 'ease-in', 'ease-out', 'ease-in-out')(value, path);
	const curve = object(value, path);
	if (curve.type !== 'cubic-bezier') invalid(path, 'expected a cubic Bézier easing');
	const points = array(4, opacity)(curve.points, `${path}.points`);
	if (points.length !== 4) invalid(path, 'expected four control coordinates between 0 and 1');
	return { type: 'cubic-bezier', points: [points[0], points[1], points[2], points[3]] };
};

function keys<T>(duration: number, read: Read<T>): Read<SequenceKey<T>[]> {
	return (value, path) => {
		const result = array(1000, (key, keyPath) =>
			shape<SequenceKey<T>>(key, keyPath, {
				time: numeric(0, duration),
				value: read,
				easing: optional(easing)
			})
		)(value, path).sort((a, b) => a.time - b.time);
		if (result.some((key, index) => index > 0 && result[index - 1].time === key.time))
			invalid(path, 'a track can only have one key at each time');
		return result;
	};
}

function tracks<T>(duration: number, readers: Readers<T>): Read<SequenceTracks<T>> {
	const trackReaders = {} as Readers<{ [K in keyof T]-?: SequenceKey<T[K]>[] }>;
	for (const key of Object.keys(readers) as (keyof T)[]) {
		trackReaders[key] = keys(duration, readers[key]);
	}
	return (value, path) => shape(value, path, trackReaders, true);
}

function unique<T extends { id: string }>(entries: T[], path: string): T[] {
	if (new Set(entries.map(({ id }) => id)).size !== entries.length)
		invalid(path, 'identifiers must be unique');
	return entries;
}

/** Rebuild the supported schema at the import/persistence boundary; do not resolve assets here. */
export function validateSequence(value: unknown): SequenceDocument {
	const path = 'Sequence';
	const doc = object(value, path);
	if (doc.version !== SEQUENCE_VERSION) invalid(path, 'expected a version 1 scene sequence');
	const duration = numeric(0.001, MAX_SEQUENCE_SECONDS)(doc.duration, `${path}.duration`);
	const stopReaders: Readers<SequenceStop> = {
		id: identifier,
		label: text(200, true),
		time: nullable(numeric(0, duration)),
		mode: choices('wait', 'continue'),
		map: optional((value, path) =>
			shape<TourMap>(value, path, {
				instanceId: identifier,
				modelOrigin: optional(boolean),
				flyIn: optional((value, path) =>
					shape<NonNullable<TourMap['flyIn']>>(value, path, {
						atlas: choices('dublin'),
						duration: numeric(0.1, MAX_SEQUENCE_SECONDS)
					})
				),
				place: text(120, true),
				latitude: numeric(-85.051129, 85.051129),
				longitude: numeric(-180, 180),
				heading: numeric(0, 360),
				scale: numeric(0.0001, 1e5)
			})
		),
		camera: optional(nullable(camera)),
		cameraEasing: optional(easing),
		transition: optional((value, path) => {
			const data = object(value, path);
			if (data.duration === undefined || data.curve === undefined || data.threshold === undefined)
				invalid(path, 'expected explicit duration, curve and threshold');
			if (typeof data.duration !== 'number' || data.duration > MAX_SEQUENCE_SECONDS)
				invalid(path, 'transition exceeds the Studio time limit');
			return readSvxTransition(data);
		}),
		visual: optional(validateSequenceVisual),
		presentation: optional(validateSequencePresentation),
		assetSelections: optional(validateSequenceAssetSelections),
		modelTagOverrides: optional((value, path) => {
			const rows = Object.entries(object(value, path));
			if (rows.length > 32) invalid(path, 'expected at most 32 model references');
			return Object.fromEntries(rows.map(([id, enabled]) =>
				[identifier(id, path), boolean(enabled, `${path}.${id}`)]
			));
		}),
		environment: optional((value, path) =>
			shape<SequenceEnvironment>(value, path, environmentReaders, true)
		),
		objects: optional((value, path) => {
			const entries = Object.entries(object(value, path));
			if (entries.length > 32) invalid(path, 'expected at most 32 model snapshots');
			return Object.fromEntries(
				entries.map(([key, snapshot]) => [
					identifier(key, path),
					shape<SequenceTransform>(snapshot, `${path}.${key}`, transformReaders, true)
				])
			);
		})
	};
	const stops = unique(
		array(250, (value, path) => shape<SequenceStop>(value, path, stopReaders))(
			doc.stops,
			`${path}.stops`
		),
		`${path}.stops`
	);
	const stopsById = new Map(stops.map((stop) => [stop.id, stop]));
	const intervalReaders: Readers<SequenceInterval> = {
		id: identifier,
		start: time,
		end: time,
		stopId: optional(identifier)
	};
	const clips = <T extends SequenceInterval>(value: unknown, name: string, read: Read<T>) =>
		unique(
			array(500, (entry, path) => {
				const clip = read(entry, path);
				const stop = clip.stopId === undefined ? undefined : stopsById.get(clip.stopId);
				if (clip.stopId !== undefined && !stop) invalid(path, 'linked stop does not exist');
				if (clip.end <= clip.start || (stop?.time !== null && clip.end > duration))
					invalid(path, 'cue must have a positive interval within its timeline');
				return clip;
			})(value, name),
			name
		);
	const clean = shape<SequenceDocument>(doc, path, {
		version: () => SEQUENCE_VERSION,
		title: text(200, true),
		captureFeatures: optional((value, path) => {
			const features = array(SNAPSHOT_FEATURES.length, choices(...SNAPSHOT_FEATURES))(value, path);
			if (new Set(features).size !== features.length) invalid(path, 'snapshot groups must be unique');
			return features;
		}),
		duration: () => duration,
		instances: (value, path) =>
			unique(
				array(32, (value, path) =>
					shape<SequenceInstance>(value, path, {
						id: identifier,
						label: text(200, true),
						asset: (value, path) =>
							shape<SequenceAssetRef>(value, path, {
								kind: choices('catalogue', 'local', 'edition', 'published'),
								id: identifier
							}),
						baseline: (value, path) => shape(value, path, transformReaders),
						metresPerUnit: numeric(0.000001, 10_000),
						sourceUnits: (value, path) =>
							value === undefined
								? 'unknown'
								: choices('unknown', 'metres', 'centimetres', 'millimetres')(value, path),
						calibrated: (value, path) => (value === undefined ? false : boolean(value, path)),
						modelTags: optional(readSvxModelTags),
						tracks: tracks(duration, { ...transformReaders, animation: nullable(animation) })
					})
				)(value, path),
				path
			),
		camera: nullable(camera),
		cameraKeys: keys(duration, camera),
		environment: (value, path) =>
			shape(value, path, {
				...environmentReaders,
				ambient: (value, path) =>
					environmentReaders.ambient(value === undefined ? DEFAULT_AMBIENT_LIGHT : value, path)
			}),
		environmentTracks: tracks(duration, environmentReaders),
		sunTimeKeys: optional(keys(duration, (value, path) => {
			if (!validSunTimeInstant(value)) invalid(path, 'expected a whole-minute UTC instant');
			return value;
		})),
		visual: optional(validateSequenceVisual),
		presentation: optional(validateSequencePresentation),
		assetSelections: optional(validateSequenceAssetSelections),
		stops: () => stops,
		audio: (value, path) =>
			clips(value, path, (value, path) => {
				const clip = shape<SequenceAudioClip>(value, path, {
					...intervalReaders,
					...audioReaders,
					mode: optional(choices('narration', 'spatial')),
					instanceId: optional(identifier),
					position: optional(coordinate),
					radius: optional(numeric(0.0001, 1e7))
				});
				if (!clip.transcript.trim()) invalid(path, 'include a text transcript');
				if (clip.mode === 'spatial' && !clip.position)
					invalid(path, 'provide a position for spatial audio');
				return clip;
			}),
		library: () => undefined,
		sourceActions: optional(readSequenceSourceActions),
		inspection: () => undefined,
		story: (value, path) =>
			clips(value, path, (value, path) => {
				const clip = shape<SequenceStoryClip>(value, path, {
					...intervalReaders,
					title: text(200, true),
					text: text(20_000),
					html: storyHtml,
					label: optional(text(200)),
					anchor: optional(coordinate),
					image: optional(url),
					alt: optional(text(1000)),
					citation: optional(text(4000)),
					source: optional(url),
					period: optional(text(200)),
					place: optional(text(300))
				});
				if (clip.image && !clip.alt?.trim()) invalid(path, 'include alternative text for images');
				return clip;
			})
	});
	const stopIds = new Set(stopsById.keys());
	const instanceIds = new Set(clean.instances.map(({ id }) => id));
	for (const stop of clean.stops)
		if (stop.map && !instanceIds.has(stop.map.instanceId))
			invalid(path, 'Choose an existing scene model for the map');
	for (const clip of clean.audio)
		if (clip.instanceId !== undefined && !instanceIds.has(clip.instanceId))
			invalid(`${path}.audio.${clip.id}.instanceId`, 'model does not exist');
	for (const action of clean.sourceActions ?? [])
		if (!instanceIds.has(action.instanceId)) invalid(`${path}.sourceActions.${action.id}`, 'model does not exist');
	for (const { assetSelections, visual } of [clean, ...stops]) {
		for (const id of Object.keys(assetSelections?.models ?? {}))
			if (!instanceIds.has(id)) invalid(`${path}.assetSelections.models.${id}`, 'model does not exist');
		for (const id of [
			...Object.keys(visual?.materials ?? {}), ...Object.keys(visual?.renderOrder ?? {}),
			...(visual?.section?.excluded ?? [])
		])
			if (!instanceIds.has(id)) invalid(`${path}.visual.${id}`, 'model does not exist');
	}
	for (const stop of stops)
		for (const id of [...Object.keys(stop.objects ?? {}), ...Object.keys(stop.modelTagOverrides ?? {})])
			if (!instanceIds.has(id)) invalid(`${path}.stops.${stop.id}.objects`, 'model does not exist');
	if (doc.library !== undefined)
		clean.library = readTourLibrary(doc.library, { stopIds, instanceIds });
	if (doc.inspection !== undefined)
		clean.inspection = validateInspection(doc.inspection, stopIds, instanceIds);
	if (new TextEncoder().encode(JSON.stringify(clean)).length > MAX_SEQUENCE_BYTES)
		invalid(path, 'maximum size is 2 MB');
	return clean;
}

export function sequenceFromTour(tour: Tour): SequenceDocument {
	const document = createSequence(tour.title);
	document.instances = [createSequenceInstance('model-1', { kind: 'catalogue', id: tour.assetId })];
	for (const [index, stop] of tour.stops.entries()) {
		// Legacy IDs are not necessarily safe stored identifiers.
		const id = `tour-stop-${index + 1}`;
		document.stops.push({
			id,
			label: stop.title,
			time: null,
			mode: 'wait',
			camera: stop.camera,
			environment: {
				keyIntensity: stop.light.intensity,
				keyAzimuth: stop.light.azimuth,
				exposure: stop.light.exposure,
				north: stop.geoHeading ?? 0,
				location:
					stop.latitude === null || stop.longitude === null
						? null
						: { latitude: stop.latitude, longitude: stop.longitude },
				sun: stop.sun ?? null
			}
		});
		const interval = { id, stopId: id, start: 0, end: document.duration };
		document.story.push({
			...interval,
			title: stop.title,
			text: stop.story,
			html: stop.storyHtml,
			label: stop.label,
			anchor: stop.anchor ?? undefined,
			image: stop.image || undefined,
			alt: stop.alt,
			citation: stop.citation,
			source: stop.source || undefined,
			period: stop.period,
			place: stop.place
		});
		if (stop.audio?.url) {
			document.audio.push({
				...interval,
				url: stop.audio.url,
				transcript: stop.audio.transcript,
				credit: stop.audio.credit,
				volume: 1,
				loop: false,
				mode: stop.audio.mode === 'spatial' && stop.anchor ? 'spatial' : 'narration',
				position: stop.anchor ?? undefined,
				radius: stop.audio.radius
			});
		}
	}
	return validateSequence(document);
}

/** Translate linked cues as one group, preserving length; refuse moves outside the timeline. */
export function moveSequenceStop(
	document: SequenceDocument,
	id: string,
	time: number,
	moveLinkedCues = true
): SequenceDocument {
	const stop = document.stops.find((stop) => stop.id === id);
	if (!stop) invalid('Stop', 'marker does not exist');
	const next = numeric(0, document.duration)(time, 'Stop time');
	const delta =
		stop.time === null ? (moveLinkedCues ? next : 0) : moveLinkedCues ? next - stop.time : 0;
	const shift = <T extends SequenceInterval>(clips: T[]) =>
		clips.map((clip) => {
			if (clip.stopId !== id) return clip;
			const start = clip.start + delta;
			const end = clip.end + delta;
			if (start < 0 || end > document.duration)
				invalid('Stop', 'moving linked cues would take them outside the timeline');
			return { ...clip, start, end };
		});
	return {
		...document,
		stops: document.stops.map((entry) => (entry.id === id ? { ...entry, time: next } : entry)),
		audio: shift(document.audio),
		story: shift(document.story)
	};
}
