import { pb } from '$lib/database/client';
import { authStore } from '$lib/database/stores/auth.svelte';
import { resolvePageContext } from '$lib/utils/page-permissions';
import { getEditionRoot } from '$lib/utils/asset-urls';
import { pbNormalize, pbStrippedBasename } from '$lib/utils/pb-filename';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import { correctedMedia, editionFileToken, legacyAliases } from '$lib/components/voyager/edition-reader';
import {
	canOpenEditionStudio,
	EditionStudioAccessError,
	EditionStudioSourceError,
	platformStudioIdentity
} from '$lib/workflow/edition-studio-access';
import { LOCAL_FILE_LIMIT, LOCAL_FILE_TOTAL } from './authoring/studio-assets';
import { studioViewingFile } from './authoring/studio-viewing-copy';
import { array, materialiseSvxOverlay, object, omitSvxTransport, readSvxBlob as readFile, text } from './authoring/svx-import-content';
import { svxPlacement, type SvxModelNode } from './authoring/svx-placement';
import { bindSvxAttachments } from './authoring/svx-attachments';
import { projectSvxStudio } from './authoring/svx-studio';
import { bindSvxAssetCatalogue, selectSvxDerivative, type SvxAssetCatalogue } from './sequence/svx-assets/choices';
import { parseEditionScene } from '$lib/components/voyager/edition-scene';
import { createSequence, createSequenceInstance } from './sequence/sequence-model';
import { prepareStudioArchive, studioArchive, type EditionDraftScope } from './sequence/studio-document';
import { buildSvxImportReport } from './sequence/import-report/report';
import type { StageAsset } from './sequence/stage-types';

const authMatches = (userId: string) =>
	pb.authStore.isValid &&
	pb.authStore.record?.collectionName === 'users' &&
	pb.authStore.record.id === userId &&
	!authStore.sessionLocked;

const modelNames = (record: RecordModel) =>
	[text(record.modelFile), ...array(record.modelAssets).map(text)].filter(Boolean);
const sourceVersion = (record: RecordModel) =>
	JSON.stringify([
		record.isPublished,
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
		omitSvxTransport(value)
			.trim()
			.slice(0, 180) || fallback
	);
}

type Source = { filename: string; url?: URL };
type Model = { name: string; source: Source; node?: SvxModelNode; id?: string };

