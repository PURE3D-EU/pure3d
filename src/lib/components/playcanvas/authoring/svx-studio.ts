import { parseEditionScene } from '$lib/components/voyager/edition-scene';
import { createSequence, validateSequence, type SequenceInstance } from '../sequence/sequence-model';
import { studioArchive, type StudioArchive, type StudioReading, type StudioSvxInfo } from '../sequence/studio-document';
import { diffSequenceVisual, projectSvxVisual } from '../sequence/svx-visual';
import { projectSvxPresentation } from '../sequence/svx-presentation/presentation';
import { projectSvxAssetSelections, type SvxAssetCatalogue } from '../sequence/svx-assets/choices';
import { projectSvxActions } from '../sequence/svx-actions';
import { svxModelTags, svxTagSettings } from '../sequence/svx-tags';
import {
	assembleSvxReading,
	readSvxStepReading,
	recallSvxAnnotationView,
	svxReadingValue,
	type SvxArticleBody,
	type SvxReadingStopBinding
} from '../sequence/svx-reading';
import { readSvxTransition } from '../sequence/svx-transition';
import { array, object, omitSvxTransport, text } from './svx-import-content';
import { svxPlacement } from './svx-placement';
import { emptyTourLibrary, type TourMedia } from '../sequence/library/tour-library';

type BoundArticles = {
	articles: ReadonlyMap<string, SvxArticleBody>;
	media: ReadonlyMap<string, TourMedia>;
};

const enumText = (value: string, limit: number, fallback: string) =>
	omitSvxTransport(value).trim().slice(0, limit) || fallback;

