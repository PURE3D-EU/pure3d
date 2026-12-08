<script lang="ts">
	import { pb } from '$lib/database/client';

	let { editionId, editorial = false }: { editionId: string; editorial?: boolean } = $props();
	interface Message {
		id: string;
		body: string;
		editorial: boolean;
		created: string;
	}
	let messages = $state<Message[]>([]);
	let body = $state('');
	let loading = $state(true);
	let ready = $state(false);
	let sending = $state(false);
	let error = $state('');
	let status = $state('');
	const fieldId = $props.id();

	$effect(() => {
		const id = editionId;
		let active = true;
		loading = true;
		ready = false;
		sending = false;
		error = '';
		body = '';
		status = '';
		messages = [];
		void pb
			.send<Message[]>(`/api/pure3d/editions/${id}/editorial-messages`, {
				method: 'GET',
				requestKey: null
			})
			.then((result) => {
				if (active) {
					messages = result;
					ready = true;
				}
			})
			.catch(() => {
				if (active) error = 'Could not load private messages. Reload this page to try again.';
			})
			.finally(() => {
				if (active) loading = false;
			});
		return () => {
			active = false;
		};
	});

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (!ready || sending) return;
		error = '';
		status = '';
		if (!body.trim()) {
			error = 'Write a message before sending.';
			return;
		}
		sending = true;
		const id = editionId;
		try {
			const result = await pb.send<Message>(`/api/pure3d/editions/${id}/editorial-messages`, {
				method: 'POST',
				body: { body }
			});
			if (editionId !== id) return;
			messages = [...messages, result];
			body = '';
			status = 'Private message sent.';
		} catch {
			if (editionId === id)
				error = 'Could not send your message. Your text has been kept; please try again.';
		} finally {
			if (editionId === id) sending = false;
		}
	}
</script>

<section
	id="editorial-messages"
	class="mb-5 rounded-box border border-base-300 bg-base-100 p-4"
	aria-labelledby={`${fieldId}-heading`}
>
	<div class="mb-4">
		<h2 id={`${fieldId}-heading`} class="font-semibold">Private editorial correspondence</h2>
		<p id={`${fieldId}-help`} class="mt-1 text-sm text-base-content/70">
			Only the editorial team and this proposal’s authors can read these messages. Share feedback,
			questions or the next steps here. Messages do not change the review decision or workflow
			status.
		</p>
	</div>
	{#if loading}
		<p role="status" class="text-sm text-base-content/70">Loading private messages…</p>
	{:else if ready}
		{#if messages.length}
			<ol class="mb-4 max-h-96 space-y-3 overflow-y-auto" aria-label="Private messages">
				{#each messages as message (message.id)}
					<li class="rounded-box bg-base-200 p-3">
						<p class="mb-1 text-sm font-semibold">
							{message.editorial ? 'Editorial team' : 'Proposal author'}
							<span class="font-normal text-base-content/60">
								· {new Date(message.created.replace(' ', 'T')).toLocaleString('en-GB')}
							</span>
						</p>
						<p class="text-sm wrap-anywhere whitespace-pre-wrap">{message.body}</p>
					</li>
				{/each}
			</ol>
		{:else if !error}
			<p class="mb-4 text-sm text-base-content/70">No private messages yet.</p>
		{/if}
		<form onsubmit={send} aria-labelledby={`${fieldId}-heading`}>
			<label for={`${fieldId}-body`} class="mb-1 block text-sm font-semibold">
				{editorial
					? 'Feedback or next steps (required)'
					: 'Message to the editorial team (required)'}
			</label>
			<textarea
				id={`${fieldId}-body`}
				name="body"
				class="textarea-bordered textarea w-full text-base"
				rows="4"
				required
				maxlength="5000"
				aria-describedby={`${fieldId}-help`}
				bind:value={body}
				disabled={sending}
			></textarea>
			<p class="mt-1 text-xs text-base-content/60">
				Up to 5,000 characters. Sent messages are kept in the workflow.
			</p>
			<button type="submit" class="btn mt-3 btn-sm btn-primary" disabled={sending}>
				{sending ? 'Sending…' : 'Send private message'}
			</button>
		</form>
	{/if}
	{#if error}
		<p class="mt-3 text-sm text-error" role="alert">{error}</p>
	{/if}
	<p class="mt-2 text-sm text-base-content/70" role="status">{status}</p>
</section>
