import { afterAll, beforeAll, expect, test } from 'bun:test';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer, type Server, type Socket } from 'node:net';
import PocketBase from 'pocketbase';
import { feedbackEmailQueueFields } from '../../scripts/feedback-email-queue-schema';
import { feedbackSubmissionFields } from '../../scripts/feedback-submission-schema';

// End-to-end check of issue #133: a public submission through /api/pure3d/feedback must
// reach SMTP twice, once as the admin alert (BCC to feedbackRecipients) and once as the
// sender's thank-you. A tiny in-process SMTP sink records what PocketBase hands over.
const binary = process.env.PB_TEST_BINARY;
const integration = binary ? test : test.skip;

type Mail = { from: string; to: string[]; data: string };
const mails: Mail[] = [];
let smtp: Server;
let directory: string;
let processHandle: ReturnType<typeof Bun.spawn>;
let origin: string;
let root: PocketBase;

function startSmtpSink(): Promise<number> {
	smtp = createServer((socket: Socket) => {
		let buffer = '';
		let current: Mail = { from: '', to: [], data: '' };
		let inData = false;
		const reply = (line: string) => socket.write(line + '\r\n');
		reply('220 sink ESMTP');
		socket.on('data', (chunk) => {
			buffer += chunk.toString('utf8');
			for (;;) {
				if (inData) {
					const end = buffer.indexOf('\r\n.\r\n');
					if (end < 0) return;
					current.data = buffer.slice(0, end);
					buffer = buffer.slice(end + 5);
					mails.push(current);
					current = { from: '', to: [], data: '' };
					inData = false;
					reply('250 queued');
					continue;
				}
				const newline = buffer.indexOf('\r\n');
				if (newline < 0) return;
				const line = buffer.slice(0, newline);
				buffer = buffer.slice(newline + 2);
				const verb = line.slice(0, 4).toUpperCase();
				if (verb === 'EHLO' || verb === 'HELO') reply('250 sink');
				else if (verb === 'MAIL') {
					current.from = line;
					reply('250 ok');
				} else if (verb === 'RCPT') {
					current.to.push(line.replace(/^RCPT TO:\s*<?([^>]*)>?.*$/i, '$1'));
					reply('250 ok');
				} else if (verb === 'DATA') {
					inData = true;
					reply('354 go ahead');
				} else if (verb === 'QUIT') {
					reply('221 bye');
					socket.end();
				} else reply('250 ok');
			}
		});
	});
	return new Promise((done) =>
		smtp.listen(0, '127.0.0.1', () => done((smtp.address() as { port: number }).port))
	);
}

async function freePort() {
	const socket = createServer();
	await new Promise<void>((done) => socket.listen(0, '127.0.0.1', done));
	const port = (socket.address() as { port: number }).port;
	await new Promise<void>((done) => socket.close(() => done()));
	return port;
}

