<script lang="ts">
	import { tick } from 'svelte';
	import type { EditionStudioContext } from '../../edition-studio';
	import type { StudioArchive } from '../studio-document';
	import { platformDraftClient, draftError, type DraftHistory } from './client';

	let {
		context,
		archive,
		dirty,
		pending,
		onrestore,
		onsaved
	}: {
		context: EditionStudioContext;
		archive: StudioArchive;
		dirty: boolean;
		pending: boolean;
		onrestore: (next: StudioArchive, revision: number) => void;
		onsaved?: (snapshot: StudioArchive, revision: number) => void;
	} = $props();

	let dialog: HTMLDialogElement;
	let client: ReturnType<typeof platformDraftClient>;
	let request: AbortController | undefined;
	let history = $state.raw<DraftHistory>();
	let busy = $state('');
	let error = $state('');
	let notice = $state('');
	let base = $state(0);
	let review = $state.raw<{
		action: 'save' | 'restore';
		revision: number;
		snapshot: StudioArchive;
	}>();
	const dates = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

	function reset() {
		request?.abort();
		request = undefined;
		history = review = undefined;
		busy = error = notice = '';
	}

	$effect(() => {
		client = platformDraftClient(context, () => {
			reset();
			base = 0;
			error = 'Your Studio session changed. Reopen this edition from the workflow.';
		});
		return () => {
			reset();
			base = 0;
			client.dispose();
		};
	});

	export function open() {
		if (dialog.open) return;
		reset();
		dialog.showModal();
		void load();
	}

	async function load(previous?: DraftHistory) {
		if (busy) return;
		reset();
		const operation = (request = new AbortController());
		busy = 'Loading platform history…';
		try {
			const result = await client.list(operation.signal, previous);
			if (operation === request && dialog.open) history = result;
		} catch (reason) {
			if (operation === request) error = draftError(reason, 'list');
		} finally {
			if (operation === request) busy = '';
		}
	}

	function ask(action: 'save' | 'restore', revision: number) {
		if (!history || busy || pending) return;
		error = notice = '';
		review = { action, revision, snapshot: archive };
		void tick().then(() => dialog?.querySelector<HTMLButtonElement>('[data-cancel]')?.focus());
	}

	function cancel() {
		const key = review?.action === 'save' ? 'save' : review?.revision;
		review = undefined;
		void tick().then(() =>
			dialog?.querySelector<HTMLButtonElement>(`[data-action="${key}"]`)?.focus()
		);
	}

	async function confirm() {
		if (!history || busy || pending || !review) return;
		const { action, revision, snapshot } = review;
		const operation = (request = new AbortController());
		const current = () => operation === request && dialog.open;
		const unchanged = () => current() && snapshot === archive && !pending;
		review = undefined;
		busy =
			action === 'save'
				? 'Saving a platform revision… If you close now, check history before trying again.'
				: `Opening revision ${revision}…`;
		try {
			if (action === 'save') {
				const saved = await client.save(snapshot, revision, operation.signal, unchanged);
				if (!current()) return;
				context.scope.assertSession();
				base = saved.revision;
				history = { ...history, head: base, revisions: [saved, ...history.revisions] };
				notice = `Saved platform revision ${base}. ${
					unchanged() ? 'Browser draft unchanged.' : 'Newer edits were not included.'
				}`;
				onsaved?.(snapshot, base);
			} else {
				const next = await client.read(revision, operation.signal);
				if (!current()) return;
				if (!unchanged()) {
					error = 'Your open work changed. Review it before opening a platform copy.';
					return;
				}
				context.scope.assertSession();
				onrestore(next, revision);
				base = revision;
				dialog.close();
			}
		} catch (reason) {
			if (!current()) return;
			error = draftError(reason, action);
			history = undefined;
		} finally {
			if (operation === request) busy = '';
		}
	}
</script>

<dialog
	id="platform-drafts"
	bind:this={dialog}
	aria-labelledby="platform-drafts-title"
	onclose={() => {
		if (!dialog.open) reset();
	}}