function safePath(value: string, allowParents = false) {
	if (!value || /[\\?#:\u0000-\u001f]|%(?:2f|5c|25)/i.test(value)) return null;
	let decoded: string;
	try {
		decoded = decodeURIComponent(value);
	} catch {
		return null;
	}
	if (decoded.startsWith('/') || (!allowParents && decoded.split('/').includes('..')) || /[\\?#:\u0000-\u001f]/.test(decoded))
		return null;
	return decoded;
}

const mediaTypes = new Map([
	['mp3', 'audio/mpeg'], ['wav', 'audio/wav'], ['ogg', 'audio/ogg'], ['m4a', 'audio/mp4'],
	['mp4', 'video/mp4'], ['webm', 'video/webm'], ['png', 'image/png'], ['jpeg', 'image/jpeg'],
	['jpg', 'image/jpeg'], ['avif', 'image/avif'], ['webp', 'image/webp'], ['gif', 'image/gif']
]);

/** Public record visibility is not an edit grant. Recheck the actor and access on every entry. */
export function editionStudioSession(
	editionId: string,
	userId: string,
	signal: AbortSignal,
	onDenied: () => void
) {
	const assertSession = () => {
		signal.throwIfAborted();
		if (!authMatches(userId)) throw new EditionStudioAccessError();
	};
	let platformIdentity: string | null | undefined;
	let published: boolean | undefined;
	let checking: Promise<RecordModel> | undefined;
	function authorise() {
		checking ??= (async () => {
			try {
				assertSession();
				if (!/^[a-z0-9_-]+$/i.test(editionId)) throw new EditionStudioAccessError();
				const user = await authStore.refreshSession();
				assertSession();
				if (user.id !== userId || user.collectionName !== 'users')
					throw new EditionStudioAccessError();
				const edition = await pb.collection('editions').getOne(editionId, {
					expand: 'collection',
					signal,
					cache: 'no-store',
					redirect: 'error'
				});
				assertSession();
				if (
					edition.id !== editionId ||
					typeof edition.isPublished !== 'boolean' ||
					(published !== undefined && edition.isPublished !== published)
				)
					throw new EditionStudioAccessError();
				published = edition.isPublished;
				if (platformIdentity !== null) {
					const identity = await platformStudioIdentity(edition, userId, signal);
					if (platformIdentity && !identity)
						throw new Error('Studio could not recheck access. Try again when the service is available.');
					if (platformIdentity && identity !== platformIdentity)
						throw new EditionStudioAccessError();
					platformIdentity = identity;
				}
				if (!platformIdentity) {
					// Before storage deployment, browser copies still require fresh server membership.
					const roles = await resolvePageContext({
						globalRole: user.role,
						userProfileId: userId,
						collectionId: edition.collection,
						editionId,
						strict: true,
						signal
					});
					if (!canOpenEditionStudio(edition, userId, roles)) throw new EditionStudioAccessError();
				}
				assertSession();
				return edition;
			} catch (reason) {
				if (
					reason instanceof EditionStudioAccessError ||
					(reason instanceof ClientResponseError && [401, 403, 404].includes(reason.status))
				) {
					onDenied();
					throw new EditionStudioAccessError();
				}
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
		const identity = platformIdentity ?? (await digest(pb.baseURL, editionId));
		const scope: EditionDraftScope = {
			identity,
			key: `pure3d:studio:edition:v1:${await digest(identity, userId)}`,
			assertSession
		};
		const title = label(text(edition.dcTitle) || text(edition.title), 'Edition scene');
		const isPublished = edition.isPublished === true;
		const notes: string[] = isPublished
			? ['You are editing a separate Studio copy. The published edition stays unchanged.']
			: [];
		if (!platformIdentity)
			notes.push('Platform drafts are unavailable. Save in this browser or export Studio JSON.');
		const models: Model[] = [];
		const sources = new Map<string, Model>();
		const overlays = new Map<string, Source>();
		let assetCatalogue: SvxAssetCatalogue = new Map();
		const files = [...new Set(modelNames(edition))];
		const fileUrls = Object.fromEntries(files.map((file) => [file, pb.files.getURL(edition, file)]));
		const migratedFiles = legacyAliases(fileUrls);
		let legacyRoot: URL | undefined;
		let legacyDocument: URL | undefined;
		const collection = Number(edition.expand?.collection?.pubNum);
		const number = Number(edition.pubNum);
		if (
			!edition.sceneDocument &&
			(!edition.modelFile || (isPublished && edition.settingsSceneFile)) &&
			Number.isSafeInteger(collection) && collection > 0 &&
			Number.isSafeInteger(number) && number > 0
		) {
			legacyRoot = new URL(getEditionRoot(collection, number), location.href);
			const path = safePath(text(edition.settingsSceneFile) || 'scene.svx.json');
			if (path) {
				const document = new URL(path, legacyRoot);
				if (document.origin === legacyRoot.origin && document.pathname.startsWith(legacyRoot.pathname))
					legacyDocument = document;
			}
		}
		async function fileUrl(record: RecordModel, source: Source) {
			assertSession();
			if (source.url) return source.url;
			const token = await editionFileToken(record, signal);
			assertSession();
			return pb.files.getURL(record, source.filename, { token });
		}
		const sourceFor = (uri: string, parent?: string): Source | undefined => {
			const path = safePath(uri, !!parent);
			if (!path) return;
			const basename = path.split('/').at(-1)!;
			if (legacyRoot && legacyDocument) {
				const relative = parent ? safePath(parent) : undefined;
				if (parent && !relative) return;
				const target = new URL(path, relative ? new URL(relative, legacyRoot) : legacyRoot);
				if (target.origin === legacyRoot.origin && target.pathname.startsWith(legacyRoot.pathname))
					return { filename: basename, url: target };
				return;
			}
			const exact = files.includes(basename) ? basename : undefined;
			const aliases = files.filter((file) => pbStrippedBasename(file) === pbNormalize(basename));
			let filename = exact ?? (aliases.length === 1 ? aliases[0] : undefined);
			if (!filename && !aliases.length) {
				const article = parent?.split('/').at(-1)?.slice(0, 19) ?? '';
				const alias = migratedFiles.get(pbNormalize(basename.toLowerCase())) ??
					migratedFiles.get(correctedMedia[article]?.[basename]);
				if (alias) filename = files.find((file) => fileUrls[file] === alias);
			}
			return filename ? { filename } : undefined;
		};
		let scene: Record<string, unknown> | undefined;
		let placement: ReturnType<typeof svxPlacement> | undefined;
		if (edition.sceneDocument || legacyRoot) {
			try {
				const document: Source = { filename: text(edition.sceneDocument), url: legacyDocument };
				if (!document.filename && !document.url) throw new Error();
				const body = await readFile(await fileUrl(edition, document), signal, 4 * 1024 * 1024);
				const candidate = object(JSON.parse(await body.text()));
				placement = svxPlacement(candidate);
				const nameFor = ({ nodeIndex }: SvxModelNode) =>
					label(text(object(array(candidate.nodes)[nodeIndex]).name), `Scene model ${nodeIndex + 1}`);
				const nodes = placement.modelNodes.filter((node) => {
					if (placement?.instance(node, new Map())) return true;
					notes.push(`${nameFor(node)}: its authored frame cannot be represented by a Studio model.`);
					return false;
				});
				assetCatalogue = await bindSvxAssetCatalogue({
					source: candidate, sceneIndex: placement.sceneIndex, setup: placement.setup,
					state: new Map(), nodes
				}, async (uri, kind, instanceId) => {
					const source = sourceFor(uri);
					if (!source) return;
					const node = nodes.find((node) => node.instanceId === instanceId);
					const name = node ? nameFor(node) : 'Edition model';
					const id = `edition-${await digest(identity, source.url ? `legacy:${source.url.href}` : `upload:${source.filename}`, ...(kind === 'overlay' ? [kind] : []))}`;
					if (kind === 'overlay') overlays.set(id, source);
					else sources.set(id, { source, name });
					return { id, name: kind === 'overlay' ? label(source.filename, 'Zone overlay') : name };
				});
				for (const [index, node] of nodes.entries()) {
					const derivative = selectSvxDerivative(assetCatalogue.get(node.instanceId));
					const registered = derivative && sources.get(derivative.assetId);
					if (index >= 32) notes.push(`${nameFor(node)}: beyond Studio’s 32 instance limit.`);
					else if (!registered) notes.push(`${nameFor(node)}: no unambiguous self-contained edition GLB or PLY.`);
					else models.push({ ...registered, node, id: derivative!.assetId });
				}
				scene = candidate;
				notes.unshift(`Read ${legacyRoot ? 'legacy' : 'saved'} Voyager SVX, scene ${placement.sceneIndex + 1} of ${placement.sceneCount}. Only the active scene is projected.`);
			} catch {
				signal.throwIfAborted();
				throw new EditionStudioSourceError(
					'Studio could not read this Voyager scene. Check the original edition in Voyager. No substitute model was opened.'
				);
			}
		} else if (edition.modelFile) {
			if (/\.(glb|ply)$/i.test(edition.modelFile))
				models.push({
					name: label(pbStrippedBasename(edition.modelFile), 'Edition model'),
					source: { filename: edition.modelFile }
				});
			else throw new EditionStudioSourceError(
				'Studio requires a self-contained GLB or PLY model. This edition uses another format.'
			);
			notes.push('No saved Voyager scene was found. Other attachments are not treated as scene models without an SVX reference.');
		} else {
			notes.push('No primary model or saved Voyager scene was found. Unreferenced attachments were not opened.');
		}

		if (!models.length && (scene || isPublished))
			throw new EditionStudioSourceError(
				'No supported GLB or PLY model could be resolved for this edition. Open the original in Voyager.'
			);

		const instances = await Promise.all(models.map(async (model, index) => {
			const { filename, url } = model.source;
			const id = model.id ?? `edition-${await digest(identity, url ? `legacy:${url.href}` : `upload:${filename}`)}`;
			sources.set(id, model);
			const instance = createSequenceInstance(model.node?.instanceId ?? `model-${index + 1}`, { kind: 'edition', id }, model.name);
			return model.node ? { ...instance, ...placement?.instance(model.node, new Map()) } : instance;
		}));
		const blank = createSequence(title);
		blank.instances = instances;
		let archive = studioArchive(blank);
		const mediaSources = new Map<string, { source: Source; mime: string }>();
		if (scene && placement) {
			try {
				const attachments = await bindSvxAttachments({
					source: scene, setup: placement.setup, sceneIndex: placement.sceneIndex,
					state: new Map(), nodes: models.flatMap(({ node }) => node ? [node] : [])
				}, parseEditionScene(scene).languages, {
					canonical: (uri, parent) => {
						const source = sourceFor(uri, parent);
						return source?.url?.href ?? source?.filename;
					},
					register: async (uri, kind, parent) => {
						const source = sourceFor(uri, parent);
						const mime = mediaTypes.get(source?.filename.split('.').at(-1)?.toLowerCase() || '');
						if (!source || !mime?.startsWith(`${kind}/`)) return;
						const assetId = `edition-${await digest(identity, source.url?.href || source.filename, kind)}`;
						mediaSources.set(assetId, { source, mime });
						return { assetId, kind, name: label(source.filename, `${kind} attachment`) };
					},
					readText: async (uri, limit, parent) => {
						const source = sourceFor(uri, parent);
						if (!source || !/\.(html?|vtt)$/i.test(source.filename)) return;
						return (await readFile(await fileUrl(edition, source), signal, limit)).text();
					}
				}, signal);
				const projection = projectSvxStudio(scene, title, instances, attachments, assetCatalogue);
				archive = projection.archive;
				notes.push(
					`Opened ${archive.reading ? 1 + (archive.relatedSequences?.length ?? 0) : 0} editable reading lists. Each list has its own editable scene copy.`,
					...attachments.warnings, ...projection.warnings
				);
			} catch {
				signal.throwIfAborted();
				throw new EditionStudioSourceError(
					'Studio could not copy the complete reading lists. No draft was changed. Open the original in Voyager to read the edition.'
				);
			}
			notes.push('This is a native Studio projection, not a lossless Voyager conversion.');
		}
		const { archive: initial } = prepareStudioArchive({ ...archive, edition: identity }, scope);
		const entries = Array.from(new Map(instances.map((instance, index) => [
			instance.asset.id, { id: instance.asset.id, name: instance.label,
				kind: (/\.ply$/i.test(models[index].source.filename) ? 'splat' : 'mesh') as StageAsset['kind'] }
		])).values());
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
				const limit = Math.min(LOCAL_FILE_LIMIT, LOCAL_FILE_TOTAL - totalBytes);
				const blob = await readFile(await fileUrl(current, model.source), activeSignal, limit);
				const { file, kind, size, preview } = await studioViewingFile(new File([blob], filename), activeSignal, limit);
				assertSession();
				const url = URL.createObjectURL(file);
				runtimeUrls.add(url);
				totalBytes += size;
				return { kind, url, filename, name: model.name, preview };
			});
			queue = task.then(() => undefined, () => undefined);
			return task;
		};
		const resolveSourceMedia = async (id: string, requestSignal: AbortSignal) => {
			const activeSignal = AbortSignal.any([signal, requestSignal]);
			activeSignal.throwIfAborted();
			const media = mediaSources.get(id);
			if (!media) throw new Error('This source medium is not available in the current edition.');
			const current = await authorise();
			if (sourceVersion(current) !== version)
				throw new Error('Edition files changed. Close Studio and reopen it from the workflow.');
			const result = await readFile(await fileUrl(current, media.source), activeSignal, 64 * 1024 * 1024);
			assertSession();
			return result.slice(0, result.size, media.mime);
		};
		assertSession();
		const resolveOverlay = async (id: string, requestSignal: AbortSignal) => {
			const activeSignal = AbortSignal.any([signal, requestSignal]);
			const source = overlays.get(id);
			if (!source) throw new Error('This zone overlay is not in the current edition.');
			const current = await authorise();
			if (sourceVersion(current) !== version)
				throw new Error('Edition files changed. Close Studio and reopen it from the workflow.');
			const blob = await readFile(await fileUrl(current, source), activeSignal, 16 * 1024 * 1024);
			return materialiseSvxOverlay(blob, source.filename, runtimeUrls, activeSignal);
		};
		return {
			editionId,
			userId,
			isPublished,
			scope,
			title,
			notes,
			initial,
			report: scene ? buildSvxImportReport(scene, initial, assetCatalogue, notes) : undefined,
			entries,
			assetCatalogue,
			resolveAsset,
			resolveOverlay,
			resolveSourceMedia,
			authorise
		};
	}

	return { load, authorise };
}

export type EditionStudioContext = Awaited<ReturnType<ReturnType<typeof editionStudioSession>['load']>>;
