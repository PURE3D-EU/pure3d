<script lang="ts">
	import { onDestroy } from 'svelte';
	import { publicUrl } from '../authoring/tour-model';
	import { defaultSequenceEnvironment, type SequenceEnvironment } from './sequence-model';
	import { scrubDraft, studioFields } from './studio-fields.svelte';

	let {
		environment,
		onupdate,
		onpreviewlocation
	}: {
		environment: SequenceEnvironment;
		onupdate: (patch: Partial<SequenceEnvironment>, input?: HTMLInputElement) => void;
		onpreviewlocation: (location?: NonNullable<SequenceEnvironment['location']>) => void;
	} = $props();
	const fields = studioFields();
	const scalars = [
		{
			key: 'ambient',
			name: 'Ambient light',
			min: 0,
			max: 5,
			help: 'Fills shadows on meshes. Does not relight splats.'
		},
		{
			key: 'keyIntensity',
			name: 'Key intensity',
			min: 0,
			max: 10,
			help: 'Sets the strength of the directional light on meshes.'
		},
		{
			key: 'keyAzimuth',
			name: 'Key azimuth (°)',
			min: -360,
			max: 360,
			help: 'Rotates the manual key around the scene.'
		},
		{
			key: 'keyElevation',
			name: 'Key elevation (°)',
			min: -90,
			max: 90,
			help: 'Tilts the manual key above or below the horizon.'
		},
		{
			key: 'exposure',
			name: 'Exposure',
			min: 0.01,
			max: 16,
			help: 'Adjusts rendered scene brightness.'
		},
		{
			key: 'north',
			name: 'North offset (°)',
			min: -360,
			max: 360,
			help: 'Orients simulated sunlight relative to stage axes.'
		}
	] as const;
	let locationError = $state('');
	let editingLocation = $state(false);
	let soundError = $state('');
	let locationEnabled = $state<boolean | undefined>();
	const hasLocation = $derived(locationEnabled ?? !!environment.location);
	const sunDefaults = { enabled: false, date: '2026-03-20', minutesUTC: 720 };
	const sun = $derived(environment.sun ?? sunDefaults);
	const clock = $derived(
		`${String(Math.floor(sun.minutesUTC / 60)).padStart(2, '0')}:${String(sun.minutesUTC % 60).padStart(2, '0')}`
	);
	function coordinates(form: HTMLFormElement) {
		const latitude = form.elements.namedItem('latitude') as HTMLInputElement;
		const longitude = form.elements.namedItem('longitude') as HTMLInputElement;
		if (!latitude.validity.valid || !longitude.validity.valid) return;
		return { latitude: latitude.valueAsNumber, longitude: longitude.valueAsNumber };
	}
	function previewLocation(form: HTMLFormElement) {
		editingLocation = true;
		locationError = '';
		const location = coordinates(form);
		if (location) onpreviewlocation(location);
	}
	function clearLocationPreview() {
		editingLocation = false;
		locationError = '';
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
		<h2>Environment</h2>
	</header>
	<p class="studio-hint">
		Applies to the whole stage. Tour keys and stop overrides take effect only in the tour.
	</p>
	<div class="studio-group">
		<h3>Stage</h3>
		<label class="studio-field">
			<span>Background colour</span>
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
			/> Show metre grid</label
		>
		<label class="studio-check"
			><input
				type="checkbox"
				checked={environment.ground}
				onchange={(event) => onupdate({ ground: event.currentTarget.checked })}
			/> Show ground plane</label
		>
		<p class="studio-hint">
			Grid and plane mark Y = 0 for layout. They do not change the model mesh.
		</p>
	</div>
	<details class="studio-group" open>
		<summary>Lighting and exposure</summary>
		{#each scalars.slice(0, 5) as control (control.key)}
			{@render scalar(control)}
		{/each}
	</details>
	<details class="studio-group">
		<summary>North, location and time</summary>
		{@render scalar(scalars[5])}
		<p class="studio-hint">
			These are simulation settings, not claims about the object’s origin. This stage does not
			contact a map service.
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
			/> Use a location for simulated sunlight</label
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
			/> Use simulated sun on meshes</label
		>
		{#if sun.enabled}
			<p class="studio-hint">
				{environment.location
					? 'Sun direction replaces the manual key angles.'
					: 'Set coordinates to activate the sun. Until then, the manual light applies.'}
			</p>
			<label class="studio-field"
				><span>Date</span><input
					type="date"
					min="0001-01-01"
					max="9999-12-31"
					{@attach fields.string(
						() => sun.date,
						(date, input) => onupdate({ sun: { ...sun, date } }, input)
					)}
				/></label
			>
			<label class="studio-field"
				><span>Time (UTC)</span><input
					type="time"
					{@attach fields.string(
						() => clock,
						(value, input) => {
							const [hours, minutes] = value.split(':').map(Number);
							onupdate({ sun: { ...sun, minutesUTC: hours * 60 + minutes } }, input);
						}
					)}
				/></label
			>
		{/if}
	</details>
	<details class="studio-group">
		<summary>Scene soundtrack</summary>
		<p class="studio-hint">
			A baseline sound bed, separate from timed narration. No recording connects until the reader
			enables audio.
		</p>
		<form onsubmit={setAudio} class="studio-form">
			<label class="studio-field"
				><span>Audio URL</span>
				<input
					type="url"
					name="url"
					required
					maxlength="2048"
					value={environment.soundtrack?.url ?? ''}
				/>
			</label>
			<label class="studio-field"
				><span>Transcript or sound description</span>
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
				><span>Volume (%)</span>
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
		<span>{control.name}</span>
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
