<script lang="ts">
	import { isArScale, SVX_INTERFACE_FIELDS, type SequencePresentation } from './presentation';

	let {
		presentation,
		onupdate
	}: {
		presentation?: SequencePresentation;
		onupdate: (next: SequencePresentation) => void;
	} = $props();

	const uid = $props.id();
	const labels = {
		visible: 'Show reader interface initially',
		logo: 'Show viewer logo',
		menu: 'Show viewer menu',
		tools: 'Show tools in the viewer menu'
	};
	let scaleError = $state(false);
</script>

<section id="svx-presentation-inspector" class="studio-group">
	<h3>Reader presentation</h3>
	<fieldset class="grid gap-2">
		<legend>Viewer interface</legend>
		<p class="studio-hint">
			These settings affect the reader’s viewer controls, not the Studio workspace.
		</p>
		{#each SVX_INTERFACE_FIELDS as field (field)}
			<label class="flex min-h-6 items-center gap-2">
				<input
					type="checkbox"
					checked={presentation?.interface?.[field] ?? true}
					onchange={(event) =>
						onupdate({
							...presentation,
							interface: { ...presentation?.interface, [field]: event.currentTarget.checked }
						})}
				/>
				{labels[field]}
			</label>
		{/each}
	</fieldset>

	<fieldset class="grid gap-2" aria-describedby={`${uid}-ar-note`}>
		<legend>Augmented reality</legend>
		<p id={`${uid}-ar-note`} class="studio-hint">
			Voyager uses these settings for placement in WebXR. Studio retains them for editing but
			does not launch AR or apply them to the 3D reader, measurements or model units.
		</p>
		<label class="grid gap-1">
			Initial AR scale (×)
			<input
				class="input input-sm w-full"
				type="number"
				step="any"
				required
				value={presentation?.ar?.scale ?? 1}
				aria-invalid={scaleError || undefined}
				aria-describedby={scaleError ? `${uid}-scale-error` : undefined}
				onchange={(event) => {
					const scale = event.currentTarget.valueAsNumber;
					scaleError = !isArScale(scale);
					if (isArScale(scale))
						onupdate({ ...presentation, ar: { ...presentation?.ar, scale } });
				}}
			/>
		</label>
		<p id={`${uid}-scale-error`} class="studio-hint" role="status">
			{scaleError ? 'Enter a scale greater than zero. The saved setting has not changed.' : ''}
		</p>
		<label class="grid gap-1">
			Placement surface
			<select
				class="select select-sm w-full"
				value={presentation?.ar?.wallMount ? 'wall' : 'floor'}
				onchange={(event) =>
					onupdate({
						...presentation,
						ar: { ...presentation?.ar, wallMount: event.currentTarget.value === 'wall' }
					})}
			>
				<option value="floor">Floor or table</option>
				<option value="wall">Wall</option>
			</select>
		</label>
	</fieldset>
</section>