>
	<div class="modal-body">
		<div class="row">
			<h2 id="platform-drafts-title">Platform drafts</h2>
			<button type="button" class="studio-button" onclick={() => dialog.close()}>Close</button>
		</div>
		<p>
			{context.title} · These revisions are private to your account. Saving does not change the original
			Voyager SVX, publish this edition or replace your browser draft.
		</p>
		<p class="studio-hint">
			Only Studio JSON is saved. Models stay with the edition. Local media files must be relinked on
			another device.
		</p>
		<p class="studio-error" class:sr-only={!error} role="alert">{error}</p>
		<p class:sr-only={!notice} role="status">{notice}</p>
		{#if pending}
			<p>Finish pending edits and wait for any browser save before saving or opening a copy.</p>
		{/if}
		{#if busy}
			<p>{busy}</p>
		{:else if review}
			{#if review.snapshot !== archive}
				<p>Your open work changed. Cancel and review it before continuing.</p>
			{/if}
			{#if review.action === 'restore'}
				<h3>Open revision {review.revision} as an editable copy?</h3>
				<p id="platform-drafts-warning">
					This replaces the open scene and clears its undo history.
					{#if dirty}
						<strong>Unsaved changes will be lost.</strong> Cancel and save in this browser or export
						JSON first to keep them.
					{/if}
				</p>
			{:else}
				<h3>Save the open scene to the platform?</h3>
				<p id="platform-drafts-warning">
					{#if review.revision}
						This copy will become the latest revision after revision {review.revision}. Earlier
						revisions remain in history. Studio will not merge changes.
					{:else}
						This will create the first platform revision for this edition.
					{/if}
				</p>
			{/if}
			<div class="row">
				<button type="button" class="studio-button" data-cancel onclick={cancel}>Cancel</button>
				<button
					type="button"
					class="studio-button"
					class:btn-primary={review.action === 'save'}
					aria-describedby="platform-drafts-warning"
					disabled={pending || review.snapshot !== archive}
					onclick={confirm}
				>
					{review.action === 'save' ? 'Save platform revision' : 'Replace open scene'}
				</button>
			</div>
		{:else}
			{#if history}
				{#if history.head > base}
					<p class="studio-hint">
						{#if base}Your last platform copy was revision {base}.{/if}
						The latest platform revision is {history.head}. Check the history before making your
						open copy the latest revision.
					</p>
				{/if}
				<div class="row">
					<h3>Revision history</h3>
					<button
						type="button"
						class="studio-button btn-primary"
						data-action="save"
						disabled={pending}
						onclick={() => history && ask('save', history.head)}
					>
						Save to platform…
					</button>
				</div>
				<ol>
					{#each history.revisions as item (item.revision)}
						<li class="row">
							<div>
								<strong>Revision {item.revision}</strong>
								{#if item.revision === history.head}
									· Latest{/if}
								<p>{item.title}</p>
								<p class="studio-hint">
									{dates.format(new Date(item.created.replace(' ', 'T')))}
									{#if item.publishedCopy}
										· Published source copy{/if}
								</p>
							</div>
							<button
								type="button"
								class="studio-button"
								data-action={item.revision}
								aria-label={`Open copy of revision ${item.revision}`}
								disabled={pending}
								onclick={() => ask('restore', item.revision)}
							>
								Open copy…
							</button>
						</li>
					{:else}
						<li>No platform revisions yet. Save the open scene to start the history.</li>
					{/each}
				</ol>
				{#if history.nextBefore}
					<button type="button" class="studio-button" onclick={() => load(history)}>
						Show older revisions
					</button>
				{/if}
			{:else}
				<p>
					Close this window and choose File → Save in this browser or export Studio JSON instead.
				</p>
			{/if}
			<button type="button" class="studio-button" onclick={() => load()}>Refresh history</button>
		{/if}
	</div>
</dialog>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	ol {
		display: grid;
		gap: 0.75rem;
	}
</style>
