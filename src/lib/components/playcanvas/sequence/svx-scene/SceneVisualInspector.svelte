<script lang="ts">
	import Aperture from '~icons/ph/aperture';
	import Camera from '~icons/ph/camera';
	import Cube from '~icons/ph/cube';
	import Globe from '~icons/ph/globe';
	import Grid from '~icons/ph/grid-four';
	import Image from '~icons/ph/image';
	import Lightbulb from '~icons/ph/lightbulb';
	import Palette from '~icons/ph/palette';
	import Ruler from '~icons/ph/ruler';
	import Scissors from '~icons/ph/scissors';
	import Stack from '~icons/ph/stack';
	import Sun from '~icons/ph/sun';
	import { scrubDraft, studioFields } from '../studio-fields.svelte';
	import {
		validateSequenceVisual,
		type SequenceVisual,
		type SequenceVisualMaterial
	} from '../svx-visual';
	import type { SequencePoint } from '../sequence-model';
	import type { SequenceLight } from './lights';

	let {
		visual,
		instances = [],
		onchange,
		onlivechange
	}: {
		visual?: SequenceVisual;
		instances?: readonly {
			id: string;
			label: string;
			kind?: 'mesh' | 'splat';
			asset?: { id: string };
		}[];
		onchange: (visual: SequenceVisual | undefined) => void;
		onlivechange?: (input: HTMLInputElement, value: SequenceVisual) => void;
	} = $props();
	const fields = studioFields();
	const ibl = $derived<NonNullable<SequenceVisual['ibl']>>(
		visual?.ibl ?? { index: 0, enabled: false, intensity: 1, rotation: [0, 0, 0] }
	);
	const axes = ['X', 'Y', 'Z'] as const;
	const shaderModes = ['default', 'clay', 'xray', 'normals', 'wireframe'] as const;
	const shaderNames = ['Textured', 'Clay', 'X ray', 'Normals', 'Wireframe'];
	const pitchBounds = [
		['minPitch', 'Minimum pitch'],
		['maxPitch', 'Maximum pitch'],
		['minYaw', 'Minimum yaw'],
		['maxYaw', 'Maximum yaw'],
		['minDistance', 'Minimum zoom distance'],
		['maxDistance', 'Maximum zoom distance']
	] as const;
	let error = $state('');
	const modelName = (id: string) => instances.find((instance) => instance.id === id)?.label ?? id;
	const modelKind = (id: string) => instances.find((instance) => instance.id === id)?.kind;

	function edit<K extends keyof SequenceVisual>(
		key: K,
		value: SequenceVisual[K],
		live?: HTMLInputElement
	) {
		let next: SequenceVisual;
		try {
			next = validateSequenceVisual({ ...visual, [key]: value });
		} catch (reason) {
			if (!live) error = reason instanceof Error ? reason.message : 'These settings are invalid.';
			live?.setCustomValidity('This value conflicts with the current settings.');
			return;
		}
		error = '';
		if (live && onlivechange) onlivechange(live, next);
		else onchange(next);
	}

	function lamp(id: number, patch: Partial<SequenceLight>, live?: HTMLInputElement) {
		edit(
			'lights',
			visual?.lights?.map((light) =>
				light.id === id ? ({ ...light, ...patch } as SequenceLight) : light
			),
			live
		);
	}

	function patchMaterial(
		id: string,
		patch: Partial<SequenceVisualMaterial>,
		live?: HTMLInputElement
	) {
		edit(
			'materials',
			{ ...visual?.materials, [id]: { ...visual?.materials?.[id], ...patch } },
			live
		);
	}

	const replaceAxis = (point: SequencePoint, axis: number, n: number): SequencePoint =>
		point.map((component, i) => (axis === i ? n : component)) as SequencePoint;

	function numberChanged(input: HTMLInputElement, setter: (n: number) => void) {
		if (input.validity.valid && input.value && Number.isFinite(input.valueAsNumber))
			setter(input.valueAsNumber);
	}
</script>

