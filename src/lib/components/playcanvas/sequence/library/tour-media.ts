import { base } from '$app/paths';
import { SvelteMap } from 'svelte/reactivity';
import {
	MAX_MEDIA_BYTES,
	readTourMediaFile,
	type TourMedia,
	type TourMediaFile,
	type TourMediaType
} from './tour-library';

const SESSION_MEDIA_LIMIT = 192 * 1024 * 1024;
const formats: Record<string, TourMediaType> = {
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	gif: 'image/gif',
	mp3: 'audio/mpeg',
	wav: 'audio/wav',
	mp4: 'video/mp4',
	webm: 'video/webm'
};
export const TOUR_MEDIA_ACCEPT = Object.keys(formats)
	.map((extension) => `.${extension}`)
	.join(',');

function matchesSignature(bytes: Uint8Array, mime: TourMediaType) {
	const at = (offset: number, ...signature: number[]) =>
		signature.every((value, i) => bytes[offset + i] === value);
	const ascii = (offset: number, value: string) =>
		at(offset, ...Array.from(value, (character) => character.charCodeAt(0)));
	switch (mime) {
		case 'image/jpeg':
			return at(0, 0xff, 0xd8, 0xff);
		case 'image/png':
			return at(0, 137, 80, 78, 71, 13, 10, 26, 10);
		case 'image/gif':
			return ascii(0, 'GIF87a') || ascii(0, 'GIF89a');
		case 'image/webp':
			return ascii(0, 'RIFF') && ascii(8, 'WEBP');
		case 'audio/wav':
			return ascii(0, 'RIFF') && ascii(8, 'WAVE');
		case 'audio/mpeg':
			return ascii(0, 'ID3') || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0);
		case 'video/mp4':
			return ascii(4, 'ftyp');
		case 'video/webm':
			return at(0, 0x1a, 0x45, 0xdf, 0xa3) && new TextDecoder().decode(bytes).includes('webm');
	}
}

async function identify(file: File): Promise<TourMediaFile> {
	const extension = file.name.split('.').at(-1)?.toLowerCase() ?? '';
	const mime = Object.hasOwn(formats, extension) ? formats[extension] : undefined;
	if (!mime || !file.size || file.size > MAX_MEDIA_BYTES)
		throw new Error('Choose a supported image, sound or video file up to 64 MiB.');
	if (!matchesSignature(new Uint8Array(await file.slice(0, 128).arrayBuffer()), mime))
		throw new Error('The file contents do not match its format.');
	if (!crypto.subtle) throw new Error('Open Studio in a secure context to identify local files.');
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
	const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
	return readTourMediaFile({ name: file.name, size: file.size, mime, sha256 });
}

function key({ sha256, size, mime }: TourMediaFile) {
	return `${sha256}:${size}:${mime}`;
}

/** Per Studio mount; file bytes and object URLs never enter the document or storage. */
export class TourMediaRegistry {
	private entries = new SvelteMap<string, string>();
	private closed = false;
	private total = 0;

	async register(file: File, expected?: TourMediaFile): Promise<TourMediaFile> {
		const identity = await identify(file);
		if (this.closed) throw new Error('This Studio session has closed.');
		const identityKey = key(identity);
		if (expected && key(expected) !== identityKey)
			throw new Error('This is not the original file. Choose a byte-identical copy.');
		if (!this.entries.has(identityKey)) {
			if (this.total + file.size > SESSION_MEDIA_LIMIT)
				throw new Error('This session can hold up to 192 MiB of local article media.');
			// Use a checked MIME type rather than the platform file picker's metadata.
			const url = URL.createObjectURL(file.slice(0, file.size, identity.mime));
			this.entries.set(identityKey, url);
			this.total += file.size;
		}
		return expected ?? identity;
	}

	resolve(media: TourMedia): string | undefined {
		if (media.file) return this.entries.get(key(media.file));
		if (media.builtin === 'codex-tour-overview') return `${base}/3d-lab/codex-tour-overview.svg`;
	}

	dispose() {
		this.closed = true;
		for (const url of this.entries.values()) URL.revokeObjectURL(url);
		this.entries.clear();
		this.total = 0;
	}
}
