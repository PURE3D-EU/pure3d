<script lang="ts">
	import Article from '~icons/ph/article';
	import BookOpen from '~icons/ph/book-open';
	import Image from '~icons/ph/image';
	import MapPin from '~icons/ph/map-pin';
	import { onDestroy, untrack } from 'svelte';
	import StudioContentField from '../../content/StudioContentField.svelte';
	import { MAX_STUDIO_CONTENT_TEXT_LENGTH } from '../../content/studio-content';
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
	import { TOUR_MEDIA_ACCEPT, type TourMediaRegistry } from './tour-media';
	import { scrubDraft } from '../studio-fields.svelte';
	import { orderedSvxTags } from '../svx-tags';

	type PickRequest = { id: string; instanceId?: string };
	type Tab = 'Articles' | 'Media' | 'Annotations';
	type FieldEvent<T extends HTMLElement> = Event & { currentTarget: T };
	type SelectEvent = FieldEvent<HTMLSelectElement>;
	type InputEvent = FieldEvent<HTMLInputElement>;
	let {
		library,
		stopId,
		instances,
		modelTags = [],
		registry,
		onchange,
		onpreview,
		onpick
	}: {
		library?: TourLibrary;
		stopId?: string | null;
		instances: readonly { id: string; label: string }[];
		modelTags?: readonly string[];
		registry: TourMediaRegistry;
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
	let previewing = $state(false);
	let pending = $state<PickRequest | null>(null);
	let busy = $state(false);
	let destroyed = false;
	let error = $state('');
	let status = $state('');
	const empty = emptyTourLibrary();
	const items = $derived(library ?? empty);
	const stop = $derived(libraryStop(library, stopId));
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
	$effect(() => {
		const draft = tab === 'Annotations' && previewing ? annotation : null;
		const saved = draft && items.annotations.find(({ id }) => id === draft.id);
		const anchor = draft?.anchor;
		const point = anchor?.localPoint;
		const valid = point?.every((value) => Number.isFinite(value) && Math.abs(value) <= 1e12);
		if (draft && !valid) return;
		const preview: TourAnnotation | undefined =
			draft && anchor && point && valid
				? {
						...(saved || { id: draft.id, title: 'Unsaved annotation', description: '', tags: [] }),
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

	function change(next: TourLibrary, confirmation: string) {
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

	function editArticle(id: string) {
		const item = items.articles.find((entry) => entry.id === id);
		article = item
			? { ...item, mediaIds: [...item.mediaIds], links: item.links?.map((link) => ({ ...link })) }
			: { id: crypto.randomUUID(), title: '', lead: '', text: '', mediaIds: [] };
		error = '';
	}

	function moveAttachment(index: number, offset: number) {
		if (!article) return;
		const order = [...article.mediaIds];
		[order[index], order[index + offset]] = [order[index + offset], order[index]];
		article.mediaIds = order;
	}

	function mediaName(item: TourMedia) {
		return item.caption || item.file?.name || item.source?.name || 'Codex tour diagram';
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

	async function localFile(event: Event, relink?: TourMedia) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy || (relink && !relink.file)) return;
		busy = true;
		error = '';
		status = '';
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
			}
		} catch (exception) {
			if (!destroyed) message(exception);
		} finally {
			busy = false;
		}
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
					? items.stops.some((entry) => entry.stopId === stopId)
						? items.stops.map((entry) => (entry.stopId === stopId ? updated : entry))
						: [...items.stops, updated]
					: other
			},
			'Stop settings applied.'
		);
	}

	function newAnnotation() {
		const instance = instances[0];
		if (!instance) return;
		editAnnotation({
			id: crypto.randomUUID(),
			anchor: { instanceId: instance.id, localPoint: [0, 0, 0] },
			title: '',
			description: '',
			tags: []
		});
	}

	function editAnnotation(item: TourAnnotation) {
		cancelPick();
		previewing = false;
		annotation = {
			...item,
			anchor: item.anchor && { ...item.anchor, localPoint: [...item.anchor.localPoint] },
			tags: [...item.tags],
			marker: item.marker && { ...item.marker, direction: [...item.marker.direction] },
			mediaIds: item.mediaIds && [...item.mediaIds]
		};
		error = '';
		tagDraft = item.tags.join(', ');
	}

	let tagDraft = $state('');

	export function openAnnotation(id: string) {
		const item = items.annotations.find((entry) => entry.id === id);
		if (item) {
			tab = 'Annotations';
			editAnnotation(item);
		}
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
		previewing = true;
		cancelPick();
		status = 'Point selected. Apply the annotation to keep it.';
	}

	onDestroy(() => {
		destroyed = true;
		cancelPick();
		onpreview?.();
	});