<section id="scene-visual-inspector" class="studio-panel">
	<h3 class="studio-glyph-title"><Cube aria-hidden="true" /> Scene rendering</h3>
	<p class="studio-hint">
		These settings affect the native stage. Camera framing, background colour, floor and grid
		visibility remain in the main scene controls.
	</p>
	{#if error}<p class="studio-error" role="status">{error}</p>{/if}
	<details class="studio-group">
		<summary class="studio-glyph-summary"><Image aria-hidden="true" /><span>Backdrop and shading</span></summary>
		<label class="studio-field">
			<span class="studio-glyph-label"><Image aria-hidden="true" /> Backdrop style</span>
			<select
				value={visual?.backdrop?.style ?? 'solid'}
				onchange={(event) => {
					const style = event.currentTarget.value as NonNullable<
						SequenceVisual['backdrop']
					>['style'];
					edit('backdrop', { style, edge: visual?.backdrop?.edge ?? '#1a1c24' });
				}}
			>
				<option value="solid">Solid</option>
				<option value="linear">Vertical gradient</option>
				<option value="radial">Radial gradient</option>
			</select>
		</label>
		{#if visual?.backdrop && visual.backdrop.style !== 'solid'}
			<label class="studio-field">
				<span class="studio-glyph-label"><Palette aria-hidden="true" /> Gradient end colour</span>
				<input
					type="color"
					value={visual.backdrop.edge}
					onchange={(event) =>
						visual?.backdrop &&
						edit('backdrop', { ...visual.backdrop, edge: event.currentTarget.value })}
				/>
			</label>
		{/if}
		<label class="studio-check">
			<input
				type="checkbox"
				checked={visual?.toneMapping ?? true}
				onchange={(event) => edit('toneMapping', event.currentTarget.checked)}
			/>
			<span class="studio-glyph-label"><Aperture aria-hidden="true" /> Filmic tone mapping</span>
		</label>
		<label class="studio-field">
			<span class="studio-glyph-label"><Cube aria-hidden="true" /> Mesh shading</span>
			<select
				value={visual?.shader ?? 'default'}
				onchange={(event) =>
					edit(
						'shader',
						shaderModes.find((mode) => mode === event.currentTarget.value)
					)}
			>
				{#each shaderModes as mode, i}<option value={mode}>{shaderNames[i]}</option>{/each}
			</select>
		</label>
		{#if visual?.gridColour}
			<label class="studio-field">
				<span class="studio-glyph-label"><Grid aria-hidden="true" /> Grid colour</span>
				<input
					type="color"
					value={visual.gridColour}
					onchange={(event) => edit('gridColour', event.currentTarget.value)}
				/>
			</label>
			{@render numeric(
				'Grid opacity',
				() => visual?.gridOpacity ?? 1,
				(n, input) => edit('gridOpacity', n, input),
				0,
				1,
				0.01
			)}
		{/if}
	</details>
		<details class="studio-group">
			<summary class="studio-glyph-summary"><Globe aria-hidden="true" /><span>Environment lights (HDR)</span></summary>
			<p class="studio-hint">
				The selected map lights and reflects in meshes. It does not replace the backdrop or relight
				splats.
			</p>
			<label class="studio-check">
				<input
					type="checkbox"
					checked={ibl.enabled}
					onchange={(event) =>
						edit('ibl', { ...ibl, enabled: event.currentTarget.checked })}
				/>
				Enable environment lighting
			</label>
			{#if ibl.enabled}
				<label class="studio-field">
					<span class="studio-glyph-label"><Image aria-hidden="true" /> Built in reflection map</span>
					<select
						value={ibl.index}
						onchange={(event) =>
							edit('ibl', {
								...ibl,
								index: Number(event.currentTarget.value) as 0 | 1 | 2
							})}
					>
						<option value={0}>Small studio</option>
						<option value={1}>Capture tent</option>
						<option value={2}>Spruit sunrise</option>
					</select>
				</label>
				{#if ibl.legacyMappedMeshesOnly !== undefined}<label class="studio-check">
					<input
						type="checkbox"
						checked={ibl.legacyMappedMeshesOnly}
						onchange={(event) =>
							edit('ibl', { ...ibl, legacyMappedMeshesOnly: event.currentTarget.checked })}
					/>
					Only use when loaded meshes have roughness or metalness textures
				</label>{/if}
				{@render numeric(
					'Environment intensity',
					() => ibl.intensity,
					(n, input) => edit('ibl', { ...ibl, intensity: n }, input),
					0,
					100,
					0.02,
					Lightbulb
				)}
				{#each axes as axis, i}
					{@render numeric(
						`Environment rotation ${axis} (°)`,
						() => ibl.rotation[i],
						(n, input) =>
							edit(
								'ibl',
								{ ...ibl, rotation: replaceAxis(ibl.rotation, i, n) },
								input
							),
						-360,
						360,
						0.1
					)}
				{/each}
			{/if}
		</details>
	{#if visual?.floor}
		<details class="studio-group">
			<summary class="studio-glyph-summary"><Stack aria-hidden="true" /><span>Floor surface</span></summary>
			<label class="studio-check">
				<input
					type="checkbox"
					checked={visual.floor.autoSize}
					onchange={(event) =>
						visual?.floor &&
						edit('floor', { ...visual.floor, autoSize: event.currentTarget.checked })}
				/>
				Size and position from visible models
			</label>
			{#if !visual.floor.autoSize}
				{@render numeric(
					'Floor radius (m)',
					() => visual!.floor!.radius,
					(n, input) => edit('floor', { ...visual!.floor!, radius: n }, input),
					0.000001,
					1e9,
					0.01
				)}
				{#each axes as axis, i}
					{@render numeric(
						`Floor ${axis} (m)`,
						() => visual!.floor!.position[i],
						(n, input) =>
							edit(
								'floor',
								{ ...visual!.floor!, position: replaceAxis(visual!.floor!.position, i, n) },
								input
							),
						-1e9,
						1e9,
						0.01
					)}
				{/each}
			{/if}
			<label class="studio-field">
				<span class="studio-glyph-label"><Palette aria-hidden="true" /> Floor colour</span>
				<input
					type="color"
					value={visual.floor.colour}
					onchange={(event) =>
						edit('floor', { ...visual!.floor!, colour: event.currentTarget.value })}
				/>
			</label>
			{@render numeric(
				'Floor opacity',
				() => visual!.floor!.opacity,
				(n, input) => edit('floor', { ...visual!.floor!, opacity: n }, input),
				0,
				1,
				0.01
			)}
			{#if visual.lights?.some((light) => light.type !== 'point')}
				<label class="studio-check">
					<input
						type="checkbox"
						checked={visual.floor.receiveShadow}
						onchange={(event) =>
							edit('floor', { ...visual!.floor!, receiveShadow: event.currentTarget.checked })}
					/>
					Receive shadows
				</label>
			{/if}
		</details>
	{/if}
	<details class="studio-group">
		<summary class="studio-glyph-summary"><Camera aria-hidden="true" /><span>Camera optics and navigation</span></summary>
		<label class="studio-check">
			<input
				type="checkbox"
				checked={visual?.orthographicHeight != null}
				onchange={(event) => edit('orthographicHeight', event.currentTarget.checked ? 1 : null)}
			/>
			<span class="studio-glyph-label"><Aperture aria-hidden="true" /> Orthographic projection</span>
		</label>
		{#if visual?.orthographicHeight != null}
			{@render numeric(
				'View half height (m)',
				() => visual!.orthographicHeight!,
				(n, input) => edit('orthographicHeight', n, input),
				0.000001,
				1e9,
				0.01
			)}
		{/if}
		<label class="studio-check">
			<input
				type="checkbox"
				checked={!visual?.clip}
				onchange={(event) =>
					edit('clip', event.currentTarget.checked ? null : { near: 0.001, far: 1000 })}
			/>
			<span class="studio-glyph-label"><Scissors aria-hidden="true" /> Automatic camera clipping</span>
		</label>
		{#if visual?.clip}
			{@render numeric(
				'Near distance (m)',
				() => visual!.clip!.near,
				(n, input) => edit('clip', { ...visual!.clip!, near: n }, input),
				0.000001,
				visual.clip.far,
				0.001
			)}
			{@render numeric(
				'Far distance (m)',
				() => visual!.clip!.far,
				(n, input) => edit('clip', { ...visual!.clip!, far: n }, input),
				visual.clip.near,
				1e9,
				0.1
			)}
		{/if}
		<label class="studio-check">
			<input
				type="checkbox"
				checked={visual?.orbit?.enabled ?? true}
				onchange={(event) =>
					edit('orbit', { ...visual?.orbit, enabled: event.currentTarget.checked })}
			/>
			Allow camera navigation
		</label>
		<label class="studio-check">
			<input
				type="checkbox"
				checked={visual?.orbit?.fitOnLoad ?? false}
				onchange={(event) =>
					edit('orbit', {
						...visual?.orbit,
						enabled: visual?.orbit?.enabled ?? true,
						fitOnLoad: event.currentTarget.checked
					})}
			/>
			Fit visible models on opening the scene
		</label>
		<label class="studio-check">
			<input
				type="checkbox"
				checked={visual?.orbit?.autoRotate ?? false}
				onchange={(event) =>
					edit('orbit', {
						...visual?.orbit,
						enabled: visual?.orbit?.enabled ?? true,
						autoRotate: event.currentTarget.checked
					})}
			/>
			Rotate the opening view in Scene Setup
		</label>
		{#if visual?.orbit?.autoRotate}
			<p class="studio-hint">
				Orbiting, zooming or using the canvas pauses automatic rotation. It is also off with reduced
				motion.
			</p>
		{/if}
		{#each pitchBounds as [key, label]}
			{#if visual?.orbit?.[key] !== undefined}
				{@render numeric(
					`${label} ${key.endsWith('Distance') ? '(m)' : '(°)'}`,
					() => visual!.orbit![key]!,
					(n, input) => edit('orbit', { ...visual!.orbit!, [key]: n }, input),
					key.endsWith('Distance') ? 0.000001 : key.endsWith('Pitch') ? -90 : -360,
					key.endsWith('Distance') ? 1e9 : key.endsWith('Pitch') ? 90 : 360,
					0.02
				)}
			{/if}
		{/each}
	</details>
	{#if visual?.lights?.length}
		<details class="studio-group">
			<summary class="studio-glyph-summary"><Sun aria-hidden="true" /><span>Scene lights</span></summary>
			<p class="studio-hint">
				Direct lights change mesh shading. The colour of a splat is baked into the asset. The first
				two eligible directional or sun lights contribute shadows.
			</p>
			{#each visual.lights as light, i (light.id)}
				<fieldset class="studio-group">
					<legend
						>{light.type === 'directional' ? 'Directional' : light.type === 'sun' ? 'Sun' : 'Point'}
						light {i + 1}</legend
					>
					<label class="studio-check">
						<input
							type="checkbox"
							checked={light.enabled}
							onchange={(event) => lamp(light.id, { enabled: event.currentTarget.checked })}
						/>
						Enabled
					</label>
					{#if light.type === 'sun'}
						<label class="studio-field">
							<span>Sun date and time (UTC)</span>
							<input
								type="datetime-local"
								value={light.sun.instant.slice(0, 23).replace(/\.000$/, '')}
								step="any"
								onchange={(event) => {
									const input = event.currentTarget;
									const ms = Date.parse(`${input.value}Z`);
									if (input.validity.valid && Number.isFinite(ms))
										lamp(light.id, { sun: { ...light.sun, instant: new Date(ms).toISOString() } });
								}}
							/>
						</label>
						{#if light.sun.timeZone}<p class="studio-hint">
								Source time zone: {light.sun.timeZone}
							</p>{/if}
						{@render numeric(
							'Sun latitude (°)',
							() => light.sun.latitude,
							(n, input) => lamp(light.id, { sun: { ...light.sun, latitude: n } }, input),
							-90,
							90,
							0.02
						)}
						{@render numeric(
							'Sun longitude (°)',
							() => light.sun.longitude,
							(n, input) => lamp(light.id, { sun: { ...light.sun, longitude: n } }, input),
							-180,
							180,
							0.02
						)}
						{@render numeric(
							'Sun intensity factor',
							() => light.sun.intensityFactor,
							(n, input) => lamp(light.id, { sun: { ...light.sun, intensityFactor: n } }, input),
							0,
							400,
							0.02
						)}
						{#if light.solarOverrides}
							<p class="studio-hint">
								This step has a recalled colour or intensity in addition to its sun settings.
							</p>
							<button
								type="button"
								class="studio-button"
								onclick={() => lamp(light.id, { solarOverrides: undefined })}
							>
								Use calculated sun colour and intensity
							</button>
						{/if}
					{:else}
						<label class="studio-field">
							<span class="studio-glyph-label"><Palette aria-hidden="true" /> Light colour</span>
							<input
								type="color"
								value={light.colour}
								onchange={(event) => lamp(light.id, { colour: event.currentTarget.value })}
							/>
						</label>
						{@render numeric(
							'Intensity',
							() => light.intensity,
							(n, input) => lamp(light.id, { intensity: n }, input),
							0,
							1000,
							0.02
						)}
					{/if}
					<label class="studio-check">
						<input
							type="checkbox"
							checked={light.followCameraYaw}
							onchange={(event) => lamp(light.id, { followCameraYaw: event.currentTarget.checked })}
						/>
						Follow the camera around Y
					</label>
					{#if light.type !== 'point'}
						<label class="studio-check">
							<input
								type="checkbox"
								checked={light.castShadows ?? false}
								onchange={(event) => lamp(light.id, { castShadows: event.currentTarget.checked })}
							/>
							Cast shadows from opaque meshes
						</label>
						{#if light.castShadows}
							{@render numeric(
								'Shadow intensity',
								() => light.shadowIntensity ?? 1,
								(n, input) => lamp(light.id, { shadowIntensity: n }, input),
								0,
								1,
								0.01
							)}
						{/if}
					{/if}
					{#if light.type === 'directional'}
						{#each axes as axis, index}
							{@render numeric(
								`Direction ${axis}`,
								() => light.direction[index],
								(n, input) =>
									lamp(light.id, { direction: replaceAxis(light.direction, index, n) }, input),
								-1,
								1,
								0.01
							)}
						{/each}
					{:else if light.type === 'point'}
						{#each axes as axis, index}
							{@render numeric(
								`Position ${axis} (m)`,
								() => light.position[index],
								(n, input) =>
									lamp(light.id, { position: replaceAxis(light.position, index, n) }, input),
								-1e9,
								1e9,
								0.01
							)}
						{/each}
						{@render numeric(
							'Viewing range (m, 0 uses default)',
							() => light.range,
							(n, input) => lamp(light.id, { range: n }, input),
							0,
							1e9,
							0.01
						)}
					{/if}
				</fieldset>
			{/each}
		</details>
	{/if}
	{#if visual?.materials && Object.keys(visual.materials).length}
		<details class="studio-group">
			<summary class="studio-glyph-summary"><Palette aria-hidden="true" /><span>Source material overrides</span></summary>
			{#each Object.entries(visual.materials) as [id, settings] (id)}
				<fieldset class="studio-group">
					<legend>{modelName(id)}</legend>
					{#if modelKind(id) === 'splat'}
						<p class="studio-hint">A splat has no editable mesh material.</p>
					{:else if settings}
						{#if settings.colour}
							<label class="studio-field">
								<span class="studio-glyph-label"><Palette aria-hidden="true" /> Material colour</span>
								<input
									type="color"
									value={settings.colour}
									onchange={(event) => patchMaterial(id, { colour: event.currentTarget.value })}
								/>
							</label>
						{/if}
						{#each ['roughness', 'metalness', 'occlusion'] as key}
							{@const field = key as 'roughness' | 'metalness' | 'occlusion'}
							{#if settings[field] !== undefined}
								{@render numeric(
									`${field[0].toUpperCase()}${field.slice(1)}`,
									() => settings[field]!,
									(n, input) => patchMaterial(id, { [field]: n }, input),
									0,
									1,
									0.01
								)}
							{/if}
						{/each}
						{#if settings.doubleSided !== undefined}
							<label class="studio-check">
								<input
									type="checkbox"
									checked={settings.doubleSided}
									onchange={(event) =>
										patchMaterial(id, { doubleSided: event.currentTarget.checked })}
								/>
								Double sided
							</label>
						{/if}
					{/if}
				</fieldset>
			{/each}
		</details>
	{/if}
	{#if visual && instances.some((instance) => instance.kind !== 'splat')}
		<details class="studio-group">
			<summary class="studio-glyph-summary"><Stack aria-hidden="true" /><span>Mesh draw order</span></summary>
			<p class="studio-hint">
				Lower numbers draw first within each opaque or transparent mesh pass. Depth and splat
				ordering are unchanged.
			</p>
			{#each instances.filter((instance) => instance.kind !== 'splat') as instance (instance.id)}
				{@render numeric(
					`${instance.label} draw order`,
					() => visual?.renderOrder?.[instance.id] ?? 0,
					(n, input) => edit('renderOrder', { ...visual?.renderOrder, [instance.id]: n }, input),
					-1e9,
					1e9,
					0.1
				)}
			{/each}
		</details>
	{/if}
	<details class="studio-group">
		<summary class="studio-glyph-summary"><Scissors aria-hidden="true" /><span>Scene section and tape</span></summary>
		<p class="studio-hint">
			The section cuts visible meshes against scene bounds. It does not cut splats.
		</p>
		<label class="studio-check">
			<input
				type="checkbox"
				checked={visual?.section?.enabled ?? false}
				onchange={(event) =>
					edit('section', {
						axis: 'x',
						position: 0.5,
						invert: false,
						...visual?.section,
						enabled: event.currentTarget.checked
					})}
			/>
			Section visible meshes
		</label>
		{#if visual?.section?.enabled}
			<label class="studio-field">
				<span class="studio-glyph-label"><Scissors aria-hidden="true" /> Section axis</span>
				<select
					value={visual.section.axis}
					onchange={(event) =>
						edit('section', {
							...visual!.section!,
							axis: event.currentTarget.value as 'x' | 'y' | 'z'
						})}
				>
					{#each axes as axis}<option value={axis.toLowerCase()}>{axis}</option>{/each}
				</select>
			</label>
			{@render numeric(
				'Section position',
				() => visual!.section!.position,
				(n, input) => edit('section', { ...visual!.section!, position: n }, input),
				0,
				1,
				0.005
			)}
			<label class="studio-check">
				<input
					type="checkbox"
					checked={visual.section.invert}
					onchange={(event) =>
						edit('section', { ...visual!.section!, invert: event.currentTarget.checked })}
				/>
				Cut the other side
			</label>
			{#each instances.filter((instance) => instance.kind !== 'splat') as instance (instance.id)}
				<label class="studio-check">
					<input
						type="checkbox"
						checked={!visual.section.excluded?.includes(instance.id)}
						onchange={(event) => {
							const section = visual!.section!;
							const excluded = new Set(section.excluded);
							if (event.currentTarget.checked) excluded.delete(instance.id);
							else excluded.add(instance.id);
							edit('section', { ...section, excluded: [...excluded] });
						}}
					/>
					Section {instance.label}
				</label>
			{/each}
		{/if}
		{#if visual?.tape}
			<label class="studio-check">
				<input
					type="checkbox"
					checked={visual.tape.enabled}
					onchange={(event) =>
						edit('tape', { ...visual!.tape!, enabled: event.currentTarget.checked })}
				/>
				<span class="studio-glyph-label"><Ruler aria-hidden="true" /> Show authored scene tape</span>
			</label>
			{#if visual.tape.enabled}
				{#each ['from', 'to'] as key}
					{@const end = key as 'from' | 'to'}
					{@const label = end === 'from' ? 'start' : 'end'}
					{#each axes as axis, index}
						{@render numeric(
							`Tape ${label} ${axis} (m)`,
							() => visual!.tape![end][index],
							(n, input) =>
								edit(
									'tape',
									{ ...visual!.tape!, [end]: replaceAxis(visual!.tape![end], index, n) },
									input
								),
							-1e9,
							1e9,
							0.01
						)}
					{/each}
				{/each}
				{#each ['fromDirection', 'toDirection'] as key}
					{@const end = key as 'fromDirection' | 'toDirection'}
					{#if visual.tape[end]}
						{#each axes as axis, index}
							{@render numeric(
								`Tape ${end === 'fromDirection' ? 'start' : 'end'} direction ${axis}`,
								() => visual!.tape![end]![index],
								(n, input) =>
									edit(
										'tape',
										{
											...visual!.tape!,
											[end]: replaceAxis(visual!.tape![end]!, index, n)
										},
										input
									),
								-1,
								1,
								0.01
							)}
						{/each}
					{/if}
				{/each}
			{/if}
		{/if}
	</details>
</section>

{#snippet numeric(
	label: string,
	get: () => number,
	set: (n: number, input?: HTMLInputElement) => void,
	min: number,
	max: number,
	rate: number,
	Icon?: typeof Lightbulb
)}
	<label class="studio-field">
		<span class:studio-glyph-label={!!Icon}>{#if Icon}<Icon aria-hidden="true" />{/if} {label}</span>
		{#if onlivechange}
			<input
				type="number"
				{min}
				{max}
				step="any"
				oninputcapture={(event) => event.currentTarget.setCustomValidity('')}
				{@attach fields.number(get, set, { rate })}
			/>
		{:else}
			<input
				type="number"
				{min}
				{max}
				step="any"
				value={get()}
				onchange={(event) => numberChanged(event.currentTarget, set)}
				{@attach scrubDraft(rate, true)}
			/>
		{/if}
	</label>
{/snippet}
