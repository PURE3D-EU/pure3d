<script lang="ts">
	import {
		IIIF_MAX_BYTES,
		IIIF_VERSION_LABEL,
		importIiifManifest,
		readIiifManifest
	} from '../iiif';
	import type { LocalStudioFile } from '../../authoring/studio-assets';
	import type { StudioArchive } from '../studio-document';
	import type { RegisterFile } from './local-project';

	let {
		registerFile,
		onopen
	}: {
		registerFile: RegisterFile;
		onopen: (project: StudioArchive) => void;
	} = $props();
	let preview = $state.raw<ReturnType<typeof readIiifManifest>>();
	let bindings = $state.raw<Record<string, LocalStudioFile>>({});
	let error = $state('');
	let busy = $state(false);

	async function select(input: HTMLInputElement, id?: string) {
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy) return;
		busy = true;
		error = '';
		try {
			if (id) {
				const { [id]: _, ...rest } = bindings;
				bindings = rest;
				if (!/\.glb$/i.test(file.name)) throw new Error('Choose a self-contained GLB file.');
				const local = await registerFile(file);
				bindings = { ...rest, [id]: local };
			} else {
				preview = undefined;
				bindings = {};
				if (file.size > IIIF_MAX_BYTES) throw new Error('Choose a manifest up to 1 MB.');
				preview = readIiifManifest(await file.text());
			}
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Cannot open this file.';
		} finally {
			busy = false;
		}
	}

	function open() {
		if (!preview || busy) return;
		try {
			onopen(importIiifManifest(preview, bindings));
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Cannot convert this manifest.';
		}
	}
</script>

<div id="iiif-import" class="grid min-w-0 gap-3">
	<p class="studio-hint">
		{IIIF_VERSION_LABEL} · One embedded 3D Scene. Nothing is fetched from the manifest.
	</p>
	<label class="studio-field">
		<span>Local manifest JSON · up to 1 MB</span>
		<input
			type="file"
			accept=".json,.jsonld,application/json,application/ld+json"
			disabled={busy}
			onchange={(event) => select(event.currentTarget)}
		/>
	</label>
	{#if preview}
		<h3>
			{preview.title} · {preview.placements.length}
			{preview.placements.length === 1 ? 'placement' : 'placements'}
		</h3>
		<details>
			<summary>Source labels and metadata</summary>
			{#each Object.entries(preview.labels) as [language, labels]}
				<p>Manifest ({language}): {labels.join(' · ')}</p>
			{/each}
			{#each Object.entries(preview.sceneLabels ?? {}) as [language, labels]}
				<p>Scene ({language}): {labels.join(' · ')}</p>
			{/each}
			{#each preview.placements as item, i}
				<p>{i + 1}. {item.labels ? Object.values(item.labels).flat().join(' · ') : item.label}</p>
			{/each}
			{#each preview.metadata as item}
				<p>
					{Object.values(item.label).flat().join(' · ')}: {Object.values(item.value)
						.flat()
						.join(' · ')}
				</p>
			{/each}
		</details>
		{#each preview.warnings as warning}<p class="studio-hint">{warning}</p>{/each}
		<p>
			Match each source below to a local GLB. Studio checks the file, not whether it is the one at
			the address.
		</p>
		{#each preview.models as model (model.id)}
			<label class="studio-field min-w-0">
				<span class="wrap-anywhere">{model.label} · {model.url}</span>
				<input
					type="file"
					accept=".glb"
					disabled={busy}
					onchange={(event) => select(event.currentTarget, model.id)}
				/>
				{#if bindings[model.id]}<span>Checked: {bindings[model.id].name}</span>{/if}
			</label>
		{/each}
	{/if}
	{#if busy}<p role="status">Checking file…</p>{/if}
	{#if error}<p class="studio-error" role="alert">{error}</p>{/if}
	{#if preview}
		<button
			class="studio-button btn-primary"
			disabled={busy || preview.models.some(({ id }) => !bindings[id])}
			onclick={open}>Open local scene</button
		>
	{/if}
</div>
