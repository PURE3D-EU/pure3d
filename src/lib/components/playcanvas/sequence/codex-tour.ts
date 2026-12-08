import {
	createSequence,
	createSequenceInstance,
	type SequenceCamera,
	type SequencePoint
} from './sequence-model';

const source = 'https://pure3d.eu/editions/6uo0xp24uoruesr';
const credit =
	'Alice Bordignon and Davide Domenici · University of Bologna · original PURE3D edition (CC BY).';
const model = { kind: 'catalogue', id: 'pure3d-codex-cospi-14-1' } as const;
// Source anchors from the public SVX, translated back into the raw GLB coordinate frame.
const foldA: SequencePoint = [-1.6467127, -0.0242049, 0.0417846];
const foldB: SequencePoint = [-0.3539176, 0.0481093, -0.0086539];
const camera = (position: SequencePoint, target: SequencePoint, fov = 42): SequenceCamera => ({
	position,
	target,
	fov
});

export function codexTutorial() {
	const sequence = createSequence('Reading the Codex Cospi');
	sequence.duration = 8;
	Object.assign(sequence.environment, {
		background: '#252823',
		ground: false,
		grid: false,
		ambient: 0.65,
		keyElevation: 70
	});
	const main = createSequenceInstance('reference', model, 'Published manuscript');
	const comparison = createSequenceInstance('comparison', model, 'Comparison instance');
	comparison.baseline.position = [0, 0, 0.65];
	comparison.baseline.visible = false;
	sequence.instances = [main, comparison];
	const overview = camera([0.6, 3.8, 2.45], [0.04, 0, 0]);
	sequence.camera = overview;
	sequence.stops = [
		{ id: 'opening', label: 'Read the whole strip', time: 0, mode: 'continue', camera: overview },
		{
			id: 'fold',
			label: 'Follow a fold',
			time: 4,
			mode: 'wait',
			cameraEasing: 'ease-in-out',
			camera: camera([-0.95, 1.65, 1.3], [-1.08, 0, 0], 38)
		},
		{
			id: 'compare',
			label: 'Compare two views',
			time: 8,
			mode: 'wait',
			cameraEasing: 'ease-in-out',
			camera: camera([-0.45, 4.65, 1.55], [0.02, 0, 0.33]),
			objects: { comparison: { visible: true } }
		},
		{
			id: 'clay',
			label: 'Read the surface without colour',
			time: null,
			mode: 'wait',
			camera: camera([0.75, 1.3, 1.6], [0.25, 0, 0.04], 41)
		},
		{
			id: 'section',
			label: 'Isolate part of the strip',
			time: null,
			mode: 'wait',
			camera: camera([-1.45, 1.85, 1.25], [-0.95, 0, 0], 45)
		},
		{
			id: 'measure',
			label: 'Record a comparison span',
			time: null,
			mode: 'wait',
			camera: camera([-1.05, 2.35, 1.4], [-1, 0, 0], 40)
		},
		{
			id: 'return',
			label: 'Return to the whole',
			time: null,
			mode: 'wait',
			camera: camera([-1.15, 3.75, 2.6], [0, 0, 0])
		}
	];
	const story = (id: string, title: string, text: string, start = 0, end = 60) => ({
		id: `${id}-story`,
		stopId: id,
		title,
		text,
		start,
		end,
		source,
		citation: credit
	});
	sequence.story = [
		story(
			'opening',
			'A reading path',
			'Start with the manuscript as a whole. Then follow one small feature at a time: its folds, its surface and the span between two points.',
			0,
			4
		),
		story(
			'fold',
			'A closer look',
			'At this angle, the fold is easier to distinguish from the marks on the page. Select the Fold marker to connect that observation to an article.',
			4,
			8
		),
		story(
			'clay',
			'A different way to look',
			'Removing the photographic colour helps separate the shape modelled by the mesh from the marks shown in its texture. Neither view replaces the other.'
		),
		story(
			'section',
			'A cropped view, not a reconstruction',
			'The slice hides part of the existing mesh so you can frame the remaining section. It does not expose a documented interior.'
		),
		story(
			'measure',
			'A distance in this digital scene',
			'The tape connects two points on the digital surrogate. The scene has not been calibrated for this exercise, so do not quote it as a physical measurement.'
		),
		story(
			'return',
			'Look back at the whole',
			'Notice what each view helped you see, and what it left out. Open the published edition for the creators’ interpretation and original tours.'
		)
	];
	sequence.inspection = {
		byStop: {
			compare: { objects: { comparison: { material: 'wireframe' } } },
			clay: { objects: { reference: { material: 'clay' } } },
			section: { objects: { reference: { clip: { axis: 'x', position: 0.48 } } } },
			measure: { objects: { reference: { tape: [foldA, foldB] } } }
		}
	};
	sequence.library = {
		articles: [
			{
				id: 'whole-strip',
				title: 'Orient yourself',
				lead: 'A diagram for finding your place.',
				text: 'The model shows the manuscript as an extended strip. In this tour you will move from the whole strip to a detail and use a separate instance to compare representations.',
				html: `<p>The model shows the manuscript as an extended strip. Locate the whole form before zooming towards a detail.</p><p><a href="${source}">Read the original PURE3D edition</a> by Alice Bordignon and Davide Domenici, University of Bologna.</p>`,
				mediaIds: ['codex-overview-media']
			},
			{
				id: 'fold-reading',
				title: 'Find the fold again',
				lead: 'Use shape and colour as different cues.',
				text: 'When you orbit, the line of a fold moves across the screen with the surface. Look for its shallow relief rather than using colour alone to decide where the page bends.',
				mediaIds: []
			},
			{
				id: 'comparison-reading',
				title: 'One source, two instances',
				lead: 'Compare the texture and the geometry without moving the original.',
				text: 'The wireframe below the textured manuscript is a second placement of the same published model, not another artefact. Its edges describe the digital mesh rather than drawn lines on the page.',
				mediaIds: []
			}
		],
		media: [
			{
				id: 'codex-overview-media',
				builtin: 'codex-tour-overview',
				caption: 'Orientation diagram · not to scale',
				credit: 'PURE3D Studio tutorial diagram',
				alt: 'A schematic strip with alternating folds, shown as a whole above a highlighted detail. No manuscript markings or dimensions are shown.',
				transcript: ''
			}
		],
		annotations: [
			{
				id: 'fold-note',
				anchor: { instanceId: 'reference', localPoint: foldA },
				title: 'Find the fold again',
				label: 'Fold',
				description:
					'Use the marker to find one end of the manuscript, then trace the nearby ridges across the strip.',
				tags: ['Surface'],
				articleId: 'fold-reading'
			},
			{
				id: 'comparison-note',
				anchor: { instanceId: 'comparison', localPoint: foldB },
				title: 'Comparison instance',
				label: 'Mesh view',
				description: 'The same source geometry is displayed in wireframe.',
				tags: ['Comparison'],
				articleId: 'comparison-reading'
			}
		],
		stops: [
			{ stopId: 'opening', articleId: 'whole-strip', placement: 'side', visibleTags: [] },
			{ stopId: 'fold', articleId: 'fold-reading', placement: 'side', visibleTags: ['Surface'] },
			{
				stopId: 'compare',
				articleId: 'comparison-reading',
				placement: 'centre',
				visibleTags: ['Comparison']
			},
			...['clay', 'section', 'measure', 'return'].map((stopId) => ({ stopId, visibleTags: [] }))
		]
	};
	return sequence;
}
