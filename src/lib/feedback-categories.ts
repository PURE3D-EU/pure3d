export const feedbackCategoryOptions = [
	{ value: 'bug_technical_issue', label: 'Bug/Technical Issue' },
	{ value: 'feature_request', label: 'Feature Request' },
	{ value: 'question_help_needed', label: 'Question/Help Needed' },
	{ value: 'compliment_praise', label: 'Compliment/Praise' },
	{ value: 'general_feedback', label: 'General Feedback' }
];

export const defaultFeedbackCategory = 'general_feedback';

export const legacyFeedbackCategoryLabels: Record<string, string> = {
	bug: 'Bug',
	confusing: 'Confusing',
	upload_issue: 'Upload issue',
	viewer_issue: '3D viewer issue',
	metadata_workflow: 'Metadata/workflow',
	missing_feature: 'Missing feature',
	other: 'Other'
};
