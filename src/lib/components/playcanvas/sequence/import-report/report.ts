import { parseEditionScene } from '$lib/components/voyager/edition-scene';
import { array, object, omitSvxTransport } from '../../authoring/svx-import-content';
import type { StudioArchive } from '../studio-document';
import type { SvxAssetCatalogue } from '../svx-assets/choices';
import { publishedExamples } from './examples';
import { inventorySvx } from './inventory';
import { inventoryProjection } from './projection';

export type SvxImportReport = ReturnType<typeof buildSvxImportReport>;

const sample = (items: (number | string)[]) =>
	`${items.slice(0, 8).join(', ')}${items.length > 8 ? '…' : ''}`;

/** A session snapshot of the source projection, never part of a draft or export. */
export function buildSvxImportReport(
	source: Record<string, unknown>,
	archive: StudioArchive,
	catalogue: SvxAssetCatalogue,
	warnings: readonly string[]
) {
	const input = inventorySvx(source);
	const parsed = parseEditionScene(source);
	const output = inventoryProjection(archive, catalogue);
	const { sequence } = archive;
	const tours = array(input.setup.tours);
	const steps = tours.reduce<number>((sum, tour) => sum + array(object(tour).steps).length, 0);
	const missingSnapshots = parsed.tours.flatMap((tour) =>
		tour.steps
			.filter(({ id }) => !input.stateIds.has(id))
			.map((step) => `${tour.sourceIndex + 1}/${step.sourceIndex + 1}`)
	);
	const summary = [
		{ label: 'Model instances', imported: output.instances, source: input.modelNodes },
		{ label: 'Tours', imported: output.tours.size, source: tours.length },
		{ label: 'Tour steps', imported: output.steps, source: steps },
		{ label: 'Annotations', imported: output.annotations, source: parsed.annotations.length },
		{ label: 'Articles', imported: output.articles, source: parsed.articles.length }
	];
	const native = [
		`Editable lists: ${output.lists}. Language copies and generated indexes count separately. List languages: ${output.languages.join(', ') || 'none'}.`,
		`${output.derivatives} of ${input.derivatives} model derivatives registered across scene instances. ${output.files} distinct model file references and ${output.overlays} zone overlay bindings.`,
		`${output.images} image, ${output.audio} audio and ${output.video} video file references in the libraries. ${output.captions} files have caption text. Source audio records: ${input.audio}.`
	];
	if (output.steps)
		native.push(
			`${output.transitions} tour steps have transition settings. Steps wait for the reader; transition time is not reading time.`
		);
	if (output.annotations)
		native.push(
			`${output.anchors} annotation IDs have a model anchor. Check their positions and tag visibility in the reader.`
		);
	if (sequence.camera) native.push('Studio has an opening camera pose.');
	if (sequence.presentation?.interface)
		native.push('Interface settings affect reader controls, not the Studio workspace.');
	const appearance = [
		sequence.visual?.backdrop && 'backdrop',
		sequence.visual?.materials && 'materials',
		sequence.visual?.lights?.length && 'lighting',
		sequence.visual?.ibl && 'reflections',
		sequence.visual?.section && 'section plane',
		sequence.visual?.tape && 'tape'
	].filter(Boolean);
	const approximate = [];
	if (appearance.length)
		approximate.push(
			`Compare ${appearance.join(', ')} in Voyager. The rendering engines differ, particularly for shadows and surface colour.`
		);
	if (input.lights)
		approximate.push(
			`Source light nodes: ${input.lights}. Studio direct lights: ${sequence.visual?.lights?.length ?? 0}. Reflection map: ${sequence.visual?.ibl ? 'configured' : 'none'}. Compare intensity and shadows.`
		);
	if (output.instances)
		approximate.push(
			'Studio flattens the model hierarchy. Check scale and placement before measuring.'
		);
	if (output.steps)
		approximate.push(
			'Compare camera paths and changes between steps. Studio carries sparse snapshot values forward within each tour.'
		);
	if (output.articles)
		approximate.push(
			'Studio sanitises article content. Compare formatting, links and embedded media with the original.'
		);
	if (output.anchors)
		approximate.push(
			'Studio draws its own pins. Appearance and visibility may differ from Voyager.'
		);
	const retained = [];
	if (Object.keys(archive.svxInfo ?? {}).length)
		retained.push(
			'The copied SVX source details describe the document, not a licence for its assets.'
		);
	if (sequence.presentation?.ar)
		retained.push(
			'AR placement settings are metadata only. Studio does not place the model in AR.'
		);
	const unsupported = [];
	if (input.sceneCount > 1)
		unsupported.push('Other scenes remain in Voyager. Select the required scene there.');
	for (const { label, imported, source: count } of summary) {
		if (imported < count)
			unsupported.push(
				`${label}: ${count - imported} not imported. Compare the source and import notes.`
			);
	}
	if (input.derivatives > output.derivatives)
		unsupported.push(
			'Not every derivative was registered. Check model formats, quality choices and edition file access.'
		);
	if (output.unavailable)
		unsupported.push(
			`${output.unavailable} article language versions have unavailable content. Check the original files and permissions.`
		);
	if (output.anchors < output.annotations)
		unsupported.push(
			'Some annotations have no model anchor. Check the model and pin placement before sharing.'
		);
	if (input.cameras && !sequence.camera)
		unsupported.push('No opening camera pose was imported. Reframe the scene in Studio.');
	if (input.images || input.processNotes)
		unsupported.push(
			`Source only: ${input.images} image catalogue entries and ${input.processNotes} process notes. These are not library attachments.`
		);
	if (input.shadowSide) unsupported.push('Independent shadow side settings remain in Voyager.');
	if (missingSnapshots.length)
		unsupported.push(
			`Steps without a matching snapshot: ${missingSnapshots.length}. Check tour/step ${sample(missingSnapshots)}.`
		);
	const unknown = [
		`${input.states} snapshot states and ${input.targets} targets declared. Declarations do not prove a change was applied.`,
		'File references do not confirm download, decoding or playback. Inspect the stage and play the tour before relying on this copy.'
	];
	if (input.unknownTargets.length)
		unknown.push(
			`Unrecognised snapshot paths: ${input.unknownTargets.length}. Check target numbers ${sample(input.unknownTargets)} in the source.`
		);
	if (input.actions)
		unknown.push(
			`${input.actions} source action records; ${sequence.sourceActions?.length ?? 0} native model bindings. Only named, single animations on load are supported. Check the clips in the model.`
		);
	if (input.ambiguousStates)
		unknown.push(
			`${input.ambiguousStates} states have missing or repeated IDs or an unexpected value count. Check snapshot recall in Voyager.`
		);
	if (input.unknownFields.length)
		unknown.push(
			`Unclassified source fields: ${sample(input.unknownFields)}. Check the original for their effects.`
		);
	if (parsed.languages.length > 1)
		unknown.push(
			'List languages do not guarantee a translation for every field. Compare titles, articles and audio for each language.'
		);
	const notes = [...new Set(warnings.map(omitSvxTransport))];
	return {
		scene: input.scene,
		sceneCount: input.sceneCount,
		example: publishedExamples.find(({ address }) => address === archive.publishedSvx),
		summary,
		languages: parsed.languages.map((code) => (/^[a-z0-9-]{1,35}$/i.test(code) ? code : 'unknown')),
		sections: [
			{ title: 'Not imported or unsupported', items: unsupported },
			{ title: 'Import notes', items: notes },
			{ title: 'Native Studio content', items: native },
			{
				title: 'Imported tours',
				items: [...output.tours].map(
					([index, { sequence, languages }]) =>
						`${index + 1}. ${sequence.title} · ${sequence.stops.length} of ${array(object(tours[index]).steps).length} steps · ${languages.join(', ')}`
				)
			},
			{ title: 'Approximations', items: approximate },
			{ title: 'Retained metadata', items: retained },
			{ title: 'Unknown or unverified', items: unknown }
		].filter(({ items }) => items.length)
	};
}
