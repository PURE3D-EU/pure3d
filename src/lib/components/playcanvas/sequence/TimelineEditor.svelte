<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import PlayIcon from '~icons/ph/play-fill';
	import BlocksIcon from '~icons/ph/squares-four';
	import TracksIcon from '~icons/ph/rows';
	import EyeIcon from '~icons/ph/eye';
	import PauseIcon from '~icons/ph/pause-fill';
	import StartIcon from '~icons/ph/skip-back';
	import PlusIcon from '~icons/ph/plus';
	import FlagIcon from '~icons/ph/flag-fill';
	import CameraIcon from '~icons/ph/video-camera';
	import SunIcon from '~icons/ph/sun';
	import CubeIcon from '~icons/ph/cube';
	import StoryIcon from '~icons/ph/article';
	import AudioIcon from '~icons/ph/waveform';
	import CaretIcon from '~icons/ph/caret-right';
	import ZoomInIcon from '~icons/ph/magnifying-glass-plus';
	import ZoomOutIcon from '~icons/ph/magnifying-glass-minus';
	import MagnetIcon from '~icons/ph/magnet';
	import HelpIcon from '~icons/ph/question';
	import SettingsIcon from '~icons/ph/sliders-horizontal';
	import PencilIcon from '~icons/ph/pencil-simple';
	import {
		MAX_SEQUENCE_SECONDS,
		moveSequenceStop,
		validateSequence,
		type SequenceAnimation,
		type SequenceAudioClip,
		type SequenceDocument,
		type SequenceStop,
		type SequenceStoryClip
	} from './sequence-model';
	import { pruneTourReferences } from './tour-steps';
	import { activeSequenceStop, evaluateSequence } from './sequence-evaluate';
	import { authoredSunSettings, setSunTimeKey, sunTimeInstant } from './sun-time';
	import {
		clamp,
		numeric,
		parseTimecode,
		rounded,
		rulerStep,
		rulerTicks,
		timecode
	} from './timeline-ui';
	import {
		cuesFor,
		environmentTracks,
		instanceFor,
		keyframes,
		modelTracks,
		timelineItems,
		trackId,
		writeAnimation,
		writeKeys,
		type ItemId,
		type TimelineItem,
		type TimelineKey,
		type TimelineTrack
	} from './timeline-ui-tracks';
	import TimelineInspector from './timeline-ui-inspector.svelte';
	import SnapshotTimeline from './snapshot-timeline/SnapshotTimeline.svelte';
	import { scrubDraft } from './studio-fields.svelte';
	import StudioSplitter from './StudioSplitter.svelte';
	import type { StudioPane } from './studio-pane.svelte';

	let {
		layoutPanes,
		standalone = false,
		doc,
		committed,
		time,
		playing,
		waiting = false,
		selectedInstanceId = null,
		onchange,
		onfinishpreview,
		onseek,
		ontoggleplay,
		onpreview,
		oncapturecamera,
		onselectinstance,
		animationClips = {},
		manualStopId = null,
		manualTime = 0,
		onselectstep,
		onopenpanel,
		onmanualseek
	}: {
		standalone?: boolean;
		layoutPanes: {
			height: StudioPane;
			inspectorWidth: StudioPane;
			inspectorHeight: StudioPane;
			labelWidth: StudioPane;
		};
		doc: SequenceDocument;
		committed: SequenceDocument;
		time: number;
		playing: boolean;
		waiting?: boolean;
		selectedInstanceId?: string | null;
		onchange: (
			next: SequenceDocument,
			input?: HTMLElement,
			complete?: (committed: boolean) => void
		) => boolean;
		onfinishpreview: (input: HTMLElement, cancel?: boolean) => void;
		onseek: (seconds: number) => void;
		ontoggleplay: () => void;
		onpreview?: () => void;
		oncapturecamera: (at: number) => void;
		onselectinstance: (id: string) => void;
		animationClips?: Record<string, readonly { name: string; duration: number }[]>;
		manualStopId?: string | null;
		manualTime?: number;
		onselectstep: (stop: SequenceStop) => void;
		onopenpanel: (panel: 'step' | 'story') => void;
		onmanualseek?: (id: string | null, seconds: number) => void;
	} = $props();

	type Row = { track: TimelineTrack; label: string };
	type Selection = { track: TimelineTrack; id?: ItemId };
	type RangeMode = 'move' | 'start' | 'end';
	type Drag = {
		owner: HTMLButtonElement;
		pointer: number;
		x: number;
		scroll: number;
		track: TimelineTrack;
		item: TimelineItem;
		mode: RangeMode;
		range: { start: number; end?: number };
		moved: boolean;
	};

	const uiId = $props.id();
	const stopsRow: Row = { track: { kind: 'stops' }, label: 'Stop markers' };
	const storyRow: Row = { track: { kind: 'story' }, label: 'Story cues' };
	const audioRow: Row = { track: { kind: 'audio' }, label: 'Audio clips' };
	const cameraRow: Row = { track: { kind: 'camera' }, label: 'Camera' };
	const fixedRows = [stopsRow, cameraRow, storyRow, audioRow];
	const sunTimeRow: Row = { track: { kind: 'sun-time' }, label: 'Sun time' };
	const envRows: Row[] = [
		...environmentTracks.map(([field, label]): Row => ({ track: { kind: 'environment', field }, label })),
		sunTimeRow
	];
	let selection = $state<Selection>(stopsRow);
	let previewKeyId = $state<ItemId>();
	const retimed = new WeakMap<
		SequenceDocument,
		{ from: WeakRef<SequenceDocument>; track: TimelineTrack; before: ItemId; after: ItemId }
	>();
	let previousCommitted: SequenceDocument | undefined;
	let zoom = $state<number | null>(null);
	let snap = $state(0.25);
	let timeDraft = $state<string>();
	let hoverTime = $state<number>();
	const stacked = new MediaQuery('(max-width: 850px)');
	let workspaceWidth = $state(1200);
	// Clamp a size saved on a taller display so the stage, its controls and the timeline still fit.
	const heightMax = $derived(
		Math.max(216, (innerHeight.current ?? 800) - (stacked.current ? 160 : 520))
	);
	// Reserve room for the stage and its reading card on a laptop. A saved size wins.
	const height = $derived(
		layoutPanes.height.size(
			144,
			heightMax,
			stacked.current ? 264 : Math.min(264, (innerHeight.current ?? 800) - 560)
		)
	);
	const inspectorMin = $derived(stacked.current ? 144 : 216);
	const inspectorMax = $derived(
		Math.max(inspectorMin, stacked.current ? 480 : Math.min(600, Math.floor(workspaceWidth * 0.48)))
	);
	const inspectorPane = $derived(
		stacked.current ? layoutPanes.inspectorHeight : layoutPanes.inspectorWidth
	);
	const inspectorSize = $derived(
		inspectorPane.size(inspectorMin, inspectorMax, stacked.current ? 264 : 320)
	);
	let scrollLeft = $state(0);
	let visibleWidth = $state(720);
	let scrollHost: HTMLDivElement | undefined = $state();
	const headMax = $derived(Math.max(100, Math.min(360, Math.floor(visibleWidth * 0.48))));
	const headWidth = $derived(
		layoutPanes.labelWidth.size(100, headMax, stacked.current ? 132 : 154)
	);
	let localManualId = $state<string | null>(null);
	let localManualTime = $state(0);
	let moveLinked = $state(true);
	let openEnvironment = $state(false);
	let modelDisclosure = $state<Record<string, boolean>>({});
	let drag = $state<Drag | null>(null);
	let nudge = $state.raw<{
		owner: HTMLButtonElement;
		track: TimelineTrack;
		item: TimelineItem;
		mode: RangeMode;
		range: Drag['range'];
	}>();
	const gesture = $derived(drag?.moved ? drag : nudge);
	const guideTime = $derived(
		gesture?.mode === 'end' ? gesture.range.end : gesture?.range.start ?? hoverTime
	);
	let reorderId = $state<string | null>(null);
	let overId = $state<string | null>(null);
	let inspector = $state<ReturnType<typeof TimelineInspector>>();
	let pending = $state<{ track: TimelineTrack; at: number; clock: string | null } | null>(null);
	let notice = $state('');
	let editMessage = $state('');
	let removeDialog: HTMLDialogElement;
	let removal = $state<{
		item: TimelineItem;
		track: TimelineTrack;
		linked: number;
		manual: boolean;
	} | null>(null);

	const manualStops = $derived(doc.stops.filter(({ time }) => time === null));
	// A new scene acquires its first manual stop after this editor has mounted.
	let showSteps = $state<boolean>();
	const snapshotView = $derived((showSteps ?? manualStops.length > 0) && !pendingEdit());
	const manualStop = $derived(
		manualStops.find(({ id }) => id === (onmanualseek ? manualStopId : localManualId))
	);
	// Playback can change the active stop outside this pane. Never retarget a draft to its clock.
	const manualId = $derived(pendingEdit() ? (pending?.clock ?? null) : (manualStop?.id ?? null));
	let cursor = $derived(manualId ? (onmanualseek ? manualTime : localManualTime) : time);
	// Keep the scale fixed while the last clip on a local clock is being trimmed.
	let clockDoc = $derived(drag || nudge ? committed : doc);
	let manualEnd = $derived(
		manualId
			? Math.max(
					0,
					...[...cuesFor(clockDoc, 'story', manualId), ...cuesFor(clockDoc, 'audio', manualId)].map(
						({ end }) => end
					)
				)
			: 0
	);
	let playbackEnd = $derived(manualId ? manualEnd : doc.duration);
	let duration = $derived(
		manualId ? Math.min(MAX_SEQUENCE_SECONDS, Math.max(5, manualEnd + 2)) : doc.duration
	);
	const trackWidth = $derived(Math.max(1, visibleWidth - headWidth - 24));
	const fitAxis = $derived(trackWidth / duration);
	const maxAxis = $derived(Math.min(384, 8_000_000 / duration));
	let axis = $derived(Math.max(fitAxis, Math.min(zoom ?? fitAxis, maxAxis)));
	let timelineWidth = $derived(duration * axis + 24);
	let step = $derived(rulerStep(axis));
	let ticks = $derived(
		rulerTicks(duration, step, (scrollLeft - 84) / axis, (scrollLeft + visibleWidth) / axis)
	);
	let gridStep = $derived(step * axis);
	const insertion = $derived(boundedTime(cursor, true));
	let selectedTrack = $derived(trackId(selection.track));
	let selectedModel = $derived(instanceFor(doc, selection.track));
	let selectedStop = $derived(
		selection.track.kind === 'stops' ? doc.stops.find(({ id }) => id === selection.id) : undefined
	);
	let trackItems = $derived(timelineItems(doc, selection.track, manualId));
	let selectedItem = $derived(trackItems.find(({ id }) => id === (previewKeyId ?? selection.id)));
	let committedItem = $derived(
		timelineItems(committed, selection.track, manualId).find(({ id }) => id === selection.id)
	);
	let selectedCue = $derived(
		selection.track.kind === 'audio' || selection.track.kind === 'story'
			? doc[selection.track.kind].find(({ id }) => id === selection.id)
			: undefined
	);
	const mainTimes = $derived([
		...doc.cameraKeys.map(({ time }) => time),
		...(doc.sunTimeKeys ?? []).map(({ time }) => time),
		...doc.stops.flatMap(({ time }) => (time === null ? [] : [time])),
		...cuesFor(doc, 'audio', null).map(({ end }) => end),
		...cuesFor(doc, 'story', null).map(({ end }) => end),
		...Object.values(doc.environmentTracks).flatMap((keys) => keys.map(({ time }) => time)),
		...doc.instances.flatMap(({ tracks }) =>
			Object.values(tracks).flatMap((keys) => keys.map(({ time }) => time))
		)
	]);
	const minDuration = $derived(Math.max(0.001, ...mainTimes));

	function reveal(at: number) {
		if (!scrollHost) return;
		const x = at * axis;
		if (x < scrollHost.scrollLeft || x > scrollHost.scrollLeft + trackWidth)
			scrollHost.scrollLeft = Math.max(0, x - trackWidth / 3);
	}

	// Follow seeks from either pane, but leave the viewport alone when an author pans.
	$effect(() => {
		reveal(cursor);
	});

	let previousClock: string | null = null;
	$effect(() => {
		if (previousClock === manualId) return;
		previousClock = manualId;
		untrack(() => {
			cancelDrag();
			void finishNudge(true);
			timeDraft = undefined;
			hoverTime = undefined;
			select(stopsRow.track, manualId ?? undefined);
		});
	});

	$effect(() => {
		if ('instanceId' in selection.track && !selectedModel) select(stopsRow.track);
	});
	$effect(() => {
		const current = committed;
		untrack(() => {
			const previous = previousCommitted;
			previousCommitted = current;
			if (!previous || previous === current) return;
			const redo = retimed.get(current);
			const undo = retimed.get(previous);
			if (
				redo?.from.deref() === previous &&
				trackId(selection.track) === trackId(redo.track) &&
				selection.id === redo.before
			)
				select(redo.track, redo.after);
			else if (
				undo?.from.deref() === current &&
				trackId(selection.track) === trackId(undo.track) &&
				selection.id === undo.after
			)
				select(undo.track, undo.before);
		});
	});
	onDestroy(() => {
		cancelDrag();
		void finishNudge(true);
	});

	function commit(next: SequenceDocument, input?: HTMLInputElement) {
		try {
			if (!onchange(input ? next : validateSequence(next), input)) return false;
			notice = '';
			return true;
		} catch (error) {
			notice = error instanceof Error ? error.message : 'The timeline could not be changed.';
			return false;
		}
	}

	function tryEdit(edit: () => SequenceDocument) {
		try {
			return commit(edit());
		} catch (error) {
			notice = error instanceof Error ? error.message : 'The timeline could not be changed.';
			return false;
		}
	}

	export function pendingEdit(): string | undefined {
		return inspector?.pendingEdit();
	}

	export function reviewPending(): void {
		if (!pendingEdit()) return;
		notice = 'Apply or discard your changes before switching timeline items.';
		void tick().then(() => inspector?.reviewPending());
	}

	function discardPlacement() {
		inspector?.clearDraft();
		pending = null;
		notice = '';
	}

	function select(track: TimelineTrack, id?: ItemId, applied = false) {
		if (!applied && pendingEdit()) {
			reviewPending();
			return false;
		}
		discardPlacement();
		previewKeyId = undefined;
		selection = { track, id };
		const instance = instanceFor(doc, track);
		if (instance && instance.id !== selectedInstanceId) onselectinstance(instance.id);
		return true;
	}

	function useClock(id: string | null, at = 0) {
		if (scrollHost && id !== manualId) scrollHost.scrollLeft = 0;
		if (onmanualseek) onmanualseek(id, at);
		else {
			localManualId = id;
			localManualTime = at;
		}
	}

	function chooseView(view: 'blocks' | 'timeline') {
		if (pendingEdit()) return reviewPending();
		if (snapshotView === (view === 'blocks')) return;
		cancelDrag();
		void finishNudge(true);
		notice = '';
		timeDraft = undefined;
		hoverTime = undefined;
		// Changing the layout must never seek, consume a pause or change clocks.
		showSteps = view === 'blocks';
		void tick().then(() => {
			document.getElementById(`${uiId}-${view}`)?.focus({ preventScroll: true });
			if (view === 'timeline') reveal(cursor);
		});
	}

	function scrub(at: number) {
		if (manualId) useClock(manualId, at);
		else onseek(at);
		reveal(at);
	}

	function visit(item: TimelineItem) {
		if (select(selection.track, item.id)) scrub(item.start);
	}

	function commitTime(input: HTMLInputElement) {
		if (timeDraft === undefined) return;
		const at = parseTimecode(timeDraft);
		timeDraft = undefined;
		if (at === undefined || at > playbackEnd) {
			notice = `Enter seconds or minutes:seconds between 0 and ${timecode(playbackEnd)}.`;
		} else {
			notice = '';
			scrub(at);
		}
		input.value = timecode(cursor);
	}

	function seekKey(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		const increment = event.altKey ? 0.001 : snap || 0.05;
		const at = rounded(cursor + (event.key === 'ArrowLeft' ? -increment : increment));
		scrub(clamp(at, 0, playbackEnd));
	}

	async function changeZoom(next: number | null) {
		const offset = clamp(cursor * axis - scrollLeft, 0, trackWidth);
		zoom = next === null || next <= fitAxis ? null : Math.min(next, maxAxis);
		hoverTime = undefined;
		await tick();
		if (scrollHost) scrollHost.scrollLeft = Math.max(0, cursor * axis - offset);
	}

	function boundedTime(at: number, useSnap: boolean) {
		return clamp(rounded(useSnap && snap ? Math.round(at / snap) * snap : at), 0, duration);
	}

	function pointerTime(event: MouseEvent) {
		const target = event.currentTarget as HTMLElement;
		return boundedTime((event.clientX - target.getBoundingClientRect().left) / axis, !event.altKey);
	}

	function rulerSeek(event: PointerEvent) {
		if (event.button !== 0 || !event.isPrimary) return;
		const ruler = event.currentTarget as HTMLButtonElement;
		ruler.setPointerCapture(event.pointerId);
		rulerMove(event);
	}

	function rulerMove(event: PointerEvent) {
		const ruler = event.currentTarget as HTMLButtonElement;
		hoverTime = pointerTime(event);
		if (ruler.hasPointerCapture(event.pointerId)) scrub(hoverTime);
	}

	function add(track: TimelineTrack, at = insertion) {
		if (manualId && track.kind !== 'story' && track.kind !== 'audio') return;
		if (!select(track)) return;
		if (track.kind === 'camera') {
			oncapturecamera(at);
			selection = { track, id: at };
			return;
		}
		if (track.kind === 'audio' || track.kind === 'story' || track.kind === 'animation') {
			pending = { track, at, clock: manualId };
			return;
		}
		if (track.kind === 'stops') {
			const occupied = doc.stops.find(({ time }) => time === at);
			if (occupied) {
				select(track, occupied.id);
				return;
			}
			const stop: SequenceStop = {
				id: crypto.randomUUID(),
				label: `Stop ${doc.stops.length + 1}`,
				time: at,
				mode: 'wait'
			};
			if (commit({ ...doc, stops: [...doc.stops, stop] })) select(track, stop.id);
			return;
		}
		const keys = keyframes(doc, track);
		if (keys.some(({ time }) => time === at)) {
			select(track, at);
			return;
		}
		const scene = evaluateSequence(doc, at);
		const sun = authoredSunSettings(scene.environment.sun);
		if (track.kind === 'sun-time') {
			const instant = scene.sunTimeUTC !== undefined
				? Math.round(scene.sunTimeUTC / 60_000) * 60_000
				: sunTimeInstant(sun?.date ?? new Date().toISOString().slice(0, 10), sun?.minutesUTC ?? 720);
			if (instant !== null && commit(setSunTimeKey(doc, at, instant))) select(track, at);
			return;
		}
		const instance =
			track.kind === 'model'
				? scene.instances.find(({ id }) => id === track.instanceId)
				: undefined;
		const value =
			track.kind === 'environment'
				? track.field === 'sun' ? sun : scene.environment[track.field]
				: track.kind === 'model'
					? instance?.[track.field]
					: undefined;
		if (value === undefined) return;
		if (commit(writeKeys(doc, track, [...keys, { time: at, value }]))) select(track, at);
	}

	function addManualStop() {
		if (pendingEdit()) return reviewPending();
		const stop: SequenceStop = {
			id: crypto.randomUUID(),
			label: `Stop ${doc.stops.length + 1}`,
			time: null,
			mode: 'wait'
		};
		if (commit({ ...doc, stops: [...doc.stops, stop] })) select(stopsRow.track, stop.id);
	}

	function patchStop(stop: SequenceStop, updated: SequenceStop) {
		if (
			updated.time !== null &&
			updated.time !== stop.time &&
			doc.stops.some(({ id, time }) => id !== stop.id && time === updated.time)
		) {
			notice = 'Another stop marker already occupies that time.';
			return;
		}
		if (stop.time === updated.time) {
			commit({ ...doc, stops: doc.stops.map((entry) => (entry.id === stop.id ? updated : entry)) });
			return;
		}
		if (stop.time !== null && updated.time !== null) {
			tryEdit(() => {
				const next = moveSequenceStop(doc, stop.id, updated.time!, moveLinked);
				return {
					...next,
					stops: next.stops.map((entry) => (entry.id === stop.id ? updated : entry))
				};
			});
			return;
		}
		// Changing scope preserves each linked cue's offset from the marker.
		const delta = (updated.time ?? 0) - (stop.time ?? 0);
		const shift = <T extends SequenceAudioClip | SequenceStoryClip>(cue: T): T =>
			cue.stopId === stop.id
				? { ...cue, start: rounded(cue.start + delta), end: rounded(cue.end + delta) }
				: cue;
		if (
			[...doc.audio, ...doc.story].some((cue) => {
				if (cue.stopId !== stop.id) return false;
				const moved = shift(cue);
				return (
					moved.start < 0 ||
					moved.end > (updated.time === null ? MAX_SEQUENCE_SECONDS : doc.duration)
				);
			})
		) {
			notice =
				'Changing clocks would move a linked cue outside its timeline. Move or unlink that cue first.';
			return;
		}
		if (
			commit({
				...doc,
				stops: doc.stops.map((entry) => (entry.id === stop.id ? updated : entry)),
				audio: doc.audio.map(shift),
				story: doc.story.map(shift)
			}) &&
			manualId === stop.id
		)
			useClock(null);
	}

	function writeCue(cue: SequenceAudioClip | SequenceStoryClip, input?: HTMLInputElement) {
		if (pending?.clock && !manualStops.some(({ id }) => id === pending?.clock)) {
			notice = 'The original stop clock is no longer available.';
			return;
		}
		const success =
			'title' in cue
				? commit(
						{
							...doc,
							story: doc.story.some(({ id }) => id === cue.id)
								? doc.story.map((entry) => (entry.id === cue.id ? cue : entry))
								: [...doc.story, cue]
						},
						input
					)
				: commit(
						{
							...doc,
							audio: doc.audio.some(({ id }) => id === cue.id)
								? doc.audio.map((entry) => (entry.id === cue.id ? cue : entry))
								: [...doc.audio, cue]
						},
						input
					);
		if (success && !input) select({ kind: 'title' in cue ? 'story' : 'audio' }, cue.id, true);
	}

	function writeKey(track: TimelineTrack, id: ItemId, next: TimelineKey, input?: HTMLInputElement) {
		const keys = keyframes(doc, track);
		if (next.time !== id && keys.some(({ time }) => time === next.time)) {
			notice = 'A keyframe already occupies that time.';
			return;
		}
		if (
			commit(
				writeKeys(
					doc,
					track,
					keys.map((key) => (key.time === id ? next : key))
				),
				input
			) &&
			!input
		)
			select(track, next.time, true);
	}

	function setAnimation(
		track: TimelineTrack,
		item: TimelineItem | undefined,
		start: number,
		end: number,
		value: SequenceAnimation,
		input?: HTMLInputElement
	) {
		if (track.kind !== 'animation') return;
		if (!instanceFor(doc, track)) {
			notice = 'The model for this animation is no longer available.';
			return;
		}
		if (item?.start === start && item.end === end) {
			// A clip property edit is not a range edit. Keep its separator and neighbouring keys.
			commit(
				{
					...doc,
					instances: doc.instances.map((model) =>
						model.id === track.instanceId
							? {
									...model,
									tracks: {
										...model.tracks,
										animation: model.tracks.animation?.map((key) =>
											key.time === start ? { ...key, value } : key
										)
									}
								}
							: model
					)
				},
				input
			);
			return;
		}
		if (end <= start) {
			notice = 'An animation needs room for a positive range.';
			return;
		}
		if (tryEdit(() => writeAnimation(doc, track, item, { start, end, value })))
			select(track, start, true);
	}

	function previewRetime(
		start: number,
		end: number | undefined,
		input: HTMLElement,
		keepLength = false
	) {
		if (pendingEdit()) return reviewPending();
		const { track, id } = selection;
		const base = committed;
		const original = committedItem;
		if (!original) return;
		if (keepLength && original.end !== undefined) end = start + (original.end - original.start);
		if (start === original.start && end === original.end) {
			onfinishpreview(input, true);
			notice = '';
			return;
		}
		try {
			let next = base;
			let nextId = original.id;
			if (track.kind === 'stops') {
				if (base.stops.some((stop) => stop.id !== id && stop.time === start))
					throw new Error('Another stop marker already occupies that time.');
				next = moveSequenceStop(base, String(id), start, moveLinked);
			} else if (track.kind === 'animation' && original.animation && end !== undefined) {
				if (end <= start) throw new Error('An animation needs room for a positive range.');
				next = writeAnimation(base, track, original, { start, end, value: original.animation });
				nextId = start;
			} else if ((track.kind === 'audio' || track.kind === 'story') && end !== undefined) {
				if (end <= start) throw new Error('A cue needs room for a positive range.');
				if (track.kind === 'audio')
					next = {
						...base,
						audio: base.audio.map((cue) => (cue.id === id ? { ...cue, start, end } : cue))
					};
				else
					next = {
						...base,
						story: base.story.map((cue) => (cue.id === id ? { ...cue, start, end } : cue))
					};
			} else if (original.key) {
				const keys = keyframes(base, track);
				if (keys.some((key) => key.time === start && key.time !== id))
					throw new Error('A keyframe already occupies that time.');
				next = writeKeys(
					base,
					track,
					keys.map((key) => (key.time === id ? { ...key, time: start } : key))
				);
				nextId = start;
			}
			onchange(next, input, (applied) => {
				previewKeyId = undefined;
				if (!applied) return;
				editMessage = `${original.label}: ${timecode(start)}${end === undefined ? '' : ` to ${timecode(end)}`}`;
				if (nextId !== original.id && committed !== base)
					retimed.set(committed, {
						from: new WeakRef(base),
						track,
						before: original.id,
						after: nextId
					});
				if (trackId(selection.track) === trackId(track) && selection.id === id)
					select(track, nextId);
			});
			previewKeyId = nextId;
			notice = '';
		} catch (error) {
			// A temporary collision while dragging must not become the committed edit.
			onfinishpreview(input, true);
			notice = error instanceof Error ? error.message : 'The timeline could not be changed.';
		}
	}

	function shifted(item: TimelineItem, mode: RangeMode, delta: number, snapTime: boolean) {
		if (item.end === undefined) return { start: boundedTime(item.start + delta, snapTime) };
		if (mode === 'end')
			return {
				start: item.start,
				end: clamp(boundedTime(item.end + delta, snapTime), item.start + 0.001, duration)
			};
		if (mode === 'start')
			return {
				start: clamp(boundedTime(item.start + delta, snapTime), 0, item.end - 0.001),
				end: item.end
			};
		const length = item.end - item.start;
		const start = clamp(boundedTime(item.start + delta, snapTime), 0, duration - length);
		return { start, end: Math.min(duration, start + length) };
	}

	function startDrag(event: PointerEvent, track: TimelineTrack, item: TimelineItem) {
		if (event.button !== 0 || !event.isPrimary) return;
		if (!select(track, item.id)) return;
		const target = event.currentTarget as HTMLButtonElement;
		const handle = (event.target as HTMLElement).dataset.edge;
		hoverTime = undefined;
		target.focus({ preventScroll: true });
		target.setPointerCapture(event.pointerId);
		drag = {
			owner: target,
			pointer: event.pointerId,
			x: event.clientX,
			scroll: scrollHost?.scrollLeft ?? 0,
			track,
			item,
			mode: handle === 'start' || handle === 'end' ? handle : 'move',
			range: item,
			moved: false
		};
	}

	function moveDrag(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		const dx = event.clientX - drag.x + (scrollHost?.scrollLeft ?? 0) - drag.scroll;
		if (Math.abs(dx) < 3 && !drag.moved) return;
		drag.moved = true;
		const range = shifted(drag.item, drag.mode, dx / axis, !event.altKey);
		if (drag.range.start === range.start && drag.range.end === range.end) return;
		drag.range = range;
		previewRetime(range.start, range.end, drag.owner);
	}

	function endDrag(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		moveDrag(event);
		const owner = drag.owner;
		drag = null;
		onfinishpreview(owner);
	}

	function cancelDrag() {
		if (!drag) return;
		const owner = drag.owner;
		drag = null;
		onfinishpreview(owner, true);
	}

	async function finishNudge(cancel = false, focus = false) {
		if (!nudge) return;
		const owner = nudge.owner;
		nudge = undefined;
		onfinishpreview(owner, cancel);
		if (focus) {
			await tick();
			scrollHost?.querySelector<HTMLButtonElement>('.item[aria-pressed="true"]')?.focus();
		}
	}

	function itemKey(event: KeyboardEvent, track: TimelineTrack, item: TimelineItem) {
		if (event.key === 'Enter') {
			event.preventDefault();
			if (select(track, item.id)) scrub(item.start);
		} else if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault();
			requestRemoval(track, item);
		} else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			const owner = event.currentTarget as HTMLButtonElement;
			if (nudge?.owner !== owner) {
				if (!select(track, item.id)) return;
				nudge = { owner, track, item, mode: 'move', range: item };
			}
			const direction = event.key === 'ArrowLeft' ? -1 : 1;
			const mode = item.end === undefined || !event.shiftKey ? 'move' : event.altKey ? 'start' : 'end';
			const increment = event.altKey && !event.shiftKey ? 0.001 : snap || 0.05;
			const range = shifted({ ...item, ...nudge.range }, mode, direction * increment, false);
			nudge = { ...nudge, mode, range };
			reveal(mode === 'end' ? range.end ?? range.start : range.start);
			previewRetime(range.start, range.end, owner);
		} else if (event.key === 'Escape' && (drag || nudge)) {
			event.preventDefault();
			cancelDrag();
			void finishNudge(true, true);
		}
	}

	function requestRemoval(track: TimelineTrack, item: TimelineItem) {
		if (pendingEdit()) return reviewPending();
		const linked =
			track.kind === 'stops'
				? [...doc.story, ...doc.audio].filter(({ stopId }) => stopId === item.id).length
				: 0;
		const manual =
			track.kind === 'stops' && doc.stops.some(({ id, time }) => id === item.id && time === null);
		removal = { track, item, linked, manual };
		removeDialog.showModal();
	}

	function confirmRemoval() {
		if (!removal) return;
		const { track, item } = removal;
		const success = tryEdit(() => {
			if (track.kind === 'animation') return writeAnimation(doc, track, item);
			if (track.kind === 'stops') {
				const unlink = <T extends SequenceAudioClip | SequenceStoryClip>(cue: T): T =>
					cue.stopId === item.id ? { ...cue, stopId: undefined } : cue;
				return pruneTourReferences({
					...doc,
					stops: doc.stops.filter(({ id }) => id !== item.id),
					audio: removal?.manual
						? doc.audio.filter(({ stopId }) => stopId !== item.id)
						: doc.audio.map(unlink),
					story: removal?.manual
						? doc.story.filter(({ stopId }) => stopId !== item.id)
						: doc.story.map(unlink)
				});
			}
			if (track.kind === 'audio')
				return { ...doc, audio: doc.audio.filter(({ id }) => id !== item.id) };
			if (track.kind === 'story')
				return { ...doc, story: doc.story.filter(({ id }) => id !== item.id) };
			return writeKeys(
				doc,
				track,
				keyframes(doc, track).filter(({ time }) => time !== item.id)
			);
		});
		removeDialog.close();
		if (success) {
			if (track.kind === 'stops' && item.id === manualId) useClock(null);
			select(track);
		}
	}

	function reorder(source: string, index: number) {
		const from = doc.instances.findIndex(({ id }) => id === source);
		if (from < 0 || index < 0 || index >= doc.instances.length || from === index) return;
		const instances = [...doc.instances];
		instances.splice(index, 0, instances.splice(from, 1)[0]);
		commit({ ...doc, instances });
	}

	function reorderManualStop(id: string, order: number) {
		const manual = doc.stops.filter(({ time }) => time === null);
		const from = manual.findIndex((entry) => entry.id === id);
		if (from < 0 || from === order) return;
		manual.splice(order, 0, manual.splice(from, 1)[0]);
		let next = 0;
		commit({
			...doc,
			stops: doc.stops.map((entry) => (entry.time === null ? manual[next++] : entry))
		});
	}

	function rowItems(track: TimelineTrack) {
		// Keep the focused/captured button mounted while its temporary time changes.
		const moving = drag ?? nudge;
		const source = moving && trackId(moving.track) === trackId(track) ? committed : doc;
		return timelineItems(source, track, manualId);
	}

	function dragPosition(track: TimelineTrack, item: TimelineItem) {
		const gesture = drag ?? nudge;
		return gesture?.item.id === item.id && trackId(gesture.track) === trackId(track)
			? gesture.range
			: item;
	}

	function percent(value: number, min: number, max: number) {
		return `${max > min ? ((clamp(value, min, max) - min) / (max - min)) * 100 : 0}%`;
	}

	/** Close a disclosure menu on an outside press, Escape or a completed action inside it. */
	function dismissable(menu: HTMLDetailsElement) {
		const outside = (event: PointerEvent) => {
			if (menu.open && !menu.contains(event.target as Node)) menu.open = false;
		};
		const key = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || !menu.open) return;
			event.stopPropagation();
			menu.open = false;
			menu.querySelector('summary')?.focus();
		};
		const action = (event: MouseEvent) => {
			if ((event.target as HTMLElement).closest('.menu-action')) menu.open = false;
		};
		document.addEventListener('pointerdown', outside, true);
		menu.addEventListener('keydown', key);
		menu.addEventListener('click', action);
		return () => {
			document.removeEventListener('pointerdown', outside, true);
			menu.removeEventListener('keydown', key);
			menu.removeEventListener('click', action);
		};
	}

	function activeLabel(track: TimelineTrack) {
		if (track.kind === 'sun-time') return sunTimeRow.label;
		if (track.kind === 'environment')
			return (
				envRows.find(({ track: row }) => trackId(row) === trackId(track))?.label ?? 'Environment'
			);
		if (track.kind === 'model')
			return modelTracks.find(([field]) => field === track.field)?.[1] ?? 'Model';
		if (track.kind === 'animation') return 'Embedded animation';
		return fixedRows.find(({ track: row }) => row.kind === track.kind)?.label ?? 'Timeline';
	}
