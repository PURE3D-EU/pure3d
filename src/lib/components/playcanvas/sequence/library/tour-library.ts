import {
	MAX_STUDIO_CONTENT_HTML_LENGTH,
	MAX_STUDIO_CONTENT_TEXT_LENGTH
} from '../../content/studio-content';
import {
	hasStudioArticlePrivateTransport,
	serialiseStudioArticle,
	studioArticleParts
} from '../../content/studio-article';
import { readSvxTagList, readSvxTagSettings, type SvxTagSettings } from '../svx-tags';

export const MAX_LIBRARY_ITEMS = 100;
export const MAX_ARTICLE_MEDIA = 24;
export const MAX_ANNOTATION_TAGS = 12;
export const MAX_MEDIA_BYTES = 64 * 1024 * 1024;
export const MAX_CAPTION_LENGTH = 32_000;

export const TOUR_MEDIA_TYPES = {
	'image/jpeg': 'image',
	'image/png': 'image',
	'image/webp': 'image',
	'image/gif': 'image',
	'image/avif': 'image',
	'audio/mpeg': 'audio',
	'audio/wav': 'audio',
	'video/mp4': 'video',
	'video/webm': 'video'
} as const;
export type TourMediaType = keyof typeof TOUR_MEDIA_TYPES;
export type TourMediaKind = (typeof TOUR_MEDIA_TYPES)[TourMediaType];
export type TourMediaFile = { name: string; mime: TourMediaType; size: number; sha256: string };
export type TourSourceMedia = { assetId: string; kind: TourMediaKind; name: string };
export type TourContentOrigin = { id: string; language: string };
export type SvxLibraryProvenance = {
	kind: 'tour' | 'annotations' | 'articles';
	language: string;
	sourceTourIndex?: number;
	lead?: string;
	tags?: string[];
};
export type TourMedia = {
	id: string;
	caption: string;
	credit: string;
	alt: string;
	transcript: string;
	/** English WebVTT text, not a URL. Materialised only in the reader session. */
	captions?: string;
	/** Allows a video with no meaningful audio to omit synchronous captions. */
	silent?: true;
} & (
	| { file: TourMediaFile; builtin?: never; source?: never }
	| { builtin: 'codex-tour-overview'; file?: never; source?: never }
	| { source: TourSourceMedia; file?: never; builtin?: never }
);
export type TourArticle = {
	id: string;
	title: string;
	lead: string;
	text: string;
	html?: string;
	/** Legacy attachments below the body; WYSIWYG media uses validated references, not URLs. */
	mediaIds: string[];
	tags?: string[];
	links?: { label: string; articleId: string }[];
	sourceUnavailable?: true;
	origin?: TourContentOrigin;
};
export type TourAnnotationAnchor = {
	instanceId: string;
	/** Raw source-root coordinates before calibration, source correction and placement. */
	localPoint: [number, number, number];
};
export type TourAnnotationMarker = {
	style: 'Standard' | 'Extended' | 'Circle';
	/** Raw source-root displacement in one authored model unit along the marker direction. */
	direction: TourAnnotationAnchor['localPoint'];
	scale: number;
	offset: number;
};
export type TourAnnotation = {
	id: string;
	/** Imported reading may survive without a matching, positionable mesh. */
	anchor?: TourAnnotationAnchor;
	title: string;
	description: string;
	label?: string;
	colour?: string;
	tags: string[];
	articleId?: string;
	mediaIds?: string[];
	visible?: boolean;
	origin?: TourContentOrigin;
	viewId?: string;
	marker?: TourAnnotationMarker;
};
export type TourLibraryStop = {
	stopId: string;
	articleId?: string;
	articleEnabled?: boolean;
	annotationId?: string;
	narrationId?: string;
	placement?: TourArticlePlacement;
	/** Absent uses initial visibility; otherwise match an exact tag, optionally keeping untagged pins. */
	visibleTags?: string[];
	showUntagged?: boolean;
	annotationsVisible?: boolean;
	origin?: TourContentOrigin;
	altText?: string;
};
export type TourArticlePlacement = 'side' | 'left' | 'right' | 'centre';
export type TourLibrary = {
	articles: TourArticle[];
	media: TourMedia[];
	annotations: TourAnnotation[];
	stops: TourLibraryStop[];
	provenance?: SvxLibraryProvenance;
	sceneTags?: SvxTagSettings;
	sceneNarrationId?: string;
	articlePlacement?: TourArticlePlacement;
};
export type TourLibraryReferences = {
	instanceIds: Iterable<string>;
	stopIds: Iterable<string>;
};

