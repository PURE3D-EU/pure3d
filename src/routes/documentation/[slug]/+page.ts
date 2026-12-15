import { resolve } from '$app/paths';
import { error, redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, parent }) => {
	const { doc } = await parent();
	if (params.slug === 'documentation' || (!doc && params.slug === 'authoring-drafts'))
		redirect(307, resolve('/documentation'));
	if (!doc) error(404, 'Guide not found or not published.');
	return { doc };
};
