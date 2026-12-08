<script lang="ts">
	import { untrack } from 'svelte';
	import { publicUrl, type Point } from './tour-model';

	type Pose = { position: Point; forward: Point; up: Point };
	let {
		src,
		anchor,
		radius = 1,
		listener
	}: {
		src: string;
		anchor: Point | null;
		radius?: number;
		listener: EventTarget;
	} = $props();

	const uid = $props.id();
	let volume = $state(0.8);
	let playing = $state(false);
	let pending = $state(false);
	let message = $state('Press play to hear spatial audio.');
	let failed = $state(false);
	let direct = $state(false);
	let fallback = $state<HTMLAudioElement>();
	let media: HTMLAudioElement | null = null;
	let context: AudioContext | null = null;
	let source: MediaElementAudioSourceNode | null = null;
	let panner: PannerNode | null = null;
	let gain: GainNode | null = null;
	let pose: Pose | null = null;
	let offset = 0;
	let revision = 0;
	let radiusFrame = 0;
	const safeSrc = $derived(publicUrl(src));
	const validPoint = (value: unknown): value is Point =>
		Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
	const spatialReady = $derived(
		!!safeSrc && validPoint(anchor) && Number.isFinite(radius) && radius > 0
	);

	function release(remember = false) {
		revision++;
		cancelAnimationFrame(radiusFrame);
		if (media) {
			offset = remember && Number.isFinite(media.currentTime) ? media.currentTime : 0;
			media.onended = media.onerror = media.onloadedmetadata = null;
			media.pause();
			media.removeAttribute('src');
			media.load();
		}
		media = null;
		source?.disconnect();
		panner?.disconnect();
		gain?.disconnect();
		source = panner = gain = null;
		const previous = context;
		context = null;
		if (previous && previous.state !== 'closed') void previous.close().catch(() => {});
		playing = pending = false;
	}

	function stop() {
		release();
		if (fallback) {
			fallback.pause();
			fallback.currentTime = 0;
		}
		message = 'Stopped. Press play to start again.';
	}

	function smooth(param: AudioParam, value: number) {
		if (context) param.setTargetAtTime(value, context.currentTime, 0.035);
	}

	function updatePose() {
		if (!context || !pose) return;
		const target = context.listener;
		if (target.positionX) {
			[target.positionX, target.positionY, target.positionZ].forEach((p, i) =>
				smooth(p, pose!.position[i])
			);
			[target.forwardX, target.forwardY, target.forwardZ].forEach((p, i) =>
				smooth(p, pose!.forward[i])
			);
			[target.upX, target.upY, target.upZ].forEach((p, i) => smooth(p, pose!.up[i]));
		} else {
			target.setPosition(...pose.position);
			target.setOrientation(...pose.forward, ...pose.up);
		}
	}

	function updateAnchor(point: Point, distance: number) {
		if (!panner) return;
		[panner.positionX, panner.positionY, panner.positionZ].forEach((p, i) => smooth(p, point[i]));
		cancelAnimationFrame(radiusFrame);
		const node = panner;
		const start = node.refDistance;
		const started = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - started) / 120);
			node.refDistance = start + (distance - start) * t;
			if (t < 1) radiusFrame = requestAnimationFrame(step);
		};
		radiusFrame = requestAnimationFrame(step);
	}

	function failure() {
		release();
		failed = true;
		message =
			'Spatial audio could not play. The host may not permit CORS access, or the format or network may be unavailable. You can try ordinary narration instead.';
	}

	async function play() {
		if (playing || pending) {
			release(true);
			message = 'Paused.';
			return;
		}
		if (!safeSrc || !spatialReady || !anchor) return;
		listener.dispatchEvent(new Event('requestpose'));
		if (!pose) {
			message = 'Waiting for the viewer camera. Try play once the model is ready.';
			return;
		}
		failed = false;
		const token = ++revision;
		pending = true;
		message = 'Loading spatial audio…';
		try {
			context = new AudioContext();
			media = new Audio();
			media.crossOrigin = 'anonymous';
			media.preload = 'none';
			media.src = safeSrc;
			source = context.createMediaElementSource(media);
			panner = context.createPanner();
			panner.panningModel = 'HRTF';
			panner.distanceModel = 'inverse';
			panner.refDistance = radius;
			panner.maxDistance = 1e15;
			panner.rolloffFactor = 1;
			panner.setPosition(...anchor);
			gain = context.createGain();
			gain.gain.value = volume;
			source.connect(panner).connect(gain).connect(context.destination);
			updatePose();
			const current = media;
			current.onloadedmetadata = () => {
				if (token === revision && offset > 0 && Number.isFinite(current.duration))
					current.currentTime = Math.min(offset, current.duration);
			};
			current.onerror = () => {
				if (token === revision) failure();
			};
			current.onended = () => {
				if (token !== revision) return;
				release();
				message = 'Finished. Press play to replay.';
			};
			await context.resume();
			if (token !== revision) return;
			await current.play();
			if (token !== revision) return;
			playing = true;
			pending = false;
			message = 'Spatial audio playing. Move around the model to change what you hear.';
		} catch {
			if (token === revision) failure();
		}
	}

	function chooseDirect() {
		release();
		direct = true;
		message =
			'Ordinary narration selected. Use the audio controls to play without spatial effects.';
	}

	$effect(() => {
		src;
		untrack(() => {
			release();
			direct = failed = false;
			message = 'Press play to hear spatial audio.';
		});
		return () => untrack(() => release());
	});

	$effect(() => {
		const target = listener;
		pose = null;
		const receive = (event: Event) => {
			const value = (event as CustomEvent<Pose>).detail;
			if (
				!value ||
				!validPoint(value.position) ||
				!validPoint(value.forward) ||
				!validPoint(value.up) ||
				Math.hypot(...value.forward) === 0 ||
				Math.hypot(...value.up) === 0
			)
				return;
			pose = value;
			updatePose();
		};
		target.addEventListener('pose', receive);
		target.dispatchEvent(new Event('requestpose'));
		return () => {
			target.removeEventListener('pose', receive);
			untrack(() => release());
		};
	});

	$effect(() => {
		const point = anchor;
		const distance = radius;
		untrack(() => {
			if (validPoint(point) && Number.isFinite(distance) && distance > 0)
				updateAnchor(point, distance);
			else {
				release();
				if (fallback) fallback.pause();
			}
		});
	});

	$effect(() => {
		const value = volume;
		untrack(() => {
			if (gain) smooth(gain.gain, value);
			if (fallback) fallback.volume = value;
		});
	});

	$effect(() => {
		const audio = fallback;
		if (!audio) return;
		audio.volume = untrack(() => volume);
		return () => {
			audio.pause();
			audio.removeAttribute('src');
			audio.load();
		};
	});
