#!/usr/bin/env bun
/**
 * Brand PocketBase's built-in auth emails (verification, password reset, email change, OTP and
 * login alerts) as PURE3D instead of PocketBase's default "Acme".
 *
 * PocketBase fills {APP_NAME} in every auth template from Settings > Application name, which
 * defaults to "Acme". This script sets the application and sender name, and replaces any literal
 * "Acme" left in the auth collections' templates with {APP_NAME}. Links, sender address, SMTP and
 * APP_URL are never changed.
 *
 * Dry run (default, no writes):  bun --env-file=.env scripts/configure-auth-emails.ts
 * Apply:                         bun --env-file=.env scripts/configure-auth-emails.ts --apply
 * Production:                    add --production (uses PROD_POCKETBASE_URL and the
 *                                POCKETBASE_PRODUCTION_ADMIN_* credentials; needs explicit approval)
 * Local:                         POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL, POCKETBASE_ADMIN_PASSWORD
 */
import PocketBase from 'pocketbase';

export const BRAND_NAME = 'PURE3D';
const PRODUCTION_ORIGIN = 'https://main.57-129-98-223.sslip.io';
const TEMPLATE_KEYS = [
	'verificationTemplate',
	'resetPasswordTemplate',
	'confirmEmailChangeTemplate'
] as const;
const NESTED_TEMPLATE_KEYS = ['otp', 'authAlert'] as const;

type Template = { subject: string; body: string };
type AuthCollection = Record<string, unknown> & { id: string; name: string; type: string };

export function rebrandTemplate(template: Template | undefined): Template | undefined {
	if (!template) return undefined;
	const fix = (text: string) => text.replace(/\bAcme\b/g, '{APP_NAME}');
	const next = { subject: fix(template.subject ?? ''), body: fix(template.body ?? '') };
	return next.subject === template.subject && next.body === template.body ? undefined : next;
}

export function collectionTemplatePatch(collection: AuthCollection) {
	const patch: Record<string, unknown> = {};
	for (const key of TEMPLATE_KEYS) {
		const next = rebrandTemplate(collection[key] as Template | undefined);
		if (next) patch[key] = next;
	}
	for (const key of NESTED_TEMPLATE_KEYS) {
		const options = collection[key] as { emailTemplate?: Template } | undefined;
		const next = rebrandTemplate(options?.emailTemplate);
		if (options && next) patch[key] = { ...options, emailTemplate: next };
	}
	return patch;
}

function connection(production: boolean) {
	const url = production ? process.env.PROD_POCKETBASE_URL : process.env.POCKETBASE_URL;
	const email = production
		? process.env.POCKETBASE_PRODUCTION_ADMIN_EMAIL
		: process.env.POCKETBASE_ADMIN_EMAIL;
	const password = production
		? process.env.POCKETBASE_PRODUCTION_ADMIN_PASSWORD
		: process.env.POCKETBASE_ADMIN_PASSWORD;
	if (!url || !email || !password) throw new Error('Missing PocketBase URL or admin credentials');
	if (production && new URL(url).origin !== PRODUCTION_ORIGIN)
		throw new Error(`PROD_POCKETBASE_URL must be ${PRODUCTION_ORIGIN}`);
	return { url, email, password };
}

async function main() {
	const apply = process.argv.includes('--apply');
	const production = process.argv.includes('--production');
	const { url, email, password } = connection(production);
	const pb = new PocketBase(url);
	pb.autoCancellation(false);
	await pb.collection('_superusers').authWithPassword(email, password);
	console.log(`${apply ? 'Applying' : 'Dry run'} on ${new URL(url).origin}`);

	const settings = await pb.settings.getAll();
	const meta = settings.meta as Record<string, unknown>;
	const metaPatch: Record<string, unknown> = {};
	if (meta.appName !== BRAND_NAME) metaPatch.appName = BRAND_NAME;
	if (meta.senderName !== BRAND_NAME) metaPatch.senderName = BRAND_NAME;
	for (const [key, value] of Object.entries(metaPatch))
		console.log(`settings.meta.${key}: ${JSON.stringify(meta[key])} -> ${JSON.stringify(value)}`);
	if (String(meta.appURL ?? '').includes('localhost'))
		console.warn(`Warning: appURL is ${meta.appURL}; email links will point there.`);

	const collections = (await pb.collections.getFullList()) as unknown as AuthCollection[];
	const patches = collections
		.filter((collection) => collection.type === 'auth')
		.map((collection) => ({ collection, patch: collectionTemplatePatch(collection) }))
		.filter(({ patch }) => Object.keys(patch).length);
	for (const { collection, patch } of patches)
		console.log(`${collection.name}: replace "Acme" in ${Object.keys(patch).join(', ')}`);

	if (!Object.keys(metaPatch).length && !patches.length) {
		console.log('Auth emails already branded; nothing to change.');
		return;
	}
	if (!apply) {
		console.log('Dry run only. Re-run with --apply to write these changes.');
		return;
	}
	if (Object.keys(metaPatch).length) await pb.settings.update({ meta: { ...meta, ...metaPatch } });
	for (const { collection, patch } of patches) await pb.collections.update(collection.id, patch);

	const after = (await pb.settings.getAll()).meta as Record<string, unknown>;
	if (after.appName !== BRAND_NAME || after.senderName !== BRAND_NAME)
		throw new Error('Read-back failed: application or sender name not updated');
	for (const { collection } of patches) {
		const reread = (await pb.collections.getOne(collection.id)) as unknown as AuthCollection;
		if (Object.keys(collectionTemplatePatch(reread)).length)
			throw new Error(`Read-back failed: ${collection.name} templates still mention Acme`);
	}
	console.log(`Done: auth emails now say ${BRAND_NAME}.`);
}

if (import.meta.main) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	});
}
