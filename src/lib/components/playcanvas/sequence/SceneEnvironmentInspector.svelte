<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import InspectorTools from './InspectorTools.svelte';
	import Book from '~icons/ph/book-open';
	import Aperture from '~icons/ph/aperture';
	import Compass from '~icons/ph/compass';
	import Grid from '~icons/ph/grid-four';
	import Ground from '~icons/ph/stack';
	import Lightbulb from '~icons/ph/lightbulb';
	import Link from '~icons/ph/link';
	import MapPin from '~icons/ph/map-pin';
	import Palette from '~icons/ph/palette';
	import Speaker from '~icons/ph/speaker-high';
	import Sliders from '~icons/ph/sliders-horizontal';
	import Sun from '~icons/ph/sun';
	import SunDim from '~icons/ph/sun-dim';
	import Transcript from '~icons/ph/text-align-left';
	import Waveform from '~icons/ph/waveform';
	import Elevation from '~icons/ph/arrow-up-right';
	import { publicUrl } from '../authoring/tour-model';
	import type { SunSettings } from '../authoring/solar';
	import { defaultSequenceEnvironment, type SequenceEnvironment } from './sequence-model';
	import { scrubDraft, studioFields } from './studio-fields.svelte';
	import SceneSunStudy from './SceneSunStudy.svelte';
	import { checkLocalText } from './workspace/local-project';

	let {
		environment,
		standalone = false,
		onupdate,
		onsetnorth,
		onpreviewlocation,
		onpreviewsun,
		renderPanel,
		readerPanel,
		exposure: exposurePanel
	}: {
		environment: SequenceEnvironment;
		standalone?: boolean;
		onupdate: (patch: Partial<SequenceEnvironment>, input?: HTMLInputElement) => boolean | void;
		onsetnorth?: () => void;
		onpreviewlocation: (location?: NonNullable<SequenceEnvironment['location']>) => void;
		onpreviewsun: (sun?: SunSettings) => void;
		renderPanel: import('svelte').Snippet;
		readerPanel: import('svelte').Snippet;
		exposure?: import('svelte').Snippet<[string, NonNullable<SequenceEnvironment['location']>]>;
	} = $props();
	const fields = studioFields();
	const scalars = [
		{
			key: 'ambient',
			icon: SunDim,
			name: 'Ambient light',
			min: 0,
			max: 5,
			help: 'Fills shadows on meshes. Does not relight splats.'
		},
		{
			key: 'keyIntensity',
			icon: Lightbulb,
			name: 'Key intensity',
			min: 0,
			max: 10,
			help: 'Sets the strength of the directional light on meshes.'
		},
		{
			key: 'keyAzimuth',
			icon: Compass,
			name: 'Key azimuth (°)',
			min: -360,
			max: 360,
			help: 'Rotates the manual key around the scene.'
		},
		{
			key: 'keyElevation',
			icon: Elevation,
			name: 'Key elevation (°)',
			min: -90,
			max: 90,
			help: 'Tilts the manual key above or below the horizon.'
		},
		{
			key: 'exposure',
			icon: Aperture,
			name: 'Exposure',
			min: 0.01,
			max: 16,
			help: 'Adjusts rendered scene brightness.'
		},
		{
			key: 'north',
			icon: Compass,
			name: 'Scene north offset (°)',
			min: -360,
			max: 360,
			help: 'Sets the compass, grid and sunlight reference. At 0°, scene north is −Z.'
		}
	] as const;
	let locationError = $state('');
	let editingLocation = $state(false);
	let soundError = $state('');
	let soundDisclosure: HTMLDivElement;
	const options = [
		{ id: 'light', icon: Lightbulb, label: 'Light', tip: 'Lighting and exposure' },
		{ id: 'sun', icon: Sun, label: 'Sun', tip: 'Location, north and sun study' },
		{ id: 'sound', icon: Waveform, label: 'Sound', tip: 'Scene soundtrack' },
		{ id: 'render', icon: Palette, label: 'Render', tip: 'Backdrop, shading and effects' },
		{ id: 'reader', icon: Book, label: 'Reader', tip: 'Reader controls and appearance' }
	] as const;
	let panel = $state<(typeof options)[number]['id']>(
		untrack(() => (environment.sun?.enabled && environment.location ? 'sun' : 'light'))
	);
	const savedSound = $derived({
		url: environment.soundtrack?.url ?? '',
		transcript: environment.soundtrack?.transcript ?? '',
		credit: environment.soundtrack?.credit ?? '',
		volume: String((environment.soundtrack?.volume ?? 1) * 100),
		loop: environment.soundtrack?.loop ?? false
	});
	let soundDraft = $state.raw<typeof savedSound>();
	const sound = $derived(soundDraft ?? savedSound);

	export function pendingEdit(): string | undefined {
		return soundDraft ? 'Scene soundtrack' : undefined;
	}

	export function reviewPending(): void {
		if (!soundDraft) return;
		panel = 'sound';
		void tick().then(() => soundDisclosure?.querySelector('input')?.focus());
	}

	function editSound(form: HTMLFormElement) {
		soundError = '';
		const data = new FormData(form);
		const draft = {
			url: String(data.get('url') ?? ''),
			transcript: String(data.get('transcript') ?? ''),
			credit: String(data.get('credit') ?? ''),
			volume: String(data.get('volume') ?? ''),
			loop: data.has('loop')
		};
		soundDraft = JSON.stringify(draft) === JSON.stringify(savedSound) ? undefined : draft;
		return draft;
	}

	function discardSound() {
		soundDraft = undefined;
		soundError = '';
	}
	let locationEnabled = $state<boolean | undefined>();
	let locationDraft = $state.raw<NonNullable<SequenceEnvironment['location']>>();
	const compassOpen = $derived(panel === 'sun');
	let studyOpen = $state(false);
	let studyDisclosure: HTMLDetailsElement;
	const hasLocation = $derived(locationEnabled ?? !!environment.location);
	const studyLocation = $derived(locationDraft ?? environment.location);
	const sunDefaults = {
		enabled: false,
		date: new Date().toISOString().slice(0, 10),
		minutesUTC: 720
	};
	const sun = $derived(environment.sun ?? sunDefaults);
	function coordinates(form: HTMLFormElement) {
		const latitude = form.elements.namedItem('latitude') as HTMLInputElement;
		const longitude = form.elements.namedItem('longitude') as HTMLInputElement;
		if (
			!latitude.validity.valid ||
			!longitude.validity.valid ||
			!Number.isFinite(latitude.valueAsNumber) ||
			!Number.isFinite(longitude.valueAsNumber)
		)
			return;
		return { latitude: latitude.valueAsNumber, longitude: longitude.valueAsNumber };
	}
	function previewLocation(form: HTMLFormElement) {
		editingLocation = true;
		locationError = '';
		const location = coordinates(form);
		locationDraft = location;
		onpreviewlocation(location);
	}
	function clearLocationPreview() {
		editingLocation = false;
		locationError = '';
		locationDraft = undefined;
		onpreviewlocation();
	}
	onDestroy(clearLocationPreview);
	function setLocation(event: SubmitEvent) {
		event.preventDefault();
		const location = coordinates(event.currentTarget as HTMLFormElement);
		if (!location) {
			locationError = 'Enter a latitude from −90 to 90 and a longitude from −180 to 180.';
			return;
		}
		clearLocationPreview();
		onupdate({ location });
	}
	function setAudio(event: SubmitEvent) {
		event.preventDefault();
		const draft = editSound(event.currentTarget as HTMLFormElement);
		const url = publicUrl(draft.url.trim());
		const transcript = draft.transcript.trim();
		const credit = draft.credit.trim();
		const volume = Number(draft.volume) / 100;
		if (!url || !transcript || !Number.isFinite(volume) || volume < 0 || volume > 1) {
			soundError =
				'Enter a public HTTPS link, a transcript or sound description, and a valid volume.';
			return;
		}
		try {
			if (standalone) checkLocalText(url);
			const soundtrack = { url, transcript, credit, volume, loop: draft.loop };
			if (onupdate({ soundtrack }) !== false) discardSound();
			else soundError = 'The soundtrack was not applied. Review your changes and try again.';
		} catch (error) {
			soundError = error instanceof Error ? error.message : 'The soundtrack was not applied.';
		}
	}
