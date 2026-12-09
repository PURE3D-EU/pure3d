<script lang="ts">
	import Camera from '~icons/ph/camera';
	import Cube from '~icons/ph/cube';
	import Palette from '~icons/ph/palette';
	import Ruler from '~icons/ph/ruler';
	import Scissors from '~icons/ph/scissors';
	import Sliders from '~icons/ph/sliders-horizontal';
	import type { SequenceCamera } from '../sequence-model';
	import { studioFields } from '../studio-fields.svelte';
	import type {
		InspectionClip,
		InspectionMaterial,
		ObjectInspection,
		StepInspection
	} from './inspection';
	type ControlEvent<T extends HTMLElement> = Event & { currentTarget: T };

	let {
		stopId = null,
		instances,
		selectedId = null,
		inspection,
		tapePicking = false,
		onchange,
		onpicktape,
		oncapturecamera,
		onrestorecamera
	}: {
		stopId?: string | null;
		instances: readonly { id: string; label: string; kind?: 'mesh' | 'splat' }[];
		selectedId?: string | null;
		inspection?: StepInspection;
		tapePicking?: boolean;
		onchange: (next: StepInspection, input?: HTMLInputElement) => void;
		onpicktape: (instanceId: string | null) => void;
		oncapturecamera: () => SequenceCamera | null;
		onrestorecamera?: () => void;
	} = $props();

	let objectId = $state<string | null>(null);
	let selected = $derived(
		instances.find(({ id }) => id === objectId) ??
			instances.find(({ id }) => id === selectedId) ??
			instances[0]
	);
	let effect = $derived(
		selected && inspection?.objects && Object.hasOwn(inspection.objects, selected.id)
			? inspection.objects[selected.id]
			: undefined
	);
	let clipPercent = $derived(Math.round((effect?.clip?.position ?? 0.5) * 100));
	const defaultClip: InspectionClip = { axis: 'x', position: 0.5 };
	const fields = studioFields();

	function updateObject(change: Partial<ObjectInspection>, input?: HTMLInputElement) {
		if (!stopId || !selected) return;
		const next = { ...effect, ...change };
		const objects = { ...inspection?.objects };
		if (next.material || next.clip || next.tape) objects[selected.id] = next;
		else delete objects[selected.id];
		onchange({ ...inspection, objects }, input);
	}
</script>

