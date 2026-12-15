<script lang="ts">
	import { tick, untrack } from 'svelte';
	import BookOpen from '~icons/ph/book-open';
	import ArrowUpRight from '~icons/ph/arrow-up-right';
	import X from '~icons/ph/x';
	import ArticleIcon from '~icons/ph/article';
	import Camera from '~icons/ph/camera';
	import ImageIcon from '~icons/ph/image';
	import MapPin from '~icons/ph/map-pin';
	import Tag from '~icons/ph/tag';
	import Waveform from '~icons/ph/waveform';
	import StudioContentReader from '../../content/StudioContentReader.svelte';
	import { studioArticleParts } from '../../content/studio-article';
	import type { StageFrame, StageProjectedMarker } from '../stage-types';
	import { orderedSvxTags, toggleSvxTag } from '../svx-tags';
	import TourArticleMedia from './TourArticleMedia.svelte';
	import TourArticleBody from './TourArticleBody.svelte';
	import {
		activeTourTags,
		libraryStop,
		visibleTourAnnotations,
		type TourAnnotation,
		type TourLibrary
	} from './tour-library';
	import type { ResolveTourSourceMedia, TourMediaRegistry } from './tour-media';

	let {
		library,
		frame,
		storyPins,
		annotationPins,
		registry,
		resolveSourceMedia,
		playing,
		reset,
		manualTime,
		activeTags,
		modelTags = [],
		ontagschange,
		oninspect,
		canOpenAnnotationView,
		onannotationview
	}: {
		library?: TourLibrary;
		frame: StageFrame;
		storyPins: readonly StageProjectedMarker[];
		annotationPins: readonly StageProjectedMarker[];
		registry: TourMediaRegistry;
		resolveSourceMedia?: ResolveTourSourceMedia;
		playing: boolean;
		reset: number;
		manualTime?: number;
		/** A reader-only selection, reset by the host when recalling another step. */
		activeTags?: readonly string[];
		modelTags?: readonly string[];
		ontagschange?: (tags: string[]) => void;
		oninspect: () => void;
		canOpenAnnotationView?: (viewId: string, sourceAnnotationId: string) => boolean;
		onannotationview?: (viewId: string, sourceAnnotationId: string) => void;
	} = $props();
	const uid = $props.id();
	const stop = $derived(libraryStop(library, frame.activeStopId));
	const origin = $derived(library?.provenance);
	const language = $derived((stop?.origin?.language ?? origin?.language)?.toLowerCase());
	const lead = $derived(library?.stops[0]?.stopId === stop?.stopId ? origin?.lead : undefined);
	const annotations = $derived(visibleTourAnnotations(library, frame.activeStopId, activeTags));
	const selectedTags = $derived(activeTourTags(library, frame.activeStopId, activeTags) ?? []);
	const radioTags = $derived(library?.sceneTags?.radioTags ?? false);
	const tagOptions = $derived(
		orderedSvxTags(
			[
				...modelTags,
				...(library?.annotations ?? [])
					.filter(
						({ origin }) => !language || !origin || origin.language.toLowerCase() === language
					)
					.flatMap(({ tags }) => tags)
			],
			library?.sceneTags?.sortedTags
		)
	);
	const hasTagFilter = $derived(!!ontagschange && tagOptions.length > 0);
	const articles = $derived(
		(library?.articles ?? []).filter(
			({ origin }) => !language || !origin || origin.language.toLowerCase() === language
		)
	);
	const media = $derived(new Map(library?.media.map((item) => [item.id, item])));
	const introduction = $derived(
		library?.sceneNarrationId ? media.get(library.sceneNarrationId) : undefined
	);
	let introductionOpen = $state(false);
	const leadArticle = $derived(
		stop?.articleEnabled === false ? undefined : articles.find(({ id }) => id === stop?.articleId)
	);
	const placement = $derived(stop?.placement ?? library?.articlePlacement);
	const featured = $derived(annotations.find(({ id }) => id === stop?.annotationId));
	type Choice = { kind: 'story' | 'annotation' | 'article'; id: string };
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
		choice?.kind === 'annotation'
			? annotations.find(({ id }) => choice?.id === id)
			: !choice && !leadArticle
				? featured
				: undefined
	);
	const chosenArticle = $derived(
		articles.find(({ id }) => choice?.kind === 'article' && choice.id === id)
	);
	const cue = $derived(
		annotation || chosenArticle || (origin && leadArticle && choice?.kind !== 'story')
			? undefined
			: (frame.activeStory.find(({ id }) => choice?.kind === 'story' && choice.id === id) ??
					frame.activeStory[0])
	);
	const article = $derived(chosenArticle ?? (!annotation && !cue ? leadArticle : undefined));
	const articleMediaIds = $derived(
		new Set([
			...(article?.mediaIds ?? []),
			...studioArticleParts(article?.html ?? '').flatMap((part) => ('id' in part ? [part.id] : []))
		])
	);
	const linked = $derived(articles.find(({ id }) => id === annotation?.articleId));
	const title = $derived(
		annotation?.title ??
			cue?.title ??
			article?.title ??
			(stop?.narrationId
				? 'Narration'
				: lead
					? 'Tour introduction'
					: stop?.altText
						? 'Scene description'
						: '')
	);
	const kind = $derived(
		annotation ? 'Hotspot' : cue ? 'Story' : article ? 'Tour article' : 'Tour reading'
	);
	const contentKey = $derived(`${kind}:${annotation?.id ?? cue?.id ?? article?.id ?? ''}`);
	const collapsed = $derived(hiddenContent === contentKey);
	const anchor = $derived(annotation && annotationPins.find(({ id }) => id === annotation?.id));
	// A reader opening a long article needs the stage height. Leave authored
	// placements intact when a step first appears, and keep short notes at the pin.
	const docked = $derived(!!chosenArticle);
	const centre = $derived(!docked && !!article && placement === 'centre');
	const side = $derived(
		docked
			? 'right'
			: article && (placement === 'left' || placement === 'right')
				? placement
				: undefined
	);
	const anchored = $derived(!!anchor);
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
	const hasIndex = $derived(
		!!(
			introduction ||
			hasTagFilter ||
			articles.length ||
			annotations.length ||
			frame.activeStory.length > 1
		)
	);

	function toggleTag(tag: string) {
		if (!ontagschange || (radioTags && selectedTags.includes(tag))) return;
		oninspect();
		ontagschange(toggleSvxTag(selectedTags, tag, radioTags));
	}

	$effect(() => {
		void contentKey;
		if (detail) {
			detail.scrollTop = 0;
			detail.querySelector('.preview-copy')?.scrollTo(0, 0);
		}
	});

	$effect(() => {
		void reset;
		void frame.activeStopId;
		untrack(() => {
			choice = undefined;
			introductionOpen = false;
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
		if (next.kind === 'annotation')
			openAnnotationView(annotations.find(({ id }) => id === next.id));
		void tick().then(() => {
			if (expanded) {
				dialog.scrollTop = 0;
				dialog.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
			} else {
				detailHeading?.focus({ preventScroll: true });
			}
		});
	}

	function canRecall(item?: TourAnnotation) {
		return !!(
			onannotationview &&
			item?.viewId &&
			item.origin &&
			canOpenAnnotationView?.(item.viewId, item.origin.id)
		);
	}

	function openAnnotationView(item?: TourAnnotation) {
		if (item?.viewId && item.origin && canRecall(item))
			onannotationview?.(item.viewId, item.origin.id);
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
				aria-label={pin.label === annotations[index].title
					? pin.label
					: `${pin.label}: ${annotations[index].title}`}
				aria-expanded={annotation?.id === pin.id && !collapsed}
				data-studio-tip={`${annotation?.id === pin.id && !collapsed ? 'Close' : 'Read'} hotspot: ${pin.label}`}
				onclick={(event) =>
					annotation?.id === pin.id && !collapsed
						? dismiss()
						: select({ kind: 'annotation', id: pin.id }, event.currentTarget)}
			>
				<span class="hotspot-number" aria-hidden="true">{index + 1}</span>
				<span class="hotspot-label" aria-hidden="true" data-studio-tip-caption>{pin.label}</span>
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
				data-studio-tip=""
				onclick={(event) => select({ kind: 'story', id: pin.id }, event.currentTarget)}
			>
				<span class="hotspot-number"><BookOpen aria-hidden="true" /></span>
				<span class="hotspot-label" aria-hidden="true" data-studio-tip-caption>{pin.label}</span>
			</button>
		{/if}
	{/each}

	{#if hasIndex}
		<details
			class="tour-index"
			bind:this={picker}
			ontoggle={(event) => {
				if (!event.currentTarget.open) introductionOpen = false;
			}}
		>
			<summary class="panel-control"><BookOpen aria-hidden="true" /> Tour index</summary>
			<nav aria-label="Tour reading index" class="index-menu">
				{#if introduction}
					<button
						type="button"
						class="related"
						aria-expanded={introductionOpen}
						onclick={() => {
							introductionOpen = !introductionOpen;
							if (introductionOpen) oninspect();
						}}><Waveform aria-hidden="true" /> Audio introduction</button
					>
					{#if introductionOpen}
						<TourArticleMedia
							media={introduction}
							url={registry.resolve(introduction)}
							{resolveSourceMedia}
							{language}
						/>
					{/if}
				{/if}
				{#if hasTagFilter}
					<fieldset class="space-y-2" aria-describedby={`${uid}-tag-help`}>
						<legend
							><span class="studio-glyph-label"><Tag aria-hidden="true" /> Scene tags</span></legend
						>
						<p id={`${uid}-tag-help`} class="reading-meta">
							{radioTags
								? 'Selecting a new tag replaces the selection.'
								: 'Select any matching tags.'}
							{!selectedTags.length ? ' No tags are selected.' : ''}
						</p>
						<div class="flex flex-wrap gap-1">
							{#each tagOptions as tag (tag)}
								<button
									type="button"
									class="related"
									aria-pressed={selectedTags.includes(tag)}
									onclick={() => toggleTag(tag)}
								>
									{#if selectedTags.includes(tag)}<span aria-hidden="true">✓</span>{/if}
									{tag}
								</button>
							{/each}
						</div>
					</fieldset>
				{/if}
				{#if annotations.length}
					<h3 class="studio-glyph-title"><MapPin aria-hidden="true" /> Hotspots at this stop</h3>
					<ol>
						{#each annotations as item (item.id)}
							<li>
								<button
									type="button"
									class="index-choice"
									aria-pressed={annotation?.id === item.id}
									onclick={(event) =>
										select({ kind: 'annotation', id: item.id }, event.currentTarget)}
									>{item.title}</button
								>
							</li>
						{/each}
					</ol>
				{/if}
				{#if frame.activeStory.length}
					<h3 class="studio-glyph-title"><BookOpen aria-hidden="true" /> Stories at this point</h3>
					<ul>
						{#each frame.activeStory as item (item.id)}
							<li>
								<button
									type="button"
									class="index-choice"
									aria-pressed={cue?.id === item.id && !collapsed}
									onclick={(event) => select({ kind: 'story', id: item.id }, event.currentTarget)}
									>{item.title}</button
								>
							</li>
						{/each}
					</ul>
				{/if}
				{#if articles.length}
					<h3 class="studio-glyph-title"><ArticleIcon aria-hidden="true" /> Articles</h3>
					<ul>
						{#each articles as item (item.id)}
							<li>
								<button
									type="button"
									class="index-choice"
									aria-pressed={article?.id === item.id && !collapsed}
									aria-describedby={item.lead ? `${uid}-lead-${item.id}` : undefined}
									onclick={(event) => select({ kind: 'article', id: item.id }, event.currentTarget)}
									>{item.title}</button
								>
								{#if item.lead}<p id={`${uid}-lead-${item.id}`} class="reading-meta">
										{item.lead}
									</p>{/if}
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
			class:docked
			class:left={side === 'left'}
			class:right={side === 'right'}
			class:anchored
			class:above={pinAbove}
			class:collapsed
			style:--pin-x={`${anchor ? clampPin(anchor.x, width) : 0}px`}
			style:--pin-y={`${anchor ? clampPin(anchor.y, height) : 0}px`}
			bind:this={detail}
			lang={language}
			aria-labelledby={collapsed ? undefined : `${uid}-title`}
		>
			{#if collapsed}
				<button
					type="button"
					class="panel-control"
					onclick={() => {
						hiddenContent = '';
						void tick().then(() => detailHeading?.focus({ preventScroll: true }));
					}}><BookOpen aria-hidden="true" /> Show story and articles</button
				>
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
								data-studio-tip=""
								onclick={(event) => void readMore(event.currentTarget)}
								><ArrowUpRight aria-hidden="true" /></button
							>
							<button
								type="button"
								class="icon-control"
								aria-label={choice ? `Close ${kind.toLowerCase()}` : 'Hide reading card'}
								data-studio-tip=""
								onclick={dismiss}><X aria-hidden="true" /></button
							>
						</div>
					</header>
					{#if !expanded}
						<div class="preview-copy">
							{@render prose(false)}
							{#if cue && leadArticle}
								<button
									type="button"
									class="related"
									onclick={(event) => {
										if (leadArticle)
											select({ kind: 'article', id: leadArticle.id }, event.currentTarget);
									}}><BookOpen aria-hidden="true" /> {leadArticle.title}</button
								>
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		</article>
	{/if}

	<dialog
		bind:this={dialog}
		class="reading-room"
		aria-labelledby={`${uid}-full-title`}
		onclose={closeReading}
	>
		{#if expanded}
			<header class="reading-head">
				<div class="reading-title">
					<p class="reading-kind">{kind}</p>
					<h3 id={`${uid}-full-title`} tabindex="-1">{title}</h3>
				</div>
				<button
					type="button"
					class="icon-control"
					aria-label="Close reading view"
					data-studio-tip=""
					onclick={() => dialog.close()}><X aria-hidden="true" /></button
				>
			</header>
			<div class="room-body" lang={language}>
				{@render prose(true)}
			</div>
		{/if}
	</dialog>

	{#snippet prose(full: boolean)}
		{#if lead}
			<p class="preserve reading-lead">{lead}</p>
		{/if}
		{#if annotation}
			{#if annotation.tags.length}<p class="reading-meta">{annotation.tags.join(' · ')}</p>{/if}
			{#if annotation.description}<p class="preserve">{annotation.description}</p>{/if}
			{#if canRecall(annotation)}
				<button type="button" class="related" onclick={() => openAnnotationView(annotation)}>
					<Camera aria-hidden="true" /> Go to annotation view
				</button>
			{/if}
			{#if linked}
				<button
					type="button"
					class="related"
					onclick={(event) => {
						if (linked && annotation)
							select({ kind: 'article', id: linked.id }, event.currentTarget);
					}}>Read {linked.title} <ArrowUpRight aria-hidden="true" /></button
				>
			{/if}
			{@render attachments(annotation.mediaIds ?? [], full)}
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
						<ImageIcon aria-hidden="true" /> Load story image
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
			{#if article.tags?.length}<p class="reading-meta">{article.tags.join(' · ')}</p>{/if}
			<TourArticleBody {article} {media} {full} {registry} {resolveSourceMedia} {language} />
			{#if article.sourceUnavailable}
				<p class="reading-meta">The referenced source article could not be opened in Studio.</p>
			{/if}
			{#if full && article.links?.length}
				<nav aria-label="Related reading">
					<ul>
						{#each article.links as link (link)}
							{#if articles.some(({ id }) => id === link.articleId)}
								<li>
									<button
										type="button"
										class="related"
										onclick={(event) =>
											select({ kind: 'article', id: link.articleId }, event.currentTarget)}
									>
										{link.label}
										<ArrowUpRight aria-hidden="true" />
									</button>
								</li>
							{/if}
						{/each}
					</ul>
				</nav>
			{/if}
			{#if featured}
				<button
					type="button"
					class="related"
					onclick={(event) => {
						if (featured) select({ kind: 'annotation', id: featured.id }, event.currentTarget);
					}}><MapPin aria-hidden="true" /> <span>Read hotspot: {featured.title}</span></button
				>
			{/if}
		{/if}
		{#if stop?.narrationId && !articleMediaIds.has(stop.narrationId) && !annotation?.mediaIds?.includes(stop.narrationId)}
			{@render attachments([stop.narrationId], full)}
		{/if}
		{#if stop?.altText}
			<details>
				<summary>Scene description</summary>
				<p class="preserve">{stop.altText}</p>
			</details>
		{/if}
	{/snippet}

	{#snippet attachments(ids: string[], full: boolean)}
		{#if full}
			{#each ids as id (id)}
				{@const item = media.get(id)}
				{#if item}
					<TourArticleMedia
						media={item}
						url={registry.resolve(item)}
						{resolveSourceMedia}
						{language}
					/>
				{/if}
			{/each}
		{:else if ids.length}
			<p class="reading-meta">Media in the expanded view</p>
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
		box-shadow:
			0 0 0 2px #181818,
			0 0.25rem 0.75rem #0008;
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

	.related > :global(svg) {
		flex: none;
	}

	.related > span {
		min-inline-size: 0;
		overflow-wrap: anywhere;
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
	.related[aria-pressed='true'],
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

	.reading-card:not(.centre, .anchored, .left, .right, .collapsed) {
		border-radius: 0 0 0.75rem 0.75rem;
	}

	.reading-card:not(.centre, .anchored, .left, .right) .card-content {
		/* Fit the label and two lines of heading in the stage's reserved shelf. */
		--heading-limit: calc(var(--reading-shelf) * 0.22);
		grid-template-columns: minmax(0, 31%) minmax(0, 1fr) auto;
		align-items: start;
		padding-block: clamp(0.375rem, 1cqh, 0.75rem);
		padding-inline: var(--safe-left) var(--safe-right);
	}

	.reading-card:not(.centre, .anchored, .left, .right) .reading-head {
		display: contents;
	}

	.reading-card:not(.centre, .anchored, .left, .right) .reading-actions {
		grid-area: 1 / 3;
		position: sticky;
		inset-block-start: 0.375rem;
	}

	.reading-card:not(.centre, .anchored, .left, .right) .preview-copy {
		grid-area: 1 / 2;
		gap: 0.375rem;
	}

	.reading-card.centre {
		inset: 50% auto auto 50%;
		transform: translate(-50%, -50%);
		inline-size: min(36rem, 78%);
		max-block-size: 78%;
	}

	.reading-card.left,
	.reading-card.right {
		inset: 3.75rem var(--safe-right) var(--safe-bottom) auto;
		inline-size: min(24rem, 42%);
		max-block-size: none;
	}

	.reading-card.left {
		inset-inline: var(--safe-left) auto;
	}

	@container (width > 37rem) {
		:global(#scene-compass.right):has(~ #tour-library-reader .docked) {
			inset-inline-end: calc(min(42cqw, clamp(19rem, 34cqw, 34rem)) + 2.25rem);
		}
	}

	.reading-card.docked {
		inset-block: var(--safe-top) var(--safe-bottom);
		inline-size: min(42%, clamp(19rem, 34%, 34rem));
		display: grid;
		grid-template-rows: minmax(0, 1fr);
		overflow: hidden;
	}

	.reading-card.docked .card-content {
		grid-template-rows: auto minmax(0, 1fr);
		min-block-size: 0;
		min-inline-size: 0;
		padding: clamp(0.75rem, 1.6cqw, 1.25rem);
	}

	.reading-card.docked .preview-copy {
		align-content: start;
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-gutter: stable;
		padding-inline-end: 0.25rem;
	}

	.reading-card.anchored {
		--popup-width: min(24rem, 52cqw);
		inset: calc(var(--pin-y) + 1.5rem) auto auto
			clamp(
				var(--safe-left),
				calc(var(--pin-x) - 2rem),
				calc(100% - var(--popup-width) - var(--safe-right))
			);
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
		font-size: clamp(1.125rem, min(2.5cqw, var(--heading-limit, 1.75rem)), 1.75rem);
		line-height: 1.15;
		letter-spacing: -0.035em;
		color: var(--ink);
	}

	.reading-kind {
		margin-block-end: 0.125rem;
		line-height: 1.25;
		color: var(--signal);
		font-size: 0.75rem;
		font-weight: 650;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}

	.reading-actions {
		display: flex;
		flex: none;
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

	#tour-library-reader .preview-copy :global(#studio-content-reader) {
		font-size: inherit;
		line-height: inherit;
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
		padding-block: clamp(0.75rem, 3dvh, 2rem);
	}

	.reading-room .reading-title {
		max-block-size: 30dvh;
		overflow: auto;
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
		.reading-card.centre,
		.reading-card.left,
		.reading-card.right {
			inset: calc(100% + 0.25rem) 0 auto;
			transform: none;
			inline-size: auto;
			max-block-size: calc(var(--reading-shelf) - 0.5rem);
		}

		.reading-card.collapsed {
			inset-inline-end: auto;
		}

		.reading-card.docked {
			inset: auto 0 calc(-1 * var(--reading-shelf) + 0.25rem);
			block-size: calc(60% + var(--reading-shelf));
			max-block-size: calc(60% + var(--reading-shelf));
			inline-size: auto;
		}

		.reading-card.docked .card-content {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.reading-card.docked .preview-copy {
			display: grid;
			grid-column: 1 / -1;
		}

		.preview-copy {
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
			display: contents;
		}

		.reading-card .reading-actions,
		.reading-card:not(.centre, .anchored) .reading-actions {
			grid-area: 1 / 2;
			position: sticky;
			inset-block-start: 0.375rem;
			align-self: start;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.card-content {
			opacity: 1;
		}
	}
</style>
