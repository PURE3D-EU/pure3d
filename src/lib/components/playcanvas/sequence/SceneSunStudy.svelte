<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import Clock from '~icons/ph/clock';
	import Compass from '~icons/ph/compass';
	import Elevation from '~icons/ph/arrow-up-right';
	import Pause from '~icons/ph/pause';
	import Play from '~icons/ph/play';
	import Sun from '~icons/ph/sun';
	import {
		DEFAULT_SHADOW_INTENSITY, solarPosition, solarTime, validSolarDate, type SunSettings
	} from '../authoring/solar';

	let { saved, location, onpreview, onapply, exposure }: {
		saved: SunSettings | null;
		location: { latitude: number; longitude: number };
		onpreview: (value?: SunSettings) => void;
		onapply: (value: SunSettings) => void;
		exposure?: import('svelte').Snippet<[string]>;
	} = $props();

	const start = untrack(() => saved);
	let date = $state(start?.date ?? new Date().toISOString().slice(0, 10));
	let minute = $state(start?.minutesUTC ?? 720);
	let castShadows = $state(start?.castShadows ?? !start?.enabled);
	let shadowIntensity = $state(start?.shadowIntensity ?? DEFAULT_SHADOW_INTENSITY);
	let showPath = $state(start?.showPath ?? !start?.enabled);
	let showInReader = $state(start?.showInReader === true);
	let playing = $state(false);
	let reduced = $state(false);
	let visible = $state(true);
	let panel: HTMLElement;
	const uid = $props.id();
	const position = $derived(solarPosition(location.latitude, location.longitude, date, minute));
	const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
	const bearing = $derived(
		position?.azimuth == null ? '—' :
			`${Math.round(position.azimuth) % 360}° ${bearings[Math.round(position.azimuth / 45) % 8]}`
	);
	const study = $derived<SunSettings>({
		enabled: true, date, minutesUTC: minute, castShadows, shadowIntensity, showPath, showInReader
	});
	const daylight = $derived.by(() => {
		let light = false;
		let dark = false;
		for (let at = 0; at < 1440 && !(light && dark); at++) {
			const value = solarPosition(location.latitude, location.longitude, date, at);
			if (value && value.up > 0) light = true;
			else dark = true;
		}
		return !light ? 'Polar night' : !dark ? 'Polar day' : null;
	});

	onMount(() => {
		const media = matchMedia('(prefers-reduced-motion: reduce)');
		const motion = () => {
			reduced = media.matches;
			if (media.matches) playing = false;
		};
		const visibility = () => {
			if (document.hidden) playing = false;
		};
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (!visible) playing = false;
		});
		motion();
		observer.observe(panel);
		media.addEventListener('change', motion);
		document.addEventListener('visibilitychange', visibility);
		return () => {
			observer.disconnect();
			media.removeEventListener('change', motion);
			document.removeEventListener('visibilitychange', visibility);
			onpreview();
		};
	});

	$effect(() => {
		const value = study;
		untrack(() => onpreview(value));
	});

	$effect(() => {
		if (!playing || !visible || reduced) return;
		const from = untrack(() => minute);
		const start = performance.now();
		let id = requestAnimationFrame(advance);
		function advance(now: number) {
			const next = Math.min(1439, from + Math.floor(((now - start) * 1440) / 26000));
			if (next !== minute) minute = next;
			if (next === 1439 || document.hidden) playing = false;
			else id = requestAnimationFrame(advance);
		}
		return () => cancelAnimationFrame(id);
	});

	function scrub(value: number) {
		playing = false;
		if (Number.isInteger(value) && value >= 0 && value <= 1439) minute = value;
	}

	function play() {
		if (!playing && minute === 1439) minute = 0;
		playing = !playing;
	}
</script>

