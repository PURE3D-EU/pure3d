<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import AuthoringWorkspace from '$lib/components/playcanvas/authoring/AuthoringWorkspace.svelte';
	import SceneSequenceStudio from '$lib/components/playcanvas/sequence/SceneSequenceStudio.svelte';
	import type { StudioArchive } from '$lib/components/playcanvas/sequence/studio-document';
	import type { Tour } from '$lib/components/playcanvas/authoring/tour-model';

	const startInOriginal = untrack(
		() =>
			page.url.searchParams.get('workspace') === 'original' || page.url.searchParams.has('sample')
	);
	let inOriginal = $state(startInOriginal);
	let openedOriginal = $state(startInOriginal);
	let openedStudio = $state(!startInOriginal);
	let legacyDirty = $state(false);
	let studioDirty = $state(false);
	let legacyCopy = $state.raw<{
		tour: Tour;
		sourceMedia: StudioArchive['sourceMedia'];
		file?: File;
	}>();
	let previousSample = untrack(() => page.url.searchParams.get('sample'));
	let workspaceHost: HTMLDivElement;

	function switchWorkspace(original: boolean) {
		const url = new URL(location.href);
		if (original) {
			openedOriginal = true;
			url.searchParams.set('workspace', 'original');
			if (previousSample) url.searchParams.set('sample', previousSample);
		} else {
			openedStudio = true;
			previousSample = url.searchParams.get('sample');
			url.searchParams.delete('sample');
			url.searchParams.delete('workspace');
		}
		inOriginal = original;
		replaceState(url, page.state);
		void tick().then(() =>
			workspaceHost
				.querySelector<HTMLElement>(
					original ? '#authoring-workspace .back-link' : '#scene-sequence-studio .studio-brand a'
				)
				?.focus()
		);
	}
</script>

<svelte:head>
	<title>{inOriginal ? 'Original authoring editor' : 'Scene and tour Studio'} | PURE3D</title>
	<meta
		name="description"
		content="Arrange models, author a timeline and read a 3D tour in the local PURE3D Studio."
	/>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="page" data-theme="dark" class="authoring-studio">
	<div class="workspace-host" bind:this={workspaceHost}>
		{#if openedStudio}
			<SceneSequenceStudio
				active={!inOriginal}
				legacyOpen={legacyDirty}
				bind:draftDirty={studioDirty}
				{legacyCopy}
				onlegacy={() => switchWorkspace(true)}
			/>
		{/if}
		{#if openedOriginal}
			<div class="original-host" hidden={!inOriginal}>
				<AuthoringWorkspace
					suspended={!inOriginal}
					bind:draftDirty={legacyDirty}
					otherDraftDirty={studioDirty}
					onstudio={() => switchWorkspace(false)}
					onsequence={(copy) => {
						legacyCopy = copy;
						switchWorkspace(false);
					}}
				/>
			</div>
		{/if}
	</div>
</main>

<style>
	.authoring-studio {
		position: fixed;
		inset: 0;
		z-index: 60;
		height: 100dvh;
		background: #181818;
		color: #e7e7e7;
		color-scheme: dark;
		--color-base-100: #181818;
		--color-base-200: #1f1f1f;
		--color-base-300: #313131;
		--color-base-content: #e7e7e7;
		--color-primary: #315b45;
		--color-primary-content: #eef9f3;
		--color-accent: #a7d8bc;
		--color-accent-content: #181818;
		--color-neutral: #272727;
		--color-neutral-content: #e7e7e7;
	}
	.workspace-host,
	.original-host {
		height: 100%;
	}
	:global(body:has(.authoring-studio)) {
		overflow: hidden;
		background: #181818;
	}
	:global(html:has(.authoring-studio)) {
		overflow: hidden;
		scrollbar-gutter: auto;
		background: #181818 !important;
	}
	:global(body:has(.authoring-studio) #header),
	:global(body:has(.authoring-studio) .feedback-pill),
	:global(body:has(.authoring-studio) #feedback-pill),
	:global(body:has(.authoring-studio) #site-footer) {
		display: none;
	}
</style>
