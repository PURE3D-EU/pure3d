<script lang="ts">
	import { studioArticleParts } from '../../content/studio-article';
	import StudioContentReader from '../../content/StudioContentReader.svelte';
	import TourArticleMedia from './TourArticleMedia.svelte';
	import { tourMediaKind, type TourArticle, type TourMedia } from './tour-library';
	import type { ResolveTourSourceMedia, TourMediaRegistry } from './tour-media';

	let {
		article,
		media,
		registry,
		full,
		resolveSourceMedia,
		language
	}: {
		article: TourArticle;
		media: ReadonlyMap<string, TourMedia>;
		registry: TourMediaRegistry;
		full: boolean;
		resolveSourceMedia?: ResolveTourSourceMedia;
		language?: string;
	} = $props();
	const parts = $derived(article.html ? studioArticleParts(article.html) : []);
	const inline = $derived(new Set(parts.flatMap((part) => ('id' in part ? [part.id] : []))));
	const attachments = $derived(article.mediaIds.filter((id) => !inline.has(id)));
</script>

<div id="tour-article-body">
	{#if parts.length}
		<div class="article-flow">
			{#each parts as part}
				{#if 'html' in part}
					<StudioContentReader text="" html={part.html} />
				{:else if full}
					{@const item = media.get(part.id)}
					{#if item}
						<div
							class="media-block"
							class:left={part.align === 'left'}
							class:right={part.align === 'right'}
							class:image={tourMediaKind(item) === 'image'}
						>
							<TourArticleMedia
								media={item}
								url={registry.resolve(item)}
								{resolveSourceMedia}
								{language}
							/>
						</div>
					{/if}
				{/if}
			{/each}
		</div>
	{:else}
		<StudioContentReader text={article.text} />
	{/if}
	{#if full}
		{#each attachments as id (id)}
			{@const item = media.get(id)}
			{#if item}
				<TourArticleMedia
					media={item}
					url={registry.resolve(item)}
					{resolveSourceMedia}
					{language}
				/>
			{/if}
		{/each}
	{:else if inline.size || attachments.length}
		<p class="text-sm">Media in the expanded view</p>
	{/if}
</div>

<style>
	#tour-article-body {
		display: grid;
		gap: 0.75rem;
		min-width: 0;
	}

	.article-flow {
		display: flow-root;
	}

	.media-block {
		box-sizing: border-box;
		max-inline-size: 100%;
		margin-block: 0.75rem;
	}

	.image {
		inline-size: fit-content;
		margin-inline: auto;
	}

	@media (min-width: 36rem) {
		.image.left,
		.image.right {
			max-inline-size: 42%;
		}

		.image.left {
			float: left;
			margin-inline: 0 0.75rem;
		}

		.image.right {
			float: right;
			margin-inline: 0.75rem 0;
		}
	}

	.media-block:not(.image).left {
		justify-items: start;
	}

	.media-block:not(.image).right {
		justify-items: end;
	}

	.media-block:not(.image) {
		display: grid;
		justify-items: center;
	}
</style>
