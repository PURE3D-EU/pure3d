<script lang="ts">
	import { untrack } from 'svelte';
	import type { GeoAsset, Placement } from './geo-map-model';
	import type { createGeoMap } from './geo-map';
	import './geo-map.css';

	let {
		latitude,
		longitude,
		heading,
		scale,
		asset,
		readOnly = false,
		onchange
	}: {
		latitude: number | null;
		longitude: number | null;
		heading: number;
		scale: number;
		asset: GeoAsset | null;
		readOnly?: boolean;
		onchange?: (value: Placement) => void;
	} = $props();
	const uid = $props.id();
	let consent = $state(false);
	let host = $state<HTMLDivElement>();
	let map = $state<Awaited<ReturnType<typeof createGeoMap>>>();
	let error = $state('');
	let status = $state('');
	let loading = $state(false);
	let lat = $state<number | undefined>();
	let lng = $state<number | undefined>();
	let angle = $state<number | undefined>();
	let factor = $state<number | undefined>();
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
		if (!readOnly) onchange?.({ latitude, longitude, heading, scale });
	}
	function apply() {
		if (
			readOnly ||
			lat === undefined ||
			lng === undefined ||
			angle === undefined ||
			factor === undefined
		)
			return;
		if (
			![lat, lng, angle, factor].every(Number.isFinite) ||
			Math.abs(lat) > 85.051129 ||
			Math.abs(lng) > 180 ||
			factor <= 0
		) {
			error = 'Enter valid coordinates, a finite heading and a scale greater than zero.';
			return;
		}
		error = '';
		onchange?.({
			latitude: lat,
			longitude: lng,
			heading: ((angle % 360) + 360) % 360,
			scale: factor
		});
	}
	$effect(() => {
		if (!consent || !host) return;
		const container = host;
		let cancelled = false;
		let instance: Awaited<ReturnType<typeof createGeoMap>> | undefined;
		loading = true;
		error = '';
		void import('./geo-map')
			.then(async ({ createGeoMap }) => {
				if (cancelled) return;
				instance = await createGeoMap(
					container,
					untrack(() => placement),
					pick,
					(message) => (status = message),
					(message) => (error = message)
				);
				if (cancelled) instance.destroy();
				else {
					map = instance;
					loading = false;
				}
			})
			.catch(() => {
				if (!cancelled) {
					loading = false;
					error =
						'The map could not start. Edit coordinates below, or disable and load the map again.';
				}
			});
		return () => {
			cancelled = true;
			instance?.destroy();
			map = undefined;
		};
	});
	$effect(() => {
		map?.update(placement, asset);
	});
</script>

<section id="geo-placement" class="geo-placement">
	<p class="geo-help">
		Place this asset in the story. This is hand placement, not a survey or geographic registration.
	</p>
	<div class="geo-actions">
		<button
			type="button"
			class="btn btn-outline btn-sm"
			aria-pressed={consent}
			onclick={() => (consent = !consent)}
		>
			{consent ? 'Disable online map' : 'Load MapLibre map'}
		</button>
		{#if consent}
			<button
				type="button"
				class="btn btn-outline btn-sm"
				disabled={!placement || !map}
				onclick={() => map?.centre()}>Centre on asset</button
			>
		{/if}
	</div>
	{#if consent}
		<div class="geo-map-canvas" bind:this={host}></div>
		{#if loading}<p class="geo-help">Loading map…</p>{/if}
		<p class="geo-help">
			{readOnly
				? 'Pan and zoom to explore.'
				: 'Click the map to place the anchor, or enter coordinates below.'} Scroll the page normally;
			use map buttons to zoom.
		</p>
		{#if status}<p class="geo-help" role="status">{status}</p>{/if}
	{:else}
		<p class="geo-help">
			No map connection until you opt in. Loading connects to OpenStreetMap tile servers, revealing
			the viewed area, your IP address and this site's origin, but not its page path. Models stay in
			your browser and are never sent to the map provider.
		</p>
	{/if}
	{#if !placement}<p class="geo-help">
			No valid map placement assigned. The initial world view does not assign a location. Web
			Mercator supports latitudes up to ±85.051129°.
		</p>{/if}
	{#if asset?.kind === 'splat'}<p class="geo-help">
			Splat: {asset.name}. The map shows its authored asset anchor only, not the splat, a measured
			footprint or a registered camera frustum. Use the main viewer for the actual rendition.
		</p>{/if}
	<fieldset disabled={readOnly} class="geo-fields">
		<legend>Authored placement</legend>
		<label for={`${uid}-lat`}
			>Latitude °<input
				id={`${uid}-lat`}
				type="number"
				step="any"
				min="-85.051129"
				max="85.051129"
				bind:value={lat}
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
			/></label
		>
		<label for={`${uid}-heading`}
			>Heading °<input id={`${uid}-heading`} type="number" step="any" bind:value={angle} /></label
		>
		<label for={`${uid}-scale`}
			>Scale multiplier<input
				id={`${uid}-scale`}
				type="number"
				step="any"
				min="0.000001"
				bind:value={factor}
				aria-describedby={`${uid}-units`}
			/></label
		>
	</fieldset>
	<p id={`${uid}-units`} class="geo-help">
		Heading turns clockwise from north. Scale ×1 uses GLB native metre units, with the model centred
		on its ground contact. No automatic unit calibration or terrain elevation. Splats retain the
		same multiplier for future rendition, without an implied map extent.
	</p>
	{#if !readOnly}<button type="button" class="btn btn-sm btn-primary" onclick={apply}
			>Apply placement</button
		>{/if}
	{#if error}<p class="geo-error" role="status">{error}</p>{/if}
</section>
