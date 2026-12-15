import {
	LOCAL_FILE_LIMIT,
	LOCAL_FILE_TOTAL,
	type LocalStudioFile
} from '../../authoring/studio-assets';
import { createSequence, createSequenceInstance, type SequencePoint } from '../sequence-model';
import { prepareStudioArchive, studioArchive, type StudioArchive } from '../studio-document';
import { CONTEXT, GLB, IIIF_MAX_BYTES, plainText, publicId } from './profile';

type Resource = Record<string, unknown>;
type Placement = {
	modelId: string;
	label: string;
	labels?: Record<string, string[]>;
	position: SequencePoint;
	rotation: SequencePoint;
	scale: SequencePoint;
};

function record(value: unknown): Resource {
	if (!value || typeof value !== 'object' || Array.isArray(value))
		throw new Error('Expected an embedded IIIF resource.');
	return value as Resource;
}

function list(value: unknown, limit: number): unknown[] {
	if (!Array.isArray(value) || !value.length || value.length > limit)
		throw new Error(`Expected a non-empty IIIF list with at most ${limit} entries.`);
	return value;
}

function parse(raw: string) {
	if (raw.length > IIIF_MAX_BYTES || new TextEncoder().encode(raw).length > IIIF_MAX_BYTES)
		throw new Error('Choose a IIIF manifest up to 1 MB.');
	let input: unknown;
	try {
		input = JSON.parse(raw);
	} catch {
		throw new Error('The IIIF manifest is not valid JSON.');
	}
	const root = record(input);
	const context = root['@context'];
	if (
		context !== CONTEXT &&
		!(Array.isArray(context) && context.length === 1 && context[0] === CONTEXT)
	)
		throw new Error('Use only the IIIF Presentation 4 context, without extensions.');

	let count = 0;
	function check(value: unknown, depth: number) {
		if (++count > 20_000 || depth > 24 || (Array.isArray(value) && value.length > 512))
			throw new Error('The IIIF manifest is too complex for Studio.');
		if (!value || typeof value !== 'object') return;
		for (const [key, child] of Object.entries(value)) {
			if (key === 'requiredStatement')
				throw new Error(
					'Studio cannot retain and display a required statement. Keep the original manifest.'
				);
			if (
				(key.startsWith('@') && !(depth === 0 && key === '@context')) ||
				['__proto__', 'prototype', 'constructor'].includes(key)
			)
				throw new Error('Nested contexts, JSON-LD keywords and reserved keys are not supported.');
			check(child, depth + 1);
		}
	}
	check(root, 0);
	return root;
}

function languageMap(value: unknown, max = 200) {
	const entries = Object.entries(record(value));
	if (!entries.length || entries.length > 32) throw new Error('Expected a IIIF language map.');
	return Object.fromEntries(
		entries.map(([tag, strings]) => {
			if (!/^(?:none|[a-z]{2,3}(?:-[a-z0-9]{1,8}){0,6})$/i.test(tag))
				throw new Error('Unsupported language tag in the IIIF manifest.');
			return [tag, list(strings, 16).map((text) => plainText(text, max))];
		})
	);
}

function preferred(map: Record<string, string[]>) {
	const keys = Object.keys(map);
	const key =
		keys.find((tag) => /^en-gb$/i.test(tag)) ??
		keys.find((tag) => /^en$/i.test(tag)) ??
		keys.find((tag) => /^en-/i.test(tag)) ??
		keys.find((tag) => tag === 'none') ??
		keys[0];
	return map[key][0];
}

function vector(item: Resource, fallback?: number): SequencePoint {
	return ['x', 'y', 'z'].map((axis) => {
		const n = item[axis] === undefined ? fallback : item[axis];
		if (typeof n !== 'number' || !Number.isFinite(n))
			throw new Error('Expected finite 3D coordinates.');
		return n;
	}) as SequencePoint;
}

