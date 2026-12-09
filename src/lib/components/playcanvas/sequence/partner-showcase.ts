import {
	createSequence,
	createSequenceInstance,
	type SequenceCamera,
	type SequenceEasing,
	type SequenceKey,
	type SequencePoint
} from './sequence-model';

const codexSource = 'https://pure3d.eu/editions/6uo0xp24uoruesr';
const dollSource = 'https://api.pure3d.eu/assets/project/13/edition/1/scene.svx.json';
const cameraSource =
	'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/AntiqueCamera';
const codexCredit =
	'Alice Bordignon and Davide Domenici · University of Bologna · original PURE3D edition (CC BY).';
const dollCredit =
	'Nina Steuermann and Lena Reichel · original PURE3D edition 13/1. Original publication terms apply.';
const cameraCredit =
	'Guest model by Maximillan Kamps for Everything, © 2018 UX3D · Khronos glTF Sample Assets · CC0 1.0; UX3D mark subject to separate terms.';

export const PARTNER_SHOWCASE_ID = 'objects-in-the-light';
export const PARTNER_SHOWCASE_TITLE = 'Objects in the light';

const settle: SequenceEasing = { type: 'cubic-bezier', points: [0.26, 0.02, 0.26, 1] };
const key = <T>(time: number, value: T, easing: SequenceEasing = settle): SequenceKey<T> => ({
	time,
	value,
	easing
});
const shot = (position: SequencePoint, target: SequencePoint, fov = 43): SequenceCamera => ({
	position,
	target,
	fov
});
const zero: SequencePoint = [0, 0, 0];
const point = (x: number, y: number, z: number): SequencePoint => [x, y, z];

/** Centring is a display transform, not calibration. */
function dollAt(at: SequencePoint, scale: number, yaw: number): SequencePoint {
	const angle = (yaw * Math.PI) / 180;
	const x = -0.6388793 * scale;
	const z = -26.95296575 * scale;
	return [
		at[0] - x * Math.cos(angle) - z * Math.sin(angle),
		at[1] - 0.9056313 * scale,
		at[2] + x * Math.sin(angle) - z * Math.cos(angle)
	];
}

