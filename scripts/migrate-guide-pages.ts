#!/usr/bin/env bun
// Data only: never run the schema bootstrap against an established CMS.
import { createHash } from 'node:crypto';
import PocketBase from 'pocketbase';
import { authoringDrafts, guideLanding } from './guide-pages';
import { verifiedProductionBackup } from './production-backup';

const args = process.argv.slice(2);
if (args.some((arg) => !['--production', '--apply'].includes(arg)))
	throw new Error('Usage: bun --env-file=.env scripts/migrate-guide-pages.ts [--production] [--apply]');
const production = args.includes('--production');
const apply = args.includes('--apply');
const origin = production ? 'https://main.57-129-98-223.sslip.io' : 'http://127.0.0.1:60021';
if (production && new URL(process.env.PROD_POCKETBASE_URL || '').origin !== origin)
	throw new Error('Production origin must match the approved OVH backend.');
const email = production
	? process.env.POCKETBASE_PRODUCTION_ADMIN_EMAIL
	: process.env.POCKETBASE_ADMIN_EMAIL;
const password = production
	? process.env.POCKETBASE_PRODUCTION_ADMIN_PASSWORD
	: process.env.POCKETBASE_ADMIN_PASSWORD;
if (!email || !password) throw new Error('Environment-specific admin credentials are required.');

const pb = new PocketBase(origin);
pb.beforeSend = (url, options) => ({ url, options: { ...options, redirect: 'error' } });
await pb.collection('_superusers').authWithPassword(email, password);
const schema = await pb.collections.getOne('content');
const read = 'isPublished = true || (@request.auth.id != "" && @request.auth.role = "admin")';
if (schema.listRule !== read || schema.viewRule !== read)
	throw new Error('Unexpected content privacy rules. Review before provisioning drafts.');
if (!schema.indexes.some((index) => index.includes('UNIQUE INDEX idx_content_guide_slug ')))
	throw new Error('Expected the unique guide slug index.');

const content = pb.collection('content');
const filter = pb.filter(
	'(layout = "guide" && (slug = {:root} || slug = {:chapter})) || id = {:id}',
	{ root: guideLanding.slug, chapter: authoringDrafts.slug, id: authoringDrafts.id }
);
const snapshot = () => content.getFullList({ filter, sort: 'id' });
const rows = await snapshot();
const root = rows.find((row) => row.layout === 'guide' && row.slug === guideLanding.slug);
if (!root || root.kind !== 'page' || root.parent || !root.updated)
	throw new Error('Expected an existing, versioned documentation root. Review the CMS first.');
const chapter = rows.find((row) => row.id !== root.id);
if (
	rows.length > 2 ||
	root.id === authoringDrafts.id ||
	(chapter &&
		(chapter.kind !== 'page' ||
			chapter.layout !== 'guide' ||
			chapter.slug !== authoringDrafts.slug ||
			chapter.parent !== root.id ||
			chapter.isPublished !== false))
)
	throw new Error('Authoring ID, slug, parent or publication conflict. Review in Admin → Content.');

// Exact shipped bodies only (initial, British English, optional ORCID). A seeded flag
// does not prove that a page is still untouched.
const legacy = new Set([
	'284b1307a786d42ef463f308f67ee783bbd11d3a153ff37b5649096373d8b63f',
	'6135bb052d089797d9da5e40cf4a61199d5169fa2cb1d76830bb93b3c85b9638',
	'c5b3b0a5b371f7fd2c773cbed3b622a909014cf4a0665612d4e761b84064bdbd'
]);
const replace = legacy.has(createHash('sha256').update(root.body).digest('hex'));
console.log(`${origin} · ${apply ? 'Apply' : 'Dry run'} · documentation ${root.id} ${root.updated}`);
console.log(
	replace
		? 'Upgrade exact legacy landing seed, retaining publication and metadata.'
		: root.body === guideLanding.body
			? 'Landing already provisioned.'
			: 'Custom landing preserved. Review its formatting in Admin → Content before rollout.'
);
console.log(chapter ? 'Existing authoring draft preserved.' : 'Create unpublished authoring draft.');
if (!apply || (!replace && chapter)) process.exit(0);

if (production) await verifiedProductionBackup(pb, 'guide-pages-before');
if (JSON.stringify(await snapshot()) !== JSON.stringify(rows))
	throw new Error('Guide records changed since preflight. Review before retrying.');
if (!chapter) {
	const draft = { ...authoringDrafts, parent: root.id };
	await content.create(draft);
	const saved = await content.getOne(draft.id);
	if (Object.entries(draft).some(([field, value]) => saved[field] !== value))
		throw new Error('Draft read-back mismatch. Review before retrying.');
	console.log(`Created and verified unpublished guide ${draft.id}.`);
}
if (replace) {
	await content.update(
		root.id,
		{ body: guideLanding.body },
		{ headers: { 'X-Pure3D-Content-Version': root.updated } }
	);
	const saved = await content.getOne(root.id);
	if (saved.body !== guideLanding.body || saved.isPublished !== root.isPublished)
		throw new Error('Landing read-back mismatch. Review before retrying.');
	console.log(`Updated and verified landing ${root.id}.`);
}
