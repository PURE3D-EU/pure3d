import { parseAnnotationCategories } from '$lib/components/voyager/edition-content';
import { svxTagSettings } from './svx-tags';
import {
	readTourLibrary,
	type SvxLibraryProvenance,
	type TourAnnotation,
	type TourAnnotationAnchor,
	type TourArticle,
	type TourArticlePlacement,
	type TourLibrary,
	type TourMedia,
	type TourAnnotationMarker
} from './library/tour-library';

export { readSvxTransition, sampleSvxTransition, SVX_CURVES } from './svx-transition';
export type { SvxTransition, SvxCurve } from './svx-transition';
export type { SvxLibraryProvenance } from './library/tour-library';

type RecordValue = Record<string, unknown>;

export type SvxReadingInput = {
	source: RecordValue;
	setup: RecordValue;
	sceneIndex: number;
	state: ReadonlyMap<string, unknown>;
	nodes: ReadonlyArray<{
		nodeIndex: number;
		modelIndex: number;
		instanceId: string;
		path: readonly number[];
	}>;
};

export type SvxStepReading = {
	articleId?: string;
	articleEnabled?: boolean;
	annotationId?: string;
	narrationId?: string;
	placement?: 'left' | 'right' | 'centre';
	visibleTags?: string[];
	showUntagged?: boolean;
	annotationsVisible?: boolean;
	language?: string;
};

export type SvxReadingStopBinding = {
	stopId: string;
	reading: SvxStepReading;
	language?: string;
	sourceStepId?: string;
	altText?: string;
};

export type SvxArticleBody = {
	text: string;
	html?: string;
	mediaIds?: string[];
	/** References to already authorised edition article records, never URLs. */
	links?: readonly { label: string; articleId: string }[];
};
export type SvxReadingBindings = {
	steps: readonly SvxReadingStopBinding[];
	articles?: ReadonlyMap<string, SvxArticleBody>;
	media?: ReadonlyMap<string, TourMedia>;
	provenance: SvxLibraryProvenance;
	anchor: (modelIndex: number, point: unknown) => TourAnnotationAnchor['localPoint'] | null;
};

const record = (value: unknown): RecordValue =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordValue) : {};
const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const languageCodes = ['EN', 'ES', 'DE', 'NL', 'JA', 'FR', 'IT', 'HAW'];
const languageCode = (value: unknown) =>
	(typeof value === 'number' ? languageCodes[value] : text(value).toUpperCase()) || undefined;

function readerPlacement(position: unknown): Exclude<TourArticlePlacement, 'side'> {
	return position === 'Left' || position === 1
		? 'left'
		: position === 'Right' || position === 2
			? 'right'
			: 'centre';
}

export const svxArticleKey = (id: string, language: string) => `${id}\n${language.toUpperCase()}`;
export const svxMediaKey = svxArticleKey;

// Voyager treats legacy scalar text as English, not as a translation for every variant.
export function svxReadingValue(
	source: unknown,
	legacy: string,
	localised: string,
	language: string
) {
	const item = record(source);
	const code = language.toUpperCase();
	const map = record(item[localised]);
	return map[code] ?? map[code.toLowerCase()] ?? (code === 'EN' ? item[legacy] : undefined);
}

export function readSvxStepReading({ setup, sceneIndex, state }: SvxReadingInput): SvxStepReading {
	const prefix = `scenes/${sceneIndex}/setup/`;
	const setting = (component: string, key: string) =>
		state.get(`${prefix}${component}/${key}`) ?? record(setup[component])[key];
	const position = state.get(`${prefix}reader/position`);
	const annotationsVisible = setting('viewer', 'annotationsVisible') === true;
	const activeTags = state.get(`${prefix}viewer/activeTags`);
	return {
		articleId: text(setting('reader', 'articleId')) || undefined,
		articleEnabled: setting('reader', 'enabled') === true,
		annotationId: text(setting('viewer', 'activeAnnotation')) || undefined,
		placement: position === undefined ? undefined : readerPlacement(position),
		visibleTags: typeof activeTags === 'string' ? parseAnnotationCategories(activeTags) : undefined,
		showUntagged: true,
		annotationsVisible,
		// A setup language establishes the initial variant; only a recalled language changes it.
		language: languageCode(state.get(`${prefix}language/language`)),
		narrationId: text(state.get(`${prefix}audio/narrationId`)) || undefined
	};
}

