<script lang="ts">
	import { onDestroy } from 'svelte';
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

	let {
		environment,
		onupdate,
		onsetnorth,
		onpreviewlocation,
		onpreviewsun,
		exposure: exposurePanel
	}: {
		environment: SequenceEnvironment;
		onupdate: (patch: Partial<SequenceEnvironment>, input?: HTMLInputElement) => void;
		onsetnorth?: () => void;
		onpreviewlocation: (location?: NonNullable<SequenceEnvironment['location']>) => void;
		onpreviewsun: (sun?: SunSettings) => void;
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
	let locationEnabled = $state<boolean | undefined>();
	let locationDraft = $state.raw<NonNullable<SequenceEnvironment['location']>>();
	let compassOpen = $state(false);
	let studyOpen = $state(false);
	let studyDisclosure: HTMLDetailsElement;
	const hasLocation = $derived(locationEnabled ?? !!environment.location);
	const studyLocation = $derived(locationDraft ?? environment.location);
	const sunDefaults = { enabled: false, date: new Date().toISOString().slice(0, 10), minutesUTC: 720 };
	const sun = $derived(environment.sun ?? sunDefaults);
	function coordinates(form: HTMLFormElement) {
		const latitude = form.elements.namedItem('latitude') as HTMLInputElement;
		const longitude = form.elements.namedItem('longitude') as HTMLInputElement;
		if (!latitude.validity.valid || !longitude.validity.valid ||
			!Number.isFinite(latitude.valueAsNumber) || !Number.isFinite(longitude.valueAsNumber)) return;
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
		const fields = new FormData(event.currentTarget as HTMLFormElement);
		const url = publicUrl(String(fields.get('url') ?? '').trim());
		const transcript = String(fields.get('transcript') ?? '').trim();
		const credit = String(fields.get('credit') ?? '').trim();
		const volume = Number(fields.get('volume')) / 100;
		if (!url || !transcript || !Number.isFinite(volume) || volume < 0 || volume > 1) {
			soundError =
				'Enter a public HTTPS link, a transcript or sound description, and a valid volume.';
			return;
		}
		soundError = '';
		onupdate({
			soundtrack: { url, transcript, credit, volume, loop: fields.get('loop') !== null }
		});
	}
</script>

<section id="scene-environment-inspector" class="studio-panel">
	<header>
		<span class="overline">Scene baseline</span>
		<h2 class="studio-glyph-title"><Sliders aria-hidden="true" /> Environment</h2>
	</header>
	<p class="studio-hint">
		Applies to the whole stage. Tour keys and stop overrides take effect only in the tour.
	</p>
	<div class="studio-group">
		<h3 class="studio-glyph-title"><Ground aria-hidden="true" /> Stage</h3>
		<label class="studio-field">
			<span class="studio-glyph-label"><Palette aria-hidden="true" /> Background colour</span>
			<input
				type="color"
				{@attach fields.string(
					() => environment.background,
					(background, input) => onupdate({ background }, input)
				)}
			/>
		</label>
		<label class="studio-check"
			><input
				type="checkbox"
				checked={environment.grid}
				onchange={(event) => onupdate({ grid: event.currentTarget.checked })}
			/> <span class="studio-glyph-label"><Grid aria-hidden="true" /> Show metre grid</span></label
		>
		<label class="studio-check"
			><input
				type="checkbox"
				checked={environment.ground}
				onchange={(event) => onupdate({ ground: event.currentTarget.checked })}
			/> <span class="studio-glyph-label"><Ground aria-hidden="true" /> Show ground plane</span></label
		>
		<p class="studio-hint">
			Grid and plane mark Y = 0 for layout. They do not change the model mesh.
		</p>
	</div>
	<details class="studio-group" open>
		<summary class="studio-glyph-summary"><Lightbulb aria-hidden="true" /><span>Lighting and exposure</span></summary>
		{#each scalars.slice(0, 5) as control (control.key)}
			{@render scalar(control)}
		{/each}
	</details>
	<details class="studio-group" ontoggle={(event) => (compassOpen = event.currentTarget.open)}>
		<summary class="studio-glyph-summary"><Compass aria-hidden="true" /><span>Scene compass and sunlight</span></summary>
		{@render scalar(scalars[5])}
		{#if onsetnorth}
			<button class="studio-button" type="button" onclick={onsetnorth}>Use current view as north</button>
		{/if}
		<p class="studio-hint">
			Scene north is a reference you choose, not a geographic reading. Sunlight uses the
			coordinates, date and UTC time you supply. No map service is contacted.
		</p>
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
			/> <span class="studio-glyph-label"><MapPin aria-hidden="true" /> Use a location for simulated sunlight</span></label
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
				class="studio-form"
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
				<div class="studio-actions">
					<button class="studio-button" type="submit">Set coordinates</button>
					{#if editingLocation}
						<button class="studio-button" type="reset">Cancel</button>
					{/if}
				</div>
				<p class="studio-hint">Valid coordinates preview the sun. Set coordinates to keep them.</p>
				{#if locationError}<p class="studio-error" role="alert">{locationError}</p>{/if}
			</form>
		{/if}
		<label class="studio-check"
			><input
				type="checkbox"
				checked={sun.enabled}
				onchange={(event) => onupdate({ sun: { ...sun, enabled: event.currentTarget.checked } })}
			/> <span class="studio-glyph-label"><Sun aria-hidden="true" /> Use saved sunlight on meshes</span></label
		>
		<details class="studio-group" bind:this={studyDisclosure} ontoggle={(event) => (studyOpen = event.currentTarget.open)}>
			<summary class="studio-glyph-summary"><Sun aria-hidden="true" /><span>Sun study</span></summary>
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
	</details>
	<details class="studio-group">
		<summary class="studio-glyph-summary"><Waveform aria-hidden="true" /><span>Scene soundtrack</span></summary>
		<p class="studio-hint">
			A baseline sound bed, separate from timed narration. No recording connects until the reader
			enables audio.
		</p>
		<form onsubmit={setAudio} class="studio-form">
			<label class="studio-field"
				><span class="studio-glyph-label"><Link aria-hidden="true" /> Audio URL</span>
				<input
					type="url"
					name="url"
					required
					maxlength="2048"
					value={environment.soundtrack?.url ?? ''}
				/>
			</label>
			<label class="studio-field"
				><span class="studio-glyph-label"><Transcript aria-hidden="true" /> Transcript or sound description</span>
				<textarea
					name="transcript"
					required
					maxlength="20000"
					rows="3"
					value={environment.soundtrack?.transcript ?? ''}
				></textarea>
			</label>
			<label class="studio-field"
				><span>Credit</span>
				<input name="credit" maxlength="4000" value={environment.soundtrack?.credit ?? ''} />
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
					value={(environment.soundtrack?.volume ?? 1) * 100}
					{@attach scrubDraft(0.5)}
				/>
			</label>
			<label class="studio-check"
				><input name="loop" type="checkbox" checked={environment.soundtrack?.loop ?? false} /> Loop</label
			>
			<div class="studio-actions">
				<button class="studio-button btn-primary" type="submit">Set soundtrack</button>
				{#if environment.soundtrack}<button
						class="studio-button"
						type="button"
						onclick={() => onupdate({ soundtrack: null })}>Remove</button
					>{/if}
			</div>
			{#if soundError}<p class="studio-error" role="alert">{soundError}</p>{/if}
		</form>
	</details>
	<button
		class="studio-button"
		onclick={() => {
			locationEnabled = undefined;
			clearLocationPreview();
			onupdate(defaultSequenceEnvironment());
		}}>Reset environment</button
	>
</section>

{#snippet scalar(control: (typeof scalars)[number])}
	<label class="studio-field">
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
	<p id={`environment-help-${control.key}`} class="studio-hint">{control.help}</p>
{/snippet}

<style>
	.studio-group[open] > :is(label, form) {
		margin-top: 0.5rem;
	}
</style>
