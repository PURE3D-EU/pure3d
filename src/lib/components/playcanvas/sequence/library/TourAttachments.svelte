<script lang="ts">
	import ArrowDown from '~icons/ph/arrow-down';
	import ArrowUp from '~icons/ph/arrow-up';
	import FilePlus from '~icons/ph/file-plus';
	import X from '~icons/ph/x';
	import {
		MAX_ARTICLE_MEDIA,
		MAX_LIBRARY_ITEMS,
		tourMediaKind,
		type TourMedia
	} from './tour-library';
	import { TOUR_MEDIA_ACCEPT } from './tour-media';

	let {
		label,
		ids,
		media,
		mediaName,
		busy,
		onchange,
		onfile
	}: {
		label: string;
		ids: string[];
		media: ReadonlyMap<string, TourMedia>;
		mediaName: (item: TourMedia) => string;
		busy: boolean;
		onchange: (ids: string[]) => void;
		onfile: (event: Event) => void;
	} = $props();

	let picker = $state<HTMLInputElement>();
	const available = $derived([...media.values()].filter(({ id }) => !ids.includes(id)));

	function move(index: number, offset: number) {
		const order = [...ids];
		[order[index], order[index + offset]] = [order[index + offset], order[index]];
		onchange(order);
	}
</script>

<fieldset id="tour-attachments" class="studio-form">
	<legend class="mb-2 text-sm font-medium">{label}</legend>
	{#if ids.length}
		<ol class="grid min-w-0 gap-1">
			{#each ids as id, index (id)}
				{@const item = media.get(id)}
				{@const name = item ? mediaName(item) : 'Missing attachment'}
				<li class="flex min-w-0 items-center gap-1">
					<span class="min-w-0 flex-1 wrap-anywhere">{index + 1}. {name}</span>
					{#if ids.length > 1}
						<button
							type="button"
							class="studio-button"
							aria-label={`Move up: ${name}`}
							data-studio-tip="Move up"
							disabled={index === 0}
							onclick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></button
						>
						<button
							type="button"
							class="studio-button"
							aria-label={`Move down: ${name}`}
							data-studio-tip="Move down"
							disabled={index === ids.length - 1}
							onclick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></button
						>
					{/if}
					<button
						type="button"
						class="studio-button"
						aria-label={`Remove attachment: ${name}`}
						data-studio-tip="Remove attachment"
						onclick={() => onchange(ids.filter((value) => value !== id))}
						><X aria-hidden="true" /></button
					>
				</li>
			{/each}
		</ol>
	{/if}
	{#if ids.length >= MAX_ARTICLE_MEDIA}
		<p class="studio-hint">Attachment limit reached. Remove an item to add another.</p>
	{:else}
		<div class="studio-actions">
			{#if available.length}
				<div class="studio-field flex-1">
					<select
						aria-label={label}
						value=""
						onchange={(event) => {
							const id = event.currentTarget.value;
							if (id) onchange([...ids, id]);
							event.currentTarget.value = '';
						}}
					>
						<option value="">Choose media</option>
						{#each available as item (item.id)}
							<option value={item.id}>{mediaName(item)} · {tourMediaKind(item)}</option>
						{/each}
					</select>
				</div>
			{/if}
			<input hidden type="file" accept={TOUR_MEDIA_ACCEPT} bind:this={picker} onchange={onfile} />
			<button
				type="button"
				class="studio-button"
				disabled={busy || media.size >= MAX_LIBRARY_ITEMS}
				onclick={() => picker?.click()}><FilePlus aria-hidden="true" /> Add file</button
			>
		</div>
	{/if}
</fieldset>
