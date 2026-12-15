<script lang="ts">
	import { untrack } from 'svelte';
	import type { GeoAsset, Placement } from './geo-map-model';
	import type { createWorldMap } from './world-map';
	import type { WorldLighting } from './world-map-engine';
	import { scaleScrubRate, scrubDraft } from '../sequence/studio-fields.svelte';
	import './world-map.css';

	let {
		asset,
		latitude,
		longitude,
		heading,
		scale,
		modelOrigin = false,
		dublinSurvey = false,
		satellite = false,
		opacity = 1,
		metalness,
		lighting,
		readOnly = false,
		onplace
	}: {
		asset: GeoAsset;
		latitude: number | null;
		longitude: number | null;
		heading: number;
		scale: number;
		modelOrigin?: boolean;
		dublinSurvey?: boolean;
		satellite?: boolean;
		opacity?: number;
		metalness?: number;
		lighting?: WorldLighting;
		readOnly?: boolean;
		onplace?: (value: Placement) => void;
	} = $props();
	const uid = $props.id();
	let host = $state<HTMLDivElement>();
	let mapHost = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let instance = $state<Awaited<ReturnType<typeof createWorldMap>>>();
	let error = $state('');
	let status = $state('Preparing the online world map…');
	let attempt = $state(0);
	let lat = $state<number | undefined>();
	let lng = $state<number | undefined>();
	let angle = $state<number | undefined>();
	let factor = $state<number | undefined>();
	let elevation = $state(0);
	// Adjacent tour stops can provide a fresh asset object for the same model. Keep the
	// map and its camera alive unless an actual source property changes.
	const { kind, url, name, filename, mapBackdrop } = $derived(asset);
	const nativeOrigin = $derived(modelOrigin);
	const placement = $derived(
		latitude !== null &&
			longitude !== null &&
			Number.isFinite(latitude) &&
			Math.abs(latitude) <= 85.051129 &&
			Number.isFinite(longitude) &&
			Math.abs(longitude) <= 180 &&
			Number.isFinite(heading) &&
			Number.isFinite(scale) &&
			scale > 0
			? { latitude, longitude, heading, scale }
			: null
	);
	$effect(() => {
		lat = latitude ?? undefined;
		lng = longitude ?? undefined;
		angle = heading;
		factor = scale;
	});
	function pick(latitude: number, longitude: number) {
		if (readOnly) return;
		if (
			!Number.isFinite(latitude) ||
			Math.abs(latitude) > 85.051129 ||
			!Number.isFinite(longitude) ||
			Math.abs(longitude) > 180
		) {
			error = 'Choose a position within the Web Mercator map extent.';
			return;
		}
		if (![heading, scale].every(Number.isFinite) || scale <= 0) return;
		error = '';
		onplace?.({ latitude, longitude, heading, scale });
	}
	function apply() {
		if (readOnly) return;
		if (
			lat === undefined ||
			lng === undefined ||
			angle === undefined ||
			factor === undefined ||
			![lat, lng, angle, factor].every(Number.isFinite) ||
			Math.abs(lat) > 85.051129 ||
			Math.abs(lng) > 180 ||
			factor <= 0
		) {
			error =
				'Enter latitude within ±85.051129°, longitude within ±180°, a finite heading and positive scale.';
			return;
		}
		error = '';
		onplace?.({
			latitude: lat,
			longitude: lng,
			heading: ((angle % 360) + 360) % 360,
			scale: factor
		});
	}
	$effect(() => {
		if (!host || !mapHost || !canvas) return;
		const container = mapHost;
		const overlay = canvas;
		const source = { kind, url, name, filename, mapBackdrop, modelOrigin: nativeOrigin, metalness };
		void attempt;
		let cancelled = false;
		let current: Awaited<ReturnType<typeof createWorldMap>> | undefined;
		error = '';
		status = 'Preparing the online world map…';
		void import('./world-map')
			.then(async ({ createWorldMap }) => {
				if (cancelled) return;
				current = await createWorldMap(
					container,
					overlay,
					source,
					pick,
					(message) => (status = message),
					(message) => (error = message),
					satellite,
					readOnly,
					dublinSurvey
				);
				if (cancelled) current.destroy();
				else {
					instance = current;
					untrack(() => current?.update(placement, elevation, lighting));
				}
			})
			.catch((reason) => {
				if (!cancelled)
					error = reason instanceof Error ? reason.message : 'The world map could not start.';
			});
		return () => {
			cancelled = true;
			current?.destroy();
			instance = undefined;
		};
	});
	$effect(() => {
		instance?.update(placement, elevation, lighting);
	});
	$effect(() => {
		instance?.setSatellite(satellite);
	});
</script>