export function emptyTourLibrary(): TourLibrary {
	return { articles: [], media: [], annotations: [], stops: [] };
}

export function tourMediaKind(media: TourMedia) {
	return media.source?.kind ?? (media.file ? TOUR_MEDIA_TYPES[media.file.mime] : 'image');
}

function invalid(path: string, reason: string): never {
	throw new Error(`${path}: ${reason}.`);
}

function object(value: unknown, path: string): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value))
		invalid(path, 'expected a record');
	return value as Record<string, unknown>;
}

function text(value: unknown, max: number, path: string, required = false): string {
	if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
		invalid(path, `expected ${required ? 'non-empty ' : ''}text up to ${max} characters`);
	return value;
}

function safeSourceLabel(value: unknown, max: number, path: string, required = false) {
	const result = text(value, max, path, required);
	if (
		/(?:[\w+.-]+:)?\/\/[^\s"'<>]+|\/api\/files\/|eyJ[\w-]+\.[\w-]+\.[\w-]+|[\x00-\x08\x0b-\x1f\x7f]/i.test(
			result
		)
	)
		invalid(path, 'expected a source label without a URL, token or control character');
	return result;
}

function language(value: unknown, path: string) {
	const code = text(value, 24, path, true);
	if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(code)) invalid(path, 'expected a language code');
	return code;
}

function origin(value: unknown, path: string): TourContentOrigin | undefined {
	if (value === undefined) return;
	const record = object(value, path);
	return {
		id: safeSourceLabel(record.id, 300, `${path}.id`, true),
		language: language(record.language, `${path}.language`)
	};
}

function flag(value: unknown, path: string) {
	if (value === undefined) return;
	if (typeof value !== 'boolean') invalid(path, 'expected a boolean');
	return value;
}

function articlePlacement(value: unknown, path: string): TourArticlePlacement | undefined {
	if (value === undefined) return;
	if (value !== 'side' && value !== 'left' && value !== 'right' && value !== 'centre')
		invalid(path, 'expected reading shelf, left, right or centre');
	return value;
}

function boundedNumber(value: unknown, path: string) {
	if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e12)
		invalid(path, 'expected a finite number in the supported range');
	return value;
}

function readMarker(value: unknown, path: string): TourAnnotationMarker {
	const marker = object(value, path);
	const { style } = marker;
	if (style !== 'Standard' && style !== 'Extended' && style !== 'Circle')
		invalid(`${path}.style`, 'unknown marker style');
	const direction = point(marker.direction, `${path}.direction`);
	const scale = boundedNumber(marker.scale, `${path}.scale`);
	if (!direction.some(Boolean) || scale < 0)
		invalid(path, 'expected a direction and non-negative scale');
	return { style, direction, scale, offset: boundedNumber(marker.offset, `${path}.offset`) };
}

export function hasTourCaptions(captions: string) {
	return (
		/^(?:\uFEFF)?WEBVTT(?:[ \t][^\r\n]*)?\r?\n/.test(captions) &&
		/(?:^|\n)(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}[ \t]+-->[ \t]+(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}(?:[ \t]|\r?\n|$)/.test(
			captions
		) &&
		!/(?:^|\r?\n)(?:STYLE|REGION)(?:[ \t\r\n]|$)/.test(captions)
	);
}

function identifier(value: unknown, path: string): string {
	const id = text(value, 100, path, true);
	if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) invalid(path, 'expected a stored identifier');
	return id;
}

function list<T>(
	value: unknown,
	limit: number,
	path: string,
	read: (entry: unknown, path: string) => T
): T[] {
	if (!Array.isArray(value) || value.length > limit)
		invalid(path, `expected a list of up to ${limit} entries`);
	return Array.from(value, (entry, i) => read(entry, `${path}[${i}]`));
}

