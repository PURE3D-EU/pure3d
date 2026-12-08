<script lang="ts">
	import NarrationPlayer from './NarrationPlayer.svelte';
	import SpatialAudioPlayer from './SpatialAudioPlayer.svelte';
	import { publicUrl, type AudioNarration, type Point } from './tour-model';
	let {
		audio,
		anchor,
		listener,
		nativeAvailable,
		contextKey
	}: {
		audio: AudioNarration | null;
		anchor: Point | null;
		listener: EventTarget | null;
		nativeAvailable: boolean;
		contextKey: string;
	} = $props();
	const source = $derived(publicUrl(audio?.url ?? ''));
	const spatial = $derived(audio?.mode === 'spatial');
	const usableAnchor = $derived(anchor && anchor.every(Number.isFinite) ? anchor : null);
	const radius = $derived(audio?.radius ?? 1);
	const validRadius = $derived(Number.isFinite(radius) && radius >= 0.0001 && radius <= 1e7);
</script>

<section id="audio-preview" class="space-y-4">
	{#key `${contextKey}:${source}:${spatial}:${radius}:${usableAnchor?.join(',')}`}
		{#if source && spatial && usableAnchor && nativeAvailable && listener && validRadius}
			<SpatialAudioPlayer src={source} anchor={usableAnchor} {radius} {listener} />
			<p class="text-xs text-base-content/60">
				A source at this stop’s 3D anchor. Move around the native scene to hear distance and
				direction. No sound starts automatically.
			</p>
		{:else}
			{#if spatial}
				<p class="text-sm text-base-content/70">
					{!nativeAvailable
						? 'Spatial playback is unavailable in a view-only or unloaded scene.'
						: !usableAnchor
							? 'Place this stop’s 3D anchor with the Label tool to position the sound.'
							: !validRadius
								? 'Enter a reference distance from 0.0001 to 10,000,000 model units.'
								: 'The spatial listener is not ready yet.'}
					You can listen as ordinary narration below; it will not be spatially positioned.
				</p>
			{/if}
			<NarrationPlayer
				src={audio?.url ?? ''}
				{contextKey}
				title={spatial ? 'Listen without spatial positioning' : 'Narration preview'}
			/>
		{/if}
	{/key}
	{#if audio?.credit}<p class="text-xs whitespace-pre-wrap text-base-content/70">
			Audio credit: {audio.credit}
		</p>{/if}
	{#if audio?.transcript}
		<details class="space-y-3">
			<summary class="cursor-pointer text-sm font-medium">Read transcript</summary>
			<p class="text-sm leading-relaxed whitespace-pre-wrap">{audio.transcript}</p>
		</details>
	{:else if source}<p class="text-xs text-base-content/60">
			A transcript is required before this linked audio can be saved.
		</p>{/if}
</section>
