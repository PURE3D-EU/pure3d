import { EditionStatus } from '$lib/types/roles';
import type { RecordModel } from 'pocketbase';

/** Match the workflow's editable edition-assets form, excluding proposal and review views. */
export function canOpenEditionStudio(edition: RecordModel) {
	return (
		!edition.isPublished &&
		((edition.isSandbox && edition.status === EditionStatus.Draft) ||
			[
				EditionStatus.ConceptAccepted,
				EditionStatus.AlphaRevisions,
				EditionStatus.AlphaAccepted,
				EditionStatus.AlphaRejected,
				EditionStatus.FinalRevisions,
				EditionStatus.FinalAccepted
			].includes(edition.status))
	);
}

export class EditionStudioAccessError extends Error {
	constructor() {
		super('Studio requires a signed-in platform administrator and an editable edition workflow.');
	}
}
