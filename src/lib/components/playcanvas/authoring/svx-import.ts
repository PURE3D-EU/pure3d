import { parseEditionScene } from '$lib/components/voyager/edition-scene';
import { localizedValue } from '$lib/components/voyager/edition-content';
import { MAX_TOUR_BYTES, newStop, validateTour, type Stop, type Tour } from './tour-model';
import {
	array,
	articleText,
	boundedText,
	editionUrl,
	object,
	sourceUrl,
	text,
	type ArticleText
} from './svx-import-content';
import { sourceFrame } from './svx-import-frame';

export type PublishedSvxSample = {
	id: string;
	name: string;
	edition: { root: string; document: string; collection: number; edition: number };
};
export type SvxImportCoverage = {
	summary: string;
	items: { label: string; detail: string; status: 'imported' | 'partial' | 'voyager' }[];
};
export type PublishedSvxImport = {
	tour: Tour;
	coverage: SvxImportCoverage;
	relatedTours?: { name: string; tour: Tour }[];
	sourceMedia?: { articleUrl: string; language: string; kind: 'audio' | 'video'; url: string }[];
};

const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const MAX_ARTICLE_BYTES = 512 * 1024;
const MAX_ARTICLE_REQUESTS = 128;
const MAX_TOTAL_ARTICLE_BYTES = 12 * 1024 * 1024;
const MAX_ITEMS = 2000;

/** Read-only public SVX projection. Source files remain authoritative and are never modified. */
export async function loadPublishedSvxTour(
	sample: PublishedSvxSample,
	signal: AbortSignal
): Promise<PublishedSvxImport> {
	signal.throwIfAborted();
	signal = AbortSignal.any([signal, AbortSignal.timeout(90_000)]);
	if (typeof window === 'undefined') throw new Error('Edition import requires a browser.');
	const root = sourceUrl(sample.edition.root, window.location.href);
	if (!root || root.hash) throw new Error('Use an absolute public HTTPS edition root.');
	if (!root.pathname.endsWith('/')) root.pathname += '/';
	const expected = `/project/${sample.edition.collection}/edition/${sample.edition.edition}/`;
	if (
		!Number.isSafeInteger(sample.edition.collection) ||
		sample.edition.collection < 1 ||
		!Number.isSafeInteger(sample.edition.edition) ||
		sample.edition.edition < 1 ||
		!root.pathname.endsWith(expected)
	)
		throw new Error('The edition root does not match the publication coordinates.');
	const url = editionUrl(sample.edition.document, root.href, root);
	const source = object(JSON.parse(await boundedText(url, signal, MAX_SOURCE_BYTES)));
	return projectSvxTour(source, sample, signal, { url, root });
}

