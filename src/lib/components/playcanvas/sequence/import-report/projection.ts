import { svxArticleKey } from '../svx-reading';
import type { StudioArchive } from '../studio-document';
import type { SvxAssetCatalogue } from '../svx-assets/choices';

/** Reading lists are independent copies. Count source identities, not duplicated libraries. */
export function inventoryProjection(archive: StudioArchive, catalogue: SvxAssetCatalogue) {
	const { sequence, reading, relatedSequences = [] } = archive;
	const lists = reading ? [{ ...reading, sequence }, ...relatedSequences] : [];
	const tours = new Map<number, { sequence: typeof sequence; languages: string[] }>();
	const languages = new Set<string>();
	const annotations = new Set<string>();
	const anchors = new Set<string>();
	const articles = new Set<string>();
	const unavailable = new Set<string>();
	const media = new Map<string, string>();
	const captions = new Set<string>();
	for (const list of lists) {
		languages.add(list.language);
		const library = list.sequence.library;
		if (!library) continue;
		const index = library.provenance?.sourceTourIndex;
		// The importer emits the default language first. Other variants are not new tours.
		if (list.kind === 'tour' && index !== undefined) {
			const tour = tours.get(index);
			if (tour) tour.languages.push(list.language);
			else tours.set(index, { sequence: list.sequence, languages: [list.language] });
		}
		for (const item of library.annotations) {
			if (!item.origin) continue;
			annotations.add(item.origin.id);
			if (item.anchor) anchors.add(item.origin.id);
		}
		for (const item of library.articles) {
			if (!item.origin) continue;
			articles.add(item.origin.id);
			if (item.sourceUnavailable)
				unavailable.add(svxArticleKey(item.origin.id, item.origin.language));
		}
		for (const item of library.media) {
			if (!item.source) continue;
			media.set(item.source.assetId, item.source.kind);
			if (item.captions) captions.add(item.source.assetId);
		}
	}
	const stops = [...tours.values()].flatMap(({ sequence }) => sequence.stops);
	const derivatives = sequence.instances.flatMap(({ id }) => catalogue.get(id)?.derivatives ?? []);
	const overlays = derivatives.flatMap(({ overlays }) => overlays).filter(Boolean);
	const mediaCount = (kind: string) => [...media.values()].filter((value) => value === kind).length;
	return {
		instances: sequence.instances.length,
		derivatives: derivatives.length,
		files: new Set(derivatives.map(({ assetId }) => assetId)).size,
		overlays: overlays.length,
		tours,
		steps: stops.length,
		transitions: stops.filter((stop) => stop.transition).length,
		lists: lists.length,
		languages: [...languages],
		annotations: annotations.size,
		anchors: anchors.size,
		articles: articles.size,
		unavailable: unavailable.size,
		audio: mediaCount('audio'),
		video: mediaCount('video'),
		images: mediaCount('image'),
		captions: captions.size
	};
}
