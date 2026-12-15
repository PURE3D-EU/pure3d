<script lang="ts">
	import Aperture from '~icons/ph/aperture';
	import Rotate from '~icons/ph/arrows-clockwise';
	import Scale from '~icons/ph/arrows-out';
	import Move from '~icons/ph/arrows-out-cardinal';
	import Camera from '~icons/ph/camera';
	import Previous from '~icons/ph/caret-left';
	import Next from '~icons/ph/caret-right';
	import Clock from '~icons/ph/clock';
	import Crosshair from '~icons/ph/crosshair';
	import Cube from '~icons/ph/cube';
	import Flag from '~icons/ph/flag';
	import Link from '~icons/ph/link';
	import Sliders from '~icons/ph/sliders-horizontal';
	import Transcript from '~icons/ph/text-align-left';
	import Video from '~icons/ph/video-camera';
	import Waveform from '~icons/ph/waveform';
	import Sun from '~icons/ph/sun';
	import StudioContentField from '$lib/components/playcanvas/content/StudioContentField.svelte';
	import { publicUrl } from '../authoring/tour-model';
	import { sequenceEase } from './sequence-evaluate';
	import { sunTimeInstant, sunTimeParts } from './sun-time';
	import {
		MAX_SEQUENCE_SECONDS,
		type SequenceAnimation,
		type SequenceAudioClip,
		type SequenceAudioSource,
		type SequenceDocument,
		type SequenceEasing,
		type SequenceInstance,
		type SequencePoint,
		type SequenceStop,
		type SequenceStoryClip
	} from './sequence-model';
	import { numeric, rounded, timecode } from './timeline-ui';
	import { scaleScrubRate, scrubDraft, studioFields } from './studio-fields.svelte';
	import type { ItemId, TimelineItem, TimelineKey, TimelineTrack } from './timeline-ui-tracks';
	import { checkLocalText } from './workspace/local-project';

	let {
		doc,
		standalone = false,
		cursor,
		mainTime,
		selection,
		trackItems,
		selectedStop,
		selectedItem,
		selectedCue,
		selectedModel,
		manualId,
		pending,
		moveLinked,
		label,
		animationChoices,
		onadd,
		oncancel,
		onvisit,
		onmanual,
		onmanualorder,
		onmoveLinked,
		onstop,
		oncue,
		onkey,
		onretime,
		onanimation,
		onremove,
		onreorder,
		onerror
	}: {
		doc: SequenceDocument;
		standalone?: boolean;
		cursor: number;
		mainTime: number;
		selection: { track: TimelineTrack; id?: ItemId };
		trackItems: TimelineItem[];
		selectedStop?: SequenceStop;
		selectedItem?: TimelineItem;
		selectedCue?: SequenceAudioClip | SequenceStoryClip;
		selectedModel?: SequenceInstance;
		manualId: string | null;
		pending: { track: TimelineTrack; at: number } | null;
		moveLinked: boolean;
		label: string;
		animationChoices: readonly { name: string; duration: number }[];
		onadd: () => void;
		oncancel: () => void;
		onvisit: (item: TimelineItem) => void;
		onmanual: () => void;
		onmanualorder: (slot: number) => void;
		onmoveLinked: (value: boolean) => void;
		onstop: (stop: SequenceStop, updated: SequenceStop) => void;
		oncue: (cue: SequenceAudioClip | SequenceStoryClip, input?: HTMLInputElement) => void;
		onkey: (key: TimelineKey, input?: HTMLInputElement) => void;
		onretime: (start: number, end: number | undefined, input: HTMLInputElement, keepLength?: boolean) => void;
		onanimation: (start: number, end: number, value: SequenceAnimation, input?: HTMLInputElement) => void;
		onremove: () => void;
		onreorder: (delta: number) => void;
		onerror: (message: string) => void;
	} = $props();

	const ui = $props.id();
	const fields = studioFields();
	const easingOptions = [
		['cut', 'Cut'],
		['linear', 'Linear'],
		['ease-in', 'Ease in'],
		['ease-out', 'Ease out'],
		['ease-in-out', 'Ease in and out'],
		['cubic-bezier', 'Custom Bézier']
	] as const;
	const numberBounds = {
		opacity: [0, 1],
		ambient: [0, 5],
		keyIntensity: [0, 10],
		keyAzimuth: [-360, 360],
		keyElevation: [-90, 90],
		exposure: [0.01, 16],
		north: [-360, 360]
	} as const;
	let title = $state('');
	let url = $state('');
	let transcript = $state('');
	let credit = $state('');
	type AudioMode = NonNullable<SequenceAudioClip['mode']>;
	let audioMode = $state<AudioMode>('narration');
	let audioModel = $state<string>();
	let clipName = $state('');
	let key = $derived(selectedItem?.key);
	let stop = $derived(selectedStop);
	let item = $derived(selectedItem);
	const index = $derived(trackItems.findIndex((entry) => entry.id === item?.id));
	const previous = $derived(
		index >= 0 ? trackItems[index - 1] : trackItems.findLast((entry) => entry.start < cursor)
	);
	const next = $derived(
		index >= 0 ? trackItems[index + 1] : trackItems.find((entry) => entry.start >= cursor)
	);
	let cue = $derived(selectedCue);
	let kind = $derived(selection.track.kind);
	const trackIcons = {
		camera: Camera, stops: Flag, audio: Waveform, story: Transcript,
		animation: Video, environment: Sliders, model: Cube, 'sun-time': Sun
	};
	const TrackIcon = $derived(trackIcons[kind]);
	let field = $derived('field' in selection.track ? selection.track.field : undefined);
	let limit = $derived(manualId ? MAX_SEQUENCE_SECONDS : doc.duration);
	let animation = $derived(item?.animation);
	let modelIndex = $derived(doc.instances.findIndex(({ id }) => id === selectedModel?.id));
	let manualStops = $derived(doc.stops.filter(({ time }) => time === null));

	let body: HTMLDivElement;

	export function pendingEdit(): string | undefined {
		if (pending?.track.kind === 'story') return title ? 'Story cue' : undefined;
		if (pending?.track.kind === 'animation') return clipName ? 'Animation' : undefined;
		if (url || transcript || credit || audioMode !== 'narration')
			return pending ? 'Audio clip' : 'Soundtrack key';
	}

	export function reviewPending(): void {
		body?.querySelector<HTMLElement>('[data-draft]')?.focus();
	}

	export function clearDraft() {
		title = '';
		url = '';
		transcript = '';
		credit = '';
		audioMode = 'narration';
		audioModel = undefined;
		clipName = '';
	}

	function validAudioUrl(value: string) {
		if (!publicUrl(value) || !/^https:\/\/[^/]/i.test(value)) {
			onerror('Enter a public HTTPS audio URL without credentials.');
			return false;
		}
		if (!standalone) return true;
		try {
			checkLocalText(value);
			return true;
		} catch (error) {
			onerror(error instanceof Error ? error.message : 'Use a public HTTPS audio URL.');
			return false;
		}
	}

	function startRange(length = 3) {
		const start = Math.max(0, Math.min(pending?.at ?? cursor, limit - 0.001));
		return { start, end: rounded(Math.min(start + length, limit)) };
	}

	function source(): SequenceAudioSource | undefined {
		const sourceUrl = url.trim();
		if (!validAudioUrl(sourceUrl)) return;
		if (!transcript.trim()) {
			onerror('Enter a transcript for this audio.');
			return;
		}
		return {
			url: sourceUrl,
			transcript: transcript.trim(),
			credit: credit.trim(),
			volume: 1,
			loop: false
		};
	}

	function addAudio() {
		const content = source();
		if (!content) return;
		oncue({
			...startRange(),
			...content,
			id: crypto.randomUUID(),
			stopId: manualId ?? undefined,
			mode: audioMode,
			...(audioMode === 'spatial' ? { instanceId: audioModel, position: [0, 0, 0] } : {})
		});
	}

	function addAnimation() {
		const name = clipName.trim() || animationChoices[0]?.name;
		if (!name) {
			onerror('Enter the exact name of an embedded animation.');
			return;
		}
		const range = startRange(
			animationChoices.find((choice) => choice.name === name)?.duration || 2
		);
		const nextStart = selectedModel?.tracks.animation?.find(
			(key) => key.value && key.time > range.start
		)?.time;
		onanimation(range.start, Math.min(nextStart ?? range.end, range.end), {
			clip: name,
			speed: 1,
			loop: false,
			offset: 0
		});
	}

	function setValue(value: TimelineKey['value'], input?: HTMLInputElement) {
		if (key) onkey({ ...key, value }, input);
	}
	function changeSunTime(input: HTMLInputElement, instant: number, part: 'date' | 'time') {
		const previous = sunTimeParts(instant);
		const oldTime = new Date(instant).toISOString().slice(11, 16);
		const selected = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(input.value);
		const next = input.validity.valid
			? part === 'date'
				? sunTimeInstant(input.value, previous.minutesUTC)
				: selected ? sunTimeInstant(previous.date, Number(selected[1]) * 60 + Number(selected[2])) : null
			: null;
		if (next === null) {
			input.value = part === 'date' ? previous.date : oldTime;
			onerror('Enter a valid UTC date and time. The key is unchanged.');
		} else setValue(next);
	}

	function setEasing(easing: SequenceEasing, input?: HTMLInputElement) {
		if (key) onkey({ ...key, easing }, input);
	}

	function rangeStart(value: number, input: HTMLInputElement) {
		if (!item) return;
		onretime(value, undefined, input, true);
	}

	function numberKey(event: KeyboardEvent) {
		if (event.key === 'Enter' && !event.isComposing) {
			event.preventDefault();
			(event.currentTarget as HTMLInputElement).blur();
		}
	}
