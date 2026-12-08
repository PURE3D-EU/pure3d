import { mergeSchemaFields } from './schema-fields';

export const feedbackSubmissionFields = [
	{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
	{ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
	{ name: 'acknowledgementAttemptedAt', type: 'date' },
	{ name: 'acknowledgementSentAt', type: 'date' }
] as const;

export function planFeedbackSubmissionSchema(existing: Record<string, unknown>[]) {
	// Refuse incompatible fields; preserve IDs and all unrelated schema.
	const fields = mergeSchemaFields(existing, [...feedbackSubmissionFields]);
	return { fields, changed: JSON.stringify(fields) !== JSON.stringify(existing) };
}
