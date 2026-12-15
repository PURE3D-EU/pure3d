import { MAX_SEQUENCE_SECONDS, moveSequenceStop } from './sequence-model';
import type {
	EvaluatedSequence, SequenceCamera, SequenceDocument, SequenceInterval, SequenceStop
} from './sequence-model';
import { evaluateInspection, type ObjectInspection } from './inspection/inspection';
import { authoredSunSettings } from './sun-time';

/** Match reader ordering: authored ruler positions, then the manual step list. */
export function orderedTourSteps(document: SequenceDocument) {
	return [...document.stops].sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
}

/** Keep linked cues on the right clock, including when a step changes from timed to manual. */
export function updateTourStep(
	document: SequenceDocument,
	step: SequenceStop,
	next: SequenceStop
): SequenceDocument {
	if (
		next.time !== null &&
		document.stops.some((stop) => stop.id !== step.id && stop.time === next.time)
	)
		throw new Error('Another step already occupies that time.');
	const moved =
		next.time === step.time
			? document
			: next.time !== null
				? moveSequenceStop(document, step.id, next.time)
				: {
						...document,
						story: document.story.map((cue) => translateCue(cue, step.id, -(step.time ?? 0))),
						audio: document.audio.map((cue) => translateCue(cue, step.id, -(step.time ?? 0)))
					};
	return { ...moved, stops: moved.stops.map((stop) => (stop.id === step.id ? next : stop)) };
}

function translateCue<T extends SequenceInterval>(cue: T, stopId: string, delta: number): T {
	if (cue.stopId !== stopId) return cue;
	const start = cue.start + delta;
	const end = cue.end + delta;
	if (start < 0 || end > MAX_SEQUENCE_SECONDS)
		throw new Error('A linked cue would leave its timeline. Move or unlink that cue first.');
	return { ...cue, start, end };
}

export function reorderTourStep(
	document: SequenceDocument,
	step: SequenceStop,
	direction: -1 | 1
): SequenceDocument {
	const steps = orderedTourSteps(document);
	const other = steps[steps.findIndex(({ id }) => id === step.id) + direction];
	if (!other || (step.time === null) !== (other.time === null)) return document;
	const stops = document.stops.map((stop) =>
		stop.id === step.id
			? { ...other, time: step.time }
			: stop.id === other.id
				? { ...step, time: other.time }
				: stop
	);
	const delta = (other.time ?? 0) - (step.time ?? 0);
	const move = <T extends SequenceInterval>(cue: T) =>
		translateCue(translateCue(cue, step.id, delta), other.id, -delta);
	return { ...document, stops, story: document.story.map(move), audio: document.audio.map(move) };
}

export function duplicateTourStep(
	document: SequenceDocument,
	step: SequenceStop,
	id: string
): SequenceDocument {
	const copyCues = <T extends SequenceInterval>(cues: T[]) => {
		const origin = step.time ?? 0;
		return [
			...cues,
			...cues
				.filter((cue) => cue.stopId === step.id && cue.end > origin)
				.map((cue) => ({
					...cue,
					id: crypto.randomUUID(),
					stopId: id,
					start: Math.max(0, cue.start - origin),
					end: cue.end - origin
				}))
		];
	};
	const copy = {
		...step,
		id,
		label: `${step.label.slice(0, 193)} (copy)`,
		time: null,
		mode: 'wait' as const
	};
	const stops = [...document.stops];
	const index = stops.indexOf(step);
	stops.splice(step.time === null && index >= 0 ? index + 1 : stops.length, 0, copy);
	const entry = document.library?.stops.find(({ stopId }) => stopId === step.id);
	const inspection = evaluateInspection(document.inspection, step.id);
	return {
		...document,
		stops,
		audio: copyCues(document.audio),
		story: copyCues(document.story),
		library:
			document.library && entry
				? { ...document.library, stops: [...document.library.stops, { ...entry, stopId: id }] }
				: document.library,
		inspection: inspection
			? { byStop: { ...document.inspection?.byStop, [id]: inspection } }
			: document.inspection
	};
}

