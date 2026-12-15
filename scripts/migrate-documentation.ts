#!/usr/bin/env bun
/**
 * Migration: Documentation Pages
 *
 * Seeds documentation as guide pages in the shared content library.
 *
 * Idempotent — safe to re-run.
 *
 * Run: bun scripts/migrate-documentation.ts
 */

import PocketBase from 'pocketbase';
import { setupCms } from './cms-schema';
import { authoringDrafts } from './guide-pages';
const PB_URL = process.env.POCKETBASE_URL || 'http://pocketbase:8090';
const ADMIN_EMAIL =
	process.env.POCKETBASE_ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL || 'admin@admin.local';
const ADMIN_PASSWORD =
	process.env.POCKETBASE_ADMIN_PASSWORD || process.env.PB_ADMIN_PASSWORD || '1234567890';

let authToken = '';

async function authenticate() {
	const response = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			identity: ADMIN_EMAIL,
			password: ADMIN_PASSWORD
		})
	});

	if (!response.ok) {
		throw new Error(`Auth failed: ${await response.text()}`);
	}

	const data = await response.json();
	authToken = data.token;
	console.log('Authenticated as superuser\n');
}

async function apiRequest(path: string, method = 'GET', body?: unknown) {
	const response = await fetch(`${PB_URL}${path}`, {
		method,
		headers: {
			'Content-Type': 'application/json',
			Authorization: authToken
		},
		body: body ? JSON.stringify(body) : undefined
	});

	const text = await response.text();
	if (!response.ok) {
		throw new Error(`${method} ${path} failed (${response.status}): ${text}`);
	}
	return text ? JSON.parse(text) : null;
}

// --- Step 0: Add 'documentation' to auditLog targetType values ---
async function updateAuditLogTargetType() {
	console.log('--- Step 0: Update auditLog targetType field ---');

	try {
		const collection = await apiRequest('/api/collections/auditLog');
		const fields = collection.fields || [];
		const targetTypeField = fields.find((f: { name: string }) => f.name === 'targetType');

		if (!targetTypeField) {
			console.log('  targetType field not found on auditLog, skipping\n');
			return;
		}

		const values: string[] = targetTypeField.values || [];
		if (values.includes('documentation')) {
			console.log('  targetType already includes "documentation", skipping\n');
			return;
		}

		values.push('documentation');
		targetTypeField.values = values;
		await apiRequest(`/api/collections/${collection.id}`, 'PATCH', { fields });
		console.log('  Added "documentation" to auditLog targetType values\n');
	} catch (e) {
		console.log(`  Warning: could not update auditLog: ${e}\n`);
	}
}

// --- Step 0b: Ensure autodate fields on auditLog and notifications ---
async function ensureAutodateFields() {
	console.log('--- Step 0b: Ensure autodate fields on collections ---');

	for (const name of [
		'auditLog',
		'notifications',
		'reviewAssignments',
		'editionReviews',
		'editionUsers',
		'editions',
		'collections'
	]) {
		try {
			const collection = await apiRequest(`/api/collections/${name}`);
			const fields = collection.fields || [];
			let changed = false;

			if (!fields.find((f: { name: string }) => f.name === 'created')) {
				fields.push({ name: 'created', type: 'autodate', onCreate: true, onUpdate: false });
				changed = true;
			}
			if (!fields.find((f: { name: string }) => f.name === 'updated')) {
				fields.push({ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true });
				changed = true;
			}

			if (changed) {
				await apiRequest(`/api/collections/${collection.id}`, 'PATCH', { fields });
				console.log(`  Added autodate fields to ${name}`);
			} else {
				console.log(`  ${name} already has autodate fields, skipping`);
			}
		} catch (e) {
			console.log(`  Warning: could not update ${name}: ${e}`);
		}
	}
	console.log('');
}

// --- Step 1: Create documentation collection ---
async function createDocumentationCollection() {
	const pb = new PocketBase(PB_URL);
	pb.authStore.save(authToken, null);
	await setupCms(pb);
}

