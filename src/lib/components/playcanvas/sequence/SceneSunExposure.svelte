<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import Chart from '~icons/ph/chart-bar';
	import {
		computeSunExposure,
		MAX_EXPOSURE_PROBES,
		MAX_EXPOSURE_TRIANGLES,
		type ExposureResult
	} from './sun-study/exposure';

	let { date, location, north, revision, getTriangles, onresult }: {
		date: string;
		location: { latitude: number; longitude: number };
		north: number;
		revision: number;
		getTriangles: () => Float32Array;
		onresult: (result?: ExposureResult) => void;
	} = $props();
	let from = $state('08:00');
	let to = $state('17:00');
	let midnight = $state(false);
	let progress = $state<number | null>(null);
	let error = $state('');
	let result = $state.raw<ExposureResult>();
	let job: AbortController | undefined;
	const format = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
	const minute = (value: string) => {
		if (!/^\d\d:\d\d$/.test(value)) return NaN;
		const [hour, mins] = value.split(':').map(Number);
		return hour * 60 + mins;
	};
	const interval = $derived([minute(from), midnight ? 1440 : minute(to)] as const);

	function clear() {
		job?.abort();
		job = undefined;
		progress = null;
		result = undefined;
		onresult();
	}

	$effect(() => {
		void date;
		void location.latitude;
		void location.longitude;
		void north;
		void revision;
		void interval;
		untrack(() => {
			clear();
			error = '';
		});
	});
	onDestroy(clear);

	async function run(event: SubmitEvent) {
		event.preventDefault();
		clear();
		error = '';
		const [startMinute, endMinute] = interval;
		if (!(startMinute < endMinute)) {
			error = 'Choose an end time after the start on the same UTC day.';
			return;
		}
		const controller = new AbortController();
		job = controller;
		progress = 0;
		try {
			const triangles = getTriangles();
			const value = await computeSunExposure({
				triangles,
				...location,
				date,
				northOffset: north,
				startMinute,
				endMinute,
				signal: controller.signal,
				onProgress: (fraction) => {
					if (job === controller) progress = Math.floor(fraction * 20) * 5;
				}
			});
			if (job !== controller || controller.signal.aborted) return;
			result = value;
			onresult(value);
		} catch (reason) {
			if (!controller.signal.aborted)
				error = reason instanceof Error ? reason.message : 'Direct sunlight could not be calculated.';
		} finally {
			if (job === controller) {
				progress = null;
				job = undefined;
			}
		}
	}
</script>

<details id="scene-sun-exposure" class="studio-group" ontoggle={(event) => {
	if (!event.currentTarget.open) clear();
}}>
	<summary class="studio-glyph-summary"><Chart aria-hidden="true" /><span>Direct sunlight exposure</span></summary>
	<form class="studio-form" onsubmit={run}>
		<p class="studio-hint">Estimate how long sampled mesh surfaces receive direct sun. Other visible geometry can block the light.</p>
		<div class="times">
			<label class="studio-field"><span>From (UTC)</span><input type="time" required bind:value={from} /></label>
			<label class="studio-field"><span>To (UTC)</span><input type="time" required={!midnight} disabled={midnight} bind:value={to} /></label>
		</div>
		<label class="studio-check"><input type="checkbox" bind:checked={midnight} /> End at midnight (UTC)</label>
		<div class="studio-actions">
			<button class="studio-button" type="submit" disabled={progress !== null}>Analyse surfaces</button>
			{#if progress !== null}<button class="studio-button" type="button" onclick={clear}>Cancel analysis</button>
			{:else if result}<button class="studio-button" type="button" onclick={clear}>Clear samples</button>{/if}
		</div>
		{#if error}<p class="studio-error" role="alert">{error}</p>{/if}
		{#if progress !== null}
			<label class="studio-field">
				<span>Analysing exposure</span>
				<progress max="100" value={progress}></progress>
			</label>
		{:else if result}
			<p class="studio-hint" role="status">
				{format.format(result.minutes.length)} surface samples · {result.timeSamples} time steps
			</p>
			<p class="studio-hint">Estimated hours of direct sun</p>
			<ul class="legend">
				{#each result.legend as item (item.minutes)}
					<li><span style:--swatch={item.colour} aria-hidden="true"></span>{format.format(item.minutes / 60)} h</li>
				{/each}
			</ul>
		{/if}
		<p class="studio-hint">
			Static opaque meshes only. Up to {format.format(MAX_EXPOSURE_TRIANGLES)} triangles and
			{format.format(MAX_EXPOSURE_PROBES)} samples. No terrain beyond the models, weather or heat modelling.
		</p>
	</form>
</details>

<style>
	.times {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr));
		gap: 0.5rem;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font: 0.71rem var(--studio-mono);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.legend span {
		inline-size: 0.65rem;
		block-size: 0.65rem;
		border-radius: 50%;
		border: 1px solid var(--studio-border);
		background: var(--swatch);
	}
	progress { inline-size: 100%; }
</style>
