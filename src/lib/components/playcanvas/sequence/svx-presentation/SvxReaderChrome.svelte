<script lang="ts">
	import type { Snippet } from 'svelte';
	import Eye from '~icons/ph/eye';
	import EyeSlash from '~icons/ph/eye-slash';
	import { presentationSlots, type SequencePresentation } from './presentation';

	let {
		presentation,
		chrome,
		logo,
		menu,
		tools,
		children
	}: {
		presentation?: SequencePresentation;
		chrome?: Snippet;
		logo?: Snippet;
		menu?: Snippet;
		tools?: Snippet;
		/** Persistent controls such as leaving reader mode do not depend on source settings. */
		children?: Snippet;
	} = $props();

	const uid = $props.id();
	let restored = $state(false);
	const initiallyHidden = $derived(presentation?.interface?.visible === false);
	const slots = $derived(presentationSlots(presentation, restored));
	const allowed = $derived(presentationSlots(presentation, true));
</script>

<div id="svx-reader-chrome">
	{#if initiallyHidden && (chrome || (logo && allowed.logo) || (menu && allowed.menu) || (tools && allowed.tools))}
		<button
			type="button"
			class="studio-button"
			aria-controls={`${uid}-controls`}
			aria-expanded={slots.chrome}
			onclick={() => (restored = !restored)}
		>
			{#if slots.chrome}<EyeSlash aria-hidden="true" />{:else}<Eye aria-hidden="true" />{/if}
			{slots.chrome ? 'Hide viewer controls' : 'Show viewer controls'}
		</button>
	{/if}
	<div
		id={`${uid}-controls`}
		class:flex={slots.chrome}
		class="flex-wrap items-center gap-2"
		hidden={!slots.chrome}
	>
		{#if slots.chrome}
			{@render chrome?.()}
			{#if slots.logo}{@render logo?.()}{/if}
			{#if slots.menu}{@render menu?.()}{/if}
			{#if slots.tools}{@render tools?.()}{/if}
		{/if}
	</div>
	{@render children?.()}
</div>
