import type { SnapshotField, SnapshotItem, SnapshotTrack } from '../snapshot-tracks';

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