function placement(body: Resource, target: Resource, sceneId: string, units: number) {
	let point: SequencePoint = [0, 0, 0];
	let offset: SequencePoint = [0, 0, 0];
	let rotation: SequencePoint = [0, 0, 0];
	let factors: SequencePoint = [1, 1, 1];
	const specific = target.type === 'SpecificResource';
	const scene = specific ? record(target.source) : target;
	if (
		scene.type !== 'Scene' ||
		publicId(scene.id, 'target') !== sceneId ||
		Object.keys(scene).some((key) => !['id', 'type'].includes(key))
	)
		throw new Error('Each model must target this Scene, not a different resource.');
	if (specific) {
		if (Object.keys(target).some((key) => !['id', 'type', 'source', 'selector'].includes(key)))
			throw new Error('Unsupported positioning on a Scene target.');
		const selector = record(list(target.selector, 1)[0]);
		if (
			selector.type !== 'PointSelector' ||
			Object.keys(selector).some((key) => !['id', 'type', 'x', 'y', 'z'].includes(key))
		)
			throw new Error('Only one static 3D PointSelector is supported.');
		point = vector(selector);
	}
	if (body.type === 'SpecificResource' && body.transform !== undefined) {
		let previous = -1;
		for (const item of list(body.transform, 3)) {
			const op = record(item);
			const index =
				typeof op.type === 'string'
					? ['ScaleTransform', 'RotateTransform', 'TranslateTransform'].indexOf(op.type)
					: -1;
			if (
				index <= previous ||
				Object.keys(op).some((key) => !['id', 'type', 'x', 'y', 'z'].includes(key))
			)
				throw new Error('Use at most one scale, rotation and translation, in that order.');
			if (index === 0) factors = vector(op, 1);
			if (index === 1) rotation = vector(op, 0);
			if (index === 2) offset = vector(op, 0);
			previous = index;
		}
	}
	// Local scale, then X/Y/Z Euler rotation, then translation, then Scene placement.
	const position = point.map((n, i) => (n + offset[i]) * units) as SequencePoint;
	const scale = factors.map((n) => n * units) as SequencePoint;
	if (
		position.some((n) => Math.abs(n) > 1e9) ||
		rotation.some((n) => Math.abs(n) > 36_000) ||
		scale.some((n) => n < 0.000001 || n > 10_000)
	)
		throw new Error('The placement exceeds Studio’s limits or includes a reflected or zero scale.');
	return { position, rotation, scale };
}