</script>

<div id="spatial-audio-player">
	<div class="controls">
		{#if !direct}
			<button type="button" disabled={!spatialReady} onclick={play}>
				{pending ? 'Cancel loading' : playing ? 'Pause audio' : 'Play audio'}
			</button>
		{/if}
		<button type="button" onclick={stop}>Stop</button>
		<label for="{uid}-volume">Volume</label>
		<input
			id="{uid}-volume"
			type="range"
			min="0"
			max="1"
			step="0.01"
			bind:value={volume}
			aria-valuetext={`${Math.round(volume * 100)}%`}
		/>
	</div>
	{#if direct && safeSrc}
		<audio
			bind:this={fallback}
			src={safeSrc}
			controls
			preload="none"
			aria-label="Ordinary narration"
			onerror={() => (message = 'Narration could not play. Check the URL, format and network.')}
		></audio>
		<button
			type="button"
			onclick={() => {
				fallback?.pause();
				direct = false;
				message = 'Press play to retry spatial audio.';
			}}>Return to spatial audio</button
		>
	{/if}
	<p role="status">
		{!safeSrc
			? 'Add a public HTTPS audio URL without credentials.'
			: !spatialReady && !direct
				? 'Place an audio anchor and choose a positive radius to enable spatial playback.'
				: message}
	</p>
	{#if failed && !direct}
		<button type="button" onclick={chooseDirect}>Use ordinary narration</button>
	{/if}
	<small
		>Headphones recommended. Radius is the full volume distance in model units; sound fades beyond
		it.</small
	>
</div>

<style>
	#spatial-audio-player {
		display: grid;
		gap: 0.5rem;
		padding: 0.75rem;
		background: #1f1f1f;
		color: #ededed;
		border: 1px solid #383838;
		border-radius: 0.5rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
	}
	.controls {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	button {
		padding: 0.5rem 0.75rem;
		border: 1px solid #555;
		border-radius: 0.375rem;
		background: #272727;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		background: #313131;
	}
	button:active:not(:disabled) {
		transform: translateY(1px);
	}
	button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	:is(button, input, audio):focus-visible {
		outline: 2px solid #b8d7cb;
		outline-offset: 2px;
	}
	input {
		min-height: 1.5rem;
		width: 6rem;
		max-width: 100%;
		accent-color: #b8d7cb;
	}
	audio {
		width: 100%;
		color-scheme: dark;
	}
	p {
		margin: 0;
		text-wrap: pretty;
	}
	small {
		color: #bdbdbd;
		font-size: 0.75rem;
		line-height: 1rem;
	}
</style>
