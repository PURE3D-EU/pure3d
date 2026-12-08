<script lang="ts">
	import { parseAnnotationCategories } from '$lib/components/voyager/edition-content';
	import { readSvxModelTags, type SvxModelTags } from '../svx-tags';
	import { scrubDraft } from '../studio-fields.svelte';

	let {
		settings,
		onchange
	}: {
		settings?: SvxModelTags;
		onchange: (settings: SvxModelTags) => void | boolean;
	} = $props();
	let error = $state('');

	function apply(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		error = '';
		const fields = new FormData(event.currentTarget);
		try {
			const hiddenOpacity = Number(fields.get('hidden-opacity')) / 100;
			const next = readSvxModelTags({
				tags: parseAnnotationCategories(fields.get('model-tags')),
				hiddenOpacity,
				materialOverride: fields.has('material-override')
			});
			if (onchange(next) === false) error = 'The model settings were not accepted.';
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'The model tags could not be updated.';
		}
	}
</script>

<details id="model-tags-editor" class="studio-group">
	<summary>Model tag filter</summary>
	<form class="studio-group" aria-label="Model tag filter" onsubmit={apply}>
		<label class="studio-field">
			<span>Tags, separated by commas</span>
			<input name="model-tags" value={settings?.tags.join(', ') ?? ''} />
		</label>
		<label class="studio-field">
			<span>Opacity when filtered out (%)</span>
			<input
				name="hidden-opacity"
				type="number"
				min="0"
				max="100"
				step="any"
				value={(settings?.hiddenOpacity ?? 0) * 100}
				required
				{@attach scrubDraft(0.25)}
			/>
		</label>
		<label class="flex items-center gap-2">
			<input
				name="material-override"
				type="checkbox"
				checked={settings?.materialOverride ?? false}
			/>
			Use faded opacity for this model when tags do not match
		</label>
		<p class="studio-hint">
			Untagged models do not require a match. A tour step can override fading. Explicitly hidden
			models stay hidden.
		</p>
		<button type="submit" class="studio-button">Apply model tags</button>
	</form>
	{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
</details>
