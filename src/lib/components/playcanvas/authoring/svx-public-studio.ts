import { parseEditionScene } from '$lib/components/voyager/edition-scene';
import { buildSvxImportReport, type SvxImportReport } from '../sequence/import-report/report';
import { createSequenceInstance, type SequenceInstance } from '../sequence/sequence-model';
import { bindSvxAssetCatalogue, selectSvxDerivative } from '../sequence/svx-assets/choices';
import type { StageAsset } from '../sequence/stage-types';
import { bindSvxAttachments } from './svx-attachments';
import {
	array, boundedText, editionUrl, materialiseSvxOverlay, object, omitSvxTransport, publishedStudioSource,
	publishedSvxTransportUrl, readSvxBlob, text
} from './svx-import-content';
import { svxPlacement } from './svx-placement';
import { projectSvxStudio } from './svx-studio';
import { LOCAL_FILE_LIMIT, LOCAL_FILE_TOTAL } from './studio-assets';
import { studioViewingFile } from './studio-viewing-copy';

const MIME = new Map([
	['mp3', 'audio/mpeg'], ['wav', 'audio/wav'], ['ogg', 'audio/ogg'], ['m4a', 'audio/mp4'],
	['mp4', 'video/mp4'], ['webm', 'video/webm'], ['png', 'image/png'], ['jpeg', 'image/jpeg'],
	['jpg', 'image/jpeg'], ['avif', 'image/avif'], ['webp', 'image/webp'], ['gif', 'image/gif']
]);