<section id="world-viewport" class="world-viewport">
	<div class="world-stage" bind:this={host}>
		<div class="world-basemap" bind:this={mapHost}></div>
		<canvas
			class="world-native"
			style:opacity
			bind:this={canvas}
			aria-label={`Native ${asset.kind === 'splat' ? 'Gaussian splat' : 'mesh'} geographic world: ${asset.name}`}
		></canvas>
		{#if !placement}
			<div class="world-empty">
				<strong>Place {asset.name} in the world</strong>
				<p>
					No location has been assigned. Pan and zoom, then click a position or choose the map
					centre. You can also enter coordinates below.
				</p>
				{#if !readOnly}<button
						class="btn btn-sm btn-primary"
						type="button"
						disabled={!instance}
						onclick={() => instance?.placeCentre()}>Place at map centre</button
					>{/if}
			</div>
		{/if}
	</div>
	<div class="world-controls">
		<div class="world-actions">
			<button
				class="btn btn-outline btn-sm"
				type="button"
				disabled={!instance || !placement}
				onclick={() => instance?.frame()}>{modelOrigin ? 'Centre view' : 'Frame model'}</button
			>
			{#if modelOrigin}
				<button
					class="btn btn-outline btn-sm"
					type="button"
					disabled={!instance || !placement}
					onclick={() => instance?.frame(true)}>Full extent</button
				>
			{/if}
			<button
				class="btn btn-outline btn-sm"
				type="button"
				disabled={!instance}
				onclick={() => instance?.pitch()}>Pitch map</button
			>
			<button
				class="btn btn-outline btn-sm"
				type="button"
				disabled={!instance}
				onclick={() => instance?.top()}>North up / top</button
			>
			{#if !readOnly}<button
					class="btn btn-outline btn-sm"
					type="button"
					disabled={!instance}
					onclick={() => instance?.placeCentre()}>Place at map centre</button
				>{/if}
		</div>
		<p class="world-help" role="status">{status}</p>
		<p class="world-help">
			Drag to pan. Right drag or Ctrl drag to rotate and pitch; use the compass and zoom buttons, or
			keyboard arrows and +/−. Shift + arrows rotates or pitches. Click to {readOnly
				? 'explore'
				: 'place the model'}. The map is flat.
		</p>
		<details>
			<summary>Placement coordinates and scale</summary>
			<fieldset disabled={readOnly} class="world-fields">
				<legend>Visual hand placement, not a survey</legend>
				<label for={`${uid}-lat`}
					>Latitude °<input
						id={`${uid}-lat`}
						type="number"
						step="any"
						min="-85.051129"
						max="85.051129"
						bind:value={lat}
						{@attach scrubDraft(0.00001)}
					/></label
				>
				<label for={`${uid}-lng`}
					>Longitude °<input
						id={`${uid}-lng`}
						type="number"
						step="any"
						min="-180"
						max="180"
						bind:value={lng}
						{@attach scrubDraft(0.00001)}
					/></label
				>
				<label for={`${uid}-heading`}
					>Heading °<input
						id={`${uid}-heading`}
						type="number"
						step="any"
						bind:value={angle}
						{@attach scrubDraft(0.25)}
					/></label
				>
				<label for={`${uid}-scale`}
					>Scale multiplier<input
						id={`${uid}-scale`}
						type="number"
						step="any"
						min="0.000001"
						bind:value={factor}
						{@attach scrubDraft(scaleScrubRate)}
					/></label
				>
			</fieldset>
			<p class="world-help">
				Native model units are treated as metres at ×1. Heading rotates clockwise from north after
				the publication's upright transform. Bounds are centred horizontally and grounded visually;
				source georeferencing is not inferred.
			</p>
			{#if !readOnly}<button class="btn btn-sm btn-primary" type="button" onclick={apply}
					>Apply world placement</button
				>{/if}
			<label class="world-elevation" for={`${uid}-altitude`}
				>Preview elevation above flat ground (m, not saved)
				<input
					id={`${uid}-altitude`}
					type="number"
					step="any"
					value={elevation}
					{@attach scrubDraft(0.025)}
					oninput={(event) => {
						const value = event.currentTarget.valueAsNumber;
						if (Number.isFinite(value)) elevation = value;
					}}
				/>
			</label>
		</details>
		<p class="world-help">
			Online map loaded by your choice. {satellite ? 'EOX' : 'OpenStreetMap'} receives the viewed area,
			your IP address and site origin, not this page's path. Asset data loads directly into this browser
			and is not sent to the map provider.
		</p>
		{#if error}<div class="world-error" role="status">
				<p>{error}</p>
				<button class="btn btn-outline btn-sm" type="button" onclick={() => attempt++}
					>Reload world view</button
				>
			</div>{/if}
	</div>
</section>
