<script lang="ts">
	import Article from '~icons/ph/article';
	import BookOpen from '~icons/ph/book-open';
	import Crosshair from '~icons/ph/crosshair';
	import Eye from '~icons/ph/eye';
	import Image from '~icons/ph/image';
	import MapPin from '~icons/ph/map-pin';
	import Plus from '~icons/ph/plus';
	import Sliders from '~icons/ph/sliders-horizontal';
	import { onDestroy, tick, untrack } from 'svelte';
	import StudioContentField from '../../content/StudioContentField.svelte';
	import { MAX_STUDIO_CONTENT_TEXT_LENGTH } from '../../content/studio-content';
	import TourArticleBody from './TourArticleBody.svelte';
	import TourArticleMedia from './TourArticleMedia.svelte';
	import TourAttachments from './TourAttachments.svelte';
	import {
		MAX_ANNOTATION_TAGS,
		MAX_ARTICLE_MEDIA,
		MAX_CAPTION_LENGTH,
		MAX_LIBRARY_ITEMS,
		emptyTourLibrary,
		libraryStop,
		readTourLibrary,
		tourMediaKind,
		type TourAnnotation,
		type TourAnnotationAnchor,
		type TourArticle,
		type TourLibrary,
		type TourLibraryStop,
		type TourMedia
	} from './tour-library';
	import {
		TOUR_MEDIA_ACCEPT,
		type ResolveTourSourceMedia,
		type TourMediaRegistry
	} from './tour-media';
	import { scrubDraft } from '../studio-fields.svelte';
	import { orderedSvxTags } from '../svx-tags';

	type PickRequest = { id: string; instanceId?: string };
	type Tab = 'Articles' | 'Media' | 'Annotations';
	type FieldEvent<T extends HTMLElement> = Event & { currentTarget: T };
	type SelectEvent = FieldEvent<HTMLSelectElement>;
	type InputEvent = FieldEvent<HTMLInputElement>;
	let {
		session,
		onpending,
		library,
		stopId,
		instances,
		selectedId,
		modelTags = [],
		registry,
		resolveSourceMedia,
		onchange,
		onpreview,
		onpick
	}: {
		session: { draft?: ReturnType<typeof captureDraft> };
		onpending: (view: Tab | undefined) => void;
		library?: TourLibrary;
		stopId?: string | null;
		instances: readonly { id: string; label: string }[];
		selectedId?: string | null;
		modelTags?: readonly string[];
		registry: TourMediaRegistry;
		resolveSourceMedia?: ResolveTourSourceMedia;
		onchange: (library: TourLibrary) => void | boolean;
		onpreview?: (annotation?: TourAnnotation) => void;
		onpick?: (request: PickRequest | null) => void;
	} = $props();

	const tabs: Tab[] = ['Articles', 'Media', 'Annotations'];
	const axes = ['X', 'Y', 'Z'];
	let tab = $state<Tab>('Articles');
	let article = $state<TourArticle | null>(null);
	let media = $state<TourMedia | null>(null);
	let annotation = $state<TourAnnotation | null>(null);
	let articleTags = $state('');
	let tagDraft = $state('');
	let positioned = $state(false);
	let libraryHeading: HTMLHeadingElement;
	let draftField = $state<HTMLInputElement | HTMLTextAreaElement>();
	let preview: HTMLDialogElement;
	let previewOpen = $state(false);
	let discard: HTMLDialogElement;
	let replacing = $state<Tab>('Articles');
	let replace: (() => void) | undefined;
	let mediaTarget = $state<{ tab: 'Articles' | 'Annotations'; id: string }>();
	const initial = $state<Partial<Record<Tab, string | null>>>({});
	let previewing = $state(false);
	let pending = $state<PickRequest | null>(null);
	let registering = $state<'new' | 'relink'>();
	const busy = $derived(!!registering);
	let destroyed = false;
	let error = $state('');
	let status = $state('');
	type Feedback = Tab | 'top' | 'settings';
	let feedbackAt = $state<Feedback>('top');
	const empty = emptyTourLibrary();
	const items = $derived(library ?? empty);
	const stop = $derived(libraryStop(library, stopId));
	const language = $derived(stop?.origin?.language ?? items.provenance?.language);
	const mediaById = $derived(new Map(items.media.map((item) => [item.id, item])));
	const linkedPins = $derived(
		article ? items.annotations.filter((item) => item.articleId === article?.id) : []
	);
	const relatedChoices = $derived(
		items.articles.filter(
			(item) =>
				item.id !== article?.id &&
				!article?.links?.some((link) => link.articleId === item.id) &&
				readable(item, article?.origin?.language ?? language)
		)
	);
	const attachTo = $derived(
		mediaTarget?.tab === 'Articles'
			? article
			: mediaTarget?.tab === 'Annotations'
				? annotation
				: null
	);
	const canAttach = $derived(
		attachTo &&
			attachTo.id === mediaTarget?.id &&
			(attachTo.mediaIds?.length ?? 0) < MAX_ARTICLE_MEDIA
	);
	const tagOptions = $derived(
		orderedSvxTags(
			[
				...modelTags,
				...items.annotations.flatMap(({ tags }) => tags),
				...(stop?.visibleTags ?? [])
			],
			items.sceneTags?.sortedTags
		)
	);
	const useSceneTags = $derived(!!items.sceneTags || modelTags.length > 0);
	let defaultsDisclosure: HTMLDetailsElement;
	let tagsDisclosure = $state<HTMLDetailsElement>();
	let tourDisclosure = $state<HTMLDetailsElement>();
	const savedDefaults = $derived({
		active: items.sceneTags?.activeTags.join(', ') ?? '',
		order: items.sceneTags?.sortedTags.join(', ') ?? '',
		radio: items.sceneTags?.radioTags ?? false
	});
	const savedIntro = $derived({
		lead: items.provenance?.lead ?? '',
		tags: items.provenance?.tags?.join(', ') ?? ''
	});
	let defaultsDraft = $state.raw<typeof savedDefaults>();
	let introDraft = $state.raw<typeof savedIntro>();
	// The parent key survives a component hot swap, but not project, list or history changes.
	function captureDraft() {
		return {
			tab,
			article,
			articleTags,
			media,
			mediaTarget,
			annotation,
			tagDraft,
			positioned,
			previewing,
			defaultsDraft,
			introDraft,
			initial
		};
	}
	if (import.meta.hot) {
		untrack(() => {
			const saved = session.draft;
			if (!saved) return;
			({
				tab,
				article,
				articleTags,
				media,
				mediaTarget,
				annotation,
				tagDraft,
				positioned,
				previewing,
				defaultsDraft,
				introDraft
			} = saved);
			Object.assign(initial, saved.initial);
			delete session.draft;
		});
	}
	$effect(() => {
		onpending(pendingEdit());
	});
	const tagSettings = $derived(defaultsDraft ?? savedDefaults);
	const intro = $derived(introDraft ?? savedIntro);

	function editDefaults(patch: Partial<typeof savedDefaults>) {
		const draft = { ...tagSettings, ...patch };
		defaultsDraft = JSON.stringify(draft) === JSON.stringify(savedDefaults) ? undefined : draft;
	}

	function editIntro(patch: Partial<typeof savedIntro>) {
		const draft = { ...intro, ...patch };
		introDraft = JSON.stringify(draft) === JSON.stringify(savedIntro) ? undefined : draft;
	}

	function clearSettings(view: 'Articles' | 'Annotations') {
		if (view === 'Articles') introDraft = undefined;
		else defaultsDraft = undefined;
		if (feedbackAt === 'settings') {
			error = '';
			status = '';
		}
	}

	$effect(() => {
		const draft = tab === 'Annotations' && previewing && positioned ? annotation : null;
		const saved = draft && items.annotations.find(({ id }) => id === draft.id);
		const anchor = draft?.anchor;
		const point = anchor?.localPoint;
		const valid = point?.every((value) => Number.isFinite(value) && Math.abs(value) <= 1e12);
		if (draft && !valid) return;
		const preview: TourAnnotation | undefined =
			draft && anchor && point && valid
				? {
						...(saved || { id: draft.id, description: '', tags: [] }),
						title: draft.title.trim() || 'Unsaved annotation',
						label: draft.label,
						anchor: { instanceId: anchor.instanceId, localPoint: [...point] as typeof point },
						colour: draft.colour,
						marker: draft.marker && { ...draft.marker, direction: [...draft.marker.direction] }
					}
				: undefined;
		untrack(() => onpreview?.(preview));
	});

	function message(exception: unknown) {
		error = exception instanceof Error ? exception.message : 'The library could not be updated.';
	}

	function change(next: TourLibrary, confirmation: string, location: Feedback = 'settings') {
		feedbackAt = location;
		error = '';
		status = '';
		try {
			const applied = onchange(
				readTourLibrary(next, {
					instanceIds: instances.map(({ id }) => id),
					stopIds: [...items.stops.map(({ stopId }) => stopId), ...(stopId ? [stopId] : [])]
				})
			);
			if (applied === false) {
				error = 'The scene did not accept these library changes.';
				return false;
			}
			status = confirmation;
			return true;
		} catch (exception) {
			message(exception);
			return false;
		}
	}

	function upsert<T extends { id: string }>(entries: T[], entry: T) {
		return entries.some(({ id }) => id === entry.id)
			? entries.map((item) => (item.id === entry.id ? entry : item))
			: [...entries, entry];
	}

	function snapshot(view: Tab) {
		if (view === 'Articles') return article && JSON.stringify([article, articleTags]);
		if (view === 'Annotations')
			return annotation && JSON.stringify([annotation, tagDraft, positioned]);
		return media && JSON.stringify(media);
	}

	function hasEdits(view: Tab) {
		if (view === 'Media' && registering === 'new') return true;
		const current = snapshot(view);
		return !!current && current !== initial[view];
	}

	export function pendingEdit(): Tab | undefined {
		return (
			tabs.find(hasEdits) ?? (introDraft ? 'Articles' : defaultsDraft ? 'Annotations' : undefined)
		);
	}

	function beforeReplace(view: Tab, action: () => void) {
		if (!hasEdits(view)) return action();
		replacing = view;
		replace = action;
		discard.returnValue = '';
		discard.showModal();
	}

	function chooseTab(view: Tab) {
		cancelPick();
		feedbackAt = 'top';
		error = '';
		status = '';
		tab = view;
	}

	export function openLibrary(view: Tab) {
		chooseTab(view);
		void tick().then(() => {
			const settings =
				view === 'Articles' && introDraft
					? tourDisclosure
					: view === 'Annotations' && defaultsDraft
						? tagsDisclosure
						: undefined;
			if (settings && !hasEdits(view)) {
				defaultsDisclosure.open = true;
				settings.open = true;
				settings.querySelector<HTMLElement>('textarea, input')?.focus();
				return;
			}
			const target = (hasEdits(view) && draftField) || libraryHeading;
			target?.focus({ preventScroll: true });
			target?.scrollIntoView({ block: target === libraryHeading ? 'nearest' : 'center' });
		});
	}

	function editArticle(id: string) {
		const item = items.articles.find((entry) => entry.id === id);
		article = item
			? { ...item, mediaIds: [...item.mediaIds], links: item.links?.map((link) => ({ ...link })) }
			: { id: crypto.randomUUID(), title: '', lead: '', text: '', mediaIds: [] };
		articleTags = item?.tags?.join(', ') ?? '';
		initial.Articles = snapshot('Articles');
		openLibrary('Articles');
	}

	function mediaName(item: TourMedia) {
		return item.caption || item.file?.name || item.source?.name || 'Codex tour diagram';
	}

	function readable(item: TourArticle, lang?: string) {
		return !item.origin || !lang || item.origin.language.toLowerCase() === lang.toLowerCase();
	}

	function parseTags(value: string) {
		return [
			...new Set(
				value
					.split(',')
					.map((tag) => tag.trim())
					.filter(Boolean)
			)
		];
	}

	function localFile(event: Event, relink?: TourMedia, target?: typeof mediaTarget) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy || (relink && !relink.file)) return;
		if (relink) void registerFile(file, relink);
		else beforeReplace('Media', () => void registerFile(file, undefined, target));
	}

	async function registerFile(file: File, relink?: TourMedia, target?: typeof mediaTarget) {
		if (busy) return;
		registering = relink ? 'relink' : 'new';
		openLibrary('Media');
		try {
			const identity = await registry.register(file, relink?.file);
			if (destroyed) return;
			if (relink) {
				status = 'Original file relinked for this session.';
			} else {
				media = {
					id: crypto.randomUUID(),
					file: identity,
					alt: '',
					caption: '',
					credit: '',
					transcript: ''
				};
				mediaTarget = target;
				// The file itself is an edit, even before its details have been entered.
				initial.Media = null;
			}
		} catch (exception) {
			if (!destroyed) message(exception);
		} finally {
			registering = undefined;
		}
	}

	function applyMedia() {
		if (
			!media ||
			!change(
				{ ...items, media: upsert(items.media, media) },
				'Media details applied to the draft.',
				'Media'
			)
		)
			return;
		initial.Media = snapshot('Media');
		if (canAttach && attachTo && mediaTarget) {
			attachTo.mediaIds = [...(attachTo.mediaIds ?? []), media.id];
			openLibrary(mediaTarget.tab);
			status = `Media attached. Apply the ${tab === 'Articles' ? 'article' : 'annotation'} to keep the attachment.`;
		}
		mediaTarget = undefined;
	}

	function cancelEdit() {
		const view = tab;
		beforeReplace(view, () => {
			const destination = view === 'Media' ? mediaTarget?.tab : undefined;
			if (view === 'Media') {
				media = null;
				mediaTarget = undefined;
			} else if (view === 'Articles') article = null;
			else {
				annotation = null;
				previewing = false;
			}
			openLibrary(destination ?? view);
		});
	}

	function upsertStop(updated: TourLibraryStop) {
		return items.stops.some((entry) => entry.stopId === updated.stopId)
			? items.stops.map((entry) => (entry.stopId === updated.stopId ? updated : entry))
			: [...items.stops, updated];
	}

	function updateStop(update: Partial<TourLibraryStop>) {
		if (!stopId) return;
		const updated = { ...stop, ...update, stopId };
		const other = items.stops.filter((entry) => entry.stopId !== stopId);
		change(
			{
				...items,
				stops: Object.entries(updated).some(
					([key, value]) => key !== 'stopId' && value !== undefined
				)
					? upsertStop(updated)
					: other
			},
			'Stop settings applied.'
		);
	}

	function newAnnotation(articleId?: string) {
		const instance = instances.find(({ id }) => id === selectedId) ?? instances[0];
		if (!instance) return;
		beforeReplace('Annotations', () =>
			editAnnotation({
				id: crypto.randomUUID(),
				anchor: { instanceId: instance.id, localPoint: [0, 0, 0] },
				articleId,
				title: '',
				description: '',
				tags: []
			})
		);
	}

	function editAnnotation(item: TourAnnotation) {
		openLibrary('Annotations');
		previewing = false;
		positioned = !!item.anchor && items.annotations.some(({ id }) => id === item.id);
		annotation = {
			...item,
			anchor: item.anchor && { ...item.anchor, localPoint: [...item.anchor.localPoint] },
			tags: [...item.tags],
			marker: item.marker && { ...item.marker, direction: [...item.marker.direction] },
			mediaIds: item.mediaIds && [...item.mediaIds]
		};
		tagDraft = item.tags.join(', ');
		initial.Annotations = snapshot('Annotations');
	}

	export function openAnnotation(id: string) {
		if (annotation?.id === id) return openLibrary('Annotations');
		const item = items.annotations.find((entry) => entry.id === id);
		if (item) beforeReplace('Annotations', () => editAnnotation(item));
	}

	export function cancelPick() {
		if (!pending) return;
		pending = null;
		onpick?.(null);
	}

	export function acceptPick(hit: {
		instanceId: string;
		point: TourAnnotationAnchor['localPoint'];
	}) {
		if (!annotation || !pending || (pending.instanceId && hit.instanceId !== pending.instanceId))
			return;
		annotation.anchor = { instanceId: hit.instanceId, localPoint: [...hit.point] };
		positioned = true;
		previewing = true;
		cancelPick();
		error = '';
		feedbackAt = 'top';
		status = 'Point selected. Apply the annotation to keep it.';
	}

	onDestroy(() => {
		if (import.meta.hot && pendingEdit()) session.draft = captureDraft();
		destroyed = true;
		cancelPick();
		onpreview?.();
	});
