<script lang="ts">
	import { tourMediaKind, type TourMedia } from './tour-library';

	let { media, url }: { media: TourMedia; url?: string } = $props();
	const uid = $props.id();
	const kind = $derived(tourMediaKind(media));
	const title = $derived(
		media.caption || (kind === 'image' ? media.alt : '') || media.file?.name || 'Codex tour diagram'
	);
	let captionUrl = $state('');
	let failedUrl = $state<string>();

	$effect(() => {
		const captions = media.captions;
		if (!url || kind !== 'video' || !captions) return;
		const objectUrl = URL.createObjectURL(new Blob([captions], { type: 'text/vtt' }));
		captionUrl = objectUrl;
		return () => {
			URL.revokeObjectURL(objectUrl);
			captionUrl = '';
		};
	});
</script>

<figure id="tour-article-media" class="min-w-0 space-y-2 rounded-lg border border-base-300 p-3">
	{#if url && failedUrl !== url}
		{#key url}
			{#if kind === 'image'}
				<img
					src={url}
					alt={media.alt}
					loading="lazy"
					onerror={() => {
						failedUrl = url;
					}}
				/>
			{:else if kind === 'audio'}
				<audio
					controls
					preload="none"
					src={url}
					aria-label={title}
					aria-details={media.transcript ? `${uid}-transcript` : undefined}
					onerror={() => {
						failedUrl = url;
					}}
				></audio>
			{:else}
				<!-- svelte-ignore a11y_media_has_caption (Validated videos supply WebVTT, unless explicitly authored as silent.) -->
				<video
					controls
					playsinline
					preload="none"
					muted={media.silent}
					src={url}
					aria-label={title}
					aria-details={media.transcript ? `${uid}-transcript` : undefined}
					onerror={() => {
						failedUrl = url;
					}}
				>
					{#if captionUrl}<track
							kind="captions"
							label="English"
							srclang="en"
							src={captionUrl}
						/>{/if}
				</video>
			{/if}
		{/key}
	{:else}
		<p class="text-sm" role="status">
			{url
				? `This browser could not display ${title}.`
				: `Local media unavailable: ${title}. Relink the original file in the Media editor.`}
		</p>
	{/if}
	{#if media.caption || media.credit}
		<figcaption class="text-sm wrap-anywhere">
			{#if media.caption}<p>{media.caption}</p>{/if}
			{#if media.credit}<p class="opacity-75">{media.credit}</p>{/if}
		</figcaption>
	{/if}
	{#if media.transcript}
		<details id={`${uid}-transcript`}>
			<summary>Transcript or description</summary>
			<p class="text-sm wrap-anywhere whitespace-pre-wrap">{media.transcript}</p>
		</details>
	{/if}
</figure>

<style>
	img,
	audio,
	video {
		display: block;
		max-inline-size: 100%;
	}

	img,
	video {
		max-block-size: 24rem;
		object-fit: contain;
	}
</style>
