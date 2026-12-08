<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { pb } from '$lib/database/client';
	import { GlobalRole } from '$lib/types/roles';
	import { EditionStudioAccessError } from '$lib/workflow/edition-studio-access';
	import type { EditionStudioContext } from '$lib/components/playcanvas/edition-studio';
	import type Studio from '$lib/components/playcanvas/sequence/SceneSequenceStudio.svelte';

	let { editionId, userId, allowed, onclose, onmodels }: {
		editionId: string;
		userId: string;
		allowed: boolean;
		onclose: () => void;
		onmodels: () => void;
	} = $props();

	let dialog: HTMLDialogElement;
	let Workspace = $state<typeof Studio>();
	let context = $state.raw<EditionStudioContext>();
	let error = $state('');

	function focusReturn() {
		void tick().then(() =>
			dialog?.querySelector<HTMLButtonElement>('[data-studio-return]')?.focus()
		);
	}

	onMount(() => {
		dialog.showModal();
		if (!allowed) {
			error = new EditionStudioAccessError().message;
			return () => dialog.close();
		}
		const lifetime = new AbortController();
		let session: ReturnType<typeof import('$lib/components/playcanvas/edition-studio').editionStudioSession> | undefined;
		const deny = () => {
			if (lifetime.signal.aborted) return;
			context = undefined;
			error = new EditionStudioAccessError().message;
			lifetime.abort();
			focusReturn();
		};
		const verify = async () => {
			try {
				if (!session) throw new EditionStudioAccessError();
				return await session.authorise();
			} catch (reason) {
				if (reason instanceof EditionStudioAccessError) deny();
				throw reason;
			}
		};
		const unsubscribe = pb.authStore.onChange(() => {
			if (lifetime.signal.aborted) return;
			if (!pb.authStore.isValid || pb.authStore.record?.collectionName !== 'users' ||
				pb.authStore.record.id !== userId || pb.authStore.record.role !== GlobalRole.Admin)
				deny();
		});
		const recheck = () => {
			if (!document.hidden && context) void verify().catch(() => {});
		};
		const timer = setInterval(recheck, 30_000);
		window.addEventListener('focus', recheck);
		document.addEventListener('visibilitychange', recheck);
		void (async () => {
			try {
				const { editionStudioSession } = await import('$lib/components/playcanvas/edition-studio');
				lifetime.signal.throwIfAborted();
				session = editionStudioSession(editionId, userId, lifetime.signal);
				const sessionContext = await session.load();
				const { default: component } = await import('$lib/components/playcanvas/sequence/SceneSequenceStudio.svelte');
				await verify();
				lifetime.signal.throwIfAborted();
				Workspace = component;
				context = {
					...sessionContext,
					authorise: verify,
					resolveAsset: async (id, signal) => {
						try {
							return await sessionContext.resolveAsset(id, signal);
						} catch (reason) {
							if (reason instanceof EditionStudioAccessError) deny();
							throw reason;
						}
					}
				};
				focusReturn();
			} catch (reason) {
				if (lifetime.signal.aborted) return;
				error = reason instanceof EditionStudioAccessError
					? reason.message
					: 'Studio could not open this edition. Close Studio and try again from the workflow.';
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
		<Workspace editionContext={context} {onclose} {onmodels} />
	{:else}
		<div class="studio-opening">
			<h1 class="text-xl font-semibold">PURE3D Studio (experimental)</h1>
			{#if error}<p role="alert">{error}</p>
			{:else}<p role="status">Verifying access and preparing this edition…</p>{/if}
			<button type="button" class="btn btn-outline" data-studio-return onclick={onclose}>Return to edition workflow</button>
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
