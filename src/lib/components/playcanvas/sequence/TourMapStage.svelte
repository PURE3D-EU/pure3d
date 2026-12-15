<script lang="ts">
	import MapPin from '~icons/ph/map-pin';
	import Cube from '~icons/ph/cube';
	import type { TourMap } from './sequence-model';
	import type { StageAsset } from './stage-types';
	import WorldViewport from '../authoring/WorldViewport.svelte';

	let {
		placement,
		asset,
		consent = $bindable(false),
		hidden = $bindable(false)
	}: { placement: TourMap; asset: StageAsset; consent: boolean; hidden: boolean } = $props();
</script>

<section
	id="tour-map-stage"
	class:expanded={consent && !hidden}
	class:minimised={hidden}
	aria-label="Map placement"
>
	{#if hidden}
		<button class="studio-button" onclick={() => (hidden = false)}
			><MapPin aria-hidden="true" /> 3D map</button
		>
	{:else}
		<header>
			<div>
				<strong><MapPin aria-hidden="true" />{placement.place} · Illustrative placement</strong>
				{#if !consent}
					<p>
						OpenStreetMap receives your IP address, site origin and viewed area. The model stays in
						this browser.
					</p>
				{/if}
			</div>
			{#if !consent}<button class="studio-button btn-primary" onclick={() => (consent = true)}
					>Open 3D map</button
				>{/if}
			<button class="studio-button" onclick={() => (hidden = true)}
				><Cube aria-hidden="true" /> {consent ? 'Object' : 'Dismiss'}</button
			>
		</header>
		{#if consent}
			<WorldViewport
				{asset}
				latitude={placement.latitude}
				longitude={placement.longitude}
				heading={placement.heading}
				scale={placement.scale}
				readOnly
			/>
		{/if}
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
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		border: 0;
		border-radius: 0;
	}
	#tour-map-stage.minimised {
		inset: 12px auto auto 50%;
		transform: translateX(-50%);
	}
	header,
	strong {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	header {
		padding: 9px 12px;
		font-size: 13px;
	}
	header div {
		flex: 1 1 190px;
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
	}
	#tour-map-stage :global(.world-actions) {
		flex-wrap: nowrap;
		flex-shrink: 0;
	}
	#tour-map-stage :global(.world-help:not([role])),
	#tour-map-stage :global(.world-controls > details) {
		display: none;
	}
	#tour-map-stage :global(.world-help[role]) {
		font-size: 11px;
		min-width: 170px;
	}
</style>