<section id="scene-sun-study" bind:this={panel} aria-label="Sun study">
	<div class="study-heading">
		<div>
			<span class="overline">Sun study · UTC</span>
			<strong class="study-clock">{solarTime(minute).replace(' UTC', '')}</strong>
		</div>
		<button type="button" class="studio-button" disabled={reduced} onclick={play}>
			{#if playing}<Pause aria-hidden="true" /> Pause{:else}<Play aria-hidden="true" /> Play day{/if}
		</button>
	</div>
	<div class="scrub">
		<label class="sr-only" for={`${uid}-clock`}>Sun study time (UTC)</label>
		<input
			id={`${uid}-clock`}
			type="range"
			min="0"
			max="1439"
			step="1"
			value={minute}
			aria-valuetext={solarTime(minute)}
			oninput={(event) => scrub(event.currentTarget.valueAsNumber)}
		/>
		<div class="ruler" aria-hidden="true"><span>00:00</span><span>12:00</span><span>23:59</span></div>
	</div>
	<div class="study-fields">
		<label class="studio-field">
			<span>Date (UTC)</span>
			<input type="date" min="0001-01-01" max="9999-12-31" value={date} onchange={(event) => {
				if (validSolarDate(event.currentTarget.value)) date = event.currentTarget.value;
				else event.currentTarget.value = date;
			}} />
		</label>
		<label class="studio-field">
			<span class="studio-glyph-label"><Clock aria-hidden="true" /> Time (UTC)</span>
			<input type="time" value={solarTime(minute).slice(0, 5)} onchange={(event) => {
				const [hour, mins] = event.currentTarget.value.split(':').map(Number);
				if (event.currentTarget.value) scrub(hour * 60 + mins);
				else event.currentTarget.value = solarTime(minute).slice(0, 5);
			}} />
		</label>
	</div>
	<dl class="readings">
		<div><dt><Compass aria-hidden="true" /> Azimuth</dt><dd>{bearing}</dd></div>
		<div><dt><Elevation aria-hidden="true" /> Elevation</dt><dd>{position ? `${position.elevation.toFixed(1)}°` : '—'}</dd></div>
	</dl>
	<p class="studio-hint">
		{daylight ? `${daylight} · ` : ''}{position && position.up > 0 ? 'Sun above the horizon' : 'Sun below the horizon'}
		· {location.latitude.toFixed(3)}°, {location.longitude.toFixed(3)}°
	</p>
	{#if reduced}<p class="studio-hint">Day playback is off with reduced motion. You can still scrub.</p>{/if}
	<div class="toggles">
		<label class="studio-check"><input type="checkbox" bind:checked={castShadows} /> Cast shadows</label>
		{#if castShadows}
			<label class="studio-field">
				Shadow strength · {Math.round(shadowIntensity * 100)}%
				<input type="range" min="0" max="1" step="0.01" bind:value={shadowIntensity} />
			</label>
		{/if}
		<label class="studio-check"><input type="checkbox" bind:checked={showPath} /> Show sun path</label>
		<label class="studio-check"><input type="checkbox" bind:checked={showInReader} /> Show guides in the reader</label>
	</div>
	<div class="studio-actions">
		<button type="button" class="studio-button btn-primary" onclick={() => { playing = false; onapply(study); }}>
			<Sun aria-hidden="true" /> Use this sunlight
		</button>
	</div>
	<p class="studio-hint">Preview changes are temporary. Sun position is approximate, not for surveying.</p>
	{@render exposure?.(date)}
</section>

<style>
	#scene-sun-study {
		--sun-accent: #ffd28b;
		display: grid;
		gap: 0.65rem;
		min-inline-size: 0;
		padding: 0.75rem;
		background: var(--studio-inset);
		border: 1px solid var(--studio-border);
		border-radius: 0.5rem;
	}
	.study-heading, .ruler {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.25rem 0.5rem;
	}
	.study-clock {
		display: block;
		color: var(--sun-accent);
		font: 650 1.5rem / 1.15 var(--studio-mono);
	}
	.scrub input {
		inline-size: 100%;
		block-size: 2rem;
		accent-color: var(--sun-accent);
		cursor: pointer;
	}
	.ruler {
		color: var(--studio-muted);
		font: 0.68rem var(--studio-mono);
	}
	.study-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr));
		gap: 0.5rem;
	}
	.readings {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
		margin: 0;
	}
	.readings div {
		padding: 0.4rem 0.5rem;
		border-radius: 0.375rem;
		background: var(--studio-raised);
	}
	dt {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		color: var(--studio-muted);
		font-size: 0.75rem;
	}
	dd {
		margin: 0;
		font: 650 0.875rem var(--studio-mono);
	}
	.toggles { display: grid; }
	.toggles input { accent-color: var(--sun-accent); }
</style>
