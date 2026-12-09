<script lang="ts">
	import { sceneCompass } from './stage-orientation';
	import type { StageCamera } from './stage-types';
	let {
		camera,
		north,
		right = false
	}: { camera: StageCamera; north: number; right?: boolean } = $props();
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
		class:right
		role="img"
		aria-label={`Scene compass. ${direction.pole ?? 'View faces'} ${names[Math.round(direction.bearing / 45) % 8]}. North is a scene reference, not a geographic reading.`}
		title="Scene compass · north is set in Scene Setup"
	>
		<svg viewBox="0 0 64 64" aria-hidden="true">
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
	svg {
		display: block;
		inline-size: 100%;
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
