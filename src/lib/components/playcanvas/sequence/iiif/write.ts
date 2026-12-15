import { createSequence, type SequencePoint } from '../sequence-model';
import { studioArchive, validateStudioArchive, type StudioArchive } from '../studio-document';
import { modelTagDisplay } from '../svx-tags';
import { CONTEXT, GLB, plainText, publicId } from './profile';

function baseline(archive: StudioArchive) {
	if (
		archive.edition !== undefined ||
		archive.publishedSvx !== undefined ||
		archive.svxInfo ||
		archive.sourceMedia.length ||
		archive.sequence.instances.some(({ asset }) => asset.kind !== 'local')
	)
		throw new Error('IIIF export is available only for standalone scenes with local files.');

	// Validate the projection without reopening rich text, other readings or media.
	const sequence = createSequence();
	sequence.instances = archive.sequence.instances.map((item) => ({ ...item, tracks: {} }));
	sequence.environment.background = archive.sequence.environment.background;
	const { instances, environment } = validateStudioArchive(studioArchive(sequence)).sequence;
	const models = new Map<string, { id: string; label: string }>();
	const warnings = new Set<string>();
	const visible = instances.filter(({ asset, label, baseline, modelTags }) => {
		const { visible, opacity } = modelTagDisplay(
			modelTags,
			archive.sequence.library?.sceneTags?.activeTags,
			baseline.visible,
			baseline.opacity
		);
		if (!visible || opacity === 0) {
			warnings.add('Hidden baseline instances are omitted.');
			return false;
		}
		if (!asset.id.startsWith('local-glb-')) {
			warnings.add('Splats and other non-GLB assets are omitted.');
			return false;
		}
		if (opacity < 1)
			warnings.add('Studio opacity overrides are omitted. Models may appear opaque.');
		if (!models.has(asset.id)) models.set(asset.id, { id: asset.id, label });
		return true;
	});
	if (!visible.length)
		throw new Error('Add a visible GLB to the standalone scene before exporting.');
	return {
		visible,
		models: [...models.values()],
		warnings,
		backgroundColor: environment.background
	};
}

export function iiifExportModels(archive: StudioArchive) {
	return baseline(archive).models;
}

function xyz(type: string, [x, y, z]: SequencePoint) {
	return { type, x, y, z };
}

export function exportIiifManifest(
	archive: StudioArchive,
	options: { manifestId: string; title: string; modelUrls: Record<string, string> }
) {
	const { visible, models, backgroundColor, warnings } = baseline(archive);
	const id = publicId(options.manifestId, 'manifest');
	const label = { none: [plainText(options.title)] };
	const sceneId = publicId(`${id.replace(/\/$/, '')}/scene/1`, 'Scene');
	const scene = { id: sceneId, type: 'Scene' };
	const urls = new Map<string, string>();
	const used = new Set<string>([id, sceneId]);
	for (const model of models) {
		const url = publicId(
			Object.hasOwn(options.modelUrls, model.id) && options.modelUrls[model.id],
			'model'
		);
		if (!/\.glb$/i.test(url) || used.has(url))
			throw new Error(
				'Give each distinct model its own public .glb URL, separate from the manifest.'
			);
		used.add(url);
		urls.set(model.id, url);
	}

	const physical = visible.every(
		({ calibrated, sourceUnits }) => calibrated || (sourceUnits && sourceUnits !== 'unknown')
	);
	if (!physical)
		warnings.add(
			'Some source units are unknown. Coordinates are preserved but no physical spatialScale is asserted.'
		);
	const items = visible.map(({ asset, label, baseline, metresPerUnit }, i) => {
		const annotationId = publicId(`${sceneId}/painting/${i + 1}`, 'painting');
		const model = { id: urls.get(asset.id)!, type: 'Model', format: GLB };
		// PlayCanvas scales the native model before the instance scale and Euler rotation.
		const scale = baseline.scale.map((n) => n * metresPerUnit) as SequencePoint;
		if (scale.some((n) => n < 0.000001 || n > 10_000))
			throw new Error('Combined model and instance scale exceeds Studio’s interchange range.');
		const transform = [];
		if (scale.some((n) => n !== 1)) transform.push(xyz('ScaleTransform', scale));
		if (baseline.rotation.some(Boolean)) transform.push(xyz('RotateTransform', baseline.rotation));
		return {
			id: annotationId,
			type: 'Annotation',
			motivation: ['painting'],
			exclude: ['audio', 'lights', 'cameras', 'animations'],
			label: { none: [plainText(label)] },
			body: transform.length
				? {
						id: publicId(`${annotationId}/body`, 'body'),
						type: 'SpecificResource',
						source: model,
						transform
					}
				: model,
			target: baseline.position.some(Boolean)
				? {
						id: publicId(`${annotationId}/target`, 'target'),
						type: 'SpecificResource',
						source: scene,
						selector: [xyz('PointSelector', baseline.position)]
					}
				: scene
		};
	});

	warnings.add(
		'Only visible baseline GLBs, their labels, transforms and background are exported. Units are folded into scale; calibration history and label languages are not retained.'
	);
	warnings.add(
		'Timeline, animation, cameras, lighting, environment settings, tours, annotations, articles, audio, readings, variants and inspection tools stay in Studio JSON.'
	);
	warnings.add(
		'Check every label and public GLB URL. Files are not uploaded or verified. Rights, credits, provider, metadata, summary and thumbnails are not supplied; review attribution before sharing.'
	);
	const manifest = {
		'@context': CONTEXT,
		id,
		type: 'Manifest',
		label,
		items: [
			{
				...scene,
				label,
				backgroundColor,
				...(physical ? { spatialScale: { type: 'Quantity', unit: 'm', quantityValue: 1 } } : {}),
				items: [{ id: publicId(`${sceneId}/page/1`, 'page'), type: 'AnnotationPage', items }]
			}
		]
	};
	return { manifest, warnings: [...warnings] };
}