/** Project an already-authorised scene. Without a public location, never follow SVX URIs. */
export async function projectSvxTour(
	source: Record<string, unknown>,
	sample: { id: string; name: string },
	signal: AbortSignal,
	publicSource?: { url: URL; root: URL },
	spatial = true
): Promise<PublishedSvxImport> {
	const scenes = array(source.scenes);
	const sceneIndex = Number.isInteger(source.scene) ? Number(source.scene) : 0;
	if (!scenes[sceneIndex]) throw new Error('The published scene index is invalid.');
	const sceneRecord = object(scenes[sceneIndex]);
	const setup = object(array(source.setups)[Number(sceneRecord.setup)]);
	const parsed = parseEditionScene(source);
	const coverage: SvxImportCoverage = { summary: '', items: [] };
	const report = (label: string, detail: string, status: 'imported' | 'partial' | 'voyager') =>
		coverage.items.push({ label, detail, status });
	const frame = sourceFrame(source, sceneIndex);
	const snapshots = object(setup.snapshots);
	const targets = array(snapshots.targets);
	const states = new Map(
		array(snapshots.states).map((value) => [text(object(value).id), object(value)])
	);
	const articleMap = new Map(parsed.articles.map((article) => [article.id, article]));
	const rawAnnotations = array(source.models).flatMap((model, modelIndex) =>
		array(object(model).annotations).map((value) => ({ value: object(value), modelIndex }))
	);
	const annotationMap = new Map<string, (typeof rawAnnotations)[number]>();
	for (const annotation of rawAnnotations)
		if (!annotationMap.has(text(annotation.value.id)))
			annotationMap.set(text(annotation.value.id), annotation);
	const count =
		parsed.annotations.length +
		parsed.articles.length +
		parsed.tours.reduce((total, tour) => total + tour.steps.length, 0);
	if (count > MAX_ITEMS || targets.length > MAX_ITEMS || parsed.languages.length > 16)
		throw new Error(
			'Edition import exceeds 2,000 content/target entries or 16 languages. Use Voyager.'
		);
	const languages = parsed.languages.length ? parsed.languages : [parsed.defaultLanguage];
	// Each language is a separate editable projection: never merge translations into invented prose.
	const orderedLanguages = [
		parsed.defaultLanguage,
		...languages.filter((language) => language !== parsed.defaultLanguage)
	];
	const safeText = (value: string) =>
		publicSource
			? value
			: value.replace(/(?:[\w+.-]+:)?\/\/[^\s"'<>]+|\/api\/files\/[^\s"'<>]+|eyJ[\w-]+\.[\w-]+\.[\w-]+/gi, '[link omitted]');
	const provenance: string[] = [
		publicSource ? `Published SVX: ${publicSource.url.href}` : 'Source: this edition’s Voyager SVX (active scene)'
	];
	const metadata = [object(source.asset), ...array(source.metas).map(object)];
	for (const [index, meta] of metadata.entries()) {
		for (const field of [
			'copyright',
			'rights',
			'licence',
			'license',
			'attribution',
			'author',
			'authors',
			'date',
			'created',
			'modified',
			'published',
			'creationDate',
			'modificationDate'
		]) {
			if (meta[field] !== undefined)
				provenance.push(
					`Source ${index === 0 ? 'asset' : `metadata ${index - 1}`} ${field}: ${safeText(JSON.stringify(meta[field]))}`
				);
		}
	}
	const citation = provenance.join('\n');
	if (citation.length > 4000)
		throw new Error('Source attribution exceeds the native citation limit. Use Voyager.');
	const local = (value: unknown, singular: string, plural: string, language: string) =>
		localizedValue(value, singular, plural, language);
	const articles = new Map<string, ArticleText>();
	const sourceMedia: NonNullable<PublishedSvxImport['sourceMedia']> = [];
	const failures = new Set<string>();
	let requests = 0;
	let articleBytes = 0;
	let articleBudget = MAX_TOTAL_ARTICLE_BYTES;
	let cameras = 0;
	let anchors = 0;
	let exposures = 0;
	let sourceSteps = 0;
	const requestArticle = async (id: string, language: string): Promise<ArticleText> => {
		const article = articleMap.get(id);
		if (!article) return { story: '', image: '', alt: '', notices: [] };
		if (!publicSource)
			return {
				story: local(article, 'lead', 'leads', language),
				image: '',
				alt: '',
				notices: ['Original article and media remain in Voyager.']
			};
		const { root } = publicSource;
		const uri = local(article, 'uri', 'uris', language);
		if (!uri)
			return {
				story: local(article, 'lead', 'leads', language),
				image: '',
				alt: '',
				notices: ['No article URI is published for this reading.']
			};
		let articleUrl: URL;
		try {
			articleUrl = editionUrl(uri, root.href, root);
		} catch {
			failures.add(`Article ${id}: URL outside the edition or unsafe.`);
			return {
				story: local(article, 'lead', 'leads', language),
				image: '',
				alt: '',
				notices: ['Article remains in Voyager; unsafe source URL was not fetched.']
			};
		}
		const cacheKey = `${articleUrl.href}\n${language}`;
		const cached = articles.get(cacheKey);
		if (cached) return cached;
		let result: ArticleText;
		try {
			if (requests >= MAX_ARTICLE_REQUESTS || articleBudget <= 0)
				throw new Error('The bounded article request/byte budget was reached.');
			requests++;
			// Reserve the full request allowance, including failed/oversized responses.
			const allowance = Math.min(MAX_ARTICLE_BYTES, articleBudget);
			articleBudget -= allowance;
			const html = await boundedText(articleUrl, signal, allowance);
			const size = new TextEncoder().encode(html).byteLength;
			articleBytes += size;
			articleBudget += Math.max(0, allowance - size);
			result = articleText(html, articleUrl.href, root);
			for (const media of result.media ?? [])
				sourceMedia.push({ articleUrl: articleUrl.href, language, ...media });
			result.story = [
				local(article, 'lead', 'leads', language),
				result.story,
				`Article source: ${articleUrl.href}`
			]
				.filter(Boolean)
				.join('\n\n');
		} catch (error) {
			signal.throwIfAborted();
			const reason = error instanceof Error ? error.message : 'The article could not load.';
			failures.add(`Article ${id}: ${reason}`);
			result = {
				story: [
					local(article, 'lead', 'leads', language),
					`Article source (not imported): ${articleUrl.href}`
				]
					.filter(Boolean)
					.join('\n\n'),
				image: '',
				alt: '',
				notices: [reason]
			};
		}
		articles.set(cacheKey, result);
		return result;
	};
	const projection: { name: string; tour: Tour }[] = [];
	const addTour = (name: string, stops: Stop[]) => {
		// Native drafts permit 50 stops / 2 MB. Split, do not silently discard the remainder.
		const parts: Stop[][] = [];
		let part: Stop[] = [];
		let size = 4096;
		for (const stop of stops) {
			const bytes = new TextEncoder().encode(JSON.stringify(stop)).byteLength + 1;
			if (part.length && (part.length >= 50 || size + bytes > MAX_TOUR_BYTES)) {
				parts.push(part);
				part = [];
				size = 4096;
			}
			part.push(stop);
			size += bytes;
		}
		if (part.length) parts.push(part);
		for (const [index, entries] of parts.entries()) {
			const title = safeText(parts.length > 1 ? `${name} · part ${index + 1}` : name);
			projection.push({
				name: title,
				tour: validateTour({ version: 1, assetId: sample.id, title, stops: entries }, sample.id)
			});
		}
	};
	const initialState = () => {
		const state = new Map<string, unknown>();
		const prefix = `scenes/${sceneIndex}/setup/`;
		for (const component of ['reader', 'viewer', 'language'])
			for (const [key, value] of Object.entries(object(setup[component])))
				state.set(`${prefix}${component}/${key}`, value);
		return state;
	};
	const recall = (state: Map<string, unknown>, id: string) => {
		const snapshot = states.get(id);
		array(snapshot?.values).forEach((value, index) => {
			if (value != null && typeof targets[index] === 'string')
				state.set(targets[index] as string, value);
		});
		return snapshot;
	};
	const makeStops = async (
		key: string,
		title: string,
		language: string,
		state: Map<string, unknown> | null,
		articleId = '',
		annotationId = '',
		lead = ''
	): Promise<Stop[]> => {
		signal.throwIfAborted();
		const annotation = annotationMap.get(annotationId);
		const article = await requestArticle(articleId, language);
		const annotationLead = annotation ? local(annotation.value, 'lead', 'leads', language) : '';
		const imageUri = text(annotation?.value.imageUri);
		let annotationImage = '';
		if (imageUri && publicSource) {
			try {
				annotationImage = editionUrl(imageUri, publicSource.root.href, publicSource.root).href;
			} catch {
				failures.add(`Annotation ${annotationId}: unsafe or out-of-edition image omitted.`);
			}
		}
		const annotationAlt = annotation
			? local(annotation.value, 'imageAlt', 'imageAltText', language)
			: '';
		const annotationCredit = annotation
			? local(annotation.value, 'imageCredit', 'imageCredit', language)
			: '';
		const story = safeText([
			lead,
			annotationLead,
			annotationImage ? `Annotation image: ${annotationImage}` : '',
			annotationCredit ? `Source image credit: ${annotationCredit}` : '',
			text(annotation?.value.audioId)
				? `Source annotation audio reference: ${text(annotation?.value.audioId)} (playback remains in Voyager)`
				: '',
			article.story,
			...article.notices.map((notice) => `Import note: ${notice}`)
		]
			.filter(Boolean)
			.join('\n\n'));
		// Keep every character of long articles, with clearly named continuation stops.
		const pieces: string[] = [];
		for (let start = 0; start < story.length; ) {
			let end = Math.min(start + 20000, story.length);
			if (end < story.length && /[\uD800-\uDBFF]/.test(story[end - 1])) end--;
			pieces.push(story.slice(start, end));
			start = end;
		}
		if (!pieces.length) pieces.push('');
		return pieces.map((piece, index) => {
			const stop = newStop(1);
			stop.id = `svx-${key}-${language}-${index}`;
			stop.title = safeText(index ? `${title} · continued ${index + 1}` : title);
			stop.story = piece;
			stop.source = publicSource?.url.href ?? '';
			stop.citation = safeText(`${citation}\nSource item: ${key} [${language}]${annotationId ? `\nAnnotation ID: ${annotationId}` : ''}${articleId ? `\nArticle ID: ${articleId}` : ''}`);
			stop.image = index ? '' : annotationImage && annotationAlt ? annotationImage : article.image;
			stop.alt = index ? '' : annotationImage && annotationAlt ? annotationAlt : article.alt;
			stop.label = annotation ? safeText(local(annotation.value, 'title', 'titles', language)) : '';
			stop.anchor =
				spatial && annotation?.modelIndex === frame.modelIndex
					? frame.anchor(annotation.value.position)
					: null;
			stop.camera = spatial && state ? frame.camera(state, setup) : null;
			if (stop.camera) cameras++;
			if (stop.anchor) anchors++;
			const exposure = state?.get(`scenes/${sceneIndex}/setup/viewer/exposure`);
			if (
				typeof exposure === 'number' &&
				Number.isFinite(exposure) &&
				exposure >= 0.1 &&
				exposure <= 3
			) {
				stop.light.exposure = exposure;
				exposures++;
			}
			return stop;
		});
	};
	for (const language of orderedLanguages) {
		for (const tour of parsed.tours) {
			const stops: Stop[] = [];
			const state = initialState();
			for (const step of tour.steps) {
				const snapshot = recall(state, step.id);
				const prefix = `scenes/${sceneIndex}/setup/`;
				const activeAnnotation =
					state.get(`${prefix}viewer/annotationsVisible`) === false
						? ''
						: text(state.get(`${prefix}viewer/activeAnnotation`));
				const name = local(step, 'title', 'titles', language) || step.title;
				const imported = await makeStops(
					`t${tour.sourceIndex}-s${step.id}`,
					name,
					language,
					state,
					step.articleId || '',
					activeAnnotation,
					stops.length ? '' : local(array(setup.tours)[tour.sourceIndex], 'lead', 'leads', language)
				);
				for (const stop of imported) stop.transition = snapshot?.duration === 0 ? 'cut' : 'glide';
				stops.push(...imported);
				sourceSteps++;
			}
			addTour(`${local(tour, 'title', 'titles', language) || tour.title} [${language}]`, stops);
		}
		const annotationStops: Stop[] = [];
		for (const [index, annotation] of parsed.annotations.entries()) {
			const state = initialState();
			const raw = annotationMap.get(annotation.id);
			recall(state, text(raw?.value.viewId));
			annotationStops.push(
				...(await makeStops(
					`a${index}-${annotation.id}`,
					local(annotation, 'title', 'titles', language) || annotation.title,
					language,
					states.has(text(raw?.value.viewId)) ? state : null,
					annotation.articleId || '',
					annotation.id
				))
			);
		}
		addTour(`All annotations · ${sample.name} [${language}]`, annotationStops);
		const articleStops: Stop[] = [];
		for (const [index, article] of parsed.articles.entries())
			articleStops.push(
				...(await makeStops(
					`r${index}-${article.id}`,
					local(article, 'title', 'titles', language) || article.title,
					language,
					null,
					article.id
				))
			);
		addTour(`All articles · ${sample.name} [${language}]`, articleStops);
	}
	signal.throwIfAborted();
	if (!projection.length)
		throw new Error('No authored tour stops, annotations or articles are available. Use Voyager.');
	if (!publicSource) {
		coverage.summary = `Projected ${projection.length} reading lists. ${cameras} orbit views and ${anchors} anchors could be mapped to the native model frame.`;
		return { tour: projection[0].tour, coverage, relatedTours: projection.slice(1) };
	}
	report(
		'Authored reading order',
		`${parsed.tours.length} tours, ${sourceSteps} language-specific source steps. Null snapshot values inherit preceding state within each tour; each tour starts from the published setup.`,
		'imported'
	);
	report(
		'Complete reading lists',
		`${parsed.annotations.length} annotations and ${parsed.articles.length} articles retained separately, including items not linked to any tour. Native parts contain at most 50 stops; long text continues in additional stops. ${projection.length} selectable projections.`,
		'imported'
	);
	report(
		'Languages',
		`${orderedLanguages.join(', ')} retained as separate lists. Missing translations use the existing Voyager language fallback; authored snapshot language changes are not replayed.`,
		'partial'
	);
	report(
		'Spatial frames',
		`${anchors} native label anchors; ${cameras} camera aims. ${frame.valid ? 'Single-model SVX model/node transforms and verified mm/cm/m unit conversions inverted into the untransformed first Web3D GLB frame.' : 'Ambiguous/multiple model, malformed transform or unsupported units: no positions guessed.'} Annotation style, direction and scale remain in Voyager.`,
		frame.valid ? 'partial' : 'voyager'
	);
	report(
		'Camera projection',
		'Orbit perspective camera position and aim only. Native fixed FOV, up vector, clipping and animation timing/easing do not reproduce the authored projection; rolled, orthographic and non-orbit cameras remain in Voyager. No camera is inferred from story text.',
		'partial'
	);
	report(
		'Lighting',
		`${exposures} source exposure values retained numerically. Native key/ambient defaults are preview lighting, not imported source lights. Multi-light rigs, colours, shadows, tone mapping, environments and camera-follow lighting remain in Voyager; exposure appearance is not guaranteed equivalent.`,
		'partial'
	);
	report(
		'Articles and media',
		`Sanitised plain text, captions, table cell separators and safe HTTPS link/media references retained. At most the first image with authored alternative text becomes a native illustration; other media remain textual references. Audio is not assigned a fabricated transcript. Article layout, embeds, mathematics and formatting require the original reading. ${requests} requests, ${articleBytes} decoded UTF-8 bytes.`,
		'partial'
	);
	for (const failure of failures) report('Source reading unavailable', failure, 'voyager');
	report(
		'Provenance and dates',
		`${citation}\nSource dates are retained only when explicitly supplied. No historical period, place, geolocation, solar date, new licence or scholarly claim is inferred. Generator copyright is not a model reuse licence.`,
		'imported'
	);
	report(
		'Scope and safety',
		`Active scene ${sceneIndex + 1} of ${scenes.length}; other scenes, unreferenced metadata, geometry/material/visibility changes, clipping, measuring tools and remaining runtime semantics stay in Voyager. Limits: 4 MiB scene; 512 KiB/article; 128 article requests; 12 MiB article text; 2,000 content/target entries; 16 languages; native 2 MB/list and field limits. Invalid native fields fail explicitly, never truncate silently. Fetches omit credentials and reject redirects and paths outside this edition.`,
		'partial'
	);
	coverage.summary = `Imported ${parsed.tours.length} authored tours plus all active-scene annotations/articles into ${projection.length} selectable native lists. This is a bounded reading projection, not Voyager parity.`;
	for (const media of sourceMedia)
		report(
			'Source media playback',
			`${media.language}: ${media.url}\nAssociated source article: ${media.articleUrl}\nNo explicitly associated transcript was imported. Kept for source playback, not assigned to a native narration stop.`,
			'partial'
		);
	return { tour: projection[0].tour, coverage, relatedTours: projection.slice(1), sourceMedia };
}
