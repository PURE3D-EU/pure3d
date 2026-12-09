import { parseAnnotationCategories } from '$lib/components/voyager/edition-content';

export type SvxTagSettings = { activeTags: string[]; sortedTags: string[]; radioTags: boolean };
export type SvxModelTags = { tags: string[]; hiddenOpacity: number; materialOverride: boolean };

const record = (value: unknown) =>
	value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;

export function readSvxTagList(value: unknown, path = 'Tags'): string[] {
	if (!Array.isArray(value) || value.length > 200)
		throw new Error(`${path}: expected a list of up to 200 tags.`);
	const tags = Array.from(value, (entry) => {
		if (
			typeof entry !== 'string' ||
			entry.length > 100 ||
			!entry.trim() ||
			/[,\u0000-\u001f\u007f]/.test(entry)
		)
			throw new Error(`${path}: expected tag names of 1 to 100 characters without commas.`);
		return entry.trim();
	});
	if (new Set(tags).size !== tags.length) throw new Error(`${path}: duplicate tags.`);
	return tags;
}

export function readSvxTagSettings(value: unknown, path = 'Scene tag filter'): SvxTagSettings {
	const options = record(value);
	if (!options || typeof options.radioTags !== 'boolean')
		throw new Error(`${path}: expected tag settings and a radio selection flag.`);
	return {
		activeTags: readSvxTagList(options.activeTags, `${path}.activeTags`),
		sortedTags: readSvxTagList(options.sortedTags, `${path}.sortedTags`),
		radioTags: options.radioTags
	};
}

export function readSvxModelTags(value: unknown, path = 'Model tag filter'): SvxModelTags {
	const options = record(value);
	if (
		!options ||
		typeof options.materialOverride !== 'boolean' ||
		typeof options.hiddenOpacity !== 'number' ||
		!Number.isFinite(options.hiddenOpacity) ||
		options.hiddenOpacity < 0 ||
		options.hiddenOpacity > 1
	)
		throw new Error(`${path}: expected material override and hidden opacity from 0 to 1.`);
	return {
		tags: readSvxTagList(options.tags, `${path}.tags`),
		hiddenOpacity: options.hiddenOpacity,
		materialOverride: options.materialOverride
	};
}

export function svxTagSettings(viewer: unknown): SvxTagSettings {
	const data = record(viewer);
	return readSvxTagSettings({
		activeTags: parseAnnotationCategories(data?.activeTags),
		sortedTags: parseAnnotationCategories(data?.sortedTags),
		radioTags: data?.radioTags === true
	});
}

export function svxModelTags(model: unknown): SvxModelTags | undefined {
	const data = record(model);
	const material = record(data?.material);
	const tags = parseAnnotationCategories(data?.tags);
	if (!tags.length && material?.hiddenOpacity === undefined) return;
	return readSvxModelTags({
		tags,
		materialOverride: !!material,
		hiddenOpacity: material?.hiddenOpacity ?? 0
	});
}

/** Voyager CVModel2 uses an absolute replacement opacity for tag-hidden, otherwise visible, models. */
export function modelTagDisplay(
	model: SvxModelTags | undefined,
	activeTags: readonly string[] | undefined,
	visible: boolean,
	opacity: number,
	override = model?.materialOverride ?? false
) {
	if (
		!visible ||
		!model?.tags.length ||
		activeTags === undefined ||
		model.tags.some((tag) => activeTags.includes(tag))
	)
		return { visible, opacity };
	return override && model.hiddenOpacity > 0
		? { visible: true, opacity: model.hiddenOpacity }
		: { visible: false, opacity };
}

/** CVViewer discovers model labels before annotation labels; unranked (-1) labels stay first. */
export function orderedSvxTags(labels: Iterable<string>, sortedTags: readonly string[] = []) {
	const rank = new Map(sortedTags.map((tag, index) => [tag, index]));
	return [...new Set(labels)].sort((a, b) => (rank.get(a) ?? -1) - (rank.get(b) ?? -1));
}

/** Radio mode changes future selections, not the contents of authored snapshots. */
export function toggleSvxTag(activeTags: readonly string[], label: string, radioTags: boolean) {
	if (activeTags.includes(label))
		return radioTags ? [...activeTags] : activeTags.filter((tag) => tag !== label);
	return radioTags ? [label] : [...activeTags, label];
}
