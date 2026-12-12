import { tourMediaKind, type TourContentOrigin } from '../library/tour-library';
import { choices, item, tagField } from './fields';
import type { SnapshotAdapter, SnapshotField, SnapshotItem } from './types';

function references(
	label: string,
	records: { id: string; title: string; origin?: TourContentOrigin }[],
	language?: string
) {
	return {
		label,
		options: records
			.filter(({ origin }) => !language || !origin || origin.language === language)
			.map(({ id, title }) => ({ value: id, label: title }))
	};
}

const placement = choices('Article placement', ['left', 'right', 'centre', 'side']);

export const reading: SnapshotAdapter = (scene, steps) => {
	const library = scene.at('library');
	const markers: SnapshotItem[] = [];
	const articles: SnapshotItem[] = [];
	const audio: SnapshotItem[] = [];
	const attachments: SnapshotField[] = [];
	if (library) {
		const { annotations, articles: stories, media, provenance } = library.value;
		const narration = {
			label: 'Narration',
			options: media
				.filter((entry) => tourMediaKind(entry) === 'audio')
				.map((entry) => ({
					value: entry.id,
					label: entry.caption || entry.source?.name || entry.file?.name || entry.id
				}))
		};
		const tags = library.at('sceneTags');
		if (
			annotations.length ||
			tags?.value.activeTags.length ||
			scene.value.instances.some((row) => row.modelTags)
		) {
			markers.push(
				...item(
					null,
					'Scene tags',
					tagField(tags?.at('activeTags')),
					tags?.fields({ radioTags: 'Select one tag at a time' })
				)
			);
		}
		if (stories.length)
			articles.push(...item(null, 'Scene reader', library.fields({ articlePlacement: placement })));
		audio.push(...item(null, 'Introduction', library.fields({ sceneNarrationId: narration })));
		// Library audio can be attached to a marker or an article without being a narration cue.
		const mediaRows = library.at('media')!;
		for (const [index, entry] of media.entries()) {
			if (tourMediaKind(entry) !== 'audio') continue;
			const name = entry.source?.name ?? entry.file?.name ?? entry.id;
			attachments.push(
				...mediaRows.at(index)!.fields({
					caption: `${name} · Caption`,
					credit: `${name} · Credit`
				})
			);
		}

		const stops = library.at('stops')!;
		const byStop = new Map(stops.value.map(({ stopId }, index) => [stopId, stops.at(index)!]));
		for (const {
			value: { id }
		} of steps) {
			const row = byStop.get(id);
			if (!row) continue;
			const stop = row.value;
			const language = stop.origin?.language ?? provenance?.language;
			const marker = annotations.find(({ id }) => id === stop.annotationId);
			const article = stories.find(({ id }) => id === stop.articleId);
			if (annotations.length || stop.visibleTags !== undefined) {
				markers.push(
					...item(
						id,
						marker?.title ?? (stop.annotationsVisible === false ? 'Hidden' : 'Markers'),
						row.fields({
							annotationId: references('Selected marker', annotations, language),
							annotationsVisible: 'Show markers',
							showUntagged: 'Show untagged markers'
						}),
						tagField(row.at('visibleTags'))
					)
				);
			}
			if (stories.length) {
				articles.push(
					...item(
						id,
						article?.title ?? 'Reader',
						row.fields({
							articleId: references('Article', stories, language),
							articleEnabled: 'Open article',
							placement
						})
					)
				);
			}
			audio.push(...item(id, 'Narration', row.fields({ narrationId: narration })));
		}
	}
	const soundtrack = {
		volume: { label: 'Volume', min: 0, max: 1 },
		loop: 'Loop',
		transcript: 'Transcript',
		credit: 'Credit'
	};
	const music = [
		...item(
			null,
			'Scene soundtrack',
			scene.at('environment')?.at('soundtrack')?.fields(soundtrack)
		),
		...steps.flatMap((step) =>
			item(
				step.value.id,
				'Soundtrack',
				step.at('environment')?.at('soundtrack')?.fields(soundtrack)
			)
		)
	];
	return [
		{ id: 'markers', kind: 'markers', label: 'Markers and tags', items: markers },
		{ id: 'articles', kind: 'articles', label: 'Articles', items: articles },
		{ id: 'narration', kind: 'audio', label: 'Narration', items: audio },
		{
			id: 'attachments',
			kind: 'audio',
			label: 'Audio attachments',
			items: item(null, 'Library audio', attachments)
		},
		{ id: 'soundtrack', kind: 'audio', label: 'Soundtrack', items: music }
	];
};
