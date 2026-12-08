import createDOMPurify from 'dompurify';
import { safeContentImageUrl } from '$lib/utils/content-components';
import { base } from '$app/paths';
import { dev } from '$app/environment';
import { PUBLIC_ASSET_BASE_URL } from '$env/static/public';

export const object = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
export const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Transport only: never replace canonical provenance or persist these development URLs. */
export function publishedSvxTransportUrl(value: string): string {
	const canonical = sourceUrl(value, 'https://api.pure3d.eu/');
	if (!canonical) throw new Error('The published source URL is unsafe.');
	const configuredBase = PUBLIC_ASSET_BASE_URL || 'https://api.pure3d.eu/assets';
	const configured = /^https:\/\//.test(configuredBase)
		? sourceUrl(`${configuredBase.replace(/\/$/, '')}/`, 'https://api.pure3d.eu/')
		: null;
	if (
		dev &&
		configured &&
		canonical.origin === configured.origin &&
		canonical.pathname.startsWith(configured.pathname) &&
		/^project\/[1-9]\d*\/edition\/[1-9]\d*\//.test(
			canonical.pathname.slice(configured.pathname.length)
		)
	) {
		// The existing proxy has a fixed configured upstream; it never receives an arbitrary URL.
		const path = canonical.pathname.slice(configured.pathname.length);
		let decoded: string;
		try {
			decoded = decodeURIComponent(path);
		} catch {
			throw new Error('The published asset path is invalid.');
		}
		if (
			decoded.includes('..') ||
			/[\\\u0000-\u001f]/.test(decoded) ||
			/%(?:2e|2f|5c|25)/i.test(decoded)
		)
			throw new Error('The published asset path is unsafe.');
		return `${base}/asset-proxy/${path}${canonical.hash}`;
	}
	return canonical.href;
}

/** URL policy also applies to links retained as text; none are fetched automatically. */
export function sourceUrl(value: string, base: string): URL | null {
	try {
		const url = new URL(value, base);
		const host = url.hostname.toLowerCase().replace(/\.$/, '');
		if (
			!safeContentImageUrl(url.href) ||
			url.href.length > 2048 ||
			url.username ||
			url.password ||
			url.search ||
			url.protocol !== 'https:' ||
			!host.includes('.') ||
			/\.(localhost|local|internal|test|invalid)$/.test(host) ||
			/^\d+\.\d+\.\d+\.\d+$/.test(host) ||
			host.includes(':')
		)
			return null;
		return url;
	} catch {
		return null;
	}
}

export function editionUrl(value: string, base: string, root: URL): URL {
	const url = sourceUrl(value, base);
	let path: string;
	try {
		path = decodeURIComponent(url?.pathname ?? '');
	} catch {
		throw new Error('An edition asset has an invalid encoded path.');
	}
	if (
		!url ||
		url.origin !== root.origin ||
		!url.pathname.startsWith(root.pathname) ||
		!path.startsWith(decodeURIComponent(root.pathname)) ||
		/[\\\u0000-\u001f]/.test(path) ||
		/%(?:2e|2f|5c|25)/i.test(path) ||
		path.split('/').some((part) => part === '..' || part === '.') ||
		url.hash
	)
		throw new Error('An edition asset is outside the public edition directory.');
	return url;
}

export async function boundedText(url: URL, signal: AbortSignal, limit: number): Promise<string> {
	signal.throwIfAborted();
	const transport = new URL(publishedSvxTransportUrl(url.href), window.location.href);
	const response = await fetch(transport.href, {
		signal,
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		redirect: 'error'
	});
	if (!response.ok) throw new Error(`Source request failed (${response.status}).`);
	if (response.url && response.url !== transport.href)
		throw new Error('The edition source changed its URL.');
	const reader = response.body?.getReader();
	if (!reader) throw new Error('The edition source has no readable body.');
	const decoder = new TextDecoder();
	let size = 0;
	let result = '';
	try {
		while (true) {
			signal.throwIfAborted();
			const { value, done } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > limit) throw new Error(`Source exceeds the ${limit}-byte import limit.`);
			result += decoder.decode(value, { stream: true });
		}
		return result + decoder.decode();
	} finally {
		await reader.cancel();
	}
}

export type SourceMedia = { kind: 'audio' | 'video'; url: string };
export type ArticleText = {
	story: string;
	image: string;
	alt: string;
	notices: string[];
	media?: SourceMedia[];
};

/** Extract inert, sanitised plain text, retaining source links and media references as text. */
export function articleText(html: string, url: string, root: URL): ArticleText {
	const purifier = createDOMPurify(window);
	const fragment = purifier.sanitize(html, {
		RETURN_DOM_FRAGMENT: true,
		ALLOWED_TAGS: [
			'p',
			'div',
			'span',
			'h1',
			'h2',
			'h3',
			'h4',
			'h5',
			'h6',
			'blockquote',
			'ul',
			'ol',
			'li',
			'br',
			'a',
			'img',
			'figure',
			'figcaption',
			'audio',
			'video',
			'source',
			'table',
			'thead',
			'tbody',
			'tr',
			'th',
			'td',
			'strong',
			'em',
			'b',
			'i',
			'sup',
			'sub',
			'pre',
			'code'
		],
		ALLOWED_ATTR: ['href', 'src', 'alt', 'title'],
		ALLOW_DATA_ATTR: false,
		ALLOW_ARIA_ATTR: false
	});
	let image = '';
	let alt = '';
	const notices: string[] = [];
	const media: SourceMedia[] = [];
	for (const element of fragment.querySelectorAll('a, img, audio, video, source')) {
		const value = element.getAttribute(element.tagName === 'A' ? 'href' : 'src') || '';
		const safe = value && sourceUrl(value, url);
		if (safe) {
			const description = element.getAttribute('alt') || element.getAttribute('title') || '';
			let ownAsset: URL | null = null;
			try {
				ownAsset = editionUrl(safe.href, url, root);
			} catch {
				/* Text reference only. */
			}
			if (element.tagName === 'IMG' && ownAsset && !image && description.trim()) {
				image = safe.href;
				alt = description;
			}
			const kind = element.tagName === 'SOURCE' ? element.parentElement?.tagName : element.tagName;
			if (ownAsset && (kind === 'AUDIO' || kind === 'VIDEO')) {
				media.push({ kind: kind === 'AUDIO' ? 'audio' : 'video', url: ownAsset.href });
				notices.push(
					`Source ${kind.toLowerCase()} ${ownAsset.href} has no imported explicitly associated transcript; source playback only, not native linked narration.`
				);
			}
			element.append(
				document.createTextNode(` [${description || element.tagName.toLowerCase()}: ${safe.href}] `)
			);
		} else if (value) notices.push('Unsafe, credentialled or non-HTTPS media/link omitted.');
	}
	for (const element of fragment.querySelectorAll(
		'br, p, div, li, blockquote, h1, h2, h3, h4, h5, h6, figure, tr'
	))
		element.append(document.createTextNode('\n'));
	for (const element of fragment.querySelectorAll('td, th'))
		element.append(document.createTextNode('\t'));
	return {
		story: (fragment.textContent || '')
			.replace(/[ \t]+\n/g, '\n')
			.replace(/\n{3,}/g, '\n\n')
			.trim(),
		image,
		alt,
		notices,
		media
	};
}
