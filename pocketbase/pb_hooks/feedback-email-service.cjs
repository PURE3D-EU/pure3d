function plainText(value) {
	return String(value || '')
		.replace(/&nbsp;/g, ' ')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&(amp|lt|gt);/g, (_, entity) => ({ amp: '&', lt: '<', gt: '>' })[entity])
		.replace(/\s+/g, ' ')
		.trim();
}
function shouldQueue(previousStatus, currentStatus) {
	return (previousStatus === '' || previousStatus === 'draft') && currentStatus === 'submitted';
}
function deliveryEnabled(environmentValue, smtpEnabled) {
	return environmentValue === 'true' && smtpEnabled === true;
}
function queueState(previousStatus, currentStatus, now, original, enabled) {
	if (!enabled || !shouldQueue(previousStatus, currentStatus)) return original;
	return { emailQueuedAt: now, emailAttemptedAt: '', emailSentAt: '', emailAttempts: 0 };
}
function createDelivery(feedback, recipientEmails) {
	const severity = feedback.severity || 'minor';
	return {
		subject: 'New Pure3D feedback (' + severity + ')',
		body: [
			'New Pure3D feedback was submitted.',
			'',
			'Participant: ' + (feedback.participantName || 'Anonymous'),
			'Participant email: ' + (feedback.participantEmail || 'Not provided'),
			'Category: ' + (feedback.category || 'other'),
			'Severity: ' + severity,
			'Page: ' + (feedback.pageUrl || feedback.editionUrl || 'Not provided'),
			'',
			plainText(feedback.feedbackHtml) || 'No written feedback.'
		].join('\n'),
		recipients: recipientEmails.filter(Boolean)
	};
}

// Make one immediate attempt after the submission commits. Only update mail metadata so
// a slow send cannot overwrite changes someone makes to the feedback in the meantime.
function sendSubmittedFeedback(app, feedback) {
	try {
		const queuedAt = feedback.getString('emailQueuedAt');
		if (!queuedAt || feedback.getString('status') !== 'submitted') return;
		const settings = app.settings();
		if (!deliveryEnabled($os.getenv('PURE3D_FEEDBACK_EMAIL_ENABLED'), settings.smtp.enabled))
			return;

		const dateTime = () => new Date().toISOString().replace('T', ' ');
		const params = { id: feedback.id, queuedAt };
		const claimed = app
			.db()
			.newQuery(
				`UPDATE feedback SET emailAttempts = 1, emailAttemptedAt = {:attemptedAt}
				WHERE id = {:id} AND emailQueuedAt = {:queuedAt} AND emailAttempts = 0 AND emailSentAt = ''`
			)
			.bind({ ...params, attemptedAt: dateTime() })
			.execute();
		if (!claimed.rowsAffected()) return;

		const recipientEmails = app
			.findAllRecords('feedbackRecipients')
			.map((record) => record.getString('email'));
		const delivery = createDelivery(
			{
				participantName: feedback.getString('participantName'),
				participantEmail: feedback.getString('participantEmail'),
				category: feedback.getString('category'),
				severity: feedback.getString('severity'),
				pageUrl: feedback.getString('pageUrl'),
				editionUrl: feedback.getString('editionUrl'),
				feedbackHtml: feedback.getString('feedbackHtml')
			},
			recipientEmails
		);
		if (!delivery.recipients.length) throw new Error('No feedback email recipients configured.');
		app.newMailClient().send(
			new MailerMessage({
				from: { address: settings.meta.senderAddress, name: settings.meta.senderName },
				bcc: delivery.recipients.map((address) => ({ address })),
				subject: delivery.subject,
				text: delivery.body
			})
		);
		app
			.db()
			.newQuery(
				`UPDATE feedback SET emailSentAt = {:sentAt}
				WHERE id = {:id} AND emailQueuedAt = {:queuedAt} AND emailAttempts = 1 AND emailSentAt = ''`
			)
			.bind({ ...params, sentAt: dateTime() })
			.execute();
	} catch {
		console.error('Feedback email delivery failed for feedback ' + feedback.id);
	}
}

// Only called on submission, never on an ordinary edit or for existing queued feedback.
function sendSubmissionAcknowledgement(app, feedback) {
	try {
		if (!feedback.collection().fields.getByName('acknowledgementAttemptedAt')) return;
		if (!feedback.getString('emailQueuedAt') || feedback.getString('status') !== 'submitted')
			return;
		const settings = app.settings();
		if (!deliveryEnabled($os.getenv('PURE3D_FEEDBACK_EMAIL_ENABLED'), settings.smtp.enabled))
			return;
		const address = feedback.getString('participantEmail').trim();
		if (
			address.length > 254 ||
			!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address)
		)
			return;

		// Claim before SMTP, with a durable per-address cooldown across clients and restarts.
		const attemptedAt = new Date().toISOString().replace('T', ' ');
		const since = new Date(Date.now() - 60 * 60 * 1000).toISOString().replace('T', ' ');
		const claimed = app
			.db()
			.newQuery(
				`UPDATE feedback SET acknowledgementAttemptedAt = {:attemptedAt}
				WHERE id = {:id} AND acknowledgementAttemptedAt = ''
				AND NOT EXISTS (
					SELECT 1 FROM feedback AS previous
					WHERE lower(trim(previous.participantEmail)) = {:recipientKey}
					AND previous.acknowledgementAttemptedAt >= {:since}
				)`
			)
			.bind({ id: feedback.id, recipientKey: address.toLowerCase(), attemptedAt, since })
			.execute();
		if (!claimed.rowsAffected()) return;

		app.newMailClient().send(
			new MailerMessage({
				from: { address: settings.meta.senderAddress, name: settings.meta.senderName },
				to: [{ address }],
				subject: 'Thank you for your PURE3D feedback',
				text:
					'Thank you for sharing your feedback with PURE3D. Your submission has been received.\n\n' +
					'This is an automatic acknowledgement.'
			})
		);
		app
			.db()
			.newQuery(
				`UPDATE feedback SET acknowledgementSentAt = {:sentAt}
				WHERE id = {:id} AND acknowledgementAttemptedAt = {:attemptedAt}
				AND acknowledgementSentAt = ''`
			)
			.bind({ id: feedback.id, attemptedAt, sentAt: new Date().toISOString().replace('T', ' ') })
			.execute();
	} catch {
		console.error('Feedback acknowledgement delivery failed for feedback ' + feedback.id);
	}
}

module.exports = {
	createDelivery,
	deliveryEnabled,
	plainText,
	queueState,
	sendSubmissionAcknowledgement,
	sendSubmittedFeedback,
	shouldQueue
};
