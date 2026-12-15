import { base } from '$app/paths';
import { deLocalizeUrl } from '$lib/paraglide/runtime';

export async function init() {
	const path = deLocalizeUrl(new URL(location.href)).pathname.slice(base.length);
	if (!/^\/studio(?:\/viewer)?\/?$/.test(path)) await import('$lib/database/platform-session');
}
