<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import {
		createViewport,
		type Point,
		type Viewpoint,
		type ViewportAsset,
		type ViewportLight
	} from './viewport';
	import { solarPosition, solarTime, type ViewportSolar } from './solar';

	let {
		asset,
		camera,
		light,
		anchor,
		picking,
		onpick,
		oncapture,
		label = '',
		readonly = false,
		solar = null,
		listener = null,
		transitionMs = 0,
		tool = 'navigate',
		tools
	}: {
		asset: ViewportAsset;
		camera: Viewpoint | null;
		light: ViewportLight;
		anchor: Point | null;
		picking: boolean;
		onpick: (point: Point) => void;
		oncapture: (camera: Viewpoint) => void;
		label?: string;
		readonly?: boolean;
		solar?: ViewportSolar | null;
		listener?: EventTarget | null;
		transitionMs?: number;
		tool?: string;
		tools?: Snippet<[Snippet]>;
	} = $props();
	const uid = $props.id();
	let canvas: HTMLCanvasElement;
	let host: HTMLDivElement;
	let mounted = $state(false);
	let viewport = $state<Awaited<ReturnType<typeof createViewport>> | null>(null);
	let loading = $state(true);
	let error = $state('');
	let attempt = $state(0);
	let projected = $state<{ x: number; y: number; visible: boolean } | null>(null);
	const sunPosition = $derived(solar && Number.isFinite(solar.heading)
		? solarPosition(solar.latitude, solar.longitude, solar.date, solar.minutesUTC)
		: null);
	const sunBearing = $derived((sunPosition?.azimuth ?? 0) * Math.PI / 180);
	onMount(() => {
		mounted = true;
	});
	$effect(() => {
		if (!mounted) return;
		const source = { kind: asset.kind, url: asset.url, filename: asset.filename, name: asset.name };
		void attempt;
		const abort = new AbortController();
		loading = true;
		error = '';
		projected = null;
		viewport = null;
		void createViewport(
			canvas,
			host,
			source,
			abort.signal,
			(point) => {
				if (
					projected?.x !== point?.x ||
					projected?.y !== point?.y ||
					projected?.visible !== point?.visible
				) {
					projected = point;
				}
			},
			(message) => {
				error = message;
			}
		)
			.then((instance) => {
				if (abort.signal.aborted) {
					instance.destroy();
					return;
				}
				untrack(() => {
					if (camera) instance.restore(camera);
					instance.setLight(light);
					instance.setSolar(solar);
					instance.setAnchor(anchor);
					instance.setPicking(picking && !readonly, onpick);
				});
				viewport = instance;
				loading = false;
			})
			.catch((reason) => {
				if (!abort.signal.aborted) {
					error = reason instanceof Error ? reason.message : 'The viewport could not start.';
					loading = false;
				}
			});
		return () => abort.abort();
	});
	$effect(() => {
		if (camera) viewport?.restore(camera, untrack(() => readonly ? transitionMs : 0));
		else viewport?.frame();
	});
	$effect(() => {
		viewport?.setLight(light);
	});
	$effect(() => {
		viewport?.setSolar(solar);
	});
	$effect(() => {
		const instance = viewport;
		instance?.setPoseListener(listener);
		return () => instance?.setPoseListener(null);
	});
	$effect(() => {
		viewport?.setAnchor(anchor);
	});
	$effect(() => {
		viewport?.setPicking(picking && !readonly, onpick);
	});
</script>