/** Called only when editing existing documents, never to silently repair an imported archive. */
export function pruneTourReferences(document: SequenceDocument): SequenceDocument {
	const stopIds = new Set(document.stops.map(({ id }) => id));
	const instanceIds = new Set(document.instances.map(({ id }) => id));
	const keepObjects = <T>(objects: Record<string, T>) =>
		Object.fromEntries(Object.entries(objects).filter(([id]) => instanceIds.has(id)));
	const annotations = document.library?.annotations.filter(({ anchor }) =>
		!anchor || instanceIds.has(anchor.instanceId)
	);
	const annotationIds = new Set(annotations?.map(({ id }) => id));
	const keepVisual = (visual: SequenceDocument['visual']) => visual && ({
		...visual,
		materials: visual.materials && keepObjects(visual.materials),
		renderOrder: visual.renderOrder && keepObjects(visual.renderOrder),
		section: visual.section && {
			...visual.section,
			excluded: visual.section.excluded?.filter((id) => instanceIds.has(id))
		}
	});
	const keepSelections = (choices: SequenceDocument['assetSelections']) => choices && ({
		...choices, models: choices.models && keepObjects(choices.models)
	});
	return {
		...document,
		visual: keepVisual(document.visual),
		assetSelections: keepSelections(document.assetSelections),
		audio: document.audio.map((clip) =>
			clip.instanceId && !instanceIds.has(clip.instanceId)
				? { ...clip, mode: 'narration', instanceId: undefined, position: undefined }
				: clip
		),
		sourceActions: document.sourceActions?.filter(({ instanceId }) => instanceIds.has(instanceId)),
		stops: document.stops.map((step) => ({
			...step,
			map: step.map && instanceIds.has(step.map.instanceId) ? step.map : undefined,
			objects: step.objects && keepObjects(step.objects),
			modelTagOverrides: step.modelTagOverrides && keepObjects(step.modelTagOverrides),
			visual: keepVisual(step.visual),
			assetSelections: keepSelections(step.assetSelections)
		})),
		library: document.library && {
			...document.library,
			stops: document.library.stops.filter(({ stopId }) => stopIds.has(stopId)).map((stop) =>
				stop.annotationId && !annotationIds.has(stop.annotationId) ? { ...stop, annotationId: undefined } : stop
			),
			annotations: annotations ?? []
		},
		inspection: document.inspection && {
			byStop: Object.fromEntries(
				Object.entries(document.inspection.byStop ?? {}).flatMap(([id, step]) =>
					stopIds.has(id)
						? [[id, { ...step, objects: step.objects && keepObjects(step.objects) }]]
						: []
				)
			)
		}
	};
}
import { emptyTourLibrary, libraryStop, type TourLibraryStop } from './library/tour-library';
import type { SequenceVisual } from './svx-visual';

