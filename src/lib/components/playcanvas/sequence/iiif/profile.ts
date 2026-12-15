import { hasStudioArticlePrivateTransport } from '../../content/studio-article';

export const IIIF_MAX_BYTES = 1_000_000;
export const IIIF_VERSION_LABEL = 'IIIF Presentation 4.0.0-draft';
export const CONTEXT = 'http://iiif.io/api/presentation/4/context.json';
export const GLB = 'model/gltf-binary';

const privateId = /(?:local-(?:glb|ply)|edition|public)-[a-f0-9]{64}/i;
const privatePath = /\/(?:api\/files|asset-proxy|private|signed|token|auth)(?:\/|$)/i;

/** Identifiers only. These checks are not a network allowlist or proof of public access. */
export function publicId(value: unknown, role: string): string {
	const error = new Error(
		`Use a public HTTPS ${role} URL without credentials, private paths, queries or fragments.`
	);
	if (
		typeof value !== 'string' ||
		value.length > 2048 ||
		!/^https:\/\/[a-z0-9.-]+(?:\/(?:[\w./~-]|%20)*)?$/i.test(value) ||
		/\/\.{1,2}(?:\/|$)/.test(value) ||
		privatePath.test(value) ||
		privateId.test(value) ||
		hasStudioArticlePrivateTransport(value)
	)
		throw error;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw error;
	}
	if (
		!/^([a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(url.hostname) ||
		/(?:^|\.)(?:localhost|local|internal|lan|home|corp|test|invalid|onion|arpa|nip\.io|sslip\.io|localtest\.me)$/.test(
			url.hostname
		)
	)
		throw error;
	return url.href;
}

export function plainText(value: unknown, max = 200): string {
	if (
		typeof value !== 'string' ||
		!value.trim() ||
		value.length > max ||
		/[<>\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]|\/\/|%[a-f0-9]{2}|\b(?:data|blob|file):/iu.test(
			value
		) ||
		privateId.test(value) ||
		privatePath.test(value) ||
		hasStudioArticlePrivateTransport(value)
	)
		throw new Error(`Use plain public text of 1–${max} characters without markup, URLs or tokens.`);
	return value;
}
