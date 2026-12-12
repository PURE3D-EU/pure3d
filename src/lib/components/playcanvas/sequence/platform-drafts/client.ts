import { ClientResponseError } from 'pocketbase';
import { pb } from '$lib/database/client';
import type { EditionStudioContext } from '../../edition-studio';
import { MAX_SEQUENCE_BYTES } from '../sequence-model';
import { parseStudioArchive, prepareStudioArchive, type StudioArchive } from '../studio-document';

type Revision = {
	revision: number;
	created: string;
	bytes: number;
	title: string;
	publishedCopy: boolean;
};

export type DraftHistory = { head: number; revisions: Revision[]; nextBefore: number | null };

class DraftError extends Error {}

const record = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);
const ordinal = (value: unknown): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const bytes = (raw: string) => new TextEncoder().encode(raw).byteLength;

function isRevision(row: unknown): row is Revision {
	return (
		record(row) &&
		ordinal(row.revision) &&
		ordinal(row.bytes) &&
		row.bytes <= MAX_SEQUENCE_BYTES &&
		typeof row.title === 'string' &&
		!!row.title.trim() &&
		row.title.length <= 200 &&
		typeof row.publishedCopy === 'boolean' &&
		typeof row.created === 'string' &&
		Number.isFinite(Date.parse(row.created.replace(' ', 'T')))
	);
}

function historyPage(value: unknown, before?: number): DraftHistory {
	const invalid = new DraftError(
		'Studio could not verify the platform history. Refresh before continuing.'
	);
	if (!record(value)) throw invalid;
	const { head, revisions } = value;
	if ((head !== 0 && !ordinal(head)) || !Array.isArray(revisions) || !revisions.every(isRevision))
		throw invalid;
	const first = before ? before - 1 : head;
	const nextBefore = first > 25 ? first - 24 : null;
	if (
		revisions.length !== Math.min(first, 25) ||
		!revisions.every((row, i) => row.revision === first - i) ||
		value.nextBefore !== nextBefore
	)
		throw invalid;
	return { head, revisions, nextBefore };
}

function checkReferences(archive: StudioArchive, context: EditionStudioContext) {
	const models = new Set(context.entries.map(({ id }) => id));
	for (const { derivatives } of context.assetCatalogue.values())
		for (const { assetId } of derivatives) models.add(assetId);
	const media = new Map<string, string>();
	for (const { sequence } of [context.initial, ...(context.initial.relatedSequences ?? [])]) {
		for (const { source } of sequence.library?.media ?? []) {
			if (source) media.set(source.assetId, source.kind);
		}
	}
	for (const { sequence } of [archive, ...(archive.relatedSequences ?? [])]) {
		if (
			sequence.instances.some(({ asset }) => !models.has(asset.id)) ||
			sequence.library?.media.some(
				({ source, builtin }) => builtin || (source && media.get(source.assetId) !== source.kind)
			)
		)
			throw new DraftError(
				'This copy refers to files outside the current edition. Check its sources.'
			);
	}
}

