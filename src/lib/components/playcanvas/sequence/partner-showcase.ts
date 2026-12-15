import { dublinFlight, flightDuration } from './dublin-flight';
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

export function partnerShowcase(street = false, start = 'opening') {
	const doc = createSequence(PARTNER_SHOWCASE_TITLE);
	// One second per solar hour in Dublin. Hold the street before cutting to the instrument.
	const arrival = 56;
	const streetLevel = arrival + flightDuration;
	const morning = streetLevel + 10;
	const night = morning + 15;
	const clockwork = night + 1;
	const chimes = clockwork + 1;
	const closing = chimes + 8;
	const lastLook = closing + 2;
	doc.duration = lastLook + 2;
	const opening = shot([0.38, 3.36, 2.85], [0.08, 0, 0], 38);
	const close = shot([-1.584, 0.243, 0.051], [-1.589, -0.005, 0], 36);
	const painted = shot([0.284, 0.267, 0.013], [0.288, 0.019, 0], 37);
	const doll = shot([0.29, 2.95, 1.62], [0, 0.47, 0.02], 42);
	const camera = shot([-2.28, 1.92, 3.63], [0, 1.24, 0], 41);
	// Keep the low strip above the reading card while retaining all three silhouettes.
	const table = shot([0.08, 3.45, 5.6], [0, -0.5, 0], 41);
	const quiet = shot([0.89, 4.44, 3.62], [0.08, -0.57, 0], 41);
	const pillarView = shot([-6.3, 3.45, -6.2], [2.19, 2.55, 0.33], 43);
	// Fit the three canal crossings to the modern map. The published house has its own
	// origin and axes, recovered from the shared walls. See docs/studio-partner-showcase.md.
	const dublinLocation = street
		? { latitude: 53.33789524, longitude: -6.24074344 }
		: { latitude: 53.3362775, longitude: -6.23868527 };
	const dublinMap = {
		instanceId: 'street',
		place: street ? 'Dublin · Grand Canal' : '25 Northumberland Road',
		modelOrigin: true,
		...dublinLocation,
		heading: street ? 187.9452 : 42.5205,
		scale: street ? 1.0836284 : 1.0836181
	};
	const sunlight = {
		enabled: true,
		date: '1916-04-26',
		minutesUTC: 480,
		castShadows: true,
		shadowIntensity: 1,
		showPath: true,
		showInReader: true
	};
	const dublinView = street
		? shot([-46, 56, -48], [-3, 1, -6], 43)
		: shot([21, 21, -31], [0, 5, 0], 44);
	const dublinClose = street
		? shot([-23, 13, -30], [0, 5, 0], 45)
		: shot([-6, 8, -24], [0, 6, -2], 42);
	// Follow the centre line of the bridge, with a lateral offset for the tracking shot.
	const bridge = (along: number, across: number, y: number) =>
		point(-32 + 0.847 * along - 0.532 * across, y, -30 + 0.532 * along + 0.847 * across);
	const motion = shot([0.38, 1.96, 3.65], [0, 0.62, 0], 39);
	doc.camera = opening;
	doc.cameraKeys = [
		key(0, opening),
		key(1.3, opening),
		key(3.9, shot([-1.17, 0.64, 0.33], [-1.378, 0.016, 0], 37), 'ease-in-out'),
		key(5.8, close, 'ease-in-out'),
		key(7, close),
		key(7.85, shot([-1.265, 0.642, 0.25], [-1.24, 0.013, 0], 38), 'ease-in-out'),
		key(9.2, shot([0.085, 0.51, 0.214], [0.008, 0.012, 0], 38), 'ease-in-out'),
		key(10.8, painted, 'ease-in-out'),
		key(11.9, painted),
		key(14.8, shot([0.8, 3.85, 2.5], [0, 0.44, 0], 45), 'ease-in-out'),
		key(17, doll, 'ease-in-out'),
		key(19, doll),
		key(23.4, shot([-1.5, 2.6, 4.24], [0, 1.1, 0])),
		key(28, camera),
		key(30, camera),
		key(40, table),
		key(42, table),
		key(47.8, quiet),
		key(48, pillarView, 'cut'),
		key(49, pillarView),
		key(54, shot([-4.15, 3.67, -8.84], [2.19, 2.91, 0.33], 43)),
		...dublinFlight(dublinMap, arrival, dublinView),
		key(streetLevel, dublinView),
		...(street
			? [
					key(
						streetLevel + 1.9,
						shot(bridge(1.4, 2.4, 2.12), bridge(-4.2, 0, 1.58), 37),
						'ease-in-out'
					),
					key(
						streetLevel + 5.2,
						shot(bridge(4.05, 1.4, 1.94), bridge(-0.2, 0.2, 1.51), 39),
						'linear'
					),
					key(
						streetLevel + 8.3,
						shot(bridge(4.9, 5.2, 2.25), bridge(2.8, 0, 1.48), 40),
						'ease-in-out'
					)
				]
			: [
					key(streetLevel + 3, shot([14, 8, -27], [1, 6, -2], 41), 'ease-in-out'),
					key(streetLevel + 7, shot([-10, 7, -27], [0, 6, -2], 41), 'linear')
				]),
		key(morning, dublinView, 'ease-in-out'),
		// Hold the view so the movement of the shadows is easy to compare.
		key(morning + 8.5, dublinView),
		key(morning + 11.5, dublinClose, 'ease-in-out'),
		key(clockwork, motion, 'cut'),
		key(chimes, motion),
		key(closing - 0.01, shot([-1.83, 2.66, 2.82], [0, 0.66, 0], 40), 'ease-in-out'),
		key(closing, quiet, 'cut'),
		key(lastLook, opening)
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
			key(47.5, '#251f20'),
			key(48, '#24251a', 'cut'),
			key(arrival, '#dac4ad', 'cut'),
			key(morning, '#dac4ad'),
			key(morning + 4.5, '#adc9db', 'linear'),
			key(morning + 8, '#aac2d0', 'linear'),
			key(morning + 10.5, '#ebbb92', 'linear'),
			key(morning + 11.5, '#d98567', 'linear'),
			key(morning + 12.5, '#665471', 'linear'),
			key(morning + 13.5, '#263754', 'linear'),
			key(night, '#172640', 'ease-out'),
			key(clockwork, '#102f39', 'cut'),
			key(closing, '#34271f', 'cut')
		],
		keyAzimuth: [key(0, -30), key(7, 68), key(17, -34), key(28, -63), key(40, 50), key(48, -22)],
		keyElevation: [key(0, 60), key(7, 27), key(17, 58), key(28, 42), key(40, 66), key(48, 48)],
		ambient: [
			key(0, 0.62),
			key(7, 0.68),
			key(17, 0.78),
			key(28, 0.82),
			key(40, 0.72),
			key(48, 0.55),
			key(arrival, 0.68, 'cut'),
			key(morning + 9, 0.68),
			key(morning + 11.5, 0.65, 'linear'),
			key(morning + 13, 0.6, 'linear'),
			key(night, 0.55, 'ease-out'),
			key(clockwork, 0.9, 'cut'),
			key(closing, 0.62, 'cut')
		],
		exposure: [
			key(0, 1),
			key(arrival, 1.22, 'cut'),
			key(morning + 10, 1.22),
			key(night, 1.15, 'ease-in-out'),
			key(clockwork, 1, 'cut')
		],
		// The renderer also attenuates direct light by solar elevation.
		keyIntensity: [
			key(0, 1.15),
			key(arrival, 4, 'cut'),
			key(morning, 4),
			key(morning + 4, 2.45),
			key(morning + 9, 4),
			key(clockwork, 1.15, 'cut')
		],
		north: [key(0, 0), key(arrival, dublinMap.heading, 'cut'), key(clockwork, 0, 'cut')],
		location: [key(0, null), key(arrival, dublinLocation), key(clockwork, null)],
		sun: [key(0, null), key(arrival, sunlight), key(clockwork, null)]
	};

	const codex = createSequenceInstance(
		'codex',
		{ kind: 'catalogue', id: 'pure3d-codex-cospi-14-1' },
		'Codex Cospi'
	);
	codex.tracks = {
		visible: [key(0, true), key(14.7, false), key(32.4, true)],
		opacity: [key(0, 1), key(12, 1), key(14.7, 0), key(32.4, 0), key(37, 1), key(49, 1)],
		position: [
			key(0, zero),
			key(12, zero),
			key(14.7, point(-1.5, -0.45, -0.4)),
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
		visible: [key(0, false), key(12.1, true), key(24.3, false), key(32.2, true), key(46.1, false)],
		opacity: [
			key(0, 0),
			key(12.1, 0),
			key(15, 1),
			key(20, 1),
			key(24.3, 0),
			key(32.2, 0),
			key(37.8, 1),
			key(42, 1),
			key(46.1, 0)
		],
		position: [
			key(0, dollAt(point(1.7, 0.12, 0.1), 0.098, -22)),
			key(12.2, dollAt(point(1.7, 0.12, 0.1), 0.098, -22)),
			key(16, dollAt(point(0, 0.48, 0), 0.098, 6)),
			key(19, dollAt(point(0, 0.48, 0), 0.098, 6)),
			key(24.3, dollAt(point(-1.8, 0.2, 0), 0.098, 6)),
			key(32.2, dollAt(point(-1.95, 0.25, -0.8), 0.071, 6), 'cut'),
			key(40, dollAt(point(-1.22, 0.32, -0.6), 0.071, 6)),
			key(42, dollAt(point(-1.22, 0.32, -0.6), 0.071, 6)),
			key(46.1, dollAt(point(-1.61, 0.2, -0.8), 0.071, 6))
		],
		rotation: [key(0, point(0, -22, 0)), key(12.2, point(0, -22, 0)), key(16, point(0, 6, 0))],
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
	// Separate scenes share one ruler. Hard cuts keep unrelated coordinate systems apart.
	doc.sunTimeKeys = [
		key(morning, Date.UTC(1916, 3, 26, 8)),
		key(night, Date.UTC(1916, 3, 26, 23), 'linear')
	];
	codex.tracks.visible?.push(key(48, false), key(closing, true));
	const chapter = (id: string, asset: string, name: string, start: number, end: number) => {
		const item = createSequenceInstance(id, { kind: 'catalogue', id: asset }, name);
		item.baseline.visible = false;
		item.tracks.visible = [key(0, false), key(start, true), key(end, false)];
		return item;
	};
	const pillar = chapter('pillar', 'supersplat-623a62c9', 'Ancient Pillar', 48, arrival);
	const road = chapter(
		'street',
		street ? 'studio-local-street' : 'northumberland-road',
		street ? 'Clanwilliam House and surroundings' : '25 Northumberland Road',
		arrival,
		clockwork
	);
	const orrery = chapter('instrument', 'studio-orrery', 'Clockwork orrery', clockwork, closing);
	orrery.tracks.animation = [
		key(clockwork, { clip: 'Clockwork', speed: 1, offset: 0, loop: true })
	];
	doc.instances = [codex, baby, guest, pillar, road, orrery];
	if (street) {
		const figures = chapter(
			'figures',
			'studio-crossing',
			'Soldiers on the bridge',
			streetLevel,
			morning
		);
		figures.baseline.position = bridge(0, 0, 0);
		figures.baseline.rotation = point(0, (Math.atan2(0.847, 0.532) * 180) / Math.PI, 0);
		figures.tracks.animation = [
			key(streetLevel, { clip: 'Crossing', speed: 1, offset: 0, loop: false })
		];
		doc.instances.push(figures);
	}
	// The older house defaults to metallic surfaces, which read black without its Voyager reflections.
	if (!street) doc.visual = { materials: { street: { metalness: 0 } } };
	// Open the direct Dublin demo with the same study ready to edit in Scene setup.
	// Every affected timeline track has an explicit initial key, so playback stays identical.
	if (start === 'dublin') {
		codex.baseline.visible = false;
		road.baseline.visible = true;
		doc.camera = dublinView;
		Object.assign(doc.environment, {
			location: dublinLocation,
			north: dublinMap.heading,
			sun: sunlight,
			background: '#dac4ad',
			ambient: 0.68,
			keyIntensity: 4,
			exposure: 1.22
		});
	}
	doc.audio = [
		{
			id: 'chimes',
			stopId: 'motion',
			start: chimes,
			end: closing,
			mode: 'spatial',
			instanceId: 'instrument',
			position: [-1.22, 0.52, 0],
			radius: 3,
			url: 'https://pure3d.eu/studio-media/bell.wav',
			volume: 0.75,
			loop: false,
			credit: 'Original synthesised sound for PURE3D Studio',
			transcript: 'Three low chimes from one side of the base.'
		},
		{
			id: 'keys',
			stopId: 'motion',
			start: chimes,
			end: closing,
			mode: 'spatial',
			instanceId: 'instrument',
			position: [1.22, 0.52, 0],
			radius: 3,
			url: 'https://pure3d.eu/studio-media/keys.wav',
			volume: 0.58,
			loop: false,
			credit: 'Original synthesised sound for PURE3D Studio',
			transcript: 'Higher notes answer from the opposite side.'
		}
	];
	doc.stops = [
		{ id: 'opening', label: 'Let your eye settle', time: 0, mode: 'continue' },
		{ id: 'fold', label: 'Read the grid', time: 7, mode: 'wait' },
		{ id: 'paint', label: 'Across the folds', time: 10.8, mode: 'wait' },
		{ id: 'doll', label: 'Turn the object', time: 17, mode: 'wait' },
		{ id: 'lens', label: 'Behind the lens', time: 28, mode: 'wait' },
		{ id: 'comparison', label: 'A table of evidence', time: 40, mode: 'wait' },
		{ id: 'pillar', label: 'Ancient Pillar', time: 49, mode: 'wait' },
		{
			id: 'map',
			label: 'Place in Maastricht',
			time: 54,
			mode: 'wait',
			map: {
				instanceId: 'pillar',
				place: 'Maastricht',
				latitude: 50.8497,
				longitude: 5.6909,
				heading: 34,
				scale: 3
			}
		},
		{
			id: 'dublin',
			label: 'Dublin from above',
			time: arrival,
			mode: 'wait',
			map: { ...dublinMap, flyIn: { atlas: 'dublin', duration: flightDuration } }
		},
		{
			id: 'walk',
			label: street ? 'Crossing the bridge' : 'At the house',
			time: streetLevel,
			mode: 'continue'
		},
		{
			id: 'sunlight',
			label: 'Dublin in sunlight',
			time: morning,
			mode: 'continue',
			map: dublinMap
		},
		{ id: 'night', label: 'Dublin after dark', time: night, mode: 'wait', map: { ...dublinMap } },
		{ id: 'motion', label: 'Clockwork and sound', time: chimes, mode: 'wait' },
		{ id: 'quiet', label: 'Leave room for another look', time: lastLook, mode: 'wait' }
	];
	const storyBeats = [
		[
			'opening',
			0,
			5.6,
			'Codex Cospi',
			'Follow the folded strip to the painted grid at its left end.',
			'Follow the folded strip to the <strong>painted grid</strong> at its left end.'
		],
		[
			'fold',
			5.6,
			8,
			'Inside the grid',
			'Follow one row of painted signs. Select Next to cross the folds to another page.',
			'Follow one row of painted signs. Select <strong>Next</strong> to cross the folds to another page.'
		],
		[
			'paint',
			8,
			13.9,
			'A different rhythm',
			'Compare the space around these figures with the small repeating cells on the first page.',
			'Compare the space around these figures with the <strong>small repeating cells</strong> on the first page.'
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
			'pillar',
			48,
			53.99,
			'A pillar made of light',
			'Orbit the pillar. A million overlapping Gaussian splats hold the colour and light of the original photographs.',
			'Orbit the stone. Over a million Gaussian splats hold the colour and light of the original photographs.'
		],
		[
			'map',
			54,
			arrival,
			'A change of place',
			'Open the 3D map to try this pillar in Maastricht. Its position and size are illustrative.',
			'Try <strong>North up / top</strong> and <strong>Pitch map</strong>. Maastricht is an illustrative setting for this capture.'
		],
		[
			'dublin',
			arrival,
			streetLevel,
			'Dublin from above',
			'Select Next to descend from the satellite view to Northumberland Road. The map shows modern Dublin.',
			'Select <strong>Next</strong> to descend from the modern city into Dublin on <strong>26 April 1916</strong>.'
		],
		[
			'walk',
			streetLevel,
			morning,
			street ? 'Crossing the bridge' : 'At 25 Northumberland Road',
			street
				? 'Illustrative reconstruction. These figures, paths and timings are imagined.'
				: 'Follow the façade before the light changes.',
			street
				? '<strong>Illustrative reconstruction.</strong> The soldiers, their paths and their timing are imagined.'
				: 'Follow the façade before the light changes.'
		],
		[
			'sunlight',
			morning,
			night,
			'The Battle at 25 Northumberland Road',
			'Watch the shadows move from 08:00 to 23:00 UTC. Use 3D map to compare with modern Dublin.',
			'Watch the shadows move from <strong>08:00 to 23:00 UTC</strong>. Use <strong>3D map</strong> to compare with modern Dublin.'
		],
		[
			'night',
			night,
			clockwork,
			'Dublin after dark',
			'The tour pauses at 23:00 UTC. Drag the clock to explore the light. Select Next for Clockwork and sound.',
			'The tour pauses at <strong>23:00 UTC</strong>. Drag the clock to explore the light. Select <strong>Next</strong> for Clockwork and sound.'
		],
		[
			'motion',
			clockwork,
			closing,
			'A mechanism you can hear',
			'Enable audio, then select Next. Listen on headphones as the low and high notes answer each other.',
			'<strong>Enable audio</strong>, then select <strong>Next</strong>. Orbit the moving orrery to hear chimes from opposite sides of its base.'
		],
		[
			'quiet',
			closing,
			doc.duration,
			'Where would you look next?',
			'The stage settles on the manuscript. Open Tour, select the last camera key in the timeline and make your own closing view.',
			'In <strong>Tour</strong>, change the last camera key. What would you show if the reader could hear an archival voice at each location?'
		]
	] as const;
	const pillarSource = {
		source: 'https://superspl.at/scene/623a62c9',
		citation:
			'Ancient Pillar by Kirill Mitsurov (don_siamese). CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/ · New viewpoint and placement.'
	};
	const dublinSource = {
		source: 'https://pure3d.eu/editions/9jg8xfo1rdqesyz',
		citation: street
			? 'Private Clanwilliam House study with reduced textures. Related public edition linked separately. All rights reserved.'
			: 'Susan Schreibman, Kelly Gillikin Schoueri, John Kaulakis, Luca Moine and Sandra Martinez Bohme. All rights reserved.'
	};
	const sources: Record<string, { source?: string; citation?: string }> = {
		opening: { source: codexSource, citation: codexCredit },
		fold: { source: codexSource, citation: codexCredit },
		paint: { source: codexSource, citation: codexCredit },
		doll: { source: dollSource, citation: dollCredit },
		lens: { source: cameraSource, citation: cameraCredit },
		pillar: pillarSource,
		map: pillarSource,
		dublin: {
			...dublinSource,
			citation:
				dublinSource.citation +
				' Modern aerial mosaic adapted from Laefer et al., Dublin City survey, 2015. CC BY 4.0 · https://doi.org/10.17609/N8MQ0N. Approximate alignment.'
		},
		walk: street
			? {
					...dublinSource,
					citation:
						dublinSource.citation +
						' Walking motion adapted from the CMU Graphics Lab Motion Capture Database, NSF EIA-0196217. Faces and hands adapted from MakeHuman (CC0).'
				}
			: dublinSource,
		sunlight: dublinSource,
		night: dublinSource,
		motion: {
			citation:
				'Original PURE3D Studio animation and synthesised chimes. Illustrative proportions and motion.'
		}
	};
	doc.story = storyBeats.map(([id, start, end, title, text, html]) => ({
		id: `${id}-story`,
		stopId: id,
		start,
		end,
		title,
		text,
		html: `<p>${html}</p>`,
		...sources[id]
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
				title: 'What could the next edition do?',
				lead: 'Try another ending or sketch a new research question.',
				text: 'Open Tour and select the last step. Frame a different ending and capture a camera key. In the step list, try a new story or move the last pause. Future studies could compare two reconstructions at surveyed coordinates or link oral histories to locations. Draft saves stay local.',
				html: `<p>Open <strong>Tour</strong> and select the last step. Frame a different ending and record a new camera key. Use the step list beside it to link your own article or change when the tour pauses.</p><p><strong>Future studies</strong> could compare two reconstructions at surveyed coordinates or bring oral histories back to the places where they were recorded.</p><p>Look back at the <a href="${codexSource}">Codex Cospi</a>, <a href="${dollSource}">Baby Doll</a> and <a href="${cameraSource}">guest camera</a> sources. The display scale, light and spacing in this tour are editorial choices.</p>`,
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
			{ stopId: 'paint', visibleTags: [] },
			{ stopId: 'doll', visibleTags: ['Doll'] },
			{ stopId: 'lens', visibleTags: ['Camera'] },
			{ stopId: 'comparison', visibleTags: ['Doll', 'Camera', 'Table'] },
			...['pillar', 'map', 'dublin', 'walk', 'sunlight', 'night', 'motion'].map((stopId) => ({
				stopId,
				visibleTags: []
			})),
			{ stopId: 'quiet', articleId: 'studio-notes', placement: 'side', visibleTags: [] }
		]
	};
	return doc;
}
