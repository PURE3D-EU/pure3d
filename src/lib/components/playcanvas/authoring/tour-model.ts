import { safeContentImageUrl } from '$lib/utils/content-components';
import {
	MAX_STUDIO_CONTENT_HTML_LENGTH,
	MAX_STUDIO_CONTENT_TEXT_LENGTH,
	sanitizeStudioContent
} from '../content/studio-content';
import { validSolarDate, type SunSettings } from './solar';

export type Point = [number, number, number];
export type Camera = { position: Point; target: Point };
export type AudioNarration = {
	url: string;
	transcript: string;
	credit: string;
	mode?: 'narration' | 'spatial';
	radius?: number;
};
export type SunConfiguration = SunSettings;
export const MAX_TOUR_BYTES = 2_000_000;
export type Stop = {
	id: string;
	title: string;
	label: string;
	story: string;
	storyHtml?: string;
	image: string;
	alt: string;
	citation: string;
	source: string;
	period: string;
	place: string;
	latitude: number | null;
	longitude: number | null;
	geoHeading?: number;
	geoScale?: number;
	sun?: SunConfiguration | null;
	audio?: AudioNarration | null;
	transition?: 'glide' | 'cut';
	anchor: Point | null;
	camera: Camera | null;
	light: { intensity: number; azimuth: number; exposure: number };
};
export type Tour = { version: 1; assetId: string; title: string; stops: Stop[] };

export function publicUrl(value: string) {
	const safe = safeContentImageUrl(value);
	if (!safe) return null;
	try {
		const url = new URL(safe);
		return url.protocol === 'https:' ? safe : null;
	} catch {
		return null;
	}
}

export function newStop(index: number): Stop {
	return {
		id: crypto.randomUUID(),
		title: `Stop ${index}`,
		label: '',
		story: '',
		image: '',
		alt: '',
		citation: '',
		source: '',
		period: '',
		place: '',
		latitude: null,
		longitude: null,
		geoHeading: 0,
		geoScale: 1,
		sun: null,
		audio: null,
		transition: 'glide',
		anchor: null,
		camera: null,
		light: { intensity: 1, azimuth: 45, exposure: 1 }
	};
}

export function starterTour(assetId: string): Tour {
	const first = newStop(1);
	first.title = 'Look at the whole';
	first.label = 'Overview';
	first.story =
		'This is a demonstration, not a historical interpretation. Orbit the sample, choose an overall view and save that viewpoint. Replace this text with your own supported account.';
	const second = newStop(2);
	second.title = 'Look closer';
	second.label = 'A detail to discuss';
	second.story =
		'Choose a visible detail, place a label and explain what a reader should notice. Add a source before making a historical claim. No period or location has been inferred from this sample.';
	return { version: 1, assetId, title: 'A closer look · sample tour', stops: [first, second] };
}

const record = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown, min: number, max: number): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const point = (value: unknown): value is Point =>
	Array.isArray(value) && value.length === 3 && value.every((n) => finite(n, -1e9, 1e9));

export function validSunConfiguration(value: unknown): value is SunConfiguration {
	if (
		!record(value) ||
		typeof value.enabled !== 'boolean' ||
		typeof value.date !== 'string' ||
		!finite(value.minutesUTC, 0, 1439) ||
		!Number.isInteger(value.minutesUTC)
	)
		return false;
	return validSolarDate(value.date);
}

