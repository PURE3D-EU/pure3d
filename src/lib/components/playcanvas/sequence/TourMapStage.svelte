<script lang="ts">
	import MapPin from '~icons/ph/map-pin';
	import Globe from '~icons/ph/globe-hemisphere-west';
	import Streets from '~icons/ph/map-trifold';
	import X from '~icons/ph/x';
	import type { TourMap } from './sequence-model';
	import type { StageAsset, StageFrame } from './stage-types';
	import WorldViewport from '../authoring/WorldViewport.svelte';
	import { nearDublinSurvey } from './dublin-aerial';

	let {
		placement,
		asset,
		frame,
		hidden,
		onclose,
		consent = $bindable(false)
	}: {
		placement: TourMap;
		asset: StageAsset;
		frame: StageFrame;
		hidden: boolean;
		onclose: () => void;
		consent: boolean;
	} = $props();

	let opacity = $state(100);
	let satellite = $derived(!!placement.modelOrigin);
	const modelOrigin = $derived(placement.modelOrigin);
	const dublinSurvey = $derived(!!modelOrigin && nearDublinSurvey(placement));
	const metalness = $derived(frame.visual?.materials?.[placement.instanceId]?.metalness);
	const daylight = $derived(
		placement.modelOrigin && frame.sunDirection
			? Math.min(1, Math.max(0, (frame.sunDirection[1] + 0.1) / 0.4))
			: 1
	);
</script>

<section
	id="tour-map-stage"
	class:expanded={consent && !hidden}
	{hidden}
	style:--basemap-brightness={0.55 + 0.45 * daylight}
	aria-label="Map placement"
>
	<header>
		<div>
			<strong>
				<MapPin aria-hidden="true" />
				<span
					>{placement.place} · {placement.modelOrigin
						? 'Estimated alignment'
						: 'Illustrative placement'}</span
				>
			</strong>
			{#if !consent}
				<p>
					{#if dublinSurvey}Dublin aerial photographs load locally.
					{/if}
					EOX (satellite imagery) or OpenStreetMap (Streets) receives your IP address, site origin and
					viewed area when you load that map. The model stays in this browser.
				</p>
			{/if}
		</div>
		<section class="basemaps" aria-label="Map style">
			<button
				class="studio-button"
				aria-pressed={satellite}
				onclick={() => (satellite = true)}
				data-studio-tip={dublinSurvey
					? 'Dublin aerial survey · 2015 · Satellite outside the survey'
					: 'Sentinel-2 satellite imagery · 2016 · Best at city scale'}
			>
				<Globe aria-hidden="true" />
				{dublinSurvey ? 'Aerial' : 'Satellite'}
			</button>
			<button class="studio-button" aria-pressed={!satellite} onclick={() => (satellite = false)}>
				<Streets aria-hidden="true" /> Streets
			</button>
		</section>
		{#if !consent}<button class="studio-button btn-primary" onclick={() => (consent = true)}
				>Open 3D map</button
			>{/if}
		{#if consent && placement.modelOrigin}
			<label class="map-opacity">
				Model
				<input
					type="range"
					min="0"
					max="100"
					step="1"
					bind:value={opacity}
					aria-label="Model opacity"
				/>
				{opacity}%
			</label>
		{/if}
		<button class="studio-button" onclick={onclose}
			><X aria-hidden="true" /> {consent ? 'Close map' : 'Dismiss'}</button
		>
	</header>
	{#if consent}
		<WorldViewport
			{asset}
			{satellite}
			latitude={placement.latitude}
			longitude={placement.longitude}
			heading={placement.heading}
			scale={placement.scale}
			{modelOrigin}
			{dublinSurvey}
			lighting={modelOrigin ? frame : undefined}
			{metalness}
			opacity={opacity / 100}
			readOnly
		/>
	{/if}
</section>

<style>
	#tour-map-stage :global(.maplibregl-ctrl-attrib a) {
		color: #153d2b;
		text-decoration: underline;
	}

	#tour-map-stage {
		position: absolute;
		inset: 10px 10px auto;
		z-index: 10;
		background: #162124f7;
		color: #f2faf7;
		border: 1px solid #536762;
		border-radius: 8px;
		box-shadow: 0 6px 24px #0003;
	}
	#tour-map-stage.expanded {
		inset: 0;
		container: tour-map / size;
		display: grid;
		grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
		background: var(--studio-panel);
		border: 0;
		border-radius: 0;
	}
	header,
	strong {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	header {
		padding: 9px 12px;
		font-size: 13px;
		flex-wrap: wrap;
	}
	header div {
		flex: 1 1 140px;
	}
	.basemaps {
		display: flex;
		gap: 3px;
	}
	.basemaps button[aria-pressed='true'] {
		color: var(--studio-accent);
		border-color: var(--studio-accent);
		background: color-mix(in srgb, var(--studio-accent) 12%, transparent);
	}
	strong :global(svg) {
		flex-shrink: 0;
		color: var(--studio-accent);
	}
	#tour-map-stage :global(.maplibregl-canvas) {
		filter: brightness(var(--basemap-brightness));
	}
	.map-opacity {
		display: grid;
		align-items: center;
		grid-template-columns: auto minmax(4rem, 7rem) 2.5rem;
		gap: 0.5rem;
		font-variant-numeric: tabular-nums;
	}
	.map-opacity input {
		width: 100%;
		cursor: ew-resize;
	}
	header p {
		margin: 4px 0 0;
		color: #c5d4ce;
		font-size: 12px;
		line-height: 1.4;
	}
	#tour-map-stage :global(.world-viewport) {
		grid-template-rows: minmax(0, 1fr) auto;
		min-height: 0;
	}
	#tour-map-stage :global(.world-stage) {
		height: 100%;
		min-height: 0;
	}
	#tour-map-stage :global(.world-controls) {
		padding: 6px 10px;
		display: flex;
		align-items: center;
		overflow: auto;
		max-height: 85px;
		background: var(--studio-panel);
	}
	#tour-map-stage :global(.world-actions) {
		flex-wrap: nowrap;
		flex-shrink: 0;
		gap: 4px;
	}
	#tour-map-stage :global(.world-actions button) {
		color: #edf2f2;
		background: var(--studio-raised);
		border-color: var(--studio-border);
		padding-inline: 8px;
		font-size: 12px;
	}
	#tour-map-stage :global(.world-actions button:hover) {
		border-color: var(--studio-accent);
	}
	#tour-map-stage :global(.world-help:not([role])),
	#tour-map-stage :global(.world-controls > details) {
		display: none;
	}
	#tour-map-stage :global(.world-help[role]) {
		font-size: 11px;
		min-width: 170px;
	}
	@container tour-map (width < 44rem) or (height < 20rem) {
		header {
			padding: 4px 8px;
			font-size: 12px;
		}
		.map-opacity {
			grid-template-columns: auto 5rem 2rem;
			gap: 6px;
		}
		#tour-map-stage :global(.world-help[role]) {
			position: absolute;
			clip-path: inset(50%);
			width: 1px;
			height: 1px;
			overflow: hidden;
		}
		#tour-map-stage :global(.world-controls) {
			padding: 4px 8px;
		}
	}
	@container tour-map (width < 29rem) {
		header div {
			flex-basis: 100%;
		}
		header {
			justify-content: space-between;
		}
	}
	@container tour-map (height < 14rem) {
		#tour-map-stage :global(.world-controls) {
			display: none;
		}
	}
</style>
