import { Node } from '@tiptap/core';
import { cleanStudioStory } from '$lib/utils/content-html';
import { safeContentUrl } from '$lib/utils/content-components';

export const STUDIO_MEDIA_ALIGN = ['centre', 'left', 'right'] as const;
export type StudioMediaAlign = (typeof STUDIO_MEDIA_ALIGN)[number];
export type StudioMediaChoice = { id: string; label: string };
export type StudioArticlePart = { html: string } | { id: string; align: StudioMediaAlign };

const mediaId = /^[a-z0-9][a-z0-9_-]{0,99}$/i;
const privateTransport =
	/\/api\/files\/|[?&](?:token|signature|x-amz-[\w-]+|x-goog-[\w-]+)=|eyJ[\w-]+\.[\w-]+\.[\w-]+|\b(?:blob|file):\/|https?:\/\/[^/\s@]+:[^/\s@]+@/i;
const align = (value: string | null): StudioMediaAlign =>
	value === 'left' || value === 'right' ? value : 'centre';

export function studioArticleLink(value: string) {
	const url = safeContentUrl(value);
	if (!url) return null;
	let decoded: string;
	try {
		decoded = decodeURIComponent(url);
	} catch {
		return null;
	}
	return privateTransport.test(decoded) ? null : url;
}

export function hasStudioArticlePrivateTransport(value: string) {
	// Decode valid escapes without discarding the rest of the input if one escape is invalid.
	const decoded = value.replace(/%[0-9a-f]{2}/gi, (hex) =>
		String.fromCharCode(parseInt(hex.slice(1), 16))
	);
	return privateTransport.test(decoded.replaceAll('&amp;', '&'));
}

/** Split only clean, top-level article media blocks. No active media HTML leaves this parser. */
export function studioArticleParts(value: string): StudioArticlePart[] {
	if (typeof document === 'undefined') return [];
	const template = document.createElement('template');
	template.innerHTML = cleanStudioStory(value, true);
	for (const link of template.content.querySelectorAll('a[href]'))
		if (!studioArticleLink(link.getAttribute('href') ?? '')) link.removeAttribute('href');
	const parts: StudioArticlePart[] = [];
	let holder = document.createElement('template');
	const flush = () => {
		const html = cleanStudioStory(holder.innerHTML);
		if (html) parts.push({ html });
		holder = document.createElement('template');
	};
	for (const node of [...template.content.childNodes]) {
		if (
			node instanceof HTMLElement &&
			node.tagName === 'DIV' &&
			node.hasAttribute('data-studio-media')
		) {
			const id = node.getAttribute('data-studio-media') ?? '';
			if (mediaId.test(id)) {
				flush();
				parts.push({ id, align: align(node.getAttribute('data-media-align')) });
				continue;
			}
		}
		holder.content.append(node);
	}
	flush();
	return parts;
}

export function cleanStudioArticle(value: string) {
	return serialiseStudioArticle(studioArticleParts(value));
}

export function serialiseStudioArticle(parts: StudioArticlePart[]) {
	return parts
		.map((part) =>
			'html' in part
				? part.html
				: `<div data-studio-media="${part.id}" data-media-align="${part.align}"></div>`
		)
		.join('');
}

/** A separate block group keeps media out of list items, quotes and other nested markup. */
export const StudioArticleDocument = Node.create({
	name: 'doc',
	topNode: true,
	content: '(block|articleMedia)+'
});
export const StudioArticleMedia = Node.create<{ label: (id: string) => string }>({
	name: 'studioArticleMedia',
	group: 'articleMedia',
	atom: true,
	selectable: true,
	draggable: true,
	addOptions: () => ({ label: () => 'Article media' }),
	addAttributes: () => ({ id: { rendered: false }, align: { default: 'centre', rendered: false } }),
	parseHTML: () => [
		{
			tag: 'div[data-studio-media]',
			getAttrs: (node) => {
				const id = node.getAttribute('data-studio-media') ?? '';
				return mediaId.test(id)
					? { id, align: align(node.getAttribute('data-media-align')) }
					: false;
			}
		}
	],
	renderHTML({ node }) {
		return [
			'div',
			{ 'data-studio-media': node.attrs.id, 'data-media-align': node.attrs.align },
			this.options.label(node.attrs.id)
		];
	}
});