export function validateTour(value: unknown, assetId: string): Tour {
	if (
		!record(value) ||
		value.version !== 1 ||
		value.assetId !== assetId ||
		typeof value.title !== 'string' ||
		!value.title.trim() ||
		value.title.length > 200 ||
		!Array.isArray(value.stops) ||
		!value.stops.length ||
		value.stops.length > 50
	)
		throw new Error('Use a version 1 tour for this sample, with a title and 1–50 stops.');
	const ids = new Set<string>();
	const stops = value.stops.map((entry): Stop => {
		if (!record(entry)) throw new Error('A tour stop is invalid.');
		const clean: Record<string, unknown> = {};
		for (const [key, limit] of Object.entries({
			id: 100,
			title: 200,
			label: 200,
			story: MAX_STUDIO_CONTENT_TEXT_LENGTH,
			image: 2048,
			alt: 1000,
			citation: 4000,
			source: 2048,
			period: 200,
			place: 300
		})) {
			if (typeof entry[key] !== 'string' || entry[key].length > limit)
				throw new Error(`A stop has an invalid ${key} field.`);
			clean[key] = entry[key];
		}
		if (entry.storyHtml !== undefined) {
			if (
				typeof entry.storyHtml !== 'string' ||
				entry.storyHtml.length > MAX_STUDIO_CONTENT_HTML_LENGTH
			)
				throw new Error('A stop has an invalid formatted story.');
			const html = sanitizeStudioContent(entry.storyHtml);
			if (html.length > MAX_STUDIO_CONTENT_HTML_LENGTH)
				throw new Error('A stop has an invalid formatted story.');
			clean.storyHtml = html;
		}
		if (!entry.id || ids.has(entry.id as string) || !(entry.title as string).trim())
			throw new Error('Every stop needs a unique identifier and a title.');
		ids.add(entry.id as string);
		if (
			(entry.image && !publicUrl(entry.image as string)) ||
			(entry.source && !publicUrl(entry.source as string))
		)
			throw new Error('Images and source links must use a public HTTPS URL without credentials.');
		if (entry.image && !(entry.alt as string).trim())
			throw new Error('Add alternative text for every image.');
		for (const [key, min, max] of [
			['latitude', -90, 90],
			['longitude', -180, 180]
		] as const) {
			if (entry[key] !== null && !finite(entry[key], min, max))
				throw new Error(`Enter a valid ${key}, or leave both coordinates empty.`);
			clean[key] = entry[key];
		}
		if ((entry.latitude === null) !== (entry.longitude === null))
			throw new Error('Enter both latitude and longitude, or leave both empty.');
		const geoHeading = entry.geoHeading === undefined ? 0 : entry.geoHeading;
		const geoScale = entry.geoScale === undefined ? 1 : entry.geoScale;
		if (!finite(geoHeading, 0, 360) || !finite(geoScale, 0.01, 1000))
			throw new Error('Map heading must be 0–360° and placement scale must be 0.01–1000.');
		let sun: SunConfiguration | null = null;
		if (entry.sun != null) {
			if (!validSunConfiguration(entry.sun))
				throw new Error(
					'Use a real simulated date (YYYY-MM-DD) and a whole UTC minute from 0 to 1439.'
				);
			sun = { enabled: entry.sun.enabled, date: entry.sun.date, minutesUTC: entry.sun.minutesUTC };
		}
		let audio: AudioNarration | null = null;
		if (entry.audio != null) {
			if (!record(entry.audio)) throw new Error('A stop has invalid audio settings.');
			const fields: Record<string, string> = {};
			for (const [field, limit] of Object.entries({ url: 2048, transcript: 20000, credit: 4000 })) {
				const text = entry.audio[field] === undefined ? '' : entry.audio[field];
				if (typeof text !== 'string' || text.length > limit)
					throw new Error(`A stop has an invalid audio ${field}.`);
				fields[field] = text;
			}
			if (fields.url && !publicUrl(fields.url))
				throw new Error('Audio links must use a public HTTPS URL without credentials.');
			if (fields.url && !fields.transcript.trim())
				throw new Error('Add a text transcript for every linked audio recording.');
			const mode = entry.audio.mode === undefined ? 'narration' : entry.audio.mode;
			const radius = entry.audio.radius === undefined ? 1 : entry.audio.radius;
			if ((mode !== 'narration' && mode !== 'spatial') || !finite(radius, 0.0001, 1e7))
				throw new Error(
					'Choose Narration or Spatial source, with an audible reference distance of 0.0001–10,000,000 model units.'
				);
			audio = {
				url: fields.url,
				transcript: fields.transcript,
				credit: fields.credit,
				mode,
				radius
			};
		}
		const transition = entry.transition === undefined ? 'glide' : entry.transition;
		if (transition !== 'glide' && transition !== 'cut')
			throw new Error('Choose Glide or Cut for each stop’s viewpoint transition.');
		if (entry.anchor !== null && !point(entry.anchor))
			throw new Error('A label anchor is invalid.');
		if (
			entry.camera !== null &&
			(!record(entry.camera) || !point(entry.camera.position) || !point(entry.camera.target))
		)
			throw new Error('A viewpoint is invalid.');
		if (
			!record(entry.light) ||
			!finite(entry.light.intensity, 0, 5) ||
			!finite(entry.light.azimuth, 0, 360) ||
			!finite(entry.light.exposure, 0.1, 3)
		)
			throw new Error('A stop has invalid lighting settings.');
		return {
			...clean,
			geoHeading,
			geoScale,
			sun,
			audio,
			transition,
			anchor: entry.anchor === null ? null : [...(entry.anchor as Point)],
			camera:
				entry.camera === null
					? null
					: {
							position: [...(entry.camera as Camera).position],
							target: [...(entry.camera as Camera).target]
						},
			light: {
				intensity: entry.light.intensity,
				azimuth: entry.light.azimuth,
				exposure: entry.light.exposure
			}
		} as Stop;
	});
	const clean: Tour = { version: 1, assetId, title: value.title, stops };
	if (new TextEncoder().encode(JSON.stringify(clean)).byteLength > MAX_TOUR_BYTES)
		throw new Error(
			'The tour exceeds the 2 MB draft and JSON limit. Shorten text or split the tour.'
		);
	return clean;
}
