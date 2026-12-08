<script lang="ts">
	import type { Placement } from './geo-map-model';
	import { scaleScrubRate, scrubDraft } from '../sequence/studio-fields.svelte';
	let {
		latitude,
		longitude,
		heading,
		scale,
		readOnly = false,
		onchange
	}: {
		latitude: number | null;
		longitude: number | null;
		heading: number;
		scale: number;
		readOnly?: boolean;
		onchange?: (placement: Placement) => void;
	} = $props();
	const uid = $props.id();
	let lat = $state<number | undefined>();
	let lng = $state<number | undefined>();
	let angle = $state<number | undefined>();
	let factor = $state<number | undefined>();
	let error = $state('');
	$effect(() => {
		lat = latitude ?? undefined;
		lng = longitude ?? undefined;
		angle = heading;
		factor = scale;
		error = '';
	});
	function apply() {
		if (readOnly || !onchange) return;
		if (
			lat === undefined ||
			lng === undefined ||
			angle === undefined ||
			factor === undefined ||
			![lat, lng, angle, factor].every(Number.isFinite) ||
			Math.abs(lat) > 85.051129 ||
			Math.abs(lng) > 180 ||
			angle < 0 ||
			angle > 360 ||
			factor < 0.01 ||
			factor > 1000
		) {
			error =
				'Enter both map coordinates, a heading from 0 to 360° and a scale from 0.01 to 1000. World maps support latitudes up to ±85.051129°.';
			return;
		}
		error = '';
		onchange({ latitude: lat, longitude: lng, heading: angle, scale: factor });
	}
</script>

<section id="world-placement-controls" class="space-y-4">
	<fieldset disabled={readOnly} class="grid grid-cols-2 gap-3">
		<legend class="mb-3 text-sm font-medium"
			>{readOnly ? 'Authored placement' : 'Position in the world'}</legend
		>
		<label for={`${uid}-lat`}
			>Latitude °<input
				id={`${uid}-lat`}
				name="world-latitude"
				class="input w-full"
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
				name="world-longitude"
				class="input w-full"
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
				name="world-heading"
				class="input w-full"
				type="number"
				step="any"
				min="0"
				max="360"
				bind:value={angle}
				{@attach scrubDraft(0.25)}
			/></label
		>
		<label for={`${uid}-scale`}
			>Placement scale<input
				id={`${uid}-scale`}
				name="world-scale"
				class="input w-full"
				type="number"
				step="any"
				min="0.01"
				max="1000"
				bind:value={factor}
				{@attach scrubDraft(scaleScrubRate)}
			/></label
		>
	</fieldset>
	{#if !readOnly}<button type="button" class="btn w-full btn-outline" onclick={apply}
			>Apply placement</button
		>{/if}
	{#if error}<p role="alert" class="text-sm text-base-content/80">{error}</p>{/if}
	<p class="text-xs text-base-content/60">
		Heading turns the asset clockwise relative to north. Scale adjusts this stop’s visual placement,
		not the source file’s physical calibration. No location is inferred from the model.
	</p>
</section>

<style>
	label {
		display: flex;
		flex-direction: column;
		min-width: 0;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
</style>
