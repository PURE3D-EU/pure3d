import { array, object } from '../../authoring/svx-import-content';
import type { SvxContext } from '../svx-visual';

const qualities = ['Thumb', 'Low', 'Medium', 'High', 'Highest'] as const;
export type SvxQuality = (typeof qualities)[number];
export type SequenceAssetSelection = { quality?: SvxQuality; variant?: number; overlay?: number };
export type SequenceAssetSelections = {
	models?: Record<string, SequenceAssetSelection>;
	sceneVariant?: number;
};

type RegisteredAsset = { id: string; name: string };
type Overlay = RegisteredAsset & { additive: boolean };
type Derivative = {
	quality: SvxQuality;
	assetId: string;
	kind: 'mesh' | 'splat';
	overlays: (Overlay | null)[];
};
type Model = { derivatives: Derivative[] };
export type SvxAssetCatalogue = ReadonlyMap<string, Model>;
export type SvxVariantNames = Readonly<Record<string, readonly string[] | undefined>>;

const id = (value: string) => /^[a-z0-9][a-z0-9_-]{0,99}$/i.test(value);
const ordinal = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;
const quality = (value: unknown) =>
	typeof value === 'number' ? qualities[value] : qualities.find((candidate) => candidate === value);
const entry = (value: unknown, path: string) => {
	if (!value || typeof value !== 'object' || Array.isArray(value))
		throw new Error(`${path}: expected an object.`);
	return value as Record<string, unknown>;
};

export function validateSequenceAssetSelections(
	value: unknown,
	path = 'assetSelections'
): SequenceAssetSelections {
	const root = entry(value, path);
	const index = (value: unknown, field: string) => {
		if (!ordinal(value)) throw new Error(`${field}: invalid option index.`);
		return value;
	};
	const selection: SequenceAssetSelections = {};
	if (root.sceneVariant !== undefined)
		selection.sceneVariant = index(root.sceneVariant, `${path}.sceneVariant`);
	if (root.models !== undefined) {
		const rows = Object.entries(entry(root.models, `${path}.models`));
		if (rows.length > 32) throw new Error(`${path}.models: too many model references.`);
		selection.models = Object.fromEntries(
			rows.map(([key, raw]) => {
				if (!id(key)) throw new Error(`${path}.models: invalid model reference.`);
				const source = entry(raw, `${path}.models.${key}`);
				const row: SequenceAssetSelection = {};
				if (source.quality !== undefined) {
					const chosen = quality(source.quality);
					if (typeof source.quality !== 'string' || !chosen)
						throw new Error(`${path}.models.${key}: invalid quality.`);
					row.quality = chosen;
				}
				for (const field of ['variant', 'overlay'] as const)
					if (source[field] !== undefined)
						row[field] = index(source[field], `${path}.models.${key}.${field}`);
				return [key, row];
			})
		);
	}
	return selection;
}

