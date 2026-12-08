import { studioAssets } from '../authoring/studio-assets';
import type { PublishedSvxImport } from '../authoring/svx-import';
import { publicUrl } from '../authoring/tour-model';
import { MAX_SEQUENCE_BYTES, validateSequence, type SequenceDocument } from './sequence-model';

type SourceMedia = NonNullable<PublishedSvxImport['sourceMedia']>;
export type StudioArchive = {
	format: 'pure3d-scene-sequence';
	version: 1;
	sequence: SequenceDocument;
	sourceMedia: SourceMedia;
};

const STORAGE_KEY = 'pure3d:studio:sequence:v1';
export const catalogue = studioAssets;
export function catalogueAsset(id: string) {
	return catalogue.find((entry) => entry.id === id);
}
export const isLocalAssetId = (id: string) => /^local-(glb|ply)-[0-9a-f]{64}$/.test(id);
export const sourceOrientation = (id: string): [number, number, number] | undefined =>
	['supersplat-4a6133a8', 'knock-community-hall', 'supersplat-f6906885'].includes(id)
		? [0, 0, 180]
		: undefined;

export function studioArchive(
	sequence: SequenceDocument,
	sourceMedia: SourceMedia = []
): StudioArchive {
	return { format: 'pure3d-scene-sequence', version: 1, sequence, sourceMedia };
}

export function parseStudioArchive(raw: string): StudioArchive {
	if (new TextEncoder().encode(raw).byteLength > MAX_SEQUENCE_BYTES)
		throw new Error('The Studio archive exceeds the 2 MB limit.');
	const input: unknown = JSON.parse(raw);
	if (!input || typeof input !== 'object' || !('format' in input))
		return checkArchive(studioArchive(validateSequence(input)));
	if (
		input.format !== 'pure3d-scene-sequence' ||
		!('version' in input) ||
		input.version !== 1 ||
		!('sequence' in input) ||
		!('sourceMedia' in input) ||
		!Array.isArray(input.sourceMedia) ||
		input.sourceMedia.length > 2000
	)
		throw new Error('Choose a supported version 1 Studio archive.');
	const media: SourceMedia = input.sourceMedia.map((item: unknown) => {
		if (
			!item ||
			typeof item !== 'object' ||
			!('url' in item) ||
			typeof item.url !== 'string' ||
			item.url.length > 2048 ||
			!('articleUrl' in item) ||
			typeof item.articleUrl !== 'string' ||
			item.articleUrl.length > 2048 ||
			!('language' in item) ||
			typeof item.language !== 'string' ||
			item.language.length > 100 ||
			!('kind' in item) ||
			(item.kind !== 'audio' && item.kind !== 'video') ||
			!publicUrl(item.url) ||
			!publicUrl(item.articleUrl)
		)
			throw new Error('An original media reference in the archive is invalid.');
		return { url: item.url, articleUrl: item.articleUrl, language: item.language, kind: item.kind };
	});
	return checkArchive(studioArchive(validateSequence(input.sequence), media));
}

function checkArchive(archive: StudioArchive) {
	for (const { asset } of archive.sequence.instances) {
		if (asset.kind === 'local' ? !isLocalAssetId(asset.id) : !catalogueAsset(asset.id))
			throw new Error(
				'The scene contains an unavailable asset identity, not a local file or a Studio catalogue entry.'
			);
	}
	return archive;
}

export function currentStudioDraft() {
	return localStorage.getItem(STORAGE_KEY);
}

export async function saveStudioDraft(archive: StudioArchive, expected: string | null) {
	const raw = JSON.stringify(parseStudioArchive(JSON.stringify(archive)));
	const save = () => {
		if (currentStudioDraft() !== expected)
			throw new Error(
				'Another tab changed the saved draft. Export your work first, then reopen the saved copy. Nothing was overwritten.'
			);
		localStorage.setItem(STORAGE_KEY, raw);
		return raw;
	};
	return navigator.locks ? navigator.locks.request(STORAGE_KEY, save) : save();
}

export function exportStudioArchive(archive: StudioArchive) {
	const raw = JSON.stringify(parseStudioArchive(JSON.stringify(archive)), null, '\t');
	const compact = new TextEncoder().encode(raw).byteLength > MAX_SEQUENCE_BYTES;
	const url = URL.createObjectURL(
		new Blob([compact ? JSON.stringify(parseStudioArchive(JSON.stringify(archive))) : raw], {
			type: 'application/json'
		})
	);
	const link = document.createElement('a');
	link.href = url;
	link.download = 'pure3d-scene-sequence.json';
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
