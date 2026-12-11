<script lang="ts">
	import { onMount } from 'svelte';
	import { pb } from '$lib/database/client';
	import { audienceKey, loadEditionAudiences } from '$lib/edition-audiences';
	import type { RecordModel } from 'pocketbase';

	let { existing }: { existing: string[] } = $props();
	let terms = $state<RecordModel[]>([]);
	let value = $state('');
	let busy = $state(true);
	let loaded = $state(false);
	let error = $state('');
	const keys = $derived(new Set(terms.map((term) => audienceKey(term.value))));

	async function load() {
		try {
			terms = await loadEditionAudiences();
			loaded = true;
			error = '';
		} catch {
			error = 'The audience terms could not be loaded.';
		} finally {
			busy = false;
		}
	}
	onMount(() => {
		void load();
	});

	async function save(term?: RecordModel) {
		if (!loaded || busy) return;
		const label = value.trim();
		if (!term && (!label || keys.has(audienceKey(label)))) {
			error = 'Enter a new audience term.';
			return;
		}
		if (
			term &&
			!confirm(`Remove “${term.value}” from the choices? Existing edition metadata will be kept.`)
		)
			return;
		busy = true;
		error = '';
		try {
			if (term) await pb.collection('keywords').delete(term.id);
			else
				await pb
					.collection('keywords')
					.create({ name: 'audience', category: 'audience', value: label });
			value = '';
			await load();
		} catch {
			error = 'The audience vocabulary could not be updated.';
		} finally {
			busy = false;
		}
	}
</script>

<details id="audience-vocabulary" class="mb-6 rounded-box border border-base-300 p-4">
	<summary class="cursor-pointer font-semibold">Audience vocabulary</summary>
	<p class="my-3 text-sm">
		These are the choices authors can select. Only approved terms used by an edition appear in the
		catalogue filter. Removing a term does not change any edition.
	</p>
	<form
		class="flex flex-wrap items-end gap-2"
		onsubmit={(e) => {
			e.preventDefault();
			void save();
		}}
	>
		<label class="grid gap-1 text-sm"
			>Audience term
			<input
				class="input-bordered input"
				list="existing-audiences"
				maxlength="160"
				required
				bind:value
			/>
		</label>
		<datalist id="existing-audiences">
			{#each existing.filter((label) => !keys.has(audienceKey(label))) as label (label)}
				<option value={label}></option>
			{/each}
		</datalist>
		<button class="btn btn-primary" disabled={busy || !loaded}>Add term</button>
	</form>
	{#if error}<p class="mt-2 text-sm text-error" role="alert">{error}</p>{/if}
	{#if loaded}
		<ul class="mt-3 space-y-1">
			{#each terms as term (term.id)}
				<li class="flex items-center gap-2 text-sm">
					{term.value}
					<button
						class="btn btn-ghost btn-xs"
						type="button"
						disabled={busy}
						aria-label={`Remove ${term.value}`}
						onclick={() => save(term)}>Remove</button
					>
				</li>
			{:else}<li class="text-sm">No approved terms yet.</li>{/each}
		</ul>
	{/if}
</details>
