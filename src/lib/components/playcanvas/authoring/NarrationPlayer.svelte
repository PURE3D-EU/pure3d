<script lang="ts">
	import { publicUrl } from './tour-model';
	let {
		src,
		contextKey,
		title = 'Audio narration'
	}: {
		src: string;
		contextKey: string;
		title?: string;
	} = $props();
	const uid = $props.id();
	const safeSource = $derived(publicUrl(src));
	let player = $state<HTMLAudioElement>();
	let loaded = $state(false);
	let failed = $state(false);
	$effect(() => {
		void contextKey;
		void safeSource;
		const media = player;
		if (!media) return;
		loaded = false;
		failed = false;
		media.pause();
		media.removeAttribute('src');
		media.load();
		return () => {
			media.pause();
			media.removeAttribute('src');
			media.load();
		};
	});
	function load() {
		if (!safeSource || !player) return;
		failed = false;
		player.src = safeSource;
		player.load();
		loaded = true;
	}
</script>

<section id="narration-player" class="space-y-3">
	<h3 id={`${uid}-title`} class="text-sm font-medium">{title}</h3>
	{#if safeSource}
		{#if !loaded || failed}
			<button type="button" class="btn w-full btn-outline" onclick={load}>
				{failed ? 'Retry audio' : 'Load audio'}
			</button>
			<p class="text-xs text-base-content/60">
				Connects to the linked audio host. Playback starts only when you press Play.
			</p>
		{/if}
		<audio
			bind:this={player}
			controls
			preload="none"
			aria-labelledby={`${uid}-title`}
			class:hidden={!loaded}
			onerror={() => {
				if (loaded) failed = true;
			}}
		>
			Your browser does not support audio playback.
		</audio>
		{#if failed}<p role="alert" class="text-sm text-base-content/70">
				This audio could not load or uses an unsupported format. Check the URL and host permissions;
				the transcript is still available.
			</p>{/if}
	{:else}
		<p class="text-sm text-base-content/60">Add a valid HTTPS audio link to preview narration.</p>
	{/if}
</section>

<style>
	audio {
		width: 100%;
		max-width: 100%;
		height: 3rem;
		color-scheme: dark;
	}
</style>
