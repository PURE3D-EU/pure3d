import type { LocalStudioFile } from '../../authoring/studio-assets';
import { hasStudioArticlePrivateTransport } from '../../content/studio-article';
import { createSequence, createSequenceInstance } from '../sequence-model';
import { studioArchive, validateStudioArchive, type StudioArchive } from '../studio-document';

export type RegisterFile = (file: File) => Promise<LocalStudioFile>;

export function newLocalProject(model?: LocalStudioFile) {
	const sequence = createSequence(model?.name.replace(/\.glb$/i, '').trim() || 'Untitled scene');
	sequence.environment.background = '#202329';
	if (model) {
		sequence.instances.push(
			createSequenceInstance(crypto.randomUUID(), { kind: 'local', id: model.id }, model.name)
		);
	}
	return validateStudioArchive(studioArchive(sequence));
}

/** Apply after native validation, before activation or download. Never resolve a source registry. */
export function checkLocalProject(archive: StudioArchive) {
	if (archive.edition || archive.publishedSvx || archive.svxInfo || archive.sourceMedia.length)
		throw new Error('Open edition and published copies in their original workspace.');
	for (const { sequence } of [archive, ...(archive.relatedSequences ?? [])]) {
		if (
			sequence.instances.some(({ asset }) => asset.kind !== 'local') ||
			sequence.library?.media.some((item) => !item.file)
		)
			throw new Error('Standalone projects must use local models and local library media.');
		if ([sequence, ...sequence.stops].some(({ visual }) => visual?.ibl?.enabled))
			throw new Error('This project uses an environment map from the edition viewer.');
	}
	checkLocalText(JSON.stringify(archive));
}

export function checkLocalText(text: string): void {
	text = text.replace(/%[0-9a-f]{2}/gi, (hex) => String.fromCharCode(parseInt(hex.slice(1), 16)));
	if (
		hasStudioArticlePrivateTransport(text) ||
		/(?:edition|public)-[a-f0-9]{64}|\/(?:private|auth|signed|token|asset-proxy)\//i.test(text)
	)
		throw new Error('Remove private references, URL queries and credentials before continuing.');
	for (const [address] of text.matchAll(/\bhttps?:\/\/[^\s"<>\\]+/gi)) {
		const url = URL.parse(address);
		if (
			!url ||
			url.username ||
			url.password ||
			url.search ||
			url.hash ||
			!/^([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(url.hostname) ||
			/\.(?:localhost|local|internal|lan|home|corp|onion|arpa|nip\.io|sslip\.io)$/i.test(
				url.hostname
			)
		)
			throw new Error('Use public links without private hosts, credentials, queries or fragments.');
	}
}