<div id="authoring-viewport" class="viewport">
	<div bind:this={host} class="canvas-host">
		<canvas
			bind:this={canvas}
			tabindex="0"
			aria-label={`3D authoring viewport: ${asset.name}`}
			aria-describedby={`${uid}-help`}
			class="block h-full w-full touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
			onkeydown={(event) => {
				const moves: Record<string, [number, number, number?]> = {
					ArrowLeft: [-0.1, 0],
					ArrowRight: [0.1, 0],
					ArrowUp: [0, -0.1],
					ArrowDown: [0, 0.1],
					'+': [0, 0, 0.9],
					'=': [0, 0, 0.9],
					'-': [0, 0, 1.1]
				};
				if (moves[event.key] && viewport && !error) {
					event.preventDefault();
					if (event.shiftKey && event.key.startsWith('Arrow')) {
						viewport.pan(moves[event.key][0] * 200, moves[event.key][1] * 200);
					} else viewport.orbit(...moves[event.key]);
				}
			}}>Interactive 3D asset. Use the Navigate tool to change the view.</canvas
		>
		{#if projected?.visible && !error && !loading}
			<div
				class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-white bg-primary px-2 py-1 text-center text-sm font-semibold [overflow-wrap:anywhere] whitespace-pre-wrap text-primary-content shadow"
				style:max-width="min(16rem, calc(100% - 1rem))"
				style:left={`${projected.x}px`}
				style:top={`${projected.y}px`}
			>
				{label.trim() || 'Hotspot'}
			</div>
		{/if}
		{#if solar && !loading && !error}
			<div class="viewport-sun">
				{#if sunPosition}
					<svg viewBox="0 0 80 80" aria-hidden="true">
						<circle cx="40" cy="42" r="27" fill="none" stroke="currentColor" opacity=".4" />
						<text x="40" y="10" text-anchor="middle" fill="currentColor" font-size="10">N</text>
						<text x="76" y="45" text-anchor="middle" fill="currentColor" font-size="10">E</text>
						{#if sunPosition.azimuth !== null}
							<path d={`M40 42L${40 + Math.sin(sunBearing) * 24} ${42 - Math.cos(sunBearing) * 24}`}
								stroke="currentColor" stroke-dasharray={sunPosition.up > 0 ? undefined : '3 2'} />
							<circle cx={40 + Math.sin(sunBearing) * 24} cy={42 - Math.cos(sunBearing) * 24} r="4"
								fill={sunPosition.up > 0 ? 'currentColor' : 'none'} stroke="currentColor" />
						{/if}
					</svg>
					<div>
						<p><strong>Sun · {solarTime(solar.minutesUTC)}</strong></p>
						<p>{solar.date} · elevation {sunPosition.elevation.toFixed(1)}°</p>
						<p>{sunPosition.azimuth === null ? 'Bearing undefined at zenith or nadir' : `${sunPosition.azimuth.toFixed(1)}° clockwise from true north`}</p>
						<p>{sunPosition.up > 0 ? 'Above horizon' : 'Below horizon'}</p>
						{#if asset.kind === 'splat'}<p>Baked splat lighting is unchanged.</p>{/if}
					</div>
				{:else}
					<p>Sun preview unavailable. Check coordinates, UTC date, time and heading.</p>
				{/if}
			</div>
		{/if}
		{#if loading || error}
			<div class="viewport-message">
				<p role="status">{error || `Loading ${asset.name}…`}</p>
				{#if error}
					<button
						type="button"
						class="btn btn-outline btn-sm"
						onclick={() => {
							attempt += 1;
						}}>Retry viewport</button
					>
				{/if}
			</div>
		{/if}
	</div>
	<p id={`${uid}-help`} class="viewport-help">
		{picking && !readonly
			? 'Click a surface to place the label'
			: 'Drag to orbit · Shift to pan · Scroll to zoom'}
	</p>
	{#if solar}
		<p class="sr-only">Sun preview uses +Y up, +X east and −Z north when heading is zero. Heading is the clockwise true bearing of the asset −Z axis. Sun positions are approximate, not survey measurements.</p>
	{/if}
	<div class="viewport-dock">
		{#if tools}{@render tools(cameraControls)}{:else}<div class="reader-camera">
				{@render cameraControls()}
			</div>{/if}
	</div>
</div>

{#snippet cameraControls()}
	{#if tool === 'navigate' || readonly}
		<button
			type="button"
			class="camera-command"
			disabled={!viewport || loading || !!error}
			onclick={() => viewport?.frame()}>Frame asset</button
		>
		<button
			type="button"
			class="camera-command"
			title="Orbit left"
			disabled={!viewport || loading || !!error}
			onclick={() => viewport?.orbit(-0.15, 0)}
			aria-label="Orbit left">↶</button
		>
		<button
			type="button"
			class="camera-command"
			title="Orbit right"
			disabled={!viewport || loading || !!error}
			onclick={() => viewport?.orbit(0.15, 0)}
			aria-label="Orbit right">↷</button
		>
		<button
			type="button"
			class="camera-command"
			title="Zoom in"
			disabled={!viewport || loading || !!error}
			onclick={() => viewport?.orbit(0, 0, 0.8)}
			aria-label="Zoom in">+</button
		>
		<button
			type="button"
			class="camera-command"
			title="Zoom out"
			disabled={!viewport || loading || !!error}
			onclick={() => viewport?.orbit(0, 0, 1.25)}
			aria-label="Zoom out">−</button
		>
	{/if}
	{#if !readonly && tool === 'view'}
		<button
			type="button"
			class="camera-command capture"
			disabled={!viewport || loading || !!error}
			onclick={() => {
				if (viewport) oncapture(viewport.capture());
			}}>Save viewpoint</button
		>
	{/if}
{/snippet}

<style>
	.viewport-sun {
		position: absolute;
		inset-block-start: 4rem;
		inset-inline-end: 1rem;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		max-width: min(22rem, calc(100% - 2rem));
		padding: 0.75rem;
		border-radius: 0.5rem;
		background: #181818e6;
		color: #eee;
		font-size: 0.75rem;
		pointer-events: none;
		overflow-wrap: anywhere;
	}
	.viewport-sun svg {
		width: 4rem;
		flex-shrink: 0;
	}
	.viewport {
		height: 100%;
		min-height: 0;
		position: relative;
		overflow: hidden;
		background: #181818;
	}
	.canvas-host {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.viewport-help {
		position: absolute;
		inset-block-start: 1rem;
		inset-inline-start: 1rem;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		background: #181818cc;
		color: #ddd;
		font-size: 0.75rem;
		pointer-events: none;
	}
	.viewport-dock {
		position: absolute;
		bottom: 1rem;
		inset-inline: 1rem;
		display: flex;
		justify-content: center;
	}
	.viewport-message {
		position: absolute;
		top: 4rem;
		inset-inline: 1rem;
		max-width: 32rem;
		margin-inline: auto;
		padding: 0.75rem 1rem;
		border-radius: 0.5rem;
		background: #1f1f1fee;
		border: 1px solid #444;
		color: #eee;
		font-size: 0.875rem;
	}
	.camera-command {
		min-height: 2.75rem;
		min-width: 2.5rem;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		color: #ddd;
		font-size: 0.875rem;
		white-space: nowrap;
	}
	.camera-command:hover {
		background: #313131;
	}
	.camera-command:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
	.camera-command:focus-visible {
		outline: 2px solid #b1e0c6;
		outline-offset: 2px;
	}
	.capture {
		background: #28523d;
		color: #edf9f1;
	}
	.reader-camera {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		background: #1f1f1f;
		border: 1px solid #444;
		padding: 0.25rem;
		border-radius: 0.75rem;
	}
	@media (max-width: 620px) {
		.viewport-dock {
			inset-inline: 0.5rem;
			bottom: 0.5rem;
		}
		.viewport-help {
			inset-block-start: 0.75rem;
			inset-inline-start: 0.75rem;
		}
	}
</style>
