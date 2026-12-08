#!/usr/bin/env bun
import PocketBase, { ClientResponseError } from 'pocketbase';
import {
	feedbackSubmissionFields,
	planFeedbackSubmissionSchema
} from './feedback-submission-schema';
import { verifiedProductionBackup } from './production-backup';

async function main() {
	const args = process.argv.slice(2).join(' ');
	if (args !== '' && args !== '--apply' && args !== '--apply --production')
		throw new Error('Usage: bun scripts/migrate-feedback-submissions.ts [--apply [--production]]');
	if (!args) {
		console.log(
			'Dry run: add missing feedback fields: ' +
				feedbackSubmissionFields.map((field) => field.name).join(', ') +
				'. No record dates are backfilled and no mail is sent.'
		);
	} else {
		const production = args === '--apply --production';
		const target = new URL(
			production
				? process.env.PROD_POCKETBASE_URL || ''
				: process.env.POCKETBASE_URL || 'http://127.0.0.1:60021'
		);
		const origin = target.origin;
		const allowed = production
			? ['https://main.57-129-98-223.sslip.io']
			: ['http://127.0.0.1:60021', 'http://localhost:60021'];
		if (!allowed.includes(origin) || target.href !== `${origin}/`)
			throw new Error('PocketBase origin is not approved.');

		const email = production
			? process.env.POCKETBASE_PRODUCTION_ADMIN_EMAIL
			: process.env.POCKETBASE_ADMIN_EMAIL;
		const password = production
			? process.env.POCKETBASE_PRODUCTION_ADMIN_PASSWORD
			: process.env.POCKETBASE_ADMIN_PASSWORD;
		if (!email || !password)
			throw new Error('Environment-specific admin credentials are required.');

		const pb = new PocketBase(origin);
		pb.beforeSend = (url, options) => ({ url, options: { ...options, redirect: 'error' } });
		await pb.collection('_superusers').authWithPassword(email, password);
		const collection = await pb.collections.getOne('feedback');
		const plan = planFeedbackSubmissionSchema(collection.fields);
		if (!plan.changed) {
			console.log('Feedback submission schema is already installed.');
		} else {
			if (production) await verifiedProductionBackup(pb, 'feedback-submissions-before');
			const latest = await pb.collections.getOne(collection.id);
			if (JSON.stringify(latest) !== JSON.stringify(collection))
				throw new Error('Feedback schema changed; retry after reviewing it.');
			await pb.collections.update(collection.id, { fields: plan.fields });
			const updated = await pb.collections.getOne(collection.id);
			if (JSON.stringify(updated.indexes) !== JSON.stringify(collection.indexes))
				throw new Error('Feedback indexes unexpectedly changed.');
			for (const expected of plan.fields) {
				const actual = updated.fields.find((field) => field.name === expected.name);
				if (
					!actual ||
					Object.entries(expected).some(
						([key, value]) => JSON.stringify(actual[key]) !== JSON.stringify(value)
					)
				)
					throw new Error(`Feedback schema read-back failed for ${String(expected.name)}.`);
			}
			console.log(
				'Feedback submission schema installed. Existing feedback records were not changed.'
			);
		}
	}
}

main().catch((error) => {
	console.error(
		error instanceof ClientResponseError
			? `Feedback migration failed (PocketBase status ${error.status}). Inspect state before retrying.`
			: error instanceof Error
				? error.message
				: 'Feedback migration failed.'
	);
	process.exitCode = 1;
});
