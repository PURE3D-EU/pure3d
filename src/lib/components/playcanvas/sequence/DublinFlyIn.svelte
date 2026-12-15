<script lang="ts">
	import { base } from '$app/paths';
	import { onMount } from 'svelte';
	import { aerial } from './dublin-aerial';
	import { drawAtlas, prepareAtlas, type Atlas } from './dublin-atlas';
	import type { SequenceCamera, TourMap } from './sequence-model';

	let { map, view, opacity }: { map: TourMap; view: SequenceCamera; opacity: number } = $props();
	let canvas: HTMLCanvasElement;
	let satellite: HTMLImageElement;
	let survey: HTMLImageElement;
	let hasSatellite = $state(false);
	let hasSurvey = $state(false);
	let missingSatellite = $state(false);
	let width = $state(0);
	let height = $state(0);
	let atlas = $state.raw<Atlas>();
	let unavailable = $state(false);
	onMount(() => {
		const request = new AbortController();
		void fetch(base + '/studio-media/dublin-map.json', { signal: request.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error();
				atlas = prepareAtlas((await response.json()).layers);
			})
			.catch(() => {
				if (!request.signal.aborted) unavailable = true;
			});
		return () => request.abort();
	});
	$effect(() => {
		if (!width || !height || (!hasSatellite && !missingSatellite)) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
		const w = Math.round(width * ratio),
			h = Math.round(height * ratio);
		if (canvas.width !== w || canvas.height !== h) {
			canvas.width = w;
			canvas.height = h;
		}
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		drawAtlas(
			ctx,
			atlas,
			map,
			view,
			width,
			height,
			hasSatellite ? satellite : undefined,
			hasSatellite && hasSurvey ? survey : undefined
		);
	});
</script>

<div id="dublin-fly-in" bind:clientWidth={width} bind:clientHeight={height}>
	<div class="map" style:opacity>
		<img
			bind:this={satellite}
			src={base + '/studio-media/dublin-satellite.jpg'}
			alt=""
			onload={() => (hasSatellite = true)}
			onerror={() => (missingSatellite = true)}
		/>
		<img
			bind:this={survey}
			src={base + aerial.path}
			alt=""
			style:width={aerial.width + 'px'}
			style:height={aerial.height + 'px'}
			onload={() => (hasSurvey = true)}
		/>
		<canvas bind:this={canvas} aria-label="Modern Dublin, approaching {map.place}"></canvas>
	</div>
	{#if hasSatellite || (missingSatellite && atlas)}
		<span>
			{#if hasSurvey && hasSatellite}
				<a href="https://doi.org/10.17609/N8MQ0N" target="_blank" rel="noopener noreferrer"
					>Dublin aerial mosaic · Laefer et al. · 2015</a
				> ·
			{/if}
			{#if hasSatellite}
				<a href="https://cloudless.eox.at" target="_blank" rel="noopener noreferrer"
					>EOxCloudless by EOX IT Services GmbH</a
				>
				· Modified Copernicus Sentinel data 2016 ·
				<a
					href="https://creativecommons.org/licenses/by/4.0/"
					target="_blank"
					rel="noopener noreferrer">CC BY 4.0</a
				> ·
			{/if}
			<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
				© OpenStreetMap contributors
			</a>
		</span>
	{:else if unavailable && missingSatellite}
		<span>Local map unavailable · The street tour can still play</span>
	{/if}
</div>

<style>
	#dublin-fly-in {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}
	.map {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	#dublin-fly-in img {
		position: absolute;
		inset: 0 auto auto 0;
		transform-origin: 0 0;
		width: 1024px;
		min-width: 0;
		max-width: none;
		height: 768px;
		min-height: 0;
		max-height: none;
		opacity: 0;
	}
	canvas {
		position: relative;
		width: 100%;
		height: 100%;
		display: block;
	}
	span {
		position: absolute;
		inset: auto 0 0 auto;
		font: 11px/1.5 system-ui;
		padding-inline: 5px;
		color: #fffef2;
		background: #102323ed;
	}
	#dublin-fly-in a {
		color: #adf3d9;
		pointer-events: auto;
		text-decoration: underline;
	}
</style>
