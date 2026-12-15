<script lang="ts">
	import ArrowDown from '~icons/ph/arrow-down';
	import ArrowUp from '~icons/ph/arrow-up';
	import Restore from '~icons/ph/arrow-counter-clockwise';
	import Camera from '~icons/ph/camera';
	import Clock from '~icons/ph/clock';
	import Copy from '~icons/ph/copy';
	import Eye from '~icons/ph/eye';
	import InspectorTools from './InspectorTools.svelte';
	import EyeSlash from '~icons/ph/eye-slash';
	import Track from '~icons/ph/path';
	import Cursor from '~icons/ph/cursor';
	import MapPin from '~icons/ph/map-pin';
	import Inspect from '~icons/ph/ruler';
	import Palette from '~icons/ph/palette';
	import Pause from '~icons/ph/pause';
	import Play from '~icons/ph/play';
	import Trash from '~icons/ph/trash';
	import type { Snippet } from 'svelte';
	import type { EvaluatedSequence, SequenceDocument, SequenceStop } from './sequence-model';
	import { studioFields } from './studio-fields.svelte';
	import TourTransitionEditor from './library/TourTransitionEditor.svelte';

	let {
		doc,
		instances,
		steps,
		step,
		canCapture,
		onrecapture,
		onrestore,
		onupdate,
		onmove,
		onduplicate,
		ondelete,
		snapshot,
		onleaveinspect,
		details
	}: {
		doc: SequenceDocument;
		instances: EvaluatedSequence['instances'];
		steps: SequenceStop[];
		step?: SequenceStop;
		canCapture: boolean;
		onrecapture: (stop: SequenceStop) => void;
		onrestore: () => void;
		onupdate: (stop: SequenceStop, next: SequenceStop, input?: HTMLInputElement) => boolean;
		onmove: (stop: SequenceStop, direction: -1 | 1) => void;
		onduplicate: (stop: SequenceStop) => void;
		ondelete: (stop: SequenceStop) => void;
		snapshot?: Snippet;
		onleaveinspect: () => void;
		details?: Snippet<[SequenceStop, 'render' | 'inspect']>;
	} = $props();
	const index = $derived(step ? steps.findIndex(({ id }) => id === step.id) : -1);
	const fields = studioFields();
	const panels = [
		{ id: 'timing', label: 'Timing', icon: Clock, tip: 'Playback, camera and snapshots' },
		{ id: 'models', label: 'Models', icon: Eye, tip: 'Show or hide models at this step' },
		{ id: 'map', label: 'Map', icon: MapPin, tip: 'Place a model on a map' },
		{ id: 'render', label: 'Render', icon: Palette, tip: 'Shading, light and backdrop' },
		{ id: 'inspect', label: 'Inspect', icon: Inspect, tip: 'Material, slices and measurement' }
	] as const;
	const advances = [
		{
			id: 'manual',
			label: 'Manual',
			icon: Cursor,
			tip: 'A separate step outside the timeline. The reader chooses Next.'
		},
		{
			id: 'wait',
			label: 'Pause',
			icon: Pause,
			tip: 'Pause at this time until the reader chooses Next.'
		},
		{ id: 'continue', label: 'Continue', icon: Play, tip: 'Keep playing through this time.' }
	] as const;
	let panel = $state<(typeof panels)[number]['id']>('timing');
	function showModel(item: SequenceStop, id: string, visible?: boolean) {
		const objects = { ...item.objects };
		const other = { ...objects[id] };
		delete other.visible;
		if (visible !== undefined) other.visible = visible;
		if (Object.keys(other).length) objects[id] = other;
		else delete objects[id];
		onupdate(item, { ...item, objects: Object.keys(objects).length ? objects : undefined });
	}
	const sameClock = (a: SequenceStop, b?: SequenceStop) =>
		b && (a.time === null) === (b.time === null);

	function clockMode(target: SequenceStop, value: string) {
		if (value === 'manual') {
			return onupdate(target, { ...target, time: null, mode: 'wait' });
		}
		let time = target.time ?? 0;
		for (
			let index = 1;
			doc.stops.some((stop) => stop.id !== target.id && stop.time === time);
			index++
		)
			time = index / 10;
		return onupdate(target, {
			...target,
			time,
			mode: value === 'wait' ? 'wait' : 'continue'
		});
	}
</script>

