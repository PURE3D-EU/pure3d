import { validateSequence, type SequenceDocument } from '../sequence-model';
import { orderedTourSteps } from '../tour-steps';
import { root } from './fields';
import { cameras, models, transitions } from './motion';
import { reading } from './reading';
import { inspections, surroundings } from './scene';
import type { SnapshotAdapter, SnapshotField, SnapshotProjection, SnapshotValue } from './types';

export type * from './types';

const adapters: SnapshotAdapter[] = [
	transitions,
	cameras,
	models,
	reading,
	surroundings,
	inspections
];

export function projectSnapshotTracks(document: SequenceDocument): SnapshotProjection {
	const steps = orderedTourSteps(document);
	let duration = 0;
	const stops = steps.map(({ id, label, time, mode, transition }, index) => {
		const start = time ?? duration;
		if (time === null) duration += transition?.duration ?? 0;
		const switchAt =
			time === null && transition ? start + transition.duration * transition.threshold : undefined;
		return {
			stopId: id,
			index,
			label,
			time,
			mode,
			transition,
			start,
			end: time ?? duration,
			switchAt
		};
	});
	const scene = root(document);
	const rows = scene.at('stops')!;
	const byId = new Map(document.stops.map(({ id }, index) => [id, rows.at(index)!]));
	const ordered = steps.map(({ id }) => byId.get(id)!);
	const tracks = adapters
		.flatMap((adapt) => adapt(scene, ordered))
		.filter((track) => track.items.length);
	return { stops, duration, tracks };
}

/** Pass the returned document through the editor's existing change/undo boundary. */
export function editSnapshotField(
	document: SequenceDocument,
	field: SnapshotField,
	value: SnapshotValue
): SequenceDocument {
	if (
		typeof value !== typeof field.value ||
		(field.options && !field.options.some((option) => option.value === value))
	)
		throw new Error(`Invalid ${field.label}.`);
	return validateSequence(field.write(document, value));
}