const modelFile = /\.(?:glb|ply)$/i;
const overlayFile = /\.(?:png|jpe?g|webp)$/i;
const declaredFile = (value: unknown): value is string =>
	typeof value === 'string' &&
	value.length <= 512 &&
	!value.startsWith('/') &&
	!/[\\:?#\u0000-\u001f]/.test(value) &&
	!value.split('/').includes('..');

/** Register only references. The edition owner confines URIs to its authorized source/registry. */
export async function bindSvxAssetCatalogue(
	{ source, nodes }: SvxContext,
	register: (
		uri: string,
		kind: 'model' | 'overlay',
		instanceId: string
	) => Promise<RegisteredAsset | undefined>
): Promise<SvxAssetCatalogue> {
	const catalogue = new Map<string, Model>();
	const models = array(source.models);
	for (const node of nodes.slice(0, 32)) {
		const derivatives: Derivative[] = [];
		const seen = new Set<SvxQuality>();
		for (const value of array(object(models[node.modelIndex]).derivatives).slice(0, 32)) {
			const spec = object(value);
			const level = quality(spec.quality);
			if (spec.usage !== 'Web3D' || !level || seen.has(level)) continue;
			seen.add(level);
			const assets = array(spec.assets).slice(0, 256).map(object);
			const geometries = assets.filter(({ type }) => type === 'Model' || type === 'Geometry');
			// A derivative assembled from multiple parts or external material maps is not a GLB swap.
			const uri = geometries[0]?.uri;
			if (geometries.length !== 1 || !declaredFile(uri) || !modelFile.test(uri)) continue;
			if (
				geometries[0].type === 'Geometry' &&
				assets.some(
					({ type, mapType }) => type === 'Texture' || (type === 'Image' && mapType !== 'Zone')
				)
			)
				continue;
			const kind = /\.ply$/i.test(uri) ? 'splat' : 'mesh';
			const geometry = await register(uri, 'model', node.instanceId);
			if (!geometry) continue;
			const overlays = await Promise.all(
				assets
					.filter(({ type, mapType }) => kind === 'mesh' && type === 'Image' && mapType === 'Zone')
					.slice(0, 255)
					.map(async ({ uri }): Promise<Overlay | null> => {
						if (!declaredFile(uri) || !overlayFile.test(uri)) return null;
						const binding = await register(uri, 'overlay', node.instanceId);
						return binding ? { ...binding, additive: /\.jpg$/.test(uri) } : null;
					})
			);
			derivatives.push({ quality: level, assetId: geometry.id, kind, overlays });
		}
		// Different rendering representations are not interchangeable LODs for existing mesh picks.
		// Match the native format of the edition's opening derivative.
		const opening = selectSvxDerivative({ derivatives });
		if (opening)
			catalogue.set(node.instanceId, {
				derivatives: derivatives.filter(({ kind }) => kind === opening.kind)
			});
	}
	return catalogue;
}

/** Voyager selects an exact quality, then a higher, then a lower available derivative. */
export function selectSvxDerivative(model: Model | undefined, requested: SvxQuality = 'High') {
	if (!model) return;
	const index = qualities.indexOf(requested);
	for (const level of [...qualities.slice(index), ...qualities.slice(0, index).reverse()]) {
		const derivative = model.derivatives.find(({ quality }) => quality === level);
		if (derivative) return derivative;
	}
}

const derivativeKey = (derivative: Derivative | undefined) =>
	JSON.stringify([derivative?.assetId, derivative?.overlays.map((overlay) => overlay?.id)]);

export function svxQualityChoices(model: Model | undefined, current?: Derivative) {
	const unique = new Map((model?.derivatives ?? []).map((item) => [derivativeKey(item), item]));
	for (const item of [selectSvxDerivative(model), current]) {
		if (item) unique.set(derivativeKey(item), item);
	}
	return [...unique.values()].sort(
		(a, b) => qualities.indexOf(a.quality) - qualities.indexOf(b.quality)
	);
}

/** Keep explicit default selections as resets; availability is checked independently at runtime. */
export function projectSvxAssetSelections(
	{ source, setup, state, sceneIndex, nodes }: SvxContext,
	catalogue: SvxAssetCatalogue
): { selections?: SequenceAssetSelections; warnings: string[] } {
	const models = array(source.models);
	const viewer = object(setup.viewer);
	const recalledSceneVariant = state.get(`scenes/${sceneIndex}/setup/viewer/variant`);
	const sceneVariant = recalledSceneVariant ?? viewer.variant;
	const warnings = new Set<string>();
	const selections: SequenceAssetSelections = {};
	const rows: [string, SequenceAssetSelection][] = [];
	if (ordinal(sceneVariant) && (sceneVariant > 0 || recalledSceneVariant === 0))
		selections.sceneVariant = sceneVariant;
	for (const { instanceId, modelIndex } of nodes) {
		const model = catalogue.get(instanceId);
		if (!model) continue;
		const data = object(models[modelIndex]);
		const recall = (field: string) => state.get(`model/${modelIndex}/${field}`);
		const read = (field: string) => recall(field) ?? data[field];
		const value = read('quality');
		const level = quality(value);
		const derivative = selectSvxDerivative(model, level);
		const base = selectSvxDerivative(model);
		const row: SequenceAssetSelection = {};
		if (level && (recall('quality') != null || derivativeKey(derivative) !== derivativeKey(base)))
			row.quality = level;
		else if (value !== undefined && value !== null && !level)
			warnings.add('An unsupported Voyager model quality was omitted.');
		const overlay = read('overlayMap');
		if (overlay === 0 && recall('overlayMap') === 0) row.overlay = 0;
		else if (ordinal(overlay) && overlay > 0) {
			row.overlay = overlay;
			if (!derivative?.overlays[overlay - 1])
				warnings.add(
					'A selected Voyager overlay is not available in the edition’s resolved model files.'
				);
		}
		const variant = read('variant');
		if (ordinal(variant) && (variant > 0 || recall('variant') === 0)) row.variant = variant;
		if (Object.keys(row).length) rows.push([instanceId, row]);
	}
	if (rows.length) selections.models = Object.fromEntries(rows);
	if (object(setup.derivatives).enabled === true)
		warnings.add(
			'Studio uses explicit quality selections, not Voyager’s automatic quality budget.'
		);
	return {
		selections: Object.keys(selections).length ? selections : undefined,
		warnings: [...warnings]
	};
}

export function svxSceneVariantNames(catalogue: SvxAssetCatalogue, names: SvxVariantNames) {
	return [...new Set([...catalogue.keys()].flatMap((key) => names[key] ?? []))].slice(0, 256);
}

/** The scene option is a name in Voyager's union of models' options, not a local index. */
export function selectSvxContent(
	catalogue: SvxAssetCatalogue,
	instanceId: string,
	selections: SequenceAssetSelections | undefined,
	variantNamesByInstance: SvxVariantNames = {}
): { assetId?: string; overlayId?: string; additive?: boolean; variant?: number } {
	const model = catalogue.get(instanceId);
	if (!model) return {};
	const row =
		selections?.models && Object.hasOwn(selections.models, instanceId)
			? selections.models[instanceId]
			: undefined;
	const base = selectSvxDerivative(model);
	const derivative = row?.quality ? selectSvxDerivative(model, row.quality) : base;
	const overlay = row?.overlay ? derivative?.overlays[row.overlay - 1] : undefined;
	const names = variantNamesByInstance[instanceId] ?? [];
	const sceneName =
		selections?.sceneVariant === undefined ||
		![...catalogue.keys()].every((key) => Object.hasOwn(variantNamesByInstance, key))
			? undefined
			: svxSceneVariantNames(catalogue, variantNamesByInstance)[selections.sceneVariant];
	const match = sceneName === undefined ? -1 : names.indexOf(sceneName);
	return {
		assetId: derivative?.assetId !== base?.assetId ? derivative?.assetId : undefined,
		overlayId: overlay?.id,
		additive: overlay?.additive,
		variant: row?.variant ?? (match >= 0 ? match : names.length ? 0 : undefined)
	};
}