// --- Step 2: Seed initial documentation pages ---
const SEED_PAGES = [
	{
		title: 'About',
		slug: 'about',
		order: 0,
		isPublished: true,
		summary: 'About PURE3D and 3D scholarly editions.',
		content: `<h2>What is PURE3D?</h2>
<p>PURE3D is a national infrastructure dedicated to the publication and preservation of 3D scholarship, spearheaded by Dr. Costas Papadopoulos and Prof. Susan Schreibman at Maastricht University, The Netherlands. The project aims to redefine how 3D cultural heritage and scholarly outputs are presented, preserved, and evaluated, fostering innovation in 3D-based research across the humanities and social sciences. Unlike traditional practices where 3D models are often detached from scholarly narratives, PURE3D integrates these models as primary scholarly outputs. By contextualising them with annotations, multimedia content, and metadata, PURE3D transforms them into multimodal resources that are impossible to replicate in print. This approach not only enhances accessibility but also ensures that both the models and their interpretative processes become part of the academic record.</p>
<p>Phase 1 (2020-2024): Funded by the Platform Digitale Infrastructuur - Social Sciences &amp; Humanities (PDI-SSH), this phase focused on developing the foundational infrastructure through pilot projects. These pilots informed user requirements and helped build a collaborative community of researchers to co-develop, test, and use the platform. Supported by NWO's Open Science Fund, a follow-up project, OPER3D (2024), explores workflows for peer review and evaluation of 3D scholarly editions, transforming PURE3D into a robust publication infrastructure.</p>
<p>Future Developments (2025-2028): Funding from the Lorentz Centre/eScience Center will allow the project team to investigate the concept of paradata - the documentation of decision-making processes in creating 3D models - and its application within PURE3D. This also includes bringing together a group of 25 scholars for a workshop hosted at the Lorentz Centre in September 2025. Additional support from the eScience Centre through the Open eScience Call will also enable the infrastructure to integrate advanced analytical tools to enhance the scholarly potential of 3D Scholarly Editions.</p>
<p>To learn more about PURE3D's mission and ongoing developments, visit the <a href="https://pure3d.eu/">PURE3D website</a>.</p>
<h2>What is a PURE3D Project?</h2>
<p>A 3D model can be turned into a 3D Scholarly Edition. However, a project may have more than a single edition. Therefore, PURE3D allows authors to develop a series of editions grouped together under a thematic project. For example, our project 'Let there be light' developed by the Netherlands Mijnmusem consists of several 3D Scholarly editions of mining lamps. This allows for better categorisation and retrieval of editions and can provide better search options in the future.</p>
<h2>What is a 3D Scholarly Edition?</h2>
<p>A 3D Scholarly Edition is an innovative form of digital publication where 3D models serve as the primary "text", accompanied by rich contextual, interpretative, and process-oriented information. Unlike traditional scholarly outputs that separate 3D models from their corresponding research narratives, 3DSEs integrate these elements into a unified, interactive environment designed to enhance scholarly communication and knowledge production.</p>
<h2>Publish a 3D Scholarly Edition</h2>
<p>Are you interested in turning your 3D model into a peer-reviewed 3D scholarly edition? You can find <a href="/documentation/submission">instructions for authors and submission guidelines</a>, <a href="/documentation/review">evaluation criteria</a>, and <a href="/documentation/examples">examples of already published 3D Scholarly Editions</a> on our documentation pages.</p>`
	},
	{
		title: 'Submission Guidelines',
		slug: 'submission',
		order: 1,
		isPublished: true,
		summary: 'How to submit a 3D scholarly edition to PURE3D.',
		content: `<h2>Submitting Your 3D Scholarly Edition</h2>
<p>PURE3D welcomes submissions of 3D scholarly editions from researchers across the humanities and social sciences. This guide walks you through the submission process.</p>
<h3>Before You Begin</h3>
<ul>
<li>Ensure your 3D model is in a supported format (GLB, GLTF, OBJ, or PLY)</li>
<li>Prepare your annotations and contextual materials</li>
<li>Review our <a href="/documentation/evaluation">evaluation criteria</a></li>
</ul>
<h3>Submission Process</h3>
<ol>
<li>Create an account on the PURE3D platform</li>
<li>Start a new project and create an edition</li>
<li>Upload your 3D model and add annotations, articles, and tours</li>
<li>Submit your edition for peer review</li>
</ol>
<p>For detailed instructions on using the platform, see the <a href="/documentation/platform-guide">Platform Guide</a>.</p>`
	},
	{
		title: 'Evaluation Criteria',
		slug: 'evaluation',
		order: 2,
		isPublished: true,
		summary: 'Criteria used to evaluate 3D scholarly editions.',
		content: `<h2>Evaluation Criteria</h2>
<p>All submissions to PURE3D undergo peer review. Reviewers assess editions against the following criteria.</p>
<h3>Scholarly Merit</h3>
<ul>
<li>Originality and significance of the research contribution</li>
<li>Quality and depth of the scholarly argument</li>
<li>Appropriate use of 3D as a medium for the research question</li>
</ul>
<h3>Technical Quality</h3>
<ul>
<li>Model accuracy and resolution</li>
<li>Appropriate use of annotations and contextual materials</li>
<li>Navigation and user experience</li>
</ul>
<h3>Documentation</h3>
<ul>
<li>Completeness of paradata (decision-making documentation)</li>
<li>Metadata quality and standards compliance</li>
<li>Citation and attribution practices</li>
</ul>`
	},
	{
		title: 'Review Process',
		slug: 'review',
		order: 3,
		isPublished: true,
		summary: 'How the peer review process works for 3D editions.',
		content: `<h2>Peer Review Process</h2>
<p>PURE3D uses a structured multi-stage peer review process to ensure the quality of published 3D scholarly editions.</p>
<h3>Review Stages</h3>
<ol>
<li><strong>Concept Review</strong> — An initial assessment of the project proposal and its suitability for PURE3D.</li>
<li><strong>Alpha Review</strong> — Review of the first complete draft, focusing on scholarly content and technical implementation.</li>
<li><strong>Final Review</strong> — Assessment of the revised edition, ensuring all feedback has been addressed.</li>
</ol>
<h3>For Reviewers</h3>
<p>If you have been invited as a reviewer, you can access your assignments from the <strong>My Work</strong> page. Each assignment includes the edition to review, the evaluation criteria, and a feedback form.</p>
<h3>Timeline</h3>
<p>Each review stage typically takes 2–4 weeks. Authors receive detailed feedback and have the opportunity to revise their work between stages.</p>`
	},
	{
		title: 'Platform Guide',
		slug: 'platform-guide',
		order: 4,
		isPublished: true,
		summary: 'How to use the PURE3D platform for creating and managing editions.',
		content: `<h2>Platform Guide</h2>
<p>This guide covers the key features of the PURE3D platform for authors and editors.</p>
<h3>Getting Started</h3>
<ol>
<li>Register for an account and complete your profile</li>
<li>Create a new project from the dashboard</li>
<li>Add an edition to your project</li>
</ol>
<h3>Working with the 3D Viewer</h3>
<p>The PURE3D viewer is based on Voyager, a powerful tool for presenting and annotating 3D models. Key features include:</p>
<ul>
<li><strong>Annotations</strong> — Add interactive annotations to specific points on your model</li>
<li><strong>Articles</strong> — Write rich text articles that accompany your edition</li>
<li><strong>Tours</strong> — Create guided tours that walk viewers through your edition</li>
</ul>
<h3>Managing Your Edition</h3>
<p>Track the status of your edition from the dashboard. You can edit, preview, and submit your work at any stage.</p>`
	},
	{
		title: 'Tutorials',
		slug: 'tutorials',
		order: 5,
		isPublished: true,
		summary: 'Step-by-step tutorials for common tasks on PURE3D.',
		content: `<h2>Tutorials</h2>
<p>Step-by-step guides to help you get the most out of PURE3D.</p>
<h3>Creating Your First Edition</h3>
<p>Learn how to create a project, upload a 3D model, and publish your first edition. See the <a href="/documentation/platform-guide">Platform Guide</a> for an overview of the tools available.</p>
<h3>Adding Annotations</h3>
<p>Annotations are the core of a 3D scholarly edition. They allow you to attach interpretive content directly to points on your model.</p>
<h3>Writing Articles</h3>
<p>Articles provide space for extended scholarly discussion that accompanies your 3D edition.</p>
<h3>Building a Tour</h3>
<p>Tours guide viewers through your edition in a structured sequence, highlighting key features and arguments.</p>
<p>More tutorials will be added as the platform evolves. If you have suggestions, please contact the PURE3D team.</p>`
	},
	{
		title: 'FAQ',
		slug: 'faq',
		order: 6,
		isPublished: true,
		summary: 'Frequently asked questions about PURE3D.',
		content: `<h2>Frequently Asked Questions</h2>
<h3>What file formats are supported?</h3>
<p>PURE3D supports GLB, GLTF, OBJ, and PLY formats for 3D models.</p>
<h3>Is there a file size limit?</h3>
<p>We recommend keeping individual model files under 100MB for optimal loading performance. Contact the team if you need to work with larger files.</p>
<h3>Can I update my edition after publication?</h3>
<p>Published editions are versioned. You can create a new version of your edition with updates while preserving the original published version.</p>
<h3>How long does peer review take?</h3>
<p>Each review stage typically takes 2–4 weeks. The complete process from submission to publication usually spans 2–3 months.</p>
<h3>Who can I contact for support?</h3>
<p>For technical support or questions about the platform, contact the PURE3D team through the platform or visit <a href="https://pure3d.eu/">pure3d.eu</a>.</p>`
	},
	{
		title: 'Examples',
		slug: 'examples',
		order: 7,
		isPublished: true,
		summary: 'Examples of published 3D scholarly editions.',
		content: `<h2>Published 3D Scholarly Editions</h2>
<p>Browse examples of 3D scholarly editions published through PURE3D to see what is possible with the platform.</p>
<h3>Featured Editions</h3>
<p>Published editions can be found in the <a href="/collections">Collections</a> section of the platform. Each edition demonstrates different approaches to 3D scholarship.</p>
<h3>What Makes a Good Edition</h3>
<ul>
<li><strong>Rich annotations</strong> — Meaningful annotations that connect the 3D model to the scholarly narrative</li>
<li><strong>Contextual articles</strong> — Well-written articles that provide depth and context</li>
<li><strong>Guided tours</strong> — Tours that help viewers understand the key arguments</li>
<li><strong>Complete paradata</strong> — Transparent documentation of modelling decisions</li>
</ul>
<p>We encourage prospective authors to review existing editions before starting their own submissions. For submission guidelines, see the <a href="/documentation/submission">Submission Guidelines</a>.</p>`
	},
	{ ...authoringDrafts, content: authoringDrafts.body }
];

