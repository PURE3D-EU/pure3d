<script lang="ts">
	import {
		selectSvxDerivative,
		svxQualityChoices,
		svxSceneVariantNames,
		type SequenceAssetSelection,
		type SequenceAssetSelections,
		type SvxAssetCatalogue,
		type SvxQuality,
		type SvxVariantNames
	} from './choices';

	type SelectEvent = Event & { currentTarget: HTMLSelectElement };

	let {
		catalogue,
		instanceId,
		selections,
		variantNamesByInstance = {},
		onchange
	}: {
		catalogue: SvxAssetCatalogue;
		instanceId?: string | null;
		selections?: SequenceAssetSelections;
		variantNamesByInstance?: SvxVariantNames;
		onchange: (next: SequenceAssetSelections) => void;
	} = $props();

	const captions: Record<SvxQuality, string> = {
		Thumb: 'Thumbnail',
		Low: 'Low',
		Medium: 'Medium',
		High: 'High',
		Highest: 'Highest'
	};
	const number = (value: string) => (value === '' ? undefined : Number(value));
	const selected = $derived(
		instanceId && selections?.models && Object.hasOwn(selections.models, instanceId)
			? selections.models[instanceId]
			: undefined
	);
	const model = $derived(instanceId ? catalogue.get(instanceId) : undefined);
	const derivative = $derived(selectSvxDerivative(model, selected?.quality));
	const qualityOptions = $derived(svxQualityChoices(model, derivative));
	const overlays = $derived(derivative?.overlays ?? []);
	const variants = $derived((instanceId && variantNamesByInstance[instanceId]) || []);
	const sceneVariants = $derived(svxSceneVariantNames(catalogue, variantNamesByInstance));
	const hasSceneChoices = $derived(
		catalogue.size > 1 &&
			sceneVariants.length > 1 &&
			[...catalogue.keys()].every((key) => Object.hasOwn(variantNamesByInstance, key))
	);

	function update(patch: Partial<SequenceAssetSelection>) {
		if (!instanceId) return;
		const row = { ...selected, ...patch };
		const models = { ...selections?.models };
		if (Object.values(row).some((value) => value !== undefined)) models[instanceId] = row;
		else delete models[instanceId];
		onchange({ ...selections, models: Object.keys(models).length ? models : undefined });
	}
</script>

{#if qualityOptions.length > 1 || variants.length > 1 || overlays.some(Boolean) || hasSceneChoices}
	<section id="svx-asset-inspector" class="studio-group">
		<h3 class="font-semibold">Published assets</h3>
		{#if qualityOptions.length > 1}
			<label class="studio-field">
				<span>Model quality</span>
				<select
					value={selected?.quality ? derivative?.quality : ''}
					onchange={(event: SelectEvent) =>
						update({
							quality: (event.currentTarget.value || undefined) as SvxQuality | undefined,
							overlay: undefined
						})}
				>
					<option value="">Edition default</option>
					{#each qualityOptions as option (option.quality)}
						<option value={option.quality}>{captions[option.quality]}</option>
					{/each}
				</select>
			</label>
		{/if}
		{#if hasSceneChoices}
			<label class="studio-field">
				<span>Scene material variant</span>
				<select
					value={selections?.sceneVariant ?? ''}
					onchange={(event: SelectEvent) =>
						onchange({
							...selections,
							sceneVariant: number(event.currentTarget.value)
						})}
				>
					<option value="">Model defaults</option>
					{#each sceneVariants as name, index (name)}
						<option value={index}>{name}</option>
					{/each}
				</select>
			</label>
		{/if}
		{#if variants.length > 1}
			<label class="studio-field">
				<span>Model material variant</span>
				<select
					value={selected?.variant ?? ''}
					onchange={(event: SelectEvent) => update({ variant: number(event.currentTarget.value) })}
				>
					<option value="">{hasSceneChoices ? 'Follow scene' : 'Edition default'}</option>
					{#each variants as name, index (index)}
						<option value={index}>{name}</option>
					{/each}
				</select>
			</label>
		{/if}
		{#if overlays.some(Boolean)}
			<label class="studio-field">
				<span>Overlay map</span>
				<select
					value={selected?.overlay ?? 0}
					onchange={(event: SelectEvent) => update({ overlay: Number(event.currentTarget.value) })}
				>
					<option value={0}>No overlay</option>
					{#each overlays as map, index (index)}
						{#if map}<option value={index + 1}>{map.name}</option>{/if}
					{/each}
				</select>
			</label>
		{/if}
	</section>
{/if}
