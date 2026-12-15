import { studioAssets } from '../authoring/studio-assets';
import type { PublishedSvxImport } from '../authoring/svx-import';
import { publicUrl } from '../authoring/tour-model';
import { publishedStudioSource } from '../authoring/svx-import-content';
import { validateSequence, type SequenceDocument } from './sequence-model';
import { decodeStudioArchive, encodeStudioArchive } from './svx-archive-codec';

type SourceMedia = NonNullable<PublishedSvxImport['sourceMedia']>;
export type StudioReading = {
	id: string;
	kind: 'tour' | 'annotations' | 'articles' | 'scene';
	language: string;
};
export type StudioSvxInfo = { generator?: string; version?: string; copyright?: string };
export type StudioArchive = {
	format: 'pure3d-scene-sequence';
	version: 1;
	sequence: SequenceDocument;
	sourceMedia: SourceMedia;
	reading?: StudioReading;
	relatedSequences?: (StudioReading & { sequence: SequenceDocument })[];
	edition?: string;
	publishedSvx?: string;
	svxInfo?: StudioSvxInfo;
};

const STORAGE_KEY = 'pure3d:studio:sequence:v1';
export type EditionDraftScope = { key: string; identity: string; assertSession: () => void };
export const catalogue = studioAssets;
export function catalogueAsset(id: string) {
	return catalogue.find((entry) => entry.id === id);
}
export const isLocalAssetId = (id: string) => /^local-(glb|ply)-[0-9a-f]{64}$/.test(id);
export const sourceOrientation = (id: string): [number, number, number] | undefined =>
	[
		'supersplat-623a62c9',
		'supersplat-4a6133a8',
		'knock-community-hall',
		'supersplat-f6906885'
	].includes(id)
		? [0, 0, 180]
		: undefined;

export function studioArchive(
	sequence: SequenceDocument,
	sourceMedia: SourceMedia = []
): StudioArchive {
	return { format: 'pure3d-scene-sequence', version: 1, sequence, sourceMedia };
}

export function parseStudioArchive(raw: string, scope?: EditionDraftScope): StudioArchive {
	return validateStudioArchive(decodeStudioArchive(raw), scope);
}

export function validateStudioArchive(input: unknown, scope?: EditionDraftScope): StudioArchive {
	if (!input || typeof input !== 'object' || !('format' in input))
		return checkArchive(studioArchive(validateSequence(input)), scope);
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
	const archive = studioArchive(validateSequence(input.sequence), media);
	if ('reading' in input || 'relatedSequences' in input) {
		const read = (value: unknown): StudioReading => {
			if (!value || typeof value !== 'object' ||
				!('id' in value) || typeof value.id !== 'string' || !/^[a-z0-9-]{1,100}$/.test(value.id) ||
				!('kind' in value) || !['tour', 'annotations', 'articles', 'scene'].includes(String(value.kind)) ||
				!('language' in value) || typeof value.language !== 'string' ||
				!/^[a-z0-9-]{1,35}$/i.test(value.language))
				throw new Error('The Studio reading list is invalid.');
			return { id: value.id, kind: value.kind as StudioReading['kind'], language: value.language };
		};
		archive.reading = read('reading' in input ? input.reading : undefined);
		const related = 'relatedSequences' in input ? input.relatedSequences : undefined;
		if (!Array.isArray(related) || related.length > 200)
			throw new Error('The Studio archive must contain at most 201 reading lists.');
		const seen = new Set([archive.reading.id]);
		archive.relatedSequences = related.map((value: unknown) => {
			const metadata = read(value);
			if (!value || typeof value !== 'object' || !('sequence' in value) || seen.has(metadata.id))
				throw new Error('A Studio reading list is missing its scene or has a duplicate identity.');
			seen.add(metadata.id);
			return { ...metadata, sequence: validateSequence(value.sequence) };
		});
	}
	if ('edition' in input) {
		if (!scope || input.edition !== scope.identity)
			throw new Error('This archive belongs to a different edition workspace.');
		archive.edition = scope.identity;
	}
	if ('publishedSvx' in input) {
		if (scope || typeof input.publishedSvx !== 'string')
			throw new Error('Public Voyager imports must be opened outside an edition workspace.');
		archive.publishedSvx = publishedStudioSource(input.publishedSvx).url.href;
	}
	if ('svxInfo' in input && input.svxInfo !== undefined) {
		const info = input.svxInfo;
		if (!info || typeof info !== 'object' || Array.isArray(info))
			throw new Error('The saved Voyager source attribution must be a record.');
		const clean: StudioSvxInfo = {};
		for (const field of ['generator', 'version', 'copyright'] as const) {
			const entry = (info as Record<string, unknown>)[field];
			if (entry === undefined) continue;
			if (typeof entry !== 'string' || entry.length > 2000 || /[\u0000-\u0008\u000b-\u001f]/.test(entry))
				throw new Error('The saved Voyager source attribution contains invalid text.');
			clean[field] = entry;
		}
		archive.svxInfo = clean;
	}
	return checkArchive(archive, scope);
}