<section id="inspection-inspector" class="grid min-w-0 gap-4" aria-label="Step inspection">
	<h3 class="font-semibold studio-glyph-title"><Sliders aria-hidden="true" /> Step inspection</h3>
	{#if !stopId}
		<p class="text-sm">Select a stop to edit its camera, material, slice or measurement.</p>
	{:else}
		<div class="grid gap-2">
			<p class="text-sm studio-glyph-label">
				<Camera aria-hidden="true" />
				{inspection?.camera
					? 'This stop has a captured camera view.'
					: 'This stop uses the sequence camera.'}
			</p>
			<div class="flex flex-wrap gap-2">
				<button
					type="button"
					class="studio-button"
					onclick={() => {
						const camera = oncapturecamera();
						if (camera) onchange({ ...inspection, camera });
					}}>Capture current view</button
				>
				{#if inspection?.camera}
					{#if onrestorecamera}
						<button type="button" class="studio-button" onclick={onrestorecamera}
							>Restore captured view</button
						>
					{/if}
					<button
						type="button"
						class="studio-button"
						onclick={() => onchange({ ...inspection, camera: undefined })}
						>Clear captured view</button
					>
				{/if}
			</div>
		</div>

		{#if selected}
			<label class="studio-field text-sm">
				<span class="studio-glyph-label"><Cube aria-hidden="true" /> Model</span>
				<select
					value={selected.id}
					onchange={(event: ControlEvent<HTMLSelectElement>) => {
						onpicktape(null);
						objectId = event.currentTarget.value;
					}}
				>
					{#each instances as instance (instance.id)}
						<option value={instance.id}>{instance.label}</option>
					{/each}
				</select>
			</label>

			{#if selected.kind !== 'mesh'}
				<p class="text-sm">
					{selected.kind === 'splat'
						? 'Gaussian splats have no mesh surface. Step materials, slicing and a surface tape are unavailable.'
						: 'Choose a resolved mesh to edit materials, slicing or a surface tape.'}
				</p>
			{:else}
				<label class="studio-field text-sm">
					<span class="studio-glyph-label"><Palette aria-hidden="true" /> Material</span>
					<select
						value={effect?.material ?? 'original'}
						onchange={(event: ControlEvent<HTMLSelectElement>) => {
							const material = event.currentTarget.value;
							updateObject({
								material: material === 'original' ? undefined : (material as InspectionMaterial)
							});
						}}
					>
						<option value="original">Original</option>
						<option value="clay">Clay</option>
						<option value="xray">X-ray</option>
						<option value="wireframe">Wireframe</option>
						<option value="normals">Surface normals</option>
					</select>
				</label>
				{#if effect?.material === 'wireframe'}
					<p class="text-sm">
						Wireframe picks land on visible edges. Switch to Original or Clay to pick anywhere on
						the surface.
					</p>
				{/if}

				<fieldset class="grid min-w-0 gap-2 text-sm">
					<legend class="mb-2 font-semibold"><span class="studio-glyph-title"><Scissors aria-hidden="true" /> Slice</span></legend>
					<label class="studio-check">
						<input
							type="checkbox"
							checked={!!effect?.clip}
							onchange={(event: ControlEvent<HTMLInputElement>) =>
								updateObject({ clip: event.currentTarget.checked ? defaultClip : undefined })}
						/>
						Enable clipping plane
					</label>
					{#if effect?.clip}
						{@const clip = effect.clip}
						<label class="studio-field">
							<span>Source axis</span>
							<select
								value={clip.axis}
								onchange={(event: ControlEvent<HTMLSelectElement>) =>
									updateObject({
										clip: { ...clip, axis: event.currentTarget.value as InspectionClip['axis'] }
									})}
							>
								<option value="x">X</option>
								<option value="y">Y</option>
								<option value="z">Z</option>
							</select>
						</label>
						<label class="grid gap-2">
							<span>Plane position <span class="tabular-nums">{clipPercent}%</span></span>
							<input
								type="range"
								min="0"
								max="100"
								step="1"
								aria-valuetext={`${clipPercent}% of source extent`}
								{@attach fields.number(
									() => clipPercent,
									(value, input) => updateObject({ clip: { ...clip, position: value / 100 } }, input)
								)}
							/>
						</label>
						<label class="studio-check">
							<input
								type="checkbox"
								checked={clip.invert ?? false}
								onchange={(event: ControlEvent<HTMLInputElement>) =>
									updateObject({ clip: { ...clip, invert: event.currentTarget.checked } })}
							/>
							Flip kept side
						</label>
						<p>The cut reveals existing surfaces. It does not generate a cap.</p>
					{/if}
				</fieldset>

				<fieldset class="grid min-w-0 gap-2 text-sm">
					<legend class="mb-2 font-semibold"><span class="studio-glyph-title"><Ruler aria-hidden="true" /> Measurement tape</span></legend>
					<p class="text-pretty">
						{tapePicking
							? 'Click two visible points on this model.'
							: 'The straight line follows the placed model. Confirm its scale in Scene Setup for a physical measurement.'}
					</p>
					<div class="flex flex-wrap gap-2">
						<button
							type="button"
							class="studio-button"
							onclick={() => onpicktape(tapePicking ? null : selected.id)}
						>
							{tapePicking ? 'Cancel picking' : effect?.tape ? 'Replace points' : 'Pick two points'}
						</button>
						{#if effect?.tape && !tapePicking}
							<button
								type="button"
								class="studio-button"
								onclick={() => updateObject({ tape: undefined })}>Clear tape</button
							>
						{/if}
					</div>
				</fieldset>
			{/if}
		{:else}
			<p class="text-sm">Add a model to use the inspection tools.</p>
		{/if}
	{/if}
</section>

<style>
	input[type='range'] {
		inline-size: 100%;
		accent-color: var(--studio-accent);
	}
</style>
