import PocketBase, { ClientResponseError } from 'pocketbase';
import { isDeepStrictEqual } from 'node:util';
import { verifiedProductionBackup } from './production-backup';
import { proposalAuthorContactsField as field } from './proposal-contact-schema';

async function main() {
	const args = process.argv.slice(2).join(' ');
	if (!['', '--apply', '--apply --production'].includes(args))
		throw new Error(
			'Usage: bun scripts/migrate-proposal-author-contacts.ts [--apply [--production]]'
		);
	if (!args) {
		console.log(
			'Dry run: add one hidden, optional JSON field to editions. No records are changed.'
		);
		return;
	}
	const production = args.endsWith('--production');
	const url = new URL(
		production
			? process.env.PROD_POCKETBASE_URL || ''
			: process.env.POCKETBASE_URL || 'http://127.0.0.1:60021'
	);
	const allowed = production
		? ['https://main.57-129-98-223.sslip.io']
		: ['http://127.0.0.1:60021', 'http://localhost:60021'];
	if (!allowed.includes(url.origin) || url.href !== `${url.origin}/`)
		throw new Error('PocketBase origin is not approved.');
	const email = production
		? process.env.POCKETBASE_PRODUCTION_ADMIN_EMAIL
		: process.env.POCKETBASE_ADMIN_EMAIL;
	const password = production
		? process.env.POCKETBASE_PRODUCTION_ADMIN_PASSWORD
		: process.env.POCKETBASE_ADMIN_PASSWORD;
	if (!email || !password) throw new Error('Environment-specific admin credentials are required.');

	const pb = new PocketBase(url.origin);
	pb.beforeSend = (url, options) => ({ url, options: { ...options, redirect: 'error' } });
	await pb.collection('_superusers').authWithPassword(email, password);
	const before = await pb.collections.getOne('editions');
	if (!before.fields.some((candidate) => candidate.name === field.name)) {
		if (production) await verifiedProductionBackup(pb, 'proposal-author-contacts-before');
		if (!isDeepStrictEqual(before, await pb.collections.getOne(before.id)))
			throw new Error('Edition schema changed before the update. Review it before retrying.');
		await pb.collections.update(before.id, { fields: [...before.fields, field] });
	}
	const after = await pb.collections.getOne(before.id);
	const actual = after.fields.find((candidate) => candidate.name === field.name);
	if (
		!actual ||
		Object.entries(field).some(([key, value]) => actual[key] !== value) ||
		before.fields.some(
			(original) =>
				!isDeepStrictEqual(
					original,
					after.fields.find(({ id }) => id === original.id)
				)
		) ||
		!isDeepStrictEqual(after.indexes, before.indexes) ||
		(['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule'] as const).some(
			(rule) => before[rule] !== after[rule]
		)
	)
		throw new Error('Private contact schema read-back failed. Review it before deploying hooks.');
	console.log('Verified the hidden proposal contact field. Existing records were not changed.');
}

main().catch((error) => {
	console.error(
		error instanceof ClientResponseError
			? `Proposal contact migration failed (PocketBase status ${error.status}).`
			: error instanceof Error
				? error.message
				: 'Proposal contact migration failed.'
	);
	process.exitCode = 1;
});
