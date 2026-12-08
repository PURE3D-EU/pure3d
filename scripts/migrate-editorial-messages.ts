#!/usr/bin/env bun
import PocketBase, { ClientResponseError } from 'pocketbase';
import { ensureEditorialMessages } from './editorial-messages-schema';
import { verifiedProductionBackup } from './production-backup';

async function main() {
	const args = process.argv.slice(2).join(' ');
	if (!['', '--apply', '--apply --production'].includes(args))
		throw new Error('Usage: bun scripts/migrate-editorial-messages.ts [--apply [--production]]');
	if (!args) {
		console.log('Dry run: add server-only editorialMessages; existing collections unchanged.');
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
	pb.beforeSend = (target, options) => ({
		url: target,
		options: { ...options, redirect: 'error' }
	});
	await pb.collection('_superusers').authWithPassword(email, password);
	const editions = await pb.collections.getOne('editions');
	const added = await ensureEditorialMessages(
		pb,
		editions.id,
		production ? () => verifiedProductionBackup(pb, 'editorial-messages-before') : undefined
	);
	console.log(
		added
			? 'Created server-only editorialMessages. Install the proposal-messages hooks before use.'
			: 'Verified existing server-only editorialMessages.'
	);
}

main().catch((error) => {
	console.error(
		error instanceof ClientResponseError
			? `Editorial correspondence migration failed (PocketBase status ${error.status}).`
			: error instanceof Error
				? error.message
				: 'Editorial correspondence migration failed.'
	);
	process.exitCode = 1;
});
