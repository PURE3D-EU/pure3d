/* eslint-disable @typescript-eslint/no-require-imports -- PocketBase uses CommonJS. */
function access(e, app) {
	const auth = e.auth;
	if (!auth || (auth.collection().name !== 'users' && !auth.isSuperuser()))
		throw new ForbiddenError('Sign in to read private editorial messages.');
	const editorial =
		auth.isSuperuser() || ['admin', 'editorial_board'].includes(auth.getString('role'));
	const id = e.request.pathValue('editionId');
	const edition = app.findRecordById('editions', id);
	if (edition.getBool('isSandbox'))
		throw new ForbiddenError('Sandboxes do not have editorial correspondence.');
	const authors = app
		.findRecordsByFilter('editionUsers', 'editionId = {:id} && role = "author"', '', 0, 0, { id })
		.map((row) => row.getString('userId'));
	if (!editorial && !authors.includes(auth.id))
		throw new ForbiddenError('Only the editorial team and this proposal’s authors can read messages.');
	return { edition, authors, editorial };
}

function message(record) {
	return {
		id: record.id,
		body: record.getString('body'),
		editorial: record.getBool('editorial'),
		created: record.getString('created')
	};
}

function list(e) {
	const { edition } = access(e, e.app);
	const records = e.app.findRecordsByFilter(
		'editorialMessages',
		'editionId = {:id}',
		'created,id',
		0,
		0,
		{ id: edition.id }
	);
	e.response.header().set('Cache-Control', 'private, no-store');
	return e.json(200, records.map(message));
}

function send(e) {
	const body = (e.requestInfo().body || {}).body;
	if (typeof body !== 'string' || !body.trim() || body.length > 5000)
		throw new BadRequestError('Write a message of no more than 5,000 characters.');
	let result;
	e.app.runInTransaction((tx) => {
		const { edition, authors, editorial } = access(e, tx);
		const activity = require('./activity-service.cjs');
		const actor = activity.actor(e.auth);
		const record = new Record(tx.findCollectionByNameOrId('editorialMessages'), {
			editionId: edition.id,
			body: body.trim(),
			editorial
		});
		tx.save(record);
		activity.audit(tx, actor, 'editorial_message_sent', 'edition', edition.id, {
			messageId: record.id,
			editorial
		});
		const recipients = editorial
			? authors
			: tx
					.findRecordsByFilter('users', 'role = "admin" || role = "editorial_board"', '', 0, 0)
					.map((user) => user.id);
		const url =
			activity.applicationURL(tx) + '/editions/' + edition.id + '/workflow#editorial-messages';
		for (const recipient of [...new Set(recipients)]) {
			if (actor === 'users/' + recipient) continue;
			const notification = new Record(tx.findCollectionByNameOrId('notifications'), {
				recipientId: recipient,
				type: 'feedback_received',
				title: editorial
					? 'Private editorial feedback is ready'
					: 'An author replied to the editorial team',
				message: 'Open the workflow to read the private correspondence.',
				editionId: edition.id,
				read: false,
				emailEligible: false,
				actionUrl: url
			});
			tx.saveWithContext(new Context(null, 'pure3d.event', true), notification);
		}
		result = message(record);
	});
	return e.json(200, result);
}

module.exports = { list, send };
