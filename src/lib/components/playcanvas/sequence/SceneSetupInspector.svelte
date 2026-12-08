<script lang="ts">
	import Cube from '~icons/ph/cube';
	import Ground from '~icons/ph/arrow-line-down';
	import Reset from '~icons/ph/arrow-counter-clockwise';
	import Eye from '~icons/ph/eye';
	import EyeSlash from '~icons/ph/eye-slash';
	import Ruler from '~icons/ph/ruler';
	import Info from '~icons/ph/info';
	import Caret from '~icons/ph/caret-right';
	import Trash from '~icons/ph/trash';
	import {
		defaultSequenceTransform,
		type SequenceInstance,
		type SequencePoint
	} from './sequence-model';
	import type { StageAssetInfo, StageMeasurement } from './stage-types';

	let {
		instance,
		info,
		measurement,
		measuring,
		credit,
		onupdate,
		onground,
		onmeasure,
		oncalibrate,
		onremove
	}: {
		instance: SequenceInstance;
		info?: StageAssetInfo | null;
		measurement?: StageMeasurement | null;
		measuring: boolean;
		credit?: string;
		onupdate: (patch: Partial<SequenceInstance>) => void;
		onground: () => void;
		onmeasure: () => void;
		oncalibrate: (metres: number) => void;
		onremove: () => void;
	} = $props();

	let known = $state<number | undefined>();
	const number = new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 4 });
	const units = { unknown: 1, metres: 1, centimetres: 0.01, millimetres: 0.001 } as const;
	const factor = $derived(
		measurement && known && known > 0 && measurement.worldDistanceMetres > 0
			? (instance.metresPerUnit * known) / measurement.worldDistanceMetres
			: null
	);
	const valid = $derived(
		factor !== null && Number.isFinite(factor) && factor >= 1e-6 && factor <= 10000
	);
	const groups = [
		{ key: 'position', name: 'Position', unit: 'm', min: -1e9, max: 1e9 },
		{ key: 'rotation', name: 'Rotation', unit: '°', min: -36000, max: 36000 },
		{ key: 'scale', name: 'Scale', unit: '×', min: 0.000001, max: 10000 }
	] as const;
	const compact = (value: number) => String(Number(value.toPrecision(4)));
	function editNumber(event: FocusEvent, value: number) {
		(event.currentTarget as HTMLInputElement).value = String(value);
	}
	function displayNumber(event: FocusEvent) {
		const input = event.currentTarget as HTMLInputElement;
		if (Number.isFinite(input.valueAsNumber)) input.value = compact(input.valueAsNumber);
	}
	function updateAxis(key: (typeof groups)[number]['key'], index: number, event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const value = input.valueAsNumber;
		const group = groups.find((entry) => entry.key === key)!;
		if (!Number.isFinite(value) || value < group.min || value > group.max) {
			input.value = String(instance.baseline[key][index]);
			return;
		}
		const next = [...instance.baseline[key]] as SequencePoint;
		next[index] = value;
		onupdate({ baseline: { ...instance.baseline, [key]: next } });
	}
</script>

