import { pb } from '$lib/database/client';
import { authStore } from '$lib/database/stores/auth.svelte';
import { GlobalRole } from '$lib/types/roles';
import { getEditionRoot } from '$lib/utils/asset-urls';
import { pbNormalize, pbStrippedBasename } from '$lib/utils/pb-filename';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import { editionFileToken } from '$lib/components/voyager/edition-reader';
import { canOpenEditionStudio, EditionStudioAccessError } from '$lib/workflow/edition-studio-access';
import { inspectStudioFile, LOCAL_FILE_LIMIT, LOCAL_FILE_TOTAL } from './authoring/studio-assets';
import { projectSvxTour } from './authoring/svx-import';
import { array, object, text } from './authoring/svx-import-content';
import { createSequence, createSequenceInstance, sequenceFromTour } from './sequence/sequence-model';
import { parseStudioArchive, studioArchive, type EditionDraftScope } from './sequence/studio-document';
import type { StageAsset } from './sequence/stage-types';

const authMatches = (userId: string) =>
	pb.authStore.isValid &&
	pb.authStore.record?.collectionName === 'users' &&
	pb.authStore.record.id === userId &&
	pb.authStore.record.role === GlobalRole.Admin &&
	!authStore.sessionLocked;

const modelNames = (record: RecordModel) =>
	[text(record.modelFile), ...array(record.modelAssets).map(text)].filter(Boolean);
const sourceVersion = (record: RecordModel) =>
	JSON.stringify([
		record.modelFile,
		record.modelAssets,
		record.sceneDocument,
		record.settingsSceneFile,
		record.pubNum,
		record.collection,
		record.expand?.collection?.pubNum
	]);

async function digest(...values: string[]) {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(values)));
	return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Archive text may contain provenance, never source transport URLs or credentials.
