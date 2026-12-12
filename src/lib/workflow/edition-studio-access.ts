import { pb } from '$lib/database/client';
import { EditionStatus, type UserRoleContext } from '$lib/types/roles';
import { canEditEdition } from '$lib/utils/permissions';
import { ClientResponseError } from 'pocketbase';

type StudioEdition = {
	id: string;
	status?: EditionStatus | null;
	isPublished?: boolean;
	isSandbox?: boolean;
	sandboxOwner?: string;
};

/** Publication permits a separate Studio copy only, never editing the source edition. */
export function canOpenEditionStudio(
	edition: StudioEdition,
	userId: string | null,
	roles: UserRoleContext
) {
	if (!userId || typeof edition.isPublished !== 'boolean') return false;
	if (edition.isSandbox)
		return (
			!edition.isPublished && edition.status === EditionStatus.Draft && edition.sandboxOwner === userId
		);
	if (!canEditEdition(roles)) return false;
	if (edition.isPublished) return edition.status === EditionStatus.Published;
	return (
		!!edition.status &&
		[
			EditionStatus.ConceptAccepted,
			EditionStatus.AlphaRevisions,
			EditionStatus.AlphaAccepted,
			EditionStatus.AlphaRejected,
			EditionStatus.FinalRevisions,
			EditionStatus.FinalAccepted
		].includes(edition.status)
	);
}

export class EditionStudioAccessError extends Error {
	constructor() {
		super(
			'Studio could not verify editing access. Check your account and the edition’s workflow status.'
		);
	}
}

export class EditionStudioSourceError extends Error {}

/** A missing storage deployment is not an edit grant. The caller must still check memberships. */
export async function platformStudioIdentity(
	edition: StudioEdition,
	userId: string,
	signal: AbortSignal
) {
	try {
		const result = await pb.send<Record<string, unknown>>(
			`/api/pure3d/editions/${encodeURIComponent(edition.id)}/studio-drafts/capability`,
			{ method: 'GET', signal, cache: 'no-store', redirect: 'error' }
		);
		if (
			result?.protocol !== 'studio-drafts-v1' ||
			result.editionId !== edition.id ||
			result.accountId !== userId ||
			result.publishedCopy !== edition.isPublished ||
			typeof result.identity !== 'string' ||
			!/^[a-f0-9]{64}$/.test(result.identity)
		)
			throw new EditionStudioAccessError();
		return result.identity;
	} catch (reason) {
		// Browser drafts remain usable without revision storage, never after a permission refusal.
		if (reason instanceof ClientResponseError) {
			if (reason.status === 404 || reason.status === 503) return null;
			if (reason.status === 401 || reason.status === 403) throw new EditionStudioAccessError();
		}
		throw reason;
	}
}
