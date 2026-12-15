import { base } from '$app/paths';
import { cleanContent } from './content-html';

const banner = ':scope > aside[data-cms-callout="info"]';
const label = ':scope > h3:first-child';

export function guideOverview(body = '') {
	const doc = new DOMParser().parseFromString(cleanContent(body), 'text/html');
	const hero = doc.body.querySelector(banner);
	const tab = hero?.querySelector(label);
	tab?.remove();
	return {
		label: tab?.textContent?.trim(),
		hasHeading: !!hero?.querySelector(':scope > h2')?.textContent?.trim(),
		hasContent: !!(
			doc.body.textContent?.trim() ||
			doc.body.querySelector('img, iframe, [data-cms-editions], [data-cms-open-calls]')
		)
	};
}

// Only decorate the existing, sanitised CMS blocks. Other blocks keep their normal rendering.
export function presentGuide(html: string, landing: boolean, signedIn: boolean) {
	if (!landing && !base) return html;
	const doc = new DOMParser().parseFromString(html, 'text/html');
	const body = doc.body;
	if (base) {
		for (const link of body.querySelectorAll('a[href^="/"]:not([href^="//"])')) {
			const path = link.getAttribute('href')!;
			if (path !== base && !path.startsWith(`${base}/`)) link.setAttribute('href', `${base}${path}`);
		}
	}
	if (!landing) return body.innerHTML;

	const hero = body.querySelector(banner);
	if (hero) {
		hero.querySelector(label)?.remove();
		const section = doc.createElement('section');
		section.className =
			'not-prose relative overflow-hidden rounded-box bg-ink px-6 py-12 text-paper sm:px-10 sm:py-16 before:absolute before:-top-24 before:-right-20 before:size-72 before:rounded-full before:border before:border-paper/15 after:pointer-events-none after:absolute after:-right-8 after:-bottom-28 after:size-56 after:rounded-full after:bg-vermillion/80 after:blur-3xl';
		const inner = doc.createElement('div');
		inner.className = 'relative z-10 max-w-3xl';
		hero.replaceWith(section);
		section.append(inner);
		inner.append(...hero.childNodes);

		const kicker = inner.querySelector(':scope > p:first-child');
		if (kicker)
			kicker.className = 'mb-5 text-xs font-bold tracking-[0.2em] text-paper/65 uppercase';
		const heading = inner.querySelector(':scope > h2');
		if (heading) {
			const title = doc.createElement('h1');
			title.className =
				'max-w-2xl text-4xl leading-[1.05] font-bold tracking-tight text-paper sm:text-6xl';
			title.append(...heading.childNodes);
			heading.replaceWith(title);
		}
		for (const p of inner.querySelectorAll(':scope > p:not(:first-child)'))
			p.className = 'mt-6 max-w-2xl text-lg leading-relaxed text-paper/75';

		const groups = inner.querySelectorAll(':scope > [data-cms-actions]');
		groups.forEach((group, index) => {
			group.removeAttribute('data-cms-actions');
			group.className = 'mt-8 flex flex-wrap gap-3';
			const primary = group.querySelector('[data-cms-action="primary"]');
			const secondary = group.querySelector('[data-cms-action="secondary"]');
			if (!index && primary && secondary) (signedIn ? primary : secondary).remove();
			for (const link of group.querySelectorAll('[data-cms-action]')) {
				link.removeAttribute('data-cms-action');
				link.className = index
					? 'btn border-paper/30 bg-transparent text-paper hover:border-paper hover:bg-paper/10'
					: 'btn border-paper bg-paper text-ink hover:bg-paper/90';
				if (!index) {
					const arrow = doc.createElement('span');
					arrow.setAttribute('aria-hidden', 'true');
					arrow.textContent = '→';
					link.append(arrow);
				}
			}
			if (group.previousElementSibling === groups[0]) {
				groups[0].append(...group.childNodes);
				group.remove();
			}
		});
	}

	const columns = body.querySelector(':scope > section[data-cms-columns="2"]');
	if (columns && columns.children.length === 2) {
		columns.removeAttribute('data-cms-columns');
		columns.className =
			'not-prose grid gap-8 rounded-box bg-base-200 p-6 sm:p-10 lg:grid-cols-[1fr_1.15fr]';
		const [intro, list] = columns.children;
		const kicker = intro.querySelector(':scope > p:first-child');
		if (kicker)
			kicker.className = 'mb-3 text-xs font-bold tracking-[0.18em] text-vermillion uppercase';
		const heading = intro.querySelector(':scope > h2');
		if (heading) heading.className = 'text-3xl font-bold tracking-tight';
		for (const ul of list.querySelectorAll(':scope > ul')) {
			ul.className = 'space-y-4 text-base-content/75 [&_a]:underline';
			for (const item of ul.children) {
				item.className = 'relative border-b border-base-300 pb-4 pl-6 last:border-0 last:pb-0';
				const tick = doc.createElement('span');
				tick.className = 'absolute left-0 font-bold text-vermillion';
				tick.setAttribute('aria-hidden', 'true');
				tick.textContent = '✓';
				item.prepend(tick);
			}
		}
	}
	return body.innerHTML;
}