<section id="tour-step-editor" class="studio-group">
	{#if !step}
		<p class="studio-hint">
			{steps.length
				? 'Select a step in the outline to edit its view and timing.'
				: 'Capture a step from the stage to edit its view and timing.'}
		</p>
	{/if}

	{#if step}
		{@const item = step}
		{@const overrides = Object.keys(item.objects ?? {}).length}
		{#key item.id}
			<div class="step-actions">
				<span class="overline">Step {index + 1} / {steps.length}</span>
				<button
					type="button"
					class="studio-button"
					data-studio-tip=""
					aria-label="Move up"
					disabled={!sameClock(item, steps[index - 1])}
					onclick={() => onmove(item, -1)}><ArrowUp aria-hidden="true" /></button
				>
				<button
					type="button"
					class="studio-button"
					data-studio-tip=""
					aria-label="Move down"
					disabled={!sameClock(item, steps[index + 1])}
					onclick={() => onmove(item, 1)}><ArrowDown aria-hidden="true" /></button
				>
				<button
					type="button"
					class="studio-button"
					data-studio-tip=""
					aria-label={item.time === null ? 'Duplicate step' : 'Duplicate as manual'}
					disabled={steps.length >= 100}
					onclick={() => onduplicate(item)}><Copy aria-hidden="true" /></button
				>
				<button
					type="button"
					class="studio-button"
					data-studio-tip=""
					aria-label="Delete step"
					onclick={() => ondelete(item)}><Trash aria-hidden="true" /></button
				>
			</div>
			<div class="studio-field">
				<input
					data-step-title
					aria-label="Step title"
					value={item.label}
					maxlength="200"
					onchange={(event) => {
						const label = event.currentTarget.value.trim();
						if (!label || !onupdate(item, { ...item, label }))
							event.currentTarget.value = item.label;
					}}
				/>
			</div>
			<InspectorTools
				label="Step properties"
				items={panels}
				value={panel}
				onchange={(id) => {
					if (panel === 'inspect' && id !== 'inspect') onleaveinspect();
					panel = id;
				}}
			/>
			{#if panel === 'timing'}
				<div class="studio-field">
					<span>Advance</span>
					<div role="group" aria-label="Advance" class="segment">
						{#each advances as choice (choice.id)}
							<button
								type="button"
								class="studio-button"
								aria-pressed={(item.time === null ? 'manual' : item.mode) === choice.id}
								data-studio-tip={choice.tip}
								onclick={() => clockMode(item, choice.id)}
								><choice.icon aria-hidden="true" />{choice.label}</button
							>
						{/each}
					</div>
				</div>
				<div class:pair={item.time !== null && !!item.camera}>
					{#if item.time !== null}
						<label class="studio-field"
							><span class="studio-glyph-label"><Clock aria-hidden="true" /> Time (s)</span>
							<input
								type="number"
								min="0"
								max={doc.duration}
								step="0.001"
								{@attach fields.number(
									() => item.time!,
									(time, input) => onupdate(item, { ...item, time }, input),
									{ rate: 0.025 }
								)}
							/>
						</label>
						{#if item.camera}
							<label class="studio-field"
								><span class="studio-glyph-label"><Camera aria-hidden="true" /> Transition</span>
								<select
									value={item.cameraEasing === undefined || item.cameraEasing === 'cut'
										? 'cut'
										: 'glide'}
									onchange={(event) =>
										onupdate(item, {
											...item,
											cameraEasing: event.currentTarget.value === 'cut' ? 'cut' : 'ease-in-out'
										})}
								>
									<option value="cut">Cut</option>
									<option value="glide">Glide</option>
								</select>
							</label>
						{/if}
					{/if}
					{#if item.time === null}
						<TourTransitionEditor
							transition={item.transition}
							onchange={(transition, input) => onupdate(item, { ...item, transition }, input)}
						/>
					{/if}
				</div>
				<div class="pair">
					<button
						type="button"
						class="studio-button"
						disabled={!canCapture}
						onclick={() => onrecapture(item)}><Camera aria-hidden="true" /> Recapture</button
					>
					<button
						type="button"
						class="studio-button"
						disabled={!item.camera && !doc.inspection?.byStop?.[item.id]?.camera}
						onclick={onrestore}><Restore aria-hidden="true" /> Restore</button
					>
				</div>
				<p class="studio-hint">
					{item.camera ? 'Camera captured' : 'Uses timeline camera'} ·
					{overrides
						? `${overrides} model ${overrides === 1 ? 'override' : 'overrides'}`
						: 'Follows model tracks'}
				</p>

				{@render snapshot?.()}
			{:else if panel === 'models'}
				<p class="studio-hint">Visibility at this step</p>
				{#each instances as model (model.id)}
					{@const override = item.objects?.[model.id]?.visible}
					{@const visible = override ?? model.tagState?.visible ?? model.visible}
					<div class="model-row">
						<span>{model.label}</span>
						<div class="segment" role="group" aria-label={model.label}>
							<button
								type="button"
								class="studio-button"
								aria-label={'Follow track · ' + model.label}
								data-studio-tip="Follow track"
								aria-pressed={override === undefined}
								onclick={() => showModel(item, model.id)}><Track aria-hidden="true" /></button
							>
							<button
								type="button"
								class="studio-button"
								role="switch"
								aria-label={'Visible · ' + model.label}
								aria-checked={visible}
								data-studio-tip={visible ? 'Hide at this step' : 'Show at this step'}
								onclick={() => showModel(item, model.id, !visible)}
								>{#if visible}<Eye aria-hidden="true" />{:else}<EyeSlash
										aria-hidden="true"
									/>{/if}</button
							>
						</div>
					</div>
				{:else}<p class="studio-hint">Add a model in Scene setup first.</p>{/each}
			{:else if panel === 'map'}
				{@const map = item.map}
				<label class="studio-field"
					>Map model
					<select
						value={map?.instanceId ?? ''}
						onchange={(event) => {
							const instanceId = event.currentTarget.value;
							const centre = doc.environment.location ?? { latitude: 50.8497, longitude: 5.6909 };
							onupdate(item, {
								...item,
								map: instanceId
									? {
											...(map ?? {
												...centre,
												place: doc.environment.location ? 'Scene location' : 'Maastricht',
												heading: 0,
												scale: 1
											}),
											instanceId,
											flyIn: undefined,
											modelOrigin: false
										}
									: undefined
							});
						}}
					>
						<option value="">No map</option>
						{#each doc.instances as model (model.id)}<option value={model.id}>{model.label}</option
							>{/each}
					</select>
				</label>
				{#if map}
					{#if map.flyIn && map.modelOrigin && item.time !== null}
						<p class="studio-hint">
							Dublin fly-in · {map.flyIn.duration} s. Edit the descent on the camera track. The local
							map fades before arrival.
						</p>
					{/if}
					<label class="studio-field"
						>Place
						<input
							value={map.place}
							maxlength="120"
							onchange={(e) => {
								const place = e.currentTarget.value.trim();
								if (!place || !onupdate(item, { ...item, map: { ...map, place } }))
									e.currentTarget.value = map.place;
							}}
						/>
					</label>
					<div class="pair">
						{#each ['latitude', 'longitude', 'heading', 'scale'] as name (name)}
							{@const field = name as 'latitude' | 'longitude' | 'heading' | 'scale'}
							<label class="studio-field"
								>{field[0].toUpperCase() + field.slice(1)}{field === 'scale' ? ' ×' : ' °'}
								<input
									type="number"
									step="any"
									min={field === 'latitude'
										? -85.051129
										: field === 'longitude'
											? -180
											: field === 'scale'
												? 0.0001
												: 0}
									max={field === 'latitude'
										? 85.051129
										: field === 'longitude'
											? 180
											: field === 'heading'
												? 360
												: 100000}
									{@attach fields.number(
										() => map[field],
										(value, input) =>
											onupdate(item, { ...item, map: { ...map, [field]: value } }, input),
										{ rate: field === 'heading' ? 1 : field === 'scale' ? 0.01 : 0.00001 }
									)}
								/>
							</label>
						{/each}
					</div>
					<label class="studio-check">
						<input
							type="checkbox"
							checked={map.modelOrigin ?? false}
							onchange={(event) =>
								onupdate(item, {
									...item,
									map: { ...map, modelOrigin: event.currentTarget.checked }
								})}
						/>
						Use model origin
					</label>
					<p class="studio-hint">
						{map.modelOrigin
							? 'Coordinates locate the original 3D origin. The model keeps its ground level.'
							: 'Coordinates centre the model on flat ground. Choose Pause to allow time to explore.'}
					</p>
				{/if}
			{:else}
				{@render details?.(item, panel)}
			{/if}
		{/key}
	{/if}
</section>

<style>
	#tour-step-editor {
		padding-top: 0;
		border-top: none;
		grid-template-columns: minmax(0, 1fr);
	}
	.step-actions,
	.model-row {
		display: flex;
		align-items: center;
		gap: 4px;
		justify-content: space-between;
	}
	.step-actions span {
		margin-right: auto;
		letter-spacing: 0.04em;
	}
	.step-actions button.studio-button {
		padding: 5px;
		width: 29px;
	}
	.step-actions button:last-child:hover {
		color: var(--studio-error);
	}
	.pair,
	.segment {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 7px;
	}
	.segment {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 2px;
	}
	.segment button.studio-button {
		padding: 4px 1px;
		gap: 4px;
		font-size: 12px;
	}
	.model-row span {
		font-size: 12px;
		overflow-wrap: anywhere;
	}
	.model-row .segment {
		grid-template-columns: repeat(2, 34px);
	}
	[data-step-title] {
		font-weight: 620;
		font-size: 15px;
	}
	@container (max-width:258px) {
		.segment button.studio-button {
			flex-direction: column;
		}
	}
</style>
