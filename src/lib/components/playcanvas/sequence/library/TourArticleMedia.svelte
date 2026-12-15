<script lang="ts">
	import { tourMediaKind, type TourMedia } from './tour-library';
	import { tourSourceObjectUrl, type ResolveTourSourceMedia } from './tour-media';

	let {
		media,
		url: localUrl,
		resolveSourceMedia,
		language
	}: {
		media: TourMedia;
		url?: string;
		resolveSourceMedia?: ResolveTourSourceMedia;
		language?: string;
	} = $props();
	const uid = $props.id();
	const kind = $derived(tourMediaKind(media));
	const title = $derived(
		media.caption ||
			(kind === 'image' ? media.alt : '') ||
			media.file?.name ||
			media.source?.name ||
			'Codex tour diagram'
	);
	let loaded = $state<{ id: string; url: string }>();
	const url = $derived(
		media.source ? (loaded?.id === media.source.assetId ? loaded.url : undefined) : localUrl
	);
	let captionUrl = $state('');
	let failedUrl = $state<string>();
	let activeCues = $state('');
	let request: AbortController | undefined;
	let busy = $state(false);
	let failed = $state(false);

	$effect(() => {
		void media.source?.assetId;
		void resolveSourceMedia;
		return () => {
			request?.abort();
			if (loaded) URL.revokeObjectURL(loaded.url);
			loaded = undefined;
			busy = false;
			failed = false;
		};
	});

	async function load() {
		const source = media.source;
		const resolve = resolveSourceMedia;
		if (!source || !resolve || busy) return;
		const controller = new AbortController();
		request = controller;
		busy = true;
		failed = false;
		try {
			const next = await tourSourceObjectUrl(source, resolve, controller.signal);
			if (controller.signal.aborted) URL.revokeObjectURL(next);
			else loaded = { id: source.assetId, url: next };
		} catch {
			if (!controller.signal.aborted) failed = true;
		} finally {
			if (!controller.signal.aborted) busy = false;
		}
	}

	$effect(() => {
		const captions = media.captions;
		if (!url || !captions) return;
		const objectUrl = URL.createObjectURL(new Blob([captions], { type: 'text/vtt' }));
		captionUrl = objectUrl;
		return () => {
			URL.revokeObjectURL(objectUrl);
			captionUrl = '';
		};
	});

	function readCues(track: TextTrack) {
		activeCues = Array.from(track.activeCues ?? [], (cue) =>
			'text' in cue && typeof cue.text === 'string' ? cue.text.replace(/<[^>]*>/g, '') : ''
		).join('\n');
	}
</script>

<figure id="tour-article-media" class="min-w-0 space-y-2 rounded-lg border border-base-300 p-3">
	{#if url && failedUrl !== url}
		{#key url}
			{#if kind === 'image'}
				<img
					src={url}
					alt={media.alt}
					loading="lazy"
					referrerpolicy="no-referrer"
					onerror={() => {
						failedUrl = url;
					}}
				/>
			{:else if kind === 'audio'}
				<!-- svelte-ignore a11y_media_has_caption (Legacy media has captions only where authored.) -->
				<audio
					controls
					preload="none"
					src={url}
					aria-label={title}
					aria-details={media.transcript ? `${uid}-transcript` : undefined}
					onerror={() => {
						failedUrl = url;
					}}
				>
					{#if captionUrl}
						<track
							kind="captions"
							label="Captions"
							srclang={language?.toLowerCase() ?? 'en'}
							src={captionUrl}
							default
							onload={(event) => {
								(event.currentTarget as HTMLTrackElement).track.mode = 'hidden';
							}}
							oncuechange={(event) => readCues(event.currentTarget.track)}
						/>
					{/if}
				</audio>
				{#if captionUrl}<p class="text-sm whitespace-pre-wrap">{activeCues}</p>{/if}
			{:else}
				<!-- svelte-ignore a11y_media_has_caption (Validated videos supply WebVTT, unless explicitly authored as silent.) -->
				<video
					controls
					width="640"
					height="360"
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
							label="Captions"
							srclang={language?.toLowerCase() ?? 'en'}
							src={captionUrl}
						/>{/if}
				</video>
			{/if}
		{/key}
	{:else if !url && media.source && resolveSourceMedia}
		<button class="btn btn-outline btn-sm" type="button" disabled={busy} onclick={load}>
			{busy ? 'Loading edition media…' : `Load ${title}`}
		</button>
		{#if failed}<p class="text-sm" role="status">The edition media could not be loaded.</p>{/if}
	{:else}
		<p class="text-sm" role="status">
			{url
				? `This browser could not display ${title}.`
				: media.source
					? `Edition media unavailable: ${title}.`
					: `Local media unavailable: ${title}. Use Reconnect media in standalone Studio or relink the original file in the Media editor.`}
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
	{#if media.source && kind !== 'image' && !media.transcript && !media.captions}
		<p class="text-sm opacity-75">No transcript or captions were supplied with this source.</p>
	{/if}
	{#if url && media.source && kind === 'image' && !media.alt}
		<p class="text-sm opacity-75">The source supplies no alternative text for this image.</p>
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
