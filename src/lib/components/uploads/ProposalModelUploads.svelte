<script lang="ts">
	import { pb } from '$lib/database/client';
	import type { RecordModel } from 'pocketbase';
	import TrashIcon from '~icons/lucide/trash-2';
	import VoyagerPreview from './VoyagerPreview.svelte';

	type Model = { file: string; assets: string[]; scene?: string };
	type Props = {
		edition: RecordModel;
		disabled?: boolean;
		readOnly?: boolean;
		onupdated?: (record: RecordModel) => void;
		onuploadstatechange?: (uploading: boolean) => void | Promise<void>;
	};
	let {
		edition = $bindable(),
		disabled = false,
		readOnly = false,
		onupdated,
		onuploadstatechange
	}: Props = $props();
	const mainExtensions = ['.glb', '.gltf'];
	const companion = /\.(bin|png|jpe?g|webp|ktx2|basis|hdr|exr)$/i;
	let previewFile = $state('');
	const maxSize = 200 * 1024 * 1024;
	let uploading = $state(false);
	let error = $state('');
	let input: HTMLInputElement | undefined = $state();
	let models = $derived(readModels(edition.proposalModels));
	let ungroupedFiles = $derived(
		readOnly
			? [
					...fileList(edition.proposalModelFiles),
					...fileList(edition.proposalModelAssets),
					...fileList(edition.proposalModelScenes)
				].filter((file) =>
					models.every((model) =>
						file !== model.file && file !== model.scene && !model.assets.includes(file)
					)
				)
			: []
	);

	function readModels(value: unknown): Model[] {
		return Array.isArray(value)
			? value.filter(
					(model): model is Model =>
						!!model &&
						typeof model === 'object' &&
						typeof (model as Model).file === 'string' &&
						Array.isArray((model as Model).assets)
				)
			: [];
	}
	function fileList(value: unknown): string[] {
		return Array.isArray(value)
			? value.filter((file): file is string => typeof file === 'string' && !!file)
			: typeof value === 'string' && value
				? [value]
				: [];
	}
	function basename(value: string) {
		return value.slice(Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\')) + 1);
	}
	function main(files: File[]) {
		return files.filter((file) =>
			mainExtensions.some((extension) => file.name.toLowerCase().endsWith(extension))
		);
	}
	async function download(filename: string) {
		error = '';
		try {
			const token = await pb.files.getToken();
			const anchor = document.createElement('a');
			anchor.href = pb.files.getURL(edition, filename, { token, download: true });
			anchor.download = basename(filename);
			anchor.click();
		} catch {
			error = 'Could not download the file. Please try again.';
		}
	}
	async function upload(event: Event) {
		const files = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
		(event.currentTarget as HTMLInputElement).value = '';
		await uploadFiles(files);
	}
	async function uploadFiles(files: File[]) {
		if (readOnly || disabled || uploading || !files.length) return;
		const mains = main(files);
		if (mains.length !== 1) {
			error = 'Choose one GLB or glTF model at a time, together with any buffers or textures.';
			return;
		}
		if (files.some((file) => file !== mains[0] && !companion.test(file.name))) {
			error = 'Only buffers and textures can accompany a model. Add other documents as supporting files.';
			return;
		}
		if (files.some((file) => file.size > maxSize)) {
			error = 'Each model or companion file must be 200 MB or smaller.';
			return;
		}
		uploading = true;
		error = '';
		try {
			await onuploadstatechange?.(true);
			const form = new FormData();
			form.append('proposalModelFiles+', mains[0]);
			for (const file of files.filter((file) => file !== mains[0]))
				form.append('proposalModelAssets+', file);
			edition = await pb.collection('editions').update(edition.id, form, { requestKey: null });
			onupdated?.(edition);
		} catch (cause) {
			error = (cause as Error).message || 'Model upload failed.';
		} finally {
			uploading = false;
			onuploadstatechange?.(false);
		}
	}
	async function remove(model: Model) {
		if (readOnly || disabled || uploading) return;
		uploading = true;
		try {
			await onuploadstatechange?.(true);
			edition = await pb.collection('editions').update(
				edition.id,
				{
					'proposalModelFiles-': [model.file],
					'proposalModelAssets-': model.assets,
					'proposalModelScenes-': model.scene ? [model.scene] : []
				},
				{ requestKey: null }
			);
			onupdated?.(edition);
		} catch (cause) {
			error = (cause as Error).message || 'Could not remove model.';
		} finally {
			uploading = false;
			onuploadstatechange?.(false);
		}
	}
</script>

<div id="proposal-model-uploads" class="space-y-4">
	{#if models.length || ungroupedFiles.length}
		<p class="text-sm text-base-content/75">
			Preview a GLB or glTF model here, or download its files.
			You may need to restore companion filenames to match the references in the model.
		</p>
		<ul class="grid gap-4 sm:grid-cols-2">
			{#each models as model (model.file)}
				<li class="flex min-w-0 items-start justify-between gap-2 rounded-lg bg-base-200 p-3">
					<ul class="min-w-0 space-y-2">
						{#if /\.(glb|gltf)$/i.test(model.file)}
							<li><button type="button" class="btn btn-outline btn-sm"
								aria-expanded={previewFile === model.file}
								onclick={() => (previewFile = previewFile === model.file ? '' : model.file)}
							>{previewFile === model.file ? 'Close preview' : 'Preview model'}</button></li>
						{/if}
						{#each [model.file, ...model.assets, ...(model.scene ? [model.scene] : [])] as filename (filename)}
							<li>{@render downloadFile(filename)}</li>
						{/each}
					</ul>
					{#if !readOnly}
						<button
							type="button"
							class="btn btn-square btn-ghost btn-sm shrink-0"
							onclick={() => remove(model)}
							aria-label={`Remove ${basename(model.file)}`}
							title="Remove model"
							disabled={disabled || uploading}
						><TrashIcon class="size-4" aria-hidden="true" /></button>
					{/if}
				</li>
			{/each}
			{#each ungroupedFiles as filename (filename)}
				<li class="min-w-0 rounded-lg bg-base-200 p-3">{@render downloadFile(filename)}</li>
			{/each}
		</ul>
		{#each models.filter((model) => model.file === previewFile) as model (model.file)}
			<VoyagerPreview
				edition={{ ...edition, isPublished: false, modelFile: model.file, modelAssets: model.assets, sceneDocument: '' }}
				title={`Proposal model: ${basename(model.file)}`} height="360px"
			/>
		{/each}
	{/if}
	{#if !readOnly}
		<div
			class="rounded-lg border border-dashed border-base-300 bg-base-200/40 p-4 text-center"
			role="presentation"
			ondragover={(event) => event.preventDefault()}
			ondrop={(event) => {
				event.preventDefault();
				void uploadFiles(Array.from(event.dataTransfer?.files || []));
			}}
		>
			<p class="mb-2 text-xs text-base-content/80">
				Drop one 3D model with its companion files here, or choose files below.
			</p>
			<input
				bind:this={input}
				class="hidden"
				type="file"
				multiple
				accept=".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.ktx2,.basis,.hdr,.exr"
				onchange={upload}
				disabled={disabled || uploading}
			/>
			<button
				type="button"
				class="btn btn-outline btn-sm"
				onclick={() => input?.click()}
				disabled={disabled || uploading}>{uploading ? 'Uploading…' : 'Add model files'}</button
			>
		</div>
	{/if}
	{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
</div>

{#snippet downloadFile(filename: string)}
	<button
		type="button"
		class="link link-primary text-left text-sm break-all"
		onclick={() => download(filename)}
	>Download {basename(filename)}</button>
{/snippet}
