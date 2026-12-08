import { onMount } from 'svelte';

export class StudioPane {
	#preferred = $state<number>();
	#preview = $state<number>();
	#key: string;

	constructor(name: string) {
		this.#key = `pure3d:studio-layout:v1:${name}`;
		onMount(() => {
			try {
				const stored = Number(localStorage.getItem(this.#key));
				if (Number.isFinite(stored) && stored > 0) this.#preferred = stored;
			} catch {
				// Resizing still works when storage is disabled.
			}
		});
	}

	size(min: number, max: number, fallback: number) {
		return Math.round(Math.max(min, Math.min(max, this.#preview ?? this.#preferred ?? fallback)));
	}

	reset() {
		this.#preview = undefined;
		this.#preferred = undefined;
		try {
			localStorage.removeItem(this.#key);
		} catch {
			// The pane still resets in memory when storage is disabled.
		}
	}

	resize = (size: number | null, commit = true) => {
		this.#preview = commit ? undefined : (size ?? undefined);
		if (!commit || size === null) return;
		this.#preferred = size;
		try {
			localStorage.setItem(this.#key, String(size));
		} catch {
			// Keep the in-memory preference.
		}
	};
}
