<script lang="ts">
	import RichTextEditor from '$lib/components/ui/RichTextEditor.svelte';
	import {
		MAX_STUDIO_CONTENT_HTML_LENGTH,
		MAX_STUDIO_CONTENT_TEXT_LENGTH,
		sanitizeStudioContent,
		studioTextAsHtml
	} from './studio-content';

	let {
		text,
		html,
		label = 'Story',
		onchange
	}: {
		text: string;
		html?: string;
		label?: string;
		onchange: (content: { text: string; html: string }) => void;
	} = $props();

	const labelId = $props.id();
	const content = $derived((html && sanitizeStudioContent(html)) || studioTextAsHtml(text));
	let overLimit = $state(false);
</script>

<div id="studio-content-field" class="min-w-0 space-y-2">
	<p id={labelId} class="text-sm font-medium">{label}</p>
	<RichTextEditor
		localStory
		labelledBy={labelId}
		{content}
		minHeight="8rem"
		onchange={(html, text) => {
			overLimit =
				html.length > MAX_STUDIO_CONTENT_HTML_LENGTH ||
				text.length > MAX_STUDIO_CONTENT_TEXT_LENGTH;
			onchange({ text, html });
		}}
	/>
	{#if overLimit}
		<p class="text-sm text-error" role="alert">Shorten the story before saving.</p>
	{/if}
</div>
