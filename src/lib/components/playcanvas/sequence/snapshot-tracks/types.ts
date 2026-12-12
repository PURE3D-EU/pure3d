import type { SequenceDocument, SequenceStop } from '../sequence-model';
import type { Row } from './fields';

export type SnapshotStop = Pick<SequenceStop, 'label' | 'time' | 'mode' | 'transition'> & {
	stopId: string;
	index: number;
	/** Cumulative incoming transition seconds for manual stops; ruler time for timed stops. */
	start: number;
	end: number;
	/** Discrete switch on the uneased incoming transition, not the main playback clock. */
	switchAt?: number;
};

export type SnapshotValue = number | string | boolean;
export type SnapshotField = {
	id: string;
	label: string;
	value: SnapshotValue;
	options?: { value: string; label: string }[];
	min?: number;
	max?: number;
	step?: number;
	/** Pass the field intact to editSnapshotField; edits are never stored in the projection. */
	write: (document: SequenceDocument, value: SnapshotValue) => SequenceDocument;
};
export type SnapshotItem = {
	/** Null identifies a scene setting or on-load action, not an invented key at zero. */
	stopId: string | null;
	label: string;
	fields: SnapshotField[];
};
export type SnapshotTrack = {
	id: string;
	kind:
		| 'transition'
		| 'camera'
		| 'model'
		| 'animation'
		| 'markers'
		| 'articles'
		| 'audio'
		| 'environment'
		| 'sun'
		| 'inspection';
	label: string;
	instanceId?: string;
	items: SnapshotItem[];
};
export type SnapshotProjection = {
	stops: SnapshotStop[];
	tracks: SnapshotTrack[];
	/** Sum of incoming manual transitions only. Reading waits have no duration. */
	duration: number;
};

export type SnapshotAdapter = (
	scene: Row<SequenceDocument>,
	steps: Row<SequenceStop>[]
) => SnapshotTrack[];
