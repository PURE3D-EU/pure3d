import type {
	EvaluatedSequence,
	SequenceCamera,
	SequencePoint,
	SequenceTransform
} from './sequence-model';
import type { ExposureResult } from './sun-study/exposure';
export type StageFrame = EvaluatedSequence;
export type StageCamera = SequenceCamera;
export type StageTransform = SequenceTransform;
export type StageTool = 'select' | 'move' | 'rotate' | 'scale' | 'calibrate' | 'navigate';
export const PRESENTATION_ASPECT = 16 / 9;

/** Resolved by the parent catalogue or local upload registry, never the imported document. */
export type StageAsset = {
	/** Optional backing sheet to hide only when drawing the model over a live basemap. */
	mapBackdrop?: string;
	kind: 'mesh' | 'splat';
	url: string;
	name: string;
	filename?: string;
	/** Runtime-only disclosure for a reduced, in-memory viewing copy. */
	preview?: string;
	/** Source correction in XYZ Euler degrees, applied before authored rotation. */
	initialRotation?: SequencePoint;
	/** Canonical metres per native unit, if supplied by the resolver. */
	metresPerUnit?: number;
	/** Selected glTF variant, indexed in the currently resolved asset. */
	variant?: number;
	/** Optional texture already resolved by the authorised edition catalogue. */
	zoneMap?: { url: string; filename?: string; luminanceMask?: boolean };
};

export type StageAssetInfo = {
	/** Local width, height, depth of the source bounds at the evaluated physical scale. */
	dimensionsMetres: SequencePoint;
	/** Lowest world-space bound at the evaluated pose, in metres above/below ground Y=0. */
	minimumY: number;
	clips: { name: string; duration: number }[];
	variantNames?: string[];
};

export type StageMeasurement = {
	id: string;
	/** Sequence playhead in seconds when measured; both picks use the same evaluated pose. */
	time: number;
	/** Native asset units before source correction, calibration and authored scale. */
	sourceDistance: number;
	/** Current world-space length, including calibration and possibly non-uniform authored scale. */
	worldDistanceMetres: number;
	sourcePoints: [SequencePoint, SequencePoint];
	worldPoints: [SequencePoint, SequencePoint];
};

export type StageSurfaceHit = {
	instanceId: string;
	/** Source-root coordinates before source correction, calibration, or placed transforms. */
	point: SequencePoint;
	worldPoint: SequencePoint;
};
export type StageMarker = Pick<StageSurfaceHit, 'instanceId' | 'point'> & {
	id: string;
	label: string;
	/** Optional decorative six-digit CSS hex colour. */
	colour?: string;
	/** Optional leader endpoints in the same source frame, independent of the stored anchor. */
	stem?: { from: SequencePoint; to: SequencePoint };
};
export type StageProjectedMarker = Pick<StageMarker, 'id' | 'label' | 'colour'> & {
	/** CSS pixels from the top left of the canvas. */
	x: number;
	y: number;
};

export type StageProps = {
	assets: Readonly<Record<string, StageAsset | undefined>>;
	frame: StageFrame;
	selectedId?: string | null;
	tool?: StageTool;
	readonly?: boolean;
	/** Use the tour aperture instead of the free scene-setup viewport. */
	presentation?: boolean;
	/** Scene setup may preview an authored idle orbit. Reader and timeline poses take priority. */
	allowAutoOrbit?: boolean;
	/** Draw the solar study guides without changing the saved camera or presentation. */
	showSunGuides?: boolean;
	sunExposure?: ExposureResult;
	onsungeometrychange?: () => void;
	/** Exclusive mesh pick mode. Change the request ID to invalidate pending picks. */
	surfacePick?: { id: string; instanceId?: string } | null;
	onsurfacepick?: (hit: StageSurfaceHit) => void;
	onsurfacecancel?: () => void;
	tapeStart?: StageSurfaceHit | null;
	markers?: readonly StageMarker[];
	onmarkerselect?: (id: string) => void;
	onprojectmarkers?: (markers: readonly StageProjectedMarker[]) => void;
	onselect?: (id: string | null) => void;
	ontransform?: (id: string, transform: Partial<StageTransform>) => void;
	onmeasure?: (measurement: StageMeasurement) => void;
	onasset?: (id: string, info: StageAssetInfo | null) => void;
	oncamera?: (camera: StageCamera) => void;
};