export function svxReadingSources({ source, sceneIndex, nodes }: SvxReadingInput) {
	const scene = record(array(source.scenes)[sceneIndex]);
	const sceneNodes = array(source.nodes);
	const models = array(source.models);
	const metas = array(source.metas);
	const metadata = new Set<number>();
	const addMeta = (index: unknown) => {
		if (typeof index === 'number' && Number.isSafeInteger(index) && metas[index])
			metadata.add(index);
	};
	addMeta(scene.meta);
	const visited = new Set<number>();
	const pending = [...array(scene.nodes)];
	for (let cursor = 0; cursor < pending.length; cursor++) {
		const index = pending[cursor];
		if (typeof index !== 'number' || !Number.isSafeInteger(index) || visited.has(index)) continue;
		visited.add(index);
		const node = record(sceneNodes[index]);
		addMeta(node.meta);
		if (typeof node.model === 'number' && Number.isSafeInteger(node.model))
			addMeta(record(models[node.model]).meta);
		pending.push(...array(node.children));
	}
	const articles = new Map<string, RecordValue>();
	const audio = new Map<string, RecordValue>();
	for (const index of metadata) {
		const meta = record(metas[index]);
		for (const [entries, map] of [
			[meta.articles, articles],
			[meta.audio, audio]
		] as const) {
			for (const item of array(entries).map(record)) {
				const id = text(item.id);
				if (id && !map.has(id)) map.set(id, item);
			}
		}
	}
	const bound = new Map(nodes.map((node) => [node.nodeIndex, node]));
	const annotations = [...visited].flatMap((nodeIndex) => {
		const modelIndex = record(sceneNodes[nodeIndex]).model;
		if (typeof modelIndex !== 'number' || !Number.isSafeInteger(modelIndex)) return [];
		const model = record(models[modelIndex]);
		const instanceId = bound.get(nodeIndex)?.instanceId;
		return array(model.annotations).map((value, index) => ({
			model,
			modelIndex,
			nodeIndex,
			instanceId,
			index,
			value: record(value)
		}));
	});
	return { articles, audio, annotations };
}

function viewSnapshot(snapshots: RecordValue, viewId: unknown) {
	if (typeof viewId !== 'string' || !viewId || viewId === 'scene-default') return;
	const targets = array(snapshots.targets);
	const matches = array(snapshots.states)
		.map(record)
		.filter(({ id }) => id === viewId);
	if (matches.length !== 1 || !targets.length) return;
	const snapshot = matches[0];
	if (!Array.isArray(snapshot.values) || snapshot.values.length !== targets.length) return;
	return { snapshot, targets };
}

/** Recalling an annotation snapshot also activates that annotation, but does not open its article. */
export function recallSvxAnnotationView(
	input: SvxReadingInput & { state: Map<string, unknown> },
	annotationId: string
): RecordValue | undefined {
	const { annotations } = svxReadingSources(input);
	const ids = [
		...new Set(
			annotations.filter(({ value }) => value.id === annotationId).map(({ value }) => value.viewId)
		)
	];
	if (ids.length !== 1) return;
	const view = viewSnapshot(record(input.setup.snapshots), ids[0]);
	if (!view) return;
	const active = `scenes/${input.sceneIndex}/setup/viewer/activeAnnotation`;
	for (const [index, target] of view.targets.entries()) {
		if (typeof target !== 'string') continue;
		const value = target === active ? annotationId : array(view.snapshot.values)[index];
		if (value != null) input.state.set(target, value);
	}
	return view.snapshot;
}

