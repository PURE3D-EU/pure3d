<script lang="ts">
	import { tick, untrack } from 'svelte';
	import BookOpen from '~icons/ph/book-open';
	import ArrowUpRight from '~icons/ph/arrow-up-right';
	import X from '~icons/ph/x';
	import StudioContentReader from '../../content/StudioContentReader.svelte';
	import type { StageFrame, StageProjectedMarker } from '../stage-types';
	import TourArticleMedia from './TourArticleMedia.svelte';
	import { libraryStop, visibleTourAnnotations, type TourLibrary } from './tour-library';
	import type { TourMediaRegistry } from './tour-media';

	let {
		library,
		frame,
		storyPins,
		annotationPins,
		registry,
		playing,
		reset,
		manualTime,
		oninspect
	}: {
		library?: TourLibrary;
		frame: StageFrame;
		storyPins: readonly StageProjectedMarker[];
		annotationPins: readonly StageProjectedMarker[];
		registry: TourMediaRegistry;
		playing: boolean;
		reset: number;
		manualTime?: number;
		oninspect: () => void;
	} = $props();
	const uid = $props.id();
	const stop = $derived(libraryStop(library, frame.activeStopId));
	const annotations = $derived(visibleTourAnnotations(library, frame.activeStopId));
	const articles = $derived(library?.articles ?? []);
	const media = $derived(new Map(library?.media.map((item) => [item.id, item])));
	const leadArticle = $derived(articles.find(({ id }) => id === stop?.articleId));
	type Choice = { kind: 'story' | 'annotation' | 'article'; id: string; anchorId?: string };
	let choice = $state<Choice>();
	let hiddenContent = $state('');
	let expanded = $state(false);
	let loadedImage = $state<string>();
	let width = $state(0);
	let height = $state(0);
	let picker: HTMLDetailsElement | undefined = $state();
	let detail: HTMLElement | undefined = $state();
	let detailHeading: HTMLHeadingElement | undefined = $state();
	let expandButton: HTMLButtonElement | undefined = $state();
	let dialog: HTMLDialogElement;
	let returnTo: HTMLElement | null = null;
	let readMoreFrom: HTMLElement | null = null;

	const annotation = $derived(
		annotations.find(({ id }) => choice?.kind === 'annotation' && choice.id === id)
	);
	const chosenArticle = $derived(
		articles.find(({ id }) => choice?.kind === 'article' && choice.id === id)
	);
	const cue = $derived(
		annotation || chosenArticle
			? undefined
			: (frame.activeStory.find(({ id }) => choice?.kind === 'story' && choice.id === id) ??
					frame.activeStory[0])
	);
	const article = $derived(chosenArticle ?? (!annotation && !cue ? leadArticle : undefined));
	const linked = $derived(articles.find(({ id }) => id === annotation?.articleId));
	const title = $derived(annotation?.title ?? cue?.title ?? article?.title ?? '');
	const kind = $derived(annotation ? 'Hotspot' : cue ? 'Story' : 'Tour article');
	const contentKey = $derived(`${kind}:${annotation?.id ?? cue?.id ?? article?.id ?? ''}`);
	const collapsed = $derived(hiddenContent === contentKey);
	const anchor = $derived(
		annotation
			? annotationPins.find(({ id }) => id === annotation?.id)
			: cue
				? storyPins.find(({ id }) => id === cue?.id)
				: annotationPins.find(({ id }) => id === choice?.anchorId)
	);
	const centre = $derived(
		!!article && article.id === leadArticle?.id && stop?.placement === 'centre'
	);
	const anchored = $derived(!!anchor && !!(annotation || choice?.anchorId) && !centre);
	const pinAbove = $derived(!!anchor && anchor.y > height * 0.5);
	const cueReveal = $derived(
		cue && playing
			? Math.min(
					1,
					Math.max(
						0,
						((cue.stopId === frame.activeStopId ? (manualTime ?? frame.time) : frame.time) -
							cue.start) /
							0.2
					)
				)
			: 1
	);
	const hasIndex = $derived(!!(articles.length || annotations.length || frame.activeStory.length > 1));

	$effect(() => {
		void reset;
		untrack(() => {
			choice = undefined;
			hiddenContent = '';
			returnTo = null;
			if (picker) picker.open = false;
			if (dialog?.open) dialog.close();
		});
	});

	function select(next: Choice, from: HTMLElement) {
		if (!detail?.contains(from) && !dialog.contains(from)) {
			returnTo = picker?.contains(from) ? (picker.querySelector('summary') ?? from) : from;
		}
		if (picker) picker.open = false;
		oninspect();
		hiddenContent = '';
		choice = next;
		void tick().then(() => {
			if (expanded) {
				dialog.scrollTop = 0;
				dialog.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
			} else {
				if (detail) detail.scrollTop = 0;
				detailHeading?.focus({ preventScroll: true });
			}
		});
	}

	function dismiss() {
		if (choice) choice = undefined;
		else hiddenContent = contentKey;
		const previous = returnTo;
		returnTo = null;
		void tick().then(() => {
			if (previous?.isConnected) previous.focus({ preventScroll: true });
			else if (collapsed) detail?.querySelector('button')?.focus({ preventScroll: true });
			else (detailHeading ?? picker?.querySelector('summary'))?.focus({ preventScroll: true });
		});
	}

	async function readMore(from: HTMLElement) {
		oninspect();
		readMoreFrom = from;
		expanded = true;
		await tick();
		if (!dialog.isConnected || dialog.open || !title) return;
		dialog.showModal();
		dialog.querySelector<HTMLElement>('h3')?.focus();
	}

	function closeReading() {
		expanded = false;
		loadedImage = undefined;
		const previous = readMoreFrom;
		readMoreFrom = null;
		void tick().then(() => {
			if (previous?.isConnected) previous.focus({ preventScroll: true });
			else (expandButton ?? detailHeading)?.focus({ preventScroll: true });
		});
	}

	function clampPin(value: number, extent: number) {
		return Math.min(Math.max(24, value), Math.max(24, extent - 24));
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key !== 'Escape' || event.defaultPrevented || dialog.open) return;
		if (picker?.open && picker.contains(document.activeElement)) {
			event.preventDefault();
			picker.open = false;
			picker.querySelector('summary')?.focus();
		} else if (
			(choice && detail?.closest('#scene-stage')?.contains(document.activeElement)) ||
			(!collapsed && detail?.contains(document.activeElement))
		) {
			event.preventDefault();
			dismiss();
		}
	}}
