<script lang="ts">
	import CaretDown from '~icons/ph/caret-down';
	import Restore from '~icons/ph/arrow-counter-clockwise';
	import { sceneCompass } from './stage-orientation';
	import type { StageCamera } from './stage-types';
	let {
		camera,
		north,
		right = false,
		onview
	}: {
		camera: StageCamera;
		north: number;
		right?: boolean;
		onview?: (view: { bearing: number; pitch: number } | null) => void;
	} = $props();
	const uid = $props.id();
	const views = [
		{ label: 'North', bearing: 0, pitch: 0 },
		{ label: 'East', bearing: 90, pitch: 0 },
		{ label: 'South', bearing: 180, pitch: 0 },
		{ label: 'West', bearing: 270, pitch: 0 },
		{ label: 'Above', bearing: 0, pitch: -89.5 },
		{ label: 'Angled', bearing: 315, pitch: -35 }
	];
	let root = $state<HTMLDivElement>();
	let toggle = $state<HTMLButtonElement>();
	let open = $state(false);
	function close() {
		open = false;
		toggle?.focus({ preventScroll: true });
	}
	$effect(() => {
		if (!onview) open = false;
		if (!open) return;
		function outside(event: Event) {
			if (!root || !event.composedPath().includes(root)) open = false;
		}
		function escape(event: KeyboardEvent) {
			if (event.key !== 'Escape' || event.defaultPrevented) return;
			event.preventDefault();
			close();
		}
		document.addEventListener('pointerdown', outside, true);
		document.addEventListener('focusin', outside);
		document.addEventListener('keydown', escape);
		return () => {
			document.removeEventListener('pointerdown', outside, true);
			document.removeEventListener('focusin', outside);
			document.removeEventListener('keydown', escape);
		};
	});
	const points = ['N', 'E', 'S', 'W'];
	const names = [
		'north',
		'north east',
		'east',
		'south east',
		'south',
		'south west',
		'west',
		'north west'
	];
	const direction = $derived(sceneCompass(camera, north));
</script>

{#if direction}
	<div
		id="scene-compass"
		bind:this={root}
		class:right
		class:interactive={!!onview}
		title={onview ? undefined : 'Scene compass · north is set in Scene Setup'}
	>
		<svg
			viewBox="0 0 64 64"
			role="img"
			id={`${uid}-direction`}
			aria-label={`Scene compass. ${direction.pole ?? 'View faces'} ${names[Math.round(direction.bearing / 45) % 8]}. North is a scene reference, not a geographic reading.`}
		>
			<circle cx="32" cy="32" r="29" class="rim" />
			<path d="M32 0v5" class="index" />
			<circle cx="32" cy="32" r="2" class="index" />
			{#each points as point, i}
				{@const angle = ((direction.rotation + i * 90) * Math.PI) / 180}
				{@const x = Math.sin(angle)}
				{@const y = -Math.cos(angle)}
				<line
					x1={32 + x * 5}
					y1={32 + y * 5}
					x2={32 + x * 12}
					y2={32 + y * 12}
					class:north={i === 0}
				/>
				<text x={32 + x * 22} y={32 + y * 22} class:north={i === 0}>{point}</text>
			{/each}
		</svg>
		{#if onview}
			<button
				class="view-toggle"
				type="button"
				bind:this={toggle}
				aria-expanded={open}
				aria-describedby={`${uid}-direction`}
				data-studio-tip={open ? undefined : 'Choose a camera angle or restore the starting view'}
				onclick={() => (open = !open)}
			>
				<span>Views <CaretDown aria-hidden="true" /></span>
			</button>
			{#if open}
				<div class="views" role="group" aria-label="Camera views">
					<p>Camera angle</p>
					{#each views as view (view.label)}
						<button
							type="button"
							class="studio-button"
							aria-label={view.pitch === 0 ? `Look towards ${view.label}` : `${view.label} view`}
							onclick={() => {
								onview?.(view);
								close();
							}}>{view.label}</button
						>
					{/each}
					<button
						type="button"
						class="studio-button restore"
						onclick={() => {
							onview?.(null);
							close();
						}}><Restore aria-hidden="true" /> Starting view</button
					>
				</div>
			{/if}
		{/if}
	</div>
{/if}

<style>
	#scene-compass {
		position: absolute;
		inset-block-start: 0.625rem;
		inset-inline-start: 0.625rem;
		inline-size: clamp(3rem, 11cqi, 4rem);
		pointer-events: none;
		color: #fff;
	}
	#scene-compass.right {
		inset-inline: auto 0.625rem;
	}
	#scene-compass > svg {
		display: block;
		inline-size: 100%;
	}
	#scene-compass.interactive {
		display: grid;
		z-index: 3;
		inline-size: 4rem;
		pointer-events: auto;
		font-size: 0.75rem;
	}
	.interactive > svg,
	.view-toggle {
		grid-area: 1 / 1;
	}
	.view-toggle {
		display: grid;
		place-items: end center;
		inline-size: 100%;
		padding-block-start: 4.25rem;
		border-radius: 0.5rem;
		cursor: pointer;
	}
	.view-toggle span {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.25rem 0.5rem;
		border: 1px solid var(--studio-border);
		border-radius: 0.375rem;
		background: var(--studio-inset);
	}
	.interactive > svg {
		pointer-events: none;
	}
	.interactive .rim {
		fill: var(--studio-inset);
		stroke: var(--studio-muted);
	}
	.view-toggle:hover span,
	.view-toggle[aria-expanded='true'] span {
		color: var(--studio-accent);
		border-color: currentColor;
	}
	.views {
		position: absolute;
		inset: 0 calc(100% + 0.5rem) auto auto;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.25rem;
		inline-size: min(11rem, 100cqi - 6rem);
		max-block-size: calc(100cqh - 1.5rem);
		overflow: auto;
		padding: 0.5rem;
		border: 1px solid var(--studio-border);
		border-radius: 0.75rem;
		background: var(--studio-inset);
		box-shadow: 0 0.5rem 1.5rem #0004;
	}
	.views p,
	.restore {
		grid-column: 1 / -1;
	}
	.views p {
		margin: 0 0 0.25rem;
		color: var(--studio-muted);
	}
	@media (max-width: 48rem) {
		@container (width < 22rem) {
			#scene-compass.interactive {
				inset-block-start: 4.5rem;
			}
			.views {
				max-block-size: calc(100cqh - 5rem);
			}
		}
	}
	.rim {
		fill: #172521f2;
		stroke: #91a99f;
	}
	.index {
		fill: #fff;
		stroke: #fff;
		stroke-width: 1.5;
	}
	line {
		stroke: #91a99f;
		stroke-width: 1.5;
	}
	line.north {
		stroke: #b7f5ce;
		stroke-width: 2;
	}
	text {
		fill: currentColor;
		text-anchor: middle;
		dominant-baseline: central;
		font: 600 11px var(--font-sans, sans-serif);
	}
	text.north {
		fill: #b7f5ce;
	}
</style>