function unique(values: string[], path: string): Set<string> {
	const result = new Set(values);
	if (result.size !== values.length) invalid(path, 'duplicate entries are not allowed');
	return result;
}

function ref(value: unknown, of: Set<string>, path: string): string {
	const id = identifier(value, path);
	if (!of.has(id)) invalid(path, 'the referenced entry does not exist');
	return id;
}

function tags(value: unknown, path: string): string[] {
	const result = list(value, MAX_ANNOTATION_TAGS, path, (tag, key) => {
		const name = text(tag, 48, key, true).trim();
		if (name.includes(',')) invalid(key, 'a tag name cannot contain a comma');
		return name;
	});
	unique(result, path);
	return result;
}

function point(value: unknown, path: string): TourAnnotationAnchor['localPoint'] {
	if (!Array.isArray(value) || value.length !== 3) invalid(path, 'expected three coordinates');
	return list(value, 3, path, (coordinate, key) => {
		if (
			typeof coordinate !== 'number' ||
			!Number.isFinite(coordinate) ||
			Math.abs(coordinate) > 1e12
		)
			invalid(key, 'expected a finite coordinate in the supported range');
		return coordinate;
	}) as TourAnnotationAnchor['localPoint'];
}

export function readTourMediaFile(value: unknown, path = 'Media file'): TourMediaFile {
	const file = object(value, path);
	const name = text(file.name, 200, `${path}.name`, true);
	if (/[/\\\x00-\x1f\x7f]/.test(name)) invalid(`${path}.name`, 'expected a filename');
	if (typeof file.mime !== 'string' || !Object.hasOwn(TOUR_MEDIA_TYPES, file.mime))
		invalid(`${path}.mime`, 'unsupported media format');
	if (
		typeof file.size !== 'number' ||
		!Number.isSafeInteger(file.size) ||
		file.size < 1 ||
		file.size > MAX_MEDIA_BYTES
	)
		invalid(`${path}.size`, 'expected a file up to 64 MiB');
	const sha256 = text(file.sha256, 64, `${path}.sha256`);
	if (!/^[0-9a-f]{64}$/.test(sha256)) invalid(`${path}.sha256`, 'expected a SHA-256 digest');
	return { name, mime: file.mime as TourMediaType, size: file.size, sha256 };
}

