<script lang="ts">
	import { TOUR_MEDIA_ACCEPT, type TourMediaRegistry } from '../library/tour-media';
	import type { TourMedia, TourMediaFile } from '../library/tour-library';

	let { media, registry }: { media: TourMedia[]; registry: TourMediaRegistry } = $props();
	const missing = $derived(
		media.flatMap((item) => (item.file && !registry.resolve(item) ? [item.file] : []))
	);
	let error = $state('');
	let busy = $state(false);

	async function reconnect(input: HTMLInputElement, original: TourMediaFile) {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		error = '';
		busy = true;
		try {
			await registry.register(file, original);
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Cannot reconnect this file.';
		} finally {
			busy = false;
		}
	}
</script>

<section id="local-media-links" class:studio-group={missing.length > 0} hidden={!missing.length}>
	<h3>Reconnect media</h3>
	{#each missing as original}
		<label class="studio-field">
			<span>{original.name}</span>
			<input
				type="file"
				accept={TOUR_MEDIA_ACCEPT}
				disabled={busy}
				onchange={(event) => reconnect(event.currentTarget, original)}
			/>
		</label>
	{/each}
	{#if error}<p class="studio-error" role="alert">{error}</p>{/if}
</section>
