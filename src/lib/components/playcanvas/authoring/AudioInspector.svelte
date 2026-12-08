<script lang="ts">
	import type { AudioNarration } from './tour-model';
	import type { Snippet } from 'svelte';
	import { scrubDraft } from '../sequence/studio-fields.svelte';
	let {
		audio,
		onchange,
		onplace,
		children
	}: {
		audio: AudioNarration | null;
		onchange: (audio: AudioNarration) => void;
		onplace: () => void;
		children?: Snippet;
	} = $props();
	function update(field: keyof AudioNarration, value: string | number) {
		onchange({
			url: '',
			transcript: '',
			credit: '',
			mode: 'narration',
			radius: 1,
			...audio,
			[field]: value
		});
	}
</script>

<section id="audio-inspector" class="space-y-4">
	<fieldset class="space-y-3">
		<legend class="mb-3 text-sm font-medium">Playback</legend>
		<label class="choice"
			><input
				type="radio"
				name="audio-mode"
				value="narration"
				checked={audio?.mode !== 'spatial'}
				onchange={() => update('mode', 'narration')}
			/>
			<span>Narration<small>One recording, independent of the camera.</small></span></label
		>
		<label class="choice"
			><input
				type="radio"
				name="audio-mode"
				value="spatial"
				checked={audio?.mode === 'spatial'}
				onchange={() => update('mode', 'spatial')}
			/>
			<span
				>Spatial source<small>Sound at this stop’s 3D anchor, not its map coordinates.</small></span
			></label
		>
	</fieldset>
	{#if audio?.mode === 'spatial'}
		<label class="field"
			>Audible reference distance · model units
			<input
				type="number"
				step="any"
				min="0.0001"
				max="10000000"
				required
				name="audio-radius"
				class="input w-full"
				value={audio.radius ?? 1}
				{@attach scrubDraft(0.025)}
				oninput={(event) => update('radius', event.currentTarget.valueAsNumber)}
			/>
		</label>
		<p class="text-xs text-base-content/60">
			Distance at which attenuation begins, not a hard audible boundary. Model units are not
			necessarily metres. The Label tool places or moves the shared label and sound anchor.
		</p>
		<button type="button" class="btn w-full btn-outline" onclick={onplace}
			>Place or move the 3D anchor →</button
		>
	{/if}
	<label class="field"
		>Audio URL · public HTTPS
		<input
			type="url"
			name="audio-url"
			maxlength="2048"
			placeholder="https://"
			class="input w-full"
			value={audio?.url ?? ''}
			oninput={(event) => update('url', event.currentTarget.value)}
		/>
	</label>
	<label class="field"
		>Transcript
		<textarea
			name="audio-transcript"
			maxlength="20000"
			required={!!audio?.url}
			class="textarea min-h-32 w-full"
			value={audio?.transcript ?? ''}
			oninput={(event) => update('transcript', event.currentTarget.value)}
		></textarea>
	</label>
	<label class="field"
		>Narrator, source and recording credit
		<textarea
			name="audio-credit"
			maxlength="4000"
			class="textarea w-full"
			value={audio?.credit ?? ''}
			oninput={(event) => update('credit', event.currentTarget.value)}
		></textarea>
	</label>
	<p class="text-xs text-base-content/60">
		Use a direct public audio file you have permission to link. Drafts and JSON retain the URL and
		text, not the recording. Keep your own recording backup; private or expiring links will not work
		reliably.
	</p>
	{#if children}{@render children()}{/if}
</section>

<style>
	.field {
		display: flex;
		flex-direction: column;
		min-width: 0;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	.choice {
		display: flex;
		gap: 0.75rem;
		align-items: start;
		padding: 0.75rem;
		background: #272727;
		border: 1px solid #444;
		border-radius: 0.5rem;
		font-size: 0.875rem;
		cursor: pointer;
	}
	.choice input {
		margin-top: 0.25rem;
		accent-color: #a7d8bc;
	}
	.choice small {
		display: block;
		margin-top: 0.25rem;
		font-size: 0.75rem;
		color: #aaa;
	}
</style>
