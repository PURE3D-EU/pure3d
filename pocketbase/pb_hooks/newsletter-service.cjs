/* eslint-disable no-control-regex -- Reject control characters in email addresses and SMTP subjects. */
// Only route handlers may write newsletter records; collection write rules are locked.
const subscribers = 'newsletter_subscribers';
const campaigns = 'newsletter_campaigns';
const deliveries = 'newsletter_deliveries';
const htmlPrefix = '<!--pure3d:newsletter-html-->';

function find(app, collection, filter, params) {
	const rows = app.findRecordsByFilter(collection, filter, '', 1, 0, params);
	return rows.length ? rows[0] : null;
}
function admin(event) {
	if (
		!event.auth ||
		event.auth.collection().name !== 'users' ||
		event.auth.getString('role') !== 'admin'
	)
		throw new ForbiddenError('Administrator access required.');
}
function mailSettings(app) {
	const settings = app.settings();
	if (!settings.smtp.enabled) throw new ApiError(503, 'Newsletter email is currently unavailable.');
	const url = String(settings.meta.appURL).replace(/\/+$/, '');
	if (
		!/^https:\/\/[^\s?#]+$/.test(url) &&
		!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s?#]*)?$/.test(url)
	)
		throw new ApiError(503, 'Configure the public application URL before sending newsletters.');
	return { settings, url };
}
function send(app, address, subject, text, html = '') {
	const { settings } = mailSettings(app);
	app.newMailClient().send(
		new MailerMessage({
			from: { address: settings.meta.senderAddress, name: settings.meta.senderName },
			to: [{ address }],
			subject,
			text,
			...(html ? { html } : {})
		})
	);
}
function escapeHtml(text) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}
function decodeText(text) {
	const entities = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
	return text.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, entity) => entities[entity]);
}
function richMessage(html) {
	// Accept only the email-safe subset of the shared editor's serialised output.
	// Check nesting as well, so formatting (especially links) cannot leak into the footer.
	const stack = [];
	let text = '';
	let link = '';
	for (const token of html.split(/(<[^<>]*>)/)) {
		if (!token.startsWith('<')) {
			if (token.includes('<')) return null;
			text += decodeText(token);
			continue;
		}
		if (token === '<br>' || token === '<hr>') {
			text += token === '<br>' ? '\n' : '\n\n';
			continue;
		}
		const closing = /^<\/([a-z0-9]+)>$/.exec(token);
		if (closing) {
			const tag = closing[1];
			if (stack.pop() !== tag) return null;
			if (tag === 'a') {
				text += ' (' + decodeText(link) + ')';
				link = '';
			}
			if (/^(p|h[2-4]|blockquote|pre|ul|ol)$/.test(tag)) text += '\n\n';
			if (tag === 'li') text += '\n';
			continue;
		}
		const opening = /^<(p|h[2-4]|blockquote|strong|em|u|s|ul|ol|li|pre|code)>$/.exec(token);
		const anchor =
			/^<a(?: target="_blank"| rel="noopener noreferrer(?: nofollow)?")* href="((?:https?:\/\/|mailto:)[^"<>\s\\\x00-\x1f\x7f]+)"(?: target="_blank"| rel="noopener noreferrer(?: nofollow)?")*>$/i.exec(
				token
			);
		if (opening) {
			stack.push(opening[1]);
			if (opening[1] === 'li') text += '• ';
		} else if (/^<ol start="-?\d+">$/.test(token)) stack.push('ol');
		else if (anchor && !link) {
			stack.push('a');
			link = anchor[1];
		} else return null;
	}
	text = text.replace(/\n{3,}/g, '\n\n').trim();
	return stack.length || !text.replace(/[\s\u200b-\u200d]/g, '') ? null : { html, text };
}
function sendCampaign(app, address, subject, body, footer, unsubscribe = '') {
	const rich = body.startsWith(htmlPrefix) ? richMessage(body.slice(htmlPrefix.length)) : null;
	const text = (rich ? rich.text : body) + '\n\n' + footer;
	const html = rich ? rich.html + '<hr><p>' + escapeHtml(footer) + '</p>' : '';
	send(
		app,
		address,
		subject,
		text + (unsubscribe ? '\nUnsubscribe: ' + unsubscribe : ''),
		html && unsubscribe
			? html + '<p><a href="' + escapeHtml(unsubscribe) + '">Unsubscribe</a></p>'
			: html
	);
}
function limit(event) {
	const store = event.app.store();
	const secret = store.getOrSet('pure3d.newsletter.secret', () => $security.randomString(64));
	const client = $security.hs256(event.realIP(), String(secret));
	const now = Date.now();
	let admitted = false;
	store.setFunc('pure3d.newsletter.limits', (old) => {
		const state = old ? JSON.parse(String(old)) : { clients: {}, requests: [] };
		for (const key of Object.keys(state.clients))
			if (state.clients[key] <= now) delete state.clients[key];
		state.requests = state.requests.filter((time) => time > now - 60000);
		if (!state.clients[client] && state.requests.length < 10) {
			state.clients[client] = now + 60000;
			state.requests.push(now);
			admitted = true;
		}
		return JSON.stringify(state);
	});
	if (!admitted) throw new TooManyRequestsError('Please wait a minute before trying again.');
}
const confirmationCooldown = 15 * 60000;
function issueConfirmation(app, record) {
	const now = Date.now();
	const token = $security.randomString(64);
	record.set('status', 'pending');
	record.set('confirmationHash', $security.sha256(token));
	// Preserve old unsubscribe links across a renewed request.
	if (!record.getString('unsubscribeToken'))
		record.set('unsubscribeToken', $security.randomString(64));
	record.set('confirmationExpires', new Date(now + 86400000).toISOString());
	record.set('requestedAt', new Date(now).toISOString());
	app.save(record);
	return token;
}
function sendConfirmation(app, email, url, token) {
	try {
		send(
			app,
			email,
			'Confirm your PURE3D newsletter subscription',
			'Confirm your email address to receive PURE3D news, editions and open calls:\n\n' +
				url +
				'/newsletter#confirm=' +
				token +
				'\n\nThis link expires in 24 hours. If you did not request this, ignore this email. You will not be subscribed.'
		);
	} catch {
		// Keep the pending record and cooldown: transport errors may still have delivered mail.
		throw new ApiError(
			503,
			'Confirmation email delivery is unconfirmed. Please try again in 15 minutes.'
		);
	}
}
function subscribe(event) {
	const body = event.requestInfo().body;
	if (body.website) return event.json(200, { success: true });
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	if (
		email.length > 254 ||
		!/^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(email)
	)
		throw new BadRequestError('Please enter a valid email address.');
	limit(event);
	const { url } = mailSettings(event.app);
	let token = '';
	event.app.runInTransaction((app) => {
		let record = find(app, subscribers, 'email = {:email}', { email });
		if (
			record &&
			(record.getString('status') === 'subscribed' ||
				Date.parse(record.getString('requestedAt')) > Date.now() - confirmationCooldown)
		)
			return;
		if (!record) record = new Record(app.findCollectionByNameOrId(subscribers));
		record.set('email', email);
		token = issueConfirmation(app, record);
	});
	if (token) sendConfirmation(event.app, email, url, token);
	return event.json(200, { success: true });
}
function resendConfirmation(event) {
	admin(event);
	const { url } = mailSettings(event.app);
	const id = event.request.pathValue('id');
	let email;
	let token;
	event.app.runInTransaction((app) => {
		const record = app.findRecordById(subscribers, id);
		if (record.getString('status') !== 'pending')
			throw new BadRequestError('Only addresses awaiting confirmation can receive a new link.');
		if (Date.parse(record.getString('requestedAt')) > Date.now() - confirmationCooldown)
			throw new TooManyRequestsError('Wait at least 15 minutes between confirmation emails.');
		email = record.getString('email');
		token = issueConfirmation(app, record);
	});
	sendConfirmation(event.app, email, url, token);
	return event.json(200, { success: true });
}
function preference(event, action) {
	const token = event.requestInfo().body.token;
	if (typeof token !== 'string' || !/^[a-zA-Z0-9]{64}$/.test(token))
		throw new BadRequestError('This newsletter link is invalid.');
	event.app.runInTransaction((app) => {
		const confirm = action === 'confirm';
		const record = find(
			app,
			subscribers,
			confirm ? 'confirmationHash = {:token}' : 'unsubscribeToken = {:token}',
			{ token: confirm ? $security.sha256(token) : token }
		);
		if (!record) throw new BadRequestError('This newsletter link is invalid or has expired.');
		if (confirm && record.getString('status') !== 'subscribed') {
			if (
				record.getString('status') !== 'pending' ||
				Date.parse(record.getString('confirmationExpires')) < Date.now()
			)
				throw new BadRequestError('This confirmation link has expired. Please subscribe again.');
			record.set('status', 'subscribed');
			record.set('confirmedAt', new Date().toISOString());
			record.set('consentSource', 'email_confirmation');
			record.set('consentNote', '');
			record.set('consentRecordedBy', '');
			record.set('consentRecordedAt', new Date().toISOString());
			record.set('unsubscribedAt', '');
		} else if (!confirm) {
			record.set('status', 'unsubscribed');
			record.set('confirmationHash', '');
			record.set('unsubscribedAt', new Date().toISOString());
		}
		app.save(record);
	});
	return event.json(200, { success: true });
}
function saveDraft(event) {
	admin(event);
	const body = event.requestInfo().body;
	const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
	const rich = typeof body.bodyHtml === 'string';
	const content = rich
		? htmlPrefix + body.bodyHtml.trim()
		: typeof body.body === 'string'
			? body.body.trim()
			: '';
	if (
		!subject ||
		subject.length > 200 ||
		/[\x00-\x1f\x7f]/.test(subject) ||
		!content ||
		content.length > 20000
	)
		throw new BadRequestError('Enter a subject and message within the length limits.');
	if (rich && !richMessage(content.slice(htmlPrefix.length)))
		throw new BadRequestError(
			'Enter a non-empty message using the editor’s formatting and full web or email addresses for links.'
		);
	let id;
	event.app.runInTransaction((app) => {
		const record = body.id
			? app.findRecordById(campaigns, String(body.id))
			: new Record(app.findCollectionByNameOrId(campaigns));
		if (
			body.id &&
			(record.getString('status') !== 'draft' || record.getString('updated') !== body.version)
		)
			throw new BadRequestError('This newsletter has changed. Reload it before editing.');
		record.set('subject', subject);
		record.set('body', content);
		record.set('status', 'draft');
		app.save(record);
		id = record.id;
	});
	return event.json(200, event.app.findRecordById(campaigns, id));
}
function testEmail(event) {
	admin(event);
	const record = event.app.findRecordById(campaigns, event.request.pathValue('id'));
	try {
		sendCampaign(
			event.app,
			event.auth.getString('email'),
			'[Test] ' + record.getString('subject'),
			record.getString('body'),
			'Test newsletter. Subscriber emails include an unsubscribe link.'
		);
	} catch {
		throw new ApiError(503, 'The test email could not be sent. Check PocketBase mail settings.');
	}
	return event.json(200, { success: true });
}
function progress(app, id) {
	const counts = { pending: 0, sending: 0, sent: 0, failed: 0, skipped: 0 };
	const rows = app.findRecordsByFilter(deliveries, 'campaign = {:id}', '', 1001, 0, { id });
	for (const row of rows) counts[row.getString('status')]++;
	return counts;
}
function sendBatch(event) {
	admin(event);
	const { url } = mailSettings(event.app);
	const id = event.request.pathValue('id');
	const version = event.requestInfo().body.version;
	// Freeze the audience and message atomically, then claim each delivery before SMTP.
	// Failed or interrupted attempts are never automatically retried (SMTP is not transactional).
	event.app.runInTransaction((app) => {
		const campaign = app.findRecordById(campaigns, id);
		if (campaign.getString('status') !== 'draft') return;
		if (campaign.getString('updated') !== version)
			throw new BadRequestError('The draft changed. Reload and review it before sending.');
		const audience = app.findRecordsByFilter(subscribers, 'status = "subscribed"', 'id', 1001, 0);
		if (!audience.length) throw new BadRequestError('There are no confirmed subscribers.');
		if (audience.length > 1000)
			throw new BadRequestError('This simple sender supports up to 1,000 subscribers.');
		for (const person of audience) {
			const delivery = new Record(app.findCollectionByNameOrId(deliveries));
			delivery.set('campaign', id);
			delivery.set('subscriber', person.id);
			delivery.set('status', 'pending');
			app.save(delivery);
		}
		campaign.set('status', 'sending');
		app.save(campaign);
	});
	const campaign = event.app.findRecordById(campaigns, id);
	for (let i = 0; i < 5; i++) {
		let claimed = null;
		event.app.runInTransaction((app) => {
			const row = find(app, deliveries, 'campaign = {:id} && status = "pending"', { id });
			if (!row) return;
			row.set('status', 'sending');
			app.save(row);
			claimed = row.id;
		});
		if (!claimed) break;
		const row = event.app.findRecordById(deliveries, claimed);
		const person = find(event.app, subscribers, 'id = {:id}', { id: row.getString('subscriber') });
		let status = 'skipped';
		if (person && person.getString('status') === 'subscribed') {
			try {
				sendCampaign(
					event.app,
					person.getString('email'),
					campaign.getString('subject'),
					campaign.getString('body'),
					'You received this because you subscribed to the PURE3D newsletter.',
					url + '/newsletter#unsubscribe=' + person.getString('unsubscribeToken')
				);
				status = 'sent';
			} catch {
				status = 'failed';
			}
		}
		row.set('status', status);
		event.app.save(row);
	}
	const counts = progress(event.app, id);
	if (!counts.pending && !counts.sending) {
		campaign.set('status', 'sent');
		event.app.save(campaign);
	}
	return event.json(200, counts);
}
function addSubscriber(event) {
	admin(event);
	const body = event.requestInfo().body;
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	const note = typeof body.consentNote === 'string' ? body.consentNote.trim() : '';
	if (
		email.length > 254 ||
		!/^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(email)
	)
		throw new BadRequestError('Please enter a valid email address.');
	if (body.consent !== true || !note || note.length > 1000)
		throw new BadRequestError('Confirm permission and record where and when consent was given.');
	let alreadySubscribed = false;
	event.app.runInTransaction((app) => {
		let person = find(app, subscribers, 'email = {:email}', { email });
		if (person && person.getString('status') === 'subscribed') {
			alreadySubscribed = true;
			return;
		}
		// Do not silently override a previous unsubscribe, even with an admin assertion.
		if (person && person.getString('status') === 'unsubscribed')
			throw new BadRequestError(
				'This address previously unsubscribed. Ask the person to use the public signup form to subscribe again.'
			);
		if (!person) person = new Record(app.findCollectionByNameOrId(subscribers));
		person.set('email', email);
		person.set('status', 'subscribed');
		person.set('confirmationHash', '');
		person.set('confirmationExpires', '');
		if (!person.getString('unsubscribeToken'))
			person.set('unsubscribeToken', $security.randomString(64));
		person.set('consentSource', 'admin_recorded');
		person.set('consentNote', note);
		person.set('consentRecordedBy', event.auth.id);
		person.set('consentRecordedAt', new Date().toISOString());
		app.save(person);
	});
	return event.json(200, { success: true, alreadySubscribed });
}
function stopSubscriber(event) {
	admin(event);
	event.app.runInTransaction((app) => {
		const person = app.findRecordById(subscribers, event.request.pathValue('id'));
		person.set('status', 'unsubscribed');
		person.set('confirmationHash', '');
		person.set('unsubscribedAt', new Date().toISOString());
		app.save(person);
	});
	return event.json(200, { success: true });
}
module.exports = {
	admin,
	subscribe,
	resendConfirmation,
	preference,
	saveDraft,
	testEmail,
	sendBatch,
	progress,
	addSubscriber,
	stopSubscriber
};
