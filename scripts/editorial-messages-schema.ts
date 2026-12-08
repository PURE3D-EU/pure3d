import type PocketBase from 'pocketbase';

const name = 'editorialMessages';
const index =
	'CREATE INDEX idx_editorial_messages_edition ON editorialMessages (editionId, created)';
const rules = ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule'] as const;

export async function ensureEditorialMessages(
	pb: PocketBase,
	editionCollectionId: string,
	beforeCreate?: () => Promise<unknown>
) {
	const fields = [
		{
			name: 'editionId',
			type: 'relation',
			collectionId: editionCollectionId,
			maxSelect: 1,
			required: true,
			cascadeDelete: true
		},
		{ name: 'body', type: 'text', required: true, max: 5000 },
		{ name: 'editorial', type: 'bool' },
		{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }
	];
	const installed = (await pb.collections.getFullList()).find(
		(collection) => collection.name === name
	);
	if (!installed) {
		await beforeCreate?.();
		await pb.collections.create({
			name,
			type: 'base',
			listRule: null,
			viewRule: null,
			createRule: null,
			updateRule: null,
			deleteRule: null,
			fields,
			indexes: [index]
		});
	}
	const current = await pb.collections.getOne(name);
	if (
		current.type !== 'base' ||
		rules.some((rule) => current[rule] !== null) ||
		!current.indexes.includes(index) ||
		fields.some((expected) => {
			const actual = current.fields.find((field) => field.name === expected.name);
			return !actual || Object.entries(expected).some(([key, value]) => actual[key] !== value);
		})
	)
		throw new Error('Editorial message schema does not match; review it before enabling access.');
	return !installed;
}