function tuple(value: unknown, length: number): value is number[] {
	return (
		Array.isArray(value) &&
		value.length === length &&
		value.every((number) => typeof number === 'number' && Number.isFinite(number))
	);
}

function marker(
	value: RecordValue,
	point: TourAnnotationAnchor['localPoint'],
	toRaw: (point: unknown) => TourAnnotationAnchor['localPoint'] | null
): TourAnnotationMarker | undefined {
	if (!tuple(value.position, 3) || !tuple(value.direction, 3)) return;
	const norm = Math.hypot(...value.direction);
	if (!norm) return;
	const sourceNormal = value.direction;
	const tip = toRaw(value.position.map((p, index) => p + sourceNormal[index] / norm));
	if (!tip) return;
	const direction = tip.map((p, index) => p - point[index]) as typeof point;
	if (!direction.some(Boolean)) return;
	const offset = value.offset ?? 0;
	const scale = value.scale ?? 1;
	if (
		typeof offset !== 'number' ||
		typeof scale !== 'number' ||
		scale < 0 ||
		Math.abs(offset) > 1e12 ||
		scale > 1e12 ||
		!Number.isFinite(offset) ||
		!Number.isFinite(scale)
	)
		return;
	const style = value.style === 'Circle' || value.style === 'Extended' ? value.style : 'Standard';
	return { direction, offset, scale, style };
}

