<script lang="ts">
	import { untrack } from 'svelte';
	import {
		solarPosition,
		solarTime,
		validCoordinates,
		validSolarDate,
		type SunSettings
	} from './solar';

	let {
		latitude,
		longitude,
		sun,
		onchange
	}: {
		latitude: number | null;
		longitude: number | null;
		sun: SunSettings | null;
		onchange: (value: SunSettings) => void;
	} = $props();
	const uid = $props.id();
	const defaultDate = new Date().toISOString().slice(0, 10);
	let playing = $state(false);
	let dateTouched = $state(false);
	const enabled = $derived(sun?.enabled ?? false);
	const date = $derived(sun?.date ?? defaultDate);
	const minutes = $derived(sun?.minutesUTC ?? 720);
	const coordinatesValid = $derived(validCoordinates(latitude, longitude));
	const dateValid = $derived(validSolarDate(date));
	const position = $derived(solarPosition(latitude, longitude, date, minutes));
	const bearing = $derived(((position?.azimuth ?? 0) * Math.PI) / 180);
	const above = $derived((position?.elevation ?? -90) > 0);
	const description = $derived(
		position
			? `Sun ${above ? 'above' : 'below'} the geometric horizon. Elevation ${position.elevation.toFixed(1)} degrees. ${position.azimuth === null ? 'Azimuth undefined at zenith or nadir.' : `Azimuth ${position.azimuth.toFixed(1)} degrees clockwise from north.`}`
			: 'Set valid coordinates, date and UTC time to show the sun.'
	);

	function update(change: Partial<SunSettings>) {
		onchange({ enabled, date, minutesUTC: minutes, ...change });
	}

	$effect(() => {
		if (!playing || !enabled || !position) {
			playing = false;
			return;
		}
		const pauseWhenHidden = () => {
			if (document.hidden) playing = false;
		};
		document.addEventListener('visibilitychange', pauseWhenHidden);
		const timer = setInterval(() => {
			untrack(() => update({ minutesUTC: (minutes + 15) % 1440 }));
		}, 250);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', pauseWhenHidden);
		};
	});
</script>

<div id="sun-inspector" class="space-y-4">
	<label for={`${uid}-enabled`} class="flex items-center gap-2 text-sm font-semibold">
		<input
			id={`${uid}-enabled`}
			type="checkbox"
			class="checkbox checkbox-sm"
			checked={enabled}
			disabled={!coordinatesValid && !enabled}
			onchange={(event) => update({ enabled: event.currentTarget.checked })}
		/>
		Preview the sun
	</label>
	{#if !coordinatesValid}
		<p class="text-sm text-base-content/70">
			Set a latitude from −90° to 90° and a longitude from −180° to 180° in the location inspector.
			No location is assumed.
		</p>
	{/if}
	<fieldset disabled={!enabled || !coordinatesValid} class="space-y-3">
		<legend class="sr-only">Sun date and UTC time</legend>
		<div class="space-y-1">
			<label for={`${uid}-date`} class="block text-sm font-semibold">Calendar date · UTC</label>
			<input
				id={`${uid}-date`}
				type="date"
				class="input-bordered input w-full"
				value={date}
				required
				min="0001-01-01"
				max="9999-12-31"
				aria-invalid={dateTouched && !dateValid}
				aria-describedby={dateTouched && !dateValid ? `${uid}-date-error` : undefined}
				onblur={() => {
					dateTouched = true;
				}}
				onchange={(event) => {
					dateTouched = true;
					playing = false;
					update({ date: event.currentTarget.value });
				}}
			/>
			{#if dateTouched && !dateValid}
				<p id={`${uid}-date-error`} class="text-sm text-error">Choose a valid calendar date.</p>
			{/if}
		</div>
		<div class="space-y-1">
			<label for={`${uid}-time`} class="block text-sm font-semibold"
				>Time · {solarTime(minutes)}</label
			>
			<input
				id={`${uid}-time`}
				type="range"
				min="0"
				max="1439"
				step="1"
				class="range w-full range-sm"
				value={minutes}
				aria-valuetext={solarTime(minutes)}
				oninput={(event) => {
					playing = false;
					update({ minutesUTC: Number(event.currentTarget.value) });
				}}
			/>
			<div class="flex justify-between text-xs text-base-content/70">
				<span>00:00</span><span>12:00</span><span>23:59 UTC</span>
			</div>
		</div>
		<div class="flex flex-wrap gap-2">
			{#each [0, 360, 720, 1080] as minute}
				<button
					type="button"
					class="btn btn-outline btn-xs"
					onclick={() => {
						playing = false;
						update({ minutesUTC: minute });
					}}>{solarTime(minute)}</button
				>
			{/each}
			<button
				type="button"
				class="btn btn-outline btn-sm"
				aria-pressed={playing}
				disabled={!position}
				onclick={() => {
					playing = !playing;
				}}>{playing ? 'Pause time' : 'Play time'}</button
			>
		</div>
		<p class="text-xs text-base-content/70">
			Playback loops this UTC day, advancing 15 minutes per step. UTC presets are clock times, not
			predicted dawn or dusk.
		</p>
	</fieldset>
	{#if position}
		<svg
			viewBox="0 0 320 180"
			class="block w-full text-base-content"
			role="img"
			aria-label={description}
		>
			<circle cx="85" cy="85" r="56" fill="none" stroke="currentColor" opacity=".3" />
			<path d="M85 29V141M29 85H141" stroke="currentColor" opacity=".2" />
			<g fill="currentColor" font-size="12" text-anchor="middle">
				<text x="85" y="19">N</text><text x="85" y="159">S</text>
				<text x="15" y="89">W</text><text x="155" y="89">E</text>
			</g>
			{#if position.azimuth !== null}
				<path
					d={`M85 85L${85 + Math.sin(bearing) * 50} ${85 - Math.cos(bearing) * 50}`}
					stroke="currentColor"
					stroke-dasharray={above ? undefined : '4 3'}
				/>
				<circle
					cx={85 + Math.sin(bearing) * 50}
					cy={85 - Math.cos(bearing) * 50}
					r="7"
					fill={above ? 'currentColor' : 'none'}
					stroke="currentColor"
				/>
			{/if}
			<path d="M185 100H310" stroke="currentColor" opacity=".5" />
			<path d="M247 30V163" stroke="currentColor" opacity=".2" />
			<circle
				cx="247"
				cy={100 - position.elevation * 0.65}
				r="7"
				fill={above ? 'currentColor' : 'none'}
				stroke="currentColor"
			/>
			<g fill="currentColor" font-size="12" text-anchor="middle">
				<text x="247" y="20">Above horizon</text>
				<text x="247" y="177">Below horizon</text>
				<text x="190" y="94">0°</text>
			</g>
		</svg>
		<p class="text-sm">{description}</p>
		<p class="text-xs text-base-content/70">
			The horizon is geometric. At high latitudes the sun may stay above or below it all day; no
			sunrise is invented.
		</p>
	{/if}
	<p class="text-xs text-base-content/70">
		Approximate exploratory preview, not a survey or a prediction of shadows on real terrain.
		<a
			class="link"
			href="https://gml.noaa.gov/grad/solcalc/solareqns.PDF"
			target="_blank"
			rel="noreferrer">NOAA solar equations</a
		>; no atmospheric refraction or local obstructions. Meshes use directional light. Splats retain
		baked lighting.
	</p>
	<p class="text-xs text-base-content/70">
		Scene convention: +Y up, +X east and −Z north at heading 0°. Location heading is the clockwise
		true bearing of −Z. The asset itself is not rotated.
	</p>
</div>
