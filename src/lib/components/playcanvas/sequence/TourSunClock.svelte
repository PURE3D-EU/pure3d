<script lang="ts">
	import Sun from '~icons/ph/sun-fill';
	import Moon from '~icons/ph/moon-stars-fill';
	import Reset from '~icons/ph/arrow-counter-clockwise';
	import { labelSunTime, sunTimeParts } from './sun-time';

	let {
		instant,
		elevation,
		onMap = false,
		preview,
		onscrub,
		onpause,
		onreset
	}: {
		instant: number;
		elevation: number;
		onMap?: boolean;
		preview: boolean;
		onscrub: (minutes: number) => void;
		onpause: () => void;
		onreset: () => void;
	} = $props();

	const label = $derived(labelSunTime(instant));
	const minute = $derived(Math.floor(sunTimeParts(instant).minutesUTC));
</script>

<div id="tour-sun-clock" class:night={elevation <= 0} class:onMap class:preview>
	<time datetime={new Date(instant).toISOString()} aria-label={label}>
		{#if elevation > 0}<Sun aria-hidden="true" />{:else}<Moon aria-hidden="true" />{/if}
		<strong>{label.slice(11, 16)}</strong> <small>UTC</small>
	</time>
	<input
		type="range"
		min="0"
		max="1439"
		step="1"
		value={minute}
		aria-label="Time of day (UTC)"
		aria-valuetext={label.slice(11)}
		title="Drag to preview sunlight from 00:00 to 23:59 UTC"
		onpointerdown={onpause}
		oninput={(event) => onscrub(event.currentTarget.valueAsNumber)}
	/>
	<button
		type="button"
		aria-label="Restore tour lighting"
		title="Restore tour lighting"
		disabled={!preview}
		onclick={onreset}
	>
		<Reset aria-hidden="true" />
	</button>
</div>

<style>
	#tour-sun-clock {
		--clock-colour: #ffd28b;
		position: absolute;
		z-index: 3;
		top: 12px;
		left: 50%;
		transform: translateX(-50%);
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 10px;
		align-items: center;
		pointer-events: auto;
		width: min(358px, calc(100% - 24px));
		box-sizing: border-box;
		background: #10191ef2;
		border: 1px solid #ffffff3d;
		border-radius: 11px;
		padding: 4px 5px 4px 12px;
		box-shadow: 0 3px 12px #0003;
		font-size: clamp(14px, 2cqw, 18px);
		font-variant-numeric: tabular-nums;
		line-height: 1.2;
		color: var(--clock-colour);
	}
	#tour-sun-clock.night {
		--clock-colour: #aacbff;
	}
	#tour-sun-clock.onMap {
		top: auto;
		bottom: 88px;
		z-index: 11;
	}
	time {
		display: flex;
		gap: 6px;
		align-items: center;
		white-space: nowrap;
	}
	strong {
		color: #fff;
	}
	small {
		font-size: 0.65em;
		letter-spacing: 0.06em;
		font-weight: 600;
	}
	input {
		appearance: none;
		height: 32px;
		width: 100%;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: 6px;
		background: linear-gradient(
				90deg,
				#5f7fbb 5%,
				#e8a978 24%,
				#ffe1a3 45% 55%,
				#ef996a 78%,
				#6685bc 95%
			)
			center / 100% 5px no-repeat;
		cursor: ew-resize;
		touch-action: none;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		width: 15px;
		height: 15px;
		background: #fff;
		border: 2px solid #142128;
		box-shadow: 0 0 0 1px #fff;
		border-radius: 50%;
	}
	input::-moz-range-thumb {
		width: 11px;
		height: 11px;
		background: #fff;
		border: 2px solid #142128;
		box-shadow: 0 0 0 1px #fff;
		border-radius: 50%;
	}
	input:focus-visible,
	button:focus-visible {
		outline: 2px solid var(--studio-accent);
		outline-offset: 1px;
	}
	button {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 7px;
		font-size: 17px;
		color: #a6b0bd;
	}
	button:disabled {
		opacity: 0.5;
	}
	.preview button {
		cursor: pointer;
		color: var(--studio-accent);
		background: #9ae5c71a;
	}
	.preview button:hover {
		background: #9ae5c733;
	}
	@container (width < 42rem) {
		#tour-sun-clock:not(.onMap) {
			top: auto;
			bottom: 6px;
			padding-block: 1px;
		}
	}
	@container (width < 24rem) {
		#tour-sun-clock {
			gap: 6px;
			padding-left: 8px;
		}
	}
</style>