/** Snapshot changes stay field-scoped so toggling a group never erases other authored settings. */
export function captureTourStep(
	document: SequenceDocument,
	step: SequenceStop,
	frame: EvaluatedSequence,
	camera: SequenceCamera | null,
	activeTags?: readonly string[]
): SequenceDocument {
	const features = new Set(document.captureFeatures);
	const next = { ...step };
	const rawObjects = () => Object.fromEntries(frame.instances.map((item) => [item.id, {
		position: item.position, rotation: item.rotation, scale: item.scale,
		visible: item.tagState?.visible ?? item.visible,
		opacity: item.tagState?.opacity ?? item.opacity
	}]));
	let inspection = document.inspection;
	let library = document.library;
	if (!document.captureFeatures) {
		if (!camera) return document;
		Object.assign(next, {
			camera, environment: { ...frame.environment, sun: authoredSunSettings(frame.environment.sun) },
			objects: rawObjects()
		});
	} else {
		const visual = { ...step.visual };
		const environment = { ...step.environment };
		const takeVisual = <K extends keyof SequenceVisual>(...keys: K[]) => {
			for (const key of keys) visual[key] = frame.visual?.[key];
		};
		if (features.has('navigation') && camera) {
			next.camera = camera;
			takeVisual('orbit', 'clip', 'orthographicHeight');
		}
		if (features.has('models')) {
			next.objects = rawObjects();
			next.assetSelections = frame.assetSelections;
			const overrides = Object.fromEntries(frame.instances.flatMap(({ id, tagState }) =>
				tagState?.materialOverride === undefined ? [] : [[id, tagState.materialOverride]]
			));
			next.modelTagOverrides = Object.keys(overrides).length ? overrides : undefined;
			takeVisual('materials', 'renderOrder');
		}
		if (features.has('environment')) {
			const { soundtrack: _soundtrack, exposure: _exposure, ...scene } = frame.environment;
			Object.assign(environment, scene, { sun: authoredSunSettings(scene.sun) });
			takeVisual('backdrop', 'gridColour', 'gridOpacity', 'floor', 'lights', 'ibl');
		}
		if (features.has('viewer')) {
			environment.exposure = frame.environment.exposure;
			takeVisual('shader', 'toneMapping');
		}
		if (features.has('interface')) next.presentation = {
			...step.presentation,
			interface: { visible: true, logo: true, menu: true, tools: true, ...frame.presentation?.interface }
		};
		if (features.has('tape')) takeVisual('tape');
		if (features.has('slicer')) takeVisual('section');
		if (features.has('tape') || features.has('slicer')) {
			const existing = evaluateInspection(inspection, step.id);
			const captured = frame.inspection?.objects;
			const rows = new Set([...Object.keys(existing?.objects ?? {}), ...Object.keys(captured ?? {})]);
			const objects = Object.fromEntries([...rows].flatMap((id) => {
				const settings: ObjectInspection = { ...existing?.objects?.[id] };
				if (features.has('tape')) settings.tape = captured?.[id]?.tape;
				if (features.has('slicer')) settings.clip = captured?.[id]?.clip;
				return Object.values(settings).some((value) => value !== undefined) ? [[id, settings]] : [];
			}));
			if (existing || Object.keys(objects).length) inspection = {
				byStop: { ...inspection?.byStop, [step.id]: { ...existing, objects } }
			};
		}
		if (features.has('audio')) environment.soundtrack = frame.environment.soundtrack;
		if (features.has('navigation') || features.has('models') || features.has('environment') ||
			features.has('viewer') || features.has('slicer') || features.has('tape')) {
			const values = Object.fromEntries(Object.entries(visual).filter(([, value]) => value !== undefined));
			next.visual = Object.keys(values).length ? values : undefined;
		}
		if (features.has('audio') || features.has('environment') || features.has('viewer'))
			next.environment = Object.keys(environment).length ? environment : undefined;
		if (features.has('reader') || features.has('viewer') || features.has('audio')) {
			const source = libraryStop(library, frame.activeStopId);
			const settings: TourLibraryStop = { ...libraryStop(library, step.id), stopId: step.id };
			if (features.has('reader')) Object.assign(settings, {
				articleId: source?.articleId,
				articleEnabled: source?.articleEnabled ?? !!source?.articleId,
				placement: source?.placement ?? library?.articlePlacement
			});
			if (features.has('viewer')) Object.assign(settings, {
				annotationId: source?.annotationId,
				annotationsVisible: source?.annotationsVisible ?? true,
				visibleTags: activeTags ? [...activeTags] : undefined,
				showUntagged: source?.showUntagged
			});
			if (features.has('audio')) settings.narrationId = source?.narrationId;
			library = {
				...(library ?? emptyTourLibrary()),
				stops: [...(library?.stops ?? []).filter(({ stopId }) => stopId !== step.id), settings]
			};
		}
	}
	if (camera && (!document.captureFeatures || features.has('navigation'))) {
		const existing = evaluateInspection(inspection, step.id);
		if (existing?.camera) inspection = {
			byStop: { ...inspection?.byStop, [step.id]: { ...existing, camera: undefined } }
		};
	}
	return {
		...document,
		stops: document.stops.some(({ id }) => id === step.id)
			? document.stops.map((entry) => entry.id === step.id ? next : entry)
			: [...document.stops, next],
		library, inspection
	};
}
