/* eslint-disable @typescript-eslint/no-require-imports -- PocketBase hooks use Goja's CommonJS loader. */
onRecordCreateRequest((event) => {
	for (const field of [
		'emailQueuedAt',
		'emailAttemptedAt',
		'emailSentAt',
		'acknowledgementAttemptedAt',
		'acknowledgementSentAt'
	])
		event.record.set(field, '');
	event.record.set('emailAttempts', 0);
	event.next();
}, 'feedback');

onRecordUpdateRequest((event) => {
	const service = require(__hooks + '/feedback-email-service.cjs');
	const original = event.record.original();
	const queue = service.queueState(
		original.getString('status'),
		event.record.getString('status'),
		new Date().toISOString(),
		{
			emailQueuedAt: original.getString('emailQueuedAt'),
			emailAttemptedAt: original.getString('emailAttemptedAt'),
			emailSentAt: original.getString('emailSentAt'),
			emailAttempts: original.getInt('emailAttempts')
		},
		$os.getenv('PURE3D_FEEDBACK_EMAIL_ENABLED') === 'true'
	);
	for (const field in queue) event.record.set(field, queue[field]);
	for (const field of ['acknowledgementAttemptedAt', 'acknowledgementSentAt'])
		event.record.set(field, original.getString(field));
	event.next();
}, 'feedback');

onRecordAfterCreateSuccess((event) => {
	event.next();
	const service = require(__hooks + '/feedback-email-service.cjs');
	service.sendSubmittedFeedback(event.app, event.record);
	service.sendSubmissionAcknowledgement(event.app, event.record);
}, 'feedback');

onRecordAfterUpdateSuccess((event) => {
	const service = require(__hooks + '/feedback-email-service.cjs');
	const submitted = service.shouldQueue(
		event.record.original().getString('status'),
		event.record.getString('status')
	);
	event.next();
	if (submitted) {
		service.sendSubmittedFeedback(event.app, event.record);
		service.sendSubmissionAcknowledgement(event.app, event.record);
	}
}, 'feedback');
