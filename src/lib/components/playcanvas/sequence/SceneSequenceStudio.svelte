<script lang="ts">
	import { solarPosition, worldSunDirection, type SunSettings } from '../authoring/solar';
	import { labelSunTime, sunTimeInstant } from './sun-time';
	import SceneSunExposure from './SceneSunExposure.svelte';
	import type { ExposureResult } from './sun-study/exposure';
	import { onMount, tick, untrack, type ComponentProps } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Cube from '~icons/ph/cube';
	import SidebarSimple from '~icons/ph/sidebar-simple';
	import ArrowLeft from '~icons/ph/arrow-left';
	import Article from '~icons/ph/article';
	import CaretDown from '~icons/ph/caret-down';
	import CheckCircle from '~icons/ph/check-circle';
	import Circle from '~icons/ph/circle';
	import DownloadSimple from '~icons/ph/download-simple';
	import Eye from '~icons/ph/eye';
	import EyeSlash from '~icons/ph/eye-slash';
	import Flag from '~icons/ph/flag';
	import FloppyDisk from '~icons/ph/floppy-disk';
	import FolderOpen from '~icons/ph/folder-open';
	import Keyboard from '~icons/ph/keyboard';
	import MagnifyingGlass from '~icons/ph/magnifying-glass';
	import ImageIcon from '~icons/ph/image';
	import Layout from '~icons/ph/layout';
	import MapPin from '~icons/ph/map-pin';
	import UploadSimple from '~icons/ph/upload-simple';
	import Sun from '~icons/ph/sun';
	import Plus from '~icons/ph/plus';
	import ArrowBendUpLeft from '~icons/ph/arrow-bend-up-left';
	import ArrowBendUpRight from '~icons/ph/arrow-bend-up-right';
	import Cursor from '~icons/ph/cursor';
	import ArrowsOutCardinal from '~icons/ph/arrows-out-cardinal';
	import ArrowsClockwise from '~icons/ph/arrows-clockwise';
	import ArrowsOut from '~icons/ph/arrows-out';
	import ArrowsInSimple from '~icons/ph/arrows-in-simple';
	import ArrowsOutSimple from '~icons/ph/arrows-out-simple';
	import Hand from '~icons/ph/hand';
	import BookOpen from '~icons/ph/book-open';
	import Camera from '~icons/ph/camera';
	import CaretLeft from '~icons/ph/caret-left';
	import CaretRight from '~icons/ph/caret-right';
	import CornersOut from '~icons/ph/corners-out';
	import Crosshair from '~icons/ph/crosshair';
	import FilmStrip from '~icons/ph/film-strip';
	import ListNumbers from '~icons/ph/list-numbers';
	import Pause from '~icons/ph/pause';
	import Play from '~icons/ph/play';
	import Sliders from '~icons/ph/sliders-horizontal';
	import Speaker from '~icons/ph/speaker-high';
	import SpeakerSlash from '~icons/ph/speaker-slash';
	import SceneStage from './SceneStage.svelte';
	import SceneSetupInspector from './SceneSetupInspector.svelte';
	import SceneEnvironmentInspector from './SceneEnvironmentInspector.svelte';
	import { northFromView } from './stage-orientation';
	import SceneVisualInspector from './svx-scene/SceneVisualInspector.svelte';
	import { diffSequenceVisual, mergeSequenceVisual } from './svx-visual';
	import SvxAssetInspector from './svx-assets/SvxAssetInspector.svelte';
	import { selectSvxContent, type SvxAssetCatalogue } from './svx-assets/choices';
	import { sampleSvxTransition, type SvxTransition } from './svx-transition';
	import SvxPresentationInspector from './svx-presentation/SvxPresentationInspector.svelte';
	import SvxReaderChrome from './svx-presentation/SvxReaderChrome.svelte';
	import type { publishedSvxStudio } from '../authoring/svx-public-studio';
	import { publishedStudioSource } from '../authoring/svx-import-content';
	import SourceReportDialog from './workspace/SourceReportDialog.svelte';
	import type { SvxImportReport } from './import-report/report';
	import type PlatformDrafts from './platform-drafts/PlatformDrafts.svelte';
	import StandaloneFiles from './workspace/StandaloneFiles.svelte';
	import StudioCommands from './workspace/StudioCommands.svelte';
	import LocalMediaLinks from './workspace/LocalMediaLinks.svelte';
	import { checkLocalProject, newLocalProject } from './workspace/local-project';
	import PublishedSceneDialog from './workspace/PublishedSceneDialog.svelte';
	import ReadingPicker from './workspace/ReadingPicker.svelte';
	import { readingChoicesFor, switchReading, translatedStop } from './workspace/readings';
	import TimelineEditor from './TimelineEditor.svelte';
	import TourStepEditor from './TourStepEditor.svelte';
	import TourLibraryEditor from './library/TourLibraryEditor.svelte';
	import TourLibraryReader from './library/TourLibraryReader.svelte';
	import ModelTagsEditor from './library/ModelTagsEditor.svelte';
	import { activeTourTags, annotationMarkers, type TourAnnotation } from './library/tour-library';
	import { TourMediaRegistry } from './library/tour-media';
	import InspectionInspector from './inspection/InspectionInspector.svelte';
	import { evaluateInspection, type StepInspection } from './inspection/inspection';
	import { codexTutorial } from './codex-tour';
	import TourMapStage from './TourMapStage.svelte';
	import DublinFlyIn from './DublinFlyIn.svelte';
	import TourSunClock from './TourSunClock.svelte';
	import { flightOpacity } from './dublin-flight';
	import { partnerShowcase } from './partner-showcase';
	import {
		captureTourStep,
		duplicateTourStep,
		orderedTourSteps,
		pruneTourReferences,
		reorderTourStep,
		updateTourStep
	} from './tour-steps';
	import StudioSplitter from './StudioSplitter.svelte';
	import { StudioPane } from './studio-pane.svelte';
	import { provideStudioFields } from './studio-fields.svelte';
	import { studioTooltips } from './studio-tooltip';
	import { activeSequenceStop, evaluateSequence, previewSunTime } from './sequence-evaluate';
	import {
		MAX_SEQUENCE_BYTES,
		LEGACY_SNAPSHOT_FEATURES,
		SNAPSHOT_FEATURES,
		createSequence,
		createSequenceInstance,
		sequenceFromTour,
		validateSequence,
		type EvaluatedSequence,
		type SequenceDocument,
		type SequenceInstance,
		type SequenceStop,
		type SnapshotFeature,
		type SequenceTransform
	} from './sequence-model';
	import type {
		StageAsset,
		StageAssetInfo,
		StageMeasurement,
		StageProjectedMarker,
		StageSurfaceHit,
		StageTool
	} from './stage-types';
	import {
		inspectStudioFile,
		LOCAL_FILE_ACCEPT,
		LOCAL_FILE_TOTAL
	} from '../authoring/studio-assets';
	import {
		catalogue,
		catalogueAsset,
		currentStudioDraft,
		exportStudioArchive,
		newStudioTour,
		parseStudioArchive,
		prepareStudioArchive,
		saveStudioDraft,
		sourceOrientation,
		studioArchive,
		type StudioArchive
	} from './studio-document';
	import { studioAudio } from './studio-audio';
	import type { Tour } from '../authoring/tour-model';
	import type { EditionStudioContext } from '../edition-studio';
	import './studio-interface.css';

	let {
		standalone,
		demo,
		active = true,
		legacyOpen = false,
		draftDirty = $bindable(false),
		legacyCopy,
		onlegacy,
		editionContext,
		onclose,
		onmodels
	}: {
		standalone?: 'editor' | 'viewer';
		demo?: { start: string; street: boolean };
		active?: boolean;
		legacyOpen?: boolean;
		draftDirty?: boolean;
		legacyCopy?: { tour: Tour; sourceMedia: StudioArchive['sourceMedia']; file?: File };
		onlegacy?: () => void;
		editionContext?: EditionStudioContext;
		onclose?: () => void;
		onmodels?: () => void;
	} = $props();

	const viewer = $derived(standalone === 'viewer');
	let standaloneFiles = $state<ReturnType<typeof StandaloneFiles>>();
	let dropping = $state(false);
	let commandMenu = $state<ReturnType<typeof StudioCommands>>();
	type Mode = 'setup' | 'timeline' | 'reader';
	let mode = $state<Mode>(
		untrack(() => (editionContext || standalone === 'editor' ? 'setup' : 'reader'))
	);
	const compact = new MediaQuery('(max-width: 48rem)');
	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)');
	const outlineWidth = new StudioPane('outline-width');
	const outlineHeight = new StudioPane('outline-height');
	const stageHeight = new StudioPane('stage-height');
	const sideWidths = {
		setup: new StudioPane('properties-width'),
		timeline: new StudioPane('preview-width'),
		reader: new StudioPane('reader-width')
	};
	const sideHeights = {
		setup: new StudioPane('properties-height'),
		timeline: new StudioPane('preview-height'),
		reader: new StudioPane('reader-height')
	};
	const timelinePanes = {
		height: new StudioPane('timeline-height'),
		inspectorWidth: new StudioPane('timeline-inspector-width'),
		inspectorHeight: new StudioPane('timeline-inspector-height'),
		labelWidth: new StudioPane('timeline-label-width')
	};
	let workspaceWidth = $state(1200);
	const outlinePane = $derived(compact.current ? outlineHeight : outlineWidth);
	const sidePane = $derived(compact.current ? sideHeights[mode] : sideWidths[mode]);
	const outlineMin = $derived(compact.current ? 144 : 160);
	const sideMin = $derived(compact.current ? 160 : 224);
	const stackMax = $derived(
		Math.min(620, Math.max(360, Math.floor((innerHeight.current ?? 800) * 0.85)))
	);
	const outlineMax = $derived(
		compact.current ? stackMax : Math.min(480, Math.floor(workspaceWidth * 0.3))
	);
	const sideMax = $derived(
		compact.current
			? stackMax
			: Math.min(640, Math.floor(workspaceWidth * (mode === 'reader' ? 0.55 : 0.36)))
	);
	const outlineSize = $derived(
		outlinePane.size(outlineMin, outlineMax, compact.current || workspaceWidth < 992 ? 208 : 240)
	);
	const sideSize = $derived(
		sidePane.size(
			sideMin,
			sideMax,
			compact.current ? 384 : workspaceWidth < 992 ? 256 : mode === 'reader' ? 368 : 320
		)
	);
	const stageSize = $derived(
		stageHeight.size(
			288,
			stackMax,
			mode === 'setup'
				? Math.max(384, (innerHeight.current ?? 800) * 0.65)
				: (workspaceWidth * 9) / 16 + 212
		)
	);
	const sideLabel = $derived(
		mode === 'setup' ? 'Scene properties' : mode === 'timeline' ? 'Tour controls' : 'Tour reader'
	);
	let archive = $state.raw<StudioArchive>(
		untrack(
			() =>
				editionContext?.initial ??
				(standalone
					? newLocalProject()
					: studioArchive(validateSequence(partnerShowcase(demo?.street, demo?.start))))
		)
	);
	let fieldPreview = $state.raw<{
		input: HTMLElement;
		next: SequenceDocument;
		complete?: (committed: boolean) => void;
	}>();
	const doc = $derived(fieldPreview?.next ?? archive.sequence);
	let ready = $state(false);
	let baseline = $state<string>();
	const committedDirty = $derived(ready && JSON.stringify(archive) !== baseline);
	let libraryEditor: ReturnType<typeof TourLibraryEditor> | undefined = $state();
	let environmentEditor = $state<ReturnType<typeof SceneEnvironmentInspector>>();
	let timelineEditor = $state<ReturnType<typeof TimelineEditor>>();
	let historyRevision = $state(0);
	let pendingStory = $state<string>();
	const pendingEnvironment = $derived(environmentEditor?.pendingEdit());
	const pendingTimeline = $derived(timelineEditor?.pendingEdit());
	const pending = $derived(pendingEnvironment || pendingTimeline || pendingStory);
	let reviewing = $state(false);
	$effect(() => {
		if (!pending) reviewing = false;
	});
	const dirty = $derived(!viewer && (committedDirty || !!fieldPreview || !!pending));
	// A hot replacement can change the methods behind bind:this without changing its identity.
	function currentEdit() {
		return (
			environmentEditor?.pendingEdit() ||
			timelineEditor?.pendingEdit() ||
			libraryEditor?.pendingEdit()
		);
	}
	function hasUnsavedChanges() {
		return dirty || !!currentEdit();
	}
	provideStudioFields(finishField);
	$effect(() => {
		draftDirty = dirty;
	});
	let stored = $state<string | null>(null);
	let platformDrafts = $state<ReturnType<typeof PlatformDrafts>>();
	let savedTo = $state<'browser' | number>();
	let corrupt = $state(false);
	let saving = $state(false);
	let error = $state('');
	let status = $state(
		untrack(() =>
			standalone
				? 'Local files only · Open a GLB, Studio JSON or IIIF manifest.'
				: editionContext
					? 'Private Studio copy · Voyager and publication are unchanged.'
					: 'Partner showcase · local only'
		)
	);
	let leaving = false;
	let past = $state.raw<StudioArchive[]>([]);
	let future = $state.raw<StudioArchive[]>([]);
	let stage = $state.raw<ReturnType<typeof SceneStage>>();
	let stageFocused = $state(false);
	let outlineOpen = $state(true);
	let inspectorOpen = $state({ setup: true, timeline: true, reader: true });
	let timelineOpen = $state(true);
	const stagePlayback = $derived(
		stageFocused ||
			(mode === 'timeline' && !timelineOpen) ||
			(mode === 'reader' && !inspectorOpen.reader)
	);
	let focusButton = $state<HTMLButtonElement>();
	const focusLabel = $derived(stageFocused ? 'Exit focus' : 'Focus stage');
	let stageRevision = $state(0);
	let selectedId = $state<string | null>(untrack(() => archive.sequence.instances[0]?.id ?? null));
	const instance = $derived(doc.instances.find((entry) => entry.id === selectedId));
	let tool = $state<StageTool>('select');
	let measurement = $state.raw<StageMeasurement | null>(null);
	let infos = $state.raw<Record<string, StageAssetInfo | null>>({});
	const clips = $derived(
		Object.fromEntries(Object.entries(infos).map(([id, info]) => [id, info?.clips ?? []]))
	);
	let picker = $state<HTMLDialogElement>();
	const pickerEntries = $derived(
		editionContext?.entries ??
			(standalone
				? []
				: catalogue.filter((item) => demo?.street || item.id !== 'studio-local-street'))
	);
	let confirmation: HTMLDialogElement;
	let filePane: HTMLDetailsElement;
	let shortcuts = $state<HTMLDialogElement>();
	let inspector = $state<HTMLElement>();
	let tourPanel = $state<'step' | 'story'>('step');
	const tourPanels = [
		{ id: 'step', title: 'Step', icon: Flag },
		{ id: 'story', title: 'Story', icon: BookOpen }
	] as const;
	const libraryViews = [
		{ name: 'Articles', key: 'articles', icon: Article },
		{ name: 'Media', key: 'media', icon: ImageIcon },
		{ name: 'Annotations', key: 'annotations', icon: MapPin }
	] as const;
	const draftState = $derived(
		saving
			? 'Saving…'
			: dirty
				? 'Unsaved changes'
				: typeof savedTo === 'number'
					? `Platform revision ${savedTo}`
					: savedTo === 'browser'
						? 'Saved in browser'
						: corrupt
							? 'Unreadable browser draft'
							: editionContext
								? 'Private copy'
								: 'Not saved yet'
	);
	let question = $state('');
	let confirmed: (() => void) | null = null;
	let localBusy = $state(false);
	let localPicker: HTMLInputElement;
	let expectedFile: string | undefined;
	let lifetime: AbortController;
	let localFiles = $state.raw<Record<string, StageAsset & { size: number }>>({});
	let remoteFiles = $state.raw<Record<string, StageAsset>>({});
	let remoteOverlays = $state.raw<Record<string, NonNullable<StageAsset['zoneMap']>>>({});
	let publicCatalogue = $state.raw<SvxAssetCatalogue>();
	const assetCatalogue = $derived(editionContext?.assetCatalogue ?? publicCatalogue);
	const variantNames = $derived(
		Object.fromEntries(Object.entries(infos).map(([id, info]) => [id, info?.variantNames]))
	);
	const selectedContent = $derived<Record<string, ReturnType<typeof selectSvxContent>>>(
		Object.fromEntries(
			doc.instances.map(({ id }) => [
				id,
				assetCatalogue
					? selectSvxContent(assetCatalogue, id, frame.assetSelections, variantNames)
					: {}
			])
		)
	);
	let resolving = new Set<string>();
	let resolveErrors = $state.raw<Record<string, string>>({});
	const failedModels = $derived(
		doc.instances.filter(({ id, asset }) => resolveErrors[selectedContent[id]?.assetId ?? asset.id])
	);
	const sourceModels = $derived.by(() => {
		const files = new Map(editionContext?.entries.map(({ id, name }) => [id, name]));
		for (const { id, asset, label } of doc.instances) {
			if (asset.kind === 'edition' || asset.kind === 'published')
				files.set(selectedContent[id]?.assetId ?? asset.id, label);
		}
		return Array.from(files, ([id, name]) => ({
			name,
			status:
				remoteFiles[id]?.preview ??
				(remoteFiles[id] ? 'model file validated' : (resolveErrors[id] ?? 'not yet loaded'))
		}));
	});
	const assets = $derived(
		Object.fromEntries(
			doc.instances.map(({ id, asset }) => {
				const selection = selectedContent[id];
				const source =
					asset.kind === 'local'
						? localFiles[asset.id]
						: remoteFiles[selection.assetId ?? asset.id];
				const overlay = selection.overlayId && remoteOverlays[selection.overlayId];
				return [
					id,
					source && {
						...source,
						variant: selection.variant,
						zoneMap: overlay ? { ...overlay, luminanceMask: selection.additive } : undefined
					}
				];
			})
		)
	);
	const previewNotes = $derived([
		...new Set(Object.values(assets).flatMap((asset) => (asset?.preview ? [asset.preview] : [])))
	]);
	const missingFiles = $derived(
		archive.sequence.instances.filter(
			({ asset }, i, list) =>
				asset.kind === 'local' &&
				!localFiles[asset.id] &&
				list.findIndex((entry) => entry.asset.id === asset.id) === i
		)
	);

	let time = $state(0);
	let playing = $state(false);
	let manualStopId = $state<string | null>(null);
	let manualTime = $state(0);
	let glide = $state.raw<{
		from: EvaluatedSequence;
		start: number;
		duration: number;
		fromTags?: readonly string[];
	}>();
	let glideSeconds = $state(0);
	let waitId = $state<string | null>(null);
	const readerStops = $derived(orderedTourSteps(doc));
	const hasPlayback = $derived(
		!!(
			readerStops.length ||
			doc.cameraKeys.length ||
			doc.story.length ||
			doc.audio.length ||
			doc.environment.soundtrack ||
			doc.sunTimeKeys?.length ||
			doc.sourceActions?.length ||
			Object.values(doc.environmentTracks).some((track) => track?.length) ||
			doc.instances.some((item) => Object.values(item.tracks).some((track) => track?.length))
		)
	);
	const committedStops = $derived(orderedTourSteps(archive.sequence));
	const readStop = $derived(activeSequenceStop(doc, time, manualStopId ?? undefined));
	const tagStopId = $derived(readStop?.id ?? null);
	let readerTags = $state.raw<{ stopId: string | null; tags: readonly string[] }>();
	const tagOverride = $derived(readerTags?.stopId === tagStopId ? readerTags?.tags : undefined);
	const activeTags = $derived(activeTourTags(doc.library, tagStopId, tagOverride));
	const labelTags = $derived([
		...new Set(doc.instances.flatMap(({ modelTags }) => modelTags?.tags ?? []))
	]);
	let editStopId = $state<string | null>(null);
	const editStop = $derived(doc.stops.find(({ id }) => id === editStopId) ?? readStop);
	const registry = new TourMediaRegistry();
	let guide = $state<HTMLDialogElement>();
	let editionSources = $state<ReturnType<typeof SourceReportDialog>>();
	let publicDialog = $state<ReturnType<typeof PublishedSceneDialog>>();
	let tourDialog = $state<HTMLDialogElement>();
	let tourNameInput = $state<HTMLInputElement>();
	let newTourName = $state('');
	let publicBusy = $state(false);
	let publicNotes = $state.raw<string[]>([]);
	let publicReport = $state.raw<SvxImportReport>();
	const publicSessions = new Map<string, ReturnType<typeof publishedSvxStudio>>();
	const publishedAddress = $derived(archive.publishedSvx);
	let annotationView = $state.raw<{
		camera: NonNullable<EvaluatedSequence['camera']>;
		from: EvaluatedSequence['camera'];
		transition?: SvxTransition;
		start: number;
	}>();
	let openingAction = $state.raw<{
		id: string;
		instanceId: string;
		clip: string;
		start: number;
		duration: number;
	}>();
	let stageClock = $state(0);
	let playedOpenings = new Set<string>();
	let surfacePick = $state.raw<{ id: string; instanceId?: string } | null>(null);
	let tapeStart = $state.raw<StageSurfaceHit>();
	let pickingTape = $state(false);
	const inspectionOpen = $derived(mode === 'timeline' && !playing);
	const libraryOpen = $derived(inspectionOpen && tourPanel === 'story');
	let editAnchors = $state(false);
	let annotationPreview = $state.raw<TourAnnotation>();
	let locationPreview = $state.raw<NonNullable<SequenceDocument['environment']['location']>>();
	let sunPreview = $state.raw<SunSettings>();
	let sunExposure = $state.raw<ExposureResult>();
	let sunGeometryRevision = $state(0);
	let readingRevision = $state(0);
	const presentation = $derived(mode !== 'setup');
	const anchorTools = $derived(inspectionOpen && (editAnchors || !!surfacePick));
	const setupDoc = $derived<SequenceDocument>({
		...doc,
		instances: doc.instances.map((item) => ({ ...item, tracks: {} })),
		environment: locationPreview
			? { ...doc.environment, location: locationPreview }
			: doc.environment,
		cameraKeys: [],
		environmentTracks: {},
		sunTimeKeys: undefined,
		audio: [],
		story: [],
		stops: [],
		inspection: undefined
	});
	const frame = $derived(
		mode === 'setup'
			? evaluateSequence(setupDoc, 0)
			: evaluateSequence(doc, time, {
					manualStopId: manualStopId ?? undefined,
					manualTime,
					transitionFrom: glide?.from,
					transitionSeconds: glideSeconds,
					activeTags: anchorTools ? undefined : activeTags
				})
	);
	const flight = $derived.by(() => {
		const map = readStop?.map;
		const start = readStop?.time;
		if (!presentation || !map?.modelOrigin || !map.flyIn || start == null || anchorTools || glide)
			return;
		const progress = (time - start) / map.flyIn.duration;
		if (
			progress < 0 ||
			progress >= 1 ||
			!frame.instances.some((item) => item.id === map.instanceId && item.visible)
		)
			return;
		return { map, start, progress, opacity: flightOpacity(progress) };
	});
	let lightMinute = $state<number>();
	function scrubLight(minute: number) {
		playing = false;
		lightMinute = minute;
	}
	const viewFrame = $derived.by(() => {
		if (mode === 'setup' && sunPreview && frame.environment.location) {
			const environment = { ...frame.environment, sun: sunPreview };
			const { latitude, longitude } = frame.environment.location;
			const solar = { latitude, longitude, heading: environment.north, ...sunPreview };
			const point = solarPosition(latitude, longitude, solar.date, solar.minutesUTC);
			return {
				...frame,
				environment,
				sunTimeUTC: sunTimeInstant(solar.date, solar.minutesUTC) ?? undefined,
				sunDirection: point ? worldSunDirection(solar, point) : null
			};
		}
		let camera = frame.camera;
		if (flight && reducedMotion.current) {
			const key = flight.progress < 0.7 ? flight.start : flight.start + flight.map.flyIn!.duration;
			camera = evaluateSequence(doc, key).camera;
		}
		if (annotationView) {
			const { camera: to, from, transition, start } = annotationView;
			const factor =
				from && transition
					? sampleSvxTransition(transition, (stageClock - start) / 1000).factor
					: 1;
			const blend = (position: typeof to.position, fromPoint?: typeof to.position) =>
				position.map(
					(component, index) =>
						(fromPoint?.[index] ?? component) * (1 - factor) + component * factor
				) as typeof to.position;
			const up = to.up ? blend(to.up, from?.up) : from?.up;
			camera = {
				...to,
				position: blend(to.position, from?.position),
				target: blend(to.target, from?.target),
				up: up && Math.hypot(...up) > 1e-8 ? up : to.up,
				fov:
					from?.fov !== undefined && to.fov !== undefined
						? from.fov * (1 - factor) + to.fov * factor
						: to.fov
			};
		}
		const action = openingAction;
		if (!action) return camera === frame.camera ? frame : { ...frame, camera };
		return {
			...frame,
			camera,
			instances: frame.instances.map((instance) =>
				instance.id === action.instanceId &&
				infos[instance.id]?.clips.some(({ name }) => name === action.clip)
					? {
							...instance,
							animation: {
								clip: action.clip,
								speed: 1,
								loop: false,
								offset: 0,
								time: Math.min(action.duration, Math.max(0, (stageClock - action.start) / 1000))
							}
						}
					: instance
			)
		};
	});
	const stageFrame = $derived(
		lightMinute === undefined || !presentation || playing || manualStopId || anchorTools
			? viewFrame
			: previewSunTime(doc, viewFrame, lightMinute)
	);
	const visualInstances = $derived(
		doc.instances.map(({ id, label, asset }) => ({
			id,
			label,
			kind:
				assets[id]?.kind ??
				(asset.kind === 'catalogue' ? catalogueAsset(asset.id)?.kind : undefined)
		}))
	);
	const visibleStop = $derived(
		glide ? readerStops.find(({ id }) => id === frame.activeStopId) : readStop
	);
	const visibleTagOverride = $derived(
		glide && frame.activeStopId !== tagStopId ? glide.fromTags : tagOverride
	);
	const readingChoices = $derived(readingChoicesFor(archive));
	const editableTour = $derived(
		archive.reading?.kind !== 'annotations' && archive.reading?.kind !== 'articles'
	);
	const canCapture = $derived(
		editableTour &&
			!playing &&
			!glide &&
			(!!doc.captureFeatures || Object.values(infos).some(Boolean))
	);
	const captureFeatures = $derived(doc.captureFeatures ?? LEGACY_SNAPSHOT_FEATURES);
	const captureLabels: Record<SnapshotFeature, string> = {
		navigation: 'Navigation and optics',
		reader: 'Reader article and placement',
		interface: 'Reader interface',
		viewer: 'Viewer and annotation filters',
		tape: 'Tape',
		slicer: 'Slicer',
		audio: 'Audio',
		models: 'Models',
		environment: 'Scene environment'
	};
	const presentationLibrary = $derived.by(() => {
		const library = doc.library;
		if (!libraryOpen || !annotationPreview) return library;
		const annotations = library?.annotations ?? [];
		const provisional = annotationPreview;
		return {
			...library,
			media: library?.media ?? [],
			articles: library?.articles ?? [],
			stops: library?.stops ?? [],
			annotations: annotations.some(({ id }) => id === provisional.id)
				? annotations.map((item) => (item.id === provisional.id ? provisional : item))
				: [...annotations, provisional]
		};
	});
	const markers = $derived(
		anchorTools
			? annotationMarkers(presentationLibrary, undefined, undefined, true)
			: presentation
				? annotationMarkers(presentationLibrary, frame.activeStopId, visibleTagOverride)
				: []
	);
	let mapConsent = $state(false);
	const tourMap = $derived.by(() => {
		const map = readStop?.map;
		if (!map || !presentation || glide || pickingTape || anchorTools || (flight && playing)) return;
		if (!map.modelOrigin) return playing ? undefined : map;
		// Keep the same map camera through the solar animation, until its model leaves the stage.
		return frame.instances.some((item) => item.id === map.instanceId && item.visible)
			? map
			: undefined;
	});
	const mapModel = $derived(tourMap?.instanceId);
	const nativeMap = $derived(tourMap?.modelOrigin);
	const mapAsset = $derived(mapModel && assets[mapModel]);
	// No network or second GPU scene before the first open. Thereafter keep the camera
	// and opacity through toggles and adjacent stops using the same model.
	let mapPanel = $derived<'closed' | 'open' | 'hidden'>(mapModel && !nativeMap ? 'open' : 'closed');
	const mapVisible = $derived(!!mapAsset && mapPanel === 'open' && mapConsent);
	const showSunClock = $derived(
		presentation &&
			!manualStopId &&
			!glide &&
			(mapVisible || time >= (doc.sunTimeKeys?.[0]?.time ?? Infinity))
	);
	let mapButton = $state<HTMLButtonElement>();
	function toggleMap() {
		mapPanel = mapPanel === 'open' ? (mapConsent ? 'hidden' : 'closed') : 'open';
		mapButton?.focus({ preventScroll: true });
	}
	let audioEnabled = $state(false);
	let manualPlayer = $state<HTMLAudioElement>();
	const manualSoundtrack = $derived(
		manualStopId && !manualEnd(manualStopId) ? frame.soundtrack : null
	);
	const hasPositionalSound = $derived(doc.audio.some(({ mode }) => mode === 'spatial'));
	let audioError = $state('');
	let captions = $state(true);
	let audio: ReturnType<typeof studioAudio> | undefined;
	let seenCopy: typeof legacyCopy;
	const tools = [
		{ id: 'select', label: 'Select', icon: Cursor },
		{ id: 'move', label: 'Move', icon: ArrowsOutCardinal },
		{ id: 'rotate', label: 'Rotate', icon: ArrowsClockwise },
		{ id: 'scale', label: 'Scale', icon: ArrowsOut },
		{ id: 'navigate', label: 'Orbit', icon: Hand }
	] as const;
	const clock = (seconds: number) => `${seconds.toFixed(2)} s`;
	const instanceLimit = 32;

	onMount(() => {
		lifetime = new AbortController();
		audio = studioAudio(
			(message) => {
				if (!audioError) audioError = message;
			},
			(instanceId, localPoint) => stage?.modelPoint(instanceId, localPoint)
		);
		baseline = JSON.stringify(archive);
		if (editionContext) activateReading();
		try {
			stored = standalone ? null : currentStudioDraft(editionContext?.scope);
			if (stored && demo) {
				status = 'Fresh showcase · Your saved browser draft is still available in File.';
			} else if (stored && editionContext) {
				status =
					'Editing a private copy of the source. File → Reopen browser draft to resume local edits.';
			} else if (stored) {
				const saved = parseStudioArchive(stored, editionContext?.scope);
				useArchive(saved, 'browser');
				status = 'Saved local scene reopened.';
			}
		} catch (reason) {
			corrupt = !!stored;
			fail(reason, 'The saved scene could not reopen. Nothing was overwritten.');
		}
		ready = true;
		if (demo) {
			const first = doc.stops.find((stop) => stop.id === demo.start);
			if (first) openStop(first);
			if (demo.start === 'dublin') selectedId = null;
		}
		const protect = (event: BeforeUnloadEvent) => {
			if (!hasUnsavedChanges()) return;
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', protect);
		const pauseWhenHidden = () => {
			if (document.hidden) {
				playing = false;
				manualPlayer?.pause();
			}
		};
		document.addEventListener('visibilitychange', pauseWhenHidden);
		return () => {
			lifetime.abort();
			audio?.dispose();
			registry.dispose();
			for (const source of Object.values(localFiles)) URL.revokeObjectURL(source.url);
			window.removeEventListener('beforeunload', protect);
			document.removeEventListener('visibilitychange', pauseWhenHidden);
		};
	});

	beforeNavigate((navigation) => {
		if (!active || !(hasUnsavedChanges() || legacyOpen) || leaving || navigation.willUnload) return;
		const destination = navigation.to?.url;
		if (!destination) return;
		navigation.cancel();
		askReplace(
			'Leave Studio?',
			editionContext
				? 'Save a Studio draft or export JSON before leaving to keep your edits.'
				: standalone
					? 'Download Studio JSON before leaving to keep your edits.'
					: 'Save or export before leaving to keep unsaved changes in either workspace.',
			() => {
				leaving = true;
				if (editionContext && navigation.type === 'popstate' && navigation.delta) {
					history.go(navigation.delta);
					return;
				}
				void goto(
					destination.href,
					editionContext && destination.pathname === location.pathname
						? { noScroll: !destination.hash, replaceState: true, keepFocus: true }
						: undefined
				).catch((reason) => {
					leaving = false;
					fail(reason);
				});
			}
		);
	});

	$effect(() => {
		if (editionContext || !active || !ready || !legacyCopy || seenCopy === legacyCopy) return;
		seenCopy = legacyCopy;
		const copy = legacyCopy;
		untrack(() => {
			const apply = async () => {
				try {
					const expected = archive;
					const sequence = sequenceFromTour(copy.tour);
					const item = sequence.instances[0];
					item.label = catalogueAsset(copy.tour.assetId)?.name ?? copy.file?.name ?? item.label;
					if (copy.file) {
						const candidate = await registerFile(copy.file, copy.tour.assetId);
						item.asset = { kind: 'local', id: candidate.id };
					}
					if (lifetime.signal.aborted) return;
					if (archive !== expected || fieldPreview || reviewPending())
						throw new Error('You changed the open scene. Open the copy again when ready.');
					const { archive: imported } = prepareStudioArchive(
						studioArchive(sequence, copy.sourceMedia)
					);
					useArchive(imported);
					mode = 'timeline';
					seekManual(sequence.stops[0]?.id ?? null);
					status =
						'Tour copied. Original stops are manual; ruler lengths are editing ranges, not source timings.';
				} catch (reason) {
					fail(reason, 'The original tour remains open and unchanged.');
				}
			};
			if (reviewPending()) return;
			if (dirty || stored)
				ask(
					'Open the original tour as a copy?',
					'This replaces the open scene, not its saved draft or the original tour. Save or export any edits you want to keep.',
					() => void apply()
				);
			else void apply();
		});
	});

	$effect(() => {
		if (!ready || !active || standalone) return;
		const ids = new Set(
			doc.instances
				.filter(({ asset }) => asset.kind !== 'local')
				.map(({ id, asset }) => selectedContent[id]?.assetId ?? asset.id)
		);
		const overlays = new Set(
			Object.values(selectedContent).flatMap(({ overlayId }) => (overlayId ? [overlayId] : []))
		);
		untrack(() => {
			for (const id of ids) void resolveAsset(id);
			for (const id of overlays) void resolveOverlay(id);
		});
	});
	$effect(() => {
		const address = publishedAddress;
		if (!ready || !active || standalone || editionContext || !address) {
			publicCatalogue = undefined;
			publicReport = undefined;
			return;
		}
		let cancelled = false;
		void publicSession(address)
			.then((session) => {
				if (cancelled) return;
				publicCatalogue = session.assetCatalogue;
				publicReport = session.report;
			})
			.catch((reason) => {
				if (!cancelled) fail(reason, 'The saved public source could not reconnect.');
			});
		return () => {
			cancelled = true;
		};
	});
	$effect(() => {
		if (!active) {
			playing = false;
			audioEnabled = false;
			glide = undefined;
			untrack(cancelSurfacePick);
		}
	});
	$effect(() => {
		void tagStopId;
		readerTags = undefined;
	});
	$effect(() => {
		const transition = glide;
		if (!transition) return;
		let handle: number;
		const advance = (now: number) => {
			glideSeconds = Math.max(0, (now - transition.start) / 1000);
			if (glideSeconds >= transition.duration) glide = undefined;
			else handle = requestAnimationFrame(advance);
		};
		handle = requestAnimationFrame(advance);
		return () => cancelAnimationFrame(handle);
	});
	$effect(() => {
		const until = Math.max(
			(openingAction?.start ?? 0) + (openingAction?.duration ?? 0) * 1000,
			(annotationView?.start ?? 0) + (annotationView?.transition?.duration ?? 0) * 1000
		);
		if (!active || until <= performance.now()) return;
		let handle: number;
		const advance = (now: number) => {
			stageClock = now;
			if (openingAction && now >= openingAction.start + openingAction.duration * 1000)
				openingAction = undefined;
			if (now < until) handle = requestAnimationFrame(advance);
		};
		handle = requestAnimationFrame(advance);
		return () => cancelAnimationFrame(handle);
	});
	$effect(() => {
		if (
			!ready ||
			!active ||
			mode !== 'reader' ||
			!doc.sourceActions?.length ||
			matchMedia('(prefers-reduced-motion: reduce)').matches
		)
			return;
		for (const action of doc.sourceActions) {
			const clip = infos[action.instanceId]?.clips.find(({ name }) => name === action.clip);
			if (!clip || playedOpenings.has(action.id)) continue;
			playedOpenings.add(action.id);
			untrack(() => playOpening(action, clip.duration));
		}
	});
	$effect(() => {
		const scope = [editStop?.id, selectedId, inspectionOpen, stageRevision, tool];
		void scope;
		untrack(cancelSurfacePick);
	});
	$effect(() => {
		if (!ready) return;
		const audioFrame = fieldPreview?.complete
			? evaluateSequence(archive.sequence, time, {
					manualStopId: manualStopId ?? undefined,
					manualTime
				})
			: frame;
		const enabled = active && mode !== 'setup' && audioEnabled && !manualSoundtrack;
		const running = playing;
		untrack(() => audio?.sync(audioFrame, enabled, running));
	});
	$effect(() => {
		if (!active || !playing || mode === 'setup') return;
		let handle: number;
		const origin = performance.now();
		const manualOrigin = untrack(() => manualTime);
		const timelineOrigin = untrack(() => time);
		const advance = (now: number) => {
			const elapsed = Math.max(0, (now - origin) / 1000);
			if (manualStopId) {
				const end = manualEnd(manualStopId, archive.sequence);
				manualTime = Math.min(manualOrigin + elapsed, Math.max(0, end - 0.0001));
				if (manualTime >= end - 0.0001) playing = false;
			} else {
				const sequence = archive.sequence;
				const next = Math.min(sequence.duration, timelineOrigin + elapsed);
				const wait = committedStops.find(
					(stop) =>
						stop.mode === 'wait' && stop.time !== null && stop.time > time && stop.time <= next
				);
				time = wait?.time ?? next;
				if (wait || time >= sequence.duration) {
					waitId = wait?.id ?? null;
					playing = false;
				}
			}
			if (playing) handle = requestAnimationFrame(advance);
		};
		handle = requestAnimationFrame(advance);
		return () => cancelAnimationFrame(handle);
	});

	function fail(reason: unknown, lead = '') {
		error = [lead, reason instanceof Error ? reason.message : String(reason)]
			.filter(Boolean)
			.join(' ');
	}
	function ask(title: string, text: string, action: () => void) {
		question = `${title}\n${text}`;
		confirmed = action;
		confirmation.returnValue = '';
		confirmation.showModal();
		confirmation.querySelector<HTMLButtonElement>('[value=cancel]')?.focus();
	}
	function askReplace(title: string, text: string, action: () => void) {
		const edit = currentEdit();
		const warning = edit
			? ` Continuing discards unapplied edits in ${edit}. Cancel and review them to keep your work.`
			: '';
		ask(title, text + warning, action);
	}
	function reviewPending() {
		const environment = environmentEditor?.pendingEdit();
		const timeline = timelineEditor?.pendingEdit();
		const view = libraryEditor?.pendingEdit();
		if (!environment && !timeline && !view) return false;
		stageFocused = false;
		if (environment) {
			inspectorOpen.setup = true;
			environmentEditor?.reviewPending();
		} else if (timeline) {
			timelineOpen = true;
			timelineEditor?.reviewPending();
		} else if (view) {
			playing = false;
			openPanel('story');
			void tick().then(() => libraryEditor?.openLibrary(view));
		}
		reviewing = true;
		return true;
	}
	function openProject(next: StudioArchive, source: 'GLB' | 'Studio JSON' | 'IIIF') {
		if (!standalone || lifetime.signal.aborted) return;
		const apply = () => {
			useArchive(next);
			baseline = viewer || source === 'Studio JSON' ? JSON.stringify(next) : undefined;
			status =
				source === 'Studio JSON'
					? 'Studio JSON opened. Reconnect original models and media where needed.'
					: `${source} opened locally.${viewer ? '' : ' Download Studio JSON to keep this project.'}`;
			error = '';
		};
		if (hasUnsavedChanges())
			askReplace(
				'Replace the open project?',
				'Download Studio JSON first to keep unsaved changes.',
				apply
			);
		else apply();
	}
	function stageDrop(event: DragEvent) {
		const transfer = event.dataTransfer;
		if (!standalone || !transfer?.types.includes('Files')) return;
		event.preventDefault();
		const available = ready && active && !localBusy && !document.querySelector('dialog[open]');
		if (event.type === 'drop') {
			dropping = false;
			if (available) {
				stageFocused = false;
				standaloneFiles?.drop(transfer.files);
			}
		} else {
			transfer.dropEffect = available ? 'copy' : 'none';
			dropping = available;
		}
	}
	function useArchive(next: StudioArchive, saved?: 'browser' | number) {
		mapConsent = false;
		finishField(undefined, true);
		savedTo = saved;
		if (saved !== undefined) baseline = JSON.stringify(next);
		past = [];
		future = [];
		activateReading(next);
	}
	function activateReading(next = archive, target?: Mode) {
		lightMinute = undefined;
		stageFocused = false;
		const stopId =
			target &&
			next.reading &&
			translatedStop(
				archive,
				{ ...next.reading, sequence: next.sequence },
				mode === 'reader' ? readStop?.id : editStop?.id
			);
		cancelSurfacePick();
		if (archive.publishedSvx !== next.publishedSvx) {
			publicNotes = [];
			publicCatalogue = undefined;
			publicReport = undefined;
		}
		archive = next;
		mode = viewer
			? 'reader'
			: (target ?? (next.reading && next.reading.kind !== 'scene' ? 'timeline' : 'setup'));
		sunPreview = undefined;
		audioEnabled = false;
		editAnchors = false;
		openingAction = undefined;
		playedOpenings = new Set();
		selectedId = next.sequence.instances[0]?.id ?? null;
		measurement = null;
		editStopId = null;
		tourPanel = 'step';
		waitId = null;
		seek(0);
		tool = 'select';
		infos = {};
		stageRevision++;
		const first = readerStops.find((stop) => stop.id === stopId) ?? readerStops[0];
		if (first && mode === 'timeline') selectStep(first);
		else if (first && mode === 'reader') openStop(first);
	}
	function createTour() {
		if (reviewPending()) return;
		newTourName = '';
		tourNameInput?.setCustomValidity('');
		tourDialog?.showModal();
		tourNameInput?.focus();
	}
	function selectReading(id: string) {
		if (currentEdit()) {
			askReplace('Change reading list?', 'Other applied edits stay in this draft.', () =>
				applyReading(id)
			);
		} else applyReading(id);
	}
	function applyReading(id: string) {
		finishField();
		const next = switchReading(archive, id);
		if (next === archive) return;
		if (viewer) return activateReading(next, 'reader');
		past = [...past.slice(-39), archive];
		future = [];
		activateReading(
			next,
			mode === 'reader' ? 'reader' : next.reading?.kind === 'scene' ? 'setup' : 'timeline'
		);
	}
	function createNamedTour(input: HTMLInputElement) {
		if (currentEdit()) {
			tourDialog?.close();
			reviewPending();
			return;
		}
		const title = newTourName.trim();
		if (!title) {
			input.setCustomValidity('Enter a tour name.');
			input.reportValidity();
			return;
		}
		finishField();
		try {
			const previous = archive;
			const { archive: next } = prepareStudioArchive(
				newStudioTour(previous, title),
				editionContext?.scope
			);
			if (standalone) checkLocalProject(next);
			past = [...past.slice(-39), previous];
			future = [];
			activateReading(next, 'timeline');
			error = '';
			status = standalone
				? 'Tour created. Choose Save JSON to keep your changes.'
				: 'Tour created as an independent local copy. Save the draft to keep it.';
			tourDialog?.close();
		} catch (reason) {
			tourDialog?.close();
			fail(reason, 'The tour was not added. Your existing lists are unchanged.');
		}
	}
	function finishField(input?: HTMLElement, cancel = false) {
		const preview = fieldPreview;
		if (!preview || (input && input !== preview.input)) return;
		fieldPreview = undefined;
		const committed =
			!cancel &&
			(!(preview.input instanceof HTMLInputElement) ||
				(!!preview.input.value && preview.input.validity.valid)) &&
			commit(preview.next);
		preview.complete?.(committed);
	}
	function change(
		next: SequenceDocument,
		input?: HTMLElement,
		complete?: (committed: boolean) => void
	) {
		if (input) {
			if (fieldPreview && fieldPreview.input !== input) finishField();
			fieldPreview = { input, next, complete };
			return true;
		}
		finishField();
		return commit(next);
	}
	function editLabel(next: SequenceDocument, previous: SequenceDocument) {
		if (next.title !== previous.title)
			return archive.reading?.kind === 'tour' ? 'Tour title' : 'Scene title';
		if (next.library !== previous.library) return 'Story library';
		if (next.environment.soundtrack !== previous.environment.soundtrack) return 'Scene soundtrack';
		if (next.audio !== previous.audio) return 'Audio clip';
		if (next.story !== previous.story) return 'Story cue';
		if (next.instances !== previous.instances) return 'Model details';
		if (next.stops !== previous.stops) return 'Tour step';
		return 'Scene edit';
	}
	function commit(next: SequenceDocument) {
		if (viewer) return false;
		try {
			const previous = archive.sequence;
			if (
				previous.stops.some(({ id }) => !next.stops.some((stop) => stop.id === id)) ||
				previous.instances.some(({ id }) => !next.instances.some((item) => item.id === id))
			)
				next = pruneTourReferences(next);
			const checked = validateSequence(next);
			if (JSON.stringify(checked) === JSON.stringify(previous)) return true;
			const candidate = { ...archive, sequence: checked };
			if (standalone) {
				try {
					checkLocalProject(candidate);
				} catch (reason) {
					fail(reason, `${editLabel(next, previous)} not saved.`);
					return false;
				}
			}
			past = [...past.slice(-39), archive];
			future = [];
			archive = candidate;
			if (!archive.sequence.instances.find(({ id }) => id === selectedId)) selectedId = null;
			if (!archive.sequence.stops.find(({ id }) => id === manualStopId)) manualStopId = null;
			if (!archive.sequence.stops.find(({ id }) => id === waitId)) waitId = null;
			if (time > doc.duration) seek(doc.duration);
			error = '';
			return true;
		} catch (reason) {
			fail(reason);
			return false;
		}
	}
	function undo(redo = false) {
		if (reviewPending()) return;
		finishField();
		const stack = redo ? future : past;
		const next = stack.at(-1);
		if (!next) return;
		stageFocused = false;
		const switched = archive.reading?.id !== next.reading?.id;
		historyRevision++;
		cancelSurfacePick();
		manualPlayer?.pause();
		if (redo) {
			future = stack.slice(0, -1);
			past = [...past, archive];
		} else {
			past = stack.slice(0, -1);
			future = [...future, archive];
		}
		if (switched) {
			activateReading(next, mode);
			return;
		}
		archive = next;
		glide = undefined;
		if (!archive.sequence.instances.some(({ id }) => id === selectedId)) selectedId = null;
		if (!archive.sequence.stops.some(({ id }) => id === manualStopId)) manualStopId = null;
		if (!archive.sequence.stops.some(({ id }) => id === waitId)) waitId = null;
		playing = false;
		measurement = null;
		time = Math.min(time, next.sequence.duration);
	}
	function select(id: string | null) {
		if (selectedId === id) return;
		if (pendingEnvironment && reviewPending()) return;
		selectedId = id;
		measurement = null;
		if (tool === 'calibrate') tool = 'select';
	}
	function updateInstance(id: string, patch: Partial<SequenceInstance>, input?: HTMLInputElement) {
		measurement = null;
		if (tool === 'calibrate') tool = 'select';
		return change(
			{
				...doc,
				instances: doc.instances.map((item) => (item.id === id ? { ...item, ...patch } : item))
			},
			input
		);
	}
	function transform(id: string, patch: Partial<SequenceTransform>) {
		if (mode !== 'setup') return;
		const item = doc.instances.find((entry) => entry.id === id);
		if (item) updateInstance(id, { baseline: { ...item.baseline, ...patch } });
	}
	function toggleVisibility(item: SequenceInstance) {
		const { visible, opacity } = item.baseline;
		const show = !visible || opacity === 0;
		updateInstance(item.id, {
			baseline: { ...item.baseline, visible: show, opacity: show && !opacity ? 1 : opacity }
		});
	}
	function ground() {
		if (!instance) return;
		const bounds = infos[instance.id];
		if (!bounds) return;
		const [x, y, z] = instance.baseline.position;
		transform(instance.id, { position: [x, y - bounds.minimumY, z] });
		status = 'Instance placed on Y = 0.';
	}
	function remove() {
		if (!instance || reviewPending()) return;
		const id = instance.id;
		const hasMap = doc.stops.some((step) => step.map?.instanceId === id);
		const hasSound = doc.audio.some((clip) => clip.instanceId === id);
		const removeIt = () => {
			change({ ...doc, instances: doc.instances.filter((item) => item.id !== id) });
			measurement = null;
			if (tool === 'calibrate') tool = 'select';
		};
		if (
			Object.values(instance.tracks).some((track) => track?.length) ||
			doc.stops.some((stop) => stop.objects && Object.hasOwn(stop.objects, id)) ||
			Object.values(doc.inspection?.byStop ?? {}).some(
				(step) => step.objects && Object.hasOwn(step.objects, id)
			) ||
			doc.library?.annotations.some(({ anchor }) => anchor?.instanceId === id) ||
			hasSound ||
			hasMap
		)
			ask(
				'Remove this instance?',
				`Any timeline keys, step overrides, map placements and annotations on this model will be removed. ${hasSound ? 'Sounds attached to it will become narration. ' : ''}Shared articles and media stay in the library. You can undo this action.`,
				removeIt
			);
		else removeIt();
	}
	function measure() {
		measurement = null;
		tool = tool === 'calibrate' ? 'select' : 'calibrate';
		if (tool === 'calibrate') status = 'Pick two points on the selected instance.';
	}
	async function resolveAsset(id: string, retry = false) {
		if (remoteFiles[id] || resolving.has(id) || (resolveErrors[id] && !retry)) return;
		const entry = editionContext ? undefined : catalogueAsset(id);
		const published =
			!editionContext && id.startsWith('public-') ? archive.publishedSvx : undefined;
		if (!editionContext && !entry && !published) return;
		resolving.add(id);
		if (retry) {
			const rest = { ...resolveErrors };
			delete rest[id];
			resolveErrors = rest;
		}
		try {
			const source = editionContext
				? await editionContext.resolveAsset(id, lifetime.signal)
				: published
					? await (await publicSession(published)).resolveAsset(id, lifetime.signal)
					: {
							kind: entry!.kind,
							name: entry!.name,
							...(await entry!.resolve()),
							initialRotation: sourceOrientation(id)
						};
			if (!lifetime.signal.aborted)
				remoteFiles = {
					...remoteFiles,
					[id]: source
				};
		} catch (reason) {
			if (!lifetime.signal.aborted)
				resolveErrors = {
					...resolveErrors,
					[id]: reason instanceof Error ? reason.message : 'Asset resolution failed.'
				};
		} finally {
			resolving.delete(id);
		}
	}
	function publicSession(address: string) {
		const key = publishedStudioSource(address).url.href;
		const known = publicSessions.get(key);
		if (known) return known;
		const request = import('../authoring/svx-public-studio')
			.then(({ publishedSvxStudio }) => publishedSvxStudio(key, lifetime.signal))
			.catch((reason) => {
				publicSessions.delete(key);
				throw reason;
			});
		publicSessions.set(key, request);
		return request;
	}
	async function resolvePublicMedia(id: string, signal: AbortSignal) {
		if (!archive.publishedSvx) throw new Error('No public scene is open.');
		const session = await publicSession(archive.publishedSvx);
		return session.resolveSourceMedia(id, signal);
	}
	async function resolveOverlay(id: string) {
		if (remoteOverlays[id] || resolving.has(id) || resolveErrors[id]) return;
		const source = archive.publishedSvx;
		if (!editionContext && !source) return;
		resolving.add(id);
		try {
			const runtime = editionContext ?? (await publicSession(source!));
			const overlay = await runtime.resolveOverlay(id, lifetime.signal);
			if (!lifetime.signal.aborted) remoteOverlays = { ...remoteOverlays, [id]: overlay };
		} catch {
			if (!lifetime.signal.aborted) {
				resolveErrors = {
					...resolveErrors,
					[id]: 'The selected zone overlay could not be opened.'
				};
				error = resolveErrors[id];
			}
		} finally {
			resolving.delete(id);
		}
	}
	function openPublishedScene(address: string) {
		if (editionContext || !address || publicBusy) return;
		if (reviewPending()) return;
		const apply = async () => {
			const expected = archive;
			publicBusy = true;
			status = 'Reading published Voyager scene…';
			try {
				const session = await publicSession(address);
				const { archive: candidate, warnings } = session.project();
				const { archive: next } = prepareStudioArchive(candidate);
				if (lifetime.signal.aborted) return;
				if (archive !== expected || fieldPreview || reviewPending())
					throw new Error(
						'You changed the open scene while importing. Open the published copy again when ready.'
					);
				useArchive(next);
				publicNotes = warnings;
				publicCatalogue = session.assetCatalogue;
				publicReport = session.report;
				status = warnings.length
					? 'Opened a local Studio copy. See Import report for details.'
					: 'Opened a local Studio copy. Nothing was changed in Voyager.';
				error = '';
			} catch (reason) {
				if (!lifetime.signal.aborted) {
					status = 'Published scene not opened.';
					fail(reason, 'The current scene was not changed.');
				}
			} finally {
				publicBusy = false;
			}
		};
		finishField();
		if (dirty || stored)
			ask(
				'Open published Voyager SVX?',
				'This replaces the open scene. Your saved draft remains untouched until you save.',
				() => void apply()
			);
		else void apply();
	}
	function addAsset(asset: SequenceInstance['asset'], label: string) {
		if (pendingEnvironment && reviewPending()) return;
		if (doc.instances.length >= instanceLimit) {
			error = 'A scene can contain up to 32 instances.';
			return;
		}
		const item = createSequenceInstance(crypto.randomUUID(), asset, label.trim() || 'Local model');
		if (doc.instances.length) {
			const previous = doc.instances.at(-1)!;
			const width = infos[previous.id]?.dimensionsMetres[0] ?? 2;
			item.baseline.position = [previous.baseline.position[0] + width * 1.15, 0, 0];
		}
		if (!change({ ...doc, instances: [...doc.instances, item] })) return;
		select(item.id);
		picker?.close();
		status = 'Model instance added. Frame it after its geometry loads.';
	}
	async function registerFile(file: File, expected?: string) {
		const metadata = await inspectStudioFile(file, lifetime.signal);
		if (expected && metadata.id !== expected)
			throw new Error(
				'That file does not match the saved asset’s fingerprint. Choose the exact original file.'
			);
		if (!localFiles[metadata.id]) {
			if (
				Object.values(localFiles).reduce((sum, asset) => sum + asset.size, 0) + metadata.size >
				LOCAL_FILE_TOTAL
			)
				throw new Error(
					'Local assets exceed the 250 MiB session budget. Reload the workspace to release unused files.'
				);
			localFiles = {
				...localFiles,
				[metadata.id]: {
					url: URL.createObjectURL(file),
					filename: file.name,
					size: metadata.size,
					name: metadata.name,
					kind: metadata.kind
				}
			};
		}
		return metadata;
	}
	async function chooseLocal(input: HTMLInputElement) {
		const file = input.files?.[0];
		const expected = expectedFile;
		input.value = '';
		if (!file) return;
		localBusy = true;
		error = '';
		try {
			const local = await registerFile(file, expected);
			if (lifetime.signal.aborted) return;
			if (expected) status = 'Original local asset reconnected.';
			else addAsset({ kind: 'local', id: local.id }, local.name);
		} catch (reason) {
			if (!lifetime.signal.aborted) fail(reason);
		} finally {
			localBusy = false;
		}
	}
	function openLocal(expected?: string) {
		expectedFile = expected;
		localPicker.click();
	}
	function openDrafts() {
		if (!ready || viewer || saving || reviewPending()) return;
		stageFocused = false;
		finishField();
		if (standalone) void exportScene();
		else if (editionContext) {
			if (!platformDrafts) return fail('Platform drafts are not ready yet. Try again shortly.');
			platformDrafts.open();
		} else void save();
	}
	function restorePlatform(next: StudioArchive, revision: number) {
		editionContext?.scope.assertSession();
		useArchive(next, revision);
		status = `Opened a private copy of revision ${revision}. Your browser draft is unchanged.`;
		error = '';
	}
	function savedPlatform(snapshot: StudioArchive, revision: number) {
		baseline = JSON.stringify(snapshot);
		savedTo = revision;
		status = dirty
			? `Saved platform revision ${revision}. Newer edits are still unsaved.`
			: `Saved platform revision ${revision}. Voyager and your browser draft are unchanged.`;
		error = '';
	}
	async function save(replace = false) {
		if (saving || reviewPending()) return;
		finishField();
		if (!replace && (corrupt || ((editionContext || demo) && stored && savedTo !== 'browser'))) {
			ask(
				corrupt ? 'Replace the unreadable browser draft?' : 'Replace your browser draft?',
				'This overwrites the local copy on this device. It cannot be undone. Platform revisions and Voyager files are unchanged.',
				() => void save(true)
			);
			return;
		}
		saving = true;
		error = '';
		try {
			await editionContext?.authorise();
			if (lifetime.signal.aborted || reviewPending()) return;
			// Multi-list drafts use a packed wire format. Compare the exact in-memory
			// revision sent to storage, not that encoding or edits made while awaiting the lock.
			const revision = archive;
			stored = await saveStudioDraft(revision, stored, editionContext?.scope);
			baseline = JSON.stringify(revision);
			savedTo = 'browser';
			corrupt = false;
			status = dirty
				? 'Browser draft saved. Newer edits are still unsaved.'
				: editionContext
					? 'Browser draft saved for this edition. Voyager and publication are unchanged.'
					: 'Draft saved in this browser. Nothing was published.';
		} catch (reason) {
			fail(reason);
		} finally {
			saving = false;
		}
	}
	async function reopen() {
		try {
			await editionContext?.authorise();
			if (lifetime.signal.aborted) return;
			const raw = currentStudioDraft(editionContext?.scope);
			if (!raw) throw new Error('There is no saved Studio draft on this device yet.');
			const reopened = parseStudioArchive(raw, editionContext?.scope);
			const apply = () => {
				try {
					editionContext?.scope.assertSession();
				} catch (reason) {
					fail(reason);
					return;
				}
				stored = raw;
				corrupt = false;
				useArchive(reopened, 'browser');
				status = editionContext
					? 'This edition’s browser draft reopened.'
					: 'Saved scene reopened. Reselect any local files to view them.';
				error = '';
			};
			if (hasUnsavedChanges())
				askReplace(
					'Reopen the saved draft?',
					'Edits made since your last save will be discarded.',
					apply
				);
			else apply();
		} catch (reason) {
			fail(reason);
		}
	}
	async function exportScene() {
		if (reviewPending()) return;
		try {
			await editionContext?.authorise();
			if (lifetime.signal.aborted || reviewPending()) return;
			finishField();
			if (standalone) checkLocalProject(archive);
			exportStudioArchive(archive, editionContext?.scope);
			if (standalone) {
				baseline = JSON.stringify(archive);
				status = 'JSON download requested. Check your downloads and keep the original files.';
			} else status = 'JSON exported. Source assets are not included.';
		} catch (reason) {
			fail(reason);
		}
	}
	async function importArchive(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		try {
			await editionContext?.authorise();
			if (file.size > MAX_SEQUENCE_BYTES) throw new Error('Choose a JSON file smaller than 2 MB.');
			const next = parseStudioArchive(await file.text(), editionContext?.scope);
			if (lifetime.signal.aborted) return;
			askReplace(
				'Open this JSON copy?',
				'This replaces the open scene. Your saved draft stays unchanged until you save.',
				() => {
					useArchive(next);
					status = editionContext
						? 'Edition JSON opened in this browser. Voyager and publication are unchanged.'
						: 'JSON opened. Reselect local files by identity; no media files were imported.';
					error = '';
				}
			);
		} catch (reason) {
			fail(reason);
		}
	}
	function openNew(sample: 'blank' | 'tutorial' | 'showcase') {
		const apply = () => {
			const next =
				sample === 'showcase'
					? validateSequence(partnerShowcase(demo?.street))
					: sample === 'tutorial'
						? validateSequence(codexTutorial())
						: createSequence();
			if (sample === 'blank') next.environment.background = '#202329';
			useArchive(studioArchive(next));
			mode = sample === 'showcase' ? 'reader' : sample === 'tutorial' ? 'timeline' : 'setup';
			if (sample === 'tutorial' && next.stops[0]) selectStep(next.stops[0]);
			status =
				sample === 'showcase'
					? 'Partner showcase · local only'
					: sample === 'tutorial'
						? 'The worked tutorial is open for editing. Choose Read tour to follow it.'
						: 'Add a model to begin scene setup.';
			error = '';
		};
		if (hasUnsavedChanges() || stored)
			askReplace(
				sample === 'showcase'
					? 'Open the partner showcase?'
					: sample === 'tutorial'
						? 'Open the worked tutorial?'
						: 'Start a new scene?',
				'This replaces the open scene. Your saved draft remains untouched until you save.',
				apply
			);
		else apply();
	}
	function seek(seconds: number) {
		lightMinute = undefined;
		manualPlayer?.pause();
		glide = undefined;
		annotationView = undefined;
		openingAction = undefined;
		readerTags = undefined;
		playing = false;
		waitId = null;
		manualStopId = null;
		manualTime = 0;
		time = Math.max(0, Math.min(doc.duration, seconds));
		restoreAfterSeek();
	}
	function restoreAfterSeek() {
		readingRevision++;
		void tick().then(() => stage?.restoreCamera());
	}
	function manualEnd(id: string, document = doc) {
		return Math.max(
			0,
			...[...document.audio, ...document.story]
				.filter((cue) => cue.stopId === id)
				.map((cue) => cue.end)
		);
	}
	function seekManual(id: string | null, seconds = 0, resetReading = true) {
		lightMinute = undefined;
		manualPlayer?.pause();
		glide = undefined;
		annotationView = undefined;
		openingAction = undefined;
		readerTags = undefined;
		playing = false;
		waitId = null;
		manualStopId = id;
		const end = id ? manualEnd(id) : 0;
		manualTime = Math.min(Math.max(0, seconds), Math.max(0, end - 0.0001));
		if (resetReading) restoreAfterSeek();
		else void tick().then(() => stage?.restoreCamera());
	}
	function annotationCamera(viewId: string, sourceAnnotationId: string) {
		const sources = readingChoices.filter(({ kind }) => kind === 'annotations');
		const exemplar =
			sources.find(({ language }) => language === archive.reading?.language) ?? sources[0];
		if (
			!exemplar?.sequence.library?.annotations.some(
				(item) => item.viewId === viewId && item.origin?.id === sourceAnnotationId
			)
		)
			return;
		const stopId = exemplar?.sequence.library?.stops.find(
			(step) => step.origin?.id === sourceAnnotationId
		)?.stopId;
		if (exemplar && stopId) {
			const view = exemplar.sequence.stops.find(({ id }) => id === stopId);
			const camera = view?.camera ?? (view?.transition ? exemplar.sequence.camera : null);
			if (camera) return { camera, transition: view?.transition };
		}
	}
	function restoreTourView() {
		lightMinute = undefined;
		annotationView = undefined;
		void tick().then(() => stage?.restoreCamera());
	}
	function playOpening(action: { id: string; instanceId: string; clip: string }, duration: number) {
		if (!Number.isFinite(duration) || duration <= 0) return;
		stageClock = performance.now();
		openingAction = { ...action, start: stageClock, duration };
	}
	function editStepAssets(id: string, value: NonNullable<SequenceStop['assetSelections']>) {
		const baseline = doc.assetSelections;
		const models = Object.fromEntries(
			Object.entries(value.models ?? {}).flatMap(([key, row]) => {
				const before =
					baseline?.models && Object.hasOwn(baseline.models, key)
						? baseline.models[key]
						: undefined;
				const patch = Object.fromEntries(
					Object.entries(row).filter(
						([option, chosen]) =>
							chosen !== undefined && chosen !== before?.[option as keyof typeof row]
					)
				);
				return Object.keys(patch).length ? [[key, patch]] : [];
			})
		);
		const sceneVariant =
			value.sceneVariant === baseline?.sceneVariant ? undefined : value.sceneVariant;
		const assetSelections =
			Object.keys(models).length || sceneVariant !== undefined
				? { models, sceneVariant }
				: undefined;
		change({
			...doc,
			stops: doc.stops.map((stop) => (stop.id === id ? { ...stop, assetSelections } : stop))
		});
	}
	function openStop(stop: SequenceStop, tween = false) {
		if (stop.time === null) {
			const from =
				tween &&
				stop.transition?.duration &&
				!matchMedia('(prefers-reduced-motion: reduce)').matches
					? frame
					: undefined;
			const fromTags = visibleTagOverride;
			seekManual(stop.id, 0, !from);
			if (from && stop.transition) {
				glideSeconds = 0;
				glide = { from, start: performance.now(), duration: stop.transition.duration, fromTags };
			}
		} else {
			seek(stop.time);
			if (stop.mode === 'wait') waitId = stop.id;
		}
	}
	function navigateReader(direction: -1 | 1) {
		if (mode === 'timeline') {
			if (reviewPending()) return;
			editStopId = null;
		}
		if (direction === 1 && waitId) {
			waitId = null;
			if (time < doc.duration) startPlayback();
			else {
				const firstManual = readerStops.find((stop) => stop.time === null);
				if (firstManual) openStop(firstManual, true);
			}
			return;
		}
		const index = readStop ? readerStops.indexOf(readStop) : -1;
		const target = readerStops[index + direction];
		if (target) openStop(target, true);
	}
	function startPlayback() {
		if (manualStopId && !manualEnd(manualStopId)) return;
		lightMinute = undefined;
		editStopId = null;
		if (audioEnabled) audio?.unlock(hasPositionalSound);
		playing = true;
		audio?.sync(frame, audioEnabled, true);
	}
	function togglePlay() {
		if (playing) {
			playing = false;
			return;
		}
		if (mode === 'timeline' && reviewPending()) return;
		if (waitId) {
			navigateReader(1);
			return;
		}
		if (manualStopId) {
			if (manualTime >= manualEnd(manualStopId) - 0.0001) manualTime = 0;
		} else if (time >= doc.duration) seek(0);
		startPlayback();
	}
	function resetPanelSizes() {
		outlineOpen = timelineOpen = true;
		inspectorOpen = { setup: true, timeline: true, reader: true };
		for (const pane of [
			outlineWidth,
			outlineHeight,
			stageHeight,
			...Object.values(sideWidths),
			...Object.values(sideHeights),
			...Object.values(timelinePanes)
		]) {
			pane.reset();
		}
		closeFile();
		status = 'Panel sizes reset.';
	}

	function closeFile() {
		filePane.open = false;
		filePane.querySelector('summary')?.focus();
	}
	function dismissFile(event: Event) {
		if (filePane?.open && event.target instanceof Node && !filePane.contains(event.target))
			filePane.open = false;
	}
	function toggleStageFocus() {
		stageFocused = !stageFocused;
		focusButton?.focus({ preventScroll: true });
		void tick().then(() => focusButton?.scrollIntoView({ block: 'nearest' }));
	}
	const commands = $derived.by(() => {
		const actions: ComponentProps<typeof StudioCommands>['commands'] = [];
		if (!active || viewer || !ready) return actions;
		if (pending) {
			actions.push({
				id: 'review',
				group: 'Draft',
				label: `Review ${pending}`,
				keywords: 'apply discard save',
				run: reviewPending
			});
		} else {
			if (mode !== 'setup')
				actions.push({
					id: 'setup',
					group: 'Workspace',
					label: 'Scene setup',
					run: () => switchMode('setup')
				});
			if (mode !== 'timeline')
				actions.push({ id: 'tour', group: 'Workspace', label: 'Edit tour', run: showTour });
			if (mode !== 'reader')
				actions.push({
					id: 'read',
					group: 'Workspace',
					label: 'Read tour',
					keywords: 'preview',
					run: () => switchMode('reader')
				});
			if (mode === 'timeline' && canCapture && readerStops.length < 100)
				actions.push({
					id: 'capture',
					group: 'Tour',
					label: 'Create step from stage',
					keywords: 'capture snapshot',
					run: () => captureStep()
				});
			if (!saving && (!standalone || !localBusy) && (!editionContext || platformDrafts))
				actions.push({
					id: 'save',
					group: 'File',
					label: standalone
						? 'Save Studio JSON'
						: editionContext
							? 'Open platform drafts'
							: 'Save browser draft',
					shortcut: 'Ctrl / ⌘ S',
					run: openDrafts
				});
			if (past.length || fieldPreview)
				actions.push({
					id: 'undo',
					group: 'History',
					label: 'Undo scene change',
					shortcut: 'Ctrl / ⌘ Z',
					run: () => undo()
				});
			if (future.length && !fieldPreview)
				actions.push({
					id: 'redo',
					group: 'History',
					label: 'Redo scene change',
					shortcut: 'Ctrl / ⌘ ⇧ Z',
					run: () => undo(true)
				});
		}
		if (standaloneFiles && !localBusy)
			actions.push({
				id: 'open',
				group: 'File',
				label: 'Open local files',
				keywords: 'GLB Studio JSON IIIF',
				run: () => {
					stageFocused = false;
					standaloneFiles?.show();
				}
			});
		if (stageFocused || doc.instances.length)
			actions.push({
				id: 'focus',
				group: 'Stage',
				label: focusLabel,
				keywords: 'expand collapse panels',
				shortcut: stageFocused ? 'Esc' : undefined,
				run: toggleStageFocus
			});
		if (stage && Object.values(infos).some(Boolean))
			actions.push({
				id: 'frame',
				group: 'Stage',
				label: 'Frame all',
				keywords: 'fit models',
				run: () => stage?.frameScene()
			});
		if (!pending)
			readerStops.forEach((stop, i) =>
				actions.push({
					id: `jump-${stop.id}`,
					stepNumber: i + 1,
					group: 'Jump to step',
					label: `${String(i + 1).padStart(2, '0')} · ${stop.label}`,
					keywords: `${i + 1} ${stop.time === null ? 'manual' : 'timed'}`,
					run: () => {
						if (reviewPending()) return;
						if (mode === 'reader') openStop(stop);
						else if (mode === 'timeline' || showTour()) selectStep(stop);
					}
				})
			);
		return actions;
	});
	function showCommands() {
		if (
			!ready ||
			!active ||
			viewer ||
			document.querySelector('dialog[open], [role="dialog"]:not([hidden])')
		)
			return;
		if (filePane?.open) closeFile();
		commandMenu?.show();
	}
	function studioKey(event: KeyboardEvent) {
		if (!active || !ready || event.isComposing || event.altKey || event.defaultPrevented) return;
		if (document.querySelector('dialog[open], [role="dialog"]:not([hidden])')) return;
		if (filePane?.open && event.key === 'Escape') {
			event.preventDefault();
			closeFile();
			return;
		}
		if (!(event.target instanceof HTMLElement)) return;
		if (
			(event.target !== document.body &&
				!event.target.closest('#scene-sequence-studio, #edition-studio-host')) ||
			(event.target.isContentEditable && event.key.toLowerCase() !== 's')
		)
			return;
		if (
			stageFocused &&
			event.key === 'Escape' &&
			!event.repeat &&
			!event.ctrlKey &&
			!event.metaKey
		) {
			if (event.target.closest('input, textarea, select, [role="combobox"]')) return;
			// A reader card or its index may consume Escape on this same window event.
			requestAnimationFrame(() => {
				if (event.defaultPrevented || !stageFocused || !active) return;
				if (surfacePick) cancelSurfacePick();
				else toggleStageFocus();
			});
			return;
		}
		if (viewer || !(event.ctrlKey || event.metaKey)) return;
		const key = event.key.toLowerCase();
		if (
			key === 'k' &&
			!event.shiftKey &&
			!event.target.closest('input, textarea, select, [role="textbox"], [role="combobox"]')
		) {
			event.preventDefault();
			if (!event.repeat) showCommands();
		} else if (key === 's' && !event.shiftKey) {
			event.preventDefault();
			if (event.repeat) return;
			if (event.target.matches('input, textarea, select')) event.target.blur();
			openDrafts();
		} else if (key === 'z' && !event.target.matches('input, textarea, select')) {
			event.preventDefault();
			undo(event.shiftKey);
		}
	}
	function openPanel(panel: typeof tourPanel) {
		stageFocused = false;
		if (panel === 'story') inspectorOpen.timeline = true;
		if (panel !== tourPanel) cancelSurfacePick();
		tourPanel = panel;
		if (inspector) inspector.scrollTop = 0;
	}
	function openLibrary(view: (typeof libraryViews)[number]['name']) {
		if (mode !== 'timeline' && !showTour()) return;
		playing = false;
		openPanel('story');
		void tick().then(() => libraryEditor?.openLibrary(view));
	}
	async function jumpToPanel(id: string) {
		if (id === 'studio-scene-outline') outlineOpen = true;
		if (id === 'studio-scene-sidebar') inspectorOpen[mode] = true;
		if (id === 'timeline-editor') timelineOpen = true;
		await tick();
		const panel = document.getElementById(id);
		panel?.scrollIntoView({ block: 'start' });
		panel
			?.querySelector<HTMLElement>('canvas, button:not(:disabled), input, select, summary')
			?.focus({ preventScroll: true });
	}

	function switchMode(next: Mode) {
		if (viewer) return false;
		stageFocused = false;
		if (mode === next) return true;
		if (reviewPending()) return false;
		lightMinute = undefined;
		finishField();
		playing = false;
		audioEnabled = false;
		measurement = null;
		editAnchors = false;
		sunPreview = undefined;
		if (tool === 'calibrate') tool = 'select';
		mode = next;
		if (inspector) inspector.scrollTop = 0;
		if (next === 'reader') {
			// Switching presentation hosts should keep the selected stop and exact playhead.
			if (!readStop && time === 0 && readerStops[0]) openStop(readerStops[0]);
			else {
				if (readStop?.mode === 'wait' && readStop.time === time) waitId = readStop.id;
				void tick().then(() => stage?.restoreCamera());
			}
		}
		return true;
	}
	function selectStep(stop: SequenceStop) {
		openPanel('step');
		editStopId = stop.id;
		openStop(stop);
	}
	function showTour() {
		if (!switchMode('timeline')) return false;
		editStopId = readStop?.id ?? null;
		if (!readStop && time === 0 && readerStops[0]) selectStep(readerStops[0]);
		return true;
	}
	function edit(action: () => SequenceDocument, selectId?: string) {
		try {
			if (!change(action())) return false;
			if (selectId) {
				const stop = doc.stops.find(({ id }) => id === selectId);
				if (stop) selectStep(stop);
			}
			return true;
		} catch (reason) {
			fail(reason);
			return false;
		}
	}
	function editStep(stop: SequenceStop, next: SequenceStop, input?: HTMLInputElement) {
		if (!input)
			return edit(
				() => updateTourStep(doc, stop, next),
				stop.time === next.time ? undefined : next.id
			);
		const previous = archive.sequence.stops.find(({ id }) => id === stop.id);
		if (!previous) return false;
		try {
			return change(updateTourStep(archive.sequence, previous, next), input, (applied) => {
				if (!applied || previous.time === next.time) return;
				const saved = archive.sequence.stops.find(({ id }) => id === stop.id);
				if (saved) selectStep(saved);
			});
		} catch (reason) {
			finishField(input, true);
			fail(reason);
			return false;
		}
	}
	function captureStep(step?: SequenceStop) {
		if (!editableTour || glide || playing || reviewPending()) return;
		const camera = captureFeatures.includes('navigation') ? (stage?.captureCamera() ?? null) : null;
		if (captureFeatures.includes('navigation') && !camera) {
			error = 'The stage is not ready yet. Wait for the view to load, then capture the step.';
			return;
		}
		const target = step ?? {
			id: crypto.randomUUID(),
			label: `Step ${doc.stops.length + 1}`,
			time: null,
			mode: 'wait' as const
		};
		const applied = edit(
			() =>
				captureTourStep(
					doc,
					target,
					frame,
					camera,
					activeTourTags(doc.library, frame.activeStopId)
				),
			target.id
		);
		if (applied && !step) {
			inspectorOpen.timeline = true;
			openPanel('step');
			void tick().then(() =>
				inspector?.querySelector<HTMLInputElement>('[data-step-title]')?.select()
			);
		}
	}
	function deleteStep(step: SequenceStop) {
		if (reviewPending()) return;
		ask(
			'Delete this step?',
			'Its linked timeline cues and step settings will be removed. Shared articles and media are kept. You can undo this action.',
			() => {
				const next =
					readerStops[readerStops.indexOf(step) + 1] ?? readerStops[readerStops.indexOf(step) - 1];
				edit(
					() => ({
						...doc,
						stops: doc.stops.filter(({ id }) => id !== step.id),
						story: doc.story.filter(({ stopId }) => stopId !== step.id),
						audio: doc.audio.filter(({ stopId }) => stopId !== step.id)
					}),
					next?.id
				);
			}
		);
	}
	function cancelSurfacePick() {
		surfacePick = null;
		tapeStart = undefined;
		pickingTape = false;
		libraryEditor?.cancelPick();
	}
	function setInspection(stopId: string, inspection: StepInspection, input?: HTMLInputElement) {
		if (doc.stops.some(({ id }) => id === stopId))
			change(
				{
					...doc,
					inspection: { byStop: { ...doc.inspection?.byStop, [stopId]: inspection } }
				},
				input
			);
	}
	function pickTape(instanceId: string | null) {
		cancelSurfacePick();
		if (!instanceId || !inspectionOpen) return;
		pickingTape = true;
		surfacePick = { id: crypto.randomUUID(), instanceId };
	}
	function receiveSurfaceHit(hit: StageSurfaceHit) {
		if (!surfacePick) return;
		if (!pickingTape) {
			stageFocused = false;
			if (libraryOpen) libraryEditor?.acceptPick(hit);
			return;
		}
		const stopId = editStop?.id;
		if (!inspectionOpen || !stopId || hit.instanceId !== surfacePick.instanceId) return;
		if (!tapeStart) {
			tapeStart = hit;
			return;
		}
		if (Math.hypot(...hit.point.map((value, i) => value - tapeStart!.point[i])) < 1e-8) return;
		stageFocused = false;
		const step = evaluateInspection(doc.inspection, stopId);
		const object = step?.objects?.[hit.instanceId];
		setInspection(stopId, {
			...step,
			objects: {
				...step?.objects,
				[hit.instanceId]: { ...object, tape: [tapeStart.point, hit.point] }
			}
		});
		cancelSurfacePick();
	}
	function captureCamera(seconds?: number) {
		const camera = stage?.captureCamera();
		if (!camera) return;
		if (seconds === undefined) {
			change({ ...doc, camera });
			status = 'Starting camera saved to the scene baseline.';
			return;
		}
		const keys = [
			...doc.cameraKeys.filter((key) => key.time !== seconds),
			{ time: seconds, value: camera, easing: 'ease-in-out' as const }
		];
		change({ ...doc, cameraKeys: keys.sort((a, b) => a.time - b.time) });
		status = `Camera key recorded at ${clock(seconds)}.`;
	}
	function reportAsset(id: string, info: StageAssetInfo | null) {
		if (JSON.stringify(infos[id]) !== JSON.stringify(info)) infos = { ...infos, [id]: info };
	}
	function toggleAudio() {
		audioEnabled = !audioEnabled;
		audioError = '';
		if (audioEnabled) audio?.unlock(hasPositionalSound);
		audio?.sync(frame, audioEnabled && !manualSoundtrack, playing);
	}
	const canReadMedia = $derived(
		!!(
			doc.audio.length ||
			doc.environment.soundtrack ||
			doc.environmentTracks.soundtrack?.some((key) => key.value) ||
			doc.stops.some((stop) => stop.environment?.soundtrack)
		)
	);
</script>

<svelte:window onkeydown={studioKey} onpointerdown={dismissFile} onfocusin={dismissFile} />

<div
	id="scene-sequence-studio"
	{@attach studioTooltips}
	hidden={!active}
	class:with-timeline={mode === 'timeline'}
	class:outline-closed={!outlineOpen}
	class:inspector-closed={!inspectorOpen[mode]}
	class:timeline-closed={mode === 'timeline' && !timelineOpen}
	class:stage-focused={stageFocused}
	onpointerdowncapture={(event) => {
		const owner = fieldPreview?.input;
		const target = event.target;
		// Some browsers do not move focus when clicking a toolbar button.
		if (
			event.isPrimary &&
			owner &&
			target instanceof Element &&
			!owner.contains(target) &&
			target.closest('label')?.control !== owner
		)
			finishField();
	}}
>
	<header class="studio-top" class:standalone-viewer={viewer}>
		<div class="studio-brand">
			{#if editionContext}
				<button
					type="button"
					class="studio-button"
					data-studio-return
					aria-label="Close Studio and return to edition workflow"
					data-studio-tip=""
					onclick={() => !reviewPending() && onclose?.()}><ArrowLeft aria-hidden="true" /></button
				>
			{:else}
				<a
					href={resolve('/studio')}
					class="studio-button"
					aria-label="Studio home"
					data-studio-tip=""><ArrowLeft aria-hidden="true" /></a
				>
			{/if}
			<div>
				<h1>PURE3D <span>{viewer ? 'Viewer' : 'Studio'}</span></h1>
				{#if editionContext}
					<p class="studio-subtitle" title={editionContext.title}>
						{editionContext.isPublished ? 'Published copy' : 'Edition copy'} · {editionContext.title}
					</p>
				{:else}
					<p class="studio-subtitle" title={doc.title}>
						{publishedAddress ? 'Public copy' : 'Local'} · {doc.title}
					</p>
				{/if}
			</div>
			{#if !viewer}
				<button
					type="button"
					class="studio-button command-launcher"
					disabled={!ready}
					aria-label="Search commands and steps"
					aria-keyshortcuts="Control+K Meta+K"
					aria-haspopup="dialog"
					data-studio-tip="Search commands and steps · Ctrl / ⌘ K"
					onclick={showCommands}><MagnifyingGlass aria-hidden="true" /></button
				>
			{/if}
			{#if editionContext || publishedAddress}
				<button
					type="button"
					class="studio-button"
					onclick={() => editionSources?.show()}
					aria-label="Import report"
					data-studio-tip="Review the Voyager source and import limits"
				>
					<Article aria-hidden="true" /><span class="hidden xl:inline">Import report</span>
				</button>
			{:else if !standalone}
				<button
					type="button"
					class="studio-button"
					disabled={publicBusy}
					onclick={() => publicDialog?.show()}
					aria-label="Open edition"
					data-studio-tip="Open a local copy of a published Voyager edition"
				>
					<FolderOpen aria-hidden="true" /><span class="hidden xl:inline"
						>{publicBusy ? 'Opening…' : 'Open edition'}</span
					>
				</button>
			{/if}
		</div>
		{#if !viewer}
			<nav aria-label="Studio workspaces" class="studio-switch">
				<button
					class="studio-button"
					aria-pressed={mode === 'setup'}
					data-studio-tip="Arrange models, lighting and the starting view"
					onclick={() => switchMode('setup')}
				>
					<Cube aria-hidden="true" /> <span>Scene setup</span>
				</button>
				<button
					class="studio-button"
					aria-pressed={mode === 'timeline'}
					onclick={showTour}
					data-studio-tip="Edit steps, stories and timing"
				>
					<FilmStrip aria-hidden="true" /> <span>Tour</span>
				</button>
				<button
					class="studio-button"
					aria-pressed={mode === 'reader'}
					data-studio-tip="Preview the current tour as a reader"
					onclick={() => switchMode('reader')}
				>
					<BookOpen aria-hidden="true" /> <span>Read tour</span>
				</button>
			</nav>
		{/if}
		{#if standalone}
			<StandaloneFiles
				bind:this={standaloneFiles}
				{viewer}
				{dirty}
				{pending}
				onreview={reviewPending}
				{registerFile}
				ready={ready && !localBusy}
				onopen={openProject}
				onsave={openDrafts}
				onsnapshot={() => {
					if (reviewPending()) return;
					finishField();
					return archive;
				}}
			/>
		{:else}
			{@render platformActions()}
		{/if}
	</header>
	{#snippet platformActions()}
		<div class="studio-actions studio-top-actions">
			{#if pending}
				<button
					type="button"
					class="draft-marker changed"
					onclick={reviewPending}
					data-studio-tip={`Open ${pending} to apply edits before saving or exporting`}
				>
					<Circle aria-hidden="true" /> Review {pending}
				</button>
			{:else}
				<span class="draft-marker" class:changed={dirty || (corrupt && !savedTo)} role="status">
					{#if savedTo && !dirty && !saving}<CheckCircle aria-hidden="true" />
					{:else}<Circle aria-hidden="true" />{/if}
					{draftState}
				</span>
			{/if}
			<details class="studio-file" bind:this={filePane}>
				<summary class="studio-button">File <CaretDown aria-hidden="true" /></summary>
				<div class="studio-menu">
					<p class="studio-hint">
						{editionContext
							? 'Platform revisions are private to your account. The browser draft is separate. Neither changes Voyager or publishes the edition.'
							: 'One draft in this browser. Export JSON to keep another copy without the model files.'}
					</p>
					{#if editionContext}
						<button
							type="button"
							class="studio-button"
							disabled={saving || !ready}
							onclick={() => {
								closeFile();
								openDrafts();
							}}
						>
							<FloppyDisk aria-hidden="true" /> Platform drafts and history
						</button>
						<button
							type="button"
							class="studio-button"
							disabled={saving || !ready}
							onclick={() => {
								closeFile();
								void save();
							}}
						>
							<FloppyDisk aria-hidden="true" /> Save in this browser
						</button>
					{/if}
					<button
						type="button"
						class="studio-button"
						onclick={() => {
							closeFile();
							createTour();
						}}
					>
						<Plus aria-hidden="true" /> Create tour
					</button>
					{#if editionContext || publishedAddress || archive.svxInfo}
						<button
							class="studio-button"
							onclick={() => {
								closeFile();
								editionSources?.show();
							}}
						>
							<Article aria-hidden="true" /> Import report
						</button>
					{/if}
					{#if editionContext}
						<button
							class="studio-button"
							onclick={() => {
								closeFile();
								askReplace(
									'Open the original edition scene?',
									'This replaces the open scene with a copy of the edition as it was when Studio opened. Saved drafts stay unchanged.',
									() => {
										if (!editionContext) return;
										useArchive(editionContext.initial);
										status = 'Source copy opened. No saved drafts were changed.';
									}
								);
							}}><Cube aria-hidden="true" /> Open original edition scene</button
						>
					{/if}
					{#if !editionContext}<button
							class="studio-button"
							onclick={() => {
								closeFile();
								openNew('blank');
							}}><Cube aria-hidden="true" /> New scene</button
						>
						<button
							class="studio-button"
							onclick={() => {
								closeFile();
								openNew('showcase');
							}}><FilmStrip aria-hidden="true" /> Open partner showcase</button
						>
						<button
							class="studio-button"
							onclick={() => {
								closeFile();
								openNew('tutorial');
							}}><BookOpen aria-hidden="true" /> Open worked tutorial</button
						>{/if}
					{#if !editionContext}
						<button
							class="studio-button"
							disabled={publicBusy}
							onclick={() => {
								closeFile();
								publicDialog?.show();
							}}
						>
							<FolderOpen aria-hidden="true" /> Open published Voyager SVX
						</button>
					{/if}
					<hr />
					<button
						class="studio-button"
						onclick={() => {
							closeFile();
							void reopen();
						}}><FolderOpen aria-hidden="true" /> Reopen browser draft</button
					>
					<button
						class="studio-button"
						onclick={() => {
							closeFile();
							void exportScene();
						}}><DownloadSimple aria-hidden="true" /> Export scene JSON</button
					>
					<label class="studio-button studio-import"
						><UploadSimple aria-hidden="true" /> Import scene JSON<input
							type="file"
							accept=".json,application/json"
							class="sr-only"
							onchange={(event) => {
								closeFile();
								void importArchive(event.currentTarget);
							}}
						/></label
					>
					<hr />
					<button type="button" class="studio-button" onclick={resetPanelSizes}>
						<Layout aria-hidden="true" /> Reset panel sizes
					</button>
					{#if !editionContext && onlegacy}
						<button
							class="studio-button"
							onclick={() => {
								closeFile();
								if (!reviewPending()) onlegacy?.();
							}}>Original editor, World and Voyager</button
						>{/if}
				</div>
			</details>
			<button
				type="button"
				class="studio-button btn-primary"
				aria-keyshortcuts="Control+S Meta+S"
				data-studio-tip={editionContext
					? 'Save a private platform revision or open history · Ctrl / ⌘ S'
					: 'Save applied edits in this browser only · Ctrl / ⌘ S'}
				disabled={saving || !ready}
				onclick={openDrafts}
				><FloppyDisk aria-hidden="true" />
				<span class="max-sm:sr-only"
					>{saving ? 'Saving…' : editionContext ? 'Platform drafts' : 'Save draft'}</span
				></button
			>
		</div>
	{/snippet}
	{#if compact.current}
		<nav class="studio-jumps" aria-label="Jump to panel">
			<button
				type="button"
				class="studio-button"
				onclick={() => jumpToPanel('studio-scene-viewport')}>Stage</button
			>
			{#if mode !== 'reader'}
				<button
					type="button"
					class="studio-button"
					onclick={() => jumpToPanel('studio-scene-outline')}>Outline</button
				>
			{/if}
			<button
				type="button"
				class="studio-button"
				onclick={() => jumpToPanel('studio-scene-sidebar')}
				>{mode === 'reader' ? 'Reader' : 'Inspector'}</button
			>
			{#if mode === 'timeline'}
				<button type="button" class="studio-button" onclick={() => jumpToPanel('timeline-editor')}
					>Timeline</button
				>
			{/if}
		</nav>
	{/if}

	{#snippet readingList()}
		{#if standalone}
			{@render reconnectModels()}
			<LocalMediaLinks media={doc.library?.media ?? []} {registry} />
		{/if}
		{#if archive.reading}
			<ReadingPicker
				choices={readingChoices}
				current={archive.reading.id}
				onselect={selectReading}
			/>
		{/if}
	{/snippet}
	{#snippet reconnectModels()}
		{#if missingFiles.length}
			<section class="studio-group">
				<h3>Reconnect local files</h3>
				<p class="studio-hint">Only the exact original file can restore each model.</p>
				{#each missingFiles as missing (missing.asset.id)}
					<button
						class="studio-button"
						title={missing.asset.id}
						disabled={localBusy}
						onclick={() => openLocal(missing.asset.id)}>Reselect {missing.label}</button
					>
				{/each}
			</section>
		{/if}
	{/snippet}
	{#if error}
		<div class="studio-banner" role="alert">
			<p>{error}</p>
			<button class="studio-button" onclick={() => (error = '')}>Dismiss</button>
		</div>
	{:else if reviewing && pending}
		<div class="studio-banner" role="alert">
			<p>Unapplied edits in {pending}. Apply or discard them before continuing.</p>
			<button class="studio-button" onclick={reviewPending}>Review</button>
			<button class="studio-button" onclick={() => (reviewing = false)}>Dismiss</button>
		</div>
	{/if}

	<div
		class="studio-workspace"
		class:reader={mode === 'reader'}
		bind:clientWidth={workspaceWidth}
		style:--outline-size={`${outlineOpen ? outlineSize : 0}px`}
		style:--side-size={`${inspectorOpen[mode] ? sideSize : 0}px`}
		style:--stage-size={`${stageSize}px`}
	>
		{#if mode !== 'reader' && !compact.current}{@render outlineDock()}{/if}
		{#snippet outlineDock()}
			<aside
				id="studio-scene-outline"
				class="studio-outline"
				aria-label={mode === 'setup' ? 'Scene outline' : 'Tour outline'}
			>
				<div class="studio-panel">
					{@render readingList()}
					<label class="studio-field"
						><span
							>{archive.reading?.kind === 'tour'
								? 'Tour title'
								: archive.reading?.kind === 'annotations' || archive.reading?.kind === 'articles'
									? 'Reading list title'
									: 'Scene title'}</span
						><input
							value={doc.title}
							maxlength="200"
							onchange={(event) => {
								const title = event.currentTarget.value.trim();
								if (!title || !change({ ...doc, title })) event.currentTarget.value = doc.title;
							}}
						/></label
					>
					{#if mode === 'timeline'}
						<div class="outline-label">
							<h2 class="overline">Tour steps</h2>
							<span>{readerStops.length} / 100</span>
						</div>
						{#if editableTour}
							<button
								type="button"
								class="studio-button btn-primary"
								disabled={!canCapture || readerStops.length >= 100}
								data-studio-tip="Capture the current view as a manual step"
								onclick={() => captureStep()}
								><Camera aria-hidden="true" /> Create step from stage</button
							>
							{#if !readerStops.length}
								<p class="studio-hint">
									Frame your first view, then capture it here. Add an article or annotation in
									Story.
								</p>
							{/if}
						{:else}
							<p class="studio-hint">
								This index follows its source. Create a tour to capture your own steps.
							</p>
							<button type="button" class="studio-button btn-primary" onclick={createTour}
								><Plus aria-hidden="true" /> Create tour</button
							>
						{/if}
						{#if readerStops.length}
							<ol class="outline-list step-list" aria-label="Tour step order">
								{#each readerStops as item, i (item.id)}
									<li>
										<button
											type="button"
											class="studio-button root-row"
											aria-current={item.id === editStop?.id ? 'step' : undefined}
											aria-pressed={item.id === editStop?.id}
											onclick={() => !reviewPending() && selectStep(item)}
										>
											<small>{String(i + 1).padStart(2, '0')}</small>
											<span>{item.label}</span>
											<small>{item.time === null ? 'Manual' : `${item.time.toFixed(1)} s`}</small>
										</button>
									</li>
								{/each}
							</ol>
						{/if}
					{/if}
					{#if mode === 'timeline'}{@render libraryLinks()}{/if}
					<div class="outline-label">
						<h2 class="overline">Scene models</h2>
						<span>{doc.instances.length} / {instanceLimit}</span>
					</div>
					<ul class="outline-list" role="list">
						{#if mode === 'setup'}
							<li>
								<button
									class="studio-button root-row"
									aria-pressed={selectedId === null}
									onclick={() => select(null)}><Sun aria-hidden="true" /> Environment</button
								>
							</li>
						{/if}
						{#each doc.instances as object (object.id)}
							{@const visible = object.baseline.visible && object.baseline.opacity > 0}
							<li class="model-row" class:current={selectedId === object.id}>
								<button
									class="studio-button root-row"
									aria-pressed={selectedId === object.id}
									onclick={() => select(object.id)}
									><Cube aria-hidden="true" /> <span>{object.label}</span></button
								>
								{#if mode === 'setup'}
									<button
										type="button"
										class="studio-button model-visibility"
										aria-label={`${visible ? 'Hide' : 'Show'} ${object.label}`}
										data-studio-tip={object.baseline.opacity === 0 ? 'Show at full opacity' : ''}
										onclick={() => toggleVisibility(object)}
									>
										{#if visible}<Eye aria-hidden="true" />{:else}<EyeSlash
												aria-hidden="true"
											/>{/if}
									</button>
								{/if}
							</li>
						{/each}
					</ul>
					<button
						class="studio-button wide"
						onclick={() => picker?.showModal()}
						disabled={doc.instances.length >= instanceLimit ||
							(editionContext && !editionContext.entries.length)}
						><Plus aria-hidden="true" /> Add model</button
					>
					{#if mode === 'setup' || editableTour}
						<button
							type="button"
							class="studio-button wide"
							onclick={createTour}
							data-studio-tip="Start a separate tour with these models and this library"
						>
							<FilmStrip aria-hidden="true" /> New separate tour
						</button>
					{/if}
					{#if mode === 'setup'}{@render libraryLinks()}{/if}
					{#if editionContext || publishedAddress || archive.svxInfo}
						<button class="studio-button wide" onclick={() => editionSources?.show()}>
							<Article aria-hidden="true" /> Import report
						</button>
					{/if}
					{#if !standalone}{@render reconnectModels()}{/if}
					{#each failedModels as item (item.id)}
						{@const assetId = selectedContent[item.id]?.assetId ?? item.asset.id}
						<p class="studio-error">{item.label}: {resolveErrors[assetId]}</p>
						<button class="studio-button" onclick={() => void resolveAsset(assetId, true)}
							>Retry {item.label}</button
						>
					{/each}
					{#if archive.sourceMedia.length}
						<button
							class="studio-button"
							onclick={() =>
								document.querySelector<HTMLDialogElement>('#original-edition-media')?.showModal()}
							>Original media ({archive.sourceMedia.length})</button
						>
					{/if}
				</div>
			</aside>
			<StudioSplitter
				class="outline-split"
				label="Resize scene outline"
				controls="studio-scene-outline"
				axis={compact.current ? 'y' : 'x'}
				value={outlineSize}
				min={outlineMin}
				max={Math.max(outlineMin, outlineMax)}
				onresize={outlinePane.resize}
			/>
		{/snippet}

		{#snippet libraryLinks()}
			<div class="outline-label">
				<h2 class="overline">Story library</h2>
			</div>
			<ul class="outline-list" role="list">
				{#each libraryViews as view (view.key)}
					<li>
						<button
							type="button"
							class="studio-button root-row"
							data-studio-tip={`Edit ${view.name.toLowerCase()} in the tour`}
							onclick={() => openLibrary(view.name)}
						>
							<view.icon aria-hidden="true" />
							{view.name}<small>{doc.library?.[view.key].length ?? 0}</small>
						</button>
					</li>
				{/each}
			</ul>
		{/snippet}

		<section
			id="studio-scene-viewport"
			class="studio-viewport"
			aria-label="3D stage"
			ondragover={stageDrop}
			ondrop={stageDrop}
			ondragleave={(event) => {
				if (
					!(event.relatedTarget instanceof Node) ||
					!event.currentTarget.contains(event.relatedTarget)
				)
					dropping = false;
			}}
		>
			<header class="stage-head">
				<div>
					<span class="overline"
						>{mapVisible ? 'Map view' : presentation ? 'Tour stage · 16:9' : 'Object stage'}</span
					>
					<p>
						{stageFocused && presentation && visibleStop
							? visibleStop.label
							: mode === 'setup'
								? (instance?.label ?? 'Environment')
								: anchorTools
									? 'Anchor editing'
									: 'Reader composition'}
					</p>
				</div>
				<div class="studio-actions">
					{#if mode === 'reader' && !mapVisible}
						{#if doc.sourceActions?.some((action) => infos[action.instanceId] && !infos[action.instanceId]?.clips.some(({ name }) => name === action.clip))}
							<p class="studio-hint" role="status">
								A named source animation is not in the loaded model.
							</p>
						{/if}
						<SvxReaderChrome presentation={frame.presentation ?? doc.presentation}>
							{#snippet logo()}<span class="overline">PURE3D</span>{/snippet}
							{#snippet menu()}
								<button
									type="button"
									class="studio-button"
									onclick={restoreTourView}
									aria-label="Restore tour view"
									data-studio-tip=""
									><Camera aria-hidden="true" /><span data-studio-tip-caption
										>Restore tour view</span
									></button
								>
							{/snippet}
							{#snippet tools()}
								<button
									type="button"
									class="studio-button"
									onclick={() => stage?.frameScene()}
									disabled={!Object.values(infos).some(Boolean)}
									aria-label="Frame all"
									data-studio-tip=""
									><CornersOut aria-hidden="true" /><span data-studio-tip-caption>Frame all</span
									></button
								>
							{/snippet}
						</SvxReaderChrome>
					{:else if !mapVisible}
						{#if inspectionOpen}
							<button
								type="button"
								class="studio-button"
								aria-pressed={editAnchors}
								aria-label="Edit anchors"
								data-studio-tip=""
								disabled={!!surfacePick}
								onclick={() => (editAnchors = !editAnchors)}
								><Crosshair aria-hidden="true" /><span data-studio-tip-caption>Edit anchors</span
								></button
							>
						{/if}
						{#if presentation}
							<button
								type="button"
								class="studio-button"
								onclick={restoreTourView}
								aria-label="Restore tour view"
								data-studio-tip=""
								><Camera aria-hidden="true" /><span data-studio-tip-caption>Restore tour view</span
								></button
							>
						{/if}
						<button
							class="studio-button"
							onclick={() => stage?.frameScene()}
							disabled={!Object.values(infos).some(Boolean)}
							aria-label="Frame all"
							data-studio-tip=""
							><CornersOut aria-hidden="true" /><span data-studio-tip-caption>Frame all</span
							></button
						>
						{#if mode === 'setup'}
							<button
								class="studio-button"
								aria-label="Frame selected"
								data-studio-tip=""
								onclick={() => stage?.frameSelection()}
								disabled={!instance ||
									!infos[instance.id] ||
									!stageFrame.instances.some(
										(item) => item.id === selectedId && item.visible && item.opacity > 0
									)}
								><Crosshair aria-hidden="true" /><span data-studio-tip-caption>Frame selected</span
								></button
							>
						{/if}
					{/if}
					{#if mapAsset}
						<button
							type="button"
							bind:this={mapButton}
							class="studio-button stage-map-toggle"
							aria-label="3D map"
							data-studio-tip={mapPanel === 'open'
								? 'Return to the 3D stage'
								: 'Compare with the modern map'}
							aria-pressed={mapPanel === 'open'}
							onclick={toggleMap}><MapPin aria-hidden="true" /><span>3D map</span></button
						>
					{/if}
					{#if !stageFocused}
						<div class="panel-toggles" role="group" aria-label="Workspace panels">
							{#snippet panelToggle(name: string, id: string, open: boolean, toggle: () => void)}
								{@const label = `${open ? 'Hide' : 'Show'} ${name}`}
								<button
									type="button"
									class="studio-button"
									aria-label={label}
									aria-expanded={open}
									aria-controls={id}
									data-studio-tip={label}
									onclick={toggle}><SidebarSimple aria-hidden="true" /></button
								>
							{/snippet}
							{#if mode !== 'reader'}
								{@render panelToggle(
									'outline',
									'studio-scene-outline',
									outlineOpen,
									() => (outlineOpen = !outlineOpen)
								)}
							{/if}
							{#if mode === 'timeline'}
								{@render panelToggle(
									'timeline',
									'timeline-editor',
									timelineOpen,
									() => (timelineOpen = !timelineOpen)
								)}
							{/if}
							{@render panelToggle(
								mode === 'reader' ? 'reading panel' : 'inspector',
								'studio-scene-sidebar',
								inspectorOpen[mode],
								() => (inspectorOpen[mode] = !inspectorOpen[mode])
							)}
						</div>
					{/if}
					{#if stageFocused || doc.instances.length}
						<button
							bind:this={focusButton}
							type="button"
							class="studio-button stage-focus-toggle"
							aria-label={focusLabel}
							aria-pressed={stageFocused}
							aria-keyshortcuts={stageFocused ? 'Escape' : undefined}
							data-studio-tip={stageFocused ? undefined : 'Focus stage · Hide surrounding panels'}
							onclick={toggleStageFocus}
						>
							{#if stageFocused}<ArrowsInSimple aria-hidden="true" /> <span>Exit focus</span>
							{:else}<ArrowsOutSimple aria-hidden="true" />{/if}
						</button>
					{/if}
				</div>
			</header>
			{#snippet sunClock(onMap: boolean)}
				{#if showSunClock && stageFrame.sunDirection && stageFrame.sunTimeUTC !== undefined}
					<TourSunClock
						instant={stageFrame.sunTimeUTC}
						elevation={stageFrame.sunDirection[1]}
						{onMap}
						preview={lightMinute !== undefined}
						onpause={() => (playing = false)}
						onscrub={scrubLight}
						onreset={() => (lightMinute = undefined)}
					/>
				{/if}
			{/snippet}
			<div class="stage-space">
				{#if active}
					{#key stageRevision}
						{#snippet readingOverlay(
							storyPins: readonly StageProjectedMarker[],
							annotationPins: readonly StageProjectedMarker[]
						)}
							{#if flight && stageFrame.camera && (reducedMotion.current ? flight.progress < 0.7 : flight.opacity > 0) && !mapVisible}
								<DublinFlyIn
									map={flight.map}
									view={stageFrame.camera}
									opacity={reducedMotion.current ? 1 : flight.opacity}
								/>
							{/if}
							{#if !mapVisible}{@render sunClock(false)}{/if}
							{#key frame.activeStopId}
								<TourLibraryReader
									library={presentationLibrary}
									{frame}
									{storyPins}
									{annotationPins}
									{registry}
									activeTags={visibleTagOverride}
									modelTags={labelTags}
									ontagschange={(tags) => {
										if (!glide) readerTags = { stopId: readStop?.id ?? null, tags };
									}}
									resolveSourceMedia={editionContext?.resolveSourceMedia ??
										(archive.publishedSvx ? resolvePublicMedia : undefined)}
									canOpenAnnotationView={(viewId, id) => !!annotationCamera(viewId, id)}
									onannotationview={(viewId, id) => {
										const destination = annotationCamera(viewId, id);
										if (!destination) return;
										const from = stageFrame.camera;
										glide = undefined;
										stageClock = performance.now();
										annotationView = {
											...destination,
											from,
											start: stageClock,
											transition: matchMedia('(prefers-reduced-motion: reduce)').matches
												? undefined
												: destination.transition
										};
										void tick().then(() => stage?.restoreCamera());
									}}
									{playing}
									reset={readingRevision}
									manualTime={manualStopId ? manualTime : undefined}
									oninspect={() => (playing = false)}
								/>
							{/key}
						{/snippet}
						<SceneStage
							bind:this={stage}
							{assets}
							frame={stageFrame}
							showSunGuides={flight
								? false
								: mode === 'reader'
									? stageFrame.environment.sun?.showInReader === true
									: stageFrame.environment.sun?.showPath === true}
							sunExposure={mode === 'setup' ? sunExposure : undefined}
							onsungeometrychange={() => {
								sunExposure = undefined;
								sunGeometryRevision++;
							}}
							allowAutoOrbit={mode === 'setup'}
							{presentation}
							overlay={presentation && !anchorTools ? readingOverlay : undefined}
							selectedId={!presentation || anchorTools ? selectedId : null}
							tool={mode === 'setup' ? tool : 'navigate'}
							readonly={presentation && !anchorTools}
							{surfacePick}
							{tapeStart}
							{markers}
							onsurfacepick={receiveSurfaceHit}
							onsurfacecancel={cancelSurfacePick}
							onmarkerselect={(id) => {
								if (anchorTools) {
									openPanel('story');
									void tick().then(() => libraryEditor?.openAnnotation(id));
								}
							}}
							onselect={(id) => {
								if (mode === 'setup') select(id);
							}}
							ontransform={transform}
							onasset={reportAsset}
							oncamera={(camera) => audio?.pose(camera)}
							onmeasure={(result) => {
								if (mode !== 'setup' || result.id !== selectedId) return;
								stageFocused = false;
								inspectorOpen.setup = true;
								measurement = result;
								tool = 'select';
								status = 'Two points picked. Enter their known distance and confirm calibration.';
							}}
						/>
					{/key}
				{/if}
				{#if active && tourMap && mapAsset && mapPanel !== 'closed'}
					{#key tourMap.modelOrigin ? tourMap.instanceId : readStop?.id}
						<TourMapStage
							placement={tourMap}
							asset={mapAsset}
							hidden={mapPanel === 'hidden'}
							onclose={toggleMap}
							frame={stageFrame}
							bind:consent={mapConsent}
						/>
					{/key}
				{/if}
				{#if mapVisible}{@render sunClock(true)}{/if}
				{#if pickingTape}<p class="measure-prompt">
						{tapeStart
							? 'Pick the second point on the same model.'
							: 'Pick the first point on the model.'}
						<button type="button" class="studio-button" onclick={cancelSurfacePick}>Cancel</button>
					</p>{/if}
				{#if dropping}
					<div class="stage-empty drop-target">
						<FolderOpen aria-hidden="true" />
						<h2>Drop to open a project</h2>
						<p>One GLB or Studio JSON file</p>
					</div>
				{:else if !doc.instances.length}
					<div class="stage-empty" class:local-start={!!standalone}>
						<Cube aria-hidden="true" />
						<h2>
							{standalone
								? viewer
									? 'Open a scene or tour'
									: 'Start a local project'
								: editionContext && !editionContext.entries.length
									? 'No supported edition model'
									: 'Add your first model'}
						</h2>
						{#if standalone}
							<p>Drop a GLB or Studio JSON here, or choose a file.</p>
							<button
								class="studio-button btn-primary"
								disabled={!ready || localBusy}
								onclick={() => standaloneFiles?.show()}
							>
								<FolderOpen aria-hidden="true" /> Open files
							</button>
							<p class="studio-hint">Local files only · IIIF manifests via Files</p>
						{:else if editionContext && !editionContext.entries.length}
							<p>
								Studio supports self-contained GLB files and compatible Gaussian PLY files. Voyager
								can still use the original scene.
							</p>
							<button class="studio-button" onclick={onmodels}>Return to edition model files</button
							>
						{:else}
							<p>
								{editionContext
									? 'Choose a model from this edition.'
									: 'Choose an existing asset or open a self-contained file from this device.'}
							</p>
						{/if}
						{#if !standalone && mode !== 'reader' && (!editionContext || editionContext.entries.length)}<button
								class="studio-button btn-primary"
								onclick={() => picker?.showModal()}><Plus aria-hidden="true" /> Add model</button
							>{/if}
					</div>
				{:else if standalone && missingFiles.length && !Object.values(assets).some(Boolean)}
					<div class="stage-empty">
						<h2>Reconnect the original models</h2>
						<p>Studio JSON stores file references, not model data.</p>
						<button
							class="studio-button btn-primary"
							disabled={localBusy}
							onclick={() => openLocal(missingFiles[0].asset.id)}
							>{localBusy ? 'Checking original…' : `Reselect ${missingFiles[0].label}`}</button
						>
					</div>
				{:else if !Object.values(assets).some(Boolean) && !missingFiles.length}
					<div class="stage-empty">
						<p>
							{failedModels.length ? 'No model could be resolved.' : 'Resolving scene assets…'}
						</p>
						{#if editionContext && failedModels.length}
							<button class="studio-button" onclick={onmodels}>Return to edition model files</button
							>
						{/if}
					</div>
				{/if}
				{#if mode === 'setup' && doc.instances.length}
					<div class="stage-tools" role="group" aria-label="Stage tools">
						{#each tools as item (item.id)}
							<button
								class="studio-button"
								aria-label={item.label}
								data-studio-tip=""
								aria-pressed={tool === item.id}
								disabled={['move', 'rotate', 'scale'].includes(item.id) && !instance}
								onclick={() => {
									tool = item.id;
									measurement = null;
								}}
								><item.icon aria-hidden="true" /><span data-studio-tip-caption>{item.label}</span
								></button
							>
						{/each}
					</div>
					{#if tool === 'calibrate'}<p class="measure-prompt">
							Pick two points on {instance?.label}. Orbit first if you need a clearer angle.
						</p>{/if}
				{/if}
			</div>
			<footer class="stage-foot">
				{#each previewNotes as note (note)}
					<p class="studio-hint" role="status">{note}</p>
				{/each}
				{#if failedModels.length}
					{@const item = failedModels[0]}
					{@const assetId = selectedContent[item.id]?.assetId ?? item.asset.id}
					<p class="studio-error text-xs" role="status">
						{item.label}: {resolveErrors[assetId]}
						<button class="underline" onclick={() => void resolveAsset(assetId, true)}>Retry</button
						>
					</p>
				{/if}
				{#if mode === 'setup'}
					{#if standalone && !readerStops.length && canCapture}
						<button
							class="studio-button btn-primary"
							onclick={showTour}
							data-studio-tip="Open Tour to capture views and add stories"
						>
							<FilmStrip aria-hidden="true" /> Start tour
						</button>
					{:else}
						<p class="studio-hint">Stage in metres · Y up</p>
					{/if}
					<button
						class="studio-button"
						onclick={() => captureCamera()}
						disabled={!Object.values(infos).some(Boolean)}
						><Camera aria-hidden="true" /> Use as starting view</button
					>
				{:else if stagePlayback && !anchorTools && hasPlayback}
					{#if readStop}
						<p class="studio-hint">
							Step {readerStops.indexOf(readStop) + 1} of {readerStops.length}
						</p>
					{/if}
					{@render transport()}
					{#if stageFrame.sunDirection && stageFrame.sunTimeUTC !== undefined}
						<p class="studio-hint studio-glyph-label">
							<Sun aria-hidden="true" />
							{labelSunTime(stageFrame.sunTimeUTC)}
						</p>
					{/if}
					{#if canReadMedia}
						<button class="studio-button" onclick={toggleAudio}>{@render audioToggleLabel()}</button
						>
					{/if}
				{:else}
					<p class="studio-hint">
						{manualStopId
							? 'Manual stop · no authored duration'
							: `${clock(time)} / ${clock(doc.duration)}`}
					</p>
					{#if stageFrame.sunDirection && stageFrame.sunTimeUTC !== undefined}
						<p class="studio-hint studio-glyph-label">
							<Sun aria-hidden="true" />
							{labelSunTime(stageFrame.sunTimeUTC)}
						</p>
					{/if}
					{#if !mapVisible && !failedModels.length && !previewNotes.length}
						<p class="studio-hint stage-guidance">
							Orbit to explore · Restore for the authored view
						</p>
					{/if}
					{#if mode === 'timeline' && canReadMedia}<button
							class="studio-button"
							aria-pressed={audioEnabled}
							onclick={toggleAudio}>{@render audioToggleLabel()}</button
						>{/if}
				{/if}
			</footer>
		</section>

		{#if compact.current}
			<StudioSplitter
				class="stage-split"
				label="Resize 3D stage"
				controls="studio-scene-viewport"
				axis="y"
				value={stageSize}
				min={288}
				max={stackMax}
				onresize={stageHeight.resize}
			/>
			{#if mode !== 'reader'}{@render outlineDock()}{/if}
		{:else}
			{@render sideSplitter()}
		{/if}
		<aside
			id="studio-scene-sidebar"
			bind:this={inspector}
			class="studio-inspector"
			aria-label={mode === 'setup'
				? 'Scene inspector'
				: mode === 'reader'
					? 'Tour reading panel'
					: 'Tour controls'}
		>
			{#if mode === 'setup'}
				{#if instance}
					{#key instance.id}
						<SceneSetupInspector
							{instance}
							info={infos[instance.id]}
							{measurement}
							measuring={tool === 'calibrate'}
							credit={instance.asset.kind === 'catalogue'
								? catalogueAsset(instance.asset.id)?.credit
								: instance.asset.kind === 'edition'
									? 'Edition model reference. The file is not included in exported JSON.'
									: 'Local file. Not uploaded or included in exported JSON.'}
							onupdate={(patch, input) => instance && updateInstance(instance.id, patch, input)}
							onground={ground}
							ontogglevisibility={() => instance && toggleVisibility(instance)}
							onmeasure={measure}
							oncalibrate={(metresPerUnit) => {
								updateInstance(instance.id, { metresPerUnit, calibrated: true });
								status = standalone
									? 'Calibration applied. Check the fit and choose Save JSON.'
									: 'Calibration applied to this instance. Check the fit and save the draft.';
							}}
							onremove={remove}
						/>
						<ModelTagsEditor
							settings={instance.modelTags}
							onchange={(modelTags) => instance && updateInstance(instance.id, { modelTags })}
						/>
					{/key}
				{:else}
					{#key `${stageRevision}:${archive.reading?.id ?? ''}`}
						<SceneEnvironmentInspector
							bind:this={environmentEditor}
							standalone={!!standalone}
							environment={doc.environment}
							onsetnorth={() => {
								const view = stage?.captureCamera();
								const north = view && northFromView(view);
								if (north == null) {
									status = 'The stage needs a view before you can set scene north.';
									return;
								}
								change({ ...doc, environment: { ...doc.environment, north } });
							}}
							onpreviewlocation={(location) => (locationPreview = location)}
							onpreviewsun={(sun) => (sunPreview = sun)}
							onupdate={(patch, input) =>
								change({ ...doc, environment: { ...doc.environment, ...patch } }, input)}
						>
							{#snippet exposure(date, location)}
								<SceneSunExposure
									{date}
									{location}
									north={doc.environment.north}
									revision={sunGeometryRevision}
									getTriangles={() => {
										if (!stage) throw new Error('The 3D stage is not ready for sunlight analysis.');
										return stage.sunExposureGeometry();
									}}
									onresult={(result) => (sunExposure = result)}
								/>
							{/snippet}
							{#snippet renderPanel()}<SceneVisualInspector
									allowIbl={!standalone}
									visual={doc.visual}
									instances={visualInstances}
									onchange={(visual) => change({ ...doc, visual })}
									onlivechange={(input, visual) => change({ ...doc, visual }, input)}
								/>
							{/snippet}
							{#snippet readerPanel()}<SvxPresentationInspector
									presentation={doc.presentation}
									onupdate={(presentation) => change({ ...doc, presentation })}
								/>{/snippet}
						</SceneEnvironmentInspector>
					{/key}
				{/if}
				{#if assetCatalogue?.size}
					<SvxAssetInspector
						catalogue={assetCatalogue}
						instanceId={selectedId ?? undefined}
						selections={doc.assetSelections}
						variantNamesByInstance={variantNames}
						onchange={(assetSelections) => change({ ...doc, assetSelections })}
					/>
				{/if}
				{#each (doc.sourceActions ?? []).filter(({ instanceId }) => instanceId === selectedId) as action (action.id)}
					{@const available = infos[action.instanceId]?.clips ?? []}
					{@const clip = available.find(({ name }) => name === action.clip)}
					<section class="studio-group">
						<h3>Opening animation</h3>
						<p class="studio-hint">
							Play once when the reader opens, if this exact model clip is available.
						</p>
						<label class="studio-field">
							<span>Animation clip</span>
							<select
								value={action.clip}
								disabled={!available.length}
								onchange={(event) => {
									const name = event.currentTarget.value;
									if (available.some((clip) => clip.name === name))
										change({
											...doc,
											sourceActions: doc.sourceActions?.map((row) =>
												row.id === action.id ? { ...row, clip: name } : row
											)
										});
								}}
							>
								{#if !clip}<option value={action.clip}>{action.clip} (not resolved)</option>{/if}
								{#each available as option (option.name)}<option value={option.name}
										>{option.name}</option
									>{/each}
							</select>
						</label>
						<button
							class="studio-button"
							disabled={!clip}
							onclick={() => clip && playOpening(action, clip.duration)}
						>
							Preview animation
						</button>
					</section>
				{/each}
			{:else if mode === 'timeline'}
				<div class="tour-panels" role="group" aria-label="Tour inspector">
					{#each tourPanels as panel (panel.id)}
						<button
							type="button"
							class="studio-button"
							aria-pressed={tourPanel === panel.id}
							data-studio-tip={panel.id === 'step'
								? 'View, timing and inspection'
								: 'Articles, annotations and media'}
							onclick={() => openPanel(panel.id)}
						>
							<panel.icon aria-hidden="true" />
							{panel.title}
						</button>
					{/each}
				</div>
			{/if}
			<div class:studio-panel={mode !== 'setup'} hidden={mode === 'setup'}>
				{#if mode === 'reader'}
					{@render readingList()}
					<header>
						<span class="overline">{viewer ? 'Tour reader' : 'Tour preview'}</span>
						<h2>{doc.title}</h2>
					</header>
					{#if readerStops.length}
						<p class="overline" aria-live="polite">
							{readStop
								? `Step ${readerStops.indexOf(readStop) + 1} of ${readerStops.length}`
								: `${readerStops.length} steps`}
						</p>
						{#if visibleStop}<h3>{visibleStop.label}</h3>{/if}
					{/if}
					{#if !viewer && !hasPlayback}
						<p class="studio-hint">
							Preview the scene here. Capture a step in Tour to guide your readers.
						</p>
						<button type="button" class="studio-button" onclick={showTour}
							><FilmStrip aria-hidden="true" /> Edit tour</button
						>
					{/if}
					{#if hasPlayback}
						{@render transport()}
					{:else if viewer && doc.instances.length}
						<p class="studio-hint">
							Orbit to explore the model. Restore the view to return to the opening angle.
						</p>
					{/if}
					{#if waitId}<p class="studio-hint">Paused at this stop. Select Next to continue.</p>
					{:else if manualStopId && readerStops.length > 1}<p class="studio-hint">
							{readStop?.id === readerStops.at(-1)?.id
								? 'End of tour. Revisit any step below.'
								: 'Read at your own pace. Select Next when you’re ready.'}
						</p>{/if}
					{#if readerStops.length}
						<details open={readerStops.length <= 8}>
							<summary class="studio-glyph-summary">
								<ListNumbers aria-hidden="true" /><span>All tour steps</span>
							</summary>
							<ol class="outline-list" aria-label="Tour step list">
								{#each readerStops as stop, i (stop.id)}
									<li>
										<button
											type="button"
											class="studio-button root-row"
											aria-current={stop.id === readStop?.id ? 'step' : undefined}
											aria-pressed={stop.id === readStop?.id}
											onclick={() => openStop(stop)}
										>
											<small>{String(i + 1).padStart(2, '0')}</small><span>{stop.label}</span>
										</button>
									</li>
								{/each}
							</ol>
						</details>
					{/if}
				{/if}
				{#if mode === 'timeline'}
					{#if tourPanel !== 'step' || !editStop}<header class="tour-context">
							<span class="overline"
								>{editStop
									? `Step ${readerStops.indexOf(editStop) + 1} of ${readerStops.length}`
									: 'Tour'}</span
							>
							<h2>{editStop?.label ?? doc.title}</h2>
						</header>{/if}
					<div hidden={tourPanel !== 'step'}>
						<TourStepEditor
							{doc}
							instances={frame.instances}
							steps={readerStops}
							step={editStop}
							{canCapture}
							onrecapture={captureStep}
							onrestore={() => stage?.restoreCamera()}
							onupdate={editStep}
							onmove={(stop, direction) =>
								edit(() => reorderTourStep(doc, stop, direction), stop.id)}
							onduplicate={(stop) => {
								const id = crypto.randomUUID();
								edit(() => duplicateTourStep(doc, stop, id), id);
							}}
							ondelete={deleteStep}
							onleaveinspect={() => {
								if (pickingTape) cancelSurfacePick();
							}}
						>
							{#snippet snapshot()}{#if editableTour}
									<details class="studio-group">
										<summary class="studio-glyph-summary">
											<Sliders aria-hidden="true" /><span>Snapshot configuration</span>
										</summary>
										<fieldset class="capture-grid">
											<legend>Groups to capture for this tour</legend>
											<p class="studio-hint">
												Capturing again changes only selected groups. Existing step settings can
												still be edited directly.
											</p>
											{#each SNAPSHOT_FEATURES as feature (feature)}
												<label class="studio-check">
													<input
														type="checkbox"
														checked={captureFeatures.includes(feature)}
														onchange={(event) => {
															const enabled = event.currentTarget.checked;
															change({
																...doc,
																captureFeatures: SNAPSHOT_FEATURES.filter((group) =>
																	group === feature ? enabled : captureFeatures.includes(group)
																)
															});
														}}
													/>
													{captureLabels[feature]}
												</label>
											{/each}
											{#if !doc.captureFeatures}
												<p class="studio-hint">Using this sequence’s original capture settings.</p>
											{/if}
										</fieldset>
									</details>
								{/if}
							{/snippet}
							{#snippet details(item, panel)}
								{#if panel === 'render'}
									<SceneVisualInspector
										allowIbl={!standalone}
										visual={mergeSequenceVisual(doc.visual, item.visual)}
										instances={visualInstances}
										onchange={(visual) =>
											change({
												...doc,
												stops: doc.stops.map((stop) =>
													stop.id === item.id
														? { ...stop, visual: diffSequenceVisual(doc.visual, visual) }
														: stop
												)
											})}
										onlivechange={(input, visual) =>
											change(
												{
													...doc,
													stops: doc.stops.map((stop) =>
														stop.id === item.id
															? { ...stop, visual: diffSequenceVisual(doc.visual, visual) }
															: stop
													)
												},
												input
											)}
									/>
									{#if assetCatalogue?.size}
										<SvxAssetInspector
											catalogue={assetCatalogue}
											instanceId={selectedId ?? undefined}
											selections={evaluateSequence({ ...doc, stops: [item] }, item.time ?? 0, {
												manualStopId: item.time === null ? item.id : undefined
											}).assetSelections}
											variantNamesByInstance={variantNames}
											onchange={(value) => editStepAssets(item.id, value)}
										/>
									{/if}
								{:else}
									<InspectionInspector
										stopId={item.id}
										instances={doc.instances.map(({ id, label, asset }) => ({
											id,
											label,
											kind:
												assets[id]?.kind ??
												(asset.kind === 'catalogue' ? catalogueAsset(asset.id)?.kind : undefined)
										}))}
										{selectedId}
										inspection={evaluateInspection(doc.inspection, item.id)}
										tapePicking={pickingTape}
										onchange={(next, input) => setInspection(item.id, next, input)}
										onpicktape={pickTape}
										oncapturecamera={() => stage?.captureCamera() ?? null}
										onrestorecamera={() => stage?.restoreCamera()}
									/>
								{/if}
							{/snippet}
						</TourStepEditor>
					</div>
					{#if tourPanel === 'story' && playing}
						<button class="studio-button" onclick={() => (playing = false)}
							><Pause aria-hidden="true" /> Pause to edit the story</button
						>
					{/if}
				{/if}
				{#if !viewer}
					<div hidden={!libraryOpen}>
						{#if pendingStory}
							<p class="studio-hint story-pending">
								Choose Apply in {pendingStory} before saving or exporting.
							</p>
						{/if}
						{#key `${stageRevision}:${historyRevision}:${archive.reading?.id ?? ''}`}
							{@const session = {}}
							<TourLibraryEditor
								bind:this={libraryEditor}
								{session}
								onpending={(view) => (pendingStory = view)}
								{selectedId}
								resolveSourceMedia={editionContext?.resolveSourceMedia ??
									(archive.publishedSvx ? resolvePublicMedia : undefined)}
								library={doc.library}
								stopId={editStop?.id}
								instances={doc.instances}
								modelTags={labelTags}
								{registry}
								onchange={(library) => change({ ...doc, library })}
								onpreview={(annotation) => (annotationPreview = annotation)}
								onpick={(request) => {
									if (request) {
										if (request.instanceId && assets[request.instanceId]?.kind !== 'mesh') {
											error =
												'Surface annotations need a loaded mesh. Gaussian splats have no pickable mesh surface.';
											void tick().then(() => libraryEditor?.cancelPick());
											return;
										}
										pickingTape = false;
										tapeStart = undefined;
									}
									if (!pickingTape) surfacePick = request;
								}}
							/>
						{/key}
					</div>
				{/if}
				{#if canReadMedia && (mode === 'reader' || (mode === 'timeline' && (frame.activeAudio.length || frame.soundtrack || audioError)))}
					<section class="studio-group">
						<h3 class="studio-glyph-title"><Speaker aria-hidden="true" /> Sound and captions</h3>
						{#if mode === 'reader'}<button
								class="studio-button"
								aria-pressed={audioEnabled}
								onclick={toggleAudio}>{@render audioToggleLabel()}</button
							>{/if}
						<label class="studio-check"
							><input type="checkbox" bind:checked={captions} /> Show captions</label
						>
						<p class="studio-hint">
							Enabling audio allows playback to connect to the recording hosts. Captions are
							available without audio.
						</p>
						{#if audioError}<p class="studio-error" role="status">{audioError}</p>{/if}
						{#if active && audioEnabled && manualSoundtrack}
							{#key `${stageRevision}:${manualStopId}:${manualSoundtrack.url}`}
								<audio
									bind:this={manualPlayer}
									aria-label="Scene soundtrack"
									class="w-full min-w-0"
									controls
									preload="none"
									src={manualSoundtrack.url}
									volume={manualSoundtrack.volume}
									loop={manualSoundtrack.loop}
									onerror={() =>
										(audioError =
											'The soundtrack could not load. You can still read its transcript.')}
									{@attach (player) => () => {
										player.pause();
										player.removeAttribute('src');
										player.load();
									}}
								></audio>
							{/key}
						{/if}
						{#if captions}
							{#each frame.activeAudio as cue (cue.id)}
								<figure class="captions">
									<figcaption>
										{cue.mode === 'spatial' ? 'Positional sound' : 'Narration'}{cue.credit
											? ` · ${cue.credit}`
											: ''}
									</figcaption>
									<p>{cue.transcript}</p>
								</figure>
							{/each}
							{#if frame.soundtrack}<figure class="captions">
									<figcaption>
										Soundtrack{frame.soundtrack.credit ? ` · ${frame.soundtrack.credit}` : ''}
									</figcaption>
									<p>{frame.soundtrack.transcript}</p>
								</figure>{/if}
						{/if}
					</section>
				{/if}
			</div>
		</aside>
		{#if compact.current}{@render sideSplitter()}{/if}
	</div>

	{#snippet transport()}
		{#if !manualStopId || readerStops.length > 1 || manualEnd(manualStopId) > 0}
			<div class="studio-actions tour-transport">
				{#if readerStops.length > 1}
					<button
						class="studio-button"
						aria-label="Previous"
						data-studio-tip="Previous step"
						disabled={!readStop || readerStops.indexOf(readStop) < 1}
						onclick={() => navigateReader(-1)}
						><CaretLeft aria-hidden="true" />
						<span>Previous</span></button
					>
				{/if}
				{#if !waitId && (!manualStopId || manualEnd(manualStopId) > 0)}
					{@const action = playing
						? 'Pause'
						: !manualStopId && time >= doc.duration
							? 'Replay'
							: 'Play'}
					{@const detail = playing ? '' : manualStopId ? ' this stop' : ' tour'}
					<button
						class="studio-button play-action"
						aria-label={action + detail}
						onclick={togglePlay}
					>
						{#if playing}<Pause aria-hidden="true" />{:else}<Play aria-hidden="true" />{/if}
						<span>{action}<span class="action-detail">{detail}</span></span>
					</button>
				{/if}
				{#if readerStops.length > 1 || waitId}
					<button
						class="studio-button btn-primary"
						aria-label="Next"
						data-studio-tip="Next step"
						disabled={waitId
							? time >= doc.duration && !readerStops.some((stop) => stop.time === null)
							: !readerStops.length || readStop?.id === readerStops.at(-1)?.id}
						onclick={() => navigateReader(1)}
						><span>Next</span> <CaretRight aria-hidden="true" /></button
					>
				{/if}
			</div>
		{/if}
	{/snippet}

	{#snippet audioToggleLabel()}
		{#if audioEnabled}<SpeakerSlash aria-hidden="true" />{:else}<Speaker aria-hidden="true" />{/if}
		{audioEnabled ? 'Mute audio' : 'Enable audio'}
	{/snippet}

	{#snippet sideSplitter()}
		<StudioSplitter
			class="side-split"
			label={`Resize ${sideLabel.toLowerCase()}`}
			controls="studio-scene-sidebar"
			axis={compact.current ? 'y' : 'x'}
			reverse={!compact.current}
			value={sideSize}
			min={sideMin}
			max={Math.max(sideMin, sideMax)}
			onresize={sidePane.resize}
		/>
	{/snippet}

	{#if mode === 'timeline'}
		<div class="studio-timeline">
			{#key stageRevision}
				<TimelineEditor
					bind:this={timelineEditor}
					standalone={!!standalone}
					layoutPanes={timelinePanes}
					{doc}
					committed={archive.sequence}
					{time}
					{playing}
					waiting={!!waitId}
					selectedInstanceId={selectedId}
					onchange={change}
					onfinishpreview={finishField}
					onseek={(seconds) => {
						if (pendingTimeline && reviewPending()) return;
						editStopId = null;
						seek(seconds);
					}}
					ontoggleplay={togglePlay}
					oncapturecamera={captureCamera}
					onselectinstance={select}
					onselectstep={(step) => {
						if (!reviewPending()) selectStep(step);
					}}
					onpreview={() => switchMode('reader')}
					onopenpanel={openPanel}
					animationClips={clips}
					{manualStopId}
					{manualTime}
					onmanualseek={(id, seconds) => {
						if (pendingTimeline && reviewPending()) return;
						editStopId = null;
						seekManual(id, seconds);
					}}
				/>
			{/key}
		</div>
	{/if}

	<footer class="studio-status">
		{#if !viewer}
			<div class="studio-actions">
				<button
					class="studio-button"
					aria-label="Undo scene change"
					aria-keyshortcuts="Control+Z Meta+Z"
					data-studio-tip="Undo · Ctrl / ⌘ Z"
					disabled={!past.length && !fieldPreview}
					onclick={() => undo()}><ArrowBendUpLeft aria-hidden="true" /></button
				>
				<button
					class="studio-button"
					aria-label="Redo scene change"
					aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
					data-studio-tip="Redo · Ctrl / ⌘ Shift Z"
					disabled={!future.length || !!fieldPreview}
					onclick={() => undo(true)}><ArrowBendUpRight aria-hidden="true" /></button
				>
			</div>
		{/if}
		<p role="status">
			{pending ? `Unapplied edits in ${pending}. Apply or discard them before saving.` : status}
		</p>
		{#if !viewer}
			<button
				class="studio-button"
				onclick={() => shortcuts?.showModal()}
				aria-label="Keyboard shortcuts"
				data-studio-tip=""
				><Keyboard aria-hidden="true" /> <span data-studio-tip-caption>Shortcuts</span></button
			>
			{#if editionContext}
				<button class="studio-button" onclick={() => !reviewPending() && onclose?.()}
					>Close Studio</button
				>
			{:else if !standalone}
				<button class="studio-button" onclick={() => guide?.showModal()}
					><BookOpen aria-hidden="true" /> Tutorial</button
				>
			{/if}
		{/if}
	</footer>

	{#if !viewer}
		<StudioCommands bind:this={commandMenu} {commands} />
		<dialog bind:this={shortcuts} aria-labelledby="studio-shortcuts-title">
			<div class="modal-body">
				<h2 id="studio-shortcuts-title">Keyboard shortcuts</h2>
				<p class="studio-hint">Use ⌘ instead of Ctrl on a Mac. Apply story edits before saving.</p>
				<dl class="studio-shortcuts">
					<dt>Search commands and steps</dt>
					<dd><kbd>Ctrl K</kbd></dd>
					<dt>Exit stage focus</dt>
					<dd><kbd>Esc</kbd></dd>
					<dt>
						{standalone
							? 'Download Studio JSON'
							: editionContext
								? 'Open platform drafts'
								: 'Save draft in this browser'}
					</dt>
					<dd><kbd>Ctrl S</kbd></dd>
					<dt>Undo scene change</dt>
					<dd><kbd>Ctrl Z</kbd></dd>
					<dt>Redo scene change</dt>
					<dd><kbd>Ctrl Shift Z</kbd></dd>
					<dt>Orbit the focused stage</dt>
					<dd><kbd>Arrow keys</kbd></dd>
					<dt>Pan the focused stage</dt>
					<dd><kbd>Shift + arrows</kbd></dd>
					<dt>Zoom the focused stage</dt>
					<dd><kbd>+</kbd> <kbd>−</kbd></dd>
					<dt>Resize a focused panel divider</dt>
					<dd><kbd>Arrow keys</kbd></dd>
				</dl>
				<p class="studio-hint">
					For editing keys and clips, open Mouse and keyboard tips on the timeline.
				</p>
				<form method="dialog"><button class="studio-button">Close</button></form>
			</div>
		</dialog>

		<dialog bind:this={tourDialog} aria-labelledby="create-tour-title">
			<div class="modal-body">
				<h2 id="create-tour-title">Create a tour</h2>
				<p class="studio-hint">
					Start with a copy of the scene and its library, without the current list’s steps, cues or
					introduction.
				</p>
				<form
					onsubmit={(event) => {
						event.preventDefault();
						if (tourNameInput) createNamedTour(tourNameInput);
					}}
				>
					<label class="studio-field">
						<span>Tour name</span>
						<input
							type="text"
							required
							maxlength="200"
							bind:this={tourNameInput}
							bind:value={newTourName}
							oninput={(event) => event.currentTarget.setCustomValidity('')}
						/>
					</label>
					<div class="studio-actions">
						<button type="button" class="studio-button" onclick={() => tourDialog?.close()}
							>Cancel</button
						>
						<button type="submit" class="studio-button btn-primary">Create tour</button>
					</div>
				</form>
			</div>
		</dialog>
	{/if}
	{#if editionContext}
		{#await import('./platform-drafts/PlatformDrafts.svelte') then { default: DraftPanel }}
			<DraftPanel
				bind:this={platformDrafts}
				context={editionContext}
				{archive}
				{dirty}
				pending={!!pending || !!fieldPreview || saving}
				onrestore={restorePlatform}
				onsaved={savedPlatform}
			/>
		{:catch}
			<p role="alert" class="studio-error">
				Platform drafts could not load. Download Studio JSON before reloading.
			</p>
		{/await}
	{:else if !standalone}
		<PublishedSceneDialog bind:this={publicDialog} busy={publicBusy} onopen={openPublishedScene} />
	{/if}

	<input
		type="file"
		accept={LOCAL_FILE_ACCEPT}
		hidden
		bind:this={localPicker}
		onchange={(event) => void chooseLocal(event.currentTarget)}
	/>
	{#if !viewer}
		<dialog bind:this={picker} aria-labelledby="add-studio-model">
			<div class="modal-body">
				<header>
					<span class="overline">{editionContext ? 'Edition sources' : 'Source library'}</span>
					<h2 id="add-studio-model">Add model</h2>
				</header>
				<p class="studio-hint">
					Each choice adds another instance. Studio keeps references, not copies of model files.
				</p>
				<div class="catalogue">
					{#each pickerEntries as entry (entry.id)}
						<button
							class="studio-button"
							onclick={() =>
								addAsset(
									{ kind: editionContext ? 'edition' : 'catalogue', id: entry.id },
									entry.name
								)}
						>
							<Cube aria-hidden="true" /> <span>{entry.name}</span>
							<small>{entry.kind === 'mesh' ? 'Mesh' : 'Splat'}</small>
						</button>
					{/each}
				</div>
				<div class="studio-actions">
					{#if !editionContext}<button
							class="studio-button btn-primary"
							disabled={localBusy}
							onclick={() => openLocal()}
							>{localBusy ? 'Inspecting file…' : 'Open local GLB or PLY'}</button
						>{/if}
					<form method="dialog"><button class="studio-button" value="cancel">Close</button></form>
				</div>
				{#if error}<p class="studio-error" role="alert">{error}</p>{/if}
				{#if !editionContext}<p class="studio-hint">
						Up to 100 MiB per file. Local files stay on this device and must be reselected after
						reload.
					</p>{/if}
			</div>
		</dialog>
	{/if}
	{#if editionContext || publishedAddress || archive.svxInfo}
		<SourceReportDialog
			bind:this={editionSources}
			title={editionContext?.title}
			address={publishedAddress}
			report={editionContext?.report ?? publicReport}
			notes={editionContext?.notes ?? publicNotes}
			info={archive.svxInfo}
			models={sourceModels}
		/>
	{/if}
	<dialog
		bind:this={confirmation}
		aria-labelledby="studio-confirm-title"
		aria-describedby="studio-confirm-text"
		onclose={() => {
			const action = confirmation.returnValue === 'ok' ? confirmed : null;
			confirmed = null;
			confirmation.returnValue = '';
			action?.();
		}}
	>
		<div class="modal-body">
			<h2 id="studio-confirm-title">{question.split('\n')[0]}</h2>
			<p id="studio-confirm-text">{question.split('\n')[1]}</p>
			<form method="dialog" class="studio-actions">
				<button class="studio-button" value="cancel">Cancel</button>
				<button class="studio-button btn-primary" value="ok">Continue</button>
			</form>
		</div>
	</dialog>
	{#if !standalone}
		<dialog bind:this={guide} aria-labelledby="studio-tutorial-title">
			<div class="modal-body">
				<h2 id="studio-tutorial-title">Reading the Codex Cospi</h2>
				<p>
					A seven step, editable adaptation of the Voyager Story exercise. Follow the published
					manuscript from its overall shape to a fold, a side by side reading and three inspection
					views.
				</p>
				<ol class="list-decimal space-y-2 pl-5">
					<li>
						Open the worked tutorial, then choose <strong>Read tour</strong>. Play the first
						sequence and use Next at each pause; later steps advance manually.
					</li>
					<li>
						Choose <strong>Tour</strong> to change the step order, orbit and recapture a view, create
						a step from the stage, or fine-tune timing on the timeline.
					</li>
					<li>
						Use the shared library to connect articles, attach your own accessible media and place
						annotations. Use the inspection controls for material, slice and tape.
					</li>
					<li>
						Save a local draft or export JSON from File. Neither action publishes or bundles models
						or local media.
					</li>
				</ol>
				<p class="studio-hint">
					Adapted to the Codex Cospi by Alice Bordignon and Davide Domenici, University of Bologna.
					The Northumberland Road tutorial packet is not included.
				</p>
				<form method="dialog" class="studio-actions">
					<button class="studio-button" value="cancel">Close</button>
					<button
						class="studio-button btn-primary"
						type="button"
						onclick={() => {
							guide?.close();
							openNew('tutorial');
						}}>Open worked tutorial</button
					>
				</form>
			</div>
		</dialog>
	{/if}
	{#if archive.sourceMedia.length}
		<dialog id="original-edition-media" aria-labelledby="original-media-title">
			<div class="modal-body">
				<h2 id="original-media-title">Original edition media</h2>
				<p class="studio-hint">
					These original references remain associated with their articles and languages. They are
					not new timeline audio cues or transcripts.
				</p>
				<ul class="source-media">
					{#each archive.sourceMedia as media, i (media)}
						<li>
							{media.language} ·
							<a href={media.articleUrl} target="_blank" rel="noopener noreferrer"
								>Source article ↗</a
							>
							·
							<a href={media.url} target="_blank" rel="noopener noreferrer"
								>Original {media.kind} {i + 1} ↗</a
							>
						</li>
					{/each}
				</ul>
				<form method="dialog"><button class="studio-button" value="cancel">Close</button></form>
			</div>
		</dialog>
	{/if}
</div>