function colour(value: unknown) {
	if (!tuple(value, 3) && !tuple(value, 4)) return;
	if (value.slice(0, 3).some((n) => n < 0 || n > 1)) return;
	return `#${value
		.slice(0, 3)
		.map((n) =>
			Math.round(n * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;
}

function stringList(value: unknown) {
	return [
		...new Set(
			array(value)
				.map(text)
				.map((value) => value.trim())
				.filter(Boolean)
		)
	];
}

export function assembleSvxReading(
	input: SvxReadingInput,
	language: string,
	bindings: SvxReadingBindings
): TourLibrary {
	const { articles, audio, annotations } = svxReadingSources(input);
	const snapshots = record(input.setup.snapshots);
	const base = language.toUpperCase();
	const codeFor = ({ language, reading }: SvxReadingStopBinding) =>
		(reading.language ?? language ?? base).toUpperCase();
	const languages = [...new Set([base, ...bindings.steps.map(codeFor)])];
	const mediaById = new Map<string, TourMedia>();
	for (const medium of bindings.media?.values() ?? []) mediaById.set(medium.id, medium);
	const usedMedia = new Set<string>();
	const useMedia = (id?: string) => {
		if (!id || !mediaById.has(id)) return;
		usedMedia.add(id);
		return id;
	};
	const forUri = (uri: unknown, language: string) =>
		typeof uri === 'string' && uri ? bindings.media?.get(svxMediaKey(uri, language)) : undefined;
	const audioFor = (id: unknown, language: string) => {
		const clip = audio.get(text(id));
		const medium = forUri(svxReadingValue(clip, 'uri', 'uris', language), language);
		return medium && medium.source?.kind === 'audio' ? useMedia(medium.id) : undefined;
	};
	const nativeArticles: TourArticle[] = [];
	const nativeAnnotations: TourAnnotation[] = [];
	const articleIds = new Map<string, string>();
	const annotationIds = new Map<string, string>();
	for (const [languageIndex, code] of languages.entries()) {
		const local = (value: unknown, legacy: string, plural: string) =>
			text(svxReadingValue(value, legacy, plural, code));
		for (const [rawId, value] of articles) {
			const key = svxArticleKey(rawId, code);
			const body = bindings.articles?.get(key);
			const title = local(value, 'title', 'titles');
			const lead = local(value, 'lead', 'leads');
			const uri = local(value, 'uri', 'uris');
			if (!body && !title && !lead && !uri) continue;
			const id = `svx-article-${nativeArticles.length + 1}`;
			const attachment = forUri(uri, code)?.id;
			articleIds.set(key, id);
			nativeArticles.push({
				id,
				title: title || `Article ${nativeArticles.length + 1}`,
				lead,
				text: body?.text ?? '',
				html: body?.html,
				mediaIds: [
					...new Set([...(body?.mediaIds ?? []), attachment].flatMap((id) => useMedia(id) ?? []))
				],
				tags: stringList(svxReadingValue(value, 'tags', 'taglist', code)),
				...(uri && !body && !attachment ? { sourceUnavailable: true as const } : {}),
				origin: { id: rawId, language: code }
			});
		}
		for (const { value, modelIndex, instanceId, index, nodeIndex } of annotations) {
			const rawId = text(value.id);
			const toRaw = (point: unknown) => bindings.anchor(modelIndex, point);
			const point = instanceId ? toRaw(value.position) : null;
			if (!rawId) continue;
			const id = `svx-annotation-${nodeIndex}-${index}-${languageIndex}`;
			const key = svxArticleKey(rawId, code);
			if (!annotationIds.has(key)) annotationIds.set(key, id);
			const image = forUri(value.imageUri, code);
			const narration = audioFor(value.audioId, code);
			const viewId = viewSnapshot(snapshots, value.viewId) ? text(value.viewId) : undefined;
			nativeAnnotations.push({
				id,
				anchor: instanceId && point ? { instanceId, localPoint: point } : undefined,
				title: local(value, 'title', 'titles') || `Annotation ${index + 1}`,
				description: local(value, 'lead', 'leads'),
				label: text(value.marker) || undefined,
				colour: colour(value.color ?? [0, 0.61, 0.87]),
				tags: stringList(svxReadingValue(value, 'tags', 'taglist', code)),
				visible: value.visible !== false,
				marker: point ? marker(value, point, toRaw) : undefined,
				viewId,
				articleId: articleIds.get(svxArticleKey(text(value.articleId), code)),
				mediaIds: [...new Set([useMedia(image?.id), narration].filter((id) => id !== undefined))],
				origin: { id: rawId, language: code }
			});
		}
	}
	for (const article of nativeArticles) {
		const { id, language } = article.origin!;
		const links = bindings.articles?.get(svxArticleKey(id, language))?.links;
		if (!links?.length) continue;
		article.links = links.flatMap((link) => {
			const articleId = articleIds.get(svxArticleKey(link.articleId, language));
			return articleId && link.label ? [{ label: link.label, articleId }] : [];
		});
	}
	const stops = bindings.steps.map((binding) => {
		const { stopId, reading, sourceStepId, altText } = binding;
		const { articleId, annotationId, narrationId, language: _language, ...settings } = reading;
		const code = codeFor(binding);
		return {
			stopId,
			...settings,
			articleId: articleIds.get(svxArticleKey(articleId ?? '', code)),
			annotationId: annotationIds.get(svxArticleKey(annotationId ?? '', code)),
			narrationId: audioFor(narrationId, code),
			origin: { id: sourceStepId ?? stopId, language: code },
			altText
		};
	});
	const sceneNarrationId = audioFor(record(input.setup.audio).narrationId, base);
	return readTourLibrary(
		{
			provenance: bindings.provenance,
			sceneTags: svxTagSettings(input.setup.viewer),
			sceneNarrationId,
			articlePlacement: readerPlacement(record(input.setup.reader).position),
			articles: nativeArticles,
			annotations: nativeAnnotations,
			media: [...usedMedia].map((id) => mediaById.get(id)!),
			stops
		},
		{
			instanceIds: input.nodes.map(({ instanceId }) => instanceId),
			stopIds: bindings.steps.map(({ stopId }) => stopId)
		}
	);
}
