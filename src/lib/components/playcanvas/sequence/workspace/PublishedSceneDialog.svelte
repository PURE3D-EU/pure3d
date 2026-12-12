<script lang="ts">
	import PublishedExamples from '../import-report/PublishedExamples.svelte';

	let {
		busy,
		onopen
	}: {
		busy: boolean;
		onopen: (address: string) => void;
	} = $props();
	let dialog: HTMLDialogElement;
	let address = $state('');

	export function show() {
		dialog.showModal();
	}

	function open(value: string) {
		if (busy || !value.trim()) return;
		dialog.close();
		onopen(value.trim());
	}
</script>

<dialog id="published-scene-dialog" bind:this={dialog} aria-labelledby="public-svx-title">
	<div class="modal-body">
		<h2 id="public-svx-title">Open a published Voyager edition</h2>
		<p class="studio-hint">
			Edit a local Studio copy. The published edition and its Voyager files stay unchanged.
		</p>
		<PublishedExamples {busy} onopen={open} />
		<form
			class="grid gap-3"
			onsubmit={(event) => {
				event.preventDefault();
				open(address);
			}}
		>
			<div class="studio-field">
				<label for="published-svx">Or enter a public PURE3D SVX address</label>
				<input
					id="published-svx"
					type="url"
					required
					maxlength="2048"
					spellcheck="false"
					autocapitalize="off"
					bind:value={address}
				/>
			</div>
			<div class="studio-actions">
				<button type="button" class="studio-button" onclick={() => dialog.close()}>Cancel</button>
				<button type="submit" class="studio-button btn-primary" disabled={busy}>Open a copy</button>
			</div>
		</form>
	</div>
</dialog>