</script>

{#snippet number(
	name: string,
	value: number,
	onchange: (value: number, input: HTMLInputElement) => void,
	min?: number,
	max?: number,
	step: number | 'any' = 'any',
	rate: number | typeof scaleScrubRate = step === 1 ? 0.25 : max === 1 ? 0.005 : 0.025,
	prefix = false,
	Icon?: typeof Camera
)}
	<label>
		{#if prefix}
			<span>{name}</span>
		{:else if Icon}
			<span class="studio-glyph-label"><Icon aria-hidden="true" /> {name}</span>
		{:else}
			{name}
		{/if}
		<input
			type="number"
			{min}
			{max}
			{step}
			{@attach fields.number(() => value, onchange, { rate, prefix })}
		/>
	</label>
{/snippet}

{#snippet vector(
	name: string,
	values: SequencePoint,
	onchange: (value: SequencePoint, input: HTMLInputElement) => void,
	min = -1e9,
	max = 1e9,
	rate: number | typeof scaleScrubRate = 0.01,
	Icon?: typeof Camera
)}
	<fieldset>
		<legend>
			{#if Icon}
				<span class="studio-glyph-label"><Icon aria-hidden="true" /> {name}</span>
			{:else}
				{name}
			{/if}
		</legend>
		<div class="three">
			{#each ['X', 'Y', 'Z'] as axis, index (axis)}
				{@render number(
					axis,
					values[index],
					(value, input) => {
						const next: SequencePoint = [...values];
						next[index] = value;
						onchange(next, input);
					},
					min,
					max,
					'any',
					rate,
					true
				)}
			{/each}
		</div>
	</fieldset>
{/snippet}

{#snippet easer(easing: SequenceEasing)}
	{@const mode = typeof easing === 'string' ? easing : easing.type}
	{@const points = typeof easing === 'string' ? null : easing.points}
	<fieldset>
		<legend><span class="studio-glyph-label"><Clock aria-hidden="true" /> Incoming motion</span></legend>
		<label for={`${ui}-easing`}
			>Easing
			<select
				id={`${ui}-easing`}
				value={mode}
				onchange={(event) => {
					const value = event.currentTarget.value as (typeof easingOptions)[number][0];
					setEasing(value === 'cubic-bezier' ? { type: value, points: [0.42, 0, 0.58, 1] } : value);
				}}
			>
				{#each easingOptions as [value, name] (value)}<option {value}>{name}</option>{/each}
			</select>
		</label>
		<svg
			class="curve"
			role="img"
			aria-label={`${easingOptions.find(([value]) => value === mode)?.[1]} curve, time to progress`}
			viewBox="0 0 124 76"
			preserveAspectRatio="xMidYMid meet"
		>
			<path class="axis" d="M12 12 V64 H112 M12 38 H112 M62 12 V64" />
			{#if mode === 'cut'}
				<path class="plot" d="M12 64 H112 V12" />
			{:else}
				<path
					class="plot"
					d={'M12 64' +
						Array.from({ length: 32 }, (_, index) => {
							const progress = (index + 1) / 32;
							return ` L${12 + 100 * progress} ${64 - 52 * sequenceEase(easing, progress)}`;
						}).join('')}
				/>
				{#if points}
					<path
						class="handles"
						d={`M12 64 L${12 + points[0] * 100} ${64 - points[1] * 52} M112 12 L${12 + points[2] * 100} ${64 - points[3] * 52}`}
					/>
					<circle cx={12 + points[0] * 100} cy={64 - points[1] * 52} r="3" />
					<circle cx={12 + points[2] * 100} cy={64 - points[3] * 52} r="3" />
				{/if}
			{/if}
		</svg>
		{#if typeof easing !== 'string'}
			<div class="two">
				{#each ['Handle 1 X', 'Handle 1 Y', 'Handle 2 X', 'Handle 2 Y'] as axis, index (axis)}
					{@render number(
						axis,
						easing.points[index],
						(value, input) => {
							const next: typeof easing.points = [...easing.points];
							next[index] = value;
							setEasing({ type: 'cubic-bezier', points: next }, input);
						},
						0,
						1
					)}
				{/each}
			</div>
		{/if}
		<p class="hint">
			This curve controls the segment entering this key. It does not change scene defaults.
		</p>
	</fieldset>
{/snippet}

{#snippet audioFields()}
	<label
		><span class="studio-glyph-label"><Link aria-hidden="true" /> Public audio URL</span>
		<input data-draft type="url" bind:value={url} maxlength="2048" placeholder="https://" /></label
	>
	<label>
		<span class="studio-glyph-label"><Transcript aria-hidden="true" /> Transcript</span>
		<textarea rows="3" bind:value={transcript} maxlength="20000"></textarea>
	</label>
	<label>Credit <input bind:value={credit} maxlength="4000" /></label>
{/snippet}

{#snippet playbackMode(mode: AudioMode, onmode: (value: AudioMode) => void)}
	<label>
		<span class="studio-glyph-label"><Waveform aria-hidden="true" /> Playback</span>
		<select value={mode} onchange={(event) => onmode(event.currentTarget.value === 'spatial' ? 'spatial' : 'narration')}>
			<option value="narration">Narration</option>
			<option value="spatial">Positional sound</option>
		</select>
	</label>
{/snippet}

{#snippet soundAnchor(instanceId: string | undefined, onanchor: (id: string | undefined) => void)}
	<label>
		<span class="studio-glyph-label"><Crosshair aria-hidden="true" /> Sound anchor</span>
		<select value={instanceId ?? ''} onchange={(event) => onanchor(event.currentTarget.value || undefined)}>
			<option value="">Scene point</option>
			{#each doc.instances as instance (instance.id)}
				<option value={instance.id}>Model: {instance.label}</option>
			{/each}
		</select>
	</label>
{/snippet}

<aside id="timeline-ui-inspector" aria-label="Timeline inspector">
	<header>
		<div class="context">
			<h3 class="studio-glyph-title"><TrackIcon aria-hidden="true" /> {label}</h3>
			{#if selectedModel || manualId}
				<span>{selectedModel?.label ?? 'Stop clock'}</span>
			{/if}
		</div>
		{#if !pending && stop?.time !== null && trackItems.length}
			<div class="browse" role="group" aria-label={`Browse ${label}`}>
				<button
					disabled={!previous}
					aria-label={`Previous item on ${label}`}
					data-studio-tip={previous && `Previous · ${previous.label} at ${timecode(previous.start)}`}
					onclick={() => previous && onvisit(previous)}
				><Previous aria-hidden="true" /></button>
				{#if item}
					<button
						class="go-to"
						aria-label={`Go to ${item.label} at ${timecode(item.start)}`}
						data-studio-tip={`Go to ${item.label} · ${index + 1} of ${trackItems.length}`}
						onclick={() => item && onvisit(item)}
					><Crosshair aria-hidden="true" />{timecode(item.start)}</button>
				{:else}
					<span>{trackItems.length} {trackItems.length === 1 ? 'item' : 'items'}</span>
				{/if}
				<button
					disabled={!next}
					aria-label={`Next item on ${label}`}
					data-studio-tip={next && `Next · ${next.label} at ${timecode(next.start)}`}
					onclick={() => next && onvisit(next)}
				><Next aria-hidden="true" /></button>
			</div>
		{/if}
	</header>
	<div class="body" bind:this={body}>
		{#if stop}
			<label
				>Marker label
				<input
					value={stop.label}
					maxlength="200"
					onchange={(event) => {
						if (stop) onstop(stop, { ...stop, label: event.currentTarget.value.trim() });
					}}
				/>
			</label>
			<div class="two">
				<label
					>Timing
					<select
						value={stop.time === null ? 'manual' : 'timed'}
						onchange={(event) => {
							if (stop)
								onstop(stop, {
									...stop,
									time: event.currentTarget.value === 'manual' ? null : rounded(mainTime)
								});
						}}
					>
						<option value="timed">At timeline time</option><option value="manual"
							>Manual stop</option
						>
					</select>
				</label>
				<label
					>Playback
					<select
						value={stop.mode}
						onchange={(event) => {
							if (stop)
								onstop(stop, {
									...stop,
									mode: event.currentTarget.value === 'wait' ? 'wait' : 'continue'
								});
						}}
					>
						<option value="wait">Wait for Next</option><option value="continue">Continue</option>
					</select>
				</label>
			</div>
			{#if stop.time !== null}
				{@render number(
					'Time (s)',
					stop.time,
					(value, input) => onretime(value, undefined, input),
					0,
					doc.duration
				)}
				<label class="check"
					><input
						type="checkbox"
						checked={moveLinked}
						onchange={(event) => onmoveLinked(event.currentTarget.checked)}
					/> Move linked story and audio cues with marker</label
				>
				<p class="hint">
					The reader pauses here only when Wait for Next is selected. Linked cues can move as one
					edit.
				</p>
			{:else}
				<p class="hint">
					Manual stops have no marker on the main ruler. Their linked cues use their own clock.
				</p>
				{#if manualStops.length > 1}
					{@const order = manualStops.findIndex(({ id }) => id === stop?.id) + 1}
					<label>
						Manual stop order
						<input
							type="number"
							value={order}
							min="1"
							max={manualStops.length}
							step="1"
							{@attach scrubDraft(0.125, true)}
							onchange={(event) =>
								numeric(event.currentTarget, order, (value) => onmanualorder(Math.round(value) - 1))}
							onkeydown={numberKey}
						/>
					</label>
				{/if}
				{#if manualId !== stop.id}
					<button onclick={onmanual}>Open stop clock</button>
				{/if}
			{/if}
		{:else if pending}
			{#key pending}
				<p class="hint">
					Place at {timecode(pending.at)} on the {manualId ? 'stop local' : 'main'} clock.
				</p>
				{#if pending.track.kind === 'audio'}
					{@render audioFields()}
					{@render playbackMode(audioMode, (value) => (audioMode = value))}
					{#if audioMode === 'spatial'}
						{@render soundAnchor(audioModel, (id) => (audioModel = id))}
					{/if}
					<button class="primary" onclick={addAudio}>Place audio clip</button>
				{:else if pending.track.kind === 'story'}
					<label>Story title <input data-draft maxlength="200" bind:value={title} /></label>
					<button
						class="primary"
						onclick={() => {
							if (!title.trim()) {
								onerror('Enter a title for this story cue.');
								return;
							}
							oncue({
								...startRange(),
								id: crypto.randomUUID(),
								stopId: manualId ?? undefined,
								title: title.trim(),
								text: ''
							});
						}}>Place story cue</button
					>
				{:else if pending.track.kind === 'animation'}
					{#if animationChoices.length}
						<label
							>Embedded clip
							<select data-draft bind:value={clipName}>
								<option value="">Use the first clip</option>
								{#if clipName && !animationChoices.some(({ name }) => name === clipName)}
									<option value={clipName}>{clipName}</option>
								{/if}
								{#each animationChoices as choice (choice.name)}<option value={choice.name}
										>{choice.name}</option
									>{/each}
							</select>
						</label>
					{:else}
						<label
							>Embedded clip name <input data-draft bind:value={clipName} maxlength="300" /></label
						>
					{/if}
					<button class="primary" onclick={addAnimation}>Place animation</button>
					<p class="hint">
						Only embedded animation in the selected model can play. Other models are unaffected.
					</p>
				{/if}
			{/key}
		{:else if item}
			<div class="two">
				{@render number(
					item.end === undefined ? 'Time (s)' : 'Start (s)',
					item.start,
					rangeStart,
					0,
					item.end === undefined ? limit : rounded(limit - (item.end - item.start))
				)}
				{#if item.end !== undefined}
					{@render number(
						'End (s)',
						item.end,
						(value, input) => item && onretime(item.start, value, input),
						item.start + 0.001,
						limit
					)}
				{/if}
			</div>
			{#if animation && item.end !== undefined}
				{@const update = (value: SequenceAnimation, input?: HTMLInputElement) =>
					item?.end !== undefined && onanimation(item.start, item.end, value, input)}
				<label
					>Embedded clip
					{#if animationChoices.length}
						<select
							value={animation.clip}
							onchange={(event) => update({ ...animation!, clip: event.currentTarget.value })}
						>
							{#if !animationChoices.some(({ name }) => name === animation?.clip)}<option
									value={animation.clip}>{animation.clip}</option
								>{/if}
							{#each animationChoices as choice (choice.name)}<option value={choice.name}
									>{choice.name}</option
								>{/each}
						</select>
					{:else}
						<input
							value={animation.clip}
							maxlength="300"
							onchange={(event) =>
								update({ ...animation!, clip: event.currentTarget.value.trim() })}
						/>
					{/if}
				</label>
				<div class="two">
					{@render number(
						'Speed',
						animation.speed,
						(speed, input) => update({ ...animation!, speed }, input),
						0.01,
						100
					)}
					{@render number(
						'Source offset (s)',
						animation.offset,
						(offset, input) => update({ ...animation!, offset }, input),
						0,
						MAX_SEQUENCE_SECONDS
					)}
				</div>
				<label class="check"
					><input
						type="checkbox"
						checked={animation.loop}
						onchange={(event) => update({ ...animation!, loop: event.currentTarget.checked })}
					/> Loop inside range</label
				>
			{:else if cue}
				{#if !manualId}
					<label
						>Link to marker
						<select
							value={cue.stopId ?? ''}
							onchange={(event) =>
								cue && oncue({ ...cue, stopId: event.currentTarget.value || undefined })}
						>
							<option value="">None</option>
							{#each doc.stops.filter(({ time }) => time !== null) as marker (marker.id)}
								<option value={marker.id}>{marker.label} · {timecode(marker.time!)}</option>
							{/each}
						</select>
					</label>
				{/if}
				{#if 'title' in cue}
					{@const story = cue}
					<label
						>Story title <input
							value={story.title}
							maxlength="200"
							onchange={(event) => oncue({ ...story, title: event.currentTarget.value.trim() })}
						/></label
					>
					{#key story.id}
						<StudioContentField
							text={story.text}
							html={story.html}
							label="Story body"
							onchange={({ text, html }) => {
								if (text !== story.text || html !== (story.html ?? ''))
									oncue({ ...story, text, html: html || undefined });
							}}
						/>
					{/key}
				{:else}
					{@const audio = cue}
					<label
						><span class="studio-glyph-label"><Link aria-hidden="true" /> Public audio URL</span> <input
							type="url"
							value={audio.url}
							maxlength="2048"
							onchange={(event) => {
								const url = event.currentTarget.value.trim();
								if (validAudioUrl(url)) oncue({ ...audio, url });
								else event.currentTarget.value = audio.url;
							}}
						/></label
					>
					<label
						><span class="studio-glyph-label"><Transcript aria-hidden="true" /> Transcript</span> <textarea
							value={audio.transcript}
							rows="3"
							maxlength="20000"
							onchange={(event) => oncue({ ...audio, transcript: event.currentTarget.value })}
						></textarea></label
					>
					<label
						>Credit <input
							value={audio.credit}
							maxlength="4000"
							onchange={(event) => oncue({ ...audio, credit: event.currentTarget.value })}
						/></label
					>
					<div class="two">
						{@render number('Volume', audio.volume, (volume, input) => oncue({ ...audio, volume }, input), 0, 1)}
						{@render playbackMode(audio.mode ?? 'narration', (mode) => oncue({
							...audio, mode, position: mode === 'spatial' ? audio.position ?? [0, 0, 0] : audio.position
						}))}
					</div>
					{#if audio.mode === 'spatial'}
						{@render soundAnchor(audio.instanceId, (instanceId) =>
							oncue({ ...audio, instanceId, position: [0, 0, 0] }))}
						<p class="hint">
							{audio.instanceId
								? 'Coordinates start at the model origin in file units. The sound follows its transform and is silent until the model is loaded.'
								: 'Coordinates are metres from the scene origin. The sound direction follows the camera.'}
							The audio host must allow cross-origin access.
						</p>
						{@render vector(audio.instanceId ? 'Model point (file units)' : 'Scene point (m)', audio.position ?? [0, 0, 0], (position, input) =>
							oncue({ ...audio, position }, input)
						)}
						{@render number(
							'Reference distance (m)',
							audio.radius ?? 1,
							(radius, input) => oncue({ ...audio, radius }, input),
							0.0001,
							1e7
						)}
					{/if}
					<label class="check"
						><input
							type="checkbox"
							checked={audio.loop}
							onchange={(event) => oncue({ ...audio, loop: event.currentTarget.checked })}
						/> Loop inside range</label
					>
				{/if}
			{:else if key}
				{@const value = key.value}
				{#if kind === 'sun-time' && typeof value === 'number'}
					{@const date = new Date(value).toISOString()}
					<fieldset>
						<legend>Solar instant (UTC)</legend>
						<p class="hint">The scene’s location and north stay unchanged. Set a location and enable simulated sun to see the light move.</p>
						<div class="two">
							<label>UTC date
								<input type="date" required min="0001-01-01" max="9999-12-31"
									value={date.slice(0, 10)} onchange={(event) => changeSunTime(event.currentTarget, value, 'date')} />
							</label>
							<label>UTC time
								<input type="time" required step="60" value={date.slice(11, 16)}
									onchange={(event) => changeSunTime(event.currentTarget, value, 'time')} />
							</label>
						</div>
					</fieldset>
					{@render easer(key.easing ?? 'linear')}
				{:else if typeof value === 'boolean'}
					<label class="check"
						><input
							type="checkbox"
							checked={value}
							onchange={(event) => setValue(event.currentTarget.checked)}
						/>
						{label} on</label
					>
				{:else if typeof value === 'number'}
					{@const bounds =
						field && field in numberBounds
							? numberBounds[field as keyof typeof numberBounds]
							: undefined}
					{@render number(
						label,
						value,
						setValue,
						bounds?.[0],
						bounds?.[1],
						'any',
						field === 'opacity' ? 0.005 : bounds && bounds[0] < 0 ? 0.25 : 0.02
					)}
					{@render easer(key.easing ?? 'linear')}
				{:else if Array.isArray(value)}
					{@render vector(
						field === 'position' ? 'Position (m)' : field === 'rotation' ? 'Rotation (°)' : 'Scale',
						value,
						setValue,
						field === 'scale' ? 0.000001 : field === 'rotation' ? -36000 : -1e9,
						field === 'scale' ? 10_000 : field === 'rotation' ? 36000 : 1e9,
						field === 'scale' ? scaleScrubRate : field === 'rotation' ? 0.25 : 0.01,
						field === 'scale' ? Scale : field === 'rotation' ? Rotate : Move
					)}
					{@render easer(key.easing ?? 'linear')}
				{:else if value && typeof value === 'object' && 'target' in value}
					{@render vector(
						'Camera position (m)',
						value.position,
						(position, input) => setValue({ ...value, position }, input),
						undefined,
						undefined,
						undefined,
						Camera
					)}
					{@render vector(
						'Look at (m)',
						value.target,
						(target, input) => setValue({ ...value, target }, input),
						undefined,
						undefined,
						undefined,
						Crosshair
					)}
					{@render number(
						'Field of view (°)',
						value.fov ?? 45,
						(fov, input) => setValue({ ...value, fov }, input),
						1,
						150,
						'any',
						0.25,
						false,
						Aperture
					)}
					{@render easer(key.easing ?? 'linear')}
				{:else if typeof value === 'string'}
					<label
						>Colour <input
							type="color"
							{@attach fields.string(() => value, setValue)}
						/></label
					>
					{@render easer(key.easing ?? 'linear')}
				{:else if field === 'location'}
					{#if value && 'latitude' in value}
						<div class="two">
							{@render number(
								'Latitude',
								value.latitude,
								(latitude, input) => setValue({ ...value, latitude }, input),
								-90,
								90
							)}
							{@render number(
								'Longitude',
								value.longitude,
								(longitude, input) => setValue({ ...value, longitude }, input),
								-180,
								180
							)}
						</div>
						<button onclick={() => setValue(null)}>Clear location at key</button>
					{:else}
						<button onclick={() => setValue({ latitude: 0, longitude: 0 })}
							>Set location at key</button
						>
					{/if}
				{:else if field === 'sun'}
					{#if value && 'minutesUTC' in value}
						<label class="check"
							><input
								type="checkbox"
								checked={value.enabled}
								onchange={(event) => setValue({ ...value, enabled: event.currentTarget.checked })}
							/> Simulated sun on</label
						>
						<label
							>Simulated date <input
								type="date"
								min="0001-01-01"
								max="9999-12-31"
								{@attach fields.string(() => value.date, (date, input) => setValue({ ...value, date }, input))}
							/></label
						>
						{@render number(
							'UTC minute of day',
							value.minutesUTC,
							(minutesUTC, input) => setValue({ ...value, minutesUTC }, input),
							0,
							1439,
							1
						)}
						<button onclick={() => setValue(null)}>Use key light at key</button>
					{:else}
						<button
							onclick={() =>
								setValue({
									enabled: true,
									date: new Date().toISOString().slice(0, 10),
									minutesUTC: 720
								})}>Use simulated sun at key</button
						>
					{/if}
				{:else if field === 'soundtrack'}
					{#if value && 'url' in value}
						<label
							>Audio URL <input
								type="url"
								value={value.url}
								onchange={(event) => {
									const url = event.currentTarget.value.trim();
									if (validAudioUrl(url)) setValue({ ...value, url });
									else event.currentTarget.value = value.url;
								}}
							/></label
						>
						<label
							>Transcript <textarea
								rows="3"
								value={value.transcript}
								onchange={(event) => setValue({ ...value, transcript: event.currentTarget.value })}
							></textarea></label
						>
						<label
							>Credit <input
								value={value.credit}
								onchange={(event) => setValue({ ...value, credit: event.currentTarget.value })}
							/></label
						>
						{@render number(
							'Volume',
							value.volume,
							(volume, input) => setValue({ ...value, volume }, input),
							0,
							1
						)}
						<label class="check"
							><input
								type="checkbox"
								checked={value.loop}
								onchange={(event) => setValue({ ...value, loop: event.currentTarget.checked })}
							/> Loop soundtrack</label
						>
						<button onclick={() => setValue(null)}>Mute soundtrack at key</button>
					{:else}
						{@render audioFields()}
						<button
							onclick={() => {
								const value = source();
								if (value) setValue(value);
							}}>Set soundtrack at key</button
						>
					{/if}
				{/if}
			{/if}
		{:else if !(manualId && kind === 'stops')}
			<p class="hint">
				{#if kind === 'stops'}Add a marker to pause or continue through the sequence.
				{:else if kind === 'camera'}Frame the scene, then capture the viewport camera at the
					playhead.
				{:else if kind === 'animation'}Place an embedded animation from this model on the ruler.
				{:else if kind === 'audio' || kind === 'story'}Place a ranged cue at the playhead, then trim
					its start and end.
				{:else if kind === 'model'}This track changes the selected model during playback. Its scene
					setup remains the baseline.
				{:else if kind === 'sun-time'}
					{#if manualId}Return to the main ruler to add Sun time keys.
					{:else}Add UTC date and time keys on the main ruler. Playback advances the simulated sun at the scene’s location; the first and last keys hold outside their range.{/if}
				{:else}This track overrides the scene environment during playback. Global settings remain
					the baseline.{/if}
			</p>
		{/if}

		<div class="actions">
			{#if pending || pendingEdit()}
				<button onclick={oncancel}>{pendingEdit() ? 'Discard changes' : 'Cancel placement'}</button>
			{:else if !(manualId && (kind === 'stops' || kind === 'sun-time'))}
				<button class="primary" onclick={onadd}
					>{kind === 'camera'
						? 'Capture camera'
						: kind === 'stops'
							? 'Add marker'
							: ['animation', 'audio', 'story'].includes(kind)
								? 'Add clip'
								: 'Add keyframe'}</button
				>
			{/if}
			{#if item || stop}
				<button class="danger" onclick={onremove}>Remove</button>
			{/if}
		</div>
		{#if selectedModel && doc.instances.length > 1}
			<div class="actions">
				<button disabled={modelIndex <= 0} onclick={() => onreorder(-1)}>Move model up</button>
				<button disabled={modelIndex >= doc.instances.length - 1} onclick={() => onreorder(1)}
					>Move model down</button
				>
			</div>
		{/if}
	</div>
</aside>

<style>
	aside {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-inline-size: 0;
		min-block-size: 0;
		background: var(--studio-panel);
		border-inline-start: 1px solid var(--studio-border);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 4px 8px;
		padding: 8px 12px;
		background: var(--studio-raised);
		border-block-end: 1px solid var(--studio-border);
	}
	.context {
		min-inline-size: 0;
		max-inline-size: 100%;
	}
	.context span {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.browse {
		display: flex;
		align-items: center;
		gap: 2px;
		border-radius: 6px;
		background: var(--studio-inset);
	}
	.browse span {
		padding-inline: 8px;
		color: var(--studio-muted);
	}
	.browse button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		min-inline-size: 26px;
		padding: 4px;
		background: transparent;
		border: none;
	}
	.browse .go-to {
		color: var(--accent);
		font-family: var(--studio-mono);
		font-variant-numeric: tabular-nums;
	}
	h3 {
		color: #f0f0f0;
		font-size: 0.875rem;
		font-weight: 650;
	}
	header span {
		color: var(--accent);
		overflow-wrap: anywhere;
	}
	.body {
		display: grid;
		align-content: start;
		gap: 8px;
		padding: 8px 12px;
		overflow: auto;
	}
	.two,
	.three {
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.three {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	label {
		display: grid;
		gap: 4px;
		min-inline-size: 0;
		color: #d3d3d3;
	}
	.check {
		display: flex;
		align-items: start;
		gap: 8px;
	}
	.check input {
		inline-size: 16px;
		block-size: 16px;
		flex: none;
		accent-color: var(--accent);
	}
	fieldset {
		min-inline-size: 0;
		border: 0;
		padding: 0;
	}
	legend {
		margin-block-end: 4px;
		font-weight: 650;
	}
	input:not([type='checkbox']),
	textarea,
	select,
	button {
		min-inline-size: 0;
		min-block-size: 30px;
		border: 1px solid #525252;
		border-radius: 4px;
		background: #181818;
		color: #f0f0f0;
		padding: 4px 8px;
	}
	label :is(input:not([type='checkbox']), textarea, select) {
		inline-size: 100%;
	}
	input[type='number'] {
		font-variant-numeric: tabular-nums;
	}
	textarea {
		resize: vertical;
	}
	button {
		background: #272727;
		text-align: center;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		background: #3a3a3a;
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.primary {
		border-color: #537862;
		background: #304d3c;
	}
	.danger {
		color: #ffb8b8;
	}
	:where(button, input, select, textarea):focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.hint {
		color: #c3c3c3;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.curve {
		display: block;
		inline-size: 100%;
		block-size: 80px;
		margin-block: 4px;
		background: #181818;
	}
	.axis,
	.plot,
	.handles {
		fill: none;
		stroke-width: 1;
	}
	.axis {
		stroke: #626262;
	}
	.plot {
		stroke: var(--accent);
		stroke-width: 2;
	}
	.handles {
		stroke: #dbb977;
		stroke-dasharray: 3 2;
	}
	circle {
		fill: #dbb977;
	}
	@media (max-width: 850px) {
		aside {
			border-inline-start: 0;
			border-block-start: 1px solid #404040;
		}
	}
	@media (pointer: coarse) {
		input:not([type='checkbox']),
		textarea,
		select,
		button {
			min-block-size: 40px;
		}
	}
</style>
