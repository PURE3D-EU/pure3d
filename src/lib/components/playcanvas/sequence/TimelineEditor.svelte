<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import PlayIcon from '~icons/ph/play-fill';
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
	import { evaluateSequence } from './sequence-evaluate';
	import { clamp, numeric, rounded, rulerStep, rulerTicks, timecode } from './timeline-ui';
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
	import { scrubDraft } from './studio-fields.svelte';
	import StudioSplitter from './StudioSplitter.svelte';
	import type { StudioPane } from './studio-pane.svelte';

	let {
		layoutPanes,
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
		oncapturecamera,
		onselectinstance,
		animationClips = {},
		manualStopId = null,
		manualTime = 0,
		onmanualseek
	}: {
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
		oncapturecamera: (at: number) => void;
		onselectinstance: (id: string) => void;
		animationClips?: Record<string, readonly { name: string; duration: number }[]>;
		manualStopId?: string | null;
		manualTime?: number;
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
	const envRows: Row[] = environmentTracks.map(([field, label]) => ({
		track: { kind: 'environment', field },
		label
	}));
	let selection = $state<Selection>(stopsRow);
	let previewKeyId = $state<ItemId>();
	const retimed = new WeakMap<
		SequenceDocument,
		{ from: WeakRef<SequenceDocument>; track: TimelineTrack; before: ItemId; after: ItemId }
	>();
	let previousCommitted: SequenceDocument | undefined;
	let zoom = $state(72);
	let snap = $state(0.25);
	const stacked = new MediaQuery('(max-width: 850px)');
	let workspaceWidth = $state(1200);
	const heightMax = $derived(
		Math.max(216, Math.min(480, (innerHeight.current ?? 800) - (stacked.current ? 0 : 400)))
	);
	const height = $derived(layoutPanes.height.size(144, heightMax, 264));
	const inspectorMin = $derived(stacked.current ? 144 : 216);
	const inspectorMax = $derived(
		Math.max(
			inspectorMin,
			stacked.current ? 480 : Math.min(600, Math.floor(workspaceWidth * 0.48))
		)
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
	const headWidth = $derived(layoutPanes.labelWidth.size(100, headMax, stacked.current ? 132 : 154));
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
		range: Drag['range'];
	}>();
	let reorderId = $state<string | null>(null);
	let overId = $state<string | null>(null);
	let pending = $state<{ track: TimelineTrack; at: number } | null>(null);
	let notice = $state('');
	let removeDialog: HTMLDialogElement;
	let removal = $state<{
		item: TimelineItem;
		track: TimelineTrack;
		linked: number;
		manual: boolean;
	} | null>(null);

	let manualId = $derived(
		doc.stops.find(
			({ id, time }) => id === (onmanualseek ? manualStopId : localManualId) && time === null
		)?.id ?? null
	);
	let cursor = $derived(manualId ? (onmanualseek ? manualTime : localManualTime) : time);
	let manualEnd = $derived(
		manualId
			? Math.max(
					0,
					...[...cuesFor(doc, 'story', manualId), ...cuesFor(doc, 'audio', manualId)].map(
						({ end }) => end
					)
				)
			: 0
	);
	let playbackEnd = $derived(manualId ? manualEnd : doc.duration);
	let duration = $derived(
		manualId ? Math.min(MAX_SEQUENCE_SECONDS, Math.max(5, manualEnd + 2)) : doc.duration
	);
	let axis = $derived(Math.min(zoom, 8_000_000 / duration));
	let timelineWidth = $derived(Math.max(duration * axis + 24, visibleWidth - headWidth - 2));
	let step = $derived(rulerStep(axis));
	let ticks = $derived(
		rulerTicks(duration, step, (scrollLeft - 84) / axis, (scrollLeft + visibleWidth) / axis)
	);
	let gridStep = $derived(step * axis);
	let selectedTrack = $derived(trackId(selection.track));
	let selectedModel = $derived(instanceFor(doc, selection.track));
	let selectedStop = $derived(
		selection.track.kind === 'stops' ? doc.stops.find(({ id }) => id === selection.id) : undefined
	);
	let selectedItem = $derived(
		timelineItems(doc, selection.track, manualId).find(
			({ id }) => id === (previewKeyId ?? selection.id)
		)
	);
	let committedItem = $derived(
		timelineItems(committed, selection.track, manualId).find(({ id }) => id === selection.id)
	);
	let selectedCue = $derived(
		selection.track.kind === 'audio' || selection.track.kind === 'story'
			? doc[selection.track.kind].find(({ id }) => id === selection.id)
			: undefined
	);
	let minDuration = $derived.by(() =>
		Math.max(
			0.001,
			...doc.cameraKeys.map(({ time }) => time),
			...doc.stops.map(({ time }) => time ?? 0),
			...cuesFor(doc, 'audio', null).map(({ end }) => end),
			...cuesFor(doc, 'story', null).map(({ end }) => end),
			...Object.values(doc.environmentTracks).flatMap((keys) => keys.map(({ time }) => time)),
			...doc.instances.flatMap(({ tracks }) =>
				Object.values(tracks).flatMap((keys) => keys.map(({ time }) => time))
			)
		)
	);

	$effect(() => {
		if (!playing || !scrollHost) return;
		const x = cursor * axis;
		const screen = visibleWidth - headWidth;
		if (x < scrollLeft || x > scrollLeft + screen - 12) {
			scrollHost.scrollLeft = Math.max(0, x - Math.max(24, screen / 3));
		}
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

	function select(track: TimelineTrack, id?: ItemId) {
		previewKeyId = undefined;
		selection = { track, id };
		pending = null;
		notice = '';
		const instance = instanceFor(doc, track);
		if (instance && instance.id !== selectedInstanceId) onselectinstance(instance.id);
	}

	function useClock(id: string | null, at = 0) {
		if (scrollHost && id !== manualId) scrollHost.scrollLeft = 0;
		if (onmanualseek) onmanualseek(id, at);
		else {
			localManualId = id;
			localManualTime = at;
		}
	}

	function scrub(at: number) {
		if (manualId) useClock(manualId, at);
		else onseek(at);
	}

	function boundedTime(at: number, useSnap: boolean) {
		return clamp(rounded(useSnap && snap ? Math.round(at / snap) * snap : at), 0, duration);
	}

	function rulerSeek(event: PointerEvent) {
		if (event.button !== 0 || !event.isPrimary) return;
		const ruler = event.currentTarget as HTMLButtonElement;
		ruler.setPointerCapture(event.pointerId);
		scrub(boundedTime((event.clientX - ruler.getBoundingClientRect().left) / axis, true));
	}

	function rulerMove(event: PointerEvent) {
		const ruler = event.currentTarget as HTMLButtonElement;
		if (ruler.hasPointerCapture(event.pointerId))
			scrub(boundedTime((event.clientX - ruler.getBoundingClientRect().left) / axis, true));
	}

	function add(track: TimelineTrack, at = cursor) {
		at = boundedTime(at, true);
		select(track);
		if (track.kind === 'camera') {
			oncapturecamera(at);
			selection = { track, id: at };
			return;
		}
		if (track.kind === 'audio' || track.kind === 'story' || track.kind === 'animation') {
			pending = { track, at };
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
		const instance =
			track.kind === 'model'
				? scene.instances.find(({ id }) => id === track.instanceId)
				: undefined;
		const value =
			track.kind === 'environment'
				? scene.environment[track.field]
				: track.kind === 'model'
					? instance?.[track.field]
					: undefined;
		if (value === undefined) return;
		if (commit(writeKeys(doc, track, [...keys, { time: at, value }]))) select(track, at);
	}

	function addManualStop() {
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
		const success =
			'title' in cue
				? commit({
						...doc,
						story: doc.story.some(({ id }) => id === cue.id)
							? doc.story.map((entry) => (entry.id === cue.id ? cue : entry))
							: [...doc.story, cue]
					}, input)
				: commit({
						...doc,
						audio: doc.audio.some(({ id }) => id === cue.id)
							? doc.audio.map((entry) => (entry.id === cue.id ? cue : entry))
							: [...doc.audio, cue]
					}, input);
		if (success && !input) select({ kind: 'title' in cue ? 'story' : 'audio' }, cue.id);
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
			)
			&& !input
		)
			select(track, next.time);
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
		if (item?.start === start && item.end === end) {
			// A clip property edit is not a range edit. Keep its separator and neighbouring keys.
			commit({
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
			}, input);
			return;
		}
		if (end <= start) {
			notice = 'An animation needs room for a positive range.';
			return;
		}
		if (
			tryEdit(() => writeAnimation(doc, track, item, { start, end, value }))
		)
			select(track, start);
	}

	function previewRetime(
		start: number,
		end: number | undefined,
		input: HTMLElement,
		keepLength = false
	) {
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
				if (nextId !== original.id && committed !== base)
					retimed.set(committed, { from: new WeakRef(base), track, before: original.id, after: nextId });
				if (trackId(selection.track) === trackId(track) && selection.id === id) select(track, nextId);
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
		const target = event.currentTarget as HTMLButtonElement;
		const handle = (event.target as HTMLElement).dataset.edge;
		target.setPointerCapture(event.pointerId);
		select(track, item.id);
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
		if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault();
			requestRemoval(track, item);
		} else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			const owner = event.currentTarget as HTMLButtonElement;
			if (nudge?.owner !== owner) {
				select(track, item.id);
				nudge = { owner, track, item, range: item };
			}
			const direction = event.key === 'ArrowLeft' ? -1 : 1;
			const mode = event.shiftKey ? (event.altKey ? 'start' : 'end') : 'move';
			const range = shifted({ ...item, ...nudge.range }, mode, direction * (snap || 0.05), false);
			nudge = { ...nudge, range };
			previewRetime(range.start, range.end, owner);
		} else if (event.key === 'Escape' && (drag || nudge)) {
			event.preventDefault();
			cancelDrag();
			void finishNudge(true, true);
		}
	}

	function requestRemoval(track: TimelineTrack, item: TimelineItem) {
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
		return timelineItems(drag || nudge ? committed : doc, track, manualId);
	}

	function dragPosition(track: TimelineTrack, item: TimelineItem) {
		const gesture = drag ?? nudge;
		return gesture?.item.id === item.id && trackId(gesture.track) === trackId(track)
			? gesture.range
			: item;
	}

	function activeLabel(track: TimelineTrack) {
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
				title={label}
			>
				{#if track.kind === 'stops'}<FlagIcon aria-hidden="true" />
				{:else if track.kind === 'camera'}<CameraIcon aria-hidden="true" />
				{:else if track.kind === 'audio'}<AudioIcon aria-hidden="true" />
				{:else if track.kind === 'story'}<StoryIcon aria-hidden="true" />
				{:else}<span class="property-dot" aria-hidden="true"></span>{/if}
				<span>{label}</span>
			</button>
			<button
				class="lane-add"
				title={`Add to ${label} at playhead`}
				aria-label={`Add to ${label} at playhead`}
				onclick={() => add(track)}><PlusIcon aria-hidden="true" /></button
			>
		</div>
		<div class="lane-body">
			<button
				class="lane-empty"
				aria-label={`Jump to a time on ${label}`}
				tabindex="-1"
				onclick={(event) => {
					const at = (event.clientX - event.currentTarget.getBoundingClientRect().left) / axis;
					scrub(boundedTime(at, true));
					select(track);
				}}
				ondblclick={(event) =>
					add(track, (event.clientX - event.currentTarget.getBoundingClientRect().left) / axis)}
			></button>
			{#each items as item (item.id)}
				{@const position = dragPosition(track, item)}
				{@const range = position.end !== undefined}
				{@const at = timecode(position.start)}
				<button
					type="button"
					class="item"
					class:range
					class:marker={track.kind === 'stops'}
					class:wait={item.wait}
					aria-pressed={selectedTrack === key && ((drag || nudge ? selection.id : previewKeyId) ?? selection.id) === item.id}
					aria-label={`${label}: ${item.label}, ${at}${range ? ` to ${timecode(position.end!)}` : ''}${item.wait ? ', wait for Next' : ''}`}
					title={`${item.label} · ${at}${range ? ` – ${timecode(position.end!)}` : ''}`}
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
						if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') void finishNudge(false, true);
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
					{:else}
						<span class="diamond" aria-hidden="true"></span>
					{/if}
				</button>
			{/each}
			{#if track.kind === 'stops' && !items.length}<span class="lane-tip"
					>Add a stop at the playhead</span
				>{/if}
			<span class="needle" aria-hidden="true" style:left={`${cursor * axis}px`}></span>
		</div>
	</div>
{/snippet}

<section id="timeline-editor" aria-label="Sequence timeline" style:--label-width={`${headWidth}px`}>
	{#if !stacked.current}
		<StudioSplitter
			class="timeline-height-split"
			label="Resize timeline height"
			controls={`${uiId}-workspace`}
			axis="y"
			reverse
			value={height}
			min={144}
			max={heightMax}
			onresize={layoutPanes.height.resize}
		/>
	{/if}
	<header class="toolbar">
		<div class="heading">
			<h2>Timeline</h2>
			<span class="clock-status">{manualId ? 'Stop local' : 'Sequence'}</span>
		</div>
		<div class="transport">
			<button title="Jump to start" aria-label="Jump to start" onclick={() => scrub(0)}
				><StartIcon aria-hidden="true" /></button
			>
			<button
				class="play"
				disabled={!!manualId && (!onmanualseek || manualEnd === 0)}
				title={manualId && manualEnd === 0
					? 'Add a clip before playing this stop'
					: playing
						? 'Pause'
						: waiting
							? 'Next'
							: 'Play'}
				aria-label={playing ? 'Pause' : waiting ? 'Next' : 'Play'}
				onclick={ontoggleplay}
			>
				{#if playing}<PauseIcon aria-hidden="true" />{:else if waiting}<span>Next</span
					>{:else}<PlayIcon aria-hidden="true" />{/if}
			</button>
			<div class="timecode">
				<span>{timecode(cursor)}</span><span class="duration"> / {timecode(playbackEnd)}</span>
			</div>
			<input
				type="range"
				class="scrub"
				aria-label={manualId ? 'Stop local playback position' : 'Sequence playback position'}
				aria-valuetext={`${cursor.toFixed(2)} seconds`}
				min="0"
				max={playbackEnd}
				step="any"
				disabled={playbackEnd === 0}
				value={cursor}
				oninput={(event) => scrub(event.currentTarget.valueAsNumber)}
			/>
		</div>
		<div class="settings">
			<label for={`${uiId}-zoom`}
				>Zoom <input
					id={`${uiId}-zoom`}
					type="range"
					min="12"
					max="192"
					step="4"
					bind:value={zoom}
				/></label
			>
			<label for={`${uiId}-snap`}
				>Snap
				<select id={`${uiId}-snap`} bind:value={snap}>
					<option value={0}>Off</option>
					<option value={0.05}>0.05 s</option>
					<option value={0.25}>0.25 s</option>
					<option value={0.5}>0.5 s</option>
					<option value={1}>1 s</option>
				</select>
			</label>
			<label for={`${uiId}-height`}
				>Height <input
					id={`${uiId}-height`}
					type="range"
					min="144"
					max={heightMax}
					value={height}
					oninput={(event) => layoutPanes.height.resize(event.currentTarget.valueAsNumber, false)}
					onchange={(event) => layoutPanes.height.resize(event.currentTarget.valueAsNumber)}
				/></label
			>
		</div>
	</header>

	<div
		id={`${uiId}-workspace`}
		class="workspace"
		bind:clientWidth={workspaceWidth}
		style:--workspace-height={`${height}px`}
		style:--timeline-side-size={`${inspectorSize}px`}
	>
		<div id={`${uiId}-tracks`} class="track-workspace">
			<div class="clock-bar">
				<label for={`${uiId}-clock`}
					>Clock
					<select
						id={`${uiId}-clock`}
						value={manualId ?? ''}
						onchange={(event) => {
							const id = event.currentTarget.value;
							useClock(id || null);
							select(stopsRow.track, id || undefined);
						}}
					>
						<option value="">Main sequence</option>
						{#each doc.stops.filter(({ time }) => time === null) as stop (stop.id)}
							<option value={stop.id}>{stop.label} · Manual</option>
						{/each}
					</select>
				</label>
				{#if manualId}
					<button onclick={() => select(stopsRow.track, manualId!)}>Edit stop</button>
				{:else}
					<button onclick={addManualStop}><PlusIcon aria-hidden="true" /> Manual stop</button>
					<label class="duration-field" for={`${uiId}-duration`}
						>Length
						<input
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
						/> s
					</label>
				{/if}
			</div>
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
						>
							{#each ticks as tick (tick)}
								<span class="tick" aria-hidden="true" style:left={`${tick * axis}px`}
									>{tick === 0 ? '0' : `${tick} s`}</span
								>
							{/each}
							<span class="needle head" aria-hidden="true" style:left={`${cursor * axis}px`}></span>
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
									<span class="needle" aria-hidden="true" style:left={`${cursor * axis}px`}></span>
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
								<span class="needle" aria-hidden="true" style:left={`${cursor * axis}px`}></span>
							</div>
						</div>
						{#if openEnvironment}
							{#each envRows as row (trackId(row.track))}
								{@render lane(row, true)}
							{/each}
						{/if}
					{/if}
				</div>
			</div>
		</div>
		{#if stacked.current}
			<StudioSplitter
				class="timeline-height-split"
				label="Resize timeline tracks height"
				controls={`${uiId}-tracks`}
				axis="y"
				value={height}
				min={144}
				max={heightMax}
				onresize={layoutPanes.height.resize}
			/>
		{:else}
			{@render inspectorSplitter()}
		{/if}
		<TimelineInspector
			{doc}
			{cursor}
			mainTime={time}
			{selection}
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
			oncancel={() => (pending = null)}
			onseek={scrub}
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
	{#snippet inspectorSplitter()}
		<StudioSplitter
			class="timeline-inspector-split"
			label="Resize timeline inspector"
			controls="timeline-ui-inspector"
			axis={stacked.current ? 'y' : 'x'}
			reverse={!stacked.current}
			value={inspectorSize}
			min={inspectorMin}
			max={inspectorMax}
			onresize={inspectorPane.resize}
		/>
	{/snippet}
	<p class="editor-footer" aria-live="polite">
		{#if notice}<span class="notice">{notice}</span>
		{:else}Drag to move · Drag an edge to trim · ← → nudge · Shift + ← → trim end · Alt + Shift
			trims start{/if}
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
		--accent: #a7d8bc;
		--line: #404040;
		color: #f0f0f0;
		background: #181818;
		border: 1px solid var(--line);
		font-size: 0.75rem;
		line-height: 1.35;
		min-inline-size: 0;
		isolation: isolate;
	}

	.toolbar,
	.transport,
	.heading,
	.settings,
	.clock-bar,
	.clock-bar label,
	.settings label {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.toolbar {
		flex-wrap: wrap;
		min-block-size: 44px;
		padding: 4px 12px;
		background: #272727;
		border-block-end: 1px solid var(--line);
		column-gap: 16px;
	}

	h2 {
		font-size: 0.875rem;
		font-weight: 650;
	}

	.clock-status {
		color: var(--accent);
		background: #313131;
		border-radius: 4px;
		padding: 2px 8px;
	}

	.settings {
		flex-wrap: wrap;
		margin-inline-start: auto;
	}

	.settings label,
	.clock-bar label,
	.duration,
	.editor-footer {
		color: #c3c3c3;
	}

	input[type='range'] {
		inline-size: 60px;
		min-block-size: 30px;
		accent-color: var(--accent);
	}

	input.scrub {
		inline-size: 72px;
	}

	.timecode {
		color: var(--accent);
		white-space: nowrap;
		font-family: ui-monospace, monospace;
		font-variant-numeric: tabular-nums;
	}

	button,
	select,
	input[type='number'] {
		min-block-size: 28px;
		border-radius: 4px;
		color: inherit;
	}

	button {
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.48;
		cursor: default;
	}

	button:focus-visible,
	select:focus-visible,
	input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}

	select,
	input[type='number'],
	.clock-bar > button,
	.transport button,
	dialog button {
		border: 1px solid #525252;
		background: #272727;
		padding-inline: 8px;
	}

	.transport button {
		display: grid;
		place-items: center;
		min-inline-size: 30px;
	}

	.transport .play {
		background: var(--accent);
		border-color: var(--accent);
		color: #181818;
	}

	.transport .play:hover:not(:disabled) {
		background: #c4ead6;
	}

	button:not(.play):hover:not(:disabled) {
		background-color: #3a3a3a;
	}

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
		grid-template-rows: auto minmax(0, 1fr);
		min-inline-size: 0;
		min-block-size: 0;
	}

	.clock-bar {
		padding: 4px 8px;
		background: #1f1f1f;
		flex-wrap: wrap;
		border-block-end: 1px solid var(--line);
	}

	.clock-bar select {
		max-inline-size: min(240px, 34vw);
		text-overflow: ellipsis;
	}

	.clock-bar > button {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.duration-field {
		margin-inline-start: auto;
	}

	.duration-field input {
		inline-size: 68px;
	}

	.track-scroll {
		overflow: auto;
		overscroll-behavior: contain;
	}

	.track-grid {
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
	}

	.ruler-label,
	.lane-label,
	.group-label {
		position: sticky;
		inset-inline-start: 0;
		z-index: 2;
		min-inline-size: 0;
		border-inline-end: 1px solid var(--line);
		border-block-end: 1px solid var(--line);
		background: #272727;
	}

	.ruler-label {
		display: flex;
		align-items: center;
		padding-inline: 12px 32px;
		font-size: 0.75rem;
		font-weight: 650;
		color: #d3d3d3;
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
		overflow: clip;
		border-block-end: 1px solid var(--line);
	}

	.ruler {
		min-block-size: 32px;
		border-radius: 0;
		background: #272727;
		color: #d4d4d4;
		cursor: ew-resize;
		touch-action: pan-y;
	}

	.tick {
		position: absolute;
		inset-block-end: 0;
		block-size: 24px;
		border-inline-start: 1px solid #747474;
		padding-inline-start: 4px;
		font-family: ui-monospace, monospace;
		white-space: nowrap;
	}

	.needle {
		position: absolute;
		inset-block: 0;
		inline-size: 1px;
		z-index: 2;
		background: var(--accent);
		pointer-events: none;
	}

	.needle.head::after {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: -4px;
		inline-size: 9px;
		block-size: 10px;
		clip-path: polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%);
		background: var(--accent);
		content: '';
	}

	.lane {
		--track-colour: #a7d8bc;
		--track-fill: #2a4639;
		--slot: 30px;
		min-block-size: calc(var(--levels) * var(--slot) + 2px);
	}

	.lane[data-kind='stops'] {
		--track-colour: #ffd28e;
	}
	.lane[data-kind='story'] {
		--track-colour: #e2bdff;
		--track-fill: #483456;
	}
	.lane[data-kind='audio'] {
		--track-colour: #8fdbef;
		--track-fill: #254550;
	}
	.lane[data-kind='camera'] {
		--track-colour: #b6cbff;
	}
	.lane[data-kind='environment'] {
		--track-colour: #e1cc91;
	}
	.lane[data-kind='animation'] {
		--track-colour: #edb2c7;
		--track-fill: #513441;
	}

	.lane-label,
	.group-label {
		display: flex;
		align-items: start;
	}

	.lane-label button,
	.group-label button {
		display: flex;
		align-items: center;
		gap: 8px;
		block-size: var(--slot, 30px);
		border-radius: 0;
	}

	.label-button,
	.group-name {
		text-align: start;
		min-inline-size: 0;
		padding-inline: 8px;
		flex: 1;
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
		color: var(--track-colour, var(--accent));
	}

	.lane-add,
	.disclosure {
		justify-content: center;
		min-inline-size: 28px;
		color: #c7c7c7;
	}

	.disclosure[aria-expanded='true'] :global(svg) {
		transform: rotate(90deg);
	}

	.nested .label-button {
		padding-inline-start: 24px;
	}

	.property-dot {
		inline-size: 4px;
		block-size: 4px;
		border-radius: 50%;
		background: var(--track-colour);
		flex: none;
	}

	.lane-body {
		background: #1f1f1f;
		background-image: repeating-linear-gradient(
			to right,
			#343434 0 1px,
			transparent 1px var(--grid-step)
		);
	}

	.current .lane-body,
	.current .lane-label,
	.scoped {
		background-color: #313131;
	}

	.group {
		background: #181818;
	}

	.group-label {
		font-weight: 650;
	}

	.group.over .group-label {
		box-shadow: inset 0 2px var(--accent);
	}

	.lane-empty {
		position: absolute;
		inset: 0;
		border-radius: 0;
	}

	.lane-body .lane-empty:hover {
		background: transparent;
	}

	.lane-tip {
		position: absolute;
		inset: 7px auto auto 24px;
		color: #c3c3c3;
		pointer-events: none;
	}

	.item {
		position: absolute;
		z-index: 1;
		inset-block-start: calc(var(--level) * var(--slot) + 3px);
		display: flex;
		align-items: center;
		justify-content: center;
		inline-size: var(--item-width);
		min-block-size: 24px;
		block-size: calc(var(--slot) - 6px);
		transform: translateX(-50%);
		touch-action: pan-y;
		cursor: grab;
		color: var(--track-colour);
	}

	.item:active {
		cursor: grabbing;
	}
	.item:focus-visible,
	.item[aria-pressed='true'] {
		z-index: 3;
	}
	.item[aria-pressed='true'] {
		outline: 1px solid var(--track-colour);
		outline-offset: -2px;
	}

	.item.range {
		display: grid;
		grid-template-columns: min(8px, 24%) minmax(0, 1fr) min(8px, 24%);
		justify-content: stretch;
		transform: none;
		border: 1px solid var(--track-colour);
		background: var(--track-fill);
		text-align: start;
	}

	.item.range:hover:not(:disabled) {
		background: color-mix(in srgb, var(--track-fill), var(--track-colour) 17%);
	}

	.item-text {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.edge {
		cursor: ew-resize;
		block-size: 100%;
	}

	.edge:hover {
		background: color-mix(in srgb, var(--track-colour), transparent 70%);
	}

	.diamond {
		inline-size: 10px;
		block-size: 10px;
		background: currentColor;
		transform: rotate(45deg);
	}

	.marker:not(.wait) {
		color: #bcbcbc;
	}

	.clock-hint,
	.editor-footer {
		padding: 4px 12px;
	}

	.clock-hint {
		position: sticky;
		inset-inline-start: 0;
		inline-size: min(320px, 85vw);
		color: #c3c3c3;
	}

	.editor-footer {
		min-block-size: 24px;
		background: #1f1f1f;
		border-block-start: 1px solid var(--line);
	}

	.notice {
		color: #ffd28e;
	}

	dialog {
		position: fixed;
		inset: 0;
		margin: auto;
		max-inline-size: min(360px, calc(100vw - 32px));
		border: 1px solid #747474;
		border-radius: 8px;
		background: #272727;
		color: #f0f0f0;
		padding: 16px;
	}

	dialog::backdrop {
		background: #0009;
	}
	dialog h3 {
		font-size: 1rem;
		font-weight: 650;
	}
	dialog p {
		margin-block: 8px 16px;
	}
	dialog form {
		display: flex;
		justify-content: end;
		gap: 8px;
	}
	dialog .danger {
		color: #ffb8b8;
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
			--slot: 38px;
		}
		.toolbar button,
		.clock-bar button,
		.clock-bar select,
		.clock-bar input {
			min-block-size: 36px;
		}
	}
	@media (max-width: 480px) {
		.settings {
			margin-inline-start: 0;
		}
		.toolbar {
			gap: 4px 12px;
		}
		.nested .label-button {
			padding-inline-start: 12px;
		}
		.duration-field {
			margin-inline-start: 0;
		}
	}
</style>