beforeAll(async () => {
	if (!binary) return;
	const smtpPort = await startSmtpSink();
	directory = await mkdtemp(join(tmpdir(), 'pure3d-feedback-delivery-test-'));
	const hooks = join(directory, 'hooks');
	await mkdir(hooks);
	for (const file of [
		'feedback-email.pb.js',
		'feedback-email-service.cjs',
		'feedback-submission.pb.js'
	])
		await copyFile(resolve('pocketbase/pb_hooks', file), join(hooks, file));
	await copyFile(
		resolve('pocketbase/tests/fixtures/feedback-email.pb.js'),
		join(hooks, '00-feedback-fixture.pb.js')
	);
	const text = (name: string) => ({ name, type: 'text' });
	await writeFile(
		join(hooks, 'feedback-schema.json'),
		JSON.stringify([
			{
				name: 'feedback',
				fields: [
					{
						name: 'status',
						type: 'select',
						required: true,
						maxSelect: 1,
						values: ['draft', 'submitted', 'resolved']
					},
					{ name: 'feedbackHtml', type: 'editor' },
					...[
						'participantName',
						'participantEmail',
						'editionUrl',
						'category',
						'severity',
						'pageUrl',
						'createdBy'
					].map(text),
					{ name: 'browserInfo', type: 'json' },
					{ name: 'images', type: 'file', maxSelect: 20, maxSize: 20 * 1024 * 1024 },
					...feedbackEmailQueueFields,
					...feedbackSubmissionFields
				]
			},
			{ name: 'feedbackRecipients', fields: [{ name: 'email', type: 'email' }] }
		])
	);
	const port = await freePort();
	origin = `http://127.0.0.1:${port}`;
	processHandle = Bun.spawn(
		[
			binary,
			'serve',
			`--http=127.0.0.1:${port}`,
			`--dir=${join(directory, 'data')}`,
			`--hooksDir=${hooks}`,
			`--migrationsDir=${join(directory, 'migrations')}`
		],
		{ env: { PURE3D_FEEDBACK_EMAIL_ENABLED: 'true' }, stdout: 'pipe', stderr: 'pipe' }
	);
	for (let attempt = 0; attempt < 100; attempt++) {
		if (processHandle.exitCode !== null)
			throw new Error(
				'Disposable PB startup failed: ' + (await new Response(processHandle.stderr).text())
			);
		try {
			if ((await fetch(origin + '/api/health')).ok) break;
		} catch {
			/* starting */
		}
		await Bun.sleep(50);
	}
	root = new PocketBase(origin);
	await root
		.collection('_superusers')
		.authWithPassword('root@example.test', 'local-test-password-only');
	await root.settings.update({
		meta: { senderName: 'PURE3D', senderAddress: 'noreply@pure3d.test' },
		smtp: { enabled: true, host: '127.0.0.1', port: smtpPort, tls: false }
	});
	await root.collection('feedbackRecipients').create({ email: 'admin@pure3d.test' });
}, 20000);

afterAll(async () => {
	if (processHandle) {
		processHandle.kill();
		await processHandle.exited;
	}
	smtp?.close();
	if (directory) await rm(directory, { recursive: true, force: true });
});

async function submit(participantEmail: string) {
	const form = new FormData();
	form.set(
		'feedback',
		JSON.stringify({
			participantName: 'Visitor',
			participantEmail,
			editionUrl: '',
			category: 'other',
			severity: 'minor',
			note: 'The viewer is slow on my laptop.',
			pageUrl: 'https://pure3d.eu/editions',
			imageCount: 0
		})
	);
	const response = await fetch(origin + '/api/pure3d/feedback', { method: 'POST', body: form });
	expect(response.status).toBe(201);
}

async function waitForMails(count: number) {
	for (let attempt = 0; attempt < 100 && mails.length < count; attempt++) await Bun.sleep(50);
}

integration(
	'a public submission sends the admin alert and the sender thank-you, and gets a date',
	async () => {
		await submit('visitor@example.test');
		await waitForMails(2);

		const alert = mails.find((mail) => mail.to.includes('admin@pure3d.test'));
		const thanks = mails.find((mail) => mail.to.includes('visitor@example.test'));
		expect(alert?.data).toContain('New Pure3D feedback');
		expect(alert?.data).toContain('visitor@example.test');
		// Admin addresses go in BCC only, so they never appear in the message headers.
		expect(alert?.to).not.toContain('visitor@example.test');
		expect(thanks?.data).toContain('Thank you for your PURE3D feedback');
		expect(thanks?.data).not.toContain('admin@pure3d.test');

		const [record] = (await root.collection('feedback').getFullList()) as Record<string, string>[];
		expect(record.created).not.toBe('');
		expect(record.emailSentAt).not.toBe('');
		expect(record.acknowledgementSentAt).not.toBe('');
	},
	15000
);

integration(
	'a submission without an email still alerts admins and sends no thank-you',
	async () => {
		mails.length = 0;
		await submit('');
		await waitForMails(1);
		await Bun.sleep(300);
		expect(mails).toHaveLength(1);
		expect(mails[0].to).toEqual(['admin@pure3d.test']);
	},
	15000
);