</script>

<section id="tour-library-editor" class="studio-group min-w-0">
	<h3 class="studio-glyph-title"><BookOpen aria-hidden="true" /> Tour library</h3>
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
	{#if useSceneTags || tagOptions.length}
		<details class="studio-group">
			<summary>Scene tag defaults</summary>
			<form
				class="studio-group"
				aria-label="Scene tag defaults"
				onsubmit={(event) => {
					event.preventDefault();
					const data = new FormData(event.currentTarget);
					change(
						{
							...items,
							sceneTags: {
								activeTags: parseTags(String(data.get('active-tags') ?? '')),
								sortedTags: parseTags(String(data.get('tag-order') ?? '')),
								radioTags: data.has('radio-tags')
							}
						},
						'Scene tag defaults applied to this reading list.'
					);
				}}
			>
				<label class="studio-field">
					<span>Initially selected tags, separated by commas</span>
					<input name="active-tags" value={items.sceneTags?.activeTags.join(', ') ?? ''} />
				</label>
				<label class="studio-field">
					<span>Ordered tag labels, separated by commas</span>
					<input name="tag-order" value={items.sceneTags?.sortedTags.join(', ') ?? ''} />
				</label>
				<p class="studio-hint">
					Unlisted tags appear first in scene order, followed by listed tags in this order.
				</p>
				<label class="flex items-center gap-2">
					<input name="radio-tags" type="checkbox" checked={items.sceneTags?.radioTags ?? false} />
					A new choice replaces the reader’s tag selection
				</label>
				<button type="submit" class="studio-button">Apply tag defaults</button>
			</form>
		</details>
	{/if}
	{#if items.provenance}
		{@const origin = items.provenance}
		<details class="studio-group" open={!!origin.lead}>
			<summary>
				{origin.kind === 'tour' ? 'Authored Voyager tour' : 'Generated reading list'} · {origin.language}
			</summary>
			{#if origin.kind === 'tour'}
				{#if origin.sourceTourIndex !== undefined}
					<p class="studio-hint">Voyager tour {origin.sourceTourIndex + 1} in the source scene.</p>
				{/if}
				<form
					class="studio-group"
					onsubmit={(event) => {
						event.preventDefault();
						const data = new FormData(event.currentTarget);
						change(
							{
								...items,
								provenance: {
									...origin,
									lead: String(data.get('lead') ?? ''),
									tags: parseTags(String(data.get('tags') ?? ''))
								}
							},
							'Tour introduction applied to the draft.'
						);
					}}
				>
					<label class="studio-field">
						<span>Tour introduction</span>
						<textarea name="lead" rows="2" value={origin.lead ?? ''} maxlength="2000"></textarea>
					</label>
					<label class="studio-field">
						<span>Tour tags, separated by commas</span>
						<input name="tags" value={origin.tags?.join(', ') ?? ''} />
					</label>
					<button type="submit" class="studio-button">Apply tour introduction</button>
				</form>
			{/if}
		</details>
	{/if}
	<div class="studio-actions" role="group" aria-label="Library views">
		{#each tabs as item (item)}
			<button
				type="button"
				class="studio-button"
				aria-pressed={tab === item}
				onclick={() => {
					cancelPick();
					error = '';
					tab = item;
				}}
			>
				{#if item === 'Articles'}<Article aria-hidden="true" />
				{:else if item === 'Media'}<Image aria-hidden="true" />
				{:else}<MapPin aria-hidden="true" />{/if}
				{item}
			</button>
		{/each}
	</div>

	{#if tab === 'Articles'}
		<div class="studio-actions">
			<label class="studio-field">
				<span>Choose an article</span>
				<select
					value={article?.id ?? ''}
					onchange={(e: SelectEvent) => {
						if (e.currentTarget.value) editArticle(e.currentTarget.value);
						else article = null;
					}}
				>
					<option value="">None selected</option>
					{#each items.articles as item (item.id)}<option value={item.id}>{item.title}</option
						>{/each}
				</select>
			</label>
			<button
				type="button"
				class="studio-button"
				disabled={items.articles.length >= MAX_LIBRARY_ITEMS}
				onclick={() => editArticle('')}>New article</button
			>
		</div>
		{#if article}
			{#key article.id}
				<form
					class="studio-group"
					onsubmit={(e: SubmitEvent) => {
						e.preventDefault();
						if (article)
							change(
								{
									...items,
									articles: upsert(items.articles, {
										...article,
										tags: parseTags(
											String(new FormData(e.currentTarget as HTMLFormElement).get('tags') ?? '')
										)
									})
								},
								'Article applied to the draft.'
							);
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
						><span>Title</span><input bind:value={article.title} maxlength="160" required /></label
					>
					<label class="studio-field"
						><span>Lead</span><textarea bind:value={article.lead} maxlength="1000" rows="2"
						></textarea></label
					>
					<label class="studio-field">
						<span>Article tags, separated by commas</span>
						<input name="tags" value={article.tags?.join(', ') ?? ''} />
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
					<label class="studio-field">
						<span>Add related reading</span>
						<select
							value=""
							disabled={(article.links?.length ?? 0) >= MAX_ARTICLE_MEDIA}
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
							{#each items.articles.filter(({ id, origin }) => id !== article?.id && (!article?.origin || !origin || article.origin.language === origin.language)) as item (item.id)}
								<option value={item.id}>{item.title}</option>
							{/each}
						</select>
					</label>
					{#each article.links ?? [] as link, index}
						<label class="studio-field">
							<span>Related reading label</span>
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
					<label class="studio-field">
						<span>Attach after the body</span>
						<select
							value=""
							disabled={article.mediaIds.length >= MAX_ARTICLE_MEDIA}
							onchange={(e: SelectEvent) => {
								const id = e.currentTarget.value;
								if (article && id && !article.mediaIds.includes(id)) article.mediaIds.push(id);
								e.currentTarget.value = '';
							}}
						>
							<option value="">Choose media</option>
							{#each items.media.filter((item) => !article?.mediaIds.includes(item.id)) as item (item.id)}
								<option value={item.id}>{mediaName(item)}</option>
							{/each}
						</select>
					</label>
					<p class="studio-hint">Media already placed in the article will not repeat below it.</p>
					{#if !items.media.length}<p class="studio-hint">Add a file in Media first.</p>{/if}
					<ol class="space-y-2" aria-label="Article attachments">
						{#each article.mediaIds as id, index (id)}
							{@const item = items.media.find((entry) => entry.id === id)}
							{@const name = item ? mediaName(item) : 'Missing attachment'}
							<li class="studio-actions">
								<span class="wrap-anywhere">{index + 1}. {name}</span>
								<button
									type="button"
									class="studio-button"
									aria-label={`Move up: ${name}`}
									disabled={index === 0}
									onclick={() => moveAttachment(index, -1)}>Up</button
								>
								<button
									type="button"
									class="studio-button"
									aria-label={`Move down: ${name}`}
									disabled={index + 1 === article.mediaIds.length}
									onclick={() => moveAttachment(index, 1)}>Down</button
								>
								<button
									type="button"
									class="studio-button"
									aria-label={`Remove: ${name}`}
									onclick={() => {
										article?.mediaIds.splice(index, 1);
									}}>Remove</button
								>
							</li>
						{/each}
					</ol>
					<button type="submit" class="studio-button btn-primary">Apply article</button>
				</form>
			{/key}
		{:else}
			<p class="studio-hint">
				Articles can be read on their own or linked to a stop or annotation.
			</p>
		{/if}
	{:else if tab === 'Media'}
		<p class="studio-hint">
			Choose files you have permission to use. Only the file reference and its details are saved.
			Relink the original file after reloading.
		</p>
		<label class="studio-field">
			<span>Add local media</span>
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
						media = selected ? { ...selected } : null;
						error = '';
					}}
				>
					<option value="">None selected</option>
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
		{#if media}
			{#key media.id}
				{@const kind = tourMediaKind(media)}
				<form
					class="studio-group"
					onsubmit={(e: SubmitEvent) => {
						e.preventDefault();
						if (media)
							change(
								{ ...items, media: upsert(items.media, media) },
								'Media details applied to the draft.'
							);
					}}
				>
					<p class="font-semibold wrap-anywhere">{mediaName(media)}</p>
					{#if media.source}
						<p class="studio-hint">
							Edition media · resolved in the reader, without storing a file link.
						</p>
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
						><span>Caption</span><textarea bind:value={media.caption} maxlength="1000" rows="2"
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
							><span>Alternative text</span><input
								bind:value={media.alt}
								maxlength="500"
								required={!media.source}
							/></label
						>
					{:else}
						<label class="studio-field"
							><span
								>{kind === 'video'
									? 'Transcript or description for silent video'
									: 'Transcript'}</span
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
							><span>English WebVTT captions for video with sound</span><textarea
								bind:value={media.captions}
								maxlength={MAX_CAPTION_LENGTH}
								rows="4"
								spellcheck="false"
								required={!media.source && !media.silent}
							></textarea></label
						>
					{/if}
					<button type="submit" class="studio-button btn-primary">Apply media details</button>
				</form>
			{/key}
		{/if}
	{:else}
		<div class="studio-actions">
			<label class="studio-field">
				<span>Choose an annotation</span>
				<select
					value={annotation?.id ?? ''}
					onchange={(e: SelectEvent) => {
						if (e.currentTarget.value) openAnnotation(e.currentTarget.value);
						else {
							cancelPick();
							annotation = null;
						}
					}}
				>
					<option value="">None selected</option>
					{#each items.annotations as item (item.id)}<option value={item.id}>{item.title}</option
						>{/each}
				</select>
			</label>
			<button
				type="button"
				class="studio-button"
				disabled={!instances.length || items.annotations.length >= MAX_LIBRARY_ITEMS}
				onclick={newAnnotation}>New annotation</button
			>
		</div>
		{#if !instances.length}
			<p class="studio-hint">Add an object to the scene before placing an annotation.</p>
		{/if}
		{#if annotation}
			{#key annotation.id}
				<form
					class="studio-group"
					onsubmit={(e: SubmitEvent) => {
						e.preventDefault();
						if (!annotation) return;
						const tags = parseTags(tagDraft);
						if (
							change(
								{ ...items, annotations: upsert(items.annotations, { ...annotation, tags }) },
								'Annotation applied to the draft.'
							)
						)
							previewing = false;
					}}
				>
					{#if annotation.origin}
						<p class="studio-hint wrap-anywhere">
							Voyager annotation: {annotation.origin.id} · {annotation.origin.language}
						</p>
					{/if}
					<label class="studio-field"
						><span>Title</span><input
							bind:value={annotation.title}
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
							{#each items.articles as item (item.id)}<option value={item.id}>{item.title}</option
								>{/each}
						</select>
					</label>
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
					<label class="studio-field">
						<span>Attach annotation media</span>
						<select
							value=""
							disabled={(annotation.mediaIds?.length ?? 0) >= MAX_ARTICLE_MEDIA}
							onchange={(e: SelectEvent) => {
								const id = e.currentTarget.value;
								if (annotation && id) annotation.mediaIds = [...(annotation.mediaIds ?? []), id];
								e.currentTarget.value = '';
							}}
						>
							<option value="">Choose media</option>
							{#each items.media.filter(({ id }) => !annotation?.mediaIds?.includes(id)) as item (item.id)}
								<option value={item.id}>{mediaName(item)}</option>
							{/each}
						</select>
					</label>
					{#each annotation.mediaIds ?? [] as id (id)}
						{@const item = items.media.find((item) => item.id === id)}
						<button
							type="button"
							class="studio-button"
							onclick={() => {
								if (annotation)
									annotation.mediaIds = annotation.mediaIds?.filter((value) => value !== id);
							}}>Remove {item ? mediaName(item) : 'annotation attachment'}</button
						>
					{/each}
					{#if annotation.anchor}
						<label class="studio-field">
							<span>Object instance</span>
							<select
								value={annotation.anchor.instanceId}
								onchange={(e: SelectEvent) => {
									cancelPick();
									if (annotation?.anchor) {
										annotation.anchor.instanceId = e.currentTarget.value;
										previewing = true;
									}
								}}
							>
								{#each instances as item (item.id)}<option value={item.id}>{item.label}</option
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
									pending = { id: crypto.randomUUID(), instanceId: annotation.anchor?.instanceId };
									onpick?.(pending);
								}
							}}>{pending ? 'Cancel surface pick' : 'Choose point on object'}</button
						>
						{#if pending}<p class="studio-hint" role="status">
								Select a visible point on the chosen object, or cancel to keep its coordinates.
							</p>{/if}
					{/if}
					{#if annotation.anchor}
						{@const anchor = annotation.anchor}
						<fieldset class="space-y-2">
							<legend class="text-sm">Source coordinates</legend>
							<div class="grid grid-cols-3 gap-2">
								{#each axes as axis, index (axis)}
									<label class="studio-field"
										><span>{axis}</span><input
											type="number"
											step="any"
											min="-1000000000000"
											max="1000000000000"
											bind:value={anchor.localPoint[index]}
											oninput={() => (previewing = true)}
											{@attach scrubDraft(0.01)}
											required
										/></label
									>
								{/each}
							</div>
						</fieldset>
					{/if}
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
					<p class="studio-hint">
						Colour and position preview on the stage. Apply to keep the edit. Use Edit anchors to
						see markers hidden by this step’s filter.
					</p>
					<div class="studio-actions">
						<button type="submit" class="studio-button btn-primary" disabled={!!pending}
							>Apply annotation</button
						>
						<button
							type="button"
							class="studio-button"
							onclick={() => {
								cancelPick();
								annotation = null;
								previewing = false;
								error = '';
							}}>Cancel</button
						>
					</div>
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
	{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
	<p class="studio-hint" role="status">{status}</p>
</section>
