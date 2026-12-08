import { MAX_SEQUENCE_SECONDS, moveSequenceStop } from './sequence-model';
import type { SequenceDocument, SequenceInterval, SequenceStop } from './sequence-model';
import { evaluateInspection } from './inspection/inspection';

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
	return {
		...document,
		stops: document.stops.map((step) =>
			step.objects ? { ...step, objects: keepObjects(step.objects) } : step
		),
		library: document.library && {
			...document.library,
			stops: document.library.stops.filter(({ stopId }) => stopIds.has(stopId)),
			annotations: document.library.annotations.filter(({ anchor }) =>
				instanceIds.has(anchor.instanceId)
			)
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