export function readTourLibrary(value: unknown, references: TourLibraryReferences): TourLibrary {
	const library = object(value, 'library');
	const instanceIds = new Set(references.instanceIds);
	const stopIds = new Set(references.stopIds);
	const media = list<TourMedia>(
		library.media,
		MAX_LIBRARY_ITEMS,
		'library.media',
		(entry, path) => {
			const item = object(entry, path);
			const source =
				item.source !== undefined && item.builtin === undefined && item.file === undefined
					? { source: readSourceMedia(item.source, `${path}.source`) }
					: item.source !== undefined
						? invalid(path, 'multiple media sources')
						: item.builtin === undefined
							? { file: readTourMediaFile(item.file, `${path}.file`) }
							: item.builtin === 'codex-tour-overview' && item.file === undefined
								? { builtin: 'codex-tour-overview' as const }
								: invalid(path, 'unknown built-in media or multiple sources');
			const kind =
				source.source?.kind ?? (source.file ? TOUR_MEDIA_TYPES[source.file.mime] : 'image');
			const captions =
				item.captions === undefined
					? undefined
					: text(item.captions, MAX_CAPTION_LENGTH, `${path}.captions`);
			const silent = item.silent;
			if (silent !== undefined && (silent !== true || kind !== 'video'))
				invalid(`${path}.silent`, 'only video can be marked silent');
			if (
				captions &&
				((kind !== 'video' && (!source.source || kind !== 'audio')) || !hasTourCaptions(captions))
			)
				invalid(`${path}.captions`, 'expected WebVTT captions for a video');
			if (!source.source && kind === 'video' && !silent && !captions)
				invalid(`${path}.captions`, 'add WebVTT captions or mark a silent video as silent');
			return {
				id: identifier(item.id, `${path}.id`),
				...source,
				caption: text(item.caption, 1000, `${path}.caption`),
				credit: text(item.credit, 500, `${path}.credit`),
				alt: text(item.alt, 500, `${path}.alt`, !source.source && kind === 'image'),
				transcript: text(
					item.transcript,
					MAX_STUDIO_CONTENT_TEXT_LENGTH,
					`${path}.transcript`,
					!source.source && kind !== 'image'
				),
				...(captions ? { captions } : {}),
				...(silent ? { silent } : {})
			};
		}
	);
	const mediaIds = unique(
		media.map(({ id }) => id),
		'library.media'
	);
	const attachments = (value: unknown, path: string) => {
		const ids = list(value, MAX_ARTICLE_MEDIA, path, (id, key) => ref(id, mediaIds, key));
		unique(ids, path);
		return ids;
	};
	const articles = list<TourArticle>(
		library.articles,
		MAX_LIBRARY_ITEMS,
		'library.articles',
		(entry, path) => {
			const item = object(entry, path);
			const html =
				item.html === undefined
					? undefined
					: text(item.html, MAX_STUDIO_CONTENT_HTML_LENGTH, `${path}.html`);
			const parts = html ? studioArticleParts(html) : [];
			const inline = parts.flatMap((part) => ('id' in part ? [part.id] : []));
			const legacy = attachments(item.mediaIds, `${path}.mediaIds`);
			for (const id of inline) ref(id, mediaIds, `${path}.html media`);
			if (inline.length + legacy.filter((id) => !inline.includes(id)).length > MAX_ARTICLE_MEDIA)
				invalid(path, `expected at most ${MAX_ARTICLE_MEDIA} media placements and attachments`);
			const safeHtml = serialiseStudioArticle(parts);
			if (safeHtml && safeHtml.length > MAX_STUDIO_CONTENT_HTML_LENGTH)
				invalid(`${path}.html`, 'formatted content is too long');
			const source = origin(item.origin, `${path}.origin`);
			if (item.sourceUnavailable !== undefined && (item.sourceUnavailable !== true || !source))
				invalid(`${path}.sourceUnavailable`, 'expected a referenced source article');
			const body = text(item.text, MAX_STUDIO_CONTENT_TEXT_LENGTH, `${path}.text`);
			const lead = text(item.lead, 1000, `${path}.lead`);
			if (hasStudioArticlePrivateTransport([safeHtml, body, lead].join('\n')))
				invalid(path, 'remove private file links and credentials before saving');
			return {
				id: identifier(item.id, `${path}.id`),
				title: text(item.title, 160, `${path}.title`, true),
				lead,
				text: body,
				...(safeHtml ? { html: safeHtml } : {}),
				mediaIds: legacy,
				...(item.tags === undefined ? {} : { tags: tags(item.tags, `${path}.tags`) }),
				...(item.links === undefined
					? {}
					: {
							links: list(item.links, MAX_ARTICLE_MEDIA, `${path}.links`, (value, key) => {
								const link = object(value, key);
								return {
									label: text(link.label, 500, `${key}.label`, true),
									articleId: identifier(link.articleId, `${key}.articleId`)
								};
							})
						}),
				...(item.sourceUnavailable === true ? { sourceUnavailable: true as const } : {}),
				...(source && { origin: source })
			};
		}
	);
	const articleIds = unique(
		articles.map(({ id }) => id),
		'library.articles'
	);
	for (const { id, links } of articles)
		for (const link of links ?? []) ref(link.articleId, articleIds, `Article ${id} link`);
	const annotations = list<TourAnnotation>(
		library.annotations,
		MAX_LIBRARY_ITEMS,
		'library.annotations',
		(entry, path) => {
			const item = object(entry, path);
			const anchor = item.anchor === undefined ? undefined : object(item.anchor, `${path}.anchor`);
			const colour = item.colour === undefined ? undefined : text(item.colour, 7, `${path}.colour`);
			if (colour !== undefined && !/^#[0-9a-f]{6}$/i.test(colour))
				invalid(`${path}.colour`, 'expected a six-digit hex colour');
			const label = item.label === undefined ? '' : text(item.label, 80, `${path}.label`);
			const source = origin(item.origin, `${path}.origin`);
			const visible = flag(item.visible, `${path}.visible`);
			if (!anchor && !source) invalid(`${path}.anchor`, 'a new annotation needs a model position');
			return {
				id: identifier(item.id, `${path}.id`),
				...(anchor && {
					anchor: {
						instanceId: ref(anchor.instanceId, instanceIds, `${path}.anchor.instanceId`),
						localPoint: point(anchor.localPoint, `${path}.anchor.localPoint`)
					}
				}),
				title: text(item.title, 160, `${path}.title`, true),
				description: text(item.description, 2000, `${path}.description`),
				...(label ? { label } : {}),
				...(colour ? { colour } : {}),
				tags: tags(item.tags, `${path}.tags`),
				...(source && { origin: source }),
				...(visible === undefined ? {} : { visible }),
				...(item.marker === undefined ? {} : { marker: readMarker(item.marker, `${path}.marker`) }),
				...(item.viewId === undefined
					? {}
					: { viewId: safeSourceLabel(item.viewId, 300, `${path}.viewId`, true) }),
				...(item.mediaIds === undefined
					? {}
					: { mediaIds: attachments(item.mediaIds, `${path}.mediaIds`) }),
				...(item.articleId === undefined
					? {}
					: { articleId: ref(item.articleId, articleIds, `${path}.articleId`) })
			};
		}
	);
	const annotationIds = unique(
		annotations.map(({ id }) => id),
		'library.annotations'
	);
	const stops = list<TourLibraryStop>(library.stops, 250, 'library.stops', (entry, path) => {
		const item = object(entry, path);
		const placement = articlePlacement(item.placement, `${path}.placement`);
		const source = origin(item.origin, `${path}.origin`);
		const showUntagged = flag(item.showUntagged, `${path}.showUntagged`);
		const articleEnabled = flag(item.articleEnabled, `${path}.articleEnabled`);
		const annotationsVisible = flag(item.annotationsVisible, `${path}.annotationsVisible`);
		const narrationId =
			item.narrationId === undefined
				? undefined
				: ref(item.narrationId, mediaIds, `${path}.narrationId`);
		if (narrationId && tourMediaKind(media.find(({ id }) => id === narrationId)!) !== 'audio')
			invalid(`${path}.narrationId`, 'expected an audio attachment');
		return {
			stopId: ref(item.stopId, stopIds, `${path}.stopId`),
			...(item.articleId === undefined
				? {}
				: { articleId: ref(item.articleId, articleIds, `${path}.articleId`) }),
			...(placement ? { placement } : {}),
			...(source && { origin: source }),
			...(narrationId && { narrationId }),
			...(item.annotationId === undefined
				? {}
				: { annotationId: ref(item.annotationId, annotationIds, `${path}.annotationId`) }),
			...(item.altText === undefined
				? {}
				: { altText: text(item.altText, 2000, `${path}.altText`) }),
			...(showUntagged === undefined ? {} : { showUntagged }),
			...(articleEnabled === undefined ? {} : { articleEnabled }),
			...(annotationsVisible === undefined ? {} : { annotationsVisible }),
			...(item.visibleTags === undefined
				? {}
				: { visibleTags: readSvxTagList(item.visibleTags, `${path}.visibleTags`) })
		};
	});
	unique(
		stops.map(({ stopId }) => stopId),
		'library.stops'
	);
	const provenance =
		library.provenance === undefined ? undefined : readProvenance(library.provenance);
	const sceneTags =
		library.sceneTags === undefined
			? undefined
			: readSvxTagSettings(library.sceneTags, 'library.sceneTags');
	const sceneNarrationId =
		library.sceneNarrationId === undefined
			? undefined
			: ref(library.sceneNarrationId, mediaIds, 'library.sceneNarrationId');
	if (
		sceneNarrationId &&
		tourMediaKind(media.find(({ id }) => id === sceneNarrationId)!) !== 'audio'
	)
		invalid('library.sceneNarrationId', 'expected an audio reference');
	const placement = articlePlacement(library.articlePlacement, 'library.articlePlacement');
	return {
		media,
		articles,
		annotations,
		stops,
		...(provenance && { provenance }),
		...(sceneTags && { sceneTags }),
		...(sceneNarrationId && { sceneNarrationId }),
		...(placement && { articlePlacement: placement })
	};
}

function readSourceMedia(value: unknown, path: string): TourSourceMedia {
	const item = object(value, path);
	if (item.kind !== 'image' && item.kind !== 'audio' && item.kind !== 'video')
		invalid(`${path}.kind`, 'expected an image, audio or video');
	return {
		kind: item.kind,
		assetId: identifier(item.assetId, `${path}.assetId`),
		name: safeSourceLabel(item.name, 200, `${path}.name`, true)
	};
}

function readProvenance(value: unknown): SvxLibraryProvenance {
	const path = 'library.provenance';
	const item = object(value, path);
	const { kind, sourceTourIndex } = item;
	if (kind !== 'tour' && kind !== 'annotations' && kind !== 'articles')
		invalid(`${path}.kind`, 'expected an authored tour or generated reading list');
	if (
		sourceTourIndex !== undefined &&
		(kind !== 'tour' ||
			typeof sourceTourIndex !== 'number' ||
			!Number.isSafeInteger(sourceTourIndex) ||
			sourceTourIndex < 0)
	)
		invalid(`${path}.sourceTourIndex`, 'expected an authored tour index');
	return {
		kind,
		language: language(item.language, `${path}.language`),
		...(sourceTourIndex === undefined ? {} : { sourceTourIndex }),
		...(item.lead === undefined ? {} : { lead: text(item.lead, 2000, `${path}.lead`) }),
		...(item.tags === undefined ? {} : { tags: tags(item.tags, `${path}.tags`) })
	};
}

export function libraryStop(library: TourLibrary | undefined, stopId?: string | null) {
	return library?.stops.find((stop) => stop.stopId === stopId);
}

export function activeTourTags(
	library: TourLibrary | undefined,
	stopId?: string | null,
	override?: readonly string[]
) {
	return override ?? libraryStop(library, stopId)?.visibleTags ?? library?.sceneTags?.activeTags;
}

export function visibleTourAnnotations(
	library: TourLibrary | undefined,
	stopId?: string | null,
	override?: readonly string[]
) {
	const stop = libraryStop(library, stopId);
	if (stop?.annotationsVisible === false) return [];
	const visible = activeTourTags(library, stopId, override);
	const language = stop?.origin?.language ?? library?.provenance?.language;
	const untagged = stop?.showUntagged ?? !!library?.sceneTags;
	return (library?.annotations ?? []).filter(
		(annotation) =>
			(!language || !annotation.origin || annotation.origin.language === language) &&
			((override === undefined &&
				library?.provenance?.kind === 'annotations' &&
				annotation.id === stop?.annotationId) ||
				(visible
					? (untagged && !annotation.tags.length) ||
						annotation.tags.some((tag) => visible.includes(tag))
					: annotation.visible !== false))
	);
}

export function annotationMarkers(
	library: TourLibrary | undefined,
	stopId?: string | null,
	override?: readonly string[],
	editAnchors = false
) {
	return (
		editAnchors ? (library?.annotations ?? []) : visibleTourAnnotations(library, stopId, override)
	).flatMap((annotation) =>
		annotation.anchor
			? [
					{
						id: annotation.id,
						label: annotation.label || annotation.title,
						colour: annotation.colour,
						instanceId: annotation.anchor.instanceId,
						point: annotation.anchor.localPoint,
						stem: annotationStem(annotation)
					}
				]
			: []
	);
}

function annotationStem({ anchor, marker }: TourAnnotation) {
	if (!anchor || !marker || marker.style === 'Circle' || !marker.scale) return;
	const at = (distance: number) =>
		anchor.localPoint.map(
			(value, axis) => value + distance * marker.direction[axis]
		) as TourAnnotationAnchor['localPoint'];
	const from = at(marker.offset);
	const to = at(marker.offset + marker.scale);
	return [...from, ...to].every((n) => Math.abs(n) <= 1e12) ? { from, to } : undefined;
}
