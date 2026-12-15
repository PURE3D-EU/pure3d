<script lang="ts">
	import { resolve } from '$app/paths';
	import { authStore } from '$lib/database';
	import ContentRenderer from '$lib/components/content/ContentRenderer.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let root = $derived(data.root);
	let chapters = $derived(data.pages.filter((page) => page.slug));
</script>

<svelte:head>
	<title>{root?.title || 'Publishing guide'} | PURE3D</title>
	{#if root?.summary}<meta name="description" content={root.summary} />{/if}
</svelte:head>

<div id="documentation-page" class="pb-8">
	{#if root && data.overview?.hasContent}
		{#if !data.overview.hasHeading}
			<h1 class="mb-6 text-4xl font-bold tracking-tight">{root.title}</h1>
		{/if}
		<ContentRenderer
			content={root.body}
			className="prose max-w-none [&>.not-prose+.not-prose]:mt-16"
			guide="landing"
			signedIn={authStore.isAuthenticated}
		/>
	{:else}
		<section class="prose max-w-none">
			<h1>{root?.title || 'Publishing guide'}</h1>
			{#if root?.summary}<p>{root.summary}</p>{/if}
			{#if chapters.length}
				<ul>
					{#each chapters as chapter (chapter.id)}
						<li>
							<a href={resolve('/documentation/[slug]', { slug: chapter.slug })}>
								{chapter.title}
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p>No guide chapters are available at the moment.</p>
				<a href={resolve('/')}>Return home</a>
			{/if}
		</section>
	{/if}
</div>