async function seedDocumentationPages() {
	console.log('--- Step 2: Seed documentation pages ---');
	const root = (
		await apiRequest(
			`/api/collections/content/records?filter=${encodeURIComponent('layout = "guide" && slug = "documentation"')}`
		)
	).items[0];
	if (root.documentationSeeded) {
		console.log('  Guide library already initialised; preserving editorial changes.');
		return;
	}

	for (const page of SEED_PAGES) {
		const existing = await apiRequest(
			`/api/collections/content/records?filter=${encodeURIComponent(`layout = "guide" && slug = "${page.slug}"`)}&fields=id,slug`
		);
		if (existing.items.length > 0) {
			console.log(`  "${page.title}" (${page.slug}) already exists, skipping`);
			continue;
		}

		const { content, ...fields } = page;
		await apiRequest('/api/collections/content/records', 'POST', {
			...fields,
			kind: 'page',
			layout: 'guide',
			body: content,
			section: 'publish',
			parent: root.id
		});
		console.log(`  Seeded "${page.title}" (${page.slug})`);
	}

	await apiRequest(`/api/collections/content/records/${root.id}`, 'PATCH', {
		documentationSeeded: true
	});
	console.log('');
}

// --- Main ---
async function main() {
	console.log('Documentation Pages Migration\n');
	console.log(`PocketBase URL: ${PB_URL}\n`);

	await authenticate();
	await updateAuditLogTargetType();
	await ensureAutodateFields();
	await createDocumentationCollection();
	await seedDocumentationPages();

	console.log('Migration complete!');
}

main().catch((err) => {
	console.error('Migration failed:', err);
	process.exit(1);
});
