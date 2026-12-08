<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import { beforeNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { scrubDraft } from '../sequence/studio-fields.svelte';
	import AuthoringViewport from './AuthoringViewport.svelte';
	import WorldViewport from './WorldViewport.svelte';
	import WorldPlacementControls from './WorldPlacementControls.svelte';
	import StudioToolbar from './StudioToolbar.svelte';
	import VoyagerComparison from './VoyagerComparison.svelte';
	import PublishedSvxImport from './PublishedSvxImport.svelte';
	import { loadPublishedSvxTour } from './svx-import';
	import type { Placement } from './geo-map-model';
	import SunInspector from './SunInspector.svelte';
	import AudioInspector from './AudioInspector.svelte';
	import AudioPreview from './AudioPreview.svelte';
	import StudioContentField from '../content/StudioContentField.svelte';
	import StudioContentReader from '../content/StudioContentReader.svelte';
	import StudioSplitter from '../sequence/StudioSplitter.svelte';
	import { StudioPane } from '../sequence/studio-pane.svelte';
	import { demoAssets, type DemoAsset } from './demo-assets';
	import { inspectStudioFile } from './studio-assets';
	import {
		newStop,
		starterTour,
		validateTour,
		publicUrl,
		validSunConfiguration,
		MAX_TOUR_BYTES,
		type Tour,
		type Camera
	} from './tour-model';

	let {
		suspended = false,
		draftDirty = $bindable(false),
		otherDraftDirty = false,
		onsequence,
		onstudio
	}: {
		suspended?: boolean;
		draftDirty?: boolean;
		otherDraftDirty?: boolean;
		onsequence?: (copy: { tour: Tour; sourceMedia: NonNullable<Awaited<ReturnType<typeof loadPublishedSvxTour>>['sourceMedia']>; file?: File }) => void;
		onstudio?: () => void;
	} = $props();

	let mode = $state<'author' | 'reader' | 'compare'>('author');
	const compact = new MediaQuery('(max-width: 900px)');
	const outlineWidth = new StudioPane('original-outline-width');
	const outlineHeight = new StudioPane('original-outline-height');
	const stageHeight = new StudioPane('original-stage-height');
	const inspectorWidth = new StudioPane('original-inspector-width');
	const inspectorHeight = new StudioPane('original-inspector-height');
	const readerWidth = new StudioPane('original-reader-width');
	const readerHeight = new StudioPane('original-reader-height');
	let workspaceWidth = $state(1200);
	const outlinePane = $derived(compact.current ? outlineHeight : outlineWidth);
	const sidePane = $derived(
		compact.current
			? (mode === 'reader' ? readerHeight : inspectorHeight)
			: (mode === 'reader' ? readerWidth : inspectorWidth)
	);
	const outlineMin = $derived(compact.current ? 96 : 160);
	const outlineMax = $derived(
		compact.current ? 320 : Math.max(outlineMin, Math.min(480, Math.floor(workspaceWidth * 0.28)))
	);
	const sideMin = $derived(compact.current ? 144 : 224);
	const sideMax = $derived(
		compact.current ? 480 : Math.max(sideMin, Math.min(640, Math.floor(workspaceWidth * 0.36)))
	);
	const stageMax = $derived(Math.min(620, Math.max(360, innerHeight.current ?? 800)));
	const outlineSize = $derived(
		outlinePane.size(
			outlineMin,
			outlineMax,
			compact.current ? 128 : workspaceWidth <= 1100 ? 184 : 208
		)
	);
	const sideSize = $derived(
		sidePane.size(sideMin, sideMax, compact.current ? 240 : workspaceWidth <= 1100 ? 288 : 320)
	);
	const stageSize = $derived(
		stageHeight.size(240, stageMax, (innerHeight.current ?? 800) * 0.48)
	);
	let viewMode = $state<'object' | 'world'>('object');
	let worldConsent = $state(false);
	let demoPlacement = $state<Placement | null>(null);
	let tool = $state('story');
	let fileMenu: HTMLDetailsElement;
	let sampleId = $state('');
	let tour = $state<Tour | null>(null);
	let selectedId = $state('');
	let baseline = $state('');
	let stored = '';
	let corruptDraft = false;
	let draftReadable = false;
	let publishedImport = $state<Awaited<ReturnType<typeof loadPublishedSvxTour>> | null>(null);
	let publishedLoading = $state(false);
	let publishedError = $state('');
	let publishedChoice = $state(0);
	let publishedAbort: AbortController | null = null;
	let asset = $state<{
		kind: 'mesh' | 'splat';
		url: string;
		name: string;
		filename?: string;
	} | null>(null);
	let loading = $state(false);
	let error = $state('');
	let notice = $state('');
	let picking = $state(false);
	let camera = $state<Camera | null>(null);
	let playing = $state(false);
	let audioListener = $state.raw<EventTarget | null>(null);
	let imageFailed = $state(false);
	let confirmation: HTMLDialogElement;
	let question = $state('');
	let pendingAction: (() => void) | null = null;
	let request = 0;
	let leaving = false;
	let localSample = $state<DemoAsset | null>(null);
	let localUrl = '';
	let localFile: File | undefined;
	let localLoading = $state(false);
	let disposed = false;
	const samples = $derived(localSample ? [...demoAssets, localSample] : demoAssets);
	const sample = $derived(samples.find((entry) => entry.id === sampleId));
	const publishedSample = $derived(sample?.edition ? { ...sample, edition: sample.edition } : null);
	const publishedChoices = $derived(publishedImport
		? [{ name: publishedImport.tour.title, tour: publishedImport.tour }, ...(publishedImport.relatedTours ?? [])]
		: []);
	const stop = $derived(tour?.stops.find((entry) => entry.id === selectedId) ?? tour?.stops[0]);
	const index = $derived(tour?.stops.findIndex((entry) => entry.id === stop?.id) ?? 0);
	const dirty = $derived(tour !== null && JSON.stringify(tour) !== baseline);
	$effect(() => { draftDirty = dirty; });
	const audioContext = $derived(`${sampleId}:${stop?.id ?? ''}:${mode}:${viewMode}:${asset?.url ?? ''}`);
	const worldLatitude = $derived(demoPlacement?.latitude ?? stop?.latitude ?? null);
	const worldLongitude = $derived(demoPlacement?.longitude ?? stop?.longitude ?? null);
	const worldHeading = $derived(demoPlacement?.heading ?? stop?.geoHeading ?? 0);
	const worldScale = $derived(demoPlacement?.scale ?? stop?.geoScale ?? 1);
	const hasWorldPlacement = $derived(worldLatitude !== null && worldLongitude !== null &&
		Number.isFinite(worldLatitude) && Number.isFinite(worldLongitude) &&
		Math.abs(worldLatitude) <= 85.051129 && Math.abs(worldLongitude) <= 180);
	$effect(() => {
		void sampleId;
		void asset?.url;
		worldConsent = false;
		demoPlacement = null;
	});
	const solar = $derived.by(() => {
		if (
			!stop?.sun?.enabled ||
			!validSunConfiguration(stop.sun) ||
			stop.latitude === null ||
			stop.longitude === null ||
			!Number.isFinite(stop.latitude) ||
			!Number.isFinite(stop.longitude) ||
			Math.abs(stop.latitude) > 90 ||
			Math.abs(stop.longitude) > 180
		)
			return null;
		const heading = stop.geoHeading ?? 0;
		if (!Number.isFinite(heading) || heading < 0 || heading > 360) return null;
		return {
			latitude: stop.latitude,
			longitude: stop.longitude,
			date: stop.sun.date,
			minutesUTC: stop.sun.minutesUTC,
			heading
		};
	});
	const key = () => `pure3d:authoring:v1:${sampleId}`;
	beforeNavigate((navigation) => {
		if (!(dirty || otherDraftDirty) || suspended || leaving || navigation.willUnload) return;
		navigation.cancel();
		const destination = navigation.to?.url;
		if (destination)
			confirm(
				'Leave Studio and discard unsaved changes? Save or export first to keep them.',
				() => {
					leaving = true;
					void goto(destination.href).catch(() => {
						leaving = false;
						error = 'Navigation failed. Your open tour is still here.';
					});
				}
			);
	});

	function confirm(message: string, action: () => void) {
		question = message;
		pendingAction = action;
		confirmation.showModal();
	}
	function copyToSequence() {
		if (!tour || !onsequence) return;
		try {
			const copy = validateTour($state.snapshot(tour), sampleId);
			playing = false;
			picking = false;
			onsequence({
				tour: copy,
				sourceMedia: $state.snapshot(publishedImport?.sourceMedia ?? []),
				file: sampleId === localSample?.id ? localFile : undefined
			});
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'The open tour could not be copied.';
		}
	}
	function select(id: string) {
		demoPlacement = null;
		selectedId = id;
		const selected = tour?.stops.find((entry) => entry.id === id);
		camera = selected?.camera ? structuredClone($state.snapshot(selected.camera)) : null;
		picking = false;
		imageFailed = false;
	}
	function chooseTool(next: string) {
		if (next === 'map') switchView('world');
		else if (viewMode === 'world' && ['navigate', 'label', 'view', 'light', 'sun'].includes(next)) {
			switchView('object');
			notice = 'Switched to Object view. Camera, anchor and lighting tools edit the object, not the world map.';
		}
		tool = next;
		if (next !== 'label') picking = false;
	}
	function switchView(next: typeof viewMode) {
		if (sample?.viewOnly || !stop) return;
		if (next === viewMode) return;
		viewMode = next;
		worldConsent = false;
		demoPlacement = null;
		picking = false;
		playing = false;
		if (mode === 'author') tool = next === 'world' ? 'map' : 'navigate';
	}
	function validPlacement(value: Placement) {
		return [value.latitude, value.longitude, value.heading, value.scale].every(Number.isFinite) &&
			Math.abs(value.latitude) <= 85.051129 && Math.abs(value.longitude) <= 180 &&
			value.heading >= 0 && value.heading <= 360 && value.scale >= 0.01 && value.scale <= 1000;
	}
	function applyPlacement(value: Placement) {
		if (mode !== 'author' || !stop || !validPlacement(value)) return;
		if (demoPlacement) {
			demoPlacement = { ...value };
			return;
		}
		stop.latitude = value.latitude;
		stop.longitude = value.longitude;
		stop.geoHeading = value.heading;
		stop.geoScale = value.scale;
		notice = 'World placement changed for this stop only. Save the draft to keep it.';
	}
	function previewDemoPlacement() {
		demoPlacement = { latitude: 52.0907, longitude: 5.1214, heading: 0, scale: asset?.kind === 'mesh' ? 0.1 : 1 };
		notice = 'Temporary Utrecht map demonstration only. This is not the asset’s location and is excluded from drafts and exports.';
	}
	function readDraft(id: string) {
		const fallback = publishedImport?.tour.assetId === id
			? structuredClone($state.snapshot(publishedImport.tour)) : starterTour(id);
		corruptDraft = false;
		draftReadable = false;
		stored = '';
		try {
			stored = localStorage.getItem(`pure3d:authoring:v1:${id}`) ?? '';
			draftReadable = true;
			tour = stored ? validateTour(JSON.parse(stored), id) : fallback;
			notice = stored
				? 'Saved draft reopened on this device.'
				: 'Sample tour ready. Nothing has been published.';
		} catch (reason) {
			tour = fallback;
			corruptDraft = !!stored;
			error = `The saved draft could not reopen. It has not been overwritten. ${reason instanceof Error ? reason.message : 'Storage is unavailable.'}`;
		}
		baseline = JSON.stringify(tour);
		select(tour!.stops[0].id);
	}
	function openPublishedChoice(index: number, automatic = false) {
		const choice = publishedChoices[index];
		if (!choice || choice.tour.assetId !== sampleId) return;
		const apply = () => {
			try {
				tour = validateTour(structuredClone($state.snapshot(choice.tour)), sampleId);
				publishedChoice = index;
				playing = false;
				picking = false;
				mode = 'author';
				select(tour.stops[0].id);
				notice = `“${choice.name}” opened as an editable local copy. Save or export to keep your changes; the original edition is unchanged.`;
			} catch (reason) {
				publishedError = reason instanceof Error ? reason.message : 'The published tour could not open.';
			}
		};
		let protectedDraft = dirty || !!stored || corruptDraft || !draftReadable;
		try {
			protectedDraft ||= (localStorage.getItem(key()) ?? '') !== stored;
		} catch {
			protectedDraft = true;
		}
		if (!automatic && protectedDraft)
			confirm(
				'Replace the open tour with this published copy? Unsaved edits will be discarded. Your saved draft, including any unreadable copy, remains untouched until you explicitly save. Export or recover it first if needed.',
				apply
			);
		else apply();
	}
	async function readPublishedEdition(automatic = false) {
		const entry = publishedSample;
		if (!entry) return;
		publishedAbort?.abort();
		const controller = new AbortController();
		publishedAbort = controller;
		const originalOpenTour = JSON.stringify(tour);
		publishedLoading = true;
		publishedError = '';
		try {
			const imported = await loadPublishedSvxTour(entry, controller.signal);
			if (controller.signal.aborted || disposed || sampleId !== entry.id) return;
			publishedImport = imported;
			publishedChoice = 0;
			let unchangedStorage = false;
			try {
				unchangedStorage = (localStorage.getItem(key()) ?? '') === stored;
			} catch {
				// Unknown storage state must never authorise automatic replacement.
			}
			if (automatic && draftReadable && unchangedStorage && !stored && !corruptDraft &&
				!dirty && JSON.stringify(tour) === originalOpenTour) {
				openPublishedChoice(0, true);
			} else {
				notice = 'Published tours are ready. Your current draft was preserved. Choose a tour and explicitly open a local copy to replace it.';
			}
		} catch (reason) {
			if (!controller.signal.aborted && sampleId === entry.id)
				publishedError = reason instanceof Error ? reason.message : 'The published scene could not be imported.';
		} finally {
			if (publishedAbort === controller) publishedLoading = false;
		}
	}
	function launchPublishedEdition() {
		const entry = publishedSample ?? samples.find((item) => item.edition);
		if (!entry) {
			notice = 'No public edition is available in this sample list.';
			return;
		}
		if (entry.id !== sampleId) changeSample(entry.id);
		else if (!publishedImport && !publishedLoading) void readPublishedEdition(true);
	}
	async function loadAsset(id: string) {
		const current = ++request;
		asset = null;
		loading = true;
		try {
			const entry = samples.find((item) => item.id === id);
			if (!entry) throw new Error('This sample is unavailable.');
			if (entry.viewOnly) return;
			const resolved = await entry.resolve();
			if (current === request) asset = { ...resolved, kind: entry.kind, name: entry.name };
		} catch (reason) {
			if (current === request)
				error = reason instanceof Error ? reason.message : 'The sample could not load.';
		} finally {
			if (current === request) loading = false;
		}
	}
	function changeSample(id: string, updateUrl = true) {
		const change = () => {
			publishedAbort?.abort();
			publishedImport = null;
			publishedLoading = false;
			publishedError = '';
			publishedChoice = 0;
			playing = false;
			sampleId = id;
			const entry = samples.find((item) => item.id === id);
			if (mode === 'compare' && id !== 'baby-doll' && !entry?.edition) mode = 'author';
			error = '';
			if (samples.find((entry) => entry.id === id)?.viewOnly) {
				viewMode = 'object';
				tour = null;
				baseline = '';
				selectedId = '';
				camera = null;
				picking = false;
				notice = 'Official view-only reference. Choose a native sample to author a tour.';
				if (mode === 'reader') mode = 'author';
			} else readDraft(id);
			void loadAsset(id);
			if (entry?.edition) {
				viewMode = 'object';
				void readPublishedEdition(true);
			}
			if (updateUrl) {
				const url = new URL(location.href);
				url.searchParams.set('sample', id);
				replaceState(url, page.state);
			}
		};
		if (dirty)
			confirm(
				'Switch sample and discard changes since your last save? Export or save first to keep them.',
				change
			);
		else change();
	}
	async function openLocalSplat(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		localLoading = true;
		error = '';
		try {
			if (!/\.ply$/i.test(file.name))
				throw new Error('Choose a self-contained Gaussian splat PLY file up to 100 MiB.');
			const { id } = await inspectStudioFile(file);
			if (disposed) return;
			const open = () => {
				publishedAbort?.abort();
				publishedImport = null;
				publishedLoading = false;
				publishedError = '';
				if (localUrl) URL.revokeObjectURL(localUrl);
				localUrl = URL.createObjectURL(file);
				localFile = file;
				const url = localUrl;
				localSample = {
					id,
					kind: 'splat',
					name: file.name,
					credit: 'Your local file. Not uploaded, published or included in exported tours.',
					resolve: async () => ({ url, filename: file.name })
				};
				sampleId = id;
				if (mode === 'compare') mode = 'author';
				playing = false;
				error = '';
				readDraft(id);
				void loadAsset(id);
			};
			if (dirty)
				confirm(
					'Open this local splat and discard unsaved changes? Save or export first to keep them.',
					open
				);
			else open();
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'The local splat could not open.';
		} finally {
			localLoading = false;
			input.value = '';
		}
	}
	function save(replaceCorrupt = false) {
		if (!tour) return;
		error = '';
		try {
			const clean = validateTour($state.snapshot(tour), sampleId);
			if ((localStorage.getItem(key()) ?? '') !== stored)
				throw new Error(
					'This draft changed in another tab. Export your work before reopening it. Nothing was overwritten.'
				);
			if (corruptDraft && !replaceCorrupt) {
				confirm(
					'Replace the unreadable saved draft? This cannot be undone. Export or recover the old browser storage first if you need it.',
					() => save(true)
				);
				return;
			}
			const serialised = JSON.stringify(clean);
			localStorage.setItem(key(), serialised);
			stored = serialised;
			baseline = JSON.stringify(tour);
			corruptDraft = false;
			notice = 'Draft saved on this browser only. Export a copy to keep it elsewhere.';
		} catch (reason) {
			error =
				reason instanceof Error ? reason.message : 'Draft could not save. Export a copy instead.';
		}
	}
	function reopen() {
		const action = () => {
			error = '';
			playing = false;
			readDraft(sampleId);
		};
		if (dirty) confirm('Reopen the saved draft and discard unsaved changes?', action);
		else action();
	}
	function addStop() {
		if (!tour || tour.stops.length >= 50) return;
		const added = newStop(tour.stops.length + 1);
		tour.stops.push(added);
		select(added.id);
	}
	function moveStop(direction: number) {
		if (!tour || !stop) return;
		const target = index + direction;
		if (target < 0 || target >= tour.stops.length) return;
		const entries = [...tour.stops];
		[entries[index], entries[target]] = [entries[target], entries[index]];
		tour.stops = entries;
	}
	function deleteStop() {
		if (!tour || !stop || tour.stops.length <= 1) return;
		const id = stop.id;
		confirm(`Delete “${stop.title}” and its story, label and viewpoint?`, () => {
			if (!tour) return;
			tour.stops = tour.stops.filter((entry) => entry.id !== id);
			select(tour.stops[Math.min(index, tour.stops.length - 1)].id);
		});
	}
	function step(direction: number) {
		if (!tour) return;
		select(tour.stops[Math.max(0, Math.min(tour.stops.length - 1, index + direction))].id);
	}
	function resetPanelSizes() {
		for (const pane of [
			outlineWidth,
			outlineHeight,
			stageHeight,
			inspectorWidth,
			inspectorHeight,
			readerWidth,
			readerHeight
		]) {
			pane.reset();
		}
		fileMenu.open = false;
		fileMenu.querySelector('summary')?.focus();
		notice = 'Panel sizes reset.';
	}

	function switchMode(next: typeof mode) {
		if (next === 'compare' && sampleId !== 'baby-doll' && !sample?.edition) {
			notice = 'Open a published edition to compare its exact original Voyager scene, or choose Baby Doll for the separate temporary exercise.';
			return;
		}
		playing = false;
		picking = false;
		mode = next;
		demoPlacement = null;
		if (next === 'compare') {
			viewMode = 'object';
			worldConsent = false;
		}
		if (next === 'reader' && stop) select(stop.id);
	}
	function exportTour() {
		try {
			const clean = validateTour($state.snapshot(tour), sampleId);
			const url = URL.createObjectURL(
				new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' })
			);
			const link = document.createElement('a');
			link.href = url;
			link.download = `pure3d-tour-${sampleId.replace(/[^a-z0-9_-]/gi, '_')}.json`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
			notice = 'Tour exported. Model files, linked images and audio recordings are not included.';
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'Export failed.';
		}
	}
	async function importTour(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		const importingAsset = sampleId;
		try {
			if (file.size > MAX_TOUR_BYTES) throw new Error('Choose a JSON file smaller than 2 MB.');
			const imported = validateTour(JSON.parse(await file.text()), importingAsset);
			if (sampleId !== importingAsset) throw new Error('Sample changed. Please import again.');
			confirm(
				'Replace the open tour with this imported copy? Your saved draft will not change until you save.',
				() => {
					playing = false;
					tour = imported;
					select(imported.stops[0].id);
					notice = 'Tour imported into the workspace. Save to keep it on this device.';
				}
			);
		} catch (reason) {
			error = reason instanceof Error ? reason.message : 'The JSON file could not be imported.';
		} finally {
			input.value = '';
		}
	}
	$effect(() => {
		if (!playing || mode !== 'reader' || !tour) return;
		if (publicUrl(stop?.audio?.url ?? '')) {
			playing = false;
			notice = 'This stop includes audio. Start it yourself, then choose Next when ready.';
			return;
		}
		const timer = setInterval(() => {
			if (!tour || index >= tour.stops.length - 1) {
				playing = false;
				return;
			}
			step(1);
		}, 8000);
		return () => clearInterval(timer);
	});
	onMount(() => {
		audioListener = new EventTarget();
		const requestedSample = new URL(location.href).searchParams.get('sample');
		const initial = (requestedSample === 'published'
			? demoAssets.find((entry) => entry.edition)
			: demoAssets.find((entry) => entry.id === requestedSample)) ??
			demoAssets.find((entry) => entry.kind === 'splat' && !entry.viewOnly) ?? demoAssets[0];
		if (initial) changeSample(initial.id, false);
		const protect = (event: BeforeUnloadEvent) => {
			if (dirty) {
				event.preventDefault();
				event.returnValue = '';
			}
		};
		window.addEventListener('beforeunload', protect);
		return () => {
			disposed = true;
			publishedAbort?.abort();
			request++;
			if (localUrl) URL.revokeObjectURL(localUrl);
			window.removeEventListener('beforeunload', protect);
		};
	});
</script>

{#snippet publishedEditionInfo()}
	{#if publishedSample}
		<PublishedSvxImport
			sample={publishedSample}
			loading={publishedLoading}
			error={publishedError}
			coverage={publishedImport?.coverage ?? null}
			provenance={publishedImport?.tour.stops[0]?.citation ?? ''}
			sourceMedia={publishedImport?.sourceMedia ?? []}
			choices={publishedChoices}
			selected={publishedChoice}
			onchoice={(index) => { publishedChoice = index; }}
			onopen={(index) => openPublishedChoice(index)}
			onload={() => { void readPublishedEdition(); }}
			oncompare={() => switchMode('compare')}
		/>
	{/if}
{/snippet}

<div id="authoring-workspace">
	<header class="command-bar">
		<div class="studio-brand">
			<a
				href={resolve('/3d-lab')}
				class="back-link"
				aria-label="Back to 3D Lab"
				title="Back to 3D Lab">←</a
			>
			<div>
				<h1>PURE3D <span>Studio</span></h1>
				<p>EXPERIMENTAL / LOCAL ONLY</p>
			</div>
		</div>
		<nav aria-label="Workspace mode" class="mode-switch">
			{#each ['author', 'reader', 'compare'] as item}
				<button
					type="button"
					class="mode-button"
					aria-pressed={mode === item}
					disabled={(item === 'compare' && sampleId !== 'baby-doll' && !sample?.edition) || (!!sample?.viewOnly && item === 'reader')}
					title={item === 'compare' && sampleId !== 'baby-doll' && !sample?.edition ? 'Open a published edition or choose Baby Doll to use the Voyager comparison' : undefined}
					onclick={() => switchMode(item as typeof mode)}
				>
					{item === 'author'
						? sample?.viewOnly
							? 'View reference'
							: 'Design'
						: item === 'reader'
							? 'Read tour'
							: 'Compare'}
				</button>
			{/each}
		</nav>
		<div class="file-actions">
			<span class="draft-state" title={dirty ? 'Unsaved changes' : 'No unsaved changes'}
				><span class:unsaved={dirty}></span>{sample?.viewOnly
					? 'View only'
					: dirty
						? 'Unsaved'
						: 'Local draft'}</span
			>
			<details class="file-menu" bind:this={fileMenu}>
				<summary>File <span aria-hidden="true">⌄</span></summary>
				<div class="file-options">
					<button type="button" onclick={resetPanelSizes}>Reset panel sizes</button>
					{#if onstudio}
						<button type="button" onclick={() => { fileMenu.open = false; onstudio?.(); }}>Scene setup and timeline</button>
					{/if}
					{#if onsequence}
						<button type="button" disabled={!tour} onclick={() => {
							fileMenu.open = false;
							copyToSequence();
						}}>Open current tour in timeline</button>
					{/if}
					<button
						type="button"
						disabled={!tour}
						onclick={() => {
							fileMenu.open = false;
							reopen();
						}}>Reopen saved draft</button
					>
					<button
						type="button"
						disabled={!tour}
						onclick={() => {
							fileMenu.open = false;
							exportTour();
						}}>Export tour JSON</button
					>
					<label
						>Import tour JSON<input
							class="sr-only"
							type="file"
							accept=".json,application/json"
							onchange={(event) => {
								fileMenu.open = false;
								void importTour(event);
							}}
							disabled={!tour}
						/></label
					>
					<p>Only on this device. Nothing is published.</p>
				</div>
			</details>
			<button
				type="button"
				class="save-command btn btn-primary"
				onclick={() => save()}
				disabled={!tour}>Save draft <span aria-hidden="true">↗</span></button
			>
		</div>
	</header>
	{#if error}<div role="alert" class="rounded-lg bg-error/10 p-4 text-sm">
			<strong>Could not complete the action.</strong>
			{error}<button type="button" class="btn ml-2 btn-ghost btn-sm" onclick={() => (error = '')}
				>Dismiss</button
			>
		</div>{/if}

	{#if suspended}
		<!-- Keep the draft in memory while the sequence workspace owns the renderer. -->
	{:else if mode === 'compare'}
		<div class="comparison-surface space-y-4">
			{@render publishedEditionInfo()}
			{#key sampleId}<VoyagerComparison {sample} />{/key}
		</div>
	{:else}
		<div
			class="studio-body"
			bind:clientWidth={workspaceWidth}
			style:--original-outline-size={`${outlineSize}px`}
			style:--original-stage-size={`${stageSize}px`}
			style:--original-side-size={`${sideSize}px`}
		>
			<aside id="original-studio-outline" class="outline">
				<div class="outline-heading">
					<h2>Project</h2>
					<span>01</span>
				</div>
				{#if tour}<details class="tour-settings">
						<summary>Tour settings</summary><label class="field"
							>Tour title<input
								class="input w-full"
								name="tour-title"
								maxlength="200"
								required
								bind:value={tour.title}
							/></label
						>
					</details>{/if}
				<label class="block space-y-2 text-sm font-medium"
					>Sample
					<select
						class="select w-full"
						value={sampleId}
						onchange={(event) => {
							changeSample(event.currentTarget.value);
							event.currentTarget.value = sampleId;
						}}
					>
						{#each samples as entry (entry.id)}<option value={entry.id}
								>{entry.name} · {entry.viewOnly ? 'view only' : entry.kind}</option
							>{/each}
					</select>
				</label>
				<button type="button" class="btn btn-outline btn-sm w-full"
					disabled={!samples.some((entry) => entry.edition)}
					onclick={launchPublishedEdition}>Open published edition</button>
				{@render publishedEditionInfo()}
				<details class="asset-details">
					<summary>About this sample / local files</summary>
					<p class="text-xs text-base-content/60">{sample?.credit}</p>
					<label class="field"
						>Try your own splat PLY
						<input
							type="file"
							accept=".ply"
							class="file-input w-full"
							disabled={localLoading}
							onchange={openLocalSplat}
						/>
					</label>
					{#if localLoading}<p role="status" class="text-xs">Checking the local file…</p>{/if}
					<p class="text-xs text-base-content/60">
						Up to 100 MiB and 1,000,000 splats: uncompressed binary little-endian Gaussian PLY with
						scalar float properties only. Local files
						stay in memory and are never uploaded. After refresh, choose the same file again to
						reopen its draft. Identical file contents share a draft; changed contents start a
						separate one. JSON exports contain the tour, not the file. The last chosen local file
						remains available until you replace it or leave this page.
					</p>
				</details>
				{#if !sample?.viewOnly}<div class="space-y-3">
						<div class="flex items-center justify-between gap-2">
							<h2 class="text-sm font-semibold">Tour stops</h2>
							<span class="text-xs">{tour?.stops.length ?? 0} / 50</span>
						</div>
						<ol class="space-y-2">
							{#each tour?.stops ?? [] as entry, i (entry.id)}
								<li>
									<button
										type="button"
										class="stop-button"
										class:selected={stop?.id === entry.id}
										aria-current={stop?.id === entry.id ? 'step' : undefined}
										onclick={() => {
											playing = false;
											select(entry.id);
										}}
									>
										<span class="stop-number">{String(i + 1).padStart(2, '0')}</span><span
											class="min-w-0 break-words"
											>{entry.title || 'Untitled stop'}<small class="block font-normal opacity-60"
												>{entry.camera ? 'Viewpoint saved' : 'Free exploration'}</small
											></span
										>
									</button>
								</li>
							{/each}
						</ol>
						{#if mode === 'author'}<button
								type="button"
								class="btn w-full btn-outline"
								disabled={!tour || tour.stops.length >= 50}
								onclick={addStop}>+ Add stop</button
							>{/if}
					</div>
					<details class="text-sm">
						<summary class="cursor-pointer font-medium">A comparable task</summary>
						<p class="pt-3 text-base-content/70">
							Create two stops: an overview and a detail. Save each view, label the detail, add a
							short story and a source. Set a place only when supported. Read the tour, then try the
							same task in Voyager. The starter text is a demonstration, not scholarship.
						</p>
					</details>
				{/if}
			</aside>
			<StudioSplitter
				class="original-outline-split"
				label="Resize project outline"
				controls="original-studio-outline"
				axis={compact.current ? 'y' : 'x'}
				value={outlineSize}
				min={outlineMin}
				max={outlineMax}
				onresize={outlinePane.resize}
			/>

			<div class="work-surface" class:has-inspector={!!(stop && tour)}>
				<div class="surface-heading">
					<div>
						<span class="surface-dot"></span>
						<h2>{sample?.name || 'Opening studio'}</h2>
					</div>
					{#if sample && !sample.viewOnly && stop}
						<div class="view-mode-switch" role="group" aria-label="Main scene view">
							<button type="button" aria-pressed={viewMode === 'object'} onclick={() => switchView('object')}>Object</button>
							<button type="button" aria-pressed={viewMode === 'world'} onclick={() => switchView('world')}>World</button>
						</div>
					{/if}
					<span
						>{sample?.kind === 'splat' ? 'Gaussian splat' : 'Mesh'}
						<span class="surface-divider">/</span>
						{sample?.viewOnly
							? 'OFFICIAL VIEW ONLY'
							: mode === 'author'
								? 'DESIGN'
								: 'READER'}</span
					>
				</div>
				<div
					id="original-studio-viewport"
					class="viewer-shell"
					class:static-viewer={!!sample?.viewOnly || !asset}
				>
					{#if sample?.viewOnly}
						<div class="space-y-3 bg-base-200 p-4 text-sm">
							<p><strong>Official view-only reference.</strong> {sample.viewOnly.reason}</p>
							<p>{sample.credit}</p>
							<a class="link" href={sample.viewOnly.url} target="_blank" rel="noopener noreferrer">
								Open {sample.name} on SuperSplat ↗
							</a>
							<p class="text-base-content/70">
								This third-party viewer makes network requests to SuperSplat and uses your graphics
								hardware. PURE3D cannot add labels, save viewpoints or edit this capture. Choose
								Carder Bee, Knock Community Hall, Footwear, Baby Doll or a local PLY for native authoring.
							</p>
						</div>
						<iframe
							src={sample.viewOnly.embedUrl}
							title={`${sample.name} · official SuperSplat viewer, view only`}
							class="h-[560px] w-full border-0"
							allow="fullscreen"
							allowfullscreen
							referrerpolicy="no-referrer"
						></iframe>
					{:else if loading}<div
							class="grid min-h-96 animate-pulse place-items-center bg-base-200 p-8 text-base-content/60"
							role="status"
						>
							Resolving public sample…
						</div>
					{:else if asset && stop}
						{#if viewMode === 'world'}
							<div class="world-stage" class:world-reader={mode === 'reader'}>
								{#if worldConsent}
									{#key `${sampleId}:${stop.id}`}
										<WorldViewport {asset}
											latitude={worldLatitude} longitude={worldLongitude}
											heading={worldHeading} scale={worldScale}
											readOnly={mode === 'reader'}
											onplace={(value) => { if (viewMode === 'world' && worldConsent) applyPlacement(value); }} />
									{/key}
									<div class="world-notice">
										<span>{demoPlacement ? 'TEMPORARY DEMO · NOT THE ASSET’S LOCATION' : hasWorldPlacement ? 'ARTISTIC STOP PLACEMENT · NOT A SURVEY' : 'NO LOCATION ASSIGNED TO THIS STOP'}</span>
										<div>
											{#if demoPlacement}<button type="button" onclick={() => (demoPlacement = null)}>End demo</button>
											{:else if !hasWorldPlacement}<button type="button" onclick={previewDemoPlacement}>Try temporary demo placement</button>{/if}
											<button type="button" onclick={() => { worldConsent = false; }}>Disconnect map</button>
										</div>
									</div>
								{:else}
									<section class="world-consent" aria-labelledby="world-consent-title">
										<span class="world-eyebrow">OBJECT / WORLD</span>
										<h2 id="world-consent-title">Put the scene in context.</h2>
										<p>World view draws the native asset over an interactive MapLibre map. Placement is an artistic choice for this stop, not a surveyed site or a claim about the asset’s origin.</p>
										<p>Loading the map connects to OpenStreetMap (OSM) tile servers. They receive your IP address, this site’s origin and the approximate area you view. No map request is made before you opt in here; consent is not stored in a draft.</p>
										<p class="text-sm text-base-content/60">Your Object camera and 3D anchors are separate from World placement. Only one scene renderer runs at a time.</p>
										<div class="world-consent-actions">
											<button type="button" class="btn btn-primary" onclick={() => (worldConsent = true)}>Load World map</button>
											<button type="button" class="btn btn-outline" onclick={() => switchView('object')}>Back to Object</button>
										</div>
									</section>
								{/if}
								{#if mode === 'author' && worldConsent}<div class="world-tools"><StudioToolbar active={tool} onchange={chooseTool} /></div>{/if}
							</div>
						{:else}
						<AuthoringViewport
							{asset}
							{camera}
							light={stop.light}
							anchor={stop.anchor}
							label={stop.label}
							{solar}
							listener={audioListener ?? undefined}
							transitionMs={mode === 'reader' && stop.transition !== 'cut' ? 850 : 0}
							{tool}
							tools={mode === 'author' ? designTools : undefined}
							{picking}
							readonly={mode === 'reader'}
							onpick={(point) => {
								if (stop && mode === 'author') {
									stop.anchor = point;
									picking = false;
									notice = 'Label anchored. Edit its text in the Label inspector.';
								}
							}}
							oncapture={(view) => {
								if (stop && mode === 'author') {
									stop.camera = view;
									notice = 'Viewpoint saved for this stop.';
								}
							}}
						/>
						{/if}
					{:else}<div class="grid min-h-96 place-items-center gap-4 bg-base-200 p-8">
							<p>The sample is not available yet. Your tour text is still editable.</p>
							<button type="button" class="btn btn-outline" onclick={() => loadAsset(sampleId)}
								>Retry sample</button
							>
						</div>
						{#if mode === 'author'}<div class="fallback-tools">
								<StudioToolbar active={tool} onchange={chooseTool} />
							</div>{/if}
					{/if}
				</div>
				{#if compact.current}
					<StudioSplitter
						class="original-stage-split"
						label="Resize original 3D stage"
						controls="original-studio-viewport"
						axis="y"
						value={stageSize}
						min={240}
						max={stageMax}
						onresize={stageHeight.resize}
					/>
				{/if}
				{#if stop && tour}
					{#if !compact.current}{@render inspectorSplitter()}{/if}
					{#if mode === 'reader'}
						<article id="stop-inspector" class="reader-inspector space-y-4">
							<div class="flex flex-wrap items-center justify-between gap-3">
								<span class="text-xs tracking-widest uppercase"
									>Stop {index + 1} of {tour.stops.length}</span
								>
								<div class="flex flex-wrap gap-2">
									<button
										type="button"
										class="btn btn-outline btn-sm"
										disabled={index === 0}
										onclick={() => {
											playing = false;
											step(-1);
										}}>← Previous</button
									>
									<button
										type="button"
										class="btn btn-outline btn-sm"
										disabled={!!publicUrl(stop.audio?.url ?? '')}
										onclick={() => {
											if (tour && index === tour.stops.length - 1) select(tour.stops[0].id);
											playing = !playing;
										}}>{playing ? 'Pause' : 'Play tour'}</button
									>
									<button
										type="button"
										class="btn btn-outline btn-sm"
										disabled={index === tour.stops.length - 1}
										onclick={() => {
											playing = false;
											step(1);
										}}>Next →</button
									>
								</div>
							</div>
							<p class="text-sm text-base-content/60">
								{tour.title}{playing ? ' · Advances every 8 seconds' : ''}
							</p>
							{#if publicUrl(stop.audio?.url ?? '')}<p class="text-xs text-base-content/60">
									This audio stop waits for you. Start the recording yourself, then choose Next when
									ready.
								</p>{/if}
							<h2 class="text-2xl font-semibold">{stop.title}</h2>
							{#if stop.period || stop.place}<p class="text-sm text-base-content/70">
									{[stop.period, stop.place].filter(Boolean).join(' · ')}
								</p>{/if}
							<StudioContentReader
								text={stop.story}
								html={stop.storyHtml}
								empty="No story has been added to this stop."
							/>
							{#if publicUrl(stop.image) && stop.alt.trim() && !imageFailed}<img
									src={publicUrl(stop.image)!}
									alt={stop.alt}
									class="max-h-96 max-w-full rounded-lg object-contain"
									loading="lazy"
									referrerpolicy="no-referrer"
									onerror={() => (imageFailed = true)}
								/>{/if}
							{#if imageFailed}<p class="text-sm text-base-content/60">
									The linked image could not load. {stop.alt}
								</p>{/if}
							{#if stop.citation || publicUrl(stop.source)}<section class="space-y-2 text-sm">
									<h3 class="font-semibold">Sources</h3>
									<p class="whitespace-pre-wrap">{stop.citation}</p>
									{#if publicUrl(stop.source)}<a
											class="link break-all"
											href={publicUrl(stop.source)!}
											target="_blank"
											rel="noopener noreferrer">Read source ↗</a
										>{/if}
								</section>{/if}
							{#if stop.audio?.url}{@render audioPreview()}{/if}
							<section class="space-y-3">
								<h3 class="text-sm font-medium">{demoPlacement ? 'Temporary demo, not authored location' : 'World placement'}</h3>
								{#if viewMode === 'world'}
									<WorldPlacementControls latitude={worldLatitude} longitude={worldLongitude}
										heading={worldHeading} scale={worldScale} readOnly />
								{:else}
									<p class="text-xs text-base-content/60">{stop.latitude === null || stop.longitude === null ? 'No location assigned to this stop.' : `${stop.latitude.toFixed(5)}°, ${stop.longitude.toFixed(5)}° · artistic placement, not a survey.`}</p>
									<button type="button" class="btn btn-outline w-full" onclick={() => switchView('world')}>Show in World view →</button>
								{/if}
							</section>
							{#if solar}<p class="text-xs text-base-content/60">
									Simulated sunlight: {solar.date} at {String(
										Math.floor(solar.minutesUTC / 60)
									).padStart(2, '0')}:{String(solar.minutesUTC % 60).padStart(2, '0')} UTC. This is not
									the stop’s historical period.
								</p>{/if}
						</article>
					{:else}
						<form
							id="stop-inspector"
							class="inspector"
							aria-label="Tour and stop editor"
							onsubmit={(event) => {
								event.preventDefault();
								save();
							}}
						>
							<div class="inspector-heading">
								<p>
									STOP {String(index + 1).padStart(2, '0')} / {String(tour.stops.length).padStart(
										2,
										'0'
									)}
								</p>
								<h2>
									{tool === 'navigate'
										? 'Explore the scene'
										: tool === 'view'
											? 'Viewpoint'
											: tool === 'light'
												? 'Light and exposure'
												: tool === 'sun'
													? 'Sun and time'
													: tool === 'audio'
														? 'Audio at this stop'
														: tool === 'map'
															? 'Map placement'
															: tool === 'label'
																? 'Anchored label'
																: tool === 'media'
																	? 'Media and evidence'
																	: tool === 'place'
																		? 'Place and period'
																		: 'Shape the story'}
								</h2>
								<span>{stop.title}</span>
							</div>
							<div class="stop-actions">
								<button
									type="button"
									class="btn btn-outline btn-sm"
									disabled={index === 0}
									title="Move stop up"
									aria-label="Move stop up"
									onclick={() => moveStop(-1)}>↑</button
								>
								<button
									type="button"
									class="btn btn-outline btn-sm"
									disabled={index === tour.stops.length - 1}
									title="Move stop down"
									aria-label="Move stop down"
									onclick={() => moveStop(1)}>↓</button
								>
								<button
									type="button"
									class="btn btn-outline btn-sm"
									disabled={tour.stops.length <= 1}
									onclick={deleteStop}>Delete stop</button
								>
							</div>
							{#if tool === 'story'}
								<label class="field"
									>Stop title<input
										class="input w-full"
										name="stop-title"
										maxlength="200"
										required
										bind:value={stop.title}
									/></label
								>
								{#key stop.id}
									<StudioContentField
										text={stop.story}
										html={stop.storyHtml}
										onchange={({ text, html }) => {
											if (!stop) return;
											stop.story = text;
											stop.storyHtml = html;
										}}
									/>
								{/key}
								<p class="inspector-hint">
									Write what this view helps a reader notice. Add sources and image credits with the
									Media tool.
								</p>
							{/if}
							{#if tool === 'label'}
								<fieldset class="space-y-3">
									<legend class="sr-only">Anchored label</legend>
									<label class="field"
										>Anchored label text<input
											class="input w-full"
											name="label"
											maxlength="200"
											bind:value={stop.label}
										/></label
									>
									<div class="flex flex-wrap gap-2">
										<button
											type="button"
											class="btn btn-outline btn-sm"
											aria-pressed={picking}
											disabled={!asset}
											onclick={() => (picking = !picking)}
											>{picking
												? 'Cancel placement'
												: stop.anchor
													? 'Move label on model'
													: 'Place label on model'}</button
										>
										<button
											type="button"
											class="btn btn-outline btn-sm"
											disabled={!stop.anchor}
											onclick={() => (stop.anchor = null)}>Remove anchor</button
										>
										{#if !stop.anchor}<button
												type="button"
												class="btn btn-outline btn-sm"
												onclick={() => (stop.anchor = [0, 0, 0])}>Enter anchor coordinates</button
											>{/if}
									</div>
									<p class="text-xs text-base-content/60">
										{picking
											? 'Click a visible surface in the viewer to anchor this stop’s label.'
											: 'Place the label on a visible surface or enter model coordinates. A splat anchor is a visual approximation, not a measured physical location.'}
									</p>
									{#if stop.anchor}
										<div class="grid grid-cols-3 gap-3">
											{#each ['X', 'Y', 'Z'] as axis, axisIndex}
												<label class="field"
													>Anchor {axis}<input
														type="number"
														step="any"
														min="-1000000000"
														max="1000000000"
														class="input w-full"
														name={`anchor-${axis}`}
														required
														value={stop.anchor[axisIndex]}
														{@attach scrubDraft(0.01)}
														oninput={(event) => {
															if (stop.anchor) {
																const coordinates = [...stop.anchor] as [number, number, number];
																coordinates[axisIndex] = event.currentTarget.valueAsNumber;
																stop.anchor = coordinates;
															}
														}}
													/></label
												>
											{/each}
										</div>
									{/if}
								</fieldset>
							{/if}
							{#if tool === 'light'}
								<fieldset class="grid gap-4 sm:grid-cols-3">
									<legend class="mb-3 text-sm font-semibold">Lighting for this stop</legend>
									{#if asset?.kind !== 'splat'}
										<label class="field"
											>Intensity · {stop.light.intensity.toFixed(1)}<input
												type="range"
												min="0"
												max="5"
												step="0.1"
												name="intensity"
												bind:value={stop.light.intensity}
											/></label
										>
										<label class="field"
											>Direction · {stop.light.azimuth}°<input
												type="range"
												min="0"
												max="360"
												step="1"
												name="azimuth"
												disabled={!!solar}
												bind:value={stop.light.azimuth}
											/></label
										>
									{:else}
										<p class="text-sm text-base-content/70 sm:col-span-2">
											Splats have baked colour. Directional lighting does not apply; exposure
											adjusts brightness.
										</p>
									{/if}
									<label class="field"
										>Exposure · {stop.light.exposure.toFixed(1)}<input
											type="range"
											min="0.1"
											max="3"
											step="0.1"
											name="exposure"
											bind:value={stop.light.exposure}
										/></label
									>
								</fieldset>
								{#if solar && asset?.kind === 'mesh'}<p class="inspector-hint">
										The Sun tool controls light direction for this stop. Disable simulated sunlight
										there to use a manual direction.
									</p>{/if}
							{/if}
							{#if tool === 'audio'}
								<AudioInspector
									audio={stop.audio ?? null}
									onchange={(value) => {
										if (stop) stop.audio = value;
									}}
									onplace={() => chooseTool('label')}
								>
									{@render audioPreview()}
								</AudioInspector>
								{#if stop.audio}<button
										type="button"
										class="btn w-full btn-outline"
										onclick={() => {
											stop.audio = null;
										}}>Remove audio from this stop</button
									>{/if}
							{/if}
							{#if tool === 'sun'}
								{#key `${sampleId}:${stop.id}`}
									<SunInspector
										latitude={stop.latitude}
										longitude={stop.longitude}
										sun={stop.sun ?? null}
										onchange={(value) => {
											if (stop) stop.sun = value;
										}}
									/>
								{/key}
								<p class="inspector-hint">
									This is a lighting simulation, not a historical date or provenance claim. Period
									and place text remain in the Place tool.
								</p>
								{#if asset?.kind === 'splat'}<p class="inspector-hint">
										This splat has baked colour. The simulated sun can show its direction and time,
										but cannot physically relight the recorded scene.
									</p>{/if}
							{/if}
							{#if tool === 'map'}
								<p class="inspector-hint">World is the main scene, not a second preview. Drag to pan; right drag or Ctrl drag to pitch and rotate. Use the map’s zoom buttons, arrows and +/− keys. The Frame model action centres an assigned placement.</p>
								{#if demoPlacement}<p class="demo-placement-note">Temporary map demonstration only. These controls affect the preview, not this stop. End the demo to edit authored placement.</p>{/if}
								<WorldPlacementControls latitude={worldLatitude} longitude={worldLongitude}
									heading={worldHeading} scale={worldScale} onchange={applyPlacement} />
								{#if viewMode !== 'world'}<button type="button" class="btn btn-outline w-full" onclick={() => switchView('world')}>Open World in the main scene →</button>{/if}
								<p class="inspector-hint">
									Heading (0–360°) and placement scale (0.01–1000) belong to this stop. This visual
									map placement does not calibrate the original asset or establish its real physical
									dimensions.
								</p>
								{#if !demoPlacement && (stop.latitude !== null || stop.longitude !== null)}<button
										type="button"
										class="btn w-full btn-outline"
										onclick={() => {
											stop.latitude = null;
											stop.longitude = null;
										}}>Clear map coordinates</button
									>{/if}
							{/if}
							{#if tool === 'media'}
								<section class="space-y-4">
									<h3 class="text-sm font-semibold">Image and evidence</h3>
									<p class="text-xs text-base-content/60">
										Use public HTTPS links without credentials. Images load from their host in
										reader mode. Only add material you have permission to use.
									</p>
									<label class="field"
										>Image URL<input
											type="url"
											class="input w-full"
											name="image"
											maxlength="2048"
											bind:value={stop.image}
											placeholder="https://"
										/></label
									>
									<label class="field"
										>Image alternative text<input
											class="input w-full"
											name="image-alt"
											maxlength="1000"
											required={!!stop.image}
											bind:value={stop.alt}
										/></label
									>
									<label class="field"
										>Citation and image credit<textarea
											class="textarea w-full"
											name="citation"
											maxlength="4000"
											bind:value={stop.citation}
										></textarea></label
									>
									<label class="field"
										>Source URL<input
											type="url"
											class="input w-full"
											name="source"
											maxlength="2048"
											bind:value={stop.source}
											placeholder="https://"
										/></label
									>
								</section>
							{/if}
							{#if tool === 'place'}
								<section class="space-y-4">
									<h3 class="text-sm font-semibold">Period and place</h3>
									<p class="text-xs text-base-content/60">
										Leave unknown information blank. Historical period and place text are
										independent of map placement and the simulated date and UTC time in the Sun
										tool.
									</p>
									<div class="grid gap-4 sm:grid-cols-2">
										<label class="field"
											>Period or date<input
												class="input w-full"
												name="period"
												maxlength="200"
												bind:value={stop.period}
											/></label
										>
										<label class="field"
											>Place name<input
												class="input w-full"
												name="place"
												maxlength="300"
												bind:value={stop.place}
											/></label
										>
									</div>
									<button
										type="button"
										class="btn w-full btn-outline"
										onclick={() => chooseTool('map')}>Place this stop on a map →</button
									>
								</section>
							{/if}
							{#if tool === 'navigate' || tool === 'view'}
								<section class="space-y-4">
									<div class="view-status">
										<span aria-hidden="true">◎</span><strong
											>{stop.camera ? 'A viewpoint is saved' : 'Find your point of view'}</strong
										>
										<p>
											{stop.camera
												? 'Selecting this stop recalls its camera position and target.'
												: 'Orbit, pan and zoom to frame the scene for this stop.'}
										</p>
									</div>
									{#if tool === 'view'}
										<label class="field"
											>Reader transition into this stop
											<select
												name="view-transition"
												class="select w-full"
												value={stop.transition ?? 'glide'}
												onchange={(event) => {
													stop.transition = event.currentTarget.value as 'glide' | 'cut';
												}}
											>
												<option value="glide">Glide · gentle camera movement</option>
												<option value="cut">Cut · immediate viewpoint</option>
											</select>
										</label>
										<p class="inspector-hint">
											Only saved viewpoints glide, over about 0.85 seconds. Reduced motion uses a
											cut. Authoring and anchor placement are never animated; story and audio change
											immediately with the destination stop.
										</p>
										<p class="inspector-hint">
											Use Save viewpoint in the canvas toolbar to store the current camera for this
											stop.
										</p>
										<button
											type="button"
											class="btn w-full btn-outline"
											disabled={!stop.camera}
											onclick={() => {
												if (stop.camera) camera = structuredClone($state.snapshot(stop.camera));
											}}>Recall saved viewpoint</button
										>
									{:else}
										<p class="inspector-hint">
											Drag to orbit. Shift and drag to pan. Scroll to zoom. Focus the canvas for
											arrow key navigation; Shift and arrows pan, + and − zoom.
										</p>
										<button
											type="button"
											class="btn w-full btn-outline"
											onclick={() => chooseTool('view')}>Set this stop’s viewpoint →</button
										>
									{/if}
									<p class="inspector-hint">
										A viewpoint belongs to a stop. The original source asset is never modified.
									</p>
								</section>
							{/if}
							<p class="inspector-footnote">
								LOCAL WORKSPACE · NO PUBLISHING<br />Changes are kept only when you save a draft.
							</p>
						</form>
					{/if}
					{#if compact.current}{@render inspectorSplitter()}{/if}
				{/if}
			</div>
		</div>
	{/if}
	<footer class="studio-status">
		<span class="privacy-indicator"><span></span>Local only</span>
		<p role="status">{notice}</p>
		<span class="status-end"
			>{dirty ? 'Changes not saved' : 'Ready to explore'} <span aria-hidden="true">◇</span></span
		>
	</footer>
	<dialog bind:this={confirmation} class="modal">
		<div class="modal-box space-y-4">
			<h2 class="text-xl font-semibold">Keep your work safe</h2>
			<p>{question}</p>
			<div class="modal-action flex-wrap">
				<button
					type="button"
					class="btn btn-outline"
					onclick={() => {
						pendingAction = null;
						confirmation.close();
					}}>Cancel</button
				>
				<button
					type="button"
					class="btn btn-primary"
					onclick={() => {
						const action = pendingAction;
						pendingAction = null;
						confirmation.close();
						action?.();
					}}>Continue</button
				>
			</div>
		</div>
	</dialog>
</div>

{#snippet inspectorSplitter()}
	<StudioSplitter
		class="original-side-split"
		label={mode === 'reader' ? 'Resize original tour reader' : 'Resize tour and stop editor'}
		controls="stop-inspector"
		axis={compact.current ? 'y' : 'x'}
		reverse={!compact.current}
		value={sideSize}
		min={sideMin}
		max={sideMax}
		onresize={sidePane.resize}
	/>
{/snippet}

{#snippet designTools(controls: Snippet)}
	<StudioToolbar
		active={tool}
		onchange={chooseTool}
		hasCamera={tool === 'navigate' || tool === 'view'}
	>
		{@render controls()}
	</StudioToolbar>
{/snippet}

{#snippet audioPreview()}
	{#if stop}
		{#if viewMode === 'world' && stop.audio?.mode === 'spatial'}<p class="inspector-hint">Spatial audio follows the Object camera, which is not running in World view. Listen as ordinary narration here, or switch to Object for spatial playback.</p>{/if}
		<AudioPreview
			audio={stop.audio ?? null}
			anchor={stop.anchor}
			listener={audioListener}
			nativeAvailable={viewMode === 'object' && !!asset && !sample?.viewOnly}
			contextKey={audioContext}
		/>
	{/if}
{/snippet}

<style>
	#authoring-workspace {
		--original-split-size: 8px;
		--original-toolbar-size: 3.25rem;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		background: #181818;
	}
	.command-bar {
		display: flex;
		flex-shrink: 0;
		min-height: 4rem;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem 1rem;
		background: #1f1f1f;
		box-shadow: inset 0 -1px #343434;
		z-index: 5;
	}
	.studio-brand {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.studio-brand h1 {
		font-size: 1.125rem;
		line-height: 1.5rem;
		font-weight: 600;
		letter-spacing: -0.02em;
	}
	.studio-brand h1 span {
		color: #a7d8bc;
		font-weight: 400;
	}
	.studio-brand p {
		font-size: 0.75rem;
		color: #999;
		letter-spacing: 0.08em;
	}
	.back-link {
		display: grid;
		width: 2.5rem;
		height: 2.5rem;
		place-items: center;
		border: 1px solid #444;
		border-radius: 0.5rem;
		color: #ccc;
	}
	.mode-switch {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.25rem;
		background: #181818;
		border: 1px solid #353535;
		border-radius: 0.5rem;
	}
	.mode-button {
		padding: 0.5rem 1rem;
		min-height: 2.25rem;
		font-size: 0.875rem;
		border-radius: 0.25rem;
		color: #aaa;
	}
	.mode-button[aria-pressed='true'] {
		background: #313131;
		color: #f3f3f3;
	}
	.mode-button:disabled { opacity: 0.4; cursor: not-allowed; }
	.surface-heading > div:first-child { flex: 1; }
	.surface-heading > .view-mode-switch { flex-shrink: 0; gap: 0.25rem; padding: 0.25rem; background: #272727; border: 1px solid #444; border-radius: 0.5rem; }
	.view-mode-switch button { min-height: 2rem; padding: 0.25rem 0.75rem; border-radius: 0.25rem; color: #aaa; font-size: 0.875rem; }
	.view-mode-switch button[aria-pressed='true'] { background: #3a4d40; color: #e3f3e8; box-shadow: inset 0 0 0 1px #8aa897; }
	.world-stage { position: absolute; inset: 0; }
	.world-stage :global(#world-viewport) { position: relative; display: block; height: 100%; min-height: 0; }
	.world-stage :global(#world-viewport > .world-stage) { height: 100%; min-height: 0; }
	.world-stage :global(#world-viewport .world-controls) { position: absolute; left: 1rem; right: 1rem; bottom: 6.5rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.5rem; background: transparent; z-index: 3; pointer-events: none; }
	.world-stage :global(#world-viewport .world-actions), .world-stage :global(#world-viewport .world-error) { pointer-events: auto; }
	.world-stage :global(#world-viewport .world-controls > details),
	.world-stage :global(#world-viewport .world-controls > .world-help:not([role='status'])) { display: none; }
	.world-stage :global(#world-viewport .world-help[role='status']) { padding: 0.5rem 0.75rem; background: #181818df; border-radius: 0.5rem; font-size: 0.75rem; width: 100%; }
	.world-stage :global(#world-viewport .world-actions) { padding: 0.25rem; background: #181818df; border: 1px solid #444; border-radius: 0.5rem; }
	.world-stage :global(#world-viewport .world-empty) { bottom: 13rem; }
	.world-reader :global(#world-viewport .world-controls) { bottom: 1rem; }
	.world-reader :global(#world-viewport .world-empty) { bottom: 8rem; }
	.world-consent { height: 100%; overflow-y: auto; padding: 2rem; background: #181818; }
	.world-consent > * { max-width: 34rem; margin-inline: auto; }
	.world-consent .world-eyebrow { display: block; margin-top: 2rem; margin-bottom: 1rem; color: #a7d8bc; font-size: 0.75rem; letter-spacing: 0.12em; }
	.world-consent h2 { margin-bottom: 1.5rem; font-size: 1.875rem; line-height: 2.25rem; font-weight: 500; letter-spacing: -0.02em; text-wrap: balance; }
	.world-consent p { margin-bottom: 1rem; color: #b6b6b6; font-size: 0.875rem; line-height: 1.6; text-wrap: pretty; }
	.world-consent-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
	.world-tools { position: absolute; bottom: 1rem; inset-inline: 1rem; display: flex; justify-content: center; pointer-events: none; z-index: 3; }
	.world-tools :global(#studio-toolbar) { pointer-events: auto; }
	.world-notice { position: absolute; top: 0.75rem; left: 0.75rem; right: 4rem; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.5rem 0.75rem; background: #181818ed; border: 1px solid #444; border-radius: 0.5rem; color: #ddd; z-index: 2; font-size: 0.75rem; pointer-events: none; }
	.world-notice > span { letter-spacing: 0.04em; }
	.world-notice > div { display: flex; flex-wrap: wrap; gap: 0.75rem; }
	.world-notice button { color: #c6e8d4; text-decoration: underline; text-underline-offset: 3px; pointer-events: auto; min-height: 2rem; }
	.demo-placement-note { padding: 0.75rem; background: #313131; border: 1px solid #86a694; border-radius: 0.5rem; color: #dfede4; font-size: 0.875rem; line-height: 1.5; }
	.file-actions {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.draft-state {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: #aaa;
		font-size: 0.75rem;
	}
	.draft-state > span,
	.privacy-indicator > span {
		width: 0.375rem;
		height: 0.375rem;
		background: #91b9a2;
		border-radius: 100%;
	}
	.draft-state > .unsaved {
		background: #e1bb77;
	}
	.file-menu {
		position: relative;
		font-size: 0.875rem;
	}
	.file-menu summary {
		list-style: none;
		cursor: pointer;
		min-height: 2.5rem;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem;
		border-radius: 0.5rem;
	}
	.file-menu summary::-webkit-details-marker {
		display: none;
	}
	.file-options {
		position: absolute;
		inset-block-start: calc(100% + 0.5rem);
		inset-inline-end: 0;
		width: 15rem;
		display: grid;
		padding: 0.5rem;
		border: 1px solid #444;
		border-radius: 0.75rem;
		background: #272727;
		box-shadow: 0 16px 32px #0008;
	}
	.file-options button,
	.file-options label {
		padding: 0.75rem;
		cursor: pointer;
		text-align: left;
		border-radius: 0.25rem;
	}
	.file-options button:hover,
	.file-options label:hover {
		background: #313131;
	}
	.file-options p {
		padding: 0.75rem;
		color: #aaa;
		font-size: 0.75rem;
	}
	.save-command {
		font-size: 0.875rem;
		border-color: #537e65;
	}
	.studio-body {
		display: grid;
		grid-template-columns: var(--original-outline-size) var(--original-split-size) minmax(0, 1fr);
		grid-template-rows: minmax(16rem, 1fr);
		flex: 1;
		min-height: 0;
		overflow: auto;
	}
	.outline {
		min-height: 0;
		min-width: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		padding: 1rem;
		background: #1f1f1f;
	}
	.outline-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		color: #aaa;
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.1em;
	}
	.outline-heading span {
		font-variant-numeric: tabular-nums;
		color: #777;
	}
	.outline summary {
		font-size: 0.75rem;
		color: #aaa;
		cursor: pointer;
	}
	.asset-details[open],
	.tour-settings[open] {
		display: grid;
		gap: 0.75rem;
	}
	.work-surface {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: var(--original-toolbar-size) minmax(0, 1fr);
		min-width: 0;
		min-height: 0;
	}
	.work-surface.has-inspector {
		grid-template-columns: minmax(0, 1fr) var(--original-split-size) var(--original-side-size);
	}
	.work-surface > :global(.original-side-split) {
		grid-column: 2;
		grid-row: 2;
	}
	.surface-heading {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid #343434;
		background: #181818;
		color: #aaa;
		font-size: 0.75rem;
		min-width: 0;
	}
	.surface-heading > div {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.surface-heading h2 {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.875rem;
		color: #ddd;
	}
	.surface-heading > span {
		flex-shrink: 0;
	}
	.surface-dot {
		width: 0.5rem;
		height: 0.5rem;
		border: 1px solid #a7d8bc;
		transform: rotate(45deg);
		flex-shrink: 0;
	}
	.surface-divider {
		padding: 0 0.75rem;
		color: #555;
	}
	.viewer-shell {
		grid-column: 1;
		grid-row: 2;
		min-height: 0;
		border-radius: 0 !important;
	}
	.inspector,
	.reader-inspector {
		grid-column: 3;
		grid-row: 2;
		min-width: 0;
		min-height: 0;
		overflow-y: auto;
		padding: 1.5rem;
		background: #1f1f1f;
	}
	.inspector {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}
	.inspector-heading p {
		color: #9ab6a5;
		font-size: 0.75rem;
		letter-spacing: 0.1em;
		margin-bottom: 0.75rem;
	}
	.inspector-heading h2 {
		font-size: 1.25rem;
		line-height: 1.75rem;
		font-weight: 500;
		letter-spacing: -0.02em;
	}
	.inspector-heading > span {
		display: block;
		font-size: 0.75rem;
		line-height: 1rem;
		color: #999;
		margin-top: 0.5rem;
		overflow-wrap: anywhere;
	}
	.stop-actions {
		display: grid;
		grid-template-columns: 2.75rem 2.75rem minmax(0, 1fr);
		gap: 0.5rem;
	}
	.stop-actions > button {
		padding: 0.25rem;
		font-size: 0.75rem;
	}
	.inspector-hint {
		font-size: 0.875rem;
		line-height: 1.5;
		color: #a4a4a4;
	}
	.inspector-footnote {
		margin-top: auto;
		padding-top: 1.5rem;
		font-size: 0.75rem;
		line-height: 1.5;
		letter-spacing: 0.025em;
		color: #909090;
	}
	.inspector fieldset.grid {
		grid-template-columns: 1fr;
	}
	.inspector fieldset.grid > p {
		grid-column: 1;
	}
	.inspector section > .grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.view-status {
		border: 1px solid #434343;
		border-radius: 0.75rem;
		padding: 1.5rem 1rem;
		text-align: center;
		background: #272727;
	}
	.view-status > span {
		display: block;
		color: #a7d8bc;
		font-size: 1.875rem;
		line-height: 2.25rem;
		margin-bottom: 0.75rem;
	}
	.view-status > strong {
		font-size: 0.875rem;
		font-weight: 500;
	}
	.view-status p {
		color: #aaa;
		font-size: 0.75rem;
		margin-top: 0.5rem;
	}
	.studio-status {
		flex-shrink: 0;
		min-height: 2rem;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 1rem;
		font-size: 0.75rem;
		background: #1f1f1f;
		color: #aaa;
		box-shadow: inset 0 1px #343434;
	}
	.studio-status > p {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.privacy-indicator {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
	}
	.status-end {
		margin-inline-start: auto;
		color: #888;
		flex-shrink: 0;
	}
	.status-end > span {
		margin-inline-start: 1rem;
		color: #aaa;
	}
	.comparison-surface {
		flex: 1;
		min-height: 0;
		overflow: auto;
		padding: 1.5rem;
	}
	.fallback-tools {
		position: absolute;
		bottom: 1rem;
		inset-inline: 1rem;
		display: flex;
		justify-content: center;
	}
	:global(#authoring-workspace .modal-box) {
		background: #272727;
		border: 1px solid #444;
		color: #eee;
	}
	:global(#authoring-workspace input),
	:global(#authoring-workspace textarea),
	:global(#authoring-workspace select) {
		color-scheme: dark;
	}
	:global(#authoring-workspace .input),
	:global(#authoring-workspace .textarea),
	:global(#authoring-workspace .select) {
		background: #181818;
		border-color: #454545;
		font-size: 0.875rem;
	}
	:global(#authoring-workspace input[type='range']) {
		accent-color: #a7d8bc;
		width: 100%;
		min-height: 1.5rem;
	}
	:global(#authoring-workspace .btn-outline) {
		border-color: #494949;
		background: transparent;
		color: #ccc;
	}
	:global(#authoring-workspace .btn-outline:hover) {
		background: #313131;
		color: #fff;
	}
	:global(#authoring-workspace a:focus-visible),
	:global(#authoring-workspace input:focus-visible),
	:global(#authoring-workspace textarea:focus-visible),
	:global(#authoring-workspace select:focus-visible),
	.file-options label:focus-within {
		outline: 2px solid #a7d8bc;
		outline-offset: 3px;
	}
	.field {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.875rem;
		font-weight: 500;
	}
	.field input,
	.field textarea {
		font-size: 1rem;
		font-weight: 400;
	}
	.stop-button {
		display: flex;
		width: 100%;
		min-height: 3rem;
		align-items: center;
		gap: 0.75rem;
		border-radius: 0.5rem;
		padding: 0.75rem;
		text-align: left;
		font-size: 0.875rem;
		font-weight: 500;
		background: #272727;
		border: 1px solid transparent;
	}
	.stop-button:hover {
		background: var(--color-base-300);
	}
	.stop-button.selected {
		background: #313131;
		color: #e8f4ec;
		border-color: #779e88;
	}
	.stop-number {
		font-variant-numeric: tabular-nums;
		opacity: 0.65;
	}
	.viewer-shell {
		position: relative;
		overflow: hidden;
		min-width: 0;
		border-radius: 0.75rem;
		background: #181818;
	}
	.viewer-shell.static-viewer {
		overflow: auto;
	}
	button:focus-visible,
	summary:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 3px;
	}
	:global(#authoring-workspace .btn) {
		min-height: 2.75rem;
		height: auto;
		white-space: normal;
	}
	:global(#authoring-workspace .input),
	:global(#authoring-workspace .select),
	:global(#authoring-workspace .textarea) {
		min-width: 0;
	}
	@media (max-width: 1100px) {
		.inspector,
		.reader-inspector {
			padding: 1rem;
		}
		.draft-state {
			display: none;
		}
	}
	@media (max-width: 900px) {
		#authoring-workspace {
			--original-toolbar-size: 2.75rem;
		}
		.command-bar {
			flex-wrap: wrap;
			gap: 0.5rem;
			padding: 0.5rem 0.75rem;
		}
		.studio-brand {
			gap: 0.5rem;
		}
		.studio-brand p {
			display: none;
		}
		.mode-switch {
			order: 3;
			width: 100%;
			justify-content: center;
		}
		.mode-button {
			flex: 1;
			padding-block: 0.5rem;
		}
		.file-actions {
			gap: 0.5rem;
		}
		.save-command {
			min-height: 2.5rem;
			padding-inline: 0.75rem;
		}
		.studio-body {
			display: flex;
			flex-direction: column;
		}
		.outline {
			flex-shrink: 0;
			block-size: var(--original-outline-size);
			flex-direction: row;
			align-items: start;
			flex-wrap: wrap;
			gap: 0.75rem;
			padding: 0.75rem;
		}
		.outline-heading {
			display: none;
		}
		.outline > label {
			flex: 1;
			min-width: 10rem;
		}
		.outline > .space-y-3 {
			width: 100%;
			order: 3;
			display: flex;
			align-items: center;
			gap: 0.5rem;
			overflow-x: auto;
		}
		.outline > .space-y-3 > div {
			display: none;
		}
		.outline > .space-y-3 > ol {
			display: flex;
			gap: 0.5rem;
			margin: 0;
		}
		.outline > .space-y-3 > ol > li {
			min-width: 10rem;
			margin: 0;
		}
		.outline > .space-y-3 > button {
			width: auto;
			min-width: 7rem;
			margin: 0;
			flex-shrink: 0;
		}
		.outline small {
			display: none;
		}
		.outline .stop-button {
			min-height: 2.75rem;
			padding: 0.5rem;
		}
		.outline > details {
			max-width: 100%;
		}
		.outline > details[open] {
			flex-basis: 100%;
		}
		.work-surface {
			flex: none;
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: var(--original-toolbar-size) var(--original-stage-size);
			grid-auto-rows: auto;
		}
		.work-surface.has-inspector {
			grid-template-columns: minmax(0, 1fr);
		}
		.studio-body > :global(.original-outline-split),
		.work-surface > :global(.original-stage-split),
		.work-surface > :global(.original-side-split) {
			block-size: var(--original-split-size);
			flex: none;
		}
		.work-surface > :global(.original-stage-split) {
			grid-row: 3;
		}
		.work-surface > :global(.original-side-split) {
			grid-row: 5;
			grid-column: 1;
		}
		.surface-heading {
			padding-inline: 0.75rem;
		}
		.surface-heading > span {
			display: none;
		}
		.surface-heading > .view-mode-switch { padding: 0.125rem; }
		.view-mode-switch button { min-height: 1.5rem; padding: 0.125rem 0.5rem; font-size: 0.75rem; }
		.world-consent { padding: 1rem; }
		.world-consent .world-eyebrow { margin-top: 0; }
		.world-consent h2 { font-size: 1.25rem; line-height: 1.75rem; margin-bottom: 0.75rem; }
		.world-notice { right: 3.5rem; top: 0.5rem; left: 0.5rem; padding: 0.5rem; font-size: 0.75rem; }
		.world-tools { bottom: 0.5rem; inset-inline: 0.5rem; }
		.inspector,
		.reader-inspector {
			grid-row: 4;
			grid-column: 1;
			block-size: var(--original-side-size);
			padding: 1rem;
		}
		.inspector {
			gap: 1rem;
		}
		.inspector-heading {
			display: grid;
			grid-template-columns: 1fr auto;
			gap: 0.5rem;
		}
		.inspector-heading p {
			margin: 0;
			grid-column: 2;
			grid-row: 1;
			font-size: 0.75rem;
		}
		.inspector-heading h2 {
			grid-column: 1;
			grid-row: 1;
			font-size: 1rem;
			line-height: 1.5rem;
		}
		.inspector-heading > span {
			grid-column: 1 / -1;
			margin: 0;
		}
		.stop-actions {
			grid-template-columns: 2.75rem 2.75rem 7rem;
		}
		.status-end {
			display: none;
		}
		.studio-status {
			padding: 0.5rem 0.75rem;
			gap: 0.75rem;
		}
	}
	@media (pointer: coarse) {
		#authoring-workspace {
			--original-toolbar-size: 4rem;
		}
		.view-mode-switch button, .world-notice button { min-height: 2.75rem; }
		.mode-button {
			min-height: 2.75rem;
		}
		:global(#authoring-workspace .input),
		:global(#authoring-workspace .select),
		:global(#authoring-workspace .textarea) {
			font-size: 1rem;
		}
	}
	@media (any-pointer: coarse) {
		#authoring-workspace {
			--original-split-size: 12px;
		}
	}
</style>