function label(value: string, fallback: string) {
	return (
		value
			.replace(/(?:[\w+.-]+:)?\/\/[^\s"'<>]+|eyJ[\w-]+\.[\w-]+\.[\w-]+/gi, '[link omitted]')
			.trim()
			.slice(0, 180) || fallback
	);
}

type Source = { filename: string; url?: URL };
type Model = { name: string; source: Source };

function safePath(value: string) {
	if (!value || /[\\?#:\u0000-\u001f]|%(?:2f|5c|25)/i.test(value)) return null;
	let decoded: string;
	try {
		decoded = decodeURIComponent(value);
	} catch {
		return null;
	}
	if (decoded.startsWith('/') || decoded.split('/').includes('..') || /[\\?#:\u0000-\u001f]/.test(decoded))
		return null;
	return decoded;
}

function activeModels(source: Record<string, unknown>) {
	const scenes = array(source.scenes);
	const active = Number.isInteger(source.scene) ? Number(source.scene) : 0;
	const nodes = array(source.nodes);
	const models = array(source.models);
	if (!scenes[active] || nodes.length > 2000 || models.length > 2000)
		throw new Error('The active scene is invalid or too complex.');
	const pending = [...array(object(scenes[active]).nodes)];
	const seen = new Set<number>();
	const geometry: { name: string; uri: string }[] = [];
	for (let cursor = 0; cursor < pending.length; cursor++) {
		const id = pending[cursor];
		if (typeof id !== 'number' || !Number.isInteger(id) || !nodes[id] || seen.has(id) || pending.length > 2000)
			throw new Error('The active scene has an ambiguous node graph.');
		seen.add(id);
		const node = object(nodes[id]);
		pending.push(...array(node.children));
		if (node.model === undefined) continue;
		const model = typeof node.model === 'number' && Number.isInteger(node.model)
			? object(models[node.model])
			: {};
		const derivative = array(model.derivatives).map(object).find(({ usage }) => usage === 'Web3D');
		const primary = array(derivative?.assets)
			.map(object)
			.find(({ type }) => type === 'Model' || type === 'Geometry');
		geometry.push({
			name: label(text(node.name) || text(model.name), `Scene model ${geometry.length + 1}`),
			uri: text(primary?.uri)
		});
	}
	return { geometry, active, sceneCount: scenes.length };
}

async function readFile(url: string | URL, signal: AbortSignal, limit: number) {
	const response = await fetch(url, {
		signal: AbortSignal.any([signal, AbortSignal.timeout(90_000)]),
		cache: 'no-store',
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		redirect: 'error'
	});
	if (!response.ok || !response.body) throw new Error('The edition file could not be read.');
	const reader = response.body.getReader();
	const chunks: Uint8Array<ArrayBuffer>[] = [];
	let size = 0;
	try {
		while (true) {
			const { value, done } = await reader.read();
			if (done) return new Blob(chunks);
			size += value.byteLength;
			if (size > limit) throw new Error('The edition file exceeds Studio’s size limit.');
			chunks.push(value.slice());
		}
	} finally {
		await reader.cancel();
	}
}

/** Existing PocketBase record/file rules authorise reads; this workspace never updates a record. */
export function editionStudioSession(editionId: string, userId: string, signal: AbortSignal) {
	const assertSession = () => {
		signal.throwIfAborted();
		if (!authMatches(userId)) throw new EditionStudioAccessError();
	};
	let checking: Promise<RecordModel> | undefined;
	function authorise() {
		checking ??= (async () => {
			assertSession();
			try {
				const user = await authStore.refreshSession();
				assertSession();
				if (user.id !== userId || user.role !== GlobalRole.Admin) throw new EditionStudioAccessError();
				const edition = await pb.collection('editions').getOne(editionId, {
					expand: 'collection',
					signal,
					cache: 'no-store'
				});
				assertSession();
				if (!canOpenEditionStudio(edition)) throw new EditionStudioAccessError();
				return edition;
			} catch (reason) {
				if (reason instanceof ClientResponseError && [401, 403, 404].includes(reason.status))
					throw new EditionStudioAccessError();
				throw reason;
			}
		})().finally(() => (checking = undefined));
		return checking;
	}

	const runtimeUrls = new Set<string>();
	signal.addEventListener('abort', () => {
		for (const url of runtimeUrls) URL.revokeObjectURL(url);
		runtimeUrls.clear();
	}, { once: true });

	async function load() {
		const edition = await authorise();
		const version = sourceVersion(edition);
		const identity = await digest(pb.baseURL, editionId);
		const scope: EditionDraftScope = {
			identity,
			key: `pure3d:studio:edition:v1:${await digest(identity, userId)}`,
			assertSession
		};
		const title = label(text(edition.dcTitle) || text(edition.title), 'Edition scene');
		const notes: string[] = [];
		const models: Model[] = [];
		const files = [...new Set(modelNames(edition))];
		let legacyRoot: URL | undefined;
		let legacyDocument: URL | undefined;
		const collection = Number(edition.expand?.collection?.pubNum);
		const number = Number(edition.pubNum);
		if (!edition.sceneDocument && !edition.modelFile && !files.length &&
			Number.isSafeInteger(collection) && collection > 0 && Number.isSafeInteger(number) && number > 0) {
			legacyRoot = new URL(getEditionRoot(collection, number), location.href);
			const path = safePath(text(edition.settingsSceneFile) || 'scene.svx.json');
			if (path) {
				const document = new URL(path, legacyRoot);
				if (document.pathname.startsWith(legacyRoot.pathname)) legacyDocument = document;
			}
		}
		async function fileUrl(record: RecordModel, source: Source) {
			assertSession();
			if (source.url) return source.url;
			const token = await editionFileToken(record, signal);
			assertSession();
			return pb.files.getURL(record, source.filename, { token });
		}
		let scene: Record<string, unknown> | undefined;
		let sourceModels = 0;
		if (edition.sceneDocument || legacyRoot) {
			try {
				const document: Source = { filename: text(edition.sceneDocument), url: legacyDocument };
				if (!document.filename && !document.url) throw new Error();
				const body = await readFile(await fileUrl(edition, document), signal, 4 * 1024 * 1024);
				const candidate = object(JSON.parse(await body.text()));
				const selection = activeModels(candidate);
				sourceModels = selection.geometry.length;
				for (const { name, uri } of selection.geometry) {
					const path = safePath(uri);
					let source: Source | undefined;
					if (!path || !/\.(glb|ply)$/i.test(path)) {
						notes.push(`${name}: no supported, edition-relative GLB or PLY reference in the active scene.`);
						continue;
					}
					const basename = path.split('/').at(-1)!;
					if (legacyRoot && legacyDocument) {
						const url = new URL(path, legacyDocument);
						if (url.pathname.startsWith(legacyRoot.pathname)) source = { filename: basename, url };
					} else {
						const exact = files.includes(basename) ? basename : undefined;
						const aliases = files.filter((file) => pbStrippedBasename(file) === pbNormalize(basename));
						const filename = exact ?? (aliases.length === 1 ? aliases[0] : undefined);
						if (filename) source = { filename };
					}
					if (!source) notes.push(`${name}: no unambiguous matching edition file.`);
					else if (models.length >= 32) notes.push(`${name}: beyond Studio’s 32 instance limit.`);
					else models.push({ name, source });
				}
				scene = candidate;
				notes.unshift(`Read ${legacyRoot ? 'legacy' : 'saved'} Voyager SVX, scene ${selection.active + 1} of ${selection.sceneCount}. Only the active scene is projected.`);
			} catch {
				signal.throwIfAborted();
				notes.push('The saved Voyager scene could not be read or is unsupported. No substitute model was opened.');
			}
		} else if (edition.modelFile) {
			if (/\.(glb|ply)$/i.test(edition.modelFile))
				models.push({
					name: label(pbStrippedBasename(edition.modelFile), 'Edition model'),
					source: { filename: edition.modelFile }
				});
			else notes.push('The edition’s primary model format is not supported in Studio.');
			notes.push('No saved Voyager scene was found. Other attachments are not treated as scene models without an SVX reference.');
		} else {
			notes.push('No primary model or saved Voyager scene was found. Unreferenced attachments were not opened.');
		}

		const sources = new Map<string, Model>();
		const instances = await Promise.all(models.map(async (model, index) => {
			const { filename, url } = model.source;
			const id = `edition-${await digest(identity, url ? `legacy:${url.href}` : `upload:${filename}`)}`;
			sources.set(id, model);
			const instance = createSequenceInstance(`model-${index + 1}`, { kind: 'edition', id }, model.name);
			instance.baseline.position = [index * 2, 0, 0];
			return instance;
		}));
		let sequence = createSequence(title);
		if (scene && models.length) {
			try {
				const projection = await projectSvxTour(
					scene,
					{ id: instances[0].asset.id, name: title },
					signal,
					undefined,
					sourceModels === 1 && /\.glb$/i.test(models[0].source.filename)
				);
				sequence = sequenceFromTour(projection.tour);
				notes.push(`Starting projection: “${projection.tour.title}”, ${sequence.stops.length} manual Studio steps. ${projection.coverage.summary}${projection.relatedTours?.length ? ' Other reading lists remain in Voyager.' : ''}`);
			} catch {
				signal.throwIfAborted();
				notes.push('No compatible reading list could be projected. The original scene is unchanged in Voyager.');
			}
			notes.push('This is not a lossless conversion. Voyager transforms, lighting, timing, article files, media and other scene features are not reproduced.');
		}
		sequence.instances = instances;
		let initial;
		try {
			initial = parseStudioArchive(JSON.stringify({ ...studioArchive(sequence), edition: identity }), scope);
		} catch {
			const blank = createSequence(title);
			blank.instances = instances;
			initial = { ...studioArchive(blank), edition: identity };
			notes.push('The reading projection could not be kept safely. Only model references were opened.');
		}
		const entries = Array.from(sources, ([id, { name, source }]) => ({
			id,
			name,
			kind: (/\.ply$/i.test(source.filename) ? 'splat' : 'mesh') as StageAsset['kind']
		}));
		let queue = Promise.resolve();
		let totalBytes = 0;
		const resolveAsset = (id: string, requestSignal: AbortSignal): Promise<StageAsset> => {
			const task = queue.then(async () => {
				const activeSignal = AbortSignal.any([signal, requestSignal]);
				activeSignal.throwIfAborted();
				const model = sources.get(id);
				if (!model) throw new Error('This saved model is no longer in the edition’s current source.');
				const current = await authorise();
				if (sourceVersion(current) !== version)
					throw new Error('Edition files changed. Close Studio and reopen it from the workflow.');
				const { filename } = model.source;
				const blob = await readFile(await fileUrl(current, model.source), activeSignal, Math.min(LOCAL_FILE_LIMIT, LOCAL_FILE_TOTAL - totalBytes));
				const info = await inspectStudioFile(new File([blob], filename), activeSignal);
				assertSession();
				const url = URL.createObjectURL(blob);
				runtimeUrls.add(url);
				totalBytes += info.size;
				return { kind: info.kind, url, filename, name: model.name };
			});
			queue = task.then(() => undefined, () => undefined);
			return task;
		};
		assertSession();
		return { scope, title, notes, initial, entries, resolveAsset, authorise };
	}

	return { load, authorise };
}

export type EditionStudioContext = Awaited<ReturnType<ReturnType<typeof editionStudioSession>['load']>>;
