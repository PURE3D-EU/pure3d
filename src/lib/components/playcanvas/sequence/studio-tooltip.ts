/** One non-interactive hint layer for the Studio, including its native dialogs. */
export function studioTooltips(root: HTMLElement) {
	const selector = '[data-studio-tip]';
	const tip = document.createElement('div');
	tip.className = 'studio-tooltip';
	tip.setAttribute('role', 'tooltip');
	tip.hidden = true;
	const topLayer = typeof tip.showPopover === 'function';
	if (topLayer) tip.setAttribute('popover', 'manual');

	let owner: HTMLElement | null = null;
	let pending = 0;
	let leaving = 0;
	let frame = 0;
	let touch = false;
	const listeners = new AbortController();
	const options = { capture: true, signal: listeners.signal };
	const visibility = new IntersectionObserver(([entry]) => {
		if (entry?.target === owner && !entry.isIntersecting) hide();
	});
	const element = (target: EventTarget | null) => (target instanceof Element ? target : null);
	const trigger = (target: EventTarget | null) =>
		element(target)?.closest<HTMLElement>(selector) ?? null;

	function hide() {
		window.clearTimeout(pending);
		window.clearTimeout(leaving);
		window.cancelAnimationFrame(frame);
		visibility.disconnect();
		if (!tip.hidden && topLayer) tip.hidePopover();
		tip.hidden = true;
		tip.remove();
		owner = null;
	}

	function label(target: HTMLElement) {
		if (!target.hasAttribute('data-studio-tip')) return '';
		// Some controls already show text except in the compact layout.
		const caption = target.querySelector('[data-studio-tip-caption]');
		if (caption?.getClientRects().length) return '';
		return target.dataset.studioTip || target.getAttribute('aria-label') || '';
	}

	function position() {
		if (!owner?.isConnected || !owner.getClientRects().length) return hide();
		const text = label(owner);
		if (!text) return hide();
		const rect = owner.getBoundingClientRect();
		const viewport = document.documentElement;
		const view = window.visualViewport;
		const leftEdge = view?.offsetLeft ?? 0;
		const topEdge = view?.offsetTop ?? 0;
		const rightEdge = leftEdge + (view?.width ?? viewport.clientWidth);
		const bottomEdge = topEdge + (view?.height ?? viewport.clientHeight);
		if (
			rect.bottom <= topEdge ||
			rect.top >= bottomEdge ||
			rect.right <= leftEdge ||
			rect.left >= rightEdge
		)
			return hide();
		if (tip.textContent !== text) tip.textContent = text;
		const maxWidth = `${Math.max(1, rightEdge - leftEdge - 16)}px`;
		if (tip.style.getPropertyValue('--studio-tip-view-width') !== maxWidth)
			tip.style.setProperty('--studio-tip-view-width', maxWidth);
		const { offsetWidth: width, offsetHeight: height } = tip;
		const left = Math.max(
			leftEdge + 8,
			Math.min(rect.left + (rect.width - width) / 2, rightEdge - width - 8)
		);
		const above = rect.top - height - 4;
		const top = above >= topEdge + 8 ? above : Math.min(rect.bottom + 4, bottomEdge - height - 8);
		const transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(topEdge + 8, top))}px)`;
		if (tip.style.transform !== transform) tip.style.transform = transform;
		frame = window.requestAnimationFrame(position);
	}

	function reveal(target: HTMLElement, delay: number) {
		if (target === owner && (delay || !tip.hidden)) {
			window.clearTimeout(leaving);
			return;
		}
		hide();
		if (!label(target)) return;
		owner = target;
		const show = () => {
			if (!target.isConnected || !target.getClientRects().length) return hide();
			// A top-layer tooltip must be inside the open modal's non-inert subtree.
			const dialog = target.closest('dialog[open]');
			(dialog ?? (topLayer ? root : document.body)).append(tip);
			tip.textContent = label(target);
			tip.hidden = false;
			if (topLayer) tip.showPopover();
			visibility.observe(target);
			position();
		};
		if (delay) pending = window.setTimeout(show, delay);
		else show();
	}

	function leave() {
		if (tip.hidden) return hide();
		window.clearTimeout(leaving);
		leaving = window.setTimeout(hide, 180);
	}

	root.addEventListener('pointerover', (event) => {
		if (event.pointerType === 'touch') return;
		if (tip.contains(element(event.target))) return window.clearTimeout(leaving);
		const target = trigger(event.target);
		if (target && target !== trigger(event.relatedTarget)) reveal(target, 300);
	}, options);
	root.addEventListener('pointerout', (event) => {
		const next = element(event.relatedTarget);
		if (
			owner &&
			(owner.contains(element(event.target)) || tip.contains(element(event.target))) &&
			!owner.contains(next) &&
			!tip.contains(next) &&
			!owner.matches(':focus-visible')
		)
			leave();
	}, options);
	// The fallback tip can live outside the root so overflow ancestors cannot clip it.
	tip.addEventListener('pointerenter', () => window.clearTimeout(leaving), options);
	tip.addEventListener('pointerleave', (event) => {
		if (owner && !owner.contains(element(event.relatedTarget)) && !owner.matches(':focus-visible'))
			leave();
	}, options);
	root.addEventListener('focusin', (event) => {
		const target = trigger(event.target);
		if (!touch && target?.matches(':focus-visible')) reveal(target, 0);
	}, options);
	root.addEventListener('focusout', (event) => {
		if (owner && owner === event.target && !owner.matches(':hover') && !tip.matches(':hover'))
			hide();
	}, options);
	document.addEventListener('pointerdown', (event) => {
		touch = event.pointerType === 'touch';
		hide();
	}, options);
	document.addEventListener('keydown', (event) => {
		touch = false;
		if (event.key !== 'Escape' || !owner) return;
		// In a modal, let focused tooltip users dismiss the hint before closing the dialog.
		if (!tip.hidden && owner === document.activeElement && owner.closest('dialog:modal'))
			event.preventDefault();
		hide();
	}, options);

	return () => {
		hide();
		listeners.abort();
	};
}
