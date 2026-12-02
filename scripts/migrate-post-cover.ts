#!/usr/bin/env bun
import PocketBase from 'pocketbase';
import { postCoverField } from './cms-schema';

const args = process.argv.slice(2).join(' ');
const production = args === '--apply --production';
if (args !== '--apply' && !production)
	throw new Error('Usage: bun scripts/migrate-post-cover.ts --apply [--production]');

const origin = new URL(
	production
		? process.env.PROD_POCKETBASE_URL || ''
		: process.env.POCKETBASE_URL || 'http://127.0.0.1:60021'
).origin;
const allowed = production
	? ['https://main.57-129-98-223.sslip.io']
	: ['http://127.0.0.1:60021', 'http://localhost:60021'];
if (!allowed.includes(origin)) throw new Error('PocketBase origin is not approved.');

const email = production
	? process.env.POCKETBASE_PRODUCTION_ADMIN_EMAIL
	: process.env.POCKETBASE_ADMIN_EMAIL;
const password = production
	? process.env.POCKETBASE_PRODUCTION_ADMIN_PASSWORD
	: process.env.POCKETBASE_ADMIN_PASSWORD;
if (!email || !password) throw new Error('Environment-specific admin credentials are required.');

const pb = new PocketBase(origin);
await pb.collection('_superusers').authWithPassword(email, password);
const content = await pb.collections.getOne('content');
const existing = content.fields.find((field) => field.name === postCoverField.name);
if (existing) {
	if (existing.type !== postCoverField.type)
		throw new Error('Post cover field has the wrong type.');
	console.log('Post cover field is already installed.');
} else {
	if (production) {
		const key = `post-cover-before-${Date.now()}.zip`;
		await pb.backups.create(key);
		const backup = (await pb.backups.getFullList()).find((entry) => entry.key === key);
		if (!backup || backup.size <= 0)
			throw new Error('Fresh production backup verification failed.');
		console.log(`Verified production backup: ${backup.key} (${backup.size} bytes).`);
		const latest = await pb.collections.getOne('content');
		if (
			latest.id !== content.id ||
			JSON.stringify(latest.fields) !== JSON.stringify(content.fields)
		)
			throw new Error('Content schema changed during backup; retry after reviewing it.');
	}
	await pb.collections.update(content.id, { fields: [...content.fields, postCoverField] });
	const updated = await pb.collections.getOne(content.id);
	if (!updated.fields.some(({ name, type }) => name === postCoverField.name && type === 'bool'))
		throw new Error('Post cover schema read-back failed.');
	console.log('Post cover field installed. No content records were updated.');
}