</script>

<section id="scene-environment-inspector" class="studio-panel">
	<header>
		<span class="overline">Scene baseline</span>
		<h2 class="studio-glyph-title"><Sliders aria-hidden="true" /> Environment</h2>
	</header>
	<div class="stage-row">
		<label class="studio-field" data-studio-tip="Background colour">
			<input
				type="color"
				aria-label="Background colour"
				{@attach fields.string(
					() => environment.background,
					(background, input) => onupdate({ background }, input)
				)}
			/>
		</label>
		<button
			class="studio-button"
			aria-pressed={environment.grid}
			data-studio-tip="Metre grid at ground level"
			onclick={() => onupdate({ grid: !environment.grid })}><Grid aria-hidden="true" /> Grid</button
		>
		<button
			class="studio-button"
			aria-pressed={environment.ground}
			data-studio-tip="Ground plane at Y = 0"
			onclick={() => onupdate({ ground: !environment.ground })}
			><Ground aria-hidden="true" /> Ground</button
		>
	</div>
	<InspectorTools
		label="Environment properties"
		items={options}
		value={panel}
		onchange={(id) => (panel = id)}
	/>
	{#if panel === 'light'}
		<div class="light-grid">
			{#each scalars.slice(0, 5) as control (control.key)}
				{@render scalar(control)}
			{/each}
		</div>
		<p class="studio-hint">Tour keys override these settings. Lights affect meshes only.</p>
	{/if}
	<div class="studio-form" hidden={!compassOpen}>
		{@render scalar(scalars[5])}
		{#if onsetnorth}
			<button class="studio-button" type="button" onclick={onsetnorth}
				>Use current view as north</button
			>
		{/if}
		<p class="studio-hint">Set north for this model. The sun uses your coordinates and UTC time.</p>
		<label class="studio-check"
			><input
				type="checkbox"
				checked={hasLocation}
				onchange={(event) => {
					locationEnabled = event.currentTarget.checked;
					if (!locationEnabled) {
						clearLocationPreview();
						onupdate({ location: null });
					}
				}}
			/>
			<span class="studio-glyph-label"><MapPin aria-hidden="true" /> Set location</span></label
		>
		{#if hasLocation}
			<form
				onsubmit={setLocation}
				oninput={(event) => previewLocation(event.currentTarget)}
				onreset={(event) => {
					event.preventDefault();
					const form = event.currentTarget;
					for (const axis of ['latitude', 'longitude'] as const) {
						const input = form.elements.namedItem(axis) as HTMLInputElement;
						input.value = environment.location ? String(environment.location[axis]) : '';
					}
					clearLocationPreview();
				}}
				class="studio-form coordinates"
			>
				<label class="studio-field"
					><span>Latitude (°)</span>
					<input
						type="number"
						name="latitude"
						required
						min="-90"
						max="90"
						step="any"
						value={environment.location?.latitude ?? ''}
						{@attach scrubDraft(0.01)}
					/>
				</label>
				<label class="studio-field"
					><span>Longitude (°)</span>
					<input
						type="number"
						name="longitude"
						required
						min="-180"
						max="180"
						step="any"
						value={environment.location?.longitude ?? ''}
						{@attach scrubDraft(0.01)}
					/>
				</label>
				{#if editingLocation || !environment.location}<div class="studio-actions">
						<button class="studio-button btn-primary" type="submit">Set coordinates</button>
						{#if editingLocation}
							<button class="studio-button" type="reset">Cancel</button>
						{/if}
					</div>
					<p class="studio-hint">Set coordinates to keep the preview.</p>{/if}
				{#if locationError}<p class="studio-error" role="alert">{locationError}</p>{/if}
			</form>
		{/if}
		<label class="studio-check"
			><input
				type="checkbox"
				checked={sun.enabled}
				onchange={(event) => onupdate({ sun: { ...sun, enabled: event.currentTarget.checked } })}
			/>
			<span class="studio-glyph-label"><Sun aria-hidden="true" /> Apply sunlight to meshes</span
			></label
		>
		<details
			class="studio-group"
			bind:this={studyDisclosure}
			ontoggle={(event) => (studyOpen = event.currentTarget.open)}
		>
			<summary class="studio-glyph-summary"
				><Sun aria-hidden="true" /><span>Sun study</span></summary
			>
			{#if compassOpen && studyOpen}
				{#if studyLocation}
					{@const location = studyLocation}
					<SceneSunStudy
						saved={environment.sun}
						{location}
						onpreview={onpreviewsun}
						onapply={(sun) => {
							const coordinates = location;
							clearLocationPreview();
							onupdate({ location: coordinates, sun });
							studyDisclosure.open = false;
							studyDisclosure.querySelector('summary')?.focus();
						}}
					>
						{#snippet exposure(date)}
							{@render exposurePanel?.(date, location)}
						{/snippet}
					</SceneSunStudy>
				{:else}
					<p class="studio-hint">Enter a valid latitude and longitude above to study the sun.</p>
				{/if}
			{/if}
		</details>
	</div>
	<div class="studio-form" bind:this={soundDisclosure} hidden={panel !== 'sound'}>
		<p class="studio-hint">
			A baseline sound bed, separate from timed narration. No recording connects until the reader
			enables audio.
		</p>
		<form
			aria-label="Scene soundtrack"
			onsubmit={setAudio}
			oninput={(event) => editSound(event.currentTarget)}
			class="studio-form"
		>
			<label class="studio-field"
				><span class="studio-glyph-label"><Link aria-hidden="true" /> Audio URL</span>
				<input type="url" name="url" required maxlength="2048" value={sound.url} />
			</label>
			<label class="studio-field"
				><span class="studio-glyph-label"
					><Transcript aria-hidden="true" /> Transcript or sound description</span
				>
				<textarea name="transcript" required maxlength="20000" rows="3" value={sound.transcript}
				></textarea>
			</label>
			<label class="studio-field"
				><span>Credit</span>
				<input name="credit" maxlength="4000" value={sound.credit} />
			</label>
			<label class="studio-field"
				><span class="studio-glyph-label"><Speaker aria-hidden="true" /> Volume (%)</span>
				<input
					name="volume"
					type="number"
					required
					min="0"
					max="100"
					step="any"
					value={sound.volume}
					{@attach scrubDraft(0.5)}
				/>
			</label>
			<label class="studio-check"
				><input name="loop" type="checkbox" checked={sound.loop} /> Loop</label
			>
			<div class="studio-actions">
				<button class="studio-button btn-primary" type="submit">Set soundtrack</button>
				{#if soundDraft}
					<button class="studio-button" type="button" onclick={discardSound}>Discard changes</button
					>
				{:else if environment.soundtrack}<button
						class="studio-button"
						type="button"
						onclick={() => onupdate({ soundtrack: null })}>Remove</button
					>{/if}
			</div>
			{#if soundError}<p class="studio-error" role="alert">{soundError}</p>{/if}
		</form>
	</div>
	{#if panel === 'render'}{@render renderPanel()}{:else if panel === 'reader'}{@render readerPanel()}{/if}
	<button
		class="studio-button"
		onclick={() => {
			if (soundDraft) {
				soundError = 'Set or discard the soundtrack before resetting the environment.';
				return reviewPending();
			}
			locationEnabled = undefined;
			clearLocationPreview();
			onupdate(defaultSequenceEnvironment());
		}}>Reset environment</button
	>
</section>

{#snippet scalar(control: (typeof scalars)[number])}
	<label class="studio-field" data-studio-tip={control.help}>
		<span class="studio-glyph-label"><control.icon aria-hidden="true" /> {control.name}</span>
		<input
			type="number"
			min={control.min}
			max={control.max}
			step="any"
			aria-describedby={`environment-help-${control.key}`}
			{@attach fields.number(
				() => environment[control.key],
				(value, input) => onupdate({ [control.key]: value }, input),
				{ rate: control.min < 0 ? 0.25 : 0.02 }
			)}
		/>
	</label>
	<p id={`environment-help-${control.key}`} class="sr-only">{control.help}</p>
{/snippet}

<style>
	#scene-environment-inspector form.coordinates {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.coordinates > :is(div, p) {
		grid-column: 1/-1;
	}

	#scene-environment-inspector [hidden] {
		display: none;
	}
	.stage-row,
	.light-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px 7px;
	}
	.stage-row {
		grid-template-columns: 44px 1fr 1.25fr;
		align-items: center;
	}
	.stage-row input[type='color'] {
		height: 30px;
		padding: 1px;
		cursor: pointer;
	}
	.light-grid label:last-of-type {
		grid-column: 1/-1;
	}

	.studio-group[open] > :is(label, form) {
		margin-top: 0.5rem;
	}
</style>
