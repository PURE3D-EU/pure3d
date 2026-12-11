<script lang="ts">
	import { solarPosition, worldSunDirection, type SunSettings } from '../authoring/solar';
	import { labelSunTime, sunTimeInstant } from './sun-time';
	import SceneSunExposure from './SceneSunExposure.svelte';
	import type { ExposureResult } from './sun-study/exposure';
	import { onMount, tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Cube from '~icons/ph/cube';
	import Sun from '~icons/ph/sun';
	import Plus from '~icons/ph/plus';
	import ArrowBendUpLeft from '~icons/ph/arrow-bend-up-left';
	import ArrowBendUpRight from '~icons/ph/arrow-bend-up-right';
	import Cursor from '~icons/ph/cursor';
	import ArrowsOutCardinal from '~icons/ph/arrows-out-cardinal';
	import ArrowsClockwise from '~icons/ph/arrows-clockwise';
	import ArrowsOut from '~icons/ph/arrows-out';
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
	import { publishedSvxStudio } from '../authoring/svx-public-studio';
	import { publishedStudioSource } from '../authoring/svx-import-content';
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
	import { activeSequenceStop, evaluateSequence } from './sequence-evaluate';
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
		active = true,
		legacyOpen = false,
		draftDirty = $bindable(false),
		legacyCopy,
		onlegacy,
		editionContext,
		onclose,
		onmodels
	}: {
		active?: boolean;
		legacyOpen?: boolean;
		draftDirty?: boolean;
		legacyCopy?: { tour: Tour; sourceMedia: StudioArchive['sourceMedia']; file?: File };
		onlegacy?: () => void;
		editionContext?: EditionStudioContext;
		onclose?: () => void;
		onmodels?: () => void;
	} = $props();

	type Mode = 'setup' | 'timeline' | 'reader';
	let mode = $state<Mode>(untrack(() => (editionContext ? 'setup' : 'reader')));
	const compact = new MediaQuery('(max-width: 48rem)');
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
			compact.current || workspaceWidth < 992 ? 256 : mode === 'reader' ? 368 : 320
		)
	);
	const stageSize = $derived(
		stageHeight.size(288, stackMax, Math.max(384, (innerHeight.current ?? 800) * 0.65))
	);
	const sideLabel = $derived(
		mode === 'setup' ? 'Scene properties' : mode === 'timeline' ? 'Tour controls' : 'Tour reader'
	);
	let archive = $state.raw<StudioArchive>(
		untrack(() => editionContext?.initial ?? studioArchive(validateSequence(partnerShowcase())))
	);
	let fieldPreview = $state.raw<{
		input: HTMLElement;
		next: SequenceDocument;
		complete?: (committed: boolean) => void;
	}>();
	const doc = $derived(fieldPreview?.next ?? archive.sequence);
	let baseline = $state('');
	const committedDirty = $derived(!!baseline && JSON.stringify(archive) !== baseline);
	const dirty = $derived(committedDirty || !!fieldPreview);
	provideStudioFields(finishField);
	$effect(() => {
		draftDirty = dirty;
	});
	let stored: string | null;
	let corrupt = false;
	let ready = $state(false);
	let saving = $state(false);
	let error = $state('');
	let status = $state(
		untrack(() =>
			editionContext
				? 'Edition workspace · browser draft only. Voyager and publication are unchanged.'
				: 'Partner showcase · local only'
		)
	);
	let leaving = false;
	let past = $state.raw<StudioArchive[]>([]);
	let future = $state.raw<StudioArchive[]>([]);
	let stage = $state.raw<ReturnType<typeof SceneStage>>();
	let stageRevision = $state(0);
	let selectedId = $state<string | null>(untrack(() => archive.sequence.instances[0]?.id ?? null));
	const instance = $derived(doc.instances.find((entry) => entry.id === selectedId));
	let tool = $state<StageTool>('select');
	let measurement = $state.raw<StageMeasurement | null>(null);
	let infos = $state.raw<Record<string, StageAssetInfo | null>>({});
	const clips = $derived(
		Object.fromEntries(Object.entries(infos).map(([id, info]) => [id, info?.clips ?? []]))
	);
	let picker: HTMLDialogElement;
	let confirmation: HTMLDialogElement;
	let filePane: HTMLDetailsElement;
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
	let libraryEditor: ReturnType<typeof TourLibraryEditor> | undefined = $state();
	let guide: HTMLDialogElement;
	let editionSources = $state<HTMLDialogElement>();
	let publicDialog = $state<HTMLDialogElement>();
	let tourDialog = $state<HTMLDialogElement>();
	let tourNameInput = $state<HTMLInputElement>();
	let newTourName = $state('');
	let publicAddress = $state('');
	let publicBusy = $state(false);
	let publicNotes = $state.raw<string[]>([]);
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
	const libraryOpen = $derived(inspectionOpen);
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
	const stageFrame = $derived.by(() => {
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
	const readingChoices = $derived(
		archive.reading
			? [
					{ ...archive.reading, sequence: archive.sequence },
					...(archive.relatedSequences ?? [])
				].toSorted((a, b) => a.id.localeCompare(b.id, 'en-GB', { numeric: true }))
			: []
	);
	const editableTour = $derived(
		archive.reading?.kind !== 'annotations' && archive.reading?.kind !== 'articles'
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
	let audioEnabled = $state(false);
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
		try {
			stored = currentStudioDraft(editionContext?.scope);
			if (stored) {
				const saved = parseStudioArchive(stored, editionContext?.scope);
				useArchive(saved, true);
				mode = 'setup';
				status = editionContext
					? 'This edition’s browser draft reopened.'
					: 'Saved local scene reopened.';
			}
		} catch (reason) {
			corrupt = !!stored;
			fail(reason, 'The saved scene could not reopen. Nothing was overwritten.');
		}
		ready = true;
		const protect = (event: BeforeUnloadEvent) => {
			if (!dirty) return;
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', protect);
		const pauseWhenHidden = () => {
			if (document.hidden) playing = false;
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
		if (!active || !(dirty || legacyOpen) || leaving || navigation.willUnload) return;
		const destination = navigation.to?.url;
		if (!destination) return;
		navigation.cancel();
		ask(
			'Leave Studio?',
			editionContext
				? 'Save the browser draft or export JSON before leaving to keep your Studio changes.'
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
					const sequence = sequenceFromTour(copy.tour);
					const item = sequence.instances[0];
					item.label = catalogueAsset(copy.tour.assetId)?.name ?? copy.file?.name ?? item.label;
					if (copy.file) {
						const candidate = await registerFile(copy.file, copy.tour.assetId);
						item.asset = { kind: 'local', id: candidate.id };
					}
					if (lifetime.signal.aborted) return;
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
		if (!ready || !active) return;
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
		if (!ready || !active || editionContext || !address) {
			publicCatalogue = undefined;
			return;
		}
		let cancelled = false;
		void publicSession(address)
			.then((session) => {
				if (!cancelled) publicCatalogue = session.assetCatalogue;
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
		const enabled = active && mode !== 'setup' && audioEnabled;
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
	function useArchive(next: StudioArchive, saved = false) {
		finishField(undefined, true);
		cancelSurfacePick();
		if (archive.publishedSvx !== next.publishedSvx) publicNotes = [];
		archive = next;
		sunPreview = undefined;
		openingAction = undefined;
		playedOpenings = new Set();
		if (saved) baseline = JSON.stringify(next);
		past = [];
		future = [];
		selectedId = next.sequence.instances[0]?.id ?? null;
		measurement = null;
		editStopId = null;
		waitId = null;
		seek(0);
		tool = 'select';
		infos = {};
		stageRevision++;
	}
	function selectReading(id: string) {
		finishField();
		const { reading, relatedSequences, sequence } = archive;
		const choice = relatedSequences?.find((item) => item.id === id);
		if (!reading || !choice) return;
		const { sequence: next, ...metadata } = choice;
		const previous = archive;
		const history = past;
		useArchive({
			...archive,
			reading: metadata,
			sequence: next,
			relatedSequences: [
				...(relatedSequences ?? []).filter((item) => item.id !== id),
				{ ...reading, sequence }
			]
		});
		past = [...history.slice(-39), previous];
		if (mode === 'reader' && next.stops[0]) openStop(next.stops[0]);
		else if (mode === 'timeline' && next.stops[0]) selectStep(next.stops[0]);
	}
	function createNamedTour(input: HTMLInputElement) {
		const title = newTourName.trim();
		if (!title) {
			input.setCustomValidity('Enter a tour name.');
			input.reportValidity();
			return;
		}
		finishField();
		try {
			const previous = archive;
			const history = past;
			const { archive: next } = prepareStudioArchive(
				newStudioTour(previous, title),
				editionContext?.scope
			);
			useArchive(next);
			past = [...history.slice(-39), previous];
			mode = 'timeline';
			error = '';
			status = 'Tour created as an independent local copy. Save the draft to keep it.';
			tourDialog?.close();
		} catch (reason) {
			tourDialog?.close();
			fail(reason, 'The tour was not added. The existing lists and saved draft are unchanged.');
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
	function commit(next: SequenceDocument) {
		try {
			const previous = archive.sequence;
			if (
				previous.stops.some(({ id }) => !next.stops.some((stop) => stop.id === id)) ||
				previous.instances.some(({ id }) => !next.instances.some((item) => item.id === id))
			)
				next = pruneTourReferences(next);
			const checked = validateSequence(next);
			if (JSON.stringify(checked) === JSON.stringify(previous)) return true;
			past = [...past.slice(-39), archive];
			future = [];
			archive = { ...archive, sequence: checked };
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
		finishField();
		const stack = redo ? future : past;
		const next = stack.at(-1);
		if (!next) return;
		if (redo) {
			future = stack.slice(0, -1);
			past = [...past, archive];
		} else {
			past = stack.slice(0, -1);
			future = [...future, archive];
		}
		const switched = archive.reading?.id !== next.reading?.id;
		archive = next;
		glide = undefined;
		if (switched) {
			seek(0);
			editStopId = null;
			if (mode === 'reader' && next.sequence.stops[0]) openStop(next.sequence.stops[0]);
		}
		if (!archive.sequence.instances.some(({ id }) => id === selectedId)) selectedId = null;
		if (!archive.sequence.stops.some(({ id }) => id === manualStopId)) manualStopId = null;
		if (!archive.sequence.stops.some(({ id }) => id === waitId)) waitId = null;
		playing = false;
		measurement = null;
		time = Math.min(time, next.sequence.duration);
	}
	function select(id: string | null) {
		if (selectedId === id) return;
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
	function ground() {
		if (!instance) return;
		const bounds = infos[instance.id];
		if (!bounds) return;
		const [x, y, z] = instance.baseline.position;
		transform(instance.id, { position: [x, y - bounds.minimumY, z] });
		status = 'Instance placed on Y = 0.';
	}
	function remove() {
		if (!instance) return;
		const id = instance.id;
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
			hasSound
		)
			ask(
				'Remove this instance?',
				`Any timeline keys, step overrides and annotations on this model will be removed. ${hasSound ? 'Sounds attached to it will become narration. ' : ''}Shared articles and media stay in the library. You can undo this action.`,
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
			const { [id]: _, ...rest } = resolveErrors;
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
		const request = publishedSvxStudio(key, lifetime.signal).catch((reason) => {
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
	function openPublishedScene() {
		const address = publicAddress.trim();
		if (editionContext || !address || publicBusy) return;
		publicDialog?.close();
		const apply = async () => {
			const expected = archive;
			publicBusy = true;
			status = 'Reading published Voyager scene…';
			try {
				const session = await publicSession(address);
				const { archive: candidate, warnings } = session.project();
				const { archive: next } = prepareStudioArchive(candidate);
				if (lifetime.signal.aborted) return;
				if (archive !== expected || fieldPreview)
					throw new Error(
						'You changed the open scene while importing. Open the published copy again when ready.'
					);
				useArchive(next);
				publicNotes = warnings;
				mode = 'setup';
				status = warnings.length
					? 'Opened a local Studio copy. See Edition sources for import notes.'
					: 'Opened a local Studio copy. Nothing was changed in Voyager.';
				error = '';
			} catch (reason) {
				if (!lifetime.signal.aborted) fail(reason, 'The current scene was not changed.');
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
		change({ ...doc, instances: [...doc.instances, item] });
		select(item.id);
		picker.close();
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
	async function save(replace = false) {
		if (saving) return;
		finishField();
		if (corrupt && !replace) {
			ask(
				'Replace the unreadable draft?',
				'Studio could not reopen the saved data. Replacing it cannot be undone. Export the open scene first if needed.',
				() => void save(true)
			);
			return;
		}
		saving = true;
		error = '';
		try {
			await editionContext?.authorise();
			if (lifetime.signal.aborted) return;
			stored = await saveStudioDraft(archive, stored, editionContext?.scope);
			baseline = stored;
			corrupt = false;
			status = editionContext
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
				useArchive(reopened, true);
				mode = 'setup';
				status = editionContext
					? 'This edition’s browser draft reopened.'
					: 'Saved scene reopened. Reselect any local files to view them.';
				error = '';
			};
			if (dirty)
				ask('Reopen the saved draft?', 'Edits made since your last save will be discarded.', apply);
			else apply();
		} catch (reason) {
			fail(reason);
		}
	}
	async function exportScene() {
		try {
			await editionContext?.authorise();
			if (lifetime.signal.aborted) return;
			finishField();
			exportStudioArchive(archive, editionContext?.scope);
			status = 'JSON exported. Source assets are not included.';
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
			ask(
				'Open this JSON copy?',
				'This replaces the open scene. Your saved draft stays unchanged until you save.',
				() => {
					useArchive(next);
					mode = 'setup';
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
					? validateSequence(partnerShowcase())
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
		if (dirty || stored)
			ask(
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
		if (audioEnabled) audio?.unlock(hasPositionalSound);
		playing = true;
		audio?.sync(frame, audioEnabled, true);
	}
	function togglePlay() {
		if (playing) {
			playing = false;
			return;
		}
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
		filePane.open = false;
		filePane.querySelector('summary')?.focus();
		status = 'Panel sizes reset.';
	}

	function switchMode(next: Mode) {
		if (mode === next) return;
		finishField();
		playing = false;
		audioEnabled = false;
		measurement = null;
		editAnchors = false;
		sunPreview = undefined;
		if (tool === 'calibrate') tool = 'select';
		mode = next;
		if (next === 'reader') {
			// Switching presentation hosts should keep the selected stop and exact playhead.
			if (!readStop && time === 0 && readerStops[0]) openStop(readerStops[0]);
			else {
				if (readStop?.mode === 'wait' && readStop.time === time) waitId = readStop.id;
				void tick().then(() => stage?.restoreCamera());
			}
		}
	}
	function selectStep(stop: SequenceStop) {
		editStopId = stop.id;
		openStop(stop);
	}
	function showTour() {
		switchMode('timeline');
		editStopId = readStop?.id ?? null;
		if (!readStop && time === 0 && readerStops[0]) selectStep(readerStops[0]);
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
		if (!editableTour || glide || playing) return;
		const camera = captureFeatures.includes('navigation') ? (stage?.captureCamera() ?? null) : null;
		if (captureFeatures.includes('navigation') && !camera) return;
		const target = step ?? {
			id: crypto.randomUUID(),
			label: `Step ${doc.stops.length + 1}`,
			time: null,
			mode: 'wait' as const
		};
		edit(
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
	}
	function deleteStep(step: SequenceStop) {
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
		audio?.sync(frame, audioEnabled, playing);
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

<div
	id="scene-sequence-studio"
	{@attach studioTooltips}
	hidden={!active}
	class:with-timeline={mode === 'timeline'}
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
	<header class="studio-top">
		<div class="studio-brand">
			{#if editionContext}
				<button
					type="button"
					class="studio-button"
					data-studio-return
					aria-label="Close Studio and return to edition workflow"
					data-studio-tip=""
					onclick={onclose}>←</button
				>
			{:else}
				<a href={resolve('/3d-lab')} class="studio-button" aria-label="Back to 3D Lab" data-studio-tip="">←</a>
			{/if}
			<div>
				<h1>PURE3D <span>Studio</span></h1>
				{#if editionContext}
					<p class="max-w-48 truncate overline" title={editionContext.title}>
						{editionContext.title}
					</p>
				{:else}
					<p class="overline">Scene authoring / local</p>
				{/if}
			</div>
		</div>
		<nav aria-label="Studio workspaces" class="studio-switch">
			<button
				class="studio-button"
				aria-pressed={mode === 'setup'}
				onclick={() => switchMode('setup')}
			>
				<Cube aria-hidden="true" /> <span>Scene setup</span>
			</button>
			<button class="studio-button" aria-pressed={mode === 'timeline'} onclick={showTour}>
				<FilmStrip aria-hidden="true" /> <span>Tour</span>
			</button>
			<button
				class="studio-button"
				aria-pressed={mode === 'reader'}
				onclick={() => switchMode('reader')}
			>
				<BookOpen aria-hidden="true" /> <span>Read tour</span>
			</button>
		</nav>
		<div class="studio-actions studio-top-actions">
			<span class="draft-marker" class:changed={dirty}
				>{dirty ? 'Unsaved changes' : editionContext ? 'Browser draft' : 'Local draft'}</span
			>
			{#if editionContext || archive.svxInfo}
				<button class="studio-button" onclick={() => editionSources?.showModal()}
					>Edition sources</button
				>
			{:else}
				<button class="studio-button" onclick={() => guide.showModal()}>Tutorial</button>
			{/if}
			<details class="studio-file" bind:this={filePane}>
				<summary class="studio-button">File <span aria-hidden="true">⌄</span></summary>
				<div class="studio-menu">
					<button type="button" class="studio-button" onclick={resetPanelSizes}
						>Reset panel sizes</button
					>
					<button
						type="button"
						class="studio-button"
						onclick={() => {
							filePane.open = false;
							newTourName = '';
							tourDialog?.showModal();
						}}><Plus aria-hidden="true" /> Create tour</button
					>
					{#if !editionContext}<button
							class="studio-button"
							onclick={() => {
								filePane.open = false;
								openNew('blank');
							}}>New scene</button
						>
						<button
							class="studio-button"
							onclick={() => {
								filePane.open = false;
								openNew('showcase');
							}}>Open partner showcase</button
						>
						<button
							class="studio-button"
							onclick={() => {
								filePane.open = false;
								openNew('tutorial');
							}}>Open worked tutorial</button
						>{/if}
					{#if !editionContext}
						<button
							class="studio-button"
							disabled={publicBusy}
							onclick={() => {
								filePane.open = false;
								publicDialog?.showModal();
							}}
						>
							Open published Voyager SVX
						</button>
					{/if}
					<button
						class="studio-button"
						onclick={() => {
							filePane.open = false;
							void reopen();
						}}>Reopen saved draft</button
					>
					<button
						class="studio-button"
						onclick={() => {
							filePane.open = false;
							void exportScene();
						}}>Export scene JSON</button
					>
					<label class="studio-button studio-import"
						>Import scene JSON<input
							type="file"
							accept=".json,application/json"
							class="sr-only"
							onchange={(event) => {
								filePane.open = false;
								void importArchive(event.currentTarget);
							}}
						/></label
					>
					{#if !editionContext}
						<button
							class="studio-button"
							onclick={() => {
								filePane.open = false;
								onlegacy?.();
							}}>Original editor, World and Voyager</button
						>{/if}
				</div>
			</details>
			<button
				type="button"
				class="studio-button btn-primary"
				disabled={saving || !ready}
				onclick={() => void save()}
				>{saving ? 'Saving…' : editionContext ? 'Save browser draft' : 'Save draft'}</button
			>
		</div>
	</header>

	{#if readingChoices.length > 1 || error}
		<div style:grid-row="2">
			{#if readingChoices.length > 1}
				<label class="studio-actions flex-wrap px-4 py-2">
					<span>
						<span class="studio-glyph-label"><BookOpen aria-hidden="true" /> Reading list</span>
						<span class="studio-hint">Each list is an independent editable scene copy.</span>
					</span>
					<select
						class="studio-button max-w-full min-w-0"
						value={archive.reading?.id}
						onchange={(event) => selectReading(event.currentTarget.value)}
					>
						{#each readingChoices as item (item.id)}
							<option value={item.id}>
								{item.sequence.title} · {item.language} · {item.kind === 'tour'
									? 'Authored tour'
									: item.kind === 'annotations'
										? 'Annotation index'
										: item.kind === 'articles'
											? 'Article index'
											: 'Scene sequence'}
							</option>
						{/each}
					</select>
				</label>
			{/if}
			{#if error}
				<div class="studio-banner" role="alert">
					<p>{error}</p>
					<button class="studio-button" onclick={() => (error = '')}>Dismiss</button>
				</div>
			{/if}
		</div>
	{/if}

	<div
		class="studio-workspace"
		class:reader={mode === 'reader'}
		bind:clientWidth={workspaceWidth}
		style:--outline-size={`${outlineSize}px`}
		style:--side-size={`${sideSize}px`}
		style:--stage-size={`${stageSize}px`}
	>
		{#if mode !== 'reader' && !compact.current}{@render outlineDock()}{/if}
		{#snippet outlineDock()}
			<aside id="studio-scene-outline" class="studio-outline" aria-label="Scene outline">
				<div class="studio-panel">
					<label class="studio-field"
						><span>{archive.reading?.kind === 'tour'
								? 'Tour title'
								: archive.reading?.kind === 'annotations' || archive.reading?.kind === 'articles'
									? 'Reading list title'
									: 'Scene title'}</span><input
							value={doc.title}
							maxlength="200"
							onchange={(event) => {
								const title = event.currentTarget.value.trim();
								if (title) change({ ...doc, title });
								else event.currentTarget.value = doc.title;
							}}
						/></label
					>
					<div class="outline-label">
						<span class="overline">Outline</span><span
							>{doc.instances.length} / {instanceLimit}</span
						>
					</div>
					<ul class="outline-list" role="list">
						<li>
							<button
								class="studio-button root-row"
								aria-pressed={selectedId === null}
								onclick={() => select(null)}
								><Sun aria-hidden="true" /> Environment <small>Scene</small></button
							>
						</li>
						{#each doc.instances as object, index (object.id)}
							<li>
								<button
									class="studio-button root-row"
									aria-pressed={selectedId === object.id}
									onclick={() => select(object.id)}
									><Cube aria-hidden="true" /> <span>{object.label}</span><small
										>{String(index + 1).padStart(2, '0')}</small
									></button
								>
							</li>
						{/each}
					</ul>
					<button
						class="studio-button wide"
						onclick={() => picker.showModal()}
						disabled={doc.instances.length >= instanceLimit ||
							(editionContext && !editionContext.entries.length)}
						><Plus aria-hidden="true" /> Add model</button
					>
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
					{#each doc.instances.filter(({ id, asset }) => resolveErrors[selectedContent[id]?.assetId ?? asset.id]) as item (item.id)}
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

		<section id="studio-scene-viewport" class="studio-viewport" aria-label="3D stage">
			<header class="stage-head">
				<div>
					<span class="overline">{presentation ? 'Tour stage · 16:9' : 'Object stage'}</span>
					<p>
						{mode === 'setup'
							? 'Scene baseline'
							: anchorTools
								? 'Anchor editing'
								: 'Reader composition'}
					</p>
				</div>
				<div class="studio-actions">
					{#if mode === 'reader'}
						{#if doc.sourceActions?.some((action) => infos[action.instanceId] && !infos[action.instanceId]?.clips.some(({ name }) => name === action.clip))}
							<p class="studio-hint" role="status">
								A named source animation is not in the loaded model.
							</p>
						{/if}
						<SvxReaderChrome presentation={frame.presentation ?? doc.presentation}>
							{#snippet logo()}<span class="overline">PURE3D</span>{/snippet}
							{#snippet menu()}
								<button type="button" class="studio-button" onclick={restoreTourView}
									><Camera aria-hidden="true" /> Restore tour view</button
								>
							{/snippet}
							{#snippet tools()}
								<button
									type="button"
									class="studio-button"
									onclick={() => stage?.frameScene()}
									disabled={!Object.values(infos).some(Boolean)}
									><CornersOut aria-hidden="true" /> Frame all</button
								>
							{/snippet}
						</SvxReaderChrome>
					{:else}
						{#if inspectionOpen}
							<button
								type="button"
								class="studio-button"
								aria-pressed={editAnchors}
								disabled={!!surfacePick}
								onclick={() => (editAnchors = !editAnchors)}
								><Crosshair aria-hidden="true" /> Edit anchors</button
							>
						{/if}
						{#if presentation}
							<button type="button" class="studio-button" onclick={restoreTourView}
								><Camera aria-hidden="true" /> Restore tour view</button
							>
						{/if}
						<button
							class="studio-button"
							onclick={() => stage?.frameScene()}
							disabled={!Object.values(infos).some(Boolean)}
							><CornersOut aria-hidden="true" /> Frame all</button
						>
						{#if mode === 'setup'}
							<button
								class="studio-button"
								onclick={() => stage?.frameSelection()}
								disabled={!instance || !infos[instance.id]}
								><Crosshair aria-hidden="true" /> Frame selected</button
							>
						{/if}
					{/if}
				</div>
			</header>
			<div class="stage-space">
				{#if active}
					{#key stageRevision}
						{#snippet readingOverlay(
							storyPins: readonly StageProjectedMarker[],
							annotationPins: readonly StageProjectedMarker[]
						)}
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
							showSunGuides={mode === 'reader'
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
									libraryEditor?.openAnnotation(id);
									document
										.getElementById('tour-library-editor')
										?.scrollIntoView({ block: 'nearest' });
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
								measurement = result;
								tool = 'select';
								status = 'Two points picked. Enter their known distance and confirm calibration.';
							}}
						/>
					{/key}
				{/if}
				{#if pickingTape}<p class="measure-prompt">
						{tapeStart
							? 'Pick the second point on the same model.'
							: 'Pick the first point on the model.'}
						<button type="button" class="studio-button" onclick={cancelSurfacePick}>Cancel</button>
					</p>{/if}
				{#if !doc.instances.length}
					<div class="stage-empty">
						<Cube aria-hidden="true" />
						<h2>
							{editionContext && !editionContext.entries.length
								? 'No supported edition model'
								: 'Add your first model'}
						</h2>
						{#if editionContext && !editionContext.entries.length}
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
						{#if mode !== 'reader' && (!editionContext || editionContext.entries.length)}<button
								class="studio-button btn-primary"
								onclick={() => picker.showModal()}><Plus aria-hidden="true" /> Add model</button
							>{/if}
					</div>
				{:else if !Object.values(assets).some(Boolean) && !missingFiles.length}
					<div class="stage-empty">
						<p>
							{Object.keys(resolveErrors).length
								? 'No model could be resolved.'
								: 'Resolving scene assets…'}
						</p>
						{#if editionContext && Object.keys(resolveErrors).length}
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
								}}><item.icon aria-hidden="true" /><span data-studio-tip-caption>{item.label}</span></button
							>
						{/each}
					</div>
					{#if tool === 'calibrate'}<p class="measure-prompt">
							Pick two points on {instance?.label}. Orbit first if you need a clearer angle.
						</p>{/if}
				{/if}
			</div>
			<footer class="stage-foot">
				{#if mode === 'setup'}
					<p class="studio-hint">Stage in metres · Y up</p>
					<button
						class="studio-button"
						onclick={() => captureCamera()}
						disabled={!Object.values(infos).some(Boolean)}
						><Camera aria-hidden="true" /> Use as starting view</button
					>
				{:else}
					<p class="studio-hint">
						{manualStopId
							? 'Manual stop · no authored duration'
							: `${clock(time)} / ${clock(doc.duration)}`}
					</p>
					{#if stageFrame.sunDirection && stageFrame.sunTimeUTC !== undefined}
						<p class="studio-hint studio-glyph-label">
							<Sun aria-hidden="true" /> {labelSunTime(stageFrame.sunTimeUTC)}
						</p>
					{/if}
					<p class="studio-hint">Orbit to explore · Restore for the authored view</p>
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
		{#if mode === 'setup'}
			<aside id="studio-scene-sidebar" class="studio-inspector" aria-label="Scene inspector">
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
							onmeasure={measure}
							oncalibrate={(metresPerUnit) => {
								updateInstance(instance.id, { metresPerUnit, calibrated: true });
								status = 'Calibration applied to this instance. Check the fit and save the draft.';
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
					</SceneEnvironmentInspector>
					{/key}
					<SceneVisualInspector
						visual={doc.visual}
						instances={visualInstances}
						onchange={(visual) => change({ ...doc, visual })}
						onlivechange={(input, visual) => change({ ...doc, visual }, input)}
					/>
					<SvxPresentationInspector
						presentation={doc.presentation}
						onupdate={(presentation) => change({ ...doc, presentation })}
					/>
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
			</aside>
		{:else}
			<aside
				id="studio-scene-sidebar"
				class="studio-inspector"
				aria-label={mode === 'reader' ? 'Tour reading panel' : 'Tour controls'}
			>
				<div class="studio-panel">
					<header>
						<span class="overline">{mode === 'reader' ? 'Read / tour' : 'Author / tour'}</span>
						<h2>{doc.title}</h2>
					</header>
					{#if mode === 'reader'}
						{#if readerStops.length}
							<p class="overline" aria-live="polite">
								{readStop
									? `Step ${readerStops.indexOf(readStop) + 1} of ${readerStops.length}`
									: `${readerStops.length} steps`}
							</p>
							{#if visibleStop}<h3>{visibleStop.label}</h3>{/if}
						{/if}
						<div class="studio-actions">
							<button
								class="studio-button"
								disabled={!readStop || readerStops.indexOf(readStop) < 1}
								onclick={() => navigateReader(-1)}><CaretLeft aria-hidden="true" /> Previous</button
							>
							{#if !manualStopId || manualEnd(manualStopId) > 0}
								<button class="studio-button" disabled={!!waitId} onclick={togglePlay}>
									{#if playing}<Pause aria-hidden="true" />{:else}<Play aria-hidden="true" />{/if}
									{playing ? 'Pause' : manualStopId ? 'Play this stop' : 'Play tour'}
								</button>
							{/if}
							<button
								class="studio-button btn-primary"
								disabled={waitId
									? time >= doc.duration && !readerStops.some((stop) => stop.time === null)
									: !readerStops.length || readStop?.id === readerStops.at(-1)?.id}
								onclick={() => navigateReader(1)}>Next <CaretRight aria-hidden="true" /></button
							>
						</div>
						{#if waitId}<p class="studio-hint">Paused at this stop. Select Next to continue.</p>
						{:else if manualStopId}<p class="studio-hint">
								This stop has no authored duration. Read at your pace, then select Next.
							</p>{/if}
						{#if readerStops.length}
							<details>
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
												<small>{i + 1}</small><span>{stop.label}</span>
											</button>
										</li>
									{/each}
								</ol>
							</details>
						{/if}
					{/if}
					{#if mode === 'timeline'}
						{#if editableTour}
							<details class="studio-group">
								<summary class="studio-glyph-summary">
									<Sliders aria-hidden="true" /><span>Snapshot configuration</span>
								</summary>
								<fieldset class="grid gap-1">
									<legend>Groups to capture for this tour</legend>
									<p class="studio-hint">
										Capturing again changes only selected groups. Existing step settings can still
										be edited directly.
									</p>
									{#each SNAPSHOT_FEATURES as feature (feature)}
										<label class="studio-check min-h-11">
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
						<TourStepEditor
							{doc}
							steps={readerStops}
							step={editStop}
							canCapture={editableTour &&
								!playing &&
								!glide &&
								(!!doc.captureFeatures || Object.values(infos).some(Boolean))}
							onselect={selectStep}
							oncreate={() => captureStep()}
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
						>
							{#snippet details(item)}
								<SceneVisualInspector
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
							{/snippet}
						</TourStepEditor>
						{#if libraryOpen}
							{#key stageRevision}
								<TourLibraryEditor
									bind:this={libraryEditor}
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
						{/if}
					{/if}
					{#if canReadMedia}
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
		{/if}
		{#if compact.current}{@render sideSplitter()}{/if}
	</div>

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
			<TimelineEditor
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
					editStopId = null;
					seek(seconds);
				}}
				ontoggleplay={togglePlay}
				oncapturecamera={captureCamera}
				onselectinstance={select}
				animationClips={clips}
				{manualStopId}
				{manualTime}
				onmanualseek={(id, seconds) => {
					editStopId = null;
					seekManual(id, seconds);
				}}
			/>
		</div>
	{/if}

	<footer class="studio-status">
		<div class="studio-actions">
			<button
				class="studio-button"
				aria-label="Undo scene change"
				title="Undo"
				disabled={!past.length && !fieldPreview}
				onclick={() => undo()}><ArrowBendUpLeft aria-hidden="true" /> Undo</button
			>
			<button
				class="studio-button"
				aria-label="Redo scene change"
				title="Redo"
				disabled={!future.length || !!fieldPreview}
				onclick={() => undo(true)}><ArrowBendUpRight aria-hidden="true" /> Redo</button
			>
		</div>
		<p role="status">{status}</p>
		{#if editionContext}
			<button class="studio-button" onclick={onclose}>Close Studio</button>
		{:else}
			<button class="studio-button" onclick={onlegacy}>Original editor ↗</button>
		{/if}
	</footer>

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

	{#if !editionContext}
		<dialog bind:this={publicDialog} aria-labelledby="public-svx-title">
			<div class="modal-body">
				<h2 id="public-svx-title">Open published Voyager SVX</h2>
				<p>
					Use the address of an SVX file in the public PURE3D edition directory. Studio opens a
					local copy.
				</p>
				<form
					onsubmit={(event) => {
						event.preventDefault();
						openPublishedScene();
					}}
				>
					<label class="grid gap-1">
						Published SVX address
						<input type="url" required bind:value={publicAddress} class="input w-full" />
					</label>
					<div class="studio-actions">
						<button type="button" class="studio-button" onclick={() => publicDialog?.close()}
							>Cancel</button
						>
						<button type="submit" class="studio-button btn-primary">Open a copy</button>
					</div>
				</form>
			</div>
		</dialog>
	{/if}

	<input
		type="file"
		accept={LOCAL_FILE_ACCEPT}
		hidden
		bind:this={localPicker}
		onchange={(event) => void chooseLocal(event.currentTarget)}
	/>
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
				{#each editionContext?.entries ?? catalogue as entry (entry.id)}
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
	{#if editionContext || archive.svxInfo}
		<dialog bind:this={editionSources} aria-labelledby="edition-studio-sources-title">
			<div class="modal-body">
				<h2 id="edition-studio-sources-title">
					{editionContext?.title ?? 'Published Voyager source'}
				</h2>
				<p class="studio-hint">
					{editionContext
						? 'Browser draft for this account and edition. It does not change Voyager, review or publication. Do not save private content on a shared device.'
						: 'Studio edits do not change the original published scene.'}
				</p>
				{#if archive.svxInfo}
					<dl>
						{#if archive.svxInfo.version}<dt>Source format version</dt>
							<dd>{archive.svxInfo.version}</dd>{/if}
						{#if archive.svxInfo.generator}<dt>Source generator</dt>
							<dd>{archive.svxInfo.generator}</dd>{/if}
						{#if archive.svxInfo.copyright}<dt>SVX copyright statement (not a model licence)</dt>
							<dd>{archive.svxInfo.copyright}</dd>{/if}
					</dl>
				{/if}
				<ul class="list-disc space-y-2 pl-5">
					{#each editionContext?.notes ?? publicNotes as note}<li>{note}</li>{/each}
					{#each editionContext?.entries ?? [] as entry (entry.id)}
						<li>
							{entry.name}: {remoteFiles[entry.id]
								? 'model file validated'
								: (resolveErrors[entry.id] ?? 'edition reference; not yet loaded')}
						</li>
					{/each}
				</ul>
				<form method="dialog"><button class="studio-button">Close</button></form>
			</div>
		</dialog>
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
					Open the worked tutorial, then choose <strong>Read tour</strong>. Play the first sequence
					and use Next at each pause; later steps advance manually.
				</li>
				<li>
					Choose <strong>Tour</strong> to change the step order, orbit and recapture a view, create a
					step from the stage, or fine-tune timing on the timeline.
				</li>
				<li>
					Use the shared library to connect articles, attach your own accessible media and place
					annotations. Use the inspection controls for material, slice and tape.
				</li>
				<li>
					Save a local draft or export JSON from File. Neither action publishes or bundles models or
					local media.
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
						guide.close();
						openNew('tutorial');
					}}>Open worked tutorial</button
				>
			</form>
		</div>
	</dialog>
	{#if archive.sourceMedia.length}
		<dialog id="original-edition-media" aria-labelledby="original-media-title">
			<div class="modal-body">
				<h2 id="original-media-title">Original edition media</h2>
				<p class="studio-hint">
					These original references remain associated with their articles and languages. They are
					not new timeline audio cues or transcripts.
				</p>
				<ul class="source-media">
					{#each archive.sourceMedia as media, i}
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
