/* eslint-disable @typescript-eslint/no-require-imports -- PocketBase uses CommonJS. */
const access = require('./orcid-service.cjs');
const sandbox = require('./sandbox-service.cjs');
const archive = require('./studio-drafts-archive.cjs');
const name = 'studioDraftRevisions';
const pageSize = 25;
const editable = [
	'concept_accepted',
	'alpha_revisions',
	'alpha_accepted',
	'alpha_rejected',
	'final_revisions',
	'final_accepted'
];

function storage(app) {
	try {
		const collection = app.findCollectionByNameOrId(name);
		const rules = ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule'];
		const fields = collection.fields;
		const expected = {
			edition: 'relation',
			account: 'relation',
			created: 'autodate',
			title: 'text',
			bytes: 'number',
			publishedCopy: 'bool',
			revision: 'number',
			raw: 'text'
		};
		if (
			collection.id === 'p3dstudiodrafts' &&
			collection.type === 'base' &&
			rules.every((key) => collection[key] == null) &&
			Object.keys(expected).every((key) => fields.getByName(key).type() === expected[key]) &&
			collection.getIndex('idx_studio_revision') ===
				'CREATE UNIQUE INDEX idx_studio_revision ON studioDraftRevisions (edition, account, revision)' &&
			fields.getByName('edition').collectionId === app.findCollectionByNameOrId('editions').id &&
			fields.getByName('account').collectionId === app.findCollectionByNameOrId('users').id &&
			fields.getByName('raw').getHidden() &&
			fields.getByName('raw').max === archive.maxBytes
		)
			return collection;
	} catch {
		// Hooks may be installed before the separately authorised migration.
	}
	throw new ApiError(503, 'Private Studio revision storage is not configured. Export your work.');
}

function workspace(e, app) {
	e.response.header().set('Cache-Control', 'private, no-store');
	const auth = app.findRecordById('users', e.auth.id);
	const edition = app.findRecordById('editions', e.request.pathValue('editionId'));
	const info = e.requestInfo().clone();
	info.auth = auth;
	const status = edition.getString('status');
	const publishedCopy = edition.getBool('isPublished');
	const roles = access.roles({ app, auth }, edition);
	const canEdit = roles.admin || roles.owner || roles.editor || roles.author || roles.collaborator;
	const available = sandbox.isSandbox(edition)
		? sandbox.owner(edition) === auth.id && status === 'draft' && !publishedCopy
		: publishedCopy
			? status === 'published'
			: editable.includes(status);
	if (!canEdit || !available || !app.canAccessRecord(edition, info, edition.collection().viewRule))
		throw new ForbiddenError('You do not have Studio editing access to this edition.');

	// Match editionStudioSession without trusting the Host header or a client-supplied scope.
	const base = ($os.getenv('PUBLIC_POCKETBASE_URL') || app.settings().meta.appURL).replace(
		/\/+$/,
		''
	);
	return {
		collection: storage(app),
		scope: { edition: edition.id, account: auth.id },
		identity: $security.sha256(JSON.stringify([base, edition.id])),
		edition,
		publishedCopy
	};
}

function capability(e) {
	const { scope, identity, publishedCopy } = workspace(e, e.app);
	return e.json(200, {
		protocol: 'studio-drafts-v1',
		editionId: scope.edition,
		accountId: scope.account,
		identity,
		publishedCopy,
		maxArchiveBytes: archive.maxBytes
	});
}

function metadata(record) {
	return {
		revision: record.getInt('revision'),
		created: record.getString('created'),
		bytes: record.getInt('bytes'),
		title: record.getString('title'),
		publishedCopy: record.getBool('publishedCopy')
	};
}

// Project metadata only: a full history page can otherwise load 50 MB of private archives.
function history(app, { scope, collection }, limit, before) {
	const rows = arrayOf(new Record(collection));
	const query = app
		.recordQuery(collection)
		.select('id', 'revision', 'created', 'bytes', 'title', 'publishedCopy')
		.where($dbx.hashExp(scope))
		.orderBy('revision DESC')
		.limit(limit);
	if (before) query.andWhere($dbx.exp('revision < {:before}', { before }));
	query.all(rows);
	return rows.map(metadata);
}

function head(app, context) {
	return history(app, context, 1)[0]?.revision ?? 0;
}

function ordinal(value) {
	if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
		throw new BadRequestError('Choose a positive Studio revision number.');
	return Number(value);
}

function list(e) {
	const context = workspace(e, e.app);
	const value = e.request.url.query().get('before');
	const before = value ? ordinal(value) : undefined;
	const rows = history(e.app, context, pageSize + 1, before);
	return e.json(200, {
		head: before ? head(e.app, context) : (rows[0]?.revision ?? 0),
		revisions: rows.slice(0, pageSize),
		nextBefore: rows.length > pageSize ? rows[pageSize - 1].revision : null
	});
}

function read(e) {
	const { scope, collection } = workspace(e, e.app);
	const revision = ordinal(e.request.pathValue('revision'));
	const [record] = e.app.findRecordsByFilter(
		collection,
		'edition = {:edition} && account = {:account} && revision = {:revision}',
		'',
		1,
		0,
		{ ...scope, revision }
	);
	if (!record) throw new NotFoundError('This Studio revision is not available.');
	return e.json(200, { ...metadata(record), raw: record.getString('raw') });
}

function conflict() {
	throw new ApiError(
		409,
		'Another save changed this draft. Export your work, then reload history.'
	);
}

function append(e) {
	if (!/^application\/json(?:\s*;|$)/i.test(e.request.header.get('Content-Type')))
		throw new BadRequestError('Send a JSON Studio archive, not file uploads.');
	const context = workspace(e, e.app);
	const body = e.requestInfo().body || {};
	const { expectedRevision, raw } = body;
	if (
		Object.keys(body).some((key) => !['expectedRevision', 'raw'].includes(key)) ||
		!Number.isSafeInteger(expectedRevision) ||
		expectedRevision < 0 ||
		typeof raw !== 'string'
	)
		throw new BadRequestError(
			'Supply the Studio archive and expected revision (0 for a new draft).'
		);

	// Do not hold the database write lock while parsing a large pooled archive.
	const draft = archive.validate(raw, context.identity);
	let result;
	let inserting = false;
	try {
		e.app.runInTransaction((tx) => {
			const current = workspace(e, tx);
			if (
				head(tx, current) !== expectedRevision ||
				current.identity !== context.identity ||
				current.publishedCopy !== context.publishedCopy
			)
				conflict();
			archive.checkAssets(draft, current, tx);
			const record = new Record(current.collection);
			record.set('edition', current.scope.edition);
			record.set('account', current.scope.account);
			record.set('revision', expectedRevision + 1);
			record.set('publishedCopy', current.publishedCopy);
			record.set('title', draft.title);
			record.set('bytes', draft.bytes);
			record.set('raw', raw);
			inserting = true;
			tx.save(record);
			result = metadata(record);
		});
	} catch (error) {
		// The unique index also protects concurrent first saves. Only map a failed write
		// to a conflict when the authorised account's head actually advanced.
		if (inserting && head(e.app, workspace(e, e.app)) !== expectedRevision) conflict();
		throw error;
	}
	return e.json(201, result);
}

module.exports = { capability, list, read, append };
