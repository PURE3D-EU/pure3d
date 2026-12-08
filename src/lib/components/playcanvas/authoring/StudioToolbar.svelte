<script lang="ts">
	import type { Snippet } from 'svelte';
	import CursorIcon from '~icons/ph/cursor';
	import TagIcon from '~icons/ph/tag-simple';
	import CameraIcon from '~icons/ph/camera';
	import SunIcon from '~icons/ph/sun';
	import LightIcon from '~icons/ph/lightbulb';
	import StoryIcon from '~icons/ph/article';
	import ImageIcon from '~icons/ph/image';
	import PlaceIcon from '~icons/ph/map-pin';
	import MapIcon from '~icons/ph/map-trifold';
	import AudioIcon from '~icons/ph/speaker-high';

	let {
		active,
		onchange,
		children,
		hasCamera = false
	}: {
		active: string;
		onchange: (tool: string) => void;
		children?: Snippet;
		hasCamera?: boolean;
	} = $props();
	const tools = [
		{ id: 'navigate', label: 'Navigate', icon: CursorIcon },
		{ id: 'label', label: 'Label', icon: TagIcon },
		{ id: 'view', label: 'View', icon: CameraIcon },
		{ id: 'light', label: 'Light', icon: LightIcon },
		{ id: 'sun', label: 'Sun', icon: SunIcon },
		{ id: 'story', label: 'Story', icon: StoryIcon },
		{ id: 'media', label: 'Media', icon: ImageIcon },
		{ id: 'audio', label: 'Audio', icon: AudioIcon },
		{ id: 'place', label: 'Place', icon: PlaceIcon },
		{ id: 'map', label: 'Map', icon: MapIcon }
	];
	function keyboardFallback(bar: HTMLElement) {
		if ('focusGroup' in HTMLElement.prototype) return;
		const items = () =>
			Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
		const refresh = () => {
			const buttons = items();
			const selected = buttons.find((button) => button.tabIndex === 0) ?? buttons[0];
			buttons.forEach((button) => (button.tabIndex = button === selected ? 0 : -1));
		};
		const focus = (event: FocusEvent) => {
			if (items().includes(event.target as HTMLButtonElement))
				items().forEach((button) => (button.tabIndex = button === event.target ? 0 : -1));
		};
		const key = (event: KeyboardEvent) => {
			const buttons = items();
			const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
			if (index < 0) return;
			const target =
				event.key === 'Home'
					? 0
					: event.key === 'End'
						? buttons.length - 1
						: event.key === 'ArrowRight'
							? (index + 1) % buttons.length
							: event.key === 'ArrowLeft'
								? (index + buttons.length - 1) % buttons.length
								: -1;
			if (target >= 0) {
				event.preventDefault();
				buttons[target].focus();
			}
		};
		refresh();
		const observer = new MutationObserver(refresh);
		observer.observe(bar, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['disabled']
		});
		bar.addEventListener('focusin', focus);
		bar.addEventListener('keydown', key);
		return {
			destroy() {
				observer.disconnect();
				bar.removeEventListener('focusin', focus);
				bar.removeEventListener('keydown', key);
			}
		};
	}
</script>

<div
	id="studio-toolbar"
	role="toolbar"
	aria-label="Design tools"
	aria-controls="stop-inspector"
	{...{ focusgroup: 'toolbar wrap' }}
	use:keyboardFallback
>
	<div class="tools" role="group" aria-label="Edit this stop">
		{#each tools as tool (tool.id)}
			<button
				type="button"
				aria-pressed={active === tool.id}
				title={tool.label}
				onclick={() => onchange(tool.id)}
			>
				<tool.icon aria-hidden="true" /><span>{tool.label}</span>
			</button>
		{/each}
	</div>
	{#if children && hasCamera}<span class="divider" role="separator" aria-orientation="vertical"
		></span>
		<div class="camera-tools" role="group" aria-label="Camera actions">{@render children()}</div>
	{/if}
</div>

<style>
	#studio-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.5rem;
		background: #1f1f1f;
		border: 1px solid #383838;
		border-radius: 0.75rem;
		box-shadow: 0 8px 32px #0006;
		color: #eee;
		max-width: 100%;
	}
	.tools {
		display: flex;
		gap: 0.25rem;
		min-width: 0;
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: thin;
		scrollbar-color: #606060 #1f1f1f;
	}
	button {
		display: flex;
		min-width: 3rem;
		min-height: 3rem;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		padding: 0.5rem;
		border-radius: 0.5rem;
		color: #aaa;
		font-size: 0.75rem;
		flex-shrink: 0;
	}
	button :global(svg) {
		width: 1.125rem;
		height: 1.125rem;
	}
	button[aria-pressed='true'] {
		background: #313131;
		color: #c9efda;
		box-shadow: inset 0 0 0 1px #7fbc9a;
	}
	button:hover {
		background: #313131;
		color: #fff;
	}
	button:focus-visible {
		outline: 2px solid #b1e0c6;
		outline-offset: 2px;
	}
	.divider {
		width: 1px;
		align-self: stretch;
		background: #444;
		margin: 0.5rem 0.25rem;
	}
	.camera-tools {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.25rem;
	}
	@media (max-width: 620px) {
		#studio-toolbar {
			gap: 0.25rem;
			padding: 0.25rem;
		}
		.tools {
			width: 100%;
			justify-content: flex-start;
		}
		button {
			min-width: 2.5rem;
			padding: 0.5rem 0.25rem;
		}
		.divider {
			display: none;
		}
	}
</style>
