migrate(
	(app) => {
		// New collection only. An existing name or ID must fail rather than adopting unrelated data.
		const id = 'p3dstudiodrafts';
		const name = 'studioDraftRevisions';
		if (app.hasTable(name) || app.findAllCollections().some((c) => c.id === id || c.name === name))
			throw new Error('Studio revision storage already exists. Review the installed schema first.');
		const parent = (name, collection) => ({
			name,
			type: 'relation',
			collectionId: app.findCollectionByNameOrId(collection).id,
			maxSelect: 1,
			required: true,
			cascadeDelete: true
		});
		const revisions = new Collection({
			id,
			name,
			type: 'base',
			listRule: null,
			viewRule: null,
			createRule: null,
			updateRule: null,
			deleteRule: null,
			fields: [
				parent('edition', 'editions'),
				parent('account', 'users'),
				{ name: 'revision', type: 'number', required: true, onlyInt: true, min: 1 },
				{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
				{ name: 'title', type: 'text', required: true, max: 200 },
				{ name: 'publishedCopy', type: 'bool' },
				{ name: 'bytes', type: 'number', required: true, onlyInt: true, min: 1, max: 2000000 },
				{ name: 'raw', type: 'text', required: true, hidden: true, max: 2000000 }
			],
			indexes: [
				'CREATE UNIQUE INDEX idx_studio_revision ON studioDraftRevisions (edition, account, revision)'
			]
		});
		app.save(revisions);
	},
	(app) => {
		const revisions = app.findCollectionByNameOrId('p3dstudiodrafts');
		if (
			revisions.name !== 'studioDraftRevisions' ||
			app.findRecordsByFilter(revisions, '', '', 1, 0).length
		)
			throw new Error('Refusing to remove an unexpected collection or stored Studio revisions.');
		app.delete(revisions);
	}
);