function checkArchive(archive: StudioArchive, scope?: EditionDraftScope) {
	if (scope) {
		if (archive.edition !== scope.identity || archive.sourceMedia.length)
			throw new Error('This is not a browser draft for the current edition.');
	}
	if (archive.publishedSvx && archive.sourceMedia.length)
		throw new Error('Public Voyager copies use authorised runtime media references, not embedded source links.');
	if (scope || archive.publishedSvx) {
		// Source URLs never enter the archive. Also reject protected URLs pasted into
		// fields, or transport credentials, rather than silently saving a broken link.
		const contents = JSON.stringify([archive.sequence, archive.relatedSequences ?? [], archive.svxInfo ?? {}]);
		if (/\/api\/files\/|(?:[?&]|&amp;)(?:token|signature|x-amz-[\w-]+|x-goog-[\w-]+)=|\b(?:blob|file):\/|eyJ[\w-]+\.[\w-]+\.[\w-]+/i.test(contents))
			throw new Error('Remove private file links or signed URLs before saving or exporting.');
	}
	const sequences = [archive.sequence, ...(archive.relatedSequences ?? []).map(({ sequence }) => sequence)];
	for (const { asset } of sequences.flatMap(({ instances }) => instances)) {
		const valid = scope
			? asset.kind === 'edition' && /^edition-[0-9a-f]{64}$/.test(asset.id)
			: asset.kind === 'local'
				? isLocalAssetId(asset.id)
				: asset.kind === 'published'
					? !!archive.publishedSvx && /^public-[0-9a-f]{64}$/.test(asset.id)
					: asset.kind === 'catalogue' && !!catalogueAsset(asset.id);
		if (!valid) throw new Error('The scene contains an asset outside this workspace.');
	}
	return archive;
}

export function prepareStudioArchive(input: StudioArchive, scope?: EditionDraftScope) {
	const archive = validateStudioArchive(input, scope);
	return { archive, raw: encodeStudioArchive(archive) };
}

export function newStudioTour(archive: StudioArchive, title: string): StudioArchive {
	const sequence = structuredClone(archive.sequence);
	const language = archive.reading?.language ?? sequence.library?.provenance?.language ?? 'EN';
	sequence.title = title;
	sequence.captureFeatures = ['reader', 'navigation'];
	sequence.instances = sequence.instances.map((item) => ({ ...item, tracks: {} }));
	sequence.cameraKeys = [];
	sequence.environmentTracks = {};
	sequence.sunTimeKeys = undefined;
	sequence.stops = [];
	sequence.story = [];
	sequence.audio = [];
	sequence.inspection = undefined;
	sequence.sourceActions = undefined;
	if (sequence.library) sequence.library = {
		...sequence.library,
		stops: [],
		sceneNarrationId: undefined,
		provenance: { kind: 'tour', language }
	};
	return {
		...archive,
		reading: { id: `tour-${crypto.randomUUID()}`, kind: 'tour', language },
		sequence,
		relatedSequences: [
			...(archive.relatedSequences ?? []),
			{ ...(archive.reading ?? { id: 'studio-scene', kind: 'scene', language }), sequence: archive.sequence }
		]
	};
}

export function currentStudioDraft(scope?: EditionDraftScope) {
	scope?.assertSession();
	return localStorage.getItem(scope?.key ?? STORAGE_KEY);
}

export async function saveStudioDraft(
	archive: StudioArchive,
	expected: string | null,
	scope?: EditionDraftScope
) {
	const key = scope?.key ?? STORAGE_KEY;
	const { raw } = prepareStudioArchive(archive, scope);
	const save = () => {
		if (currentStudioDraft(scope) !== expected)
			throw new Error(
				'Another tab changed the saved draft. Export your work first, then reopen the saved copy. Nothing was overwritten.'
			);
		try {
			localStorage.setItem(key, raw);
		} catch (reason) {
			if (reason instanceof DOMException && reason.name === 'QuotaExceededError')
				throw new Error('This browser has no room for the draft. Download Studio JSON to keep your work. The previous draft was not changed.');
			throw reason;
		}
		return raw;
	};
	return navigator.locks ? navigator.locks.request(key, save) : save();
}

export function exportStudioArchive(archive: StudioArchive, scope?: EditionDraftScope) {
	scope?.assertSession();
	const { raw } = prepareStudioArchive(archive, scope);
	const url = URL.createObjectURL(
		new Blob([raw], {
			type: 'application/json'
		})
	);
	const link = document.createElement('a');
	link.href = url;
	const name = archive.sequence.title
		.normalize('NFC')
		.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, ' ')
		.trim()
		.replace(/\s+/g, ' ');
	link.download = `${name || 'pure3d-scene-sequence'}.json`;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
