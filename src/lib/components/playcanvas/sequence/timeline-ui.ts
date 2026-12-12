export function timecode(seconds: number) {
	const ms = Math.max(0, Math.round(seconds * 1000));
	return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

export function parseTimecode(text: string) {
	const parts = /^(?:(\d+):([0-5]?\d)|(\d+))(?:\.(\d{1,3}))?$/.exec(text.trim());
	if (!parts) return;
	const seconds = Number(parts[1] ?? 0) * 60 + Number(parts[2] ?? parts[3]);
	if (Number.isFinite(seconds)) return rounded(seconds + Number(`0.${parts[4] ?? '0'}`));
}

export function rulerStep(pixelsPerSecond: number) {
	const raw = 72 / pixelsPerSecond;
	const power = 10 ** Math.floor(Math.log10(raw));
	return ([1, 2, 5, 10].find((n) => n * power >= raw) ?? 10) * power;
}

export function rulerTicks(duration: number, step: number, from: number, through: number) {
	const first = Math.max(0, Math.floor(from / step));
	const last = Math.min(Math.floor(duration / step), Math.ceil(through / step));
	return Array.from({ length: last - first + 1 }, (_, index) =>
		Number(((index + first) * step).toPrecision(10))
	);
}

export function clamp(value: number, min: number, max: number) {
	return Math.max(min, Math.min(max, value));
}

export function rounded(seconds: number) {
	return Math.round(seconds * 1000) / 1000;
}

export function numeric(input: HTMLInputElement, value: number, oncommit: (value: number) => void) {
	const next = input.valueAsNumber;
	if (!Number.isFinite(next)) {
		input.value = String(value);
		return;
	}
	const bounded = clamp(
		next,
		input.min === '' ? -Infinity : +input.min,
		input.max === '' ? Infinity : +input.max
	);
	input.value = String(bounded);
	if (bounded !== value) oncommit(bounded);
}
