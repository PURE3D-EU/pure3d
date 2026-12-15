import { pb } from '$lib/database/client';
import { orderedPages } from '$lib/cms';
import { guideOverview } from '$lib/utils/guide-content';
import type { LayoutLoad } from './$types';

export const ssr = false;

export const load: LayoutLoad = async ({ fetch, params }) => {
	// Admin sessions can also read drafts. Public navigation and pages share one published snapshot.
	const records = await pb.collection('content').getFullList({
		filter: 'kind = "page" && layout = "guide" && isPublished = true',
		fields: 'id,title,slug,parent,order,summary,body',
		fetch
	});
	const root = records.find((r) => r.slug === 'documentation');
	const overview = root && guideOverview(root.body);
	const ordered = orderedPages(records);
	const pages = ordered.map(({ item, depth }) => ({
		id: item.id,
		title: item === root ? overview?.label || item.title : item.title,
		slug: item === root ? '' : item.slug,
		depth: Math.max(0, depth - 1)
	}));
	const slug = params.slug;
	const doc = slug ? ordered.find(({ item }) => item.slug === slug)?.item : undefined;
	return { pages, root, overview, doc };
};