export function partnerShowcase() {
	const doc = createSequence(PARTNER_SHOWCASE_TITLE);
	doc.duration = 49;
	const opening = shot([0.38, 3.36, 2.85], [0.08, 0, 0], 38);
	const close = shot([-0.8, 1.42, 0.88], [-1.12, 0, 0], 37);
	const doll = shot([0.29, 2.95, 1.62], [0, 0.47, 0.02], 42);
	const camera = shot([-2.28, 1.92, 3.63], [0, 1.24, 0], 41);
	// Keep the low strip above the reading card while retaining all three silhouettes.
	const table = shot([0.08, 3.45, 5.6], [0, -0.5, 0], 41);
	const quiet = shot([0.89, 4.44, 3.62], [0.08, -0.57, 0], 41);
	doc.camera = opening;
	doc.cameraKeys = [
		key(0, opening),
		key(2.4, opening),
		key(7, close),
		key(8.7, close),
		key(12.4, shot([0.8, 3.85, 2.5], [0, 0.44, 0], 45)),
		key(17, doll),
		key(19, doll),
		key(23.4, shot([-1.5, 2.6, 4.24], [0, 1.1, 0])),
		key(28, camera),
		key(30, camera),
		key(40, table),
		key(42, table),
		key(48, quiet)
	];
	Object.assign(doc.environment, {
		background: '#34271f',
		ground: false,
		grid: false,
		ambient: 0.62,
		keyIntensity: 1.15,
		keyAzimuth: -30,
		keyElevation: 60
	});
	doc.environmentTracks = {
		background: [
			key(0, '#34271f'),
			key(3, '#34271f'),
			key(7, '#26352c'),
			key(9, '#26352c'),
			key(15, '#39263b'),
			key(19, '#39263b'),
			key(26, '#153640'),
			key(30, '#153640'),
			key(39, '#4a4237'),
			key(42, '#4a4237'),
			key(47.5, '#251f20')
		],
		keyAzimuth: [key(0, -30), key(7, 68), key(17, -34), key(28, -63), key(40, 50), key(48, -22)],
		keyElevation: [key(0, 60), key(7, 27), key(17, 58), key(28, 42), key(40, 66), key(48, 48)],
		ambient: [
			key(0, 0.62),
			key(7, 0.68),
			key(17, 0.78),
			key(28, 0.82),
			key(40, 0.72),
			key(48, 0.55)
		]
	};

	const codex = createSequenceInstance(
		'codex',
		{ kind: 'catalogue', id: 'pure3d-codex-cospi-14-1' },
		'Codex Cospi'
	);
	codex.tracks = {
		visible: [key(0, true), key(12.3, false), key(32.4, true)],
		opacity: [key(0, 1), key(8.6, 1), key(12.3, 0), key(32.4, 0), key(37, 1), key(49, 1)],
		position: [
			key(0, zero),
			key(8.4, zero),
			key(12.3, point(-1.5, -0.45, -0.4)),
			key(32.4, point(0, -0.15, 1.65), 'cut'),
			key(40, point(0, 0, 0.93)),
			key(42.4, point(0, 0, 0.93)),
			key(48, zero)
		],
		rotation: [
			key(0, zero),
			key(32.4, point(0, -13, 0), 'cut'),
			key(40, point(0, -7, 0)),
			key(48, zero)
		]
	};
	const baby = createSequenceInstance(
		'doll',
		{ kind: 'catalogue', id: 'baby-doll' },
		'The Baby Doll'
	);
	baby.baseline.visible = false;
	baby.baseline.opacity = 0;
	baby.baseline.scale = point(0.098, 0.098, 0.098);
	baby.tracks = {
		visible: [key(0, false), key(8.9, true), key(24.3, false), key(32.2, true), key(46.1, false)],
		opacity: [
			key(0, 0),
			key(8.9, 0),
			key(13.5, 1),
			key(20, 1),
			key(24.3, 0),
			key(32.2, 0),
			key(37.8, 1),
			key(42, 1),
			key(46.1, 0)
		],
		position: [
			key(0, dollAt(point(1.7, 0.12, 0.1), 0.098, -22)),
			key(9.1, dollAt(point(1.7, 0.12, 0.1), 0.098, -22)),
			key(16, dollAt(point(0, 0.48, 0), 0.098, 6)),
			key(19, dollAt(point(0, 0.48, 0), 0.098, 6)),
			key(24.3, dollAt(point(-1.8, 0.2, 0), 0.098, 6)),
			key(32.2, dollAt(point(-1.95, 0.25, -0.8), 0.071, 6), 'cut'),
			key(40, dollAt(point(-1.22, 0.32, -0.6), 0.071, 6)),
			key(42, dollAt(point(-1.22, 0.32, -0.6), 0.071, 6)),
			key(46.1, dollAt(point(-1.61, 0.2, -0.8), 0.071, 6))
		],
		rotation: [key(0, point(0, -22, 0)), key(9.1, point(0, -22, 0)), key(16, point(0, 6, 0))],
		scale: [key(0, point(0.098, 0.098, 0.098)), key(32.2, point(0.071, 0.071, 0.071), 'cut')]
	};
	const guest = createSequenceInstance(
		'guest-camera',
		{ kind: 'catalogue', id: 'ux3d-antique-camera' },
		'Antique Camera · guest'
	);
	guest.baseline.visible = false;
	guest.baseline.opacity = 0;
	guest.baseline.scale = point(0.33, 0.33, 0.33);
	guest.tracks = {
		visible: [key(0, false), key(21.3, true), key(46.4, false)],
		opacity: [key(0, 0), key(21.3, 0), key(25.3, 1), key(42, 1), key(46.4, 0)],
		position: [
			key(0, point(1.35, -0.28, -0.45)),
			key(21.3, point(1.35, -0.28, -0.45)),
			key(27.5, zero),
			key(30, zero),
			key(40, point(1.25, 0, -0.67)),
			key(42, point(1.25, 0, -0.67)),
			key(46.4, point(1.58, -0.12, -0.91))
		],
		rotation: [
			key(0, point(0, 84, 0)),
			key(21.3, point(0, 84, 0)),
			key(28, point(0, 28, 0)),
			key(30, point(0, 28, 0)),
			key(40, point(0, 46, 0))
		],
		scale: [
			key(0, point(0.33, 0.33, 0.33)),
			key(30, point(0.33, 0.33, 0.33)),
			key(40, point(0.225, 0.225, 0.225))
		]
	};
	doc.instances = [codex, baby, guest];
	doc.stops = [
		{ id: 'opening', label: 'Let your eye settle', time: 0, mode: 'continue' },
		{ id: 'fold', label: 'Look closer', time: 7, mode: 'wait' },
		{ id: 'doll', label: 'Turn the object', time: 17, mode: 'wait' },
		{ id: 'lens', label: 'Behind the lens', time: 28, mode: 'wait' },
		{ id: 'comparison', label: 'A table of evidence', time: 40, mode: 'wait' },
		{ id: 'quiet', label: 'Leave room for another look', time: 48, mode: 'wait' }
	];
	const storyBeats = [
		[
			'opening',
			0,
			5.6,
			'Start with the whole',
			'Read the manuscript as a silhouette before you try to resolve a single mark.',
			'Start with <strong>the whole strip</strong>. Let your eye follow its folds before you try to resolve a single mark.'
		],
		[
			'fold',
			5.6,
			10.1,
			'A fold is not a line',
			'The camera moves in and the light changes angle. The fold appears in relief; the marks remain part of the surface.',
			'The camera moves in and the light changes angle. <strong>Shape and markings are different evidence.</strong> Select the hotspot to compare them.'
		],
		[
			'doll',
			13.9,
			20.5,
			'The same object, a different side',
			'The doll moves into view without changing what the scan depicts. Follow the edge from the face to the side.',
			'As the doll turns, follow the <strong>edge from the face to the side</strong>. The turn is authored; the surface is part of the published scan.'
		],
		[
			'lens',
			25.4,
			31.7,
			'The apparatus enters the picture',
			'A guest model brings the act of looking into the scene. The camera is not a record of how the other objects were digitised.',
			'A <strong>guest reference from Khronos</strong> brings the apparatus into the picture. It is not evidence of how the manuscript or doll was digitised.'
		],
		[
			'comparison',
			37.7,
			43.2,
			'Compare attention, not scale',
			'Pull back. Three unlike objects share the frame, not a collection, common scale or history. The guest camera changes to clay to emphasise its form.',
			'Pull back. <strong>Compare attention, not scale.</strong> The guest camera changes to clay to emphasise its form. These objects share a frame, not a collection, common scale or history.'
		],
		[
			'quiet',
			46.5,
			49,
			'Where would you look next?',
			'The stage settles on the manuscript. Open Tour, select the last camera key in the timeline and make your own closing view.',
			'The stage settles on the manuscript. In <strong>Tour</strong>, select the last camera key in the timeline and make your own closing view. Save a local draft; nothing is published.'
		]
	] as const;
	doc.story = storyBeats.map(([id, start, end, title, text, html]) => ({
		id: `${id}-story`,
		stopId: id,
		start,
		end,
		title,
		text,
		html: `<p>${html}</p>`,
		source:
			id === 'doll'
				? dollSource
				: id === 'lens'
					? cameraSource
					: id === 'comparison'
						? undefined
						: codexSource,
		citation:
			id === 'doll'
				? dollCredit
				: id === 'lens'
					? cameraCredit
					: id === 'comparison'
						? undefined
						: codexCredit
	}));
	doc.inspection = {
		byStop: { comparison: { objects: { 'guest-camera': { material: 'clay' } } } }
	};
	doc.library = {
		media: [],
		articles: [
			{
				id: 'codex-source',
				title: 'The manuscript surface',
				lead: 'Where does a fold end and a drawn line begin?',
				text: 'Follow a ridge as you orbit the mesh. The colour remains part of the manuscript’s photographed surface. The lighting in this showcase is interpretive, not a record of an original setting.',
				html: `<p>Follow a ridge as you orbit. Changing the angle helps distinguish the modelled surface from its photographic colour.</p><p><a href="${codexSource}">Open the published Codex Cospi edition</a>. ${codexCredit}</p>`,
				mediaIds: []
			},
			{
				id: 'doll-source',
				title: 'Look beyond the face',
				lead: 'A change in angle changes what is legible.',
				text: 'Move from the face towards the outline. Here, movement is a way of showing another side of the same model, not an animation of the original object.',
				html: `<p>Move from the face towards the outline. The changing pose lets another side of the same model come into view.</p><p><a href="${dollSource}">Open the public Baby Doll scene record</a>. ${dollCredit}</p>`,
				mediaIds: []
			},
			{
				id: 'camera-source',
				title: 'Why a guest camera?',
				lead: 'Making the apparatus visible can change how we read an image.',
				text: 'This guest model gives the act of looking a physical counterpart. It does not show how the other objects were captured.',
				html: `<p>The camera is a guest reference, not a holding in either PURE3D edition. It is not evidence that these other models were captured with this equipment.</p><p><a href="${cameraSource}">Open the Khronos source and licence notes</a>. ${cameraCredit}</p>`,
				mediaIds: []
			},
			{
				id: 'studio-notes',
				title: 'Make another ending',
				lead: 'The sequence is editable, not a recording.',
				text: 'Open Tour and select 48 seconds on the timeline. Frame a different ending and capture a camera key. In the step list, try a new story or move the last pause. The same document drives the stage and reader. All draft saves are local.',
				html: `<p>Open <strong>Tour</strong> and go to 48 seconds on the timeline. Frame a different ending and record a new camera key. Use the step list beside it to link your own article or change when the tour pauses.</p><p>Look back at the <a href="${codexSource}">Codex Cospi</a>, <a href="${dollSource}">Baby Doll</a> and <a href="${cameraSource}">guest camera</a> sources. The display scale, light and spacing in this tour are editorial choices.</p>`,
				mediaIds: []
			}
		],
		annotations: [
			{
				id: 'mark-fold',
				anchor: { instanceId: 'codex', localPoint: [-1.6467127, -0.0242049, 0.0417846] },
				title: 'Follow the fold',
				label: 'Follow the fold',
				description: 'Start at this end of the manuscript and follow the ridges across the strip.',
				tags: ['Fold'],
				colour: '#eec78f',
				articleId: 'codex-source'
			},
			{
				id: 'mark-face',
				anchor: { instanceId: 'doll', localPoint: [6.03475, 6.43845, -24.468] },
				title: 'Eyes and lashes',
				label: 'Eyes and lashes',
				description:
					'The published scene identifies the eyes and lashes here. Orbit gently and notice how the face separates from the objects around it.',
				tags: ['Doll'],
				colour: '#e8a8be',
				articleId: 'doll-source'
			},
			{
				id: 'mark-body',
				anchor: { instanceId: 'guest-camera', localPoint: [0.12, 6.72, 0.52] },
				title: 'The camera body',
				label: 'The camera body',
				description: 'A guest reference that makes the act of looking part of the exhibition.',
				tags: ['Camera'],
				colour: '#9de3dd',
				articleId: 'camera-source'
			},
			{
				id: 'mark-compare',
				anchor: { instanceId: 'codex', localPoint: [-0.3539176, 0.0481093, -0.0086539] },
				title: 'An editorial arrangement',
				label: 'Editorial arrangement',
				description:
					'These placements and sizes make a comparison readable. They do not reconstruct a collection or establish physical dimensions.',
				tags: ['Table'],
				colour: '#eec78f',
				articleId: 'studio-notes'
			}
		],
		stops: [
			{ stopId: 'opening', visibleTags: [] },
			{ stopId: 'fold', visibleTags: ['Fold'] },
			{ stopId: 'doll', visibleTags: ['Doll'] },
			{ stopId: 'lens', visibleTags: ['Camera'] },
			{ stopId: 'comparison', visibleTags: ['Doll', 'Camera', 'Table'] },
			{ stopId: 'quiet', articleId: 'studio-notes', placement: 'side', visibleTags: [] }
		]
	};
	return doc;
}
