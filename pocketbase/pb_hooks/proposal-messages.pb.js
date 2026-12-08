/* eslint-disable @typescript-eslint/no-require-imports -- PocketBase uses CommonJS. */
routerAdd(
	'GET',
	'/api/pure3d/editions/{editionId}/editorial-messages',
	(e) => require(__hooks + '/proposal-messages-service.cjs').list(e),
	$apis.requireAuth()
);
routerAdd(
	'POST',
	'/api/pure3d/editions/{editionId}/editorial-messages',
	(e) => require(__hooks + '/proposal-messages-service.cjs').send(e),
	$apis.requireAuth(),
	$apis.bodyLimit(32 * 1024)
);
