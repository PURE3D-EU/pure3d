<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import Previous from '~icons/ph/caret-left';
	import Next from '~icons/ph/caret-right';
	import Pause from '~icons/ph/pause-fill';
	import Clock from '~icons/ph/clock';
	import Camera from '~icons/ph/video-camera';
	import Cube from '~icons/ph/cube';
	import Film from '~icons/ph/film-strip';
	import Article from '~icons/ph/article';
	import Marker from '~icons/ph/map-pin';
	import Sound from '~icons/ph/waveform';
	import Sun from '~icons/ph/sun';
	import Sliders from '~icons/ph/sliders-horizontal';
	import Inspect from '~icons/ph/magnifying-glass';
	import type { SequenceDocument, SequenceStop } from '../sequence-model';
	import { projectSnapshotTracks, type SnapshotStop, type SnapshotTrack } from '../snapshot-tracks';
	import { sampleSvxTransition, type SvxTransition } from '../svx-transition';
	import { rounded } from '../timeline-ui';
	import SnapshotFields from './SnapshotFields.svelte';
	import { stepLanes, property, valueLabel } from './lanes';

	let {
		doc,
		stop,
		atStart,
		animationClips,
		onselectstep,
		onselectscene,
		onselectinstance,
		onopenpanel,
		onchange,
		onclock,
		viewMenu,
		playback,
		tracksSplitter,
		footerSplitter
	}: {
		doc: SequenceDocument;
		stop?: SequenceStop;
		atStart: boolean;
		animationClips: Record<string, readonly { name: string; duration: number }[]>;
		onselectstep: (stop: SequenceStop) => void;
		onselectscene: () => string | undefined;
		onselectinstance: (id: string) => void;
		onopenpanel: (panel: 'step' | 'story') => void;
		onchange: (next: SequenceDocument) => boolean;
		onclock: (stop: SequenceStop) => void;
		viewMenu: Snippet;
		playback: Snippet;
		tracksSplitter: Snippet;
		footerSplitter?: Snippet;
	} = $props();

	const icons = {
		transition: Clock,
		camera: Camera,
		model: Cube,
		animation: Film,
		markers: Marker,
		articles: Article,
		audio: Sound,
		environment: Sliders,
		sun: Sun,
		inspection: Inspect
	};
	const projection = $derived(projectSnapshotTracks(doc));
	const groups = $derived(stepLanes(doc, projection));
	const steps = $derived(projection.stops);
	const longest = $derived(Math.max(0, ...steps.map((step) => step.end - step.start)));
	const columns = $derived(groups.some(({ items }) => items.has(null)) ? [null, ...steps] : steps);
	const expanded = new SvelteSet<string>();
	const expandedAll = $derived(groups.every(({ track }) => expanded.has(track.id)));
	let grid: HTMLDivElement;
	let selection = $state.raw<{ trackId: string; scene: boolean; at?: string; lane?: string }>();
	const active = $derived(
		selection?.at === stop?.id && (!selection?.scene || atStart) ? selection : undefined
	);
	const target = $derived(active?.scene ? null : stop?.id);
	const index = $derived(steps.findIndex(({ stopId }) => stopId === target));
	const current = $derived(
		groups.find(
			({ track, items }) =>
				target !== undefined &&
				items.has(target) &&
				(active ? track.id === active.trackId : track.kind === 'transition')
		)
	);
	const item = $derived(current?.items.get(target ?? null));

	// Once the outline or transport leaves a cell, returning to its step must not reselect it.
	$effect(() => {
		if (selection && !active) selection = undefined;
	});

	function choose(column: SnapshotStop | null, track?: SnapshotTrack, lane?: string, edit = false) {
		const step = column && doc.stops.find(({ id }) => id === column.stopId);
		// The shell's zero seek may land on a timed step, or on no step at all.
		const at = column ? column.stopId : onselectscene();
		if (step) onselectstep(step);
		if (track?.instanceId) onselectinstance(track.instanceId);
		if (track && ['markers', 'articles', 'audio'].includes(track.kind)) onopenpanel('story');
		const chosen = track ? { trackId: track.id, scene: !column, at, lane } : undefined;
		selection = chosen;
		if (edit)
			void tick().then(() => {
				if (!grid?.isConnected || active !== chosen) return;
				grid.parentElement
					?.querySelector<HTMLElement>('#snapshot-fields :is(input, select, textarea)')
					?.focus();
			});
	}

	// Follow the outline and reader without moving the stage or scrolling the page.
	$effect(() => {
		if (active?.scene) {
			grid.scrollLeft = 0;
			return;
		}
		if (index < 0) return;
		const header = grid.querySelector<HTMLElement>(`[data-step="${index}"]`);
		if (!header) return;
		const left = grid.getBoundingClientRect().left;
		const edge = left + (grid.querySelector('th')?.offsetWidth ?? 0);
		const rect = header.getBoundingClientRect();
		if (rect.left < edge) grid.scrollLeft += rect.left - edge;
		else if (rect.right > left + grid.clientWidth)
			grid.scrollLeft += rect.right - left - grid.clientWidth;
	});

	function move(event: KeyboardEvent & { currentTarget: HTMLButtonElement }) {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
		if (!keys.includes(event.key)) return;
		const row = event.currentTarget.closest('tr');
		if (!row) return;
		const buttons = [...row.querySelectorAll<HTMLButtonElement>('button[data-cell]')];
		const at = buttons.indexOf(event.currentTarget);
		const next = [at - 1, at + 1, 0, buttons.length - 1][keys.indexOf(event.key)];
		event.preventDefault();
		buttons[next]?.focus();
	}

	function curve(transition: SvxTransition) {
		return Array.from({ length: 17 }, (_, i) => {
			const { factor } = sampleSvxTransition(transition, (i / 16) * transition.duration);
			return `${i * 1.5},${13 - factor * 12}`;
		}).join(' ');
	}
