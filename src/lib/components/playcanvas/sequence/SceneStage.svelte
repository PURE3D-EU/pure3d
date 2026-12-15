<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import SceneCompass from './SceneCompass.svelte';
	import { createStage } from './stage-engine';
	import {
		PRESENTATION_ASPECT,
		type StageCamera,
		type StageProjectedMarker,
		type StageProps
	} from './stage-types';
	import type { SequencePoint } from './sequence-model';

	let {
		assets,
		frame,
		selectedId = null,
		tool = 'select',
		readonly = false,
		presentation = false,
		allowAutoOrbit = false,
		showSunGuides = false,
		sunExposure,
		onsungeometrychange,
		overlay,
		surfacePick,
		onsurfacepick,
		onsurfacecancel,
		tapeStart,
		markers,
		onmarkerselect,
		onprojectmarkers,
		onselect,
		ontransform,
		onmeasure,
		onasset,
		oncamera
	}: StageProps & {
		overlay?: Snippet<[readonly StageProjectedMarker[], readonly StageProjectedMarker[]]>;
	} = $props();
	const uid = $props.id();
	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let mounted = $state(false);
	let attempt = $state(0);
	let stage = $state.raw<Awaited<ReturnType<typeof createStage>>>();
	let status = $state.raw({ loading: 0, failed: [] as { id: string; label: string }[] });
	let pins = $state.raw<StageProjectedMarker[]>([]);
	let projectedMarkers = $state.raw<StageProjectedMarker[]>([]);
	let projectedTapes = $state.raw<StageProjectedMarker[]>([]);
	let sunGuides = $state.raw<StageProjectedMarker[]>([]);
	let hint = $state('');
	let error = $state('');
	let liveCamera = $state.raw<StageCamera>();
	function reportCamera(view: StageCamera) {
		liveCamera = view;
		oncamera?.(view);
	}
	const background = $derived.by(() => {
		const base = frame.environment.background;
		const layer = frame.visual?.backdrop;
		if (!layer?.edge) return base;
		return layer.style === 'radial'
			? `radial-gradient(ellipse farthest-corner, ${base}, ${layer.edge})`
			: layer.style === 'linear'
				? `linear-gradient(to top, ${base}, ${layer.edge})`
				: base;
	});
	const navigation = $derived(frame.visual?.orbit?.enabled !== false);
	const touch = new MediaQuery('(pointer: coarse)');
	const setup = $derived(!presentation && !readonly);
	const hasModel = $derived(frame.instances.some(({ id }) => assets[id]));
	const selected = $derived(frame.instances.find(({ id }) => id === selectedId));
	const picking = $derived(!readonly && (!!surfacePick || tool === 'calibrate'));
	const help = $derived.by(() => {
		if (!readonly && surfacePick) {
			const model = frame.instances.find(({ id }) => id === surfacePick?.instanceId);
			return `Pick a surface on ${model?.label || 'a mesh'} · Esc to cancel`;
		}
		if (!readonly && tool === 'calibrate') return 'Pick two points on the selected object.';
		if (setup && selected && (!selected.visible || selected.opacity <= 0))
			return 'The selected object is hidden. Show it to edit it on the stage.';
		if (setup && (tool === 'move' || tool === 'rotate' || tool === 'scale')) {
			if (!selected) return 'Select an object to show its handles.';
			if (tool === 'move') return 'Drag an arrow to move along its axis.';
			if (tool === 'rotate') return 'Drag a ring to rotate around its axis.';
			return 'Drag a handle to scale along its axis.';
		}
		if (!navigation) return 'Camera navigation is disabled for this view.';
		if (setup && touch.current) return 'Drag to orbit · Pinch to zoom · Pan with two fingers';
		if (setup && tool === 'select') return 'Drag to orbit · Double-click an object to focus';
		return 'Drag to orbit · Shift-drag to pan · Scroll to zoom';
	});

	function chooseView(view: { bearing: number; pitch: number } | null) {
		if (view) stage?.lookTowards(view.bearing, view.pitch);
		else stage?.restoreCamera();
	}

	onMount(() => {
		mounted = true;
	});
	$effect(() => {
		if (!mounted) return;
		void attempt;
		const abort = new AbortController();
		stage = undefined;
		liveCamera = undefined;
		error = '';
		hint = '';
		pins = [];
		projectedMarkers = [];
		projectedTapes = [];
		sunGuides = [];
		status = { loading: 0, failed: [] };
		void createStage(
			canvas,
			host,
			abort.signal,
			(value) => {
				status = value;
			},
			(value) => {
				hint = value;
			},
			({ story, markers, tapes, sun }) => {
				pins = story;
				projectedMarkers = markers;
				projectedTapes = tapes;
				sunGuides = sun;
			},
			(message) => {
				error = message;
				stage = undefined;
			}
		)
			.then((value) => {
				if (abort.signal.aborted) value.destroy();
				else stage = value;
			})
			.catch(() => {
				if (!abort.signal.aborted) error = 'The 3D stage could not start.';
			});
		return () => abort.abort();
	});

	$effect(() => {
		const current = stage;
		if (!current) return;
		const next = {
			assets,
			frame,
			selectedId,
			tool,
			readonly,
			presentation,
			allowAutoOrbit,
			showSunGuides,
			sunExposure,
			onsungeometrychange,
			surfacePick,
			onsurfacepick,
			onsurfacecancel,
			tapeStart,
			markers,
			onselect,
			ontransform,
			onmeasure,
			onasset,
			oncamera: reportCamera
		};
		// Track inputs to the scene, not writes inside the parent notification callbacks.
		untrack(() => current.sync(next));
	});

	$effect(() => {
		const callback = onprojectmarkers;
		const projected = projectedMarkers;
		untrack(() => callback?.(projected));
	});

	export function frameSelection() {
		stage?.frameSelection();
	}

	export function sunExposureGeometry() {
		if (!stage) throw new Error('The 3D stage is not ready for sunlight analysis.');
		return stage.sunExposureGeometry();
	}
	export function frameScene() {
		stage?.frameScene();
	}
	export function captureCamera() {
		return stage?.captureCamera() ?? null;
	}
	export function modelPoint(instanceId: string, localPoint: SequencePoint) {
		return stage?.modelPoint(instanceId, localPoint);
	}
	export function restoreCamera() {
		stage?.restoreCamera();
	}

	function keydown(event: KeyboardEvent) {
		if (!stage || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
		switch (event.key) {
			case 'Escape':
				if (!stage.cancel()) return;
				break;
			case 'ArrowLeft':
			case 'ArrowRight':
			case 'ArrowUp':
			case 'ArrowDown': {
				if (!navigation) return;
				const x = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
				const y = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
				if (event.shiftKey) stage.pan(x * 24, y * 24);
				else stage.orbit(x * 0.1, y * 0.1);
				break;
			}
			case '+':
			case '=':
				if (!navigation) return;
				stage.orbit(0, 0, 0.85);
				break;
			case '-':
				if (!navigation) return;
				stage.orbit(0, 0, 1.18);
				break;
			default:
				return;
		}
		event.preventDefault();
	}
</script>

<div id="scene-stage" class:presentation style:--aspect={PRESENTATION_ASPECT}>
	<div class="aperture" class:setup bind:this={host} style:background>
		<canvas
			bind:this={canvas}
			class:surface-picking={picking}
			class:orbiting={setup && navigation && tool === 'navigate'}
			tabindex="0"
			aria-label="Interactive 3D scene"
			aria-describedby={`${uid}-help`}
			onkeydown={keydown}
		>
			3D scene. Use the object or camera controls to change the view.
		</canvas>
		{#if showSunGuides}
			<div class="sun-guides" aria-hidden="true">
				{#each sunGuides as guide (guide.id)}
					<span
						class="sun-guide"
						class:disc={guide.id === 'sun-disc'}
						style:--guide-x={`${guide.x}px`}
						style:--guide-y={`${guide.y}px`}>{guide.id === 'sun-disc' ? '' : guide.label}</span
					>
				{/each}
			</div>
		{/if}
		{#if liveCamera && (!setup || hasModel)}
			<SceneCompass
				camera={liveCamera}
				north={frame.environment.north}
				right={!!overlay || setup}
				onview={setup && navigation && !picking && !status.loading && stage
					? chooseView
					: undefined}
			/>
		{/if}
		<p
			id={`${uid}-help`}
			class="stage-help"
			class:sr-only={!!overlay ||
				!!hint ||
				!!error ||
				!!status.loading ||
				!!status.failed.length ||
				(setup && (!stage || !hasModel || tool === 'calibrate'))}
		>
			{help}{#if navigation}<span class="sr-only"
					>. Use arrow keys to orbit, Shift and the arrow keys to pan, and plus or minus to zoom.</span
				>{/if}
		</p>
		{#if overlay}
			{@render overlay(pins, projectedMarkers)}
		{:else}
			{#each pins as pin (pin.id)}
				<div
					class="stage-pin"
					style:left={`${pin.x}px`}
					style:top={`${pin.y}px`}
					aria-hidden="true"
				>
					{pin.label}
				</div>
			{/each}
			{#if !onprojectmarkers}
				{#each projectedMarkers as pin (pin.id)}
					{#if onmarkerselect && (readonly || !surfacePick)}
						<button
							type="button"
							class="stage-pin stage-pin-action"
							style:left={`${pin.x}px`}
							style:top={`${pin.y}px`}
							style:border-block-end-color={pin.colour}
							onclick={() => onmarkerselect?.(pin.id)}>{pin.label}</button
						>
					{:else}
						<div
							class="stage-pin"
							style:left={`${pin.x}px`}
							style:top={`${pin.y}px`}
							style:border-block-end-color={pin.colour}
						>
							{pin.label}
						</div>
					{/if}
				{/each}
			{/if}
		{/if}
		{#each projectedTapes as tape (tape.id)}
			<p class="stage-pin stage-tape" style:left={`${tape.x}px`} style:top={`${tape.y}px`}>
				{tape.label}
			</p>
		{/each}
		<div
			class="stage-status"
			class:measuring={setup && tool === 'calibrate'}
			class:beside-compass={!!(overlay && liveCamera)}
		>
			<p role="status">{hint}</p>
			{#if error}
				<p role="status">{error}</p>
				<button
					type="button"
					class="btn btn-sm"
					onclick={() => {
						attempt += 1;
					}}>Retry stage</button
				>
			{:else if status.failed.length}
				<p role="status">Could not load {status.failed.map(({ label }) => label).join(', ')}.</p>
				<button type="button" class="btn btn-sm" onclick={() => stage?.retry()}>Retry assets</button
				>
			{/if}
			{#if !error && (!stage || status.loading)}
				<p>
					{!stage
						? 'Starting 3D stage…'
						: `Loading ${status.loading} ${status.loading === 1 ? 'object' : 'objects'}…`}
				</p>
			{/if}
		</div>
	</div>
</div>

<style>
	#scene-stage {
		position: relative;
		inline-size: 100%;
		block-size: 100%;
		min-block-size: 15rem;
		background: #e5e5e5;
	}

	#scene-stage.presentation {
		--reading-shelf: 0px;
		display: grid;
		place-items: center;
		container-type: size;
		background: var(--studio-inset, #181818);
	}

	#scene-stage.presentation:has(:global(.reading-card)) {
		--reading-shelf: clamp(5.5rem, 23cqh, 8rem);
	}

	.aperture {
		position: relative;
		inline-size: 100%;
		block-size: 100%;
		overflow: hidden;
		background: #272727;
	}

	.setup {
		container-type: size;
	}

	.presentation .aperture {
		inline-size: min(100%, max(1px, calc((100cqh - var(--reading-shelf)) * var(--aspect))));
		block-size: auto;
		aspect-ratio: var(--aspect);
		margin-block-end: var(--reading-shelf);
		container-type: inline-size;
		overflow: visible;
	}

	canvas {
		position: absolute;
		inset: 0;
		display: block;
		inline-size: 100%;
		block-size: 100%;
		touch-action: none;
	}

	canvas:focus-visible {
		outline: 2px solid #18583d;
		outline-offset: -3px;
	}

	.sun-guides {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.sun-guide {
		position: absolute;
		inset: 0 auto auto 0;
		transform: translate(var(--guide-x), var(--guide-y)) translate(-50%, -50%);
		display: grid;
		place-items: center;
		min-inline-size: 1.3rem;
		block-size: 1.3rem;
		border-radius: 50%;
		background: #181a19e8;
		color: #d7ddda;
		font: 650 0.68rem / 1 var(--studio-mono, monospace);
	}

	.sun-guide.disc {
		inline-size: 1.1rem;
		min-inline-size: 0;
		block-size: 1.1rem;
		border: 1px solid #fff3bf;
		background: #ffd378;
		box-shadow:
			0 0 0 0.28rem #ffc05c3b,
			0 0 1.1rem 0.25rem #ffb13b8a;
	}
	canvas.surface-picking {
		cursor: crosshair;
	}
	canvas.orbiting {
		cursor: grab;
	}
	canvas.orbiting:active {
		cursor: grabbing;
	}

	.stage-help,
	.stage-status,
	.stage-pin {
		position: absolute;
		margin: 0;
		font-size: 0.75rem;
		pointer-events: none;
	}
	.stage-pin-action {
		pointer-events: auto;
		cursor: pointer;
	}
	.stage-pin-action:focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}
	.stage-tape {
		border-block-end-color: #ffcf46;
	}

	.stage-help,
	.stage-pin,
	.stage-status p:not(:empty) {
		border-radius: 0.375rem;
		padding: 0.35rem 0.6rem;
		color: #fff;
		background: #172521f2;
		overflow-wrap: anywhere;
	}

	.stage-help:not(.sr-only) {
		inset-block-start: 0.625rem;
		inset-inline-end: 0.625rem;
		max-inline-size: min(26rem, calc(100% - 7rem));
	}
	.setup .stage-help:not(.sr-only) {
		inset-block: auto 0.75rem;
		inset-inline-end: 0.75rem;
		text-wrap: balance;
		text-align: center;
	}
	.setup .stage-help,
	.setup .stage-status p:not(:empty) {
		background: var(--studio-inset);
		color: #f5f5f5;
	}
	.setup .stage-status.measuring {
		inset-block-end: 4.5rem;
		justify-items: end;
	}

	.stage-pin {
		max-inline-size: min(12rem, 55%);
		transform: translate(-50%, calc(-100% - 0.375rem));
		border-block-end: 2px solid #b1e0c6;
		text-align: center;
	}

	.stage-status {
		display: grid;
		justify-items: start;
		gap: 0.375rem;
		inset-inline: 0.625rem;
		inset-block-end: 0.625rem;
	}

	.stage-status button {
		pointer-events: auto;
	}

	.presentation .stage-status {
		inset-block: 0.625rem auto;
		inset-inline: auto 0.625rem;
		max-inline-size: 55%;
		justify-items: end;
		z-index: 4;
	}
	.presentation .stage-status.beside-compass {
		inset-inline-end: 4.875rem;
	}
</style>
