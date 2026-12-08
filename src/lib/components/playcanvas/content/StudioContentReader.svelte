<script lang="ts">
	import { sanitizeStudioContent } from './studio-content';

	let {
		text,
		html,
		empty = ''
	}: {
		text: string;
		html?: string;
		empty?: string;
	} = $props();

	const safeHtml = $derived(html ? sanitizeStudioContent(html) : '');
</script>

<div id="studio-content-reader" class="prose max-w-3xl wrap-anywhere text-base-content">
	{#if safeHtml}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- Studio sanitises its supported formatting before rendering. -->
		{@html safeHtml}
	{:else if text || empty}
		<p class="whitespace-pre-wrap">{text || empty}</p>
	{/if}
</div>

<style>
	#studio-content-reader {
		--tw-prose-body: var(--color-base-content);
		--tw-prose-headings: var(--color-base-content);
		--tw-prose-bold: var(--color-base-content);
		--tw-prose-code: var(--color-base-content);
		--tw-prose-counters: var(--color-base-content);
		--tw-prose-bullets: var(--color-base-content);
		--tw-prose-links: var(--color-accent);
		--tw-prose-quotes: var(--color-base-content);
	}
	#studio-content-reader :global(p) {
		white-space: pre-wrap;
	}
</style>
