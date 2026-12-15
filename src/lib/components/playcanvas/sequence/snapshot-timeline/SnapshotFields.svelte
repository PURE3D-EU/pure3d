<script lang="ts">
	import Clock from '~icons/ph/clock';
	import { scrubDraft } from '../studio-fields.svelte';
	import { updateTourStep } from '../tour-steps';
	import type { SequenceDocument, SequenceStop } from '../sequence-model';
	import {
		editSnapshotField,
		type SnapshotField,
		type SnapshotItem,
		type SnapshotTrack,
		type SnapshotValue
	} from '../snapshot-tracks';
	import { property } from './lanes';

	let {
		doc,
		stop,
		track,
		clips,
		item,
		lane,
		onchange,
		onclock
	}: {
		doc: SequenceDocument;
		stop?: SequenceStop;
		track?: SnapshotTrack;
		clips?: readonly { name: string; duration: number }[];
		item?: SnapshotItem;
		lane?: string;
		onchange: (next: SequenceDocument) => boolean;
		onclock: (stop: SequenceStop) => void;
	} = $props();

	const scene = $derived(item?.stopId === null);
	const clipList = $props.id();
	const fields = $derived(item?.fields.filter((field) => !lane || property(field) === lane) ?? []);
	let error = $state('');

	function apply(edit: () => SequenceDocument) {
		try {
			if (!onchange(edit())) throw new Error('The change could not be saved.');
			error = '';
			return true;
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Check this value and try again.';
			return false;
		}
	}

	function change(field: SnapshotField, value: SnapshotValue) {
		return apply(() => editSnapshotField(doc, field, value));
	}

	function changeInput(input: HTMLInputElement, field: SnapshotField) {
		const value = typeof field.value === 'number' ? input.valueAsNumber : input.value;
		if (!input.validity.valid) error = `${field.label}: ${input.validationMessage}`;
		else if (change(field, value)) return;
		input.value = String(field.value);
	}

	function finish(
		event: KeyboardEvent & { currentTarget: HTMLInputElement },
		value: SnapshotValue
	) {
		if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
		event.preventDefault();
		if (event.key === 'Escape') event.currentTarget.value = String(value);
		event.currentTarget.blur();
	}
</script>

<aside id="snapshot-fields" aria-label="Tour track inspector">
	<header>
		<span class="overline">{scene ? 'Scene settings' : (stop?.label ?? 'Tour steps')}</span>
		<strong>{track?.label ?? 'Step'}{lane ? ` · ${lane}` : ''}</strong>
	</header>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if stop && !scene && !lane && (!track || track.kind === 'transition')}
		{@const current = stop}
		<label class="studio-field">
			<span>Step title</span>
			<input
				required
				maxlength="200"
				value={current.label}
				onkeydown={(event) => finish(event, current.label)}
				onchange={(event) => {
					const label = event.currentTarget.value.trim();
					if (!label) error = 'Enter a step title.';
					else if (apply(() => updateTourStep(doc, current, { ...current, label }))) {
						event.currentTarget.value = label;
						return;
					}
					event.currentTarget.value = current.label;
				}}
			/>
		</label>
	{/if}
	{#if fields.length}
		<div class="values">
			{#each fields as field (field.id)}
				{#if field.options}
					<label class="studio-field">
						<span>{field.label}</span>
						<select
							value={field.value}
							onchange={(event) => {
								if (!change(field, event.currentTarget.value))
									event.currentTarget.value = String(field.value);
							}}
						>
							{#each field.options as option (option.value)}
								<option value={option.value}>{option.label}</option>
							{/each}
						</select>
					</label>
				{:else if typeof field.value === 'boolean'}
					<label class="studio-check">
						<input
							type="checkbox"
							checked={field.value}
							onchange={(event) => {
								if (!change(field, event.currentTarget.checked))
									event.currentTarget.checked = Boolean(field.value);
							}}
						/>
						{field.label}
					</label>
				{:else}
					<label
						class="studio-field"
						class:axis={typeof field.value === 'number' && property(field) !== field.label}
					>
						<span>{field.label}</span>
						{#if typeof field.value === 'number'}
							<input
								type="number"
								required
								min={field.min}
								max={field.max}
								step={field.step ?? 'any'}
								value={field.value}
								{@attach scrubDraft(field.step ?? 0.01, true)}
								onchange={(event) => changeInput(event.currentTarget, field)}
								onkeydown={(event) => finish(event, field.value)}
							/>
						{:else if field.label === 'Transcript' || field.value.includes('\n')}
							<textarea
								rows="3"
								value={field.value}
								onchange={(event) => {
									if (!change(field, event.currentTarget.value))
										event.currentTarget.value = String(field.value);
								}}
							></textarea>
						{:else if /^(.*colour|background)$/i.test(field.label) && /^#[\da-f]{6}$/i.test(field.value)}
							<input
								type="color"
								value={field.value}
								onchange={(event) => changeInput(event.currentTarget, field)}
							/>
						{:else}
							<input
								list={track?.kind === 'animation' && clips?.length ? clipList : undefined}
								value={field.value}
								onchange={(event) => changeInput(event.currentTarget, field)}
								onkeydown={(event) => finish(event, field.value)}
							/>
						{/if}
					</label>
				{/if}
			{/each}
		</div>
		{#if track?.kind === 'animation' && clips?.length}
			<datalist id={clipList}>
				{#each clips as clip (clip.name)}
					<option value={clip.name}>{clip.duration} s</option>
				{/each}
			</datalist>
		{/if}
	{/if}
	{#if scene}
		<p class="studio-hint">Shared across the scene unless a step overrides it.</p>
	{:else if stop}
		{@const current = stop}
		{#if stop.time !== null && item && !item.fields.length && track?.kind !== 'transition'}
			<p class="studio-hint">
				{item.label} at {stop.time} s. Edit this value on the timeline.
			</p>
		{/if}
		{#if stop.time === null && (!track || track.kind === 'transition')}
			<p class="studio-hint">
				{stop.transition ? 'Only movement is timed.' : 'No incoming transition.'}
				The reader chooses when to advance.
			</p>
		{/if}
		<button type="button" class="studio-button" onclick={() => onclock(current)}>
			<Clock aria-hidden="true" />
			{stop.time === null ? 'Edit local clips' : 'Open timeline'}
		</button>
	{:else}
		<p class="studio-hint">Choose a step or a coloured track value to edit it.</p>
	{/if}
</aside>

<style>
	aside {
		display: grid;
		align-content: start;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
		overflow: auto;
		padding: 0.75rem;
		background: var(--studio-panel);
		scrollbar-width: thin;
		overflow-wrap: anywhere;
	}
	header,
	#snapshot-fields .studio-field {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.125rem;
		min-width: 0;
	}
	.studio-field span {
		overflow-wrap: normal;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	strong {
		font-size: 0.875rem;
	}
	.values {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, max(5.5rem, 30%)), 1fr));
		align-items: end;
		gap: 0.5rem;
	}
	.values > :not(.axis) {
		grid-column: 1 / -1;
	}
	[role='alert'] {
		position: sticky;
		top: 0;
		background: var(--studio-panel);
		color: var(--studio-error);
	}
	@media (max-width: 850px) {
		aside {
			block-size: var(--timeline-side-size);
		}
	}
</style>