/** Source graph, snapshots and library records are consumed, never written back. */
export function projectSvxStudio(
	source: Record<string, unknown>,
	title: string,
	instances: readonly SequenceInstance[],
	attachments: BoundArticles = { articles: new Map(), media: new Map() },
	assetCatalogue: SvxAssetCatalogue = new Map()
): { archive: StudioArchive; warnings: string[] } {
	const placement = svxPlacement(source);
	const { sceneIndex, setup } = placement;
	const setupPath = `scenes/${sceneIndex}/setup/`;
	const included = new Set(instances.map(({ id }) => id));
	const nodes = placement.modelNodes.filter(({ instanceId }) => included.has(instanceId));
	const base = { source, setup, sceneIndex, nodes, state: new Map<string, unknown>() };
	const parsed = parseEditionScene(source);
	const snapshots = object(setup.snapshots);
	const targets = array(snapshots.targets);
	const states = new Map(
		array(snapshots.states).map((snapshot) => [text(object(snapshot).id), object(snapshot)])
	);
	if (targets.length > 2000 || states.size > 2000 || parsed.languages.length > 16)
		throw new Error('The active scene exceeds Studio’s snapshot or language limits.');
	const warnings = new Set<string>();
	const metadata = object(source.asset);
	const svxInfo: StudioSvxInfo = {};
	for (const field of ['generator', 'version', 'copyright'] as const) {
		const value = omitSvxTransport(text(metadata[field])).trim();
		if (value && value.length <= 2000) svxInfo[field] = value;
		else if (value) warnings.add('A source attribution field is too long to copy safely into Studio.');
	}
	const changed = <T extends object>(before: T | undefined, after: T | undefined) => {
		if (!after) return;
		const reduced = Object.fromEntries(Object.entries(after).filter(([field, value]) =>
			JSON.stringify(value) !== JSON.stringify(before?.[field as keyof T])
		)) as T;
		return Object.keys(reduced).length ? reduced : undefined;
	};
	const visual = (state: ReadonlyMap<string, unknown>) => {
		const result = projectSvxVisual({ ...base, state });
		for (const warning of result.warnings) warnings.add(warning);
		return result;
	};
	const recall = (state: Map<string, unknown>, id: string) => {
		const snapshot = states.get(id);
		array(snapshot?.values).forEach((value, index) => {
			const target = targets[index];
			if (value != null && typeof target === 'string') state.set(target, value);
		});
		return snapshot;
	};
	const assetSelections = (state: ReadonlyMap<string, unknown>) => {
		const result = projectSvxAssetSelections({ ...base, state }, assetCatalogue);
		for (const warning of result.warnings) warnings.add(warning);
		return result.selections;
	};

	const beginning = createSequence(title);
	beginning.instances = instances.map((instance) => {
		const node = nodes.find(({ instanceId }) => instanceId === instance.id);
		const modelTags = node && svxModelTags(array(source.models)[node.modelIndex]);
		return modelTags ? { ...instance, modelTags } : instance;
	});
	const baseVisual = visual(base.state);
	beginning.visual = baseVisual.visual;
	beginning.presentation = projectSvxPresentation(base);
	beginning.assetSelections = assetSelections(base.state);
	const sourceActions = projectSvxActions(base);
	if (sourceActions.actions.length) beginning.sourceActions = sourceActions.actions;
	for (const warning of sourceActions.warnings) warnings.add(warning);
	beginning.camera = placement.camera(base.state);
	// Avoid drawing unrelated Studio editing helpers over an imported scene.
	beginning.environment.grid = false;
	beginning.environment.ground = false;
	Object.assign(beginning.environment, baseVisual.environment);
	const readings: (StudioReading & { sequence: typeof beginning })[] = [];
	const local = (record: unknown, key: string, plural: string, language: string) =>
		text(svxReadingValue(record, key, plural, language));
	const variants = [
		parsed.defaultLanguage,
		...parsed.languages.filter((language) => language !== parsed.defaultLanguage)
	];
	const annotated = new Map<string, Record<string, unknown>>();
	for (const modelIndex of new Set(placement.modelNodes.map(({ modelIndex }) => modelIndex))) {
		for (const value of array(object(array(source.models)[modelIndex]).annotations)) {
			const raw = object(value);
			const id = text(raw.id);
			if (id && !annotated.has(id)) annotated.set(id, raw);
		}
	}
	const sourceTours = array(setup.tours);
	for (const language of variants) {
		const addReading = (
			kind: Exclude<StudioReading['kind'], 'scene'>,
			name: string,
			entries: { id: string; label(language: string): string; article?: boolean; annotation?: boolean; alt?(language: string): string }[],
			tourIndex?: number
		) => {
			if (!entries.length) return;
			const sequence = createSequence(enumText(name, 200, title));
			Object.assign(sequence, {
				instances: beginning.instances,
				visual: beginning.visual,
				presentation: beginning.presentation,
				camera: beginning.camera,
				assetSelections: beginning.assetSelections,
				sourceActions: beginning.sourceActions,
				environment: beginning.environment
			});
			const steps: SvxReadingStopBinding[] = [];
			const tourState = new Map<string, unknown>();
			for (const [index, entry] of entries.entries()) {
				const state = kind === 'tour' ? tourState : new Map<string, unknown>();
				const snapshot = entry.annotation
					? recallSvxAnnotationView({ ...base, state }, entry.id)
					: entry.article ? undefined : recall(state, entry.id);
				const reading = readSvxStepReading({ ...base, state });
				// Manually opening an annotation/story differs from replaying a tour snapshot.
				if (entry.annotation) {
					reading.annotationId = entry.id;
					reading.annotationsVisible = true;
					reading.visibleTags = undefined;
				} else if (entry.article) {
					reading.articleId = entry.id;
					reading.articleEnabled = true;
					reading.annotationId = undefined;
				}
				const locale = state.has(`scenes/${sceneIndex}/setup/language/language`)
					? reading.language ?? language
					: language;
				const id = `svx-step-${index + 1}`;
				let transition;
				try {
					transition = readSvxTransition(snapshot);
				} catch {
					warnings.add('At least one snapshot had invalid duration, curve or threshold and opens without a transition.');
				}
				const camera = state.size ? placement.camera(state) : undefined;
				// A snapshot can explicitly return to the opening view. It must remain editable
				// independently of the scene, unlike a stop with no navigation state.
				const hasView =
					state.has(`${setupPath}navigation/orbit`) ||
					state.has(`${setupPath}navigation/offset`) ||
					(array(source.cameras).length === 1 && state.has('camera/0/fov'));
				const objects = Object.fromEntries(nodes.flatMap((node) => {
					if (!node.path.some((id) => [...state.keys()].some((key) => key.startsWith(`node/${id}/`))) &&
						![...state.keys()].some((key) => key.startsWith(`model/${node.modelIndex}/`))) return [];
					const current = placement.instance(node, state)?.baseline;
					const original = instances.find(({ id }) => id === node.instanceId)?.baseline;
					if (!current || !original) {
						warnings.add('A snapshot transform cannot be represented by a flat Studio model instance.');
						return [];
					}
					const model = `model/${node.modelIndex}/`;
					const material = object(array(source.models)[node.modelIndex]).material;
					const enabled = state.get(`${model}override`) ?? (material !== undefined);
					const overrides = Object.fromEntries(Object.entries(current).filter(([field, value]) => {
						if (JSON.stringify(value) !== JSON.stringify(original[field as keyof typeof original]))
							return true;
						// Retain explicit assignments (including false/zero) but not inactive material inputs.
						if (field === 'visible') return state.get(`${model}visible`) === value;
						if (field === 'opacity') return enabled === true && state.get(`${model}opacity`) === value;
						return (field !== 'scale' && state.has(`${model}${field}`)) ||
							node.path.some((id) => state.has(`node/${id}/${field}`));
					}));
					return Object.keys(overrides).length ? [[node.instanceId, overrides]] : [];
				}));
				const appearance = state.size ? visual(state) : undefined;
				const visualPatch = diffSequenceVisual(beginning.visual, appearance?.visual) ?? {};
				const frame = appearance?.visual;
				if (frame) {
					if (frame.section && state.has(`${setupPath}slicer/enabled`))
						visualPatch.section = frame.section;
					if (frame.tape && state.has(`${setupPath}tape/visible`)) visualPatch.tape = frame.tape;
					if (frame.gridOpacity !== undefined && state.has(`${setupPath}grid/opacity`))
						visualPatch.gridOpacity = frame.gridOpacity;
					if (frame.floor && state.has(`${setupPath}floor/opacity`)) visualPatch.floor = frame.floor;
					if (frame.shader && state.has(`${setupPath}viewer/shader`)) visualPatch.shader = frame.shader;
					if (frame.toneMapping !== undefined && state.has(`${setupPath}viewer/toneMapping`))
						visualPatch.toneMapping = frame.toneMapping;
					if (frame.backdrop?.edge && state.has(`${setupPath}background/color1`))
						visualPatch.backdrop = frame.backdrop;
					if (frame.lights?.some(({ id }) => {
						const light = object(array(source.nodes)[id]).light;
						return ['enabled', 'intensity', 'color'].some((key) => state.has(`light/${light}/${key}`));
					})) visualPatch.lights = frame.lights;
				}
				const choices = state.size ? assetSelections(state) : undefined;
				const modelTagOverrides = Object.fromEntries(nodes.flatMap((node) => {
					const override = state.get(`model/${node.modelIndex}/override`);
					return typeof override === 'boolean' ? [[node.instanceId, override]] : [];
				}));
				const environment = { ...appearance?.environment };
				for (const [field, path] of [
					['grid', 'grid/visible'], ['ground', 'floor/visible'],
					['background', 'background/color0'], ['exposure', 'viewer/exposure']
				] as const) {
					if (environment[field] === baseVisual.environment[field] && !state.has(setupPath + path))
						delete environment[field];
				}
				if (environment.ambient === baseVisual.environment.ambient) delete environment.ambient;
				sequence.stops.push({
					id,
					label: enumText(entry.label(locale), 200, `Step ${index + 1}`),
					time: null,
					mode: 'wait',
					transition,
					...(camera && (hasView || JSON.stringify(camera) !== JSON.stringify(beginning.camera))
						? { camera } : {}),
					...(Object.keys(objects).length ? { objects } : {}),
					visual: Object.keys(visualPatch).length ? visualPatch : undefined,
					assetSelections: changed(beginning.assetSelections, choices),
					modelTagOverrides: Object.keys(modelTagOverrides).length ? modelTagOverrides : undefined,
					...(Object.keys(environment).length ? { environment } : {})
				});
				steps.push({ stopId: id, reading, language: locale, sourceStepId: entry.id, altText: entry.alt?.(locale) });
			}
			const rawTour = tourIndex === undefined ? undefined : object(sourceTours[tourIndex]);
			sequence.library = assembleSvxReading(base, language, {
				steps,
				...attachments,
				anchor: placement.anchor,
				provenance: {
					kind, language, sourceTourIndex: tourIndex,
					lead: local(rawTour, 'lead', 'leads', language) || undefined
				}
			});
			readings.push({
				id: `svx-${kind}-${tourIndex ?? 0}-${language.toLowerCase()}`,
				kind,
				language,
				sequence: validateSequence(sequence)
			});
		};
		for (const tour of parsed.tours) {
			const raw = object(sourceTours[tour.sourceIndex]);
			if (language !== parsed.defaultLanguage &&
				!local(raw, 'title', 'titles', language) &&
				!local(raw, 'lead', 'leads', language) &&
				!tour.steps.some((step) => local(step, 'title', 'titles', language))) continue;
			addReading('tour', local(tour, 'title', 'titles', language) || tour.title,
				tour.steps.map((step) => ({
					id: step.id,
					label: (locale) => local(step, 'title', 'titles', locale) || step.title,
					alt: (locale) => local(
						array(object(sourceTours[tour.sourceIndex]).steps)[step.sourceIndex], 'altText', 'altTexts', locale
					)
				})), tour.sourceIndex);
		}
		addReading('annotations', `All annotations · ${title}`, parsed.annotations.filter((item) =>
			language === parsed.defaultLanguage || !!local(item, 'title', 'titles', language) ||
			!!local(annotated.get(item.id), 'lead', 'leads', language)
		).map((item) => ({
			id: item.id, label: (locale) => local(item, 'title', 'titles', locale) || item.title, annotation: true
		})));
		addReading('articles', `All articles · ${title}`, parsed.articles.filter((item) =>
			language === parsed.defaultLanguage || !!local(item, 'title', 'titles', language) ||
			!!local(item, 'lead', 'leads', language) || !!local(item, 'uri', 'uris', language)
		).map((item) => ({
			id: item.id, label: (locale) => local(item, 'title', 'titles', locale) || item.title, article: true
		})));
	}
	const [first, ...relatedSequences] = readings;
	if (!first) {
		beginning.library = { ...emptyTourLibrary(), sceneTags: svxTagSettings(setup.viewer) };
		return { archive: { ...studioArchive(validateSequence(beginning)), svxInfo }, warnings: [...warnings] };
	}
	const { sequence, ...reading } = first;
	return { archive: { ...studioArchive(sequence), reading, relatedSequences, svxInfo }, warnings: [...warnings] };
}