<section id="scene-setup-inspector">
	<header class="instance-head">
		<span class="instance-icon"><Cube aria-hidden="true" /></span>
		<div class="instance-title">
			<h2>Model instance</h2>
			<input
				class="instance-name"
				aria-label="Instance name"
				value={instance.label}
				maxlength="200"
				onchange={(event) => {
					const name = event.currentTarget.value.trim();
					if (name) onupdate({ label: name });
					event.currentTarget.value = name || instance.label;
				}}
			/>
		</div>
	</header>

	<div class="property-section">
		<div class="property-heading">
			<h3>Transform</h3>
			<div class="studio-actions">
				<button
					type="button"
					class="icon-action"
					disabled={!info}
					aria-label="Set on ground"
					title="Set on ground"
					onclick={onground}><Ground aria-hidden="true" /></button
				>
				<button
					type="button"
					class="icon-action"
					aria-label="Reset pose"
					title="Reset pose"
					onclick={() => {
						const { position, rotation, scale } = defaultSequenceTransform();
						onupdate({ baseline: { ...instance.baseline, position, rotation, scale } });
					}}><Reset aria-hidden="true" /></button
				>
			</div>
		</div>
		{#each groups as group (group.key)}
			<fieldset class="axis-fields">
				<legend>{group.name}<span>{group.unit}</span></legend>
				<div class="axis-grid">
					{#each ['X', 'Y', 'Z'] as axis, index (axis)}
						<label class="number-field">
							<span aria-hidden="true">{axis}</span>
							<input
								type="number"
								aria-label={`${group.name} ${axis} (${group.unit})`}
								min={group.min}
								max={group.max}
								step="any"
								value={compact(instance.baseline[group.key][index])}
								onfocus={(event) => editNumber(event, instance.baseline[group.key][index])}
								onblur={displayNumber}
								onchange={(event) => updateAxis(group.key, index, event)}
							/>
						</label>
					{/each}
				</div>
			</fieldset>
		{/each}
		<p class="studio-hint">Timeline keys can override this starting pose.</p>
	</div>

	<div class="property-section">
		<h3>Appearance</h3>
		<div class="appear">
			<label class="opacity-field">
				<span>Opacity</span>
				<span class="number-field">
					<span aria-hidden="true">%</span>
					<input
						type="number"
						aria-label="Opacity (%)"
						min="0"
						max="100"
						step="any"
						value={compact(instance.baseline.opacity * 100)}
						onfocus={(event) => editNumber(event, instance.baseline.opacity * 100)}
						onblur={displayNumber}
						onchange={(event) => {
							const n = event.currentTarget.valueAsNumber;
							if (Number.isFinite(n) && n >= 0 && n <= 100)
								onupdate({ baseline: { ...instance.baseline, opacity: n / 100 } });
							else event.currentTarget.value = String(instance.baseline.opacity * 100);
						}}
					/>
				</span>
			</label>
			<button
				type="button"
				class="visibility"
				aria-label="Instance visibility"
				aria-pressed={instance.baseline.visible}
				onclick={() =>
					onupdate({ baseline: { ...instance.baseline, visible: !instance.baseline.visible } })}
			>
				{#if instance.baseline.visible}<Eye aria-hidden="true" /> Visible{:else}<EyeSlash
						aria-hidden="true"
					/> Hidden{/if}
			</button>
		</div>
	</div>

	<div class="property-section">
		<div class="property-heading">
			<h3>Dimensions</h3>
			<span class="size-status" class:verified={instance.calibrated}>
				{instance.calibrated
					? 'Calibrated'
					: instance.sourceUnits && instance.sourceUnits !== 'unknown'
						? 'Declared units'
						: 'Scene units'}
			</span>
		</div>
		{#if info}
			<dl class="dimensions">
				{#each ['Width', 'Height', 'Depth'] as label, i (label)}
					<div>
						<dt>{label}</dt>
						<dd>{number.format(info.dimensionsMetres[i])} <span>m</span></dd>
					</div>
				{/each}
			</dl>
		{:else}<p class="studio-hint">Dimensions appear when geometry loads.</p>{/if}
		<p class="studio-hint">
			{instance.calibrated
				? 'Calibrated from a supplied reference distance.'
				: instance.sourceUnits && instance.sourceUnits !== 'unknown'
					? 'Uses declared units, not an independent measurement.'
					: 'Source units are unknown. Shown in scene metres only, not a physical measurement.'}
			Dimensions exclude the instance’s pose rotation.
		</p>
		<details class="property-detail">
			<summary
				><Ruler aria-hidden="true" /><span>Units and calibration</span><Caret
					aria-hidden="true"
				/></summary
			>
			<div class="detail-body">
				<label class="studio-field"
					><span>Declared source units</span>
					<select
						value={instance.sourceUnits ?? 'unknown'}
						onchange={(event) => {
							const sourceUnits = event.currentTarget.value as keyof typeof units;
							onupdate({ sourceUnits, metresPerUnit: units[sourceUnits], calibrated: false });
						}}
					>
						<option value="unknown">Unknown</option>
						<option value="metres">Metres (m)</option>
						<option value="centimetres">Centimetres (cm)</option>
						<option value="millimetres">Millimetres (mm)</option>
					</select>
				</label>
				<p class="studio-hint">
					Calibrate with two points on a feature of known length. This changes the instance’s metre
					conversion, not the source file.
				</p>
				<button
					class="studio-button"
					disabled={!info || !instance.baseline.visible}
					onclick={() => {
						known = undefined;
						onmeasure();
					}}>{measuring ? 'Cancel picking' : measurement ? 'Pick again' : 'Pick two points'}</button
				>
				{#if measurement}
					<p class="studio-hint">
						Picked distance: {number.format(measurement.worldDistanceMetres)} scene m.
					</p>
					<label class="studio-field"
						><span>Known distance (m)</span>
						<input type="number" min="0.00000001" step="any" bind:value={known} />
					</label>
					<button
						class="studio-button btn-primary"
						disabled={!valid}
						onclick={() => {
							if (valid && factor !== null) oncalibrate(factor);
						}}>Confirm calibration</button
					>
				{/if}
				{#if instance.calibrated}
					<button
						class="studio-button"
						onclick={() =>
							onupdate({
								calibrated: false,
								metresPerUnit: units[instance.sourceUnits ?? 'unknown']
							})}>Reset calibration</button
					>
				{/if}
			</div>
		</details>
		{#if credit}
			<details class="property-detail">
				<summary
					><Info aria-hidden="true" /><span>Asset credit and source</span><Caret
						aria-hidden="true"
					/></summary
				>
				<div class="detail-body"><p class="studio-hint">{credit}</p></div>
			</details>
		{/if}
	</div>
	<footer class="property-section">
		<button type="button" class="remove-action" onclick={onremove}
			><Trash aria-hidden="true" /> Remove instance</button
		>
	</footer>
</section>

<style>
	#scene-setup-inspector {
		min-width: 0;
	}
	.instance-head,
	.property-section {
		padding: 0.75rem;
	}
	.instance-head {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 0.625rem;
		background: var(--studio-raised);
	}
	.instance-icon {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 0.375rem;
		border: 1px solid #446252;
		background: #2a3a31;
		color: var(--studio-accent);
	}
	#scene-setup-inspector .instance-title h2 {
		font: 0.625rem var(--studio-mono);
		color: var(--studio-muted);
		letter-spacing: 0.1em;
		text-transform: uppercase;
		padding-inline-start: 0.375rem;
	}
	#scene-setup-inspector .instance-name {
		width: 100%;
		min-height: 1.75rem;
		padding: 0.125rem 0.375rem;
		border: 1px solid transparent;
		border-radius: 0.25rem;
		background: transparent;
		font-size: 1rem;
		font-weight: 650;
		text-overflow: ellipsis;
	}
	#scene-setup-inspector .instance-name:hover {
		background: var(--studio-inset);
		border-color: var(--studio-border);
	}
	.property-section {
		display: grid;
		gap: 0.5rem;
		border-top: 1px solid var(--studio-border);
	}
	.property-heading {
		display: flex;
		min-height: 1.5rem;
		gap: 0.5rem;
		align-items: center;
		justify-content: space-between;
	}
	.icon-action,
	.remove-action,
	.visibility {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 1.75rem;
		gap: 0.375rem;
		border: 1px solid transparent;
		border-radius: 0.25rem;
		color: var(--studio-muted);
		cursor: pointer;
	}
	.icon-action {
		min-width: 1.75rem;
	}
	.icon-action:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.icon-action:hover:not(:disabled),
	.remove-action:hover,
	.property-detail summary:hover {
		background: var(--studio-raised);
		color: inherit;
	}
	.instance-icon :global(svg),
	.icon-action :global(svg),
	.property-detail :global(svg),
	.remove-action :global(svg),
	.visibility :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
		flex: none;
	}
	.axis-fields {
		min-inline-size: 0;
	}
	.axis-fields legend {
		display: flex;
		gap: 0.375rem;
		margin-block-end: 0.25rem;
		line-height: 1;
		font-size: 0.75rem;
		color: var(--studio-muted);
	}
	.axis-fields legend span {
		color: #a4a4a4;
		font-family: var(--studio-mono);
	}
	.axis-grid {
		display: grid;
		gap: 0.25rem;
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.number-field {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		align-items: stretch;
		min-width: 0;
		min-height: 1.875rem;
		border: 1px solid #505050;
		border-radius: 0.375rem;
		background: var(--studio-inset);
		color: var(--studio-muted);
	}
	.number-field > span {
		display: grid;
		place-items: center;
		padding-inline: 0.3125rem;
		background: #252525;
		border-inline-end: 1px solid var(--studio-border);
		border-radius: 0.3125rem 0 0 0.3125rem;
		font: 0.6875rem var(--studio-mono);
	}
	#scene-setup-inspector .number-field input {
		appearance: textfield;
		min-width: 0;
		width: 100%;
		padding: 0.125rem 0.25rem;
		border: 0;
		background: transparent;
		color: #eeeeee;
		text-align: end;
		font: 0.75rem var(--studio-mono);
	}
	.number-field input::-webkit-inner-spin-button,
	.number-field input::-webkit-outer-spin-button {
		appearance: none;
		margin: 0;
	}
	#scene-setup-inspector .number-field input:focus-visible {
		outline-offset: -2px;
	}
	.appear {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.375rem 0.75rem;
	}
	.opacity-field {
		display: flex;
		flex: 1;
		gap: 0.375rem;
		align-items: center;
		font-size: 0.75rem;
		color: var(--studio-muted);
	}
	.opacity-field .number-field {
		width: 4.5rem;
		margin-inline-start: auto;
	}
	.visibility {
		padding-inline: 0.5rem;
		border-color: var(--studio-border);
		background: var(--studio-raised);
	}
	.visibility[aria-pressed='true'] {
		color: var(--studio-accent);
	}
	.visibility:hover {
		border-color: var(--studio-muted);
	}
	.size-status {
		font-size: 0.6875rem;
		color: var(--studio-muted);
		text-align: end;
	}
	.size-status.verified {
		color: var(--studio-accent);
	}
	.dimensions {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 3.25rem), 1fr));
		border: 1px solid var(--studio-border);
		border-radius: 0.375rem;
		background: var(--studio-inset);
	}
	.dimensions div {
		padding: 0.375rem;
	}
	.dimensions div + div {
		border-inline-start: 1px solid var(--studio-border);
	}
	.dimensions dt {
		color: var(--studio-muted);
		font-size: 0.6875rem;
	}
	.dimensions dd {
		font: 0.8125rem var(--studio-mono);
		overflow-wrap: anywhere;
	}
	.dimensions dd span {
		color: var(--studio-muted);
	}
	.property-detail summary {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-inline: 0.375rem;
		min-height: 1.875rem;
		border-radius: 0.25rem;
		list-style: none;
		color: var(--studio-muted);
		font-size: 0.75rem;
	}
	.property-detail summary::-webkit-details-marker {
		display: none;
	}
	.property-detail summary :global(svg:last-child) {
		margin-inline-start: auto;
		width: 0.625rem;
	}
	.property-detail[open] summary :global(svg:last-child) {
		rotate: 90deg;
	}
	.detail-body {
		display: grid;
		gap: 0.5rem;
		padding: 0.375rem;
	}
	.detail-body button {
		justify-self: start;
	}
	.remove-action {
		justify-self: start;
		padding-inline: 0.375rem;
	}
	.remove-action:hover {
		color: var(--studio-error);
	}
	@media (pointer: coarse) {
		.icon-action,
		.remove-action,
		.visibility,
		.property-detail summary,
		.number-field,
		#scene-setup-inspector .instance-name {
			min-height: 2.75rem;
		}
		.icon-action {
			min-width: 2.75rem;
		}
		#scene-setup-inspector .number-field input,
		#scene-setup-inspector .instance-name {
			font-size: 1rem;
		}
	}
</style>