</script>

<div id="snapshot-timeline">
	<header>
		{@render viewMenu()}
		{@render playback()}
		<div class="navigation">
			<button
				type="button"
				aria-label="Previous tour step"
				disabled={index < 1}
				onclick={() => choose(steps[index - 1])}><Previous aria-hidden="true" /></button
			>
			<span>{index < 0 ? `${steps.length} steps` : `${index + 1} / ${steps.length}`}</span>
			<button
				type="button"
				aria-label="Next tour step"
				disabled={index === steps.length - 1}
				onclick={() => choose(steps[index + 1])}><Next aria-hidden="true" /></button
			>
		</div>
		{#if doc.stops.some((stop) => stop.time === null)}
			<span class="timing"
				><Clock aria-hidden="true" /> {rounded(projection.duration)} s of transitions</span
			>
			<span class="timing"><Pause aria-hidden="true" /> Manual pauses are untimed</span>
		{:else}
			<span class="timing">
				{steps.length
					? 'One column per step · Use Timeline to edit seconds'
					: 'Create a step to add a column'}
			</span>
		{/if}
	</header>
	<div class="panes">
		<div id="snapshot-grid" bind:this={grid}>
			<table aria-label="Tour tracks by step" style:--count={columns.length}>
				<thead>
					<tr>
						<th scope="col">
							<button
								type="button"
								class="disclosure"
								aria-expanded={expandedAll}
								onclick={() => {
									if (expandedAll) expanded.clear();
									else for (const { track } of groups) expanded.add(track.id);
								}}
							>
								<Next aria-hidden="true" />
								{expandedAll ? 'Collapse all' : 'Expand all'}
							</button>
						</th>
						{#each columns as column (column?.stopId ?? null)}
							{#if column}
								<th scope="col" data-step={column.index} class:active={column.stopId === target}>
									<button
										type="button"
										data-cell
										aria-current={column.stopId === target ? 'step' : undefined}
										data-studio-tip={column.label}
										onkeydown={move}
										onclick={() => choose(column)}
									>
										<span><b>{String(column.index + 1).padStart(2, '0')}</b> {column.label}</span>
										<small>
											{#if column.time === null}
												<Pause aria-hidden="true" /> Manual pause
											{:else}
												<Clock aria-hidden="true" />
												{column.time} s
												{column.mode === 'wait' ? ' · Pause' : ''}
											{/if}
										</small>
									</button>
								</th>
							{:else}
								<th scope="col" class="scene" class:active={active?.scene}>
									Scene <small>Base settings</small>
								</th>
							{/if}
						{/each}
					</tr>
				</thead>
				{#each groups as { track, items, properties } (track.id)}
					{@const Icon = icons[track.kind]}
					{@const open = expanded.has(track.id)}
					<tbody data-kind={track.kind}>
						{#each open ? [undefined, ...properties] : [undefined] as lane (lane)}
							<tr class:detail={!!lane}>
								<th scope="row">
									{#if lane}
										<span data-studio-tip={lane}>{lane}</span>
									{:else}
										<button
											type="button"
											class="disclosure"
											aria-expanded={open}
											data-studio-tip={track.label}
											onclick={() => (open ? expanded.delete(track.id) : expanded.add(track.id))}
										>
											<Next aria-hidden="true" /><Icon aria-hidden="true" />
											<span>{track.label}</span>
										</button>
									{/if}
								</th>
								{#each columns as column (column?.stopId ?? null)}
									{@const entry = items.get(column?.stopId ?? null)}
									{@const values = lane
										? entry?.fields.filter((f) => property(f) === lane)
										: undefined}
									<td class:active={column ? column.stopId === target : active?.scene}>
										{#if entry && (!lane || values?.length)}
											{@const label = values ? values.map(valueLabel).join(' · ') : entry.label}
											{@const movement = !lane && track.kind === 'transition' && column}
											<button
												type="button"
												data-cell
												aria-label={`${column?.label ?? 'Scene'} · ${track.label}${lane ? ` · ${lane}` : ''}: ${label}`}
												data-studio-tip={!entry.fields.length && !movement
													? 'From the timeline at the start of this step'
													: movement
														? `${label} · ${rounded(movement.start)}–${rounded(movement.end)} s of movement, excluding pauses`
														: ''}
												aria-pressed={entry === item && active?.lane === lane}
												onclick={(event) => choose(column, track, lane, event.detail === 0)}
												onkeydown={move}
											>
												{#if movement && movement.transition?.duration && longest > 0}
													<svg viewBox="0 0 24 14" aria-hidden="true">
														<polyline points={curve(movement.transition)} />
													</svg>
													<span
														class="movement"
														aria-hidden="true"
														style:width={`${(movement.transition.duration / longest) * 100}%`}
													></span>
												{/if}
												{#if !entry.fields.length && !movement}
													<Clock aria-hidden="true" />
												{/if}
												<span>{label}</span>
											</button>
										{/if}
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				{/each}
			</table>
		</div>
		{@render tracksSplitter()}
		{#key JSON.stringify([stop?.id, current?.track.id, active?.scene, active?.lane])}
			<SnapshotFields
				{doc}
				{stop}
				track={current?.track}
				clips={current?.track.instanceId ? animationClips[current.track.instanceId] : undefined}
				{item}
				lane={active?.lane}
				{onchange}
				{onclock}
			/>
		{/key}
		{@render footerSplitter?.()}
	</div>
</div>

<style>
	header,
	.navigation,
	.timing,
	button,
	small {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}
	header {
		flex-wrap: wrap;
		min-block-size: 52px;
		padding: 0.5rem 0.75rem;
		column-gap: 0.75rem;
		background: var(--studio-panel);
		border-block-end: 1px solid var(--studio-border);
	}
	.navigation {
		background: var(--surface);
		border-radius: 0.5rem;
		font-variant-numeric: tabular-nums;
	}
	.navigation button {
		justify-content: center;
		inline-size: 2rem;
		min-block-size: 2rem;
	}
	button {
		min-inline-size: 0;
		padding: 0;
		border-radius: 0.375rem;
		cursor: pointer;
		text-align: start;
	}
	button:disabled {
		cursor: default;
		opacity: 0.4;
	}
	button:not(:disabled):hover {
		background: var(--hover);
	}
	button:active:not(:disabled) {
		transform: translateY(1px);
	}
	button :global(svg),
	.timing :global(svg) {
		flex-shrink: 0;
		inline-size: 0.875rem;
		block-size: 0.875rem;
	}
	.timing {
		flex-wrap: wrap;
		color: var(--muted);
	}
	.timing :global(svg) {
		color: var(--accent);
	}
	.panes {
		display: grid;
		grid-template-columns: minmax(0, 1fr) var(--studio-split-size) var(--timeline-side-size);
		grid-template-rows: minmax(0, 1fr);
		block-size: var(--workspace-height);
	}
	#snapshot-grid {
		--labels: min(42%, var(--label-width));
		--slot: 10.5rem;
		--head: 3.25rem;
		--tone: var(--accent);
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		scroll-padding: var(--head) 0.25rem 0.25rem var(--labels);
		container-type: inline-size;
	}
	table {
		table-layout: fixed;
		inline-size: 100%;
		min-inline-size: calc(min(var(--label-width), 42cqi) + var(--slot) * var(--count));
		border-collapse: separate;
		border-spacing: 0;
	}
	th,
	td {
		text-align: start;
		padding: 0.125rem;
		border-inline-end: 1px solid var(--soft-line);
		border-block-end: 1px solid var(--soft-line);
	}
	th {
		font-weight: 550;
	}
	thead {
		position: sticky;
		inset-block-start: 0;
		z-index: 2;
		background: var(--studio-panel);
	}
	th:first-child {
		position: sticky;
		inset-inline-start: 0;
		z-index: 1;
		inline-size: min(var(--label-width), 42cqi);
		background: var(--studio-panel);
	}
	thead button,
	.scene {
		flex-direction: column;
		align-items: start;
		justify-content: center;
		gap: 0.125rem;
		min-block-size: calc(var(--head) - 0.25rem);
		padding-inline: 0.5rem;
	}
	small {
		color: var(--muted);
		font-weight: 400;
		font-size: inherit;
	}
	small :global(svg) {
		inline-size: 0.675rem;
	}
	thead b {
		margin-inline-end: 0.25rem;
		font-family: var(--studio-mono);
		color: var(--accent);
	}
	thead .active {
		background: #294337;
		box-shadow: inset 0 2px var(--accent);
	}
	.active small {
		color: #d3efde;
	}
	td.active {
		background: rgb(167 216 188 / 0.07);
	}
	tbody[data-kind='camera'] {
		--tone: #a9cdff;
	}
	tbody:is([data-kind='model'], [data-kind='animation']) {
		--tone: #cfbcff;
	}
	tbody:is([data-kind='articles'], [data-kind='markers']) {
		--tone: #f2c398;
	}
	tbody:is([data-kind='environment'], [data-kind='sun']) {
		--tone: #e8d587;
	}
	tbody[data-kind='inspection'] {
		--tone: #a4dbe6;
	}
	table button {
		inline-size: 100%;
		min-block-size: 1.75rem;
		padding-inline: 0.5rem;
	}
	table span {
		display: block;
		max-inline-size: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.disclosure {
		flex-direction: row;
		align-items: center;
		justify-content: start;
	}
	.disclosure :global(svg:first-child) {
		inline-size: 0.625rem;
		color: var(--muted);
	}
	.disclosure[aria-expanded='true'] :global(svg:first-child) {
		rotate: 90deg;
	}
	.disclosure :global(svg:nth-child(2)) {
		color: var(--tone);
	}
	td button {
		position: relative;
		overflow: hidden;
		color: var(--tone);
		background: color-mix(in srgb, var(--tone) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--tone) 20%, transparent);
	}
	.movement {
		position: absolute;
		inset: auto auto 0 0;
		block-size: 2px;
		background: currentColor;
		opacity: 0.65;
	}
	td button:not(:disabled):hover {
		background: color-mix(in srgb, var(--tone) 20%, transparent);
	}
	td button[aria-pressed='true'] {
		border-color: var(--tone);
		box-shadow: inset 0 0 0 1px var(--tone);
	}
	td button svg {
		inline-size: 1.5rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
	}
	.detail th {
		color: var(--muted);
		padding-inline: 1.5rem 0.375rem;
		font-weight: 400;
	}
	.detail button {
		background: var(--studio-raised);
		border-color: transparent;
		color: #ededed;
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 850px) {
		.panes {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: var(--workspace-height) auto var(--timeline-side-size) var(
					--studio-split-size
				);
			block-size: auto;
		}
	}
	@container (width < 30rem) {
		table {
			--slot: 9.5rem;
		}
	}
	@media (pointer: coarse) {
		table button,
		.navigation button {
			min-block-size: 2.5rem;
		}
		.navigation button {
			inline-size: 2.5rem;
		}
	}
</style>
