<script lang="ts">
	let {
		label,
		controls,
		value,
		min,
		max,
		axis = 'x',
		reverse = false,
		class: className = '',
		onresize
	}: {
		label: string;
		controls: string;
		value: number;
		min: number;
		max: number;
		axis?: 'x' | 'y';
		reverse?: boolean;
		class?: string;
		onresize: (value: number | null, commit: boolean) => void;
	} = $props();

	let drag = $state.raw<{
		id: number;
		origin: number;
		start: number;
		direction: number;
	}>();
	const coordinate = (event: PointerEvent) => (axis === 'x' ? event.clientX : event.clientY);
	const clamp = (size: number) => Math.round(Math.max(min, Math.min(max, size)));

	function direction(node: HTMLElement) {
		const rtl = axis === 'x' && getComputedStyle(node).direction === 'rtl';
		return reverse !== rtl ? -1 : 1;
	}

	$effect(() => {
		const resize = onresize;
		return () => {
			if (drag) {
				drag = undefined;
				resize(null, true);
			}
		};
	});

	function start(event: PointerEvent & { currentTarget: HTMLDivElement }) {
		if (!event.isPrimary || event.button !== 0 || drag || min === max) return;
		const node = event.currentTarget;
		node.focus({ preventScroll: true });
		node.setPointerCapture(event.pointerId);
		drag = {
			id: event.pointerId,
			origin: coordinate(event),
			start: value,
			direction: direction(node)
		};
	}

	function nextSize(event: PointerEvent) {
		if (!drag) return null;
		const next = clamp(drag.start + (coordinate(event) - drag.origin) * drag.direction);
		return next === drag.start ? null : next;
	}

	function move(event: PointerEvent) {
		if (event.pointerId !== drag?.id) return;
		onresize(nextSize(event), false);
	}

	function finish(event: PointerEvent) {
		if (event.pointerId !== drag?.id) return;
		const next = event.type === 'pointerup' ? nextSize(event) : null;
		drag = undefined;
		onresize(next, true);
	}

	function key(event: KeyboardEvent & { currentTarget: HTMLDivElement }) {
		if (event.altKey || event.ctrlKey || event.metaKey || drag) return;
		const decrease = axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
		const increase = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
		let next: number;
		if (event.key === 'Home') next = min;
		else if (event.key === 'End') next = max;
		else if (event.key === decrease || event.key === increase) {
			const step = event.shiftKey ? 40 : 10;
			next = value + step * (event.key === increase ? 1 : -1) * direction(event.currentTarget);
		} else return;
		event.preventDefault();
		event.stopPropagation();
		if (clamp(next) !== value) onresize(clamp(next), true);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (the APG window splitter is a focusable separator) -->
<div
	id={`${controls}-splitter`}
	class={`studio-splitter ${className}`}
	class:dragging={!!drag}
	role="separator"
	tabindex="0"
	aria-label={label}
	aria-controls={controls}
	aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
	aria-valuemin={min}
	aria-valuemax={max}
	aria-valuenow={value}
	aria-valuetext={`${value} pixels`}
	title={`${label}. Drag or use arrow keys; Home and End reach the limits.`}
	onpointerdown={start}
	onpointermove={move}
	onpointerup={finish}
	onpointercancel={finish}
	onlostpointercapture={finish}
	onkeydown={key}
></div>

<style>
	.studio-splitter {
		--studio-split-slop: 8px;
		--studio-split-target-length: 24px;
		position: relative;
		z-index: 1;
		min-inline-size: 0;
		min-block-size: 0;
		background: var(--studio-inset, #181818);
		user-select: none;
		color: #828781;
	}
	/* Widen the centre target without covering the neighbouring pane along the full edge. */
	.studio-splitter::before,
	.studio-splitter::after {
		content: '';
		position: absolute;
		margin: auto;
	}
	.studio-splitter::after {
		inset: 0;
		border-radius: 999px;
		background: currentColor;
		pointer-events: none;
	}
	.studio-splitter[aria-orientation='vertical'] {
		cursor: col-resize;
		touch-action: pan-y pinch-zoom;
	}
	.studio-splitter[aria-orientation='vertical']::before {
		inset-block: 0;
		inset-inline:
			calc(-1 * var(--studio-split-slop-start, var(--studio-split-slop)))
			calc(-1 * var(--studio-split-slop-end, var(--studio-split-slop)));
		block-size: min(100%, var(--studio-split-target-length));
	}
	.studio-splitter[aria-orientation='vertical']::after {
		inline-size: 2px;
		block-size: 33.333%;
	}
	.studio-splitter[aria-orientation='horizontal'] {
		cursor: row-resize;
		touch-action: pan-x pinch-zoom;
	}
	.studio-splitter[aria-orientation='horizontal']::before {
		inset-inline: 0;
		inset-block: calc(-1 * var(--studio-split-slop));
		inline-size: min(100%, var(--studio-split-target-length));
	}
	.studio-splitter[aria-orientation='horizontal']::after {
		inline-size: 33.333%;
		block-size: 2px;
	}
	.studio-splitter:hover,
	.studio-splitter.dragging,
	.studio-splitter:focus-visible {
		background: #303630;
		color: var(--studio-accent, #a7d8bc);
	}
	.studio-splitter:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: -2px;
	}
	@media (any-pointer: coarse) {
		.studio-splitter {
			--studio-split-slop: 10px;
			--studio-split-target-length: 44px;
		}
	}
</style>
