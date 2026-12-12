<script lang="ts">
	import ImportReport from '../import-report/ImportReport.svelte';
	import type { SvxImportReport } from '../import-report/report';
	import type { StudioSvxInfo } from '../studio-document';

	let {
		title,
		address,
		report,
		notes,
		info,
		models
	}: {
		title?: string;
		address?: string;
		report?: SvxImportReport;
		notes: string[];
		info?: StudioSvxInfo;
		models: { name: string; status: string }[];
	} = $props();

	let dialog: HTMLDialogElement;
	export function show() {
		dialog.showModal();
	}
</script>

<dialog id="source-report-dialog" bind:this={dialog} aria-labelledby="studio-report-title">
	<div class="modal-body">
		<h2 id="studio-report-title">Import report · {title ?? 'Published Voyager source'}</h2>
		<p class="studio-hint">
			{title
				? 'This is a private Studio copy. Saving it does not change Voyager, review or publication. Avoid saving private content on a shared device.'
				: 'Studio edits do not change the original published scene.'}
		</p>
		{#if address}<p class="studio-hint">{address}</p>{/if}
		<ImportReport {report} />
		{#if !report && notes.length}
			<ul class="list-disc space-y-2 pl-5">
				{#each notes as note}<li>{note}</li>{/each}
			</ul>
		{/if}
		{#if info}
			<dl>
				{#if info.version}<dt>Source format version</dt>
					<dd>{info.version}</dd>{/if}
				{#if info.generator}<dt>Source generator</dt>
					<dd>{info.generator}</dd>{/if}
				{#if info.copyright}
					<dt>SVX copyright statement (not a model licence)</dt>
					<dd>{info.copyright}</dd>
				{/if}
			</dl>
		{/if}
		{#if models.length}
			<h3>Current model files</h3>
			<ul class="list-disc space-y-2 pl-5">
				{#each models as model}<li>{model.name}: {model.status}</li>{/each}
			</ul>
		{/if}
		<form method="dialog"><button class="studio-button">Close</button></form>
	</div>
</dialog>

<style>
	.modal-body {
		grid-template-columns: minmax(0, 1fr);
		overflow-wrap: anywhere;
	}
</style>