</script>

{#snippet lane({ track, label }: Row, nested = false)}
	{@const items = rowItems(track)}
	{@const key = trackId(track)}
	{@const levels = Math.max(1, ...items.map(({ level }) => level + 1))}
	{@const spanItems = (drag || nudge) && selectedTrack === key ? trackItems : items}
	{@const addLabel = track.kind === 'camera'
		? `${items.some((item) => item.start === insertion) ? 'Replace' : 'Capture'} camera key`
		: `Add to ${label}`}
	<div
		class="lane"
		class:current={selectedTrack === key}
		class:nested
		data-kind={track.kind}
		style:--levels={levels}
	>
		<div class="lane-label">
			<button
				class="label-button"
				aria-pressed={selectedTrack === key}
				onclick={() => select(track)}
				data-studio-tip={label}
			>
				{#if track.kind === 'stops'}<FlagIcon aria-hidden="true" />
				{:else if track.kind === 'camera'}<CameraIcon aria-hidden="true" />
				{:else if track.kind === 'audio'}<AudioIcon aria-hidden="true" />
				{:else if track.kind === 'story'}<StoryIcon aria-hidden="true" />
				{:else if track.kind === 'sun-time'}<SunIcon aria-hidden="true" />
				{:else}<span class="property-dot" aria-hidden="true"></span>{/if}
				<span>{label}</span>
			</button>
			<button
				class="lane-add"
				data-studio-tip=""
				aria-label={`${addLabel} at ${timecode(insertion)}`}
				onclick={() => add(track)}><PlusIcon aria-hidden="true" /></button
			>
		</div>
		<div class="lane-body">
			{#if spanItems.length > 1 && spanItems[0].key}
				<span
					class="key-span"
					aria-hidden="true"
					style:left={`${spanItems[0].start * axis}px`}
					style:width={`${(spanItems[spanItems.length - 1].start - spanItems[0].start) * axis}px`}
				></span>
			{/if}
			<button
				class="lane-empty"
				aria-label={`Jump to a time on ${label}`}
				tabindex="-1"
				onpointermove={(event) => {
					if (event.pointerType !== 'touch') hoverTime = pointerTime(event);
				}}
				onpointerleave={() => (hoverTime = undefined)}
				onclick={(event) => {
					if (select(track)) scrub(pointerTime(event));
				}}
				ondblclick={(event) => add(track, pointerTime(event))}
			></button>
			{#each items as item, index (item.id)}
				{@const position = dragPosition(track, item)}
				{@const range = position.end !== undefined}
				{@const at = timecode(position.start)}
				<button
					type="button"
					class="item"
					class:range
					class:marker={track.kind === 'stops'}
					class:wait={item.wait}
					aria-pressed={selectedTrack === key &&
						((drag || nudge ? selection.id : previewKeyId) ?? selection.id) === item.id}
					aria-label={`${label}: ${item.label}, ${at}${range ? ` to ${timecode(position.end!)}` : ''}${item.wait ? ', wait for Next' : ''}`}
					aria-describedby={`${uiId}-item-help`}
					data-studio-tip={`${item.label} · ${at}${range ? ` to ${timecode(position.end!)}` : ''}${item.wait ? ' · Wait for Next' : ''}. Double-click to preview.`}
					style:left={`${position.start * axis}px`}
					style:--level={item.level}
					style:--item-width={range
						? `${Math.max(14, (position.end! - position.start) * axis)}px`
						: '24px'}
					onclick={(event) => {
						if (!event.detail) select(track, item.id);
					}}
					ondblclick={() => scrub(item.start)}
					onpointerdown={(event) => startDrag(event, track, item)}
					onpointermove={moveDrag}
					onpointerup={endDrag}
					onpointercancel={cancelDrag}
					onlostpointercapture={cancelDrag}
					onkeydown={(event) => itemKey(event, track, item)}
					onkeyup={(event) => {
						if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
							void finishNudge(false, true);
					}}
					onblur={() => {
						if (nudge) void finishNudge();
					}}
				>
					{#if range}
						<span class="edge" data-edge="start" aria-hidden="true"></span>
						<span class="item-text">{item.linked ? '↳ ' : ''}{item.label}</span>
						<span class="edge" data-edge="end" aria-hidden="true"></span>
					{:else if track.kind === 'stops'}
						<FlagIcon aria-hidden="true" />
						{@const space = ((items[index + 1]?.start ?? duration) - position.start) * axis - 28}
						{#if space >= 32}
							<span class="marker-name" aria-hidden="true" style:max-width={`${space}px`}>
								{item.label}
							</span>
						{/if}
					{:else}
						<span class="diamond" aria-hidden="true"></span>
					{/if}
				</button>
			{/each}
			{#if track.kind === 'stops' && !items.length}<span class="lane-tip"
					>Add a stop at the playhead</span
				>{/if}
			<span class="needle" aria-hidden="true"></span>
		</div>
	</div>
{/snippet}

{#snippet viewMenu()}
	<div class="views" role="group" aria-label="Tour view">
		<button
			type="button"
			id={`${uiId}-blocks`}
			aria-pressed={snapshotView}
			data-studio-tip="Compare settings side by side, one column per step"
			onclick={() => chooseView('blocks')}
		><BlocksIcon aria-hidden="true" /> Blocks</button>
		<button
			type="button"
			id={`${uiId}-timeline`}
			aria-pressed={!snapshotView}
			data-studio-tip="Time camera moves, stories and audio in seconds"
			onclick={() => chooseView('timeline')}
		><TracksIcon aria-hidden="true" /> Timeline</button>
	</div>
	{#if !snapshotView && manualStops.length}
		{@const view = manualId ? `local:${manualId}` : 'main'}
		<div class="clock">
			<label for={`${uiId}-clock`}>
				<span class="visually-hidden">Timeline scope</span>
				<select
					id={`${uiId}-clock`}
					data-studio-tip="Edit the main sequence or clips on one manual step"
					class:local={!!manualId}
					value={view}
					onchange={(event) => {
						if (pendingEdit()) {
							event.currentTarget.value = view;
							return reviewPending();
						}
						const next = event.currentTarget.value;
						if (next !== view) useClock(next === 'main' ? null : next.slice('local:'.length));
					}}
				>
					<option value="main">Main sequence</option>
					<optgroup label="Manual steps">
						{#each manualStops as stop (stop.id)}
							<option value={`local:${stop.id}`}>{stop.label} · Local</option>
						{/each}
					</optgroup>
				</select>
			</label>
			{#if manualId}
				<button class="ghost" onclick={() => select(stopsRow.track, manualId!)}>
					<PencilIcon aria-hidden="true" /> Edit stop
				</button>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet inspectorSplitter()}
	<StudioSplitter
		class="timeline-inspector-split"
		label="Resize timeline inspector"
		controls={snapshotView ? 'snapshot-fields' : 'timeline-ui-inspector'}
		axis={stacked.current ? 'y' : 'x'}
		reverse={!stacked.current}
		value={inspectorSize}
		min={inspectorMin}
		max={inspectorMax}
		onresize={inspectorPane.resize}
	/>
{/snippet}

{#snippet tracksSplitter()}
	{#if stacked.current}
		<StudioSplitter
			class="timeline-height-split"
			label="Resize timeline tracks height"
			controls={snapshotView ? 'snapshot-grid' : `${uiId}-tracks`}
			axis="y"
			value={height}
			min={144}
			max={heightMax}
			onresize={layoutPanes.height.resize}
		/>
	{:else}
		{@render inspectorSplitter()}
	{/if}
{/snippet}

{#snippet playback()}
	{#if snapshotView && manualStops.length && !playing && !waiting && (manualStop ? manualEnd === 0 : !mainTimes.length)}
		{@const step = manualStop ?? manualStops[0]}
		<button
			type="button"
			class="ghost"
			data-studio-tip={onpreview ? 'Preview in the reader' : `Preview ${step.label} on the stage`}
			onclick={onpreview ?? (() => onselectstep(step))}
		>
			<EyeIcon aria-hidden="true" /> Preview step
		</button>
	{:else}
		<button
			type="button"
			class="play"
			disabled={!playing && !!manualId && (!onmanualseek || manualEnd === 0)}
			data-studio-tip={!playing && waiting ? undefined : manualId && manualEnd === 0
				? 'Add a clip before playing this stop'
				: ''}
			aria-label={playing ? 'Pause' : waiting ? 'Next' : manualId ? 'Play this stop' : 'Play timeline'}
			onclick={ontoggleplay}
		>
			{#if playing}<PauseIcon aria-hidden="true" />{:else if waiting}<span>Next</span
				>{:else}<PlayIcon aria-hidden="true" />{/if}
		</button>
	{/if}
{/snippet}

{#snippet timedTimeline()}
	<header class="toolbar">
		<h2 class="visually-hidden">Timeline</h2>
		<span class="visually-hidden" id={`${uiId}-item-help`}>
			Press Space to select or Enter to preview. Use left and right arrows to move, or hold Alt
			to move by one millisecond.
		</span>
		{@render viewMenu()}
		<div class="transport">
			{@render playback()}
			<button
				class="ghost icon"
				data-studio-tip=""
				aria-label="Jump to start"
				onclick={() => scrub(0)}><StartIcon aria-hidden="true" /></button
			>
			<div class="timecode">
				<input
					type="text"
					aria-label="Go to time"
					aria-describedby={`${uiId}-time-help`}
					data-studio-tip="Go to time · Enter seconds or minutes:seconds"
					disabled={playbackEnd === 0}
					value={timeDraft ?? timecode(cursor)}
					onfocus={(event) => event.currentTarget.select()}
					oninput={(event) => (timeDraft = event.currentTarget.value)}
					onblur={(event) => commitTime(event.currentTarget)}
					onkeydown={(event) => {
						if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
						event.preventDefault();
						if (event.key === 'Escape') timeDraft = undefined;
						event.currentTarget.blur();
					}}
				/>
				<span class="duration"> / {timecode(playbackEnd)}</span>
			</div>
			<span class="visually-hidden" id={`${uiId}-time-help`}>
				Enter seconds or minutes:seconds, with up to three decimal places.
			</span>
			<span class="visually-hidden" id={`${uiId}-seek-help`}>
				Use left and right arrows to seek. Hold Alt to move by one millisecond.
			</span>
			<input
				type="range"
				class="scrub"
				aria-label={manualId ? 'Stop local playback position' : 'Sequence playback position'}
				aria-valuetext={`${rounded(cursor)} seconds`}
				aria-describedby={`${uiId}-seek-help`}
				min="0"
				max={playbackEnd}
				step="any"
				disabled={playbackEnd === 0}
				value={cursor}
				style:--progress={percent(cursor, 0, playbackEnd)}
				oninput={(event) => scrub(event.currentTarget.valueAsNumber)}
				onkeydown={seekKey}
			/>
		</div>
		<div class="tools">
			<label class="snap" class:enabled={snap > 0} data-studio-tip="Snap to intervals · Hold Alt to move freely">
				<MagnetIcon aria-hidden="true" />
				<span>Snap</span>
				<select aria-label="Snap interval" bind:value={snap}>
					<option value={0}>Off</option>
					<option value={0.01}>0.01 s</option>
					<option value={0.05}>0.05 s</option>
					<option value={0.25}>0.25 s</option>
					<option value={0.5}>0.5 s</option>
					<option value={1}>1 s</option>
				</select>
			</label>
			<div class="zoom">
				<button
					class="ghost icon"
					data-studio-tip=""
					aria-label="Zoom timeline out"
					disabled={axis <= fitAxis}
					onclick={() => changeZoom(axis / 2)}
					><ZoomOutIcon aria-hidden="true" /></button
				>
				<button
					class="ghost fit"
					data-studio-tip=""
					aria-label="Fit whole timeline"
					disabled={axis <= fitAxis}
					onclick={() => changeZoom(null)}>Fit</button>
				<button
					class="ghost icon"
					data-studio-tip=""
					aria-label="Zoom timeline in"
					disabled={axis >= maxAxis}
					onclick={() => changeZoom(axis * 2)}
					><ZoomInIcon aria-hidden="true" /></button
				>
			</div>
			<details class="menu" {@attach dismissable}>
				<summary
					class="ghost icon"
					data-studio-tip=""
					aria-label="Mouse and keyboard tips"><HelpIcon aria-hidden="true" /></summary
				>
				<div class="menu-panel tips">
					<h3>Working with the timeline</h3>
					<dl>
						<dt>Time display</dt>
						<dd>Type seconds or minutes:seconds to jump</dd>
						<dt>Playback slider</dt>
						<dd>Use ← → to seek, or Alt + ← → for 1 ms</dd>
						<dt>Drag</dt>
						<dd>Move a clip, key or marker</dd>
						<dt>Drag an edge</dt>
						<dd>Trim a clip</dd>
						<dt>Alt + click or drag</dt>
						<dd>Ignore snapping</dd>
						<dt>Double-click a lane</dt>
						<dd>Add at that time</dd>
						<dt>Double-click or <kbd>Enter</kbd></dt>
						<dd>Move the playhead to it</dd>
						<dt><kbd>←</kbd> <kbd>→</kbd></dt>
						<dd>Nudge the selection, or hold Alt for 1 ms</dd>
						<dt><kbd>Shift</kbd> <kbd>←</kbd> <kbd>→</kbd></dt>
						<dd>Trim the end</dd>
						<dt><kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>←</kbd> <kbd>→</kbd></dt>
						<dd>Trim the start</dd>
						<dt><kbd>Delete</kbd></dt>
						<dd>Remove the selection</dd>
						<dt><kbd>Esc</kbd></dt>
						<dd>Cancel a drag or nudge</dd>
						<dt><kbd>Alt</kbd> <kbd>↑</kbd> <kbd>↓</kbd></dt>
						<dd>Reorder a model</dd>
					</dl>
				</div>
			</details>
			<details class="menu" {@attach dismissable}>
				<summary class="ghost icon" data-studio-tip="" aria-label="Timeline settings"
					><SettingsIcon aria-hidden="true" /></summary
				>
				<div class="menu-panel settings">
					{#if !manualId}
						<button class="menu-action" onclick={addManualStop}
							><PlusIcon aria-hidden="true" /> New manual stop</button
						>
						<label class="field" for={`${uiId}-duration`}
							>Length
							<span class="unit"
								><input
									id={`${uiId}-duration`}
									type="number"
									title="Sequence length, in seconds"
									min={minDuration}
									max={MAX_SEQUENCE_SECONDS}
									step="any"
									value={duration}
									{@attach scrubDraft(0.05, true)}
									onchange={(event) =>
										numeric(event.currentTarget, duration, (value) => {
											if (commit({ ...doc, duration: value }) && cursor > value) scrub(value);
										})}
								/> s</span
							>
						</label>
					{/if}
					<label class="field" for={`${uiId}-height`}
						>Height <input
							id={`${uiId}-height`}
							type="range"
							min="144"
							max={heightMax}
							value={height}
							style:--progress={percent(height, 144, heightMax)}
							oninput={(event) =>
								layoutPanes.height.resize(event.currentTarget.valueAsNumber, false)}
							onchange={(event) => layoutPanes.height.resize(event.currentTarget.valueAsNumber)}
						/></label
					>
				</div>
			</details>
		</div>
	</header>

	<div id={`${uiId}-workspace`} class="workspace">
		<div id={`${uiId}-tracks`} class="track-workspace">
			<div
				class="track-scroll"
				bind:this={scrollHost}
				bind:clientWidth={visibleWidth}
				onscroll={(event) => (scrollLeft = event.currentTarget.scrollLeft)}
			>
				<div
					class="track-grid"
					style:--timeline-width={`${timelineWidth}px`}
					style:--grid-step={`${gridStep}px`}
					style:--cursor={`${cursor * axis}px`}
				>
					<div class="ruler-line">
						<div id={`${uiId}-labels`} class="ruler-label">
							Tracks
							<StudioSplitter
								class="track-label-split"
								label="Resize track labels"
								controls={`${uiId}-labels`}
								value={headWidth}
								min={100}
								max={headMax}
								onresize={layoutPanes.labelWidth.resize}
							/>
						</div>
						<button
							class="ruler"
							tabindex="-1"
							aria-label="Scrub the timeline ruler"
							onpointerdown={rulerSeek}
							onpointermove={rulerMove}
							onpointerleave={() => (hoverTime = undefined)}
							onlostpointercapture={() => (hoverTime = undefined)}
						>
							{#each ticks as tick (tick)}
								{#if (duration - tick) * axis > 52}
									<span class="tick" aria-hidden="true" style:left={`${tick * axis}px`}
										>{tick === 0 ? '0' : `${tick} s`}</span
									>
								{/if}
							{/each}
							<span class="tick finish" aria-hidden="true">{rounded(duration)} s</span>
							<span class="needle head" aria-hidden="true"></span>
							{#if guideTime !== undefined}
								<span
									class="guide-time"
									aria-hidden="true"
									style:left={`${clamp(guideTime * axis, scrollLeft + 38, scrollLeft + trackWidth - 38)}px`}
								>{timecode(guideTime)}</span>
							{/if}
						</button>
					</div>
					{#if manualId}
						{@render lane(storyRow)}
						{@render lane(audioRow)}
						<p class="clock-hint">Only clips linked to this manual stop appear on this clock.</p>
					{:else}
						{#each fixedRows as row (row.track.kind)}
							{@render lane(row)}
						{/each}
						{#each doc.instances as instance, index (instance.id)}
							{@const expanded =
								modelDisclosure[instance.id] ??
								(selectedInstanceId === instance.id || (!selectedInstanceId && index === 0))}
							<div class="group" class:over={overId === instance.id}>
								<div class="group-label" class:scoped={selectedInstanceId === instance.id}>
									<button
										class="disclosure"
										data-studio-tip=""
										aria-label={`${expanded ? 'Collapse' : 'Expand'} ${instance.label}`}
										aria-expanded={expanded}
										onclick={() => (modelDisclosure[instance.id] = !expanded)}
									>
										<CaretIcon aria-hidden="true" />
									</button>
									<button
										class="group-name"
										draggable={doc.instances.length > 1}
										title={`${instance.label} · Drag to reorder, or use Alt and arrow keys`}
										aria-pressed={selectedInstanceId === instance.id}
										onclick={() =>
											select({ kind: 'model', instanceId: instance.id, field: 'position' })}
										ondragstart={(event) => {
											reorderId = instance.id;
											event.dataTransfer?.setData('text/plain', instance.id);
										}}
										ondragover={(event) => {
											if (reorderId && reorderId !== instance.id) {
												event.preventDefault();
												overId = instance.id;
											}
										}}
										ondragleave={() => {
											if (overId === instance.id) overId = null;
										}}
										ondrop={(event) => {
											if (!reorderId) return;
											event.preventDefault();
											reorder(reorderId, index);
											reorderId = null;
											overId = null;
										}}
										ondragend={() => {
											reorderId = null;
											overId = null;
										}}
										onkeydown={(event) => {
											if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
												event.preventDefault();
												reorder(instance.id, index + (event.key === 'ArrowUp' ? -1 : 1));
											}
										}}
									>
										<CubeIcon aria-hidden="true" /><span>{instance.label}</span>
									</button>
								</div>
								<div class="group-body">
									<span class="needle" aria-hidden="true"></span>
								</div>
							</div>
							{#if expanded}
								{#each modelTracks as [field, label] (field)}
									{@render lane(
										{ track: { kind: 'model', instanceId: instance.id, field }, label },
										true
									)}
								{/each}
								{@render lane(
									{ track: { kind: 'animation', instanceId: instance.id }, label: 'Animation' },
									true
								)}
							{/if}
						{/each}
						<div class="group">
							<div class="group-label">
								<button
									class="disclosure"
									data-studio-tip=""
									aria-label={`${openEnvironment ? 'Collapse' : 'Expand'} environment`}
									aria-expanded={openEnvironment}
									onclick={() => (openEnvironment = !openEnvironment)}
									><CaretIcon aria-hidden="true" /></button
								>
								<button
									class="group-name"
									aria-expanded={openEnvironment}
									onclick={() => (openEnvironment = !openEnvironment)}
									><SunIcon aria-hidden="true" /> Environment</button
								>
							</div>
							<div class="group-body">
								<span class="needle" aria-hidden="true"></span>
							</div>
						</div>
						{#if openEnvironment}
							{#each envRows as row (trackId(row.track))}
								{@render lane(row, true)}
							{/each}
						{/if}
					{/if}
					{#if guideTime !== undefined}
						<span
							class="guide"
							aria-hidden="true"
							style:left={`calc(var(--label-width) + 12px + ${guideTime * axis}px)`}
						></span>
					{/if}
				</div>
			</div>
		</div>
		{@render tracksSplitter()}
		<TimelineInspector
			bind:this={inspector}
			{standalone}
			{doc}
			{cursor}
			mainTime={time}
			{selection}
			{trackItems}
			{selectedStop}
			{selectedItem}
			{selectedCue}
			{selectedModel}
			{manualId}
			{pending}
			{moveLinked}
			label={activeLabel(selection.track)}
			animationChoices={selectedModel ? (animationClips[selectedModel.id] ?? []) : []}
			onadd={() => add(selection.track)}
			oncancel={discardPlacement}
			onvisit={visit}
			onmanual={() => selectedStop && useClock(selectedStop.id)}
			onmanualorder={(order) => selectedStop && reorderManualStop(selectedStop.id, order)}
			onmoveLinked={(value) => (moveLinked = value)}
			onstop={patchStop}
			oncue={writeCue}
			onkey={(key, input) => selectedItem && writeKey(selection.track, selectedItem.id, key, input)}
			onretime={previewRetime}
			onanimation={(start, end, value, input) =>
				setAnimation(selection.track, selectedItem, start, end, value, input)}
			onremove={() => {
				if (selectedItem) requestRemoval(selection.track, selectedItem);
				else if (selectedStop)
					requestRemoval(stopsRow.track, {
						id: selectedStop.id,
						label: selectedStop.label,
						start: 0,
						level: 0
					});
			}}
			onreorder={(delta) =>
				selectedModel &&
				reorder(
					selectedModel.id,
					doc.instances.findIndex(({ id }) => id === selectedModel?.id) + delta
				)}
			onerror={(message) => (notice = message)}
		/>
		{#if stacked.current}{@render inspectorSplitter()}{/if}
	</div>
{/snippet}

<section
	id="timeline-editor"
	aria-label="Sequence timeline"
	bind:clientWidth={workspaceWidth}
	style:--label-width={`${headWidth}px`}
	style:--workspace-height={`${height}px`}
	style:--timeline-side-size={`${inspectorSize}px`}
>
	{#if !stacked.current}
		<StudioSplitter
			class="timeline-height-split"
			label="Resize timeline height"
			controls={snapshotView ? 'snapshot-timeline' : `${uiId}-workspace`}
			axis="y"
			reverse
			value={height}
			min={144}
			max={heightMax}
			onresize={layoutPanes.height.resize}
		/>
	{/if}
	{#if snapshotView}
		<SnapshotTimeline
			{doc}
			stop={activeSequenceStop(doc, time, manualId ?? undefined)}
			atStart={!manualId && time === 0 && !playing && !waiting}
			{onchange}
			{animationClips}
			{onselectinstance}
			{onopenpanel}
			{onselectstep}
			onselectscene={() => {
				onseek(0);
				return activeSequenceStop(doc, 0)?.id;
			}}
			onclock={() => chooseView('timeline')}
			{viewMenu}
			{playback}
			{tracksSplitter}
			footerSplitter={stacked.current ? inspectorSplitter : undefined}
		/>
	{:else}
		{@render timedTimeline()}
	{/if}
	<p class="editor-footer" class:active={!!notice} aria-live="polite">
		{#if notice}<span class="notice">{notice}</span>
		{:else}<span class="visually-hidden">{editMessage}</span>{/if}
	</p>
	<dialog
		bind:this={removeDialog}
		aria-labelledby={`${uiId}-delete-title`}
		onclose={() => (removal = null)}
	>
		<h3 id={`${uiId}-delete-title`}>Remove {removal?.item.label.toLowerCase() ?? 'item'}?</h3>
		<p>
			{#if removal?.linked && removal.manual}
				This also removes {removal.linked} linked {removal.linked === 1 ? 'cue' : 'cues'}.
			{:else if removal?.linked}
				Linked cues stay on the main timeline and are no longer tied to this marker.
			{:else}
				Only the selected item will be removed.
			{/if}
		</p>
		<form method="dialog">
			<!-- svelte-ignore a11y_autofocus (focus the non-destructive action) -->
			<button autofocus>Cancel</button>
			<button type="button" class="danger" onclick={confirmRemoval}>Remove</button>
		</form>
	</dialog>
</section>

<style>
	section {
		--accent: var(--studio-accent);
		--surface: var(--studio-inset);
		--raised: var(--studio-raised);
		--hover: rgb(255 255 255 / 0.07);
		--soft-line: rgb(255 255 255 / 0.07);
		--muted: var(--studio-muted);
		--playhead: #f4f4f2;
		color: #ededed;
		background: var(--surface);
		border-block-start: 1px solid var(--soft-line);
		font-size: 0.75rem;
		line-height: 1.35;
		min-inline-size: 0;
		isolation: isolate;
	}

	/* Lift an open menu above the neighbouring Studio panes and splitters. */
	section:has(.menu[open]) {
		position: relative;
		z-index: 30;
	}

	.visually-hidden {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Toolbar */

	.views {
		display: flex;
		gap: 2px;
		padding: 3px;
		border-radius: 8px;
		background: var(--surface);
	}

	.views button {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 0 9px;
		border: 1px solid transparent;
		border-radius: 6px;
		color: var(--muted);
		background: transparent;
		font-weight: 600;
	}

	.views button:hover {
		background: var(--hover);
	}

	.views button[aria-pressed='true'] {
		background: color-mix(in srgb, var(--accent) 15%, transparent);
		border-color: color-mix(in srgb, var(--accent) 40%, transparent);
		color: var(--accent);
	}

	.toolbar,
	.transport,
	.clock,
	.tools,
	.snap,
	.zoom {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.toolbar {
		flex-wrap: wrap;
		min-block-size: 52px;
		padding: 8px 12px;
		column-gap: 12px;
		row-gap: 6px;
		background: var(--studio-panel);
		border-block-end: 1px solid var(--studio-border);
	}

	.transport {
		gap: 4px;
		flex: 1;
		min-inline-size: 0;
		flex-basis: 340px;
	}

	.tools {
		margin-inline-start: auto;
	}

	.snap,
	.zoom {
		gap: 0;
		background: var(--surface);
		border-radius: 8px;
	}

	.snap {
		gap: 4px;
		padding-inline-start: 8px;
		color: var(--muted);
	}

	.snap.enabled {
		color: var(--accent);
	}

	.snap select,
	.ghost.fit {
		min-block-size: 32px;
		background: transparent;
		border-radius: 6px;
		padding-inline: 8px;
	}

	.snap select:hover {
		background: var(--hover);
	}

	button,
	select,
	summary,
	input[type='number'] {
		min-block-size: 28px;
		border-radius: 999px;
		color: inherit;
	}

	button,
	summary {
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	button:focus-visible,
	select:focus-visible,
	summary:focus-visible,
	input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}

	.ghost {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding-inline: 10px;
		background: transparent;
		color: #d6d6d6;
		transition: background-color 120ms ease;
	}

	.ghost.icon {
		inline-size: 32px;
		min-block-size: 32px;
		padding: 0;
		font-size: 1rem;
	}

	.ghost:hover:not(:disabled),
	.menu[open] > summary {
		background: var(--hover);
		color: #fff;
	}

	.play {
		display: grid;
		place-items: center;
		inline-size: 36px;
		min-inline-size: 36px;
		block-size: 36px;
		padding: 0;
		background: var(--accent);
		color: #141414;
		font-size: 1rem;
		font-weight: 650;
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.35);
		transition:
			transform 120ms ease,
			background-color 120ms ease;
	}

	.play:has(span) {
		inline-size: auto;
		padding-inline: 14px;
		font-size: 0.75rem;
	}

	.play:hover:not(:disabled) {
		background: #c4ead6;
		transform: scale(1.05);
	}

	.timecode {
		margin-inline: 4px;
		white-space: nowrap;
		font-family: var(--studio-mono);
		font-variant-numeric: tabular-nums;
	}

	.timecode input {
		inline-size: calc(11ch + 10px);
		padding: 4px;
		min-block-size: 32px;
		color: var(--accent);
		background: var(--surface);
		border-radius: 6px;
		text-align: center;
	}

	.timecode input:hover,
	.timecode input:focus {
		background: var(--hover);
	}

	.timecode .duration {
		margin-inline-start: 0.35em;
		color: var(--muted);
	}

	input[type='range'] {
		appearance: none;
		inline-size: 72px;
		block-size: 28px;
		background: transparent;
		cursor: pointer;
	}

	input[type='range']::-webkit-slider-runnable-track {
		block-size: 4px;
		border-radius: 999px;
		background: linear-gradient(
			to right,
			#d9d9d9 var(--progress, 0%),
			rgb(255 255 255 / 0.16) var(--progress, 0%)
		);
	}

	input[type='range']::-moz-range-track {
		block-size: 4px;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.16);
	}

	input[type='range']::-moz-range-progress {
		block-size: 4px;
		border-radius: 999px;
		background: #d9d9d9;
	}

	input[type='range']::-webkit-slider-thumb {
		appearance: none;
		inline-size: 12px;
		block-size: 12px;
		margin-block-start: -4px;
		border: 0;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.45);
	}

	input[type='range']::-moz-range-thumb {
		inline-size: 12px;
		block-size: 12px;
		border: 0;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.45);
	}

	input[type='range']:disabled {
		opacity: 0.4;
		cursor: default;
	}

	input.scrub {
		flex: 1;
		min-inline-size: 32px;
		max-inline-size: 180px;
		margin-inline: 4px;
	}

	select,
	input[type='number'] {
		border: 0;
		background: var(--hover);
		padding-inline: 12px;
	}

	.clock select {
		max-inline-size: min(192px, 42vw);
		text-overflow: ellipsis;
		font-weight: 550;
		border-radius: 8px;
		min-block-size: 32px;
	}

	.clock select.local {
		background: color-mix(in srgb, var(--accent), transparent 82%);
		color: var(--accent);
	}

	/* Toolbar menus */

	.menu {
		position: relative;
	}

	.menu > summary {
		list-style: none;
	}

	.menu > summary::-webkit-details-marker {
		display: none;
	}

	.menu-panel {
		position: absolute;
		/* The timeline sits at the bottom of the Studio, so menus open upwards. */
		inset-block-end: calc(100% + 8px);
		inset-inline-end: 0;
		z-index: 20;
		max-block-size: min(70vh, 520px);
		overflow: auto;
		display: grid;
		gap: 10px;
		min-inline-size: 240px;
		padding: 12px;
		border: 1px solid var(--soft-line);
		border-radius: 14px;
		background: var(--raised);
		box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
	}

	.field {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		color: var(--muted);
	}

	.field .unit {
		color: #ededed;
	}

	.field input[type='range'] {
		inline-size: 120px;
	}

	.unit input {
		inline-size: 76px;
	}

	.menu-action {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-inline: 12px;
		min-block-size: 32px;
		background: var(--hover);
		font-weight: 550;
	}

	.menu-action:hover {
		background: rgb(255 255 255 / 0.12);
	}

	.tips {
		min-inline-size: min(340px, calc(100vw - 76px));
	}

	.tips h3 {
		font-size: 0.8125rem;
		font-weight: 650;
	}

	.tips dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 6px 14px;
		align-items: center;
	}

	.tips dt {
		white-space: nowrap;
		color: #ededed;
	}

	.tips dd {
		color: var(--muted);
	}

	kbd {
		display: inline-block;
		min-inline-size: 20px;
		padding: 1px 5px;
		border-radius: 5px;
		background: var(--hover);
		box-shadow: inset 0 -1px rgb(255 255 255 / 0.1);
		font: inherit;
		font-size: 0.6875rem;
		text-align: center;
	}

	/* Workspace */

	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr) var(--studio-split-size, 8px) var(--timeline-side-size);
		block-size: var(--workspace-height);
	}

	section :global(.timeline-height-split) {
		block-size: var(--studio-split-size, 8px);
	}

	.track-workspace {
		display: grid;
		grid-template-rows: minmax(0, 1fr);
		min-inline-size: 0;
		min-block-size: 0;
	}

	.track-scroll {
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		scrollbar-color: rgb(255 255 255 / 0.2) transparent;
		padding-block-end: 8px;
		scroll-padding: 34px 12px 8px calc(var(--label-width) + 12px);
	}

	.track-grid {
		position: relative;
		inline-size: max-content;
		min-inline-size: 100%;
		direction: ltr;
	}

	.ruler-line,
	.lane,
	.group {
		display: grid;
		grid-template-columns: var(--label-width) var(--timeline-width);
	}

	.ruler-line {
		position: sticky;
		inset-block-start: 0;
		z-index: 4;
		background: var(--studio-panel);
		border-block-end: 1px solid var(--studio-border);
	}

	.ruler-label,
	.lane-label,
	.group-label {
		position: sticky;
		inset-inline-start: 0;
		z-index: 2;
		min-inline-size: 0;
		background: var(--surface);
	}

	.ruler-label {
		display: flex;
		align-items: center;
		padding-inline: 14px 32px;
		font-size: 0.6875rem;
		color: var(--muted);
		background: var(--studio-panel);
		text-transform: uppercase;
		letter-spacing: 0.08em;
		font-weight: 600;
	}

	.ruler-label :global(.track-label-split) {
		/* Keep the expanded target off the scrub ruler. */
		--studio-split-slop-start: calc(2 * var(--studio-split-slop));
		--studio-split-slop-end: 0px;
		position: absolute;
		inset: 0 0 0 auto;
		inline-size: var(--studio-split-size, 8px);
		background: transparent;
	}

	.ruler,
	.lane-body,
	.group-body {
		position: relative;
		min-inline-size: 0;
		/* Leave room so keys and the playhead at 0 s are not cut in half. */
		margin-inline-start: 12px;
		overflow: clip;
		overflow-clip-margin: 12px;
	}

	.ruler {
		min-block-size: 30px;
		border-radius: 0;
		background: repeating-linear-gradient(
			to right,
			var(--studio-border) 0 1px,
			transparent 1px calc(var(--grid-step) / 5)
		) left bottom / calc(100% - 12px) 4px no-repeat;
		color: var(--muted);
		cursor: ew-resize;
		touch-action: pan-y;
	}

	.tick {
		position: absolute;
		inset-block-start: 6px;
		padding-inline-start: 4px;
		font-size: 0.6875rem;
		font-variant-numeric: tabular-nums;
		font-family: var(--studio-mono);
		white-space: nowrap;
	}

	.tick.finish {
		inset-inline-end: 12px;
		padding-inline: 0 4px;
	}

	.tick.finish::before {
		inset-inline: auto 0;
	}

	.tick::before {
		position: absolute;
		inset-block-start: 14px;
		inset-inline-start: 0;
		inline-size: 1px;
		block-size: 6px;
		border-radius: 1px;
		background: rgb(255 255 255 / 0.28);
		content: '';
	}

	.needle {
		position: absolute;
		left: var(--cursor);
		inset-block: 0;
		inline-size: 2px;
		margin-inline-start: -1px;
		z-index: 2;
		border-radius: 1px;
		background: var(--playhead);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25);
		pointer-events: none;
	}

	.needle.head::after {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: -5px;
		inline-size: 12px;
		block-size: 12px;
		clip-path: polygon(0 0, 100% 0, 100% 55%, 50% 100%, 0 55%);
		background: var(--playhead);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.5);
		content: '';
	}

	.guide-time,
	.guide {
		position: absolute;
		pointer-events: none;
	}

	.guide-time {
		z-index: 3;
		inset-block-start: 4px;
		transform: translateX(-50%);
		padding: 2px 6px;
		border-radius: 4px;
		background: var(--accent);
		color: var(--surface);
		font-family: var(--studio-mono);
		font-variant-numeric: tabular-nums;
	}

	.guide {
		z-index: 1;
		inset-block: 0;
		border-inline-start: 1px dashed var(--accent);
	}

	/* Lanes */

	.lane {
		--track-colour: var(--accent);
		--slot: 34px;
		min-block-size: calc(var(--levels) * var(--slot));
	}

	.lane[data-kind='stops'] {
		--track-colour: #f6cf8c;
	}
	.lane[data-kind='story'] {
		--track-colour: #d7b4f5;
	}
	.lane[data-kind='audio'] {
		--track-colour: #8fd3e8;
	}
	.lane[data-kind='camera'] {
		--track-colour: #aec4fb;
	}
	.lane[data-kind='environment'] {
		--track-colour: #e3cc8e;
	}
	.lane[data-kind='animation'] {
		--track-colour: #eeb0c6;
	}

	.lane-label,
	.group-label {
		display: flex;
		align-items: start;
		gap: 2px;
		padding-inline: 6px 4px;
	}

	.lane-label button,
	.group-label button {
		display: flex;
		align-items: center;
		gap: 8px;
		block-size: calc(var(--slot, 34px) - 6px);
		margin-block-start: 3px;
	}

	.label-button,
	.group-name {
		flex: 1;
		min-inline-size: 0;
		padding-inline: 8px;
		border-radius: 8px;
		text-align: start;
		color: var(--muted);
		transition:
			background-color 120ms ease,
			color 120ms ease;
	}

	.label-button:hover,
	.group-name:hover {
		background: var(--hover);
		color: #ededed;
	}

	.label-button span,
	.group-name span {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.label-button :global(svg),
	.group-name :global(svg) {
		flex: none;
		font-size: 0.875rem;
		color: var(--track-colour, var(--accent));
	}

	.current .label-button,
	.scoped .group-name {
		background: var(--hover);
		color: #fff;
	}

	.current .label-button {
		color: var(--track-colour);
		background: color-mix(in srgb, var(--track-colour) 12%, transparent);
	}

	.lane-add,
	.disclosure {
		justify-content: center;
		inline-size: 26px;
		min-inline-size: 26px;
		padding: 0;
		border-radius: 50%;
		color: #cfcfcf;
	}

	.lane-add {
		opacity: 0.65;
		transition:
			opacity 120ms ease,
			background-color 120ms ease;
	}

	.lane:hover .lane-add,
	.lane.current .lane-add,
	.lane-add:focus-visible {
		opacity: 1;
	}

	.lane-add:hover,
	.disclosure:hover {
		background: var(--hover);
		color: #fff;
	}

	.disclosure :global(svg) {
		transition: transform 150ms ease;
	}

	.disclosure[aria-expanded='true'] :global(svg) {
		transform: rotate(90deg);
	}

	.nested .label-button {
		padding-inline-start: 22px;
	}

	.property-dot {
		inline-size: 6px;
		block-size: 6px;
		border-radius: 50%;
		background: var(--track-colour);
		flex: none;
	}

	.lane-body {
		isolation: isolate;
		margin-block: 2px;
		transition: background-color 120ms ease;
	}

	.lane-body,
	.group-body {
		background-image: repeating-linear-gradient(
			to right,
			var(--soft-line) 0 1px,
			transparent 1px var(--grid-step)
		);
		background-size: calc(100% - 12px) 100%;
		background-repeat: no-repeat;
	}

	.lane:hover .lane-body {
		background-color: rgb(255 255 255 / 0.025);
	}

	.current .lane-body {
		background-color: color-mix(in srgb, var(--track-colour) 7%, transparent);
	}

	.group {
		border-block-start: 1px solid var(--studio-border);
		background: var(--studio-panel);
	}

	.group-label {
		background: var(--studio-panel);
	}

	.group-name {
		font-weight: 600;
		color: #dedede;
	}

	.group.over .group-name {
		box-shadow: inset 0 0 0 2px var(--accent);
	}

	.lane-empty {
		position: absolute;
		inset: 0;
		border-radius: 0;
		background: transparent;
	}

	.lane-tip {
		position: absolute;
		inset: 9px auto auto 24px;
		color: var(--muted);
		pointer-events: none;
	}

	/* Clips, keys and markers */

	.key-span {
		position: absolute;
		inset-block-start: 50%;
		block-size: 2px;
		background: color-mix(in srgb, var(--track-colour) 28%, transparent);
	}

	.item {
		position: absolute;
		z-index: 1;
		inset-block-start: calc(var(--level) * var(--slot) + 3px);
		display: flex;
		align-items: center;
		justify-content: center;
		inline-size: var(--item-width);
		min-block-size: 22px;
		block-size: calc(var(--slot) - 10px);
		transform: translateX(-50%);
		touch-action: pan-y;
		-webkit-user-select: none;
		user-select: none;
		cursor: grab;
		color: var(--track-colour);
		border-radius: 8px;
		transition:
			box-shadow 120ms ease,
			background-color 120ms ease;
	}

	.item:active {
		cursor: grabbing;
	}

	.item:focus-visible,
	.item[aria-pressed='true'] {
		z-index: 3;
	}

	.item:focus-visible {
		outline-offset: 2px;
	}

	.item.range {
		display: grid;
		grid-template-columns: min(10px, 24%) minmax(0, 1fr) min(10px, 24%);
		justify-content: stretch;
		transform: none;
		border-radius: 8px;
		background: color-mix(in srgb, var(--track-colour) 36%, #1c1c1e);
		color: color-mix(in srgb, var(--track-colour) 30%, #fff);
		font-weight: 550;
		text-align: start;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--track-colour) 22%, transparent);
	}

	.item.range:hover:not(:disabled) {
		background: color-mix(in srgb, var(--track-colour) 46%, #1c1c1e);
	}

	.item.range[aria-pressed='true'] {
		box-shadow:
			0 0 0 2px var(--playhead),
			0 4px 12px rgb(0 0 0 / 0.4);
	}

	.item-text {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		padding-inline: 2px;
	}

	.edge {
		display: grid;
		place-items: center;
		cursor: ew-resize;
		block-size: 100%;
	}

	.edge::after {
		inline-size: 3px;
		block-size: 45%;
		border-radius: 2px;
		background: currentColor;
		opacity: 0;
		content: '';
		transition: opacity 120ms ease;
		pointer-events: none;
	}

	.item.range:hover .edge::after,
	.item.range[aria-pressed='true'] .edge::after {
		opacity: 0.75;
	}

	.diamond {
		inline-size: 10px;
		block-size: 10px;
		border-radius: 2px;
		background: currentColor;
		box-shadow: 0 0 0 2px var(--surface);
		transform: rotate(45deg);
		transition: transform 120ms ease;
	}

	.item:hover .diamond {
		transform: rotate(45deg) scale(1.2);
	}

	.item:not(.range)[aria-pressed='true'] {
		background: rgb(255 255 255 / 0.1);
		box-shadow: inset 0 0 0 2px var(--playhead);
	}

	.marker:not(.wait) {
		color: #b5b5b5;
	}

	.marker {
		overflow: visible;
	}

	.marker-name {
		position: absolute;
		inset-inline-start: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		text-align: start;
		font-weight: 550;
	}

	.clock-hint {
		position: sticky;
		inset-inline-start: 0;
		inline-size: min(320px, 85vw);
		padding: 6px 14px;
		color: var(--muted);
	}

	/* Notices appear only when there is something to say. */
	.editor-footer:not(.active) {
		block-size: 0;
		overflow: hidden;
	}

	.editor-footer.active {
		padding: 6px 12px 8px;
	}

	.notice {
		display: inline-block;
		padding: 4px 12px;
		border-radius: 999px;
		background: color-mix(in srgb, #f6cf8c 16%, transparent);
		color: #f6cf8c;
	}

	dialog {
		position: fixed;
		inset: 0;
		margin: auto;
		max-inline-size: min(360px, calc(100vw - 32px));
		border: 1px solid var(--soft-line);
		border-radius: 16px;
		background: #242426;
		color: #f0f0f0;
		padding: 20px;
		box-shadow: 0 20px 48px rgb(0 0 0 / 0.5);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.55);
	}
	dialog h3 {
		font-size: 1rem;
		font-weight: 650;
	}
	dialog p {
		margin-block: 8px 18px;
		color: #cfcfcf;
	}
	dialog form {
		display: flex;
		justify-content: end;
		gap: 8px;
	}
	dialog button {
		min-block-size: 32px;
		padding-inline: 16px;
		background: var(--hover);
	}
	dialog button:hover {
		background: rgb(255 255 255 / 0.12);
	}
	dialog .danger {
		background: color-mix(in srgb, #ff8f8f 18%, transparent);
		color: #ffb8b8;
	}
	dialog .danger:hover {
		background: color-mix(in srgb, #ff8f8f 28%, transparent);
	}

	@media (max-width: 850px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr);
			block-size: auto;
		}
		.track-workspace {
			block-size: var(--workspace-height);
		}
		.workspace > :global(#timeline-ui-inspector) {
			block-size: var(--timeline-side-size);
		}
		.workspace > :global(.timeline-inspector-split) {
			block-size: var(--studio-split-size, 8px);
		}
	}
	@media (pointer: coarse) {
		.lane {
			--slot: 40px;
		}
		.lane-add {
			opacity: 1;
		}
		.toolbar button,
		.toolbar summary,
		.toolbar select {
			min-block-size: 36px;
		}
		.ghost.icon {
			inline-size: 36px;
		}
	}
	@media (max-width: 560px) {
		.toolbar {
			column-gap: 8px;
		}
		.tools {
			flex: 1 0 100%;
			justify-content: flex-end;
		}
		.snap {
			margin-inline-end: auto;
		}
		.snap span {
			display: none;
		}
		.nested .label-button {
			padding-inline-start: 12px;
		}
	}
	@media (max-width: 380px) {
		.duration {
			display: none;
		}
		.tools {
			gap: 2px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		section * {
			transition: none !important;
		}
	}
</style>
