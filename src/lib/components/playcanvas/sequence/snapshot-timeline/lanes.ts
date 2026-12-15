import type {
	SnapshotField,
	SnapshotItem,
	SnapshotProjection,
	SnapshotTrack
} from '../snapshot-tracks';
import { evaluateSequence } from '../sequence-evaluate';
import type { SequenceDocument } from '../sequence-model';

const format = new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 5 });

// Keep vector components together in one lane; the inspector retains the original fields.
export function property(field: SnapshotField) {
	return field.label.replace(/ [XYZ]$/, '');
}

export function lanes(track: SnapshotTrack) {
	const items = new Map<string | null, SnapshotItem>();
	const properties = new Set<string>();
	for (const item of track.items) {
		items.set(item.stopId, item);
		for (const field of item.fields) properties.add(property(field));
	}
	return { track, items, properties: [...properties] };
}

export function valueLabel(field: SnapshotField) {
	const { value, options } = field;
	if (typeof value === 'boolean') return value ? 'On' : 'Off';
	if (typeof value === 'number') return format.format(value);
	return options?.find((option) => option.value === value)?.label ?? (value || 'None');
}

/** Fill gaps in timed columns with read-only values sampled at the marker. Never
 * turn a value inherited from the timeline into a new editable step override. */
export function stepLanes(doc: SequenceDocument, projection: SnapshotProjection) {
	const groups = projection.tracks.map(lanes);
	for (const { stopId, time } of projection.stops) {
		if (time === null) continue;
		const frame = evaluateSequence(doc, time);
		for (const { track, items } of groups) {
			if (items.has(stopId)) continue;
			let label: string | undefined;
			if (track.kind === 'camera' && frame.camera) {
				label = frame.camera.fov ? `View · ${format.format(frame.camera.fov)}°` : 'View';
			} else if (track.kind === 'model') {
				const model = frame.instances.find((instance) => instance.id === track.instanceId);
				if (model?.visible && model.opacity > 0) label = model.animation?.clip ?? 'Visible';
			} else if (track.kind === 'sun' && frame.sunDirection && frame.sunTimeUTC !== undefined) {
				label = new Date(frame.sunTimeUTC).toISOString().slice(11, 16) + ' UTC';
			}
			if (label) items.set(stopId, { stopId, label, fields: [] });
		}
	}
	return groups;
}
