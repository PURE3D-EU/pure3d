/**
 * Resolve a UserRoleContext for a given user in the scope of an optional
 * collection and/or edition, by querying the collectionUsers / editionUsers
 * tables.
 *
 * This is intentionally client-safe: it is called from page components
 * (after authStore is populated) rather than from +page.ts loaders so that
 * auth state is guaranteed to be resolved.
 */
import { pb } from '$lib/database/client';
import { CollectionRole, EditionRole, GlobalRole, type UserRoleContext } from '$lib/types/roles';

interface ResolveArgs {
	globalRole: GlobalRole;
	userProfileId: string | null;
	collectionId?: string | null;
	editionId?: string | null;
	signal?: AbortSignal;
	strict?: boolean;
}

export async function resolvePageContext({
	globalRole,
	userProfileId,
	collectionId,
	editionId,
	signal,
	strict = false
}: ResolveArgs): Promise<UserRoleContext> {
	const ctx: UserRoleContext = { globalRole };

	if (!userProfileId || globalRole === GlobalRole.Admin) return ctx;

	const tasks: Promise<void>[] = [];

	if (collectionId) {
		tasks.push(
			pb
				.collection('collectionUsers')
				.getFullList({
					filter: pb.filter('collection = {:collectionId} && userId = {:userProfileId}', {
						collectionId,
						userProfileId
					}),
					fields: 'role',
					cache: 'no-store',
					signal
				})
				.then((rows) => {
					const role = [CollectionRole.Owner, CollectionRole.Editor, CollectionRole.Viewer].find(
						(role) => rows.some((row) => row.role === role)
					);
					if (role) ctx.collectionRole = role;
				})
				.catch((reason) => {
					if (strict) throw reason;
				})
		);
	}

	if (editionId) {
		tasks.push(
			pb
				.collection('editionUsers')
				.getFullList({
					filter: pb.filter('editionId = {:editionId} && userId = {:userProfileId}', {
						editionId,
						userProfileId
					}),
					fields: 'role',
					cache: 'no-store',
					signal
				})
				.then((rows) => {
					const role = [EditionRole.Author, EditionRole.Collaborator, EditionRole.Reviewer].find(
						(role) => rows.some((row) => row.role === role)
					);
					if (role) ctx.editionRole = role;
				})
				.catch((reason) => {
					if (strict) throw reason;
				})
		);
	}

	await Promise.all(tasks);
	return ctx;
}
