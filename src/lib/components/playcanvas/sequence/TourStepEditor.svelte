<script lang="ts">
	import ArrowDown from '~icons/ph/arrow-down';
	import ArrowUp from '~icons/ph/arrow-up';
	import Restore from '~icons/ph/arrow-counter-clockwise';
	import Camera from '~icons/ph/camera';
	import Clock from '~icons/ph/clock';
	import Copy from '~icons/ph/copy';
	import Eye from '~icons/ph/eye';
	import Flag from '~icons/ph/flag';
	import Trash from '~icons/ph/trash';
	import type { Snippet } from 'svelte';
	import type { SequenceDocument, SequenceStop } from './sequence-model';
	import { studioFields } from './studio-fields.svelte';
	import TourTransitionEditor from './library/TourTransitionEditor.svelte';

	let {
		doc,
		steps,
		step,
		canCapture,
		onrecapture,
		onrestore,
		onupdate,
		onmove,
		onduplicate,
		ondelete,
		details
	}: {
		doc: SequenceDocument;
		steps: SequenceStop[];
		step?: SequenceStop;
		canCapture: boolean;
		onrecapture: (stop: SequenceStop) => void;
		onrestore: () => void;
		onupdate: (stop: SequenceStop, next: SequenceStop, input?: HTMLInputElement) => boolean;
		onmove: (stop: SequenceStop, direction: -1 | 1) => void;
		onduplicate: (stop: SequenceStop) => void;
		ondelete: (stop: SequenceStop) => void;
		details?: Snippet<[SequenceStop]>;
	} = $props();
	const index = $derived(step ? steps.findIndex(({ id }) => id === step.id) : -1);
	const fields = studioFields();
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
		{#key item.id}
			<label class="studio-field"
				><span class="studio-glyph-label"><Flag aria-hidden="true" /> Step title</span>
				<input
					data-step-title
					value={item.label}
					maxlength="200"
					onchange={(event) => {
						const label = event.currentTarget.value.trim();
						if (!label || !onupdate(item, { ...item, label }))
							event.currentTarget.value = item.label;
					}}
				/>
			</label>
			<div class="studio-actions">
				<button
					type="button"
					class="studio-button"
					disabled={!canCapture}
					onclick={() => onrecapture(item)}><Camera aria-hidden="true" /> Recapture view</button
				>
				<button
					type="button"
					class="studio-button"
					disabled={!item.camera && !doc.inspection?.byStop?.[item.id]?.camera}
					onclick={onrestore}><Restore aria-hidden="true" /> Restore view</button
				>
			</div>
			<p class="studio-hint">
				{item.camera ? 'Camera captured' : 'Uses timeline camera'} ·
				{item.objects
					? `${Object.keys(item.objects).length} model overrides`
					: 'Follows model tracks'}
			</p>
			<label class="studio-field"
				><span class="studio-glyph-label"><Clock aria-hidden="true" /> Advance</span>
				<select
					value={item.time === null ? 'manual' : item.mode}
					onchange={(event) => {
						if (!clockMode(item, event.currentTarget.value))
							event.currentTarget.value = item.time === null ? 'manual' : item.mode;
					}}
				>
					<option value="manual">Manual · reader chooses Next</option>
					<option value="wait">Timed · pause here</option>
					<option value="continue">Timed · keep playing</option>
				</select>
			</label>
			{#if item.time !== null}
				<label class="studio-field"
					><span class="studio-glyph-label"><Clock aria-hidden="true" /> Time on ruler (s)</span>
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
						><span class="studio-glyph-label"
							><Camera aria-hidden="true" /> Camera transition into this step</span
						>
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
			{#if doc.instances.length}
				<details>
					<summary class="studio-glyph-summary"
						><Eye aria-hidden="true" /><span>Model visibility at this step</span></summary
					>
					{#each doc.instances as model (model.id)}
						<label class="studio-field"
							><span>{model.label}</span>
							<select
								value={String(item.objects?.[model.id]?.visible ?? 'track')}
								onchange={(event) => {
									const value = event.currentTarget.value;
									const objects = { ...item.objects };
									const { visible: _, ...other } = objects[model.id] ?? {};
									if (value === 'track' && !Object.keys(other).length) delete objects[model.id];
									else
										objects[model.id] =
											value === 'track' ? other : { ...other, visible: value === 'true' };
									onupdate(item, {
										...item,
										objects: Object.keys(objects).length ? objects : undefined
									});
								}}
							>
								<option value="track">Follow model track</option>
								<option value="true">Show</option>
								<option value="false">Hide</option>
							</select>
						</label>
					{/each}
				</details>
			{/if}
			<div class="studio-actions">
				<button
					type="button"
					class="studio-button"
					disabled={!sameClock(item, steps[index - 1])}
					onclick={() => onmove(item, -1)}><ArrowUp aria-hidden="true" /> Move up</button
				>
				<button
					type="button"
					class="studio-button"
					disabled={!sameClock(item, steps[index + 1])}
					onclick={() => onmove(item, 1)}><ArrowDown aria-hidden="true" /> Move down</button
				>
				<button
					type="button"
					class="studio-button"
					disabled={steps.length >= 100}
					onclick={() => onduplicate(item)}
					><Copy aria-hidden="true" />
					{item.time === null ? 'Duplicate' : 'Duplicate as manual'}</button
				>
				<button type="button" class="studio-button" onclick={() => ondelete(item)}
					><Trash aria-hidden="true" /> Delete step</button
				>
			</div>
			{@render details?.(item)}
		{/key}
	{/if}
</section>
