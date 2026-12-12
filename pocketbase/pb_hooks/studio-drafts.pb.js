/* eslint-disable @typescript-eslint/no-require-imports -- PocketBase uses CommonJS. */
const studioPath = '/api/pure3d/editions/{editionId}/studio-drafts';
routerAdd(
	'GET',
	studioPath + '/capability',
	(e) => require(__hooks + '/studio-drafts-service.cjs').capability(e),
	$apis.requireAuth('users')
);
routerAdd(
	'GET',
	studioPath,
	(e) => require(__hooks + '/studio-drafts-service.cjs').list(e),
	$apis.requireAuth('users')
);
routerAdd(
	'GET',
	studioPath + '/{revision}',
	(e) => require(__hooks + '/studio-drafts-service.cjs').read(e),
	$apis.requireAuth('users')
);
routerAdd(
	'POST',
	studioPath,
	(e) => require(__hooks + '/studio-drafts-service.cjs').append(e),
	$apis.requireAuth('users'),
	$apis.bodyLimit(4001024)
);

// Even administrative record requests must not rewrite history or bypass validation.
const lockedStudioRevision = () => {
	throw new ForbiddenError('Studio revisions are private and append-only.');
};
onRecordCreateRequest(lockedStudioRevision, 'studioDraftRevisions');
onRecordUpdateRequest(lockedStudioRevision, 'studioDraftRevisions');
onRecordDeleteRequest(lockedStudioRevision, 'studioDraftRevisions');
