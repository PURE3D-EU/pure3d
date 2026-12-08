<script lang="ts">
	import { page } from '$app/stores';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	let pages = $derived(data.pages);
	let currentSlug = $derived(
		$page.route.id === '/documentation/authoring-drafts'
			? 'authoring-drafts'
			: $page.params.slug || ''
	);
</script>

<div id="documentation-layout" class="container mx-auto max-w-7xl px-4 py-8">
	<div class="flex flex-col gap-8 lg:flex-row">
		<!-- Sidebar -->
		<nav
			aria-label="Publishing guide"
			class="shrink-0 lg:sticky lg:top-[calc(var(--site-header-height,76px)+2rem)] lg:w-64 lg:self-start"
		>
			<!-- Mobile: horizontal scrollable tabs -->
			<div class="flex gap-2 overflow-x-auto border-b border-base-300 pb-3 lg:hidden">
				<a
					href={resolve('/documentation')}
					class="rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition hover:border-base-content"
					class:border-ink={!currentSlug}
					class:bg-ink={!currentSlug}
					class:text-paper={!currentSlug}
					class:border-base-300={!!currentSlug}
				>
					Get started
				</a>
				<a
					href={resolve('/documentation/authoring-drafts')}
					aria-current={currentSlug === 'authoring-drafts' ? 'page' : undefined}
					class="rounded-full border border-base-300 px-4 py-2 text-sm font-semibold whitespace-nowrap hover:border-base-content"
				>
					Authoring drafts
				</a>
				{#each pages as p (p.id)}
					<a
						href={resolve('/documentation/[slug]', { slug: p.slug })}
						class="rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition hover:border-base-content"
						class:border-ink={currentSlug === p.slug}
						class:bg-ink={currentSlug === p.slug}
						class:text-paper={currentSlug === p.slug}
						class:border-base-300={currentSlug !== p.slug}
					>
						{p.title}
					</a>
				{/each}
			</div>

			<!-- Desktop: vertical sidebar -->
			<div class="hidden lg:block">
				<h2 class="mt-2 mb-5 text-2xl font-bold tracking-tight text-base-content">
					Publish with us
				</h2>
				<ul class="w-full border-t border-base-300">
					<li class="border-b border-base-300">
						<a
							href={resolve('/documentation')}
							class="block border-l-2 border-transparent px-3 py-3 text-sm transition hover:bg-base-200/60"
							class:border-l-vermillion={!currentSlug}
							class:bg-base-200={!currentSlug}
						>
							<span class:font-bold={!currentSlug}>Get started</span>
						</a>
					</li>
					<li class="border-b border-base-300">
						<a
							href={resolve('/documentation/authoring-drafts')}
							aria-current={currentSlug === 'authoring-drafts' ? 'page' : undefined}
							class="block border-l-2 border-transparent px-3 py-3 text-sm hover:bg-base-200/60"
							class:border-l-vermillion={currentSlug === 'authoring-drafts'}
							class:bg-base-200={currentSlug === 'authoring-drafts'}
						>
							Authoring drafts
						</a>
					</li>
					{#each pages as p (p.id)}
						<li class="border-b border-base-300">
							<a
								href={resolve('/documentation/[slug]', { slug: p.slug })}
								class="block border-l-2 border-transparent px-3 py-3 text-sm transition hover:bg-base-200/60"
								style:padding-left={`${12 + p.depth * 14}px`}
								class:border-l-vermillion={currentSlug === p.slug}
								class:bg-base-200={currentSlug === p.slug}
							>
								<span class:font-bold={currentSlug === p.slug}>{p.title}</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		</nav>

		<!-- Content -->
		<main class="min-w-0 flex-1">
			{@render children?.()}
		</main>
	</div>
</div>
