import { cleanStudioStory } from '$lib/utils/content-html';

// Allow room for escaping and formatting the existing 20,000-character plain-text field.
export const MAX_STUDIO_CONTENT_TEXT_LENGTH = 20_000;
export const MAX_STUDIO_CONTENT_HTML_LENGTH = 150_000;

export const sanitizeStudioContent = cleanStudioStory;

export function studioTextAsHtml(text: string): string {
	const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
	return escaped
		.replace(/\r\n?/g, '\n')
		.split('\n\n')
		.map((paragraph) => `<p>${paragraph.replaceAll('\n', '<br>')}</p>`)
		.join('');
}