const fileKey = async (value: string) => {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
	return `public-${Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/** Rebuild the runtime registry from a safe, canonical source on each workspace reopen. */
export async function publishedSvxStudio(value: string, lifetime: AbortSignal) {
	const { url, root } = publishedStudioSource(value);
	const signal = AbortSignal.any([lifetime, AbortSignal.timeout(90_000)]);
	const source = object(JSON.parse(await boundedText(url, signal, 4 * 1024 * 1024)));
	const placement = svxPlacement(source);
	const { sceneIndex, setup } = placement;
	const scene = object(array(source.scenes)[sceneIndex]);
	const notes: string[] = [];
	const files = new Map<string, { url: URL; filename: string; name: string }>();
	const overlays = new Map<string, URL>();
	const media = new Map<string, { url: URL; mime: string }>();
	const assetUrl = (uri: string, parent?: string) => {
		if (!uri || /[\\\u0000-\u001f]|%(?:2f|5c|25)/i.test(uri)) return;
		try {
			return editionUrl(uri, parent ? editionUrl(parent, root.href, root).href : root.href, root);
		} catch {
			return;
		}
	};
	const filename = (url: URL) => decodeURIComponent(url.pathname.split('/').at(-1) || '');
	const title = omitSvxTransport(text(scene.name) || 'Published Voyager scene').trim().slice(0, 180);
	const instances: SequenceInstance[] = [];
	const nameFor = (nodeIndex: number) =>
		omitSvxTransport(text(object(array(source.nodes)[nodeIndex]).name)).slice(0, 180) ||
		`Scene model ${nodeIndex + 1}`;
	const nodes = placement.modelNodes.filter((node) => {
		if (placement.instance(node, new Map())) return true;
		notes.push(`${nameFor(node.nodeIndex)}: its source frame cannot be represented in Studio.`);
		return false;
	});
	const assetCatalogue = await bindSvxAssetCatalogue({ source, sceneIndex, setup, state: new Map(), nodes }, async (uri, kind, instanceId) => {
		const target = assetUrl(uri);
		if (!target) return;
		const name = nameFor(nodes.find((node) => node.instanceId === instanceId)?.nodeIndex ?? 0);
		const id = await fileKey(kind === 'overlay' ? `overlay:${target.href}` : target.href);
		if (kind === 'overlay') overlays.set(id, target);
		else files.set(id, { url: target, filename: filename(target), name });
		return { id, name };
	});
	for (const node of nodes) {
		const name = nameFor(node.nodeIndex);
		const chosen = selectSvxDerivative(assetCatalogue.get(node.instanceId));
		const transform = placement.instance(node, new Map());
		if (!chosen || !transform || instances.length >= 32) {
			notes.push(`${name}: omitted (unsupported file, frame or instance limit).`);
			continue;
		}
		instances.push({ ...createSequenceInstance(node.instanceId, { kind: 'published', id: chosen.assetId }, name), ...transform });
	}
	const included = new Set(instances.map(({ id }) => id));
	const attachments = await bindSvxAttachments({
		source, setup, sceneIndex, state: new Map(),
		nodes: placement.modelNodes.filter(({ instanceId }) => included.has(instanceId))
	}, parseEditionScene(source).languages, {
		canonical: (uri, parent) => assetUrl(uri, parent)?.href,
		register: async (uri, kind, parent) => {
			const target = assetUrl(uri, parent);
			if (!target) return;
			const name = filename(target);
			const mime = MIME.get(name.split('.').at(-1)?.toLowerCase() || '');
			if (!mime?.startsWith(`${kind}/`)) return;
			const assetId = await fileKey(`${kind}:${target.href}`);
			media.set(assetId, { url: target, mime });
			return { assetId, kind, name: omitSvxTransport(name).slice(0, 180) };
		},
		readText: async (uri, limit, parent) => {
			const target = assetUrl(uri, parent);
			if (target && /\.(html?|vtt)$/i.test(filename(target))) return boundedText(target, signal, limit);
		}
	}, signal);
	signal.throwIfAborted();
	let report: SvxImportReport | undefined;
	const project = () => {
		const result = projectSvxStudio(source, title || 'Published Voyager scene', instances, attachments, assetCatalogue);
		const archive = { ...result.archive, publishedSvx: url.href };
		const warnings = [...notes, ...attachments.warnings, ...result.warnings];
		report ??= buildSvxImportReport(source, archive, assetCatalogue, warnings);
		return { archive, warnings, report };
	};
	const objectUrls = new Set<string>();
	lifetime.addEventListener('abort', () => objectUrls.forEach((value) => URL.revokeObjectURL(value)), { once: true });
	let bytes = 0;
	let pending = Promise.resolve();
	const resolveAsset = (id: string, request: AbortSignal): Promise<StageAsset> => {
		const next = pending.then(async () => {
			const entry = files.get(id);
			if (!entry) throw new Error('This model is no longer available from the saved public scene.');
			const active = AbortSignal.any([lifetime, request]);
			const limit = Math.min(LOCAL_FILE_LIMIT, LOCAL_FILE_TOTAL - bytes);
			if (limit <= 0) throw new Error('Published models exceed the Studio session budget.');
			const blob = await readSvxBlob(publishedSvxTransportUrl(entry.url.href), active, limit);
			const { file, kind, size, preview } = await studioViewingFile(new File([blob], entry.filename), active, limit);
			active.throwIfAborted();
			bytes += size;
			const objectUrl = URL.createObjectURL(file);
			objectUrls.add(objectUrl);
			return { kind, url: objectUrl, filename: entry.filename, name: entry.name, preview };
		});
		pending = next.then(() => undefined, () => undefined);
		return next;
	};
	const resolveSourceMedia = async (id: string, request: AbortSignal) => {
		const entry = media.get(id);
		if (!entry) throw new Error('This medium is no longer available from the saved public scene.');
		const active = AbortSignal.any([lifetime, request]);
		const blob = await readSvxBlob(publishedSvxTransportUrl(entry.url.href), active, 64 * 1024 * 1024);
		return blob.slice(0, blob.size, entry.mime);
	};
	const resolveOverlay = async (id: string, request: AbortSignal) => {
		const target = overlays.get(id);
		if (!target) throw new Error('This zone overlay is not in the saved public scene.');
		const active = AbortSignal.any([lifetime, request]);
		const blob = await readSvxBlob(publishedSvxTransportUrl(target.href), active, 16 * 1024 * 1024);
		return materialiseSvxOverlay(blob, filename(target), objectUrls, active);
	};
	return {
		project, assetCatalogue, resolveAsset, resolveOverlay, resolveSourceMedia, source: url.href,
		// Reconnecting a draft needs the current source report, never a count of the edited draft.
		get report() {
			return report ?? project().report;
		}
	};
}
