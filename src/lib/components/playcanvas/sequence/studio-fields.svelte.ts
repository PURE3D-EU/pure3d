import { getContext, setContext, tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';

type Finish = (input: HTMLInputElement, cancel?: boolean) => void;
const context = Symbol('Studio field gestures');
export const provideStudioFields = (finish: Finish) => setContext(context, finish);

function numberValue(input: HTMLInputElement) {
	const n = input.valueAsNumber;
	return Number.isFinite(n) && input.validity.valid ? n : undefined;
}

type ScrubRate = number | ((start: number) => number);
type Scrub = { rate: ScrubRate; prefix?: boolean };
export const scaleScrubRate = (start: number) => Math.min(0.005, start * 0.01);
const scrubHelp = 'Drag left or right to adjust. Hold Shift for finer changes. Click to type.';

function attachScrub(
	input: HTMLInputElement,
	{ rate, prefix }: Scrub,
	get: () => number | undefined,
	end: (cancel: boolean, original: string) => void
) {
	const chip = prefix ? input.previousElementSibling : null;
	const targets = chip instanceof HTMLElement ? [input, chip] : [input];
	const listeners = new AbortController();
	const options = { signal: listeners.signal };
	if (!input.hasAttribute('aria-description') && !input.hasAttribute('aria-describedby')) {
		input.setAttribute('aria-description', scrubHelp);
		listeners.signal.addEventListener('abort', () => input.removeAttribute('aria-description'));
	}
	let gesture: {
		target: HTMLElement;
		id: number;
		x: number;
		y: number;
		lastX: number;
		delta: number;
		value?: number;
		original: string;
		keys: AbortController;
	} | undefined;
	let suppressClick = false;
	function finish(cancel: boolean) {
		const current = gesture;
		if (!current) return;
		gesture = undefined;
		current.keys.abort();
		current.target.removeAttribute('data-studio-scrubbing');
		if (current.target.hasPointerCapture(current.id))
			current.target.releasePointerCapture(current.id);
		if (current.value !== undefined) {
			suppressClick = true;
			end(cancel, current.original);
		}
	}

	for (const target of targets) {
		target.dataset.studioScrub = target === input ? 'field' : 'prefix';
		const title = target.title;
		target.title = title ? `${title}. ${scrubHelp}` : scrubHelp;
		target.addEventListener('pointerdown', (event) => {
			suppressClick = false;
			if (
				gesture || !event.isPrimary || event.button !== 0 ||
				input.matches(':disabled,[readonly]') ||
				(target === input && document.activeElement === input) ||
				get() === undefined
			) return;
			event.preventDefault();
			target.setPointerCapture(event.pointerId);
			const keys = new AbortController();
			gesture = {
				target, id: event.pointerId, x: event.clientX, y: event.clientY,
				lastX: event.clientX, delta: 0, original: input.value, keys
			};
			window.addEventListener('keydown', (key) => {
				if (key.key !== 'Escape') return;
				key.preventDefault();
				key.stopPropagation();
				finish(true);
			}, { capture: true, signal: keys.signal });
			window.addEventListener('blur', () => finish(true), { signal: keys.signal });
		}, options);
		target.addEventListener('pointermove', (event) => {
			const drag = gesture;
			if (!drag || drag.id !== event.pointerId) return;
			if (drag.value === undefined) {
				const dx = Math.abs(event.clientX - drag.x);
				const dy = Math.abs(event.clientY - drag.y);
				if (event.pointerType === 'touch' && dy >= 4 && dy > dx) {
					finish(true);
					return;
				}
				if (dx < 4) return;
				if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
				drag.value = get();
				if (drag.value === undefined) return finish(true);
				drag.original = input.value;
				target.dataset.studioScrubbing = '';
			}
			const sensitivity = typeof rate === 'number' ? rate : rate(drag.value);
			drag.delta += (event.clientX - drag.lastX) * sensitivity * (event.shiftKey ? 0.1 : 1);
			drag.lastX = event.clientX;
			const min = input.min ? Number(input.min) : -Infinity;
			const max = input.max ? Number(input.max) : Infinity;
			const step = Number(input.step);
			const base = Number.isFinite(min) ? min : Number(input.getAttribute('value') ?? 0);
			let value = drag.value + drag.delta;
			if (step > 0) {
				const index = Math.round((value - base) / step);
				value = base + Math.min(Math.floor((max - base) / step + 1e-8), index) * step;
			}
			value = Math.max(min, Math.min(max, value));
			if (!Number.isFinite(value)) return;
			const previous = input.value;
			input.value = String(drag.delta === 0 ? drag.value : Number(value.toPrecision(15)));
			if (numberValue(input) === undefined) input.value = previous;
			else if (input.value !== previous) input.dispatchEvent(new Event('input', { bubbles: true }));
		}, options);
		target.addEventListener('pointerup', (event) => {
			if (gesture?.id !== event.pointerId) return;
			const clicked = gesture.value === undefined;
			finish(false);
			if (clicked) input.focus({ preventScroll: true });
		}, options);
		for (const event of ['pointercancel', 'lostpointercapture'] as const) {
			target.addEventListener(event, (e) => {
				if (gesture?.id === e.pointerId) finish(true);
			}, options);
		}
		target.addEventListener('click', (event) => {
			if (!suppressClick) return;
			suppressClick = false;
			event.preventDefault();
			event.stopPropagation();
		}, { ...options, capture: true });
		listeners.signal.addEventListener('abort', () => {
			delete target.dataset.studioScrub;
			target.title = title;
		});
	}
	return () => {
		listeners.abort();
		finish(true);
	};
}

/** Draft and explicit-commit fields keep their ordinary input/change handlers. */
export function scrubDraft(rate: ScrubRate, commitOnRelease = false): Attachment<HTMLInputElement> {
	return (input) =>
		attachScrub(input, { rate }, () => numberValue(input), (cancel, original) => {
			if (cancel) {
				input.value = original;
				input.dispatchEvent(new Event('input', { bubbles: true }));
			} else if (commitOnRelease && input.value !== original) {
				input.dispatchEvent(new Event('change', { bubbles: true }));
			}
		});
}

/** Leave in-progress native input text alone; reconcile only after the gesture. */
export function studioFields() {
	const finish = getContext<Finish>(context);
	function field<T extends string | number>(
		get: () => T,
		read: (input: HTMLInputElement) => T | undefined,
		update: (value: T, input: HTMLInputElement) => void,
		compact?: (value: T) => string,
		scrub?: Scrub
	): Attachment<HTMLInputElement> {
		return (input) => {
			let editing = false;
			let stepKey: string | undefined;
			let touched = false;
			let pointerStart = false;
			let pointerChanged = false;
			const view = (value: T) =>
				!editing && document.activeElement !== input && compact ? compact(value) : String(value);
			$effect(() => {
				const value = get();
				if (!editing && input.value !== view(value)) input.value = view(value);
			});
			const listeners = new AbortController();
			function on<K extends keyof HTMLElementEventMap>(
				name: K,
				listener: (event: HTMLElementEventMap[K]) => void
			) {
				input.addEventListener(name, listener, { signal: listeners.signal });
			}
			function preview() {
				editing = touched = true;
				if (pointerStart) pointerChanged = true;
				const next = read(input);
				if (next !== undefined && next !== get()) update(next, input);
			}
			function end(cancel = false) {
				if (touched) finish(input, cancel || read(input) === undefined);
				editing = touched = pointerStart = pointerChanged = false;
				stepKey = undefined;
				void tick().then(() => {
					if (!editing && input.isConnected) input.value = view(get());
				});
			}
			on('focus', () => {
				if (compact) input.value = String(get());
			});
			on('input', preview);
			on('change', () => {
				if (input.type === 'color' || (input.type === 'range' && !stepKey)) {
					if (!touched) preview();
					end();
				}
			});
			on('blur', () => end());
			on('pointerdown', () => {
				if (input.type === 'number') pointerStart = true;
			});
			on('pointerup', () => {
				if (pointerChanged) end();
				pointerStart = false;
			});
			on('pointercancel', () => end(true));
			on('keydown', (event) => {
				if (event.isComposing) return;
				if (
					(input.type === 'range' && /^(Arrow|Home|End|Page)/.test(event.key)) ||
					(input.type === 'number' && ['ArrowUp', 'ArrowDown'].includes(event.key))
				)
					stepKey = event.key;
				if (event.key === 'Escape' && touched) {
					event.preventDefault();
					event.stopPropagation();
					end(true);
				} else if (event.key === 'Enter' && input.type === 'number') {
					event.preventDefault();
					input.blur();
				}
			});
			on('keyup', (event) => {
				if (event.key === stepKey) end();
			});
			const detachScrub = input.type === 'number' && scrub
				? attachScrub(input, scrub, () => Number(get()), end)
				: undefined;
			return () => {
				detachScrub?.();
				listeners.abort();
				if (touched) finish(input, true);
			};
		};
	}
	return {
		number: (
			get: () => number,
			update: (value: number, input: HTMLInputElement) => void,
			options?: Scrub & { compact?: (value: number) => string }
		) => field(get, numberValue, update, options?.compact, options),
		string: (get: () => string, update: (value: string, input: HTMLInputElement) => void) =>
			field(get, (input) => (input.value && input.validity.valid ? input.value : undefined), update)
	};
}