/>

<div id="tour-library-reader" bind:clientWidth={width} bind:clientHeight={height}>
	{#each annotationPins as pin (pin.id)}
		{@const index = annotations.findIndex(({ id }) => id === pin.id)}
		{#if index >= 0}
			<button
				type="button"
				class="hotspot"
				class:flip={pin.x >= width * 0.73}
				style:left={`${clampPin(pin.x, width)}px`}
				style:top={`${clampPin(pin.y, height)}px`}
				style:--pin-colour={pin.colour ?? '#a7d8bc'}
				aria-label={pin.label === annotations[index].title ? pin.label : `${pin.label}: ${annotations[index].title}`}
				aria-expanded={annotation?.id === pin.id}
				onclick={(event) =>
					annotation?.id === pin.id
						? dismiss()
						: select({ kind: 'annotation', id: pin.id }, event.currentTarget)}
			>
				<span class="hotspot-number" aria-hidden="true">{index + 1}</span>
				<span class="hotspot-label" aria-hidden="true">{pin.label}</span>
			</button>
		{/if}
	{/each}
	{#each storyPins as pin (pin.id)}
		{#if frame.activeStory.some(({ id }) => id === pin.id)}
			<button
				type="button"
				class="hotspot story-pin"
				class:flip={pin.x >= width * 0.73}
				style:left={`${clampPin(pin.x, width)}px`}
				style:top={`${clampPin(pin.y, height)}px`}
				aria-label={`Read story: ${pin.label}`}
				aria-expanded={cue?.id === pin.id && !collapsed}
				onclick={(event) => select({ kind: 'story', id: pin.id }, event.currentTarget)}
			>
				<span class="hotspot-number"><BookOpen aria-hidden="true" /></span>
				<span class="hotspot-label" aria-hidden="true">{pin.label}</span>
			</button>
		{/if}
	{/each}

	{#if hasIndex}
		<details class="tour-index" bind:this={picker}>
			<summary class="panel-control"><BookOpen aria-hidden="true" /> Tour index</summary>
			<nav aria-label="Tour reading index" class="index-menu">
				{#if annotations.length}
					<h3>Hotspots at this stop</h3>
					<ol>
						{#each annotations as item (item.id)}
							<li>
								<button
									type="button"
									class="index-choice"
									aria-pressed={annotation?.id === item.id}
									onclick={(event) => select({ kind: 'annotation', id: item.id }, event.currentTarget)}
								>{item.title}</button>
							</li>
						{/each}
					</ol>
				{/if}
				{#if frame.activeStory.length}
					<h3>Stories at this point</h3>
					<ul>
						{#each frame.activeStory as item (item.id)}
							<li>
								<button
									type="button"
									class="index-choice"
									aria-pressed={cue?.id === item.id && !collapsed}
									onclick={(event) => select({ kind: 'story', id: item.id }, event.currentTarget)}
								>{item.title}</button>
							</li>
						{/each}
					</ul>
				{/if}
				{#if articles.length}
					<h3>Articles</h3>
					<ul>
						{#each articles as item (item.id)}
							<li>
								<button
									type="button"
									class="index-choice"
									aria-pressed={article?.id === item.id && !collapsed}
									onclick={(event) => select({ kind: 'article', id: item.id }, event.currentTarget)}
								>{item.title}</button>
							</li>
						{/each}
					</ul>
				{/if}
			</nav>
		</details>
	{/if}

	{#if title}
		<article
			class="reading-card"
			class:centre
			class:anchored
			class:above={pinAbove}
			class:collapsed
			style:--pin-x={`${anchor ? clampPin(anchor.x, width) : 0}px`}
			style:--pin-y={`${anchor ? clampPin(anchor.y, height) : 0}px`}
			bind:this={detail}
			aria-labelledby={collapsed ? undefined : `${uid}-title`}
		>
			{#if collapsed}
				<button
					type="button"
					class="panel-control"
					onclick={() => {
						hiddenContent = '';
						void tick().then(() => detailHeading?.focus({ preventScroll: true }));
					}}
				><BookOpen aria-hidden="true" /> Show story and articles</button>
			{:else}
				<div class="card-content" style:--reveal={cueReveal}>
					<header class="reading-head">
						<div class="reading-title">
							<p class="reading-kind">{kind}</p>
							<h3 id={`${uid}-title`} tabindex="-1" bind:this={detailHeading}>{title}</h3>
						</div>
						<div class="reading-actions">
							<button
								type="button"
								class="icon-control"
								bind:this={expandButton}
								aria-label={`Read in full: ${title}`}
								onclick={(event) => void readMore(event.currentTarget)}
							><ArrowUpRight aria-hidden="true" /></button>
							<button
								type="button"
								class="icon-control"
								aria-label={choice ? `Close ${kind.toLowerCase()}` : 'Hide reading card'}
								onclick={dismiss}
							><X aria-hidden="true" /></button>
						</div>
					</header>
					{#if !expanded}
						<div class="preview-copy">
							{@render prose(false)}
						</div>
					{/if}
					{#if cue && leadArticle && !expanded}
						<button
							type="button"
							class="related"
							onclick={(event) => {
								if (leadArticle) select({ kind: 'article', id: leadArticle.id }, event.currentTarget);
							}}
						><BookOpen aria-hidden="true" /> {leadArticle.title}</button>
					{/if}
				</div>
			{/if}
		</article>
	{/if}

	<dialog bind:this={dialog} class="reading-room" aria-labelledby={`${uid}-full-title`} onclose={closeReading}>
		{#if expanded}
			<header class="reading-head">
				<div class="reading-title">
					<p class="reading-kind">{kind}</p>
					<h3 id={`${uid}-full-title`} tabindex="-1">{title}</h3>
				</div>
				<button type="button" class="icon-control" aria-label="Close reading view" onclick={() => dialog.close()}
					><X aria-hidden="true" /></button
				>
			</header>
			<div class="room-body">
				{@render prose(true)}
			</div>
		{/if}
	</dialog>

	{#snippet prose(full: boolean)}
		{#if annotation}
			{#if annotation.tags.length}<p class="reading-meta">{annotation.tags.join(' · ')}</p>{/if}
			{#if annotation.description}<p class="preserve">{annotation.description}</p>{/if}
			{#if linked}
				<button
					type="button"
					class="related"
					onclick={(event) => {
						if (linked && annotation)
							select({ kind: 'article', id: linked.id, anchorId: annotation.id }, event.currentTarget);
					}}
				>Read {linked.title} <ArrowUpRight aria-hidden="true" /></button>
			{/if}
		{:else if cue}
			{#if cue.place || cue.period}<p class="reading-meta">
					{[cue.place, cue.period].filter(Boolean).join(' · ')}
				</p>{/if}
			<StudioContentReader text={cue.text} html={cue.html} />
			{#if cue.image}
				{#if full && loadedImage === cue.image}
					<img src={cue.image} alt={cue.alt ?? ''} loading="lazy" referrerpolicy="no-referrer" />
				{:else if full}
					<button type="button" class="related" onclick={() => (loadedImage = cue?.image)}>
						Load story image
					</button>
				{:else}<p class="reading-meta">Image in the expanded view</p>{/if}
			{/if}
			{#if cue.citation || cue.source}<details>
					<summary>Sources</summary>
					{#if cue.citation}<p class="preserve">{cue.citation}</p>{/if}
					{#if cue.source}<a href={cue.source} target="_blank" rel="noopener noreferrer"
							>Open original source ↗</a
						>{/if}
				</details>{/if}
		{:else if article}
			{#if article.lead}<p class="preserve reading-lead">{article.lead}</p>{/if}
			<StudioContentReader text={article.text} html={article.html} />
			{#if full}
				{#each article.mediaIds as id (id)}
					{@const item = media.get(id)}
					{#if item}<TourArticleMedia media={item} url={registry.resolve(item)} />{/if}
				{/each}
			{:else if article.mediaIds.length}
				<p class="reading-meta">Media in the expanded view</p>
			{/if}
		{/if}
	{/snippet}
</div>

<style>
	#tour-library-reader {
		--paper: #181818;
		--ink: #f7f5ec;
		--quiet: #d3d0c4;
		--rule: #525049;
		--signal: #e9c990;
		--gutter: clamp(0.5rem, 2cqw, 1.5rem);
		--safe-left: max(var(--gutter), env(safe-area-inset-left, 0px));
		--safe-right: max(var(--gutter), env(safe-area-inset-right, 0px));
		--safe-bottom: max(var(--gutter), env(safe-area-inset-bottom, 0px));
		--safe-top: max(var(--gutter), env(safe-area-inset-top, 0px));
		position: absolute;
		inset: 0;
		pointer-events: none;
		color: var(--ink);
	}

	.hotspot,
	.tour-index,
	.reading-card,
	.reading-room {
		pointer-events: auto;
	}

	.hotspot {
		position: absolute;
		z-index: 1;
		display: grid;
		place-items: center;
		inline-size: 2.75rem;
		block-size: 2.75rem;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		color: var(--ink);
		isolation: isolate;
	}

	.hotspot-number {
		display: grid;
		place-items: center;
		inline-size: 2rem;
		block-size: 2rem;
		border: 2px solid var(--pin-colour, var(--signal));
		border-radius: 50%;
		background: var(--paper);
		box-shadow: 0 0 0 2px #181818, 0 0.25rem 0.75rem #0008;
		font-variant-numeric: tabular-nums;
		font-weight: 650;
	}

	.hotspot-label {
		position: absolute;
		inset-inline-start: 100%;
		inline-size: max-content;
		max-inline-size: min(24cqw, 12rem);
		padding: 0.25rem 0.5rem;
		border-radius: 0.25rem;
		background: var(--paper);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.75rem;
	}

	.hotspot.flip .hotspot-label {
		inset-inline: auto 100%;
	}

	.hotspot:hover .hotspot-number,
	.hotspot[aria-expanded='true'] .hotspot-number {
		background: var(--ink);
		color: var(--paper);
	}

	.hotspot:focus-visible {
		z-index: 3;
	}

	.tour-index {
		position: absolute;
		inset-block-start: var(--safe-top);
		inset-inline-start: var(--safe-left);
		max-inline-size: calc(100% - var(--safe-left) - var(--safe-right));
		z-index: 3;
	}

	.panel-control,
	.related,
	.icon-control,
	.index-choice {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-block-size: 2.75rem;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--rule);
		border-radius: 0.5rem;
		background: var(--paper);
		color: var(--ink);
		font-weight: 600;
		text-align: start;
	}

	.panel-control {
		box-shadow: 0 0.25rem 0.75rem #0004;
	}

	.panel-control::-webkit-details-marker {
		display: none;
	}

	.icon-control {
		justify-content: center;
		inline-size: 2.75rem;
		padding: 0;
	}

	.panel-control:hover,
	.icon-control:hover,
	.related:hover,
	.index-choice:hover,
	.index-choice[aria-pressed='true'] {
		background: #313131;
		color: var(--signal);
	}

	.index-menu {
		display: grid;
		gap: 0.5rem;
		inline-size: min(18rem, 70cqw);
		max-block-size: min(19rem, max(4rem, calc(56.25cqw - 4.5rem)));
		margin-block-start: 0.25rem;
		padding: 0.75rem;
		overflow: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--rule);
		border-radius: 0.5rem;
		background: var(--paper);
	}

	.index-choice {
		inline-size: 100%;
		border-color: transparent;
		overflow-wrap: anywhere;
	}

	.reading-card,
	.reading-room {
		--color-base-content: var(--ink);
		--color-base-300: var(--rule);
		--color-accent: var(--signal);
		overscroll-behavior: contain;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--rule);
		border-radius: 0.75rem;
		box-shadow: 0 1rem 2rem #0006;
		user-select: text;
	}

	.reading-card {
		position: absolute;
		z-index: 2;
		inset: calc(100% + 0.25rem) 0 auto;
		max-block-size: calc(var(--reading-shelf) - 0.5rem);
		overflow: auto;
	}

	.reading-card:not(.centre, .anchored, .collapsed) {
		border-radius: 0 0 0.75rem 0.75rem;
	}

	.reading-card:not(.centre, .anchored) .card-content {
		grid-template-columns: minmax(0, 31%) minmax(0, 1fr) auto;
		align-items: start;
		padding-block: 0.75rem;
		padding-inline: var(--safe-left) var(--safe-right);
	}

	.reading-card:not(.centre, .anchored) .reading-head {
		display: contents;
	}

	.reading-card:not(.centre, .anchored) .reading-actions {
		grid-area: 1 / 3;
	}

	.reading-card:not(.centre, .anchored) .preview-copy {
		grid-area: 1 / 2;
	}

	.reading-card:not(.centre, .anchored) .card-content > .related {
		grid-column: 2;
	}

	.reading-card.centre {
		inset: 50% auto auto 50%;
		transform: translate(-50%, -50%);
		inline-size: min(36rem, 78%);
		max-block-size: 78%;
	}

	.reading-card.anchored {
		--popup-width: min(24rem, 52cqw);
		inset: calc(var(--pin-y) + 1.5rem) auto auto
			clamp(var(--safe-left), calc(var(--pin-x) - 2rem), calc(100% - var(--popup-width) - var(--safe-right)));
		inline-size: var(--popup-width);
		max-block-size: calc(50% - 1.5rem - var(--gutter));
	}

	.reading-card.anchored.above {
		inset-block: auto calc(100% - var(--pin-y) + 1.5rem);
	}

	.reading-card.collapsed {
		inset: calc(100% + 0.25rem) auto auto var(--safe-left);
		transform: none;
		inline-size: auto;
		background: transparent;
		border: 0;
		overflow: visible;
	}

	.card-content {
		display: grid;
		gap: 0.75rem;
		padding: clamp(0.75rem, 2cqw, 1.5rem);
		opacity: calc(0.8 + 0.2 * var(--reveal, 1));
	}

	.reading-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.reading-title {
		min-inline-size: 0;
	}

	#tour-library-reader .reading-title h3 {
		font-size: clamp(1.125rem, 2.5cqw, 1.75rem);
		line-height: 1.15;
		letter-spacing: -0.035em;
		color: var(--ink);
	}

	.reading-kind {
		margin-block-end: 0.25rem;
		color: var(--signal);
		font-size: 0.75rem;
		font-weight: 650;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}

	.reading-actions {
		display: flex;
		gap: 0.25rem;
	}

	.reading-meta {
		color: var(--quiet);
		font-size: 0.875rem;
	}

	.reading-lead {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.preview-copy,
	.room-body {
		display: grid;
		gap: 0.75rem;
		min-inline-size: 0;
		font-size: 1rem;
		line-height: 1.5;
	}

	#tour-library-reader :global(#studio-content-reader) {
		padding: 0;
		max-inline-size: 65ch;
	}

	#tour-library-reader :global(#studio-content-reader > :first-child) {
		margin-block-start: 0;
	}

	#tour-library-reader :global(#studio-content-reader > :last-child) {
		margin-block-end: 0;
	}

	.preserve {
		white-space: pre-wrap;
	}

	.related {
		justify-self: start;
		color: var(--signal);
		overflow-wrap: anywhere;
	}

	#tour-library-reader .reading-room {
		inline-size: min(44rem, calc(100% - var(--safe-left) - var(--safe-right)));
		max-block-size: calc(100dvh - var(--safe-top) - var(--safe-bottom));
		padding: 0;
		background: var(--paper);
		border-color: var(--rule);
	}

	.reading-room .reading-head,
	.room-body {
		padding: clamp(1rem, 4vw, 2rem);
	}

	.reading-room .reading-head {
		position: sticky;
		inset-block-start: 0;
		z-index: 1;
		background: var(--paper);
		border-block-end: 1px solid var(--rule);
	}

	.room-body img {
		max-block-size: 30rem;
		object-fit: contain;
	}

	@container (max-width: 46rem) {
		.reading-card:not(.centre, .anchored) .preview-copy {
			font-size: 0.875rem;
			line-height: 1.4;
		}
	}

	@container (max-width: 37rem) {
		.hotspot-label {
			display: none;
		}

		.reading-card,
		.reading-card.anchored,
		.reading-card.anchored.above,
		.reading-card.centre {
			inset: calc(100% + 0.25rem) 0 auto;
			transform: none;
			inline-size: auto;
			max-block-size: calc(var(--reading-shelf) - 0.5rem);
		}

		.reading-card.collapsed {
			inset-inline-end: auto;
		}

		.preview-copy,
		.card-content > .related {
			display: none;
		}

		.reading-card .card-content,
		.reading-card:not(.centre, .anchored) .card-content {
			grid-template-columns: minmax(0, 1fr) auto;
			padding: 0.5rem var(--safe-right) max(0.5rem, env(safe-area-inset-bottom, 0px))
				var(--safe-left);
		}

		.reading-card .reading-head {
			grid-column: 1 / -1;
		}

		.reading-card:not(.centre, .anchored) .reading-actions {
			grid-area: 1 / 2;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.card-content {
			opacity: 1;
		}
	}
</style>