export function platformDraftClient(context: EditionStudioContext, invalidate: () => void) {
	const { editionId, userId, scope, isPublished } = context;
	const backend = pb.baseURL;
	const path = `/api/pure3d/editions/${encodeURIComponent(editionId)}/studio-drafts`;
	let disposed = false;

	function check(signal?: AbortSignal) {
		signal?.throwIfAborted();
		scope.assertSession();
		if (
			disposed ||
			pb.baseURL !== backend ||
			!pb.authStore.isValid ||
			pb.authStore.record?.collectionName !== 'users' ||
			pb.authStore.record.id !== userId
		)
			throw new DraftError('Your Studio session changed. Reopen this edition from the workflow.');
	}

	// A routine token renewal for the same account is not a switch of workspace.
	const unsubscribe = pb.authStore.onChange(() => {
		try {
			check();
		} catch {
			disposed = true;
			invalidate();
		}
	});

	async function send(
		signal: AbortSignal,
		suffix = '',
		body?: { expectedRevision: number; raw: string }
	) {
		check(signal);
		const result = await pb.send<unknown>(path + suffix, {
			method: body ? 'POST' : 'GET',
			body,
			signal,
			cache: 'no-store',
			redirect: 'error',
			requestKey: null
		});
		check(signal);
		return result;
	}

	async function authorise(signal: AbortSignal) {
		check(signal);
		const edition = await context.authorise();
		check(signal);
		if (edition.id !== editionId || (edition.isPublished === true) !== isPublished)
			throw new DraftError('The edition changed. Reopen Studio from the workflow.');
		const capability = await send(signal, '/capability');
		if (
			!record(capability) ||
			capability.protocol !== 'studio-drafts-v1' ||
			capability.editionId !== editionId ||
			capability.accountId !== userId ||
			capability.identity !== scope.identity ||
			capability.publishedCopy !== isPublished ||
			capability.maxArchiveBytes !== MAX_SEQUENCE_BYTES
		)
			throw new DraftError('Platform drafts are unavailable for this workspace on this server.');
	}

	return {
		dispose() {
			disposed = true;
			unsubscribe();
		},
		async list(signal: AbortSignal, previous?: DraftHistory) {
			const before = previous?.nextBefore;
			await authorise(signal);
			const page = historyPage(
				await send(signal, before ? `?before=${before}` : ''),
				before ?? undefined
			);
			if (!previous || !before) return page;
			if (previous.head !== page.head)
				throw new DraftError('Platform history changed. Refresh it before continuing.');
			return { ...page, revisions: [...previous.revisions, ...page.revisions] };
		},
		async read(revision: number, signal: AbortSignal) {
			if (!ordinal(revision)) throw new DraftError('Choose an existing revision.');
			await authorise(signal);
			const result = await send(signal, `/${revision}`);
			if (
				!isRevision(result) ||
				result.revision !== revision ||
				!('raw' in result) ||
				typeof result.raw !== 'string' ||
				result.raw.length > MAX_SEQUENCE_BYTES ||
				bytes(result.raw) !== result.bytes
			)
				throw new DraftError('Studio could not verify this revision. The open scene is unchanged.');
			const archive = parseStudioArchive(result.raw, scope);
			if (archive.sequence.title !== result.title)
				throw new DraftError('This revision does not match the saved title. Refresh history.');
			checkReferences(archive, context);
			return archive;
		},
		async save(
			snapshot: StudioArchive,
			expectedRevision: number,
			signal: AbortSignal,
			unchanged: () => boolean
		) {
			check(signal);
			if (expectedRevision !== 0 && !ordinal(expectedRevision))
				throw new DraftError('Refresh platform history before saving.');
			let prepared;
			try {
				prepared = prepareStudioArchive(snapshot, scope);
			} catch {
				throw new DraftError(
					'Check the Studio archive, edition references and 2 MB limit before saving.'
				);
			}
			const { archive, raw } = prepared;
			checkReferences(archive, context);
			if (
				/\bdata:[^\s",]*,|;base64,|\bbearer\s+[\w.-]+|[?&](?:access_token|api[_-]?key)=/i.test(raw)
			)
				throw new DraftError('Remove embedded files or credentials before saving to the platform.');
			await authorise(signal);
			if (!unchanged()) throw new DraftError('Your open work changed. Review it before saving.');
			const saved = await send(signal, '', { expectedRevision, raw });
			if (
				!isRevision(saved) ||
				saved.revision !== expectedRevision + 1 ||
				saved.bytes !== bytes(raw) ||
				saved.title !== archive.sequence.title ||
				saved.publishedCopy !== isPublished
			)
				throw new DraftError('The save was not confirmed. Refresh history before trying again.');
			return saved;
		}
	};
}

export function draftError(reason: unknown, action: 'list' | 'save' | 'restore') {
	if (reason instanceof DraftError) return reason.message;
	if (reason instanceof ClientResponseError) {
		switch (reason.status) {
			case 401:
			case 403:
				return 'Studio could not verify your access. Reopen this edition from the workflow.';
			case 404:
			case 405:
			case 503:
				return 'Platform drafts or the selected revision are unavailable on this server.';
			case 409:
				return 'Another save changed the latest revision. Your work is still open. Keep a browser copy or export JSON, then refresh history.';
			case 413:
				return 'This copy exceeds the platform limit. Shorten the reading content before saving.';
			case 400:
				return 'The server rejected this Studio request. Check the archive and edition sources.';
		}
	}
	if (action === 'save') return 'The save was not confirmed. Refresh history before trying again.';
	if (action === 'restore')
		return 'Studio could not open this revision. The open scene is unchanged.';
	return 'Studio could not load platform history. Check your connection and try again.';
}
