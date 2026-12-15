<script lang="ts">
	import { base } from '$app/paths';
	import { onDestroy } from 'svelte';
	import FolderOpen from '~icons/ph/folder-open';
	import DownloadSimple from '~icons/ph/download-simple';
	import { MAX_SEQUENCE_BYTES } from '../sequence-model';
	import { parseStudioArchive, type StudioArchive } from '../studio-document';
	import { checkLocalProject, newLocalProject, type RegisterFile } from './local-project';
	import IiifImport from './IiifImport.svelte';
	import IiifExport from './IiifExport.svelte';

	let {
		viewer,
		ready,
		dirty,
		pending,
		onreview,
		registerFile,
		onopen,
		onsave,
		onsnapshot
	}: {
		viewer: boolean;
		ready: boolean;
		dirty: boolean;
		pending?: string;
		onreview: () => void;
		registerFile: RegisterFile;
		onopen: (project: StudioArchive, source: 'GLB' | 'Studio JSON' | 'IIIF') => void;
		onsave: () => void;
		onsnapshot: () => StudioArchive | undefined;
	} = $props();

	let dialog: HTMLDialogElement;
	let busy = $state(false);
	let error = $state('');
	let panel = $state<'files' | 'import' | 'export'>('files');
	let snapshot = $state.raw<StudioArchive>();
	let generation = 0;
	onDestroy(() => {
		generation++;
	});

	export function show() {
		generation++;
		busy = false;
		error = '';
		panel = 'files';
		dialog.showModal();
	}

	function open(project: StudioArchive, source: Parameters<typeof onopen>[1]) {
		if (!dialog.open) return;
		checkLocalProject(project);
		dialog.close();
		onopen(project, source);
	}

	export function drop(files: FileList) {
		if (!ready || busy || dialog.open) return;
		show();
		const file = files[0];
		if (files.length !== 1 || !/\.(glb|json)$/i.test(file.name)) {
			error = 'Drop one GLB or Studio JSON file. For IIIF, choose Open IIIF manifest.';
			return;
		}
		void load(file, /\.glb$/i.test(file.name) ? 'GLB' : 'Studio JSON');
	}

	function select(input: HTMLInputElement, source: 'GLB' | 'Studio JSON') {
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy) return;
		void load(file, source);
	}

	async function load(file: File, source: 'GLB' | 'Studio JSON') {
		const request = generation;
		busy = true;
		error = '';
		try {
			if (source === 'Studio JSON' && file.size > MAX_SEQUENCE_BYTES)
				throw new Error('Choose a Studio JSON file up to 2 MB.');
			if (source === 'GLB' && !/\.glb$/i.test(file.name))
				throw new Error('Choose a self-contained GLB file.');
			const project =
				source === 'GLB'
					? newLocalProject(await registerFile(file))
					: parseStudioArchive(await file.text());
			if (request === generation) open(project, source);
		} catch (reason) {
			if (request === generation)
				error = reason instanceof Error ? reason.message : 'Cannot open this file.';
		} finally {
			if (request === generation) busy = false;
		}
	}

	function exportPanel() {
		snapshot = onsnapshot();
		if (!snapshot) return dialog.close();
		try {
			checkLocalProject(snapshot);
			panel = 'export';
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Cannot export this project.';
		}
	}
</script>

<div id="standalone-files" class="studio-actions justify-end">
	{#if pending}
		<button
			class="draft-marker changed"
			onclick={onreview}
			data-studio-tip={`Review unapplied edits in ${pending}`}>Review edits</button
		>
	{:else if dirty}
		<span class="draft-marker changed" role="status">Unsaved changes</span>
	{/if}
	<button
		class="studio-button"
		aria-label="Files"
		data-studio-tip="Open local files or exchange IIIF manifests"
		disabled={!ready}
		onclick={show}
	>
		<FolderOpen aria-hidden="true" /> <span class="max-sm:sr-only">Files</span>
	</button>
	{#if !viewer}
		<button
			class="studio-button btn-primary"
			aria-keyshortcuts="Control+S Meta+S"
			data-studio-tip="Download Studio JSON · Ctrl / ⌘ S"
			disabled={!ready}
			onclick={onsave}
		>
			<DownloadSimple aria-hidden="true" /> <span class="max-sm:sr-only">Save JSON</span>
		</button>
	{/if}
	<dialog
		bind:this={dialog}
		aria-labelledby="local-project-title"
		onclose={() => {
			generation++;
			snapshot = undefined;
			panel = 'files';
		}}
	>
		<div class="modal-body">
			<h2 id="local-project-title">
				{panel === 'files'
					? 'Open local files'
					: panel === 'import'
						? 'Open IIIF manifest'
						: 'Export IIIF manifest'}
			</h2>
			{#if panel === 'files'}
				<p class="studio-hint">
					Files stay on your device. Studio JSON stores the scene and tours, not the models or
					library media. Keep the originals to reconnect them.
				</p>
				<label class="studio-field">
					<span
						>{viewer ? 'View a GLB' : 'New project from GLB'} · self-contained, up to 100 MiB</span
					>
					<input
						type="file"
						accept=".glb"
						disabled={busy}
						onchange={(event) => select(event.currentTarget, 'GLB')}
					/>
				</label>
				<label class="studio-field">
					<span>Open Studio JSON · up to 2 MB</span>
					<input
						type="file"
						accept=".json,application/json"
						disabled={busy}
						onchange={(event) => select(event.currentTarget, 'Studio JSON')}
					/>
				</label>
				{#if busy}<p role="status">Checking file…</p>{/if}
				{#if error}<p class="studio-error" role="alert">{error}</p>{/if}
				<div class="studio-actions">
					<button class="studio-button" disabled={busy} onclick={() => (panel = 'import')}
						>Open IIIF manifest</button
					>
					{#if !viewer}
						<button class="studio-button" disabled={busy} onclick={exportPanel}
							>Export IIIF manifest</button
						>
					{/if}
				</div>
				<a
					href={`${base}/studio${viewer ? '' : '/viewer'}`}
					target="_blank"
					rel="noopener noreferrer"
				>
					Open {viewer ? 'editor' : 'viewer'} in a new tab
				</a>
			{:else if panel === 'import'}
				<IiifImport {registerFile} onopen={(archive) => open(archive, 'IIIF')} />
			{:else if snapshot && !viewer}
				<IiifExport archive={snapshot} />
			{/if}
			<div class="studio-actions">
				{#if panel !== 'files'}<button
						class="studio-button"
						onclick={() => {
							panel = 'files';
							error = '';
						}}>Back</button
					>{/if}
				<button class="studio-button" onclick={() => dialog.close()}>Close</button>
			</div>
		</div>
	</dialog>
</div>
