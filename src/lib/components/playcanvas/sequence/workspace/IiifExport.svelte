<script lang="ts">
	import { untrack } from 'svelte';
	import { IIIF_VERSION_LABEL, exportIiifManifest, iiifExportModels } from '../iiif';
	import type { StudioArchive } from '../studio-document';

	let { archive }: { archive: StudioArchive } = $props();
	let title = $state(untrack(() => archive.sequence.title));
	let manifestId = $state('');
	let modelUrls = $state<Record<string, string>>({});
	let error = $state('');
	let review = $state.raw<ReturnType<typeof exportIiifManifest>>();
	const models = untrack(() => {
		try {
			return iiifExportModels(archive);
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'No eligible models.';
			return [];
		}
	});

	function preview(event: SubmitEvent) {
		event.preventDefault();
		error = '';
		try {
			review = exportIiifManifest(archive, { title, manifestId, modelUrls });
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Cannot create this manifest.';
		}
	}

	function download() {
		if (!review) return;
		const blob = new Blob([JSON.stringify(review.manifest, null, 2)], {
			type: 'application/ld+json'
		});
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = 'manifest.json';
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 1000);
	}
</script>

<div id="iiif-export" class="grid min-w-0 gap-3">
	<p class="studio-hint">{IIIF_VERSION_LABEL} · Static scene only. Keep Studio JSON for editing.</p>
	{#if review}
		<h3>Review before downloading</h3>
		{#each review.warnings as warning}<p>{warning}</p>{/each}
		<details class="min-w-0">
			<summary>Manifest JSON</summary>
			<pre class="max-h-64 overflow-auto text-xs">{JSON.stringify(review.manifest, null, 2)}</pre>
		</details>
		<div class="studio-actions">
			<button class="studio-button" onclick={() => (review = undefined)}>Edit details</button>
			<button class="studio-button btn-primary" onclick={download}>Download manifest</button>
		</div>
	{:else if models.length}
		<p>
			Use public HTTPS addresses without credentials, queries or fragments. No files are uploaded or
			checked online.
		</p>
		<form class="grid gap-3" autocomplete="off" onsubmit={preview}>
			<label class="studio-field">
				<span>Public title</span>
				<input required maxlength="200" bind:value={title} />
			</label>
			<label class="studio-field">
				<span>Public manifest ID</span>
				<input type="url" required maxlength="2048" spellcheck="false" bind:value={manifestId} />
			</label>
			{#each models as model, index (model.id)}
				<label class="studio-field">
					<span>Public .glb URL · {index + 1}. {model.label}</span>
					<input
						type="url"
						required
						maxlength="2048"
						spellcheck="false"
						bind:value={modelUrls[model.id]}
					/>
				</label>
			{/each}
			<button type="submit" class="studio-button btn-primary">Review manifest</button>
		</form>
	{/if}
	{#if error}<p class="studio-error" role="alert">{error}</p>{/if}
</div>
