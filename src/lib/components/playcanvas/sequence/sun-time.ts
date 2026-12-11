import { validSolarDate, type SunSettings } from '../authoring/solar';
import type { SequenceDocument } from './sequence-model';

const MINUTE = 60_000;
const DAY = MINUTE * 1440;
const FIRST = Date.parse('0001-01-01T00:00:00Z');
const LAST = Date.parse('9999-12-31T23:59:00Z');

export function validSunTimeInstant(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) &&
		value >= FIRST && value <= LAST && value % MINUTE === 0;
}

export function sunTimeInstant(date: string, minutesUTC: number): number | null {
	if (!validSolarDate(date) || !Number.isInteger(minutesUTC) || minutesUTC < 0 || minutesUTC >= 1440)
		return null;
	return Date.parse(`${date}T00:00:00Z`) + minutesUTC * MINUTE;
}

export function sunTimeParts(instant: number) {
	const midnight = Math.floor(instant / DAY) * DAY;
	return {
		date: new Date(midnight).toISOString().slice(0, 10),
		minutesUTC: (instant - midnight) / MINUTE
	};
}

export function labelSunTime(instant: number) {
	return `${new Date(instant).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function authoredSunSettings(sun: SunSettings | null): SunSettings | null {
	if (!sun || Number.isInteger(sun.minutesUTC)) return sun;
	const midnight = sunTimeInstant(sun.date, 0);
	if (midnight === null || !Number.isFinite(sun.minutesUTC)) return null;
	const inst = Math.max(FIRST, Math.min(LAST, midnight + Math.round(sun.minutesUTC) * MINUTE));
	return { ...sun, ...sunTimeParts(inst) };
}

/** Repeated captures at the same playhead change the instant, not the incoming easing. */
export function setSunTimeKey(document: SequenceDocument, time: number, instant: number): SequenceDocument {
	if (!Number.isFinite(time) || time < 0 || time > document.duration || !validSunTimeInstant(instant))
		throw new Error('Choose a time within the timeline and a valid UTC date and minute.');
	const original = document.sunTimeKeys?.find((key) => key.time === time);
	const next = { ...original, time, value: instant };
	return {
		...document,
		sunTimeKeys: [...(document.sunTimeKeys ?? []).filter((key) => key.time !== time), next]
			.sort((a, b) => a.time - b.time)
	};
}