export function readIiifManifest(raw: string) {
	const root = parse(raw);
	const warnings = new Set([
		'Static GLB placements only. Studio keeps one label per item, not other translations or source URLs. It uses its own camera and lighting. Keep the original manifest.'
	]);
	const ids = new Set<string>();
	function resource(value: unknown, type: string, fields: string[]) {
		const item = record(value);
		if (item.type !== type) throw new Error(`Expected an embedded IIIF ${type}.`);
		const id = publicId(item.id, type);
		if (ids.has(id)) throw new Error('IIIF structural identifiers must be unique.');
		ids.add(id);
		if (Array.isArray(item.behavior) && item.behavior.includes('hidden'))
			throw new Error('Studio cannot safely import hidden resources.');
		if (Object.keys(item).some((key) => key !== 'id' && key !== 'type' && !fields.includes(key)))
			warnings.add(
				`Additional ${type} properties are omitted, including any descriptions, rights, providers, services, interactions, timing or annotations.`
			);
		return id;
	}
	resource(root, 'Manifest', ['@context', 'label', 'metadata', 'items']);
	const labels = languageMap(root.label);
	const title = preferred(labels);
	const metadata =
		root.metadata === undefined
			? []
			: list(root.metadata, 64).map((item) => {
					const entry = record(item);
					return { label: languageMap(entry.label), value: languageMap(entry.value, 2000) };
				});
	if (metadata.length)
		warnings.add('Manifest metadata is for preview only and is not saved in Studio.');
	if (!Array.isArray(root.items) || root.items.length !== 1)
		throw new Error('Choose a manifest with exactly one embedded 3D Scene.');
	const scene = record(root.items[0]);
	const sceneId = resource(scene, 'Scene', ['label', 'items', 'backgroundColor', 'spatialScale']);
	const sceneLabels = scene.label === undefined ? undefined : languageMap(scene.label);
	if (sceneLabels && preferred(sceneLabels) !== title)
		warnings.add('The separate Scene label is not retained. Studio uses the manifest title.');
	const background = scene.backgroundColor;
	if (
		background !== undefined &&
		(typeof background !== 'string' || !/^#[a-f0-9]{6}$/i.test(background))
	)
		throw new Error('Use a six-digit RGB background colour.');
	let units = 1;
	if (scene.spatialScale !== undefined) {
		const { type, unit, quantityValue } = record(scene.spatialScale);
		if (
			type !== 'Quantity' ||
			unit !== 'm' ||
			typeof quantityValue !== 'number' ||
			!Number.isFinite(quantityValue) ||
			quantityValue <= 0
		)
			throw new Error('Only a positive spatialScale Quantity in metres is supported.');
		units = quantityValue;
		warnings.add(
			'Scene distances are converted to metres. This does not declare or calibrate the original GLB units.'
		);
	} else {
		warnings.add(
			'No physical scale was supplied. One Scene unit becomes one Studio scene unit, not a measured metre.'
		);
	}

	const models = new Map<string, { id: string; label: string; url: string }>();
	const placements: Placement[] = [];
	for (const pageValue of list(scene.items, 32)) {
		const page = record(pageValue);
		resource(page, 'AnnotationPage', ['items']);
		for (const value of list(page.items, 128)) {
			const annotation = record(value);
			resource(annotation, 'Annotation', ['motivation', 'body', 'target', 'label', 'exclude']);
			const motivation = list(annotation.motivation, 1)[0];
			const target = record(annotation.target);
			const body = record(annotation.body);
			const specific = body.type === 'SpecificResource';
			const source = specific ? record(body.source) : body;
			if (typeof source.type !== 'string' || typeof motivation !== 'string')
				throw new Error('Expected a typed annotation body and a motivation.');
			if (motivation !== 'painting' || source.type !== 'Model') {
				warnings.add(
					'Non-model annotations, including any lights, cameras or nested content, are omitted.'
				);
				continue;
			}
			if (annotation.exclude !== undefined) {
				if (
					list(annotation.exclude, 4).some(
						(key) =>
							typeof key !== 'string' || !['audio', 'animations', 'cameras', 'lights'].includes(key)
					)
				)
					throw new Error('Unsupported model exclusion.');
				warnings.add(
					'Model exclusions are not saved. Embedded animations may remain available for editing.'
				);
			}
			if (
				[annotation, source, body].some(
					(item) =>
						item.behavior !== undefined ||
						item.duration !== undefined ||
						item.position !== undefined ||
						item.selector !== undefined ||
						item.scope !== undefined
				) ||
				source.transform !== undefined ||
				annotation.transform !== undefined
			)
				throw new Error('Conditional, timed or selectively positioned models are not supported.');
			if (specific) resource(body, 'SpecificResource', ['source', 'transform', 'label']);
			if (target.type === 'SpecificResource')
				resource(target, 'SpecificResource', ['source', 'selector']);
			const url = publicId(source.id, 'model');
			if (!/\.glb$/i.test(url) || (source.format !== undefined && source.format !== GLB))
				throw new Error('Each Model must identify a binary glTF (GLB) resource.');
			if (Object.keys(source).some((key) => !['id', 'type', 'format', 'label'].includes(key)))
				warnings.add(
					'Additional model properties, including any rights, metadata or services, are omitted.'
				);
			if (placements.length >= 32) throw new Error('Studio supports up to 32 model placements.');
			const labelValue = annotation.label ?? body.label ?? source.label;
			const labels = labelValue === undefined ? undefined : languageMap(labelValue);
			const label = labels ? preferred(labels) : `Model ${placements.length + 1}`;
			const model = models.get(url) ?? { id: `model-${models.size + 1}`, label, url };
			models.set(url, model);
			placements.push({
				modelId: model.id,
				label,
				labels,
				...placement(body, target, sceneId, units)
			});
		}
	}
	if (!placements.length) throw new Error('No supported GLB painting annotations were found.');
	for (const url of models.keys()) {
		if (ids.has(url)) throw new Error('A model URL cannot also identify a structural resource.');
	}
	return {
		title,
		labels,
		sceneLabels,
		metadata,
		background,
		models: [...models.values()],
		placements,
		warnings: [...warnings]
	};
}

/** Callers register each chosen file through inspectStudioFile before handing over its metadata. */
export function importIiifManifest(
	parsed: ReturnType<typeof readIiifManifest>,
	bindings: Record<string, LocalStudioFile>
): StudioArchive {
	const sequence = createSequence(plainText(parsed.title));
	if (parsed.background !== undefined) sequence.environment.background = parsed.background;
	const sizes = new Map<string, number>();
	for (const { modelId, label, position, rotation, scale } of parsed.placements) {
		const file = Object.hasOwn(bindings, modelId) && bindings[modelId];
		if (
			!file ||
			file.kind !== 'mesh' ||
			!/^local-glb-[a-f0-9]{64}$/.test(file.id) ||
			!Number.isSafeInteger(file.size) ||
			file.size <= 0 ||
			file.size > LOCAL_FILE_LIMIT
		)
			throw new Error('Relink each model with an inspected, self-contained Studio GLB.');
		sizes.set(file.id, file.size);
		const instance = createSequenceInstance(
			`placement-${sequence.instances.length + 1}`,
			{ kind: 'local', id: file.id },
			plainText(label)
		);
		instance.baseline = { ...instance.baseline, position, rotation, scale };
		sequence.instances.push(instance);
	}
	if (!sizes.size || [...sizes.values()].reduce((sum, size) => sum + size, 0) > LOCAL_FILE_TOTAL)
		throw new Error('Relink one or more GLBs within the 250 MiB Studio session limit.');
	return prepareStudioArchive(studioArchive(sequence)).archive;
}
