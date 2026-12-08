<script lang="ts">
	let {
		latitude,
		longitude,
		place = ''
	}: {
		latitude: number | null;
		longitude: number | null;
		place?: string;
	} = $props();
	let visible = $state(false);
	let span = $state(0.08);
	const valid = $derived(
		latitude !== null &&
			longitude !== null &&
			Number.isFinite(latitude) &&
			Math.abs(latitude) <= 90 &&
			Number.isFinite(longitude) &&
			Math.abs(longitude) <= 180
	);
	const url = $derived(
		valid
			? `https://www.openstreetmap.org/export/embed.html?bbox=${Math.max(-180, longitude! - span)},${Math.max(-90, latitude! - span)},${Math.min(180, longitude! + span)},${Math.min(90, latitude! + span)}&layer=mapnik&marker=${latitude},${longitude}`
			: ''
	);
</script>

<section id="place-map" class="space-y-3">
	{#if valid}
		<div class="flex flex-wrap items-center justify-between gap-2 text-sm">
			<span>{place || 'Selected location'} · {latitude?.toFixed(4)}, {longitude?.toFixed(4)}</span>
			<button type="button" class="btn btn-outline btn-sm" onclick={() => (visible = !visible)}>
				{visible ? 'Hide map' : 'Load interactive map'}
			</button>
		</div>
		{#if visible}
			<iframe
				src={url}
				title={`Location map: ${place || 'selected coordinates'}`}
				class="h-64 w-full rounded-lg border border-base-300"
				loading="lazy"
				referrerpolicy="no-referrer"
			></iframe>
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="btn btn-outline btn-sm"
					disabled={span <= 0.0025}
					onclick={() => (span = Math.max(0.0025, span / 2))}>Closer to pin</button
				>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					disabled={span >= 40}
					onclick={() => (span = Math.min(40, span * 2))}>Wider context</button
				>
				<a
					class="link text-sm"
					href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=12/${latitude}/${longitude}`}
					target="_blank"
					rel="noopener noreferrer">Open larger map ↗</a
				>
			</div>
		{:else}
			<p class="text-xs text-base-content/60">
				Loading the map connects to OpenStreetMap. Coordinates place a pin; the map can be panned
				and zoomed. Place and period remain independent.
			</p>
		{/if}
	{:else}
		<div class="rounded-lg bg-base-200 p-4 text-sm text-base-content/60">
			No location assigned. Enter latitude and longitude to place a map pin. A place name alone does
			not imply coordinates.
		</div>
	{/if}
</section>
