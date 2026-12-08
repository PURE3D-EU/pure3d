<script lang="ts">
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

	type PickRequest = { id: string; instanceId?: string };
	type Tab = 'Articles' | 'Media' | 'Annotations';
	type FieldEvent<T extends HTMLElement> = Event & { currentTarget: T };
	type SelectEvent = FieldEvent<HTMLSelectElement>;
	type InputEvent = FieldEvent<HTMLInputElement>;
	let {
		library,
		stopId,
		instances,
		registry,
		onchange,
		onpreview,
		onpick
	}: {
		library?: TourLibrary;
		stopId?: string | null;
		instances: readonly { id: string; label: string }[];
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
		[
			...new Set([...items.annotations.flatMap(({ tags }) => tags), ...(stop?.visibleTags ?? [])])
		].sort((a, b) => a.localeCompare(b, 'en-GB'))
	);
	$effect(() => {
		const draft = tab === 'Annotations' && previewing ? annotation : null;
		const saved = draft && items.annotations.find(({ id }) => id === draft.id);
		const point = draft?.anchor.localPoint;
		const valid = point?.every((value) => Number.isFinite(value) && Math.abs(value) <= 1e12);
		if (draft && !valid) return;
		const preview =
			draft && point && valid
				? {
						...(saved || { id: draft.id, title: 'Unsaved annotation', description: '', tags: [] }),
						anchor: { instanceId: draft.anchor.instanceId, localPoint: [...point] as typeof point },
						colour: draft.colour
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
			? { ...item, mediaIds: [...item.mediaIds] }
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
		return item.file?.name ?? 'Codex tour diagram';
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
				stops:
					updated.articleId || updated.visibleTags !== undefined || updated.placement === 'centre'
						? [...other, updated]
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
			anchor: { ...item.anchor, localPoint: [...item.anchor.localPoint] },
			tags: [...item.tags]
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
	<h3>Tour library</h3>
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
				}}>{item}</button
			>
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
								{ ...items, articles: upsert(items.articles, article) },
								'Article applied to the draft.'
							);
					}}
				>
					<label class="studio-field"
						><span>Title</span><input bind:value={article.title} maxlength="160" required /></label
					>
					<label class="studio-field"
						><span>Lead</span><textarea bind:value={article.lead} maxlength="1000" rows="2"
						></textarea></label
					>
					<StudioContentField
						text={article.text}
						html={article.html}
						label="Article body"
						onchange={({ text, html }) => {
							if (article) Object.assign(article, { text, html });
						}}
					/>
					<label class="studio-field">
						<span>Insert an attachment after the body</span>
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
							>{mediaName(item)}{registry.resolve(item) ? '' : ' (needs relinking)'}</option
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
								required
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
								required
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
								required={!media.silent}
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
						const tags = [
							...new Set(
								tagDraft
									.split(',')
									.map((tag) => tag.trim())
									.filter(Boolean)
							)
						];
						if (
							change(
								{ ...items, annotations: upsert(items.annotations, { ...annotation, tags }) },
								'Annotation applied to the draft.'
							)
						) previewing = false;
					}}
				>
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
					<label class="studio-field">
						<span>Object instance</span>
						<select
							value={annotation.anchor.instanceId}
							onchange={(e: SelectEvent) => {
								cancelPick();
								if (annotation) {
									annotation.anchor.instanceId = e.currentTarget.value;
									previewing = true;
								}
							}}
						>
							{#each instances as item (item.id)}<option value={item.id}>{item.label}</option
								>{/each}
						</select>
					</label>
					{#if onpick}
						<button
							type="button"
							class="studio-button"
							aria-pressed={!!pending}
							onclick={() => {
								if (pending) cancelPick();
								else if (annotation) {
									pending = { id: crypto.randomUUID(), instanceId: annotation.anchor.instanceId };
									onpick?.(pending);
								}
							}}>{pending ? 'Cancel surface pick' : 'Choose point on object'}</button
						>
						{#if pending}<p class="studio-hint" role="status">
								Select a visible point on the chosen object, or cancel to keep its coordinates.
							</p>{/if}
					{/if}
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
										bind:value={annotation.anchor.localPoint[index]}
										oninput={() => (previewing = true)}
										{@attach scrubDraft(0.01)}
										required
									/></label
								>
							{/each}
						</div>
					</fieldset>
					<p class="studio-hint">
						Colour and position preview on the stage. Apply to keep the edit. Use Edit anchors
						to see markers hidden by this step’s filter.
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
			<summary>Article and annotations at this stop</summary>
			<label class="studio-field">
				<span>Open an article at this stop</span>
				<select
					value={stop?.articleId ?? ''}
					onchange={(e: SelectEvent) =>
						updateStop({ articleId: e.currentTarget.value || undefined })}
				>
					<option value="">None</option>
					{#each items.articles as item (item.id)}<option value={item.id}>{item.title}</option
						>{/each}
				</select>
			</label>
			<label class="studio-field">
				<span>Article placement</span>
				<select
					value={stop?.placement ?? 'side'}
					onchange={(e: SelectEvent) =>
						updateStop({ placement: e.currentTarget.value === 'centre' ? 'centre' : 'side' })}
				>
					<option value="side">Side panel</option>
					<option value="centre">Centre overlay</option>
				</select>
			</label>
			<label class="flex items-center gap-2"
				><input
					type="checkbox"
					checked={stop?.visibleTags === undefined}
					onchange={(e: InputEvent) =>
						updateStop({ visibleTags: e.currentTarget.checked ? undefined : [] })}
				/> Show all annotations</label
			>
			{#if stop?.visibleTags !== undefined}
				<fieldset class="space-y-2">
					<legend class="text-sm">Show annotations matching these tags</legend>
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
					{#if !stop.visibleTags.length}<p class="studio-hint">
							No annotations will appear at this stop.
						</p>{/if}
				</fieldset>
			{/if}
		</details>
	{/if}
	{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
	<p class="studio-hint" role="status">{status}</p>
</section>
