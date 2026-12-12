<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { pb } from '$lib/database/client';
	import {
		EditionStudioAccessError,
		EditionStudioSourceError
	} from '$lib/workflow/edition-studio-access';
	import type { EditionStudioContext } from '$lib/components/playcanvas/edition-studio';
	import type Studio from '$lib/components/playcanvas/sequence/SceneSequenceStudio.svelte';

	let { editionId, userId, onclose, onmodels }: {
		editionId: string;
		userId: string;
		onclose: () => void;
		onmodels: () => void;
	} = $props();

	let dialog: HTMLDialogElement;
	let Workspace = $state<typeof Studio>();
	let context = $state.raw<EditionStudioContext>();
	let error = $state('');
	let denied = $state(false);

	function focusReturn() {
		void tick().then(() =>
			dialog?.querySelector<HTMLElement>('[data-studio-return]')?.focus()
		);
	}

	onMount(() => {
		dialog.showModal();
		const lifetime = new AbortController();
		const deny = () => {
			if (lifetime.signal.aborted) return;
			context = undefined;
			denied = true;
			error = new EditionStudioAccessError().message;
			lifetime.abort();
			focusReturn();
		};
		const unsubscribe = pb.authStore.onChange(() => {
			if (lifetime.signal.aborted) return;
			if (
				!pb.authStore.isValid ||
				pb.authStore.record?.collectionName !== 'users' ||
				pb.authStore.record.id !== userId
			)
				deny();
		});
		const recheck = () => {
			if (!document.hidden) void context?.authorise().catch(() => {});
		};
		const timer = setInterval(recheck, 30_000);
		window.addEventListener('focus', recheck);
		document.addEventListener('visibilitychange', recheck);
		void (async () => {
			try {
				const { editionStudioSession } = await import('$lib/components/playcanvas/edition-studio');
				lifetime.signal.throwIfAborted();
				const session = editionStudioSession(editionId, userId, lifetime.signal, deny);
				const sessionContext = await session.load();
				const { default: component } = await import(
					'$lib/components/playcanvas/sequence/SceneSequenceStudio.svelte'
				);
				await session.authorise();
				lifetime.signal.throwIfAborted();
				Workspace = component;
				context = sessionContext;
				focusReturn();
			} catch (reason) {
				if (lifetime.signal.aborted) return;
				error =
					reason instanceof EditionStudioAccessError || reason instanceof EditionStudioSourceError
						? reason.message
						: 'Studio could not open this edition. Close Studio and try again from the workflow.';
				focusReturn();
			}
		})();
		return () => {
			unsubscribe();
			clearInterval(timer);
			window.removeEventListener('focus', recheck);
			document.removeEventListener('visibilitychange', recheck);
			lifetime.abort();
			dialog.close();
		};
	});
</script>

<dialog
	id="edition-studio-host"
	data-theme="dark"
	aria-label="PURE3D Studio, experimental edition workspace"
	bind:this={dialog}
	oncancel={(event) => {
		event.preventDefault();
		onclose();
	}}
>
	{#if Workspace && context}
		<Workspace editionContext={context} {onclose} onmodels={context.isPublished ? onclose : onmodels} />
	{:else}
		<div class="studio-opening">
			<h1 class="text-xl font-semibold">PURE3D Studio (experimental)</h1>
			{#if error}<p role="alert">{error}</p>
			{:else}<p role="status">Verifying access and preparing this edition…</p>{/if}
			{#if denied}
				<a class="btn btn-outline" data-studio-return href={resolve('/editions')}>Browse editions</a>
			{:else}
				<button type="button" class="btn btn-outline" data-studio-return onclick={onclose}>
					Return to edition workflow
				</button>
			{/if}
		</div>
	{/if}
</dialog>

<style>
	#edition-studio-host {
		inset: 0;
		margin: 0;
		width: 100%;
		max-width: none;
		height: 100dvh;
		max-height: none;
		padding: 0;
		border: 0;
		overscroll-behavior: contain;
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
	#edition-studio-host::backdrop {
		overflow: hidden;
		overscroll-behavior: contain;
	}
	.studio-opening {
		display: grid;
		justify-items: start;
		gap: 1rem;
		padding: 1.5rem;
	}
</style>
