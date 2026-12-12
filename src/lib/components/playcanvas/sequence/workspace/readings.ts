import type { StudioArchive, StudioReading } from '../studio-document';
import type { SequenceDocument } from '../sequence-model';

type Reading = StudioReading & { sequence: SequenceDocument };

export function readingGroup(item: Reading) {
	if (item.kind === 'tour')
		return item.sequence.library?.provenance?.sourceTourIndex !== undefined
			? 'Voyager tours'
			: 'Studio tours';
	return item.kind === 'scene' ? 'Scene' : 'Reading indexes';
}

export function readingChoicesFor(archive: StudioArchive) {
	if (!archive.reading) return [];
	const groups = ['Voyager tours', 'Studio tours', 'Reading indexes', 'Scene'];
	return [
		{ ...archive.reading, sequence: archive.sequence },
		...(archive.relatedSequences ?? [])
	].sort(
		(a, b) =>
			groups.indexOf(readingGroup(a)) - groups.indexOf(readingGroup(b)) ||
			a.id.localeCompare(b.id, 'en-GB', { numeric: true })
	);
}

export function sameReading(a: Reading, b: Reading) {
	if (a.kind !== b.kind || a.kind === 'scene') return false;
	if (a.kind !== 'tour') return true;
	const index = a.sequence.library?.provenance?.sourceTourIndex;
	return index !== undefined && index === b.sequence.library?.provenance?.sourceTourIndex;
}

// Step IDs restart in each list. Only a matching source reference identifies a translation.
export function translatedStop(archive: StudioArchive, next: Reading, stopId?: string) {
	if (!archive.reading || !sameReading({ ...archive.reading, sequence: archive.sequence }, next))
		return;
	const origin = archive.sequence.library?.stops.find((stop) => stop.stopId === stopId)?.origin;
	if (!origin) return;
	return next.sequence.library?.stops.find((stop) => stop.origin?.id === origin.id)?.stopId;
}

export function switchReading(archive: StudioArchive, id: string): StudioArchive {
	const { reading, relatedSequences, sequence } = archive;
	const choice = relatedSequences?.find((item) => item.id === id);
	if (!reading || !choice || !relatedSequences) return archive;
	const { sequence: next, ...metadata } = choice;
	return {
		...archive,
		reading: metadata,
		sequence: next,
		relatedSequences: relatedSequences.map((item) =>
			item === choice ? { ...reading, sequence } : item
		)
	};
}
