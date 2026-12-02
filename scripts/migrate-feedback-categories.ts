#!/usr/bin/env bun
import PocketBase from 'pocketbase';
import { feedbackCategoryOptions } from '../src/lib/feedback-categories';

const args = process.argv.slice(2).join(' ');
const production = args === '--apply --production';
if (args !== '--apply' && !production)
	throw new Error('Usage: bun scripts/migrate-feedback-categories.ts --apply [--production]');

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
const collection = await pb.collections.getOne('feedback');
const category = collection.fields.find((field) => field.name === 'category');
if (!category || category.type !== 'select' || !Array.isArray(category.values))
	throw new Error('Expected the feedback category select field.');
const added = feedbackCategoryOptions
	.map(({ value }) => value)
	.filter((value) => !category.values.includes(value));
if (!added.length) {
	console.log('Feedback categories are already installed.');
} else {
	if (production) {
		const key = `feedback-categories-before-${Date.now()}.zip`;
		await pb.backups.create(key);
		const backup = (await pb.backups.getFullList()).find((entry) => entry.key === key);
		if (!backup || backup.size <= 0)
			throw new Error('Fresh production backup verification failed.');
		console.log(`Verified production backup: ${backup.key} (${backup.size} bytes).`);
		const latest = await pb.collections.getOne('feedback');
		if (
			latest.id !== collection.id ||
			JSON.stringify(latest.fields) !== JSON.stringify(collection.fields)
		)
			throw new Error('Feedback schema changed during backup; retry after reviewing it.');
	}

	const values = [...category.values, ...added];
	await pb.collections.update(collection.id, {
		fields: collection.fields.map((field) => (field === category ? { ...field, values } : field))
	});
	const updated = await pb.collections.getOne(collection.id);
	const actual = updated.fields.find((field) => field.name === 'category');
	if (actual?.id !== category.id || !values.every((value) => actual?.values?.includes(value)))
		throw new Error('Feedback categories schema read-back failed.');
	console.log('Feedback categories installed. Existing feedback records were not changed.');
}