</script>

{#snippet defaults()}
	<label class="studio-field">
		<span>Default article placement</span>
		<select
			value={items.articlePlacement ?? 'side'}
			onchange={(event) => {
				const placement = event.currentTarget.value;
				if (
					placement === 'side' ||
					placement === 'left' ||
					placement === 'right' ||
					placement === 'centre'
				)
					change({ ...items, articlePlacement: placement }, 'Default article placement applied.');
			}}
		>
			<option value="side">Reading shelf</option>
			<option value="left">Left panel</option>
			<option value="right">Right panel</option>
			<option value="centre">Centre overlay</option>
		</select>
	</label>
	{#if items.media.some((item) => tourMediaKind(item) === 'audio')}
		<label class="studio-field">
			<span>Scene audio introduction</span>
			<select
				value={items.sceneNarrationId ?? ''}
				onchange={(event) =>
					change(
						{
							...items,
							sceneNarrationId: event.currentTarget.value || undefined
						},
						'Audio introduction updated in the draft.'
					)}
			>
				<option value="">None</option>
				{#each items.media.filter((item) => tourMediaKind(item) === 'audio') as item (item.id)}
					<option value={item.id}>{mediaName(item)}</option>
				{/each}
			</select>
		</label>
		<p class="studio-hint">
			The reader chooses when to play the introduction. It is not a spatial sound or a timed cue.
		</p>
	{/if}
	{#if useSceneTags || tagOptions.length || defaultsDraft}
		<details class="studio-group" bind:this={tagsDisclosure}>
			<summary>Scene tag defaults</summary>
			<form
				class="studio-group"
				aria-label="Scene tag defaults"
				onsubmit={(event) => {
					event.preventDefault();
					const applied = change(
						{
							...items,
							sceneTags: {
								activeTags: parseTags(tagSettings.active),
								sortedTags: parseTags(tagSettings.order),
								radioTags: tagSettings.radio
							}
						},
						'Scene tag defaults applied to this reading list.'
					);
					if (applied) defaultsDraft = undefined;
				}}
			>
				<label class="studio-field">
					<span>Initially selected tags, separated by commas</span>
					<input
						name="active-tags"
						value={tagSettings.active}
						oninput={(event) => editDefaults({ active: event.currentTarget.value })}
					/>
				</label>
				<label class="studio-field">
					<span>Ordered tag labels, separated by commas</span>
					<input
						name="tag-order"
						value={tagSettings.order}
						oninput={(event) => editDefaults({ order: event.currentTarget.value })}
					/>
				</label>
				<p class="studio-hint">
					Unlisted tags appear first in scene order, followed by listed tags in this order.
				</p>
				<label class="flex items-center gap-2">
					<input
						name="radio-tags"
						type="checkbox"
						checked={tagSettings.radio}
						onchange={(event) => editDefaults({ radio: event.currentTarget.checked })}
					/>
					A new choice replaces the reader’s tag selection
				</label>
				<div class="studio-actions">
					<button type="submit" class="studio-button btn-primary">Apply tag defaults</button>
					{#if defaultsDraft}
						<button
							type="button"
							class="studio-button"
							onclick={() => clearSettings('Annotations')}
						>
							Discard changes
						</button>
					{/if}
				</div>
			</form>
		</details>
	{/if}
	{#if items.provenance}
		{@const origin = items.provenance}
		<details class="studio-group" bind:this={tourDisclosure} open={!!origin.lead}>
			<summary>
				{origin.kind === 'tour' ? 'Authored Voyager tour' : 'Generated reading list'} · {origin.language}
			</summary>
			{#if origin.kind === 'tour'}
				{#if origin.sourceTourIndex !== undefined}
					<p class="studio-hint">Voyager tour {origin.sourceTourIndex + 1} in the source scene.</p>
				{/if}
				<form
					class="studio-group"
					aria-label="Tour introduction"
					onsubmit={(event) => {
						event.preventDefault();
						const applied = change(
							{
								...items,
								provenance: {
									...origin,
									lead: intro.lead,
									tags: parseTags(intro.tags)
								}
							},
							'Tour introduction applied to the draft.'
						);
						if (applied) introDraft = undefined;
					}}
				>
					<label class="studio-field">
						<span>Tour introduction</span>
						<textarea
							name="lead"
							rows="2"
							value={intro.lead}
							oninput={(event) => editIntro({ lead: event.currentTarget.value })}
							maxlength="2000"
						></textarea>
					</label>
					<label class="studio-field">
						<span>Tour tags, separated by commas</span>
						<input
							name="tags"
							value={intro.tags}
							oninput={(event) => editIntro({ tags: event.currentTarget.value })}
						/>
					</label>
					<div class="studio-actions">
						<button type="submit" class="studio-button btn-primary">Apply tour introduction</button>
						{#if introDraft}
							<button type="button" class="studio-button" onclick={() => clearSettings('Articles')}>
								Discard changes
							</button>
						{/if}
					</div>
				</form>
			{/if}
		</details>
	{/if}
{/snippet}

<section id="tour-library-editor" class="studio-group min-w-0">
	<h3 class="studio-glyph-title" bind:this={libraryHeading} tabindex="-1">
		<BookOpen aria-hidden="true" /> Tour library
	</h3>
	<div class="views" role="group" aria-label="Library views">
		{#each tabs as item (item)}
			{@const count =
				item === 'Articles'
					? items.articles.length
					: item === 'Annotations'
						? items.annotations.length
						: items.media.length}
			<button
				type="button"
				class="studio-button"
				aria-pressed={tab === item}
				onclick={() => chooseTab(item)}
			>
				<span class="flex items-center gap-1">
					{#if item === 'Articles'}<Article aria-hidden="true" />
					{:else if item === 'Media'}<Image aria-hidden="true" />
					{:else}<MapPin aria-hidden="true" />{/if}
					{count}
				</span>
				{item}
			</button>
		{/each}
	</div>
	{#snippet feedback(location: Feedback)}
		{#if feedbackAt === location && error}
			<p class="studio-error" role="alert">{error}</p>
		{:else if location === tab && hasEdits(tab)}
			<p class="studio-hint">Apply changes here before saving.</p>
		{:else if feedbackAt === location && status}
			<p class="studio-hint" role="status">{status}</p>
		{/if}
	{/snippet}
	{@render feedback('top')}

	<!-- Keep the editor mounted while choosing media so its selection and undo history survive. -->
	<div hidden={tab !== 'Articles'} class:studio-form={tab === 'Articles'}>
		{#if items.articles.length}
			<label class="studio-field">
				<span>Article</span>
				<select
					value={article?.id ?? ''}
					onchange={(e: SelectEvent) => {
						const id = e.currentTarget.value;
						e.currentTarget.value = article?.id ?? '';
						if (id) beforeReplace('Articles', () => editArticle(id));
					}}
				>
					<option value="" disabled>Choose an article</option>
					{#if article && !items.articles.some(({ id }) => id === article?.id)}
						<option value={article.id}>New article</option>
					{/if}
					{#each items.articles as item (item.id)}
						<option value={item.id}
							>{item.title}{item.origin ? ` · ${item.origin.language}` : ''}</option
						>
					{/each}
				</select>
			</label>
		{/if}
		<div class="studio-actions">
			<button
				type="button"
				class="studio-button"
				disabled={items.articles.length >= MAX_LIBRARY_ITEMS}
				onclick={() => beforeReplace('Articles', () => editArticle(''))}
				><Plus aria-hidden="true" /> New article</button
			>
			{#if article}{@render previewButton()}{/if}
		</div>
		{#if article}
			{#key article.id}
				<form
					class="studio-group"
					aria-label="Article details"
					onsubmit={(e: SubmitEvent) => {
						e.preventDefault();
						if (!article) return;
						const next = { ...article, tags: parseTags(articleTags) };
						const link =
							e.submitter?.getAttribute('value') === 'link' && !stop?.articleId && stopId;
						const stops = link
							? upsertStop({ ...stop, stopId: link, articleId: next.id, articleEnabled: true })
							: items.stops;
						if (
							change(
								{ ...items, articles: upsert(items.articles, next), stops },
								link ? 'Article applied. It opens at this step.' : 'Article applied to the draft.',
								'Articles'
							)
						)
							initial.Articles = snapshot('Articles');
					}}
				>
					{#if article.origin}
						<p class="studio-hint wrap-anywhere">
							Voyager article: {article.origin.id} · {article.origin.language}
						</p>
					{/if}
					{#if article.sourceUnavailable}
						<p class="studio-hint">The referenced source article could not be opened in Studio.</p>
					{/if}
					<label class="studio-field"
						><span>Title (required)</span><input
							bind:this={draftField}
							bind:value={article.title}
							maxlength="160"
							required
						/></label
					>
					<label class="studio-field"
						><span>Introduction</span><textarea bind:value={article.lead} maxlength="1000" rows="2"
						></textarea></label
					>
					<label class="studio-field">
						<span>Article tags, separated by commas</span>
						<input name="tags" bind:value={articleTags} />
					</label>
					<StudioContentField
						text={article.text}
						html={article.html}
						label="Article body"
						articleMedia={items.media.map((item) => ({ id: item.id, label: mediaName(item) }))}
						onchange={({ text, html }) => {
							if (article) Object.assign(article, { text, html, sourceUnavailable: undefined });
						}}
					/>
					{#if tab === 'Articles'}
						<TourAttachments
							label="Media after the article"
							ids={article.mediaIds}
							media={mediaById}
							{mediaName}
							{busy}
							onchange={(ids) => {
								if (article) article.mediaIds = ids;
							}}
							onfile={(event) => {
								if (article) localFile(event, undefined, { tab: 'Articles', id: article.id });
							}}
						/>
					{/if}
					<p class="studio-hint">
						Use the article toolbar to place media in the text instead. It will not repeat below.
					</p>
					{#if relatedChoices.length && (article.links?.length ?? 0) < MAX_ARTICLE_MEDIA}
						<label class="studio-field">
							<span>Add related reading</span>
							<select
								value=""
								onchange={(e: SelectEvent) => {
									const target = items.articles.find(({ id }) => id === e.currentTarget.value);
									if (article && target)
										article.links = [
											...(article.links ?? []),
											{ label: target.title, articleId: target.id }
										];
									e.currentTarget.value = '';
								}}
							>
								<option value="">Choose an article</option>
								{#each relatedChoices as item (item.id)}
									<option value={item.id}>{item.title}</option>
								{/each}
							</select>
						</label>
					{/if}
					{#each article.links ?? [] as link, index}
						<label class="studio-field">
							<span>Link to {items.articles.find((item) => item.id === link.articleId)?.title}</span
							>
							<input bind:value={link.label} required maxlength="500" />
						</label>
						<button
							type="button"
							class="studio-button"
							onclick={() => article?.links?.splice(index, 1)}
						>
							Remove related reading
						</button>
					{/each}
					<div class="studio-actions">
						<button type="submit" class="studio-button btn-primary">Apply article</button>
						{#if stopId && !stop?.articleId}
							<button type="submit" value="link" class="studio-button">
								<BookOpen aria-hidden="true" /> Apply and open at this step
							</button>
						{/if}
						<button type="button" class="studio-button" onclick={cancelEdit}>Cancel</button>
					</div>
					{@render feedback('Articles')}
				</form>
				{#if items.articles.some(({ id }) => id === article?.id)}
					<div class="studio-group">
						<h4 class="studio-glyph-title"><MapPin aria-hidden="true" /> Linked annotations</h4>
						{#each linkedPins as pin (pin.id)}
							<button type="button" class="studio-button" onclick={() => openAnnotation(pin.id)}>
								{pin.title} · {instances.find(({ id }) => id === pin.anchor?.instanceId)?.label ??
									'Not placed'}
							</button>
						{:else}
							<p class="studio-hint">
								Link a point on the model so readers can open this article from the scene.
							</p>
						{/each}
						{#if instances.length}
							<button
								type="button"
								class="studio-button"
								disabled={items.annotations.length >= MAX_LIBRARY_ITEMS}
								onclick={() => newAnnotation(article?.id)}
								><Plus aria-hidden="true" /> New linked annotation</button
							>
						{/if}
					</div>
				{/if}
			{/key}
		{:else}
			<p class="studio-hint">
				Articles can be read on their own or linked to a stop or annotation.
			</p>
		{/if}
	</div>
	{#if tab === 'Media'}
		<p class="studio-hint">
			Choose files you have permission to use. Only the file reference and its details are saved.
			Relink the original file after reloading.
		</p>
		<label class="studio-field">
			<span>Add an image, audio or video · up to 64 MiB</span>
			<input
				type="file"
				accept={TOUR_MEDIA_ACCEPT}
				disabled={busy || items.media.length >= MAX_LIBRARY_ITEMS}
				onchange={localFile}
			/>
		</label>
		{#if items.media.length}
			<label class="studio-field">
				<span>Choose media to edit or relink</span>
				<select
					value={media?.id ?? ''}
					disabled={busy}
					onchange={(e: SelectEvent) => {
						const selected = items.media.find((item) => item.id === e.currentTarget.value);
						e.currentTarget.value = media?.id ?? '';
						if (selected)
							beforeReplace('Media', () => {
								media = { ...selected };
								mediaTarget = undefined;
								initial.Media = snapshot('Media');
								chooseTab('Media');
							});
					}}
				>
					<option value="" disabled>Choose media</option>
					{#if media && !mediaById.has(media.id)}
						<option value={media.id}>{mediaName(media)} · new</option>
					{/if}
					{#each items.media as item (item.id)}
						<option value={item.id}
							>{mediaName(item)}{item.source || registry.resolve(item)
								? ''
								: ' (needs relinking)'}</option
						>
					{/each}
				</select>
			</label>
		{/if}
		{#if busy}<p class="studio-hint" role="status">Identifying the file…</p>{/if}
		{#if media && !busy}
			{#key media.id}
				{@const kind = tourMediaKind(media)}
				<form
					class="studio-group"
					aria-label="Media details"
					onsubmit={(e: SubmitEvent) => {
						e.preventDefault();
						applyMedia();
					}}
				>
					<p class="font-semibold wrap-anywhere">
						{media.file?.name ?? media.source?.name ?? mediaName(media)}
					</p>
					{#if canAttach && attachTo}
						<p class="studio-hint">
							Attach to {attachTo.title ||
								(mediaTarget?.tab === 'Articles' ? 'new article' : 'new annotation')} after applying.
						</p>
					{/if}
					{#if media.source && !resolveSourceMedia}
						<p class="studio-hint">
							Edition media · resolved in the reader, without storing a file link.
						</p>
					{:else if media.source || registry.resolve(media)}
						<TourArticleMedia
							{media}
							url={registry.resolve(media)}
							{resolveSourceMedia}
							{language}
						/>
					{/if}
					{#if media.file && !registry.resolve(media)}
						<label class="studio-field"
							><span>Relink original file</span><input
								type="file"
								accept={TOUR_MEDIA_ACCEPT}
								disabled={busy}
								onchange={(e: InputEvent) => {
									if (media) void localFile(e, media);
								}}
							/></label
						>
					{/if}
					<label class="studio-field"
						><span>Caption</span><textarea
							bind:this={draftField}
							bind:value={media.caption}
							maxlength="1000"
							rows="2"
						></textarea></label
					>
					<label class="studio-field"
						><span>Credit or licence</span><input
							bind:value={media.credit}
							maxlength="500"
						/></label
					>
					{#if kind === 'image'}
						<label class="studio-field"
							><span>Alternative text{media.source ? '' : ' (required)'}</span><input
								bind:value={media.alt}
								placeholder="Describe the detail readers should notice"
								maxlength="500"
								required={!media.source}
							/></label
						>
					{:else}
						<label class="studio-field"
							><span
								>{kind === 'video'
									? 'Transcript or description for silent video'
									: 'Transcript'}{media.source ? '' : ' (required)'}</span
							><textarea
								bind:value={media.transcript}
								maxlength={MAX_STUDIO_CONTENT_TEXT_LENGTH}
								rows="4"
								required={!media.source}
							></textarea></label
						>
					{/if}
					{#if kind === 'video'}
						<label class="flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								checked={media.silent === true}
								onchange={(e: InputEvent) => {
									if (media) media.silent = e.currentTarget.checked ? true : undefined;
								}}
							/>
							This video has no meaningful audio
						</label>
						<label class="studio-field"
							><span
								>English WebVTT captions{!media.source && !media.silent ? ' (required)' : ''}</span
							><textarea
								bind:value={media.captions}
								maxlength={MAX_CAPTION_LENGTH}
								rows="4"
								spellcheck="false"
								required={!media.source && !media.silent}
							></textarea></label
						>
					{/if}
					<div class="studio-actions">
						<button type="submit" class="studio-button btn-primary"
							>{canAttach ? 'Apply and attach' : 'Apply media details'}</button
						>
						<button type="button" class="studio-button" onclick={cancelEdit}>Cancel</button>
					</div>
					{@render feedback('Media')}
				</form>
			{/key}
		{/if}
	{:else if tab === 'Annotations'}
		{#if items.annotations.length}
			<label class="studio-field">
				<span>Annotation</span>
				<select
					value={annotation?.id ?? ''}
					onchange={(e: SelectEvent) => {
						const id = e.currentTarget.value;
						e.currentTarget.value = annotation?.id ?? '';
						openAnnotation(id);
					}}
				>
					<option value="" disabled>Choose an annotation</option>
					{#if annotation && !items.annotations.some(({ id }) => id === annotation?.id)}
						<option value={annotation.id}>New annotation</option>
					{/if}
					{#each items.annotations as item (item.id)}
						<option value={item.id}
							>{item.title}{item.origin ? ` · ${item.origin.language}` : ''}{!item.anchor
								? ' · Not placed'
								: ''}</option
						>
					{/each}
				</select>
			</label>
		{/if}
		<div class="studio-actions">
			<button
				type="button"
				class="studio-button"
				disabled={!instances.length || items.annotations.length >= MAX_LIBRARY_ITEMS}
				onclick={() => newAnnotation()}><Plus aria-hidden="true" /> New annotation</button
			>
			{#if annotation}{@render previewButton()}{/if}
		</div>
		{#if !instances.length}
			<p class="studio-hint">Add an object to the scene before placing an annotation.</p>
		{:else if !annotation}
			<p class="studio-hint">
				Mark a detail on a model and link it to an article or supporting media. Use Edit anchors on
				the stage to select an existing pin.
			</p>
		{/if}
		{#if annotation}
			{#key annotation.id}
				<form
					class="studio-group"
					aria-label="Annotation details"
					onsubmit={(e: SubmitEvent) => {
						e.preventDefault();
						if (!annotation || pending || (annotation.anchor && !positioned)) return;
						const tags = parseTags(tagDraft);
						if (
							change(
								{ ...items, annotations: upsert(items.annotations, { ...annotation, tags }) },
								'Annotation applied.',
								'Annotations'
							)
						) {
							previewing = false;
							initial.Annotations = snapshot('Annotations');
						}
					}}
				>
					{#if annotation.origin}
						<p class="studio-hint wrap-anywhere">
							Voyager annotation: {annotation.origin.id} · {annotation.origin.language}
						</p>
					{/if}
					{@render placement()}
					<label class="studio-field"
						><span>Title (required)</span><input
							bind:this={draftField}
							bind:value={annotation.title}
							oninput={() => (previewing = true)}
							maxlength="160"
							required
						/></label
					>
					<label class="studio-field"
						><span>Description</span><textarea
							bind:value={annotation.description}
							maxlength="2000"
							rows="2"
						></textarea></label
					>
					<label class="studio-field"
						><span>Short marker label (optional)</span><input
							bind:value={annotation.label}
							oninput={() => (previewing = true)}
							maxlength="80"
						/></label
					>
					<label class="studio-field"
						><span>Marker colour</span><input
							type="color"
							value={annotation.colour ?? '#a34029'}
							oninput={(e: InputEvent) => {
								if (annotation) {
									annotation.colour = e.currentTarget.value;
									previewing = true;
								}
							}}
						/></label
					>
					<label class="studio-field"
						><span>Tags for grouping, separated by commas</span><input
							bind:value={tagDraft}
							maxlength={50 * MAX_ANNOTATION_TAGS}
						/></label
					>
					<label class="studio-field">
						<span>Linked article</span>
						<select
							value={annotation.articleId ?? ''}
							onchange={(e: SelectEvent) => {
								if (annotation) annotation.articleId = e.currentTarget.value || undefined;
							}}
						>
							<option value="">None</option>
							{#each items.articles as item (item.id)}
								<option value={item.id}
									>{item.title}{item.origin ? ` · ${item.origin.language}` : ''}</option
								>
							{/each}
						</select>
					</label>
					{#if annotation.articleId}
						{@const target = items.articles.find((item) => item.id === annotation?.articleId)}
						{#if target}
							{#if !readable(target, annotation.origin?.language ?? language)}
								<p class="studio-hint">The reader hides this article in the selected language.</p>
							{/if}
							<button
								type="button"
								class="studio-button"
								onclick={() => {
									if (article?.id === target.id) openLibrary('Articles');
									else beforeReplace('Articles', () => editArticle(target.id));
								}}><Article aria-hidden="true" /> Edit linked article</button
							>
						{/if}
					{:else if !items.articles.length}
						<button
							type="button"
							class="studio-button"
							onclick={() => {
								if (article) openLibrary('Articles');
								else editArticle('');
							}}
							><Article aria-hidden="true" />
							{article ? 'Continue article' : 'Create an article'}</button
						>
						<p class="studio-hint">Apply the article, then return to this annotation to link it.</p>
					{/if}
					<label class="flex items-center gap-2">
						<input
							type="checkbox"
							checked={annotation.visible !== false}
							onchange={(e: InputEvent) => {
								if (annotation) annotation.visible = e.currentTarget.checked;
							}}
						/>
						Show by default when there is no tag filter
					</label>
					<TourAttachments
						label="Annotation media"
						ids={annotation.mediaIds ?? []}
						media={mediaById}
						{mediaName}
						{busy}
						onchange={(ids) => {
							if (annotation) annotation.mediaIds = ids;
						}}
						onfile={(event) => {
							if (annotation)
								localFile(event, undefined, { tab: 'Annotations', id: annotation.id });
						}}
					/>
					{#snippet placement()}
						{#if annotation}
							<div class="placement studio-form">
								{#if annotation.anchor}
									<label class="studio-field">
										<span>Model to annotate</span>
										<select
											value={annotation.anchor.instanceId}
											onchange={(e: SelectEvent) => {
												cancelPick();
												if (annotation?.anchor) {
													annotation.anchor.instanceId = e.currentTarget.value;
													positioned = false;
													previewing = false;
												}
											}}
										>
											{#each instances as item (item.id)}<option value={item.id}
													>{item.label}</option
												>{/each}
										</select>
									</label>
								{:else}
									<p class="studio-hint">
										The source annotation is readable but has no matching Studio position.
									</p>
								{/if}
								{#if onpick && instances.length}
									<button
										type="button"
										class="studio-button"
										aria-pressed={!!pending}
										onclick={() => {
											if (pending) cancelPick();
											else if (annotation) {
												pending = {
													id: crypto.randomUUID(),
													instanceId: annotation.anchor?.instanceId
												};
												onpick?.(pending);
											}
										}}
										><Crosshair aria-hidden="true" />{pending
											? 'Cancel surface pick'
											: positioned
												? 'Move pin on model'
												: 'Choose point on model'}</button
									>
									{#if pending}<p class="studio-hint" role="status">
											Select a point on the visible surface in the 3D view.
										</p>{/if}
								{/if}
								{#if annotation.anchor}
									{@const anchor = annotation.anchor}
									{#if !pending}
										<p class="studio-hint">
											{positioned
												? 'Use Edit anchors on the stage to see pins hidden by this step’s filters.'
												: 'Pick a point on the model or enter source coordinates before applying.'}
										</p>
									{/if}
									<details class="studio-form">
										<summary class="studio-glyph-summary"
											><Sliders aria-hidden="true" /><span>Source coordinates</span></summary
										>
										<div class="grid grid-cols-3 gap-2">
											{#each axes as axis, index (axis)}
												<label class="studio-field"
													><span>{axis}</span><input
														type="number"
														step="any"
														min="-1000000000000"
														max="1000000000000"
														bind:value={anchor.localPoint[index]}
														oninput={() => {
															cancelPick();
															positioned = true;
															previewing = true;
														}}
														{@attach scrubDraft(0.01)}
														required
													/></label
												>
											{/each}
										</div>
										{#if !positioned}
											<button
												type="button"
												class="studio-button"
												onclick={() => {
													cancelPick();
													positioned = true;
													previewing = true;
												}}>Use these coordinates</button
											>
										{/if}
									</details>
								{/if}
							</div>
						{/if}
					{/snippet}
					{#if annotation.marker}
						{@const marker = annotation.marker}
						<fieldset class="studio-group">
							<legend class="text-sm">Source marker</legend>
							<label class="studio-field">
								<span>Style</span>
								<select bind:value={marker.style} onchange={() => (previewing = true)}>
									<option value="Standard">Standard stem</option>
									<option value="Extended">Extended stem</option>
									<option value="Circle">Circle pin</option>
								</select>
							</label>
							<div class="studio-xyz" aria-label="Marker direction">
								{#each axes as axis, index (axis)}
									<label class="studio-field">
										<span>Direction {axis}</span>
										<input
											type="number"
											min="-1000000000000"
											max="1000000000000"
											step="any"
											bind:value={marker.direction[index]}
											oninput={() => (previewing = true)}
											{@attach scrubDraft(0.01)}
											required
										/>
									</label>
								{/each}
							</div>
							<label class="studio-field">
								<span>Stem length (source units)</span>
								<input
									type="number"
									min="0"
									max="1000000000000"
									step="any"
									bind:value={marker.scale}
									oninput={() => (previewing = true)}
									{@attach scrubDraft(0.01)}
									required
								/>
							</label>
							<label class="studio-field">
								<span>Stem offset (source units)</span>
								<input
									type="number"
									min="-1000000000000"
									max="1000000000000"
									step="any"
									bind:value={marker.offset}
									oninput={() => (previewing = true)}
									{@attach scrubDraft(0.01)}
									required
								/>
							</label>
							<p class="studio-hint">
								Studio projects an accessible marker and stem. It does not reproduce Voyager’s
								adaptive sprite geometry.
							</p>
						</fieldset>
					{/if}
					{#if annotation.viewId}
						<p class="studio-hint wrap-anywhere">Source viewpoint: {annotation.viewId}</p>
						<button
							type="button"
							class="studio-button"
							onclick={() => {
								if (annotation) annotation.viewId = undefined;
							}}>Unlink source viewpoint</button
						>
					{/if}
					{#if annotation.anchor && !positioned}
						<p class="studio-hint">Place the pin before applying this annotation.</p>
					{/if}
					<div class="studio-actions">
						<button
							type="submit"
							class="studio-button btn-primary"
							disabled={!!pending || (!!annotation.anchor && !positioned)}>Apply annotation</button
						>
						<button type="button" class="studio-button" onclick={cancelEdit}>Cancel</button>
					</div>
					{@render feedback('Annotations')}
				</form>
			{/key}
		{/if}
	{/if}

	{#if stopId}
		<details class="studio-group">
			<summary class="studio-glyph-summary">
				<BookOpen aria-hidden="true" /><span>Reading and annotations at this stop</span>
			</summary>
			{#if stop?.origin}
				<p class="studio-hint wrap-anywhere">
					Voyager source: {stop.origin.id} · {stop.origin.language}
				</p>
			{/if}
			<label class="studio-field">
				<span>Scene description</span>
				<textarea
					value={stop?.altText ?? ''}
					maxlength="2000"
					rows="2"
					onchange={(event) => updateStop({ altText: event.currentTarget.value || undefined })}
				></textarea>
			</label>
			<label class="studio-field">
				<span>Open an article at this stop</span>
				<select
					value={stop?.articleId ?? ''}
					onchange={(e: SelectEvent) =>
						updateStop({
							articleId: e.currentTarget.value || undefined,
							articleEnabled: !!e.currentTarget.value
						})}
				>
					<option value="">None</option>
					{#each items.articles as item (item.id)}<option value={item.id}>{item.title}</option
						>{/each}
				</select>
			</label>
			{#if stop?.articleId}
				<label class="flex items-center gap-2">
					<input
						type="checkbox"
						checked={stop.articleEnabled !== false}
						onchange={(e: InputEvent) => updateStop({ articleEnabled: e.currentTarget.checked })}
					/>
					Show the article on arrival
				</label>
			{/if}
			<label class="studio-field">
				<span>Article placement</span>
				<select
					value={stop?.placement ?? ''}
					onchange={(e: SelectEvent) => {
						const placement = e.currentTarget.value;
						if (!placement) updateStop({ placement: undefined });
						if (
							placement === 'centre' ||
							placement === 'left' ||
							placement === 'right' ||
							placement === 'side'
						)
							updateStop({ placement });
					}}
				>
					<option value="">Use the reader default</option>
					<option value="side">Reading shelf</option>
					<option value="left">Left panel</option>
					<option value="right">Right panel</option>
					<option value="centre">Centre overlay</option>
				</select>
			</label>
			<label class="studio-field">
				<span>Feature an annotation</span>
				<select
					value={stop?.annotationId ?? ''}
					onchange={(e: SelectEvent) =>
						updateStop({ annotationId: e.currentTarget.value || undefined })}
				>
					<option value="">None</option>
					{#each items.annotations.filter(({ origin }) => !stop?.origin || !origin || stop.origin.language === origin.language) as item (item.id)}
						<option value={item.id}>{item.title}</option>
					{/each}
				</select>
			</label>
			<label class="studio-field">
				<span>Reader controlled narration</span>
				<select
					value={stop?.narrationId ?? ''}
					onchange={(e: SelectEvent) =>
						updateStop({ narrationId: e.currentTarget.value || undefined })}
				>
					<option value="">None</option>
					{#each items.media.filter((item) => tourMediaKind(item) === 'audio') as item (item.id)}
						<option value={item.id}>{mediaName(item)}</option>
					{/each}
				</select>
			</label>
			<label class="flex items-center gap-2">
				<input
					type="checkbox"
					checked={stop?.annotationsVisible !== false}
					onchange={(e: InputEvent) => updateStop({ annotationsVisible: e.currentTarget.checked })}
				/>
				Show annotations at this stop
			</label>
			<label class="flex items-center gap-2"
				><input
					type="checkbox"
					checked={stop?.visibleTags === undefined}
					disabled={!useSceneTags && stop?.annotationsVisible === false}
					onchange={(e: InputEvent) =>
						updateStop({
							visibleTags: e.currentTarget.checked
								? undefined
								: [...(items.sceneTags?.activeTags ?? [])]
						})}
				/>
				{useSceneTags
					? 'Use scene tag defaults at this step'
					: 'Use default annotation visibility'}</label
			>
			{#if stop?.visibleTags !== undefined}
				<fieldset class="space-y-2" disabled={!useSceneTags && stop.annotationsVisible === false}>
					<legend class="text-sm"
						>{useSceneTags
							? 'Active tags at this step'
							: 'Show annotations matching these tags'}</legend
					>
					<label class="flex items-center gap-2">
						<input
							type="checkbox"
							checked={stop.showUntagged ?? !!items.sceneTags}
							disabled={stop.annotationsVisible === false}
							onchange={(e: InputEvent) => updateStop({ showUntagged: e.currentTarget.checked })}
						/>
						Include annotations without tags
					</label>
					{#each tagOptions as tag (tag)}
						<label class="flex items-center gap-2"
							><input
								type="checkbox"
								checked={stop.visibleTags.includes(tag)}
								onchange={(e: InputEvent) => {
									const previous = stop?.visibleTags ?? [];
									updateStop({
										visibleTags: e.currentTarget.checked
											? [...previous, tag]
											: previous.filter((entry) => entry !== tag)
									});
								}}
							/>
							{tag}</label
						>
					{/each}
					{#if !stop.visibleTags.length}
						<p class="studio-hint">
							{useSceneTags
								? 'No tagged models or annotations match this selection.'
								: stop.showUntagged
									? 'Only untagged annotations match.'
									: 'No annotations match.'}
						</p>
					{/if}
				</fieldset>
			{/if}
		</details>
	{/if}
	<details class="studio-group" bind:this={defaultsDisclosure}>
		<summary class="studio-glyph-summary"
			><Sliders aria-hidden="true" /><span>Library defaults and source</span></summary
		>
		{@render defaults()}
	</details>
	{@render feedback('settings')}
	<dialog
		bind:this={discard}
		aria-labelledby="discard-title"
		onclose={() => {
			const action = replace;
			replace = undefined;
			if (discard.returnValue === 'discard') action?.();
		}}
	>
		<div class="modal-body">
			<h2 id="discard-title">Discard unapplied changes?</h2>
			<p>
				Your changes to this {replacing === 'Articles'
					? 'article'
					: replacing === 'Annotations'
						? 'annotation'
						: 'media file'} have not been applied to the draft.
			</p>
			<form method="dialog" class="studio-actions">
				<button class="studio-button" value="cancel">Keep editing</button>
				<button class="studio-button" value="discard">Discard changes</button>
			</form>
		</div>
	</dialog>
	{#snippet previewButton()}
		<button
			type="button"
			class="studio-button"
			onclick={() => {
				previewOpen = true;
				preview.showModal();
			}}><Eye aria-hidden="true" /> Preview</button
		>
	{/snippet}
	<dialog
		class="content-preview"
		bind:this={preview}
		aria-labelledby="content-preview-title"
		onclose={() => (previewOpen = false)}
	>
		<div class="modal-body">
			<div class="studio-actions justify-between">
				<h2 id="content-preview-title">{tab === 'Articles' ? 'Article' : 'Annotation'} preview</h2>
				<button type="button" class="studio-button" onclick={() => preview.close()}
					>Back to editing</button
				>
			</div>
			{#if previewOpen}
				{@const content = tab === 'Articles' ? article : annotation}
				{@const lang = content?.origin?.language ?? language}
				{@const tags = parseTags(tab === 'Articles' ? articleTags : tagDraft)}
				<article {lang} class="grid min-w-0 gap-3">
					<h3>{content?.title || 'Untitled'}</h3>
					{#if tab === 'Articles' && article?.lead}<p class="whitespace-pre-wrap">
							{article.lead}
						</p>{/if}
					{#if tags.length}<p class="studio-hint">{tags.join(' · ')}</p>{/if}
					{#if tab === 'Articles' && article}
						<TourArticleBody
							{article}
							media={mediaById}
							{registry}
							full
							{resolveSourceMedia}
							language={lang}
						/>
						{#if article.sourceUnavailable}<p class="studio-hint">
								The referenced source article could not be opened in Studio.
							</p>{/if}
						{#each article.links ?? [] as link}
							{@const target = items.articles.find(({ id }) => id === link.articleId)}
							{#if target && readable(target, lang)}
								<p class="studio-hint">{link.label} → {target.title}</p>
							{/if}
						{/each}
					{:else if annotation}
						<p class="whitespace-pre-wrap">{annotation.description}</p>
						{@const linked = items.articles.find(({ id }) => id === annotation?.articleId)}
						{#if linked && readable(linked, lang)}
							<p class="studio-glyph-title"><Article aria-hidden="true" /> Read {linked.title}</p>
						{/if}
						{#each annotation.mediaIds ?? [] as id (id)}
							{@const item = mediaById.get(id)}
							{#if item}<TourArticleMedia
									media={item}
									url={registry.resolve(item)}
									{resolveSourceMedia}
									language={lang}
								/>{/if}
						{/each}
					{/if}
				</article>
			{/if}
		</div>
	</dialog>
</section>

<style>
	#tour-library-editor {
		container-type: inline-size;
		--color-base-100: var(--studio-inset);
		--color-base-200: var(--studio-raised);
		--color-base-300: var(--studio-border);
		--color-base-content: #f3f2ef;
		--color-accent: var(--studio-accent);
	}

	#tour-library-editor :global(.local-story :is(fieldset, label, select, .toolbar-group)) {
		min-inline-size: 0;
		max-inline-size: 100%;
	}

	#tour-library-editor :global(.local-story .toolbar-group) {
		flex-wrap: wrap;
	}

	.views {
		display: grid;
		grid-template-columns: 1fr 0.9fr 1.4fr;
		gap: 0.25rem;
	}

	#tour-library-editor .views .studio-button {
		flex-direction: column;
		min-inline-size: 0;
		padding: 0.5rem 0.25rem;
		font-size: 0.75rem;
	}

	.views span {
		font-family: var(--studio-mono);
	}

	.placement {
		border: 1px solid var(--studio-border);
		padding: 0.75rem;
		border-radius: 0.5rem;
		background: var(--studio-raised);
	}

	#tour-library-editor .content-preview {
		width: min(44rem, calc(100% - 2rem));
	}

	#tour-library-editor .content-preview h3 {
		font-size: 1.25rem;
	}

	@container (min-width: 24rem) {
		#tour-library-editor .views .studio-button {
			flex-direction: row;
		}
	}
</style>
