<script lang="ts">
	import { studioFields } from '../studio-fields.svelte';
	import {
		readSvxTransition,
		SVX_CURVES,
		type SvxCurve,
		type SvxTransition
	} from '../svx-transition';

	let {
		transition,
		onchange
	}: {
		transition?: SvxTransition;
		onchange: (transition: SvxTransition | undefined, input?: HTMLInputElement) => boolean;
	} = $props();
	const fields = studioFields();

	function name(curve: SvxCurve) {
		return curve.replace(/(?!^)([A-Z])/g, ' $1');
	}
</script>

<fieldset id="tour-transition-editor" class="studio-group">
	<legend class="text-sm">Transition into the step</legend>
	<label class="studio-field">
		<span>Easing</span>
		<select
			value={transition?.curve ?? ''}
			onchange={(event) => {
				const curve = SVX_CURVES.find((curve) => curve === event.currentTarget.value);
				const next = curve ? readSvxTransition({ ...transition, curve }) : undefined;
				if (!onchange(next)) event.currentTarget.value = transition?.curve ?? '';
			}}
		>
			<option value="">Recall without a transition</option>
			{#each SVX_CURVES as curve (curve)}
				<option value={curve}>{name(curve)}</option>
			{/each}
		</select>
	</label>
	{#if transition}
		<label class="studio-field">
			<span>Duration (seconds)</span>
			<input
				type="number"
				min="0"
				step="any"
				{@attach fields.number(
					() => transition?.duration ?? 0,
					(duration, input) => onchange(readSvxTransition({ ...transition, duration }), input),
					{ rate: 0.02 }
				)}
			/>
		</label>
		<label class="studio-field">
			<span>Switch reading at (%)</span>
			<input
				type="number"
				min="0"
				max="100"
				step="any"
				{@attach fields.number(
					() => (transition?.threshold ?? 0) * 100,
					(percent, input) =>
						onchange(readSvxTransition({ ...transition, threshold: percent / 100 }), input),
					{ rate: 0.25 }
				)}
			/>
		</label>
		<p class="studio-hint">Movement takes this long. The reader still chooses when to advance.</p>
	{/if}
</fieldset>
