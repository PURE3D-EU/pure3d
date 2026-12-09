import { svxArticleKey, svxMediaKey, svxReadingSources, svxReadingValue, type SvxArticleBody, type SvxReadingInput } from '../sequence/svx-reading';
import { hasTourCaptions, type TourMedia } from '../sequence/library/tour-library';
import { omitSvxTransport, sourceUrl, studioArticleContent, text } from './svx-import-content';

type Kind = 'image' | 'audio' | 'video';
type Source = { assetId: string; kind: Kind; name: string };
type Resolver = {
	canonical(uri: string, parent?: string): string | undefined;
	register(uri: string, kind: Kind, parent?: string): Promise<Source | undefined>;
	readText(uri: string, limit: number, parent?: string): Promise<string | undefined>;
};

/** Project only materials referenced by the active scene; binaries stay in an authorised resolver. */
export async function bindSvxAttachments(
	context: SvxReadingInput,
	languages: readonly string[],
	resolver: Resolver,
	signal: AbortSignal
) {
	const articles = new Map<string, SvxArticleBody>();
	const media = new Map<string, TourMedia>();
	const warnings = new Set<string>();
	const reading = svxReadingSources(context);
	let requests = 0;
	let allowance = 12 * 1024 * 1024;
	const cache = new Map<string, string>();
	const read = async (uri: string, max: number) => {
		signal.throwIfAborted();
		if (!uri || requests >= 128 || allowance <= 0) return;
		if (cache.has(uri)) return cache.get(uri);
		const limit = Math.min(allowance, max);
		requests++;
		allowance -= limit;
		try {
			const body = await resolver.readText(uri, limit);
			if (body === undefined) return;
			allowance += Math.max(0, limit - new TextEncoder().encode(body).byteLength);
			cache.set(uri, body);
			return body;
		} catch {
			signal.throwIfAborted();
			warnings.add('At least one referenced reading or caption file was unavailable within the edition import limits.');
		}
	};
	const bind = async (
		uri: string,
		language: string,
		kind: Kind,
		data: { alt?: string; caption?: string; credit?: string; captions?: string } = {},
		parent?: string
	) => {
		if (!uri) return;
		const key = svxMediaKey(parent ? `${parent}\n${uri}` : uri, language);
		const known = media.get(key);
		if (known) return known.id;
		const source = await resolver.register(uri, kind, parent);
		if (!source) {
			warnings.add('Some source media were outside the edition, ambiguous, or in an unsupported format.');
			return;
		}
		const id = `svx-media-${media.size + 1}`;
		media.set(key, {
			id, source, caption: data.caption?.slice(0, 1000) || '',
			alt: data.alt?.slice(0, 500) || '', credit: data.credit?.slice(0, 500) || '',
			transcript: '', ...(data.captions ? { captions: data.captions } : {})
		});
		return id;
	};
	for (const language of languages) {
		for (const clip of reading.audio.values()) {
			const uri = text(svxReadingValue(clip, 'uri', 'uris', language));
			if (!uri) continue;
			const captionUri = text(svxReadingValue(clip, 'captionUri', 'captionUris', language));
			const rawCaptions = await read(captionUri, 32_000);
			const captions = rawCaptions && hasTourCaptions(rawCaptions) ? omitSvxTransport(rawCaptions) : undefined;
			await bind(uri, language, 'audio', { caption: omitSvxTransport(text(clip.name)), captions });
		}
		for (const { value } of reading.annotations) {
			await bind(text(value.imageUri), language, 'image', {
				alt: omitSvxTransport(text(svxReadingValue(value, 'imageAlt', 'imageAltText', language))),
				credit: omitSvxTransport(text(svxReadingValue(value, 'imageCredit', 'imageCredit', language)))
			});
		}
		const articleSources = new Map<string, string | null>();
		for (const [id, article] of reading.articles) {
			const uri = text(svxReadingValue(article, 'uri', 'uris', language));
			if (!uri) continue;
			const target = resolver.canonical(uri);
			if (target) articleSources.set(target, articleSources.has(target) ? null : id);
		}
		for (const [id, article] of reading.articles) {
			const uri = text(svxReadingValue(article, 'uri', 'uris', language));
			if (!uri) continue;
			if (/\.(mp3|wav|mp4|webm|png|jpe?g|webp|gif|avif)$/i.test(uri)) {
				await bind(uri, language, /\.(mp3|wav)$/i.test(uri) ? 'audio' :
					/\.(mp4|webm)$/i.test(uri) ? 'video' : 'image');
				continue;
			}
			const raw = await read(uri, 512 * 1024);
			if (raw === undefined) {
				warnings.add('At least one source article was unavailable; its title and lead remain where provided.');
				continue;
			}
			const links: { label: string; articleId: string }[] = [];
			const body = studioArticleContent(raw, (href, label) => {
				if (href.startsWith('#')) return;
				const relative = href.split('#', 1)[0];
				const canonical = resolver.canonical(relative, uri);
				const target = canonical && articleSources.get(canonical);
				if (target) {
					if (target !== id && !links.some((item) => item.articleId === target))
						links.push({ articleId: target, label: label.slice(0, 160) });
					return;
				}
				if (canonical || !/^https:\/\//i.test(href)) return;
				const external = sourceUrl(href, 'https://api.pure3d.eu/');
				return external && !/\/api\/files\//i.test(external.pathname) ? external.href : undefined;
			});
			const mediaIds: string[] = [];
			for (const item of body.media) {
				const mediaId = await bind(item.uri, language, item.kind, item, uri);
				if (mediaId && !mediaIds.includes(mediaId)) mediaIds.push(mediaId);
			}
			articles.set(svxArticleKey(id, language), { text: body.text, html: body.html, mediaIds, links });
		}
	}
	if (requests >= 128 || allowance <= 0)
		warnings.add('The bounded import reached its article and caption request limit.');
	return { articles, media, warnings: [...warnings] };
}
