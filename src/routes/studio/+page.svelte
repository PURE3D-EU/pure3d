<script lang="ts">
	import { browser, dev } from '$app/environment';
	import { page } from '$app/state';
	import SceneSequenceStudio from '$lib/components/playcanvas/sequence/SceneSequenceStudio.svelte';
	import StudioHome from './StudioHome.svelte';

	const start = $derived(page.url.searchParams.get('demo'));
	const editor = $derived(page.url.searchParams.has('editor'));
	// The larger scene is a private rehearsal asset on the local development machine only.
	async function rehearsalAvailable() {
		if (!browser || !dev || location.hostname !== '127.0.0.1') return false;
		try {
			const response = await fetch('/studio-preview/dublin.glb', { method: 'HEAD' });
			return response.ok && response.headers.get('Content-Type') === 'model/gltf-binary';
		} catch {
			return false;
		}
	}
	const rehearsal = $derived(
		start && page.url.searchParams.get('street') !== 'public'
			? rehearsalAvailable()
			: Promise.resolve(false)
	);
</script>

<svelte:head
	><title>PURE3D Studio{start ? ' · Objects in the light' : editor ? ' · Local editor' : ''}</title
	></svelte:head
>

<div id="page" class="h-full">
	{#if start}
		{#key start}
			{#await rehearsal}
				<p role="status" class="grid h-full place-items-center">Preparing the showcase…</p>
			{:then street}
				<SceneSequenceStudio demo={{ start, street }} />
			{/await}
		{/key}
	{:else if editor}
		<SceneSequenceStudio standalone="editor" />
	{:else}
		<StudioHome />
	{/if}
</div>
