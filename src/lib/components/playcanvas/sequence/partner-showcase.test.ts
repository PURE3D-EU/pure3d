import { expect, mock, test } from 'bun:test';

mock.module('$app/paths', () => ({ base: '' }));
mock.module('$app/environment', () => ({ dev: true, browser: false }));
mock.module('$env/static/public', () => ({ PUBLIC_ASSET_BASE_URL: '' }));

const { partnerShowcase } = await import('./partner-showcase');
const { evaluateSequence, previewSunTime } = await import('./sequence-evaluate');
const { aerial, aerialCorners, nearDublinSurvey, streetOrigin } = await import('./dublin-aerial');
const { validateSequence } = await import('./sequence-model');
const { pruneTourReferences } = await import('./tour-steps');
const { flightOpacity } = await import('./dublin-flight');
const { stepLanes } = await import('./snapshot-timeline/lanes');
const { projectSnapshotTracks } = await import('./snapshot-tracks');

test('the two Codex stops pause on distinct, legible details before the doll enters', () => {
	const scene = validateSequence(partnerShowcase());
	const closeViews = [7, 10.8].map((time) => {
		const frame = evaluateSequence(scene, time);
		expect(scene.stops.find((stop) => stop.id === frame.activeStopId)?.mode).toBe('wait');
		expect(frame.instances.filter((item) => item.visible).map((item) => item.id)).toEqual([
			'codex'
		]);
		expect(frame.camera!.position[1]).toBeLessThan(0.3);
		return frame.camera!.target[0];
	});
	expect(closeViews[1] - closeViews[0]).toBeGreaterThan(1.7);
});

test('Dublin descends smoothly and clears the map before the street and sun tracks', () => {
	for (const street of [false, true]) {
		const doc = validateSequence(partnerShowcase(street));
		let height = Infinity;
		for (let time = 56; time <= 62.5; time += 0.25) {
			const view = evaluateSequence(doc, time).camera!;
			expect(view.position[1]).toBeLessThan(height);
			height = view.position[1];
		}
		expect(evaluateSequence(doc, 56).camera!.position[1]).toBeGreaterThan(4500);
		expect(evaluateSequence(doc, 62.5).camera).toEqual(evaluateSequence(doc, 63).camera);
		expect(flightOpacity(0)).toBe(1);
		expect(flightOpacity(0.65)).toBe(1);
		expect(flightOpacity(0.785)).toBeCloseTo(0.5);
		expect(flightOpacity(0.92)).toBe(0);
		for (const time of [56, 61, 63, 68, 72.9, 73])
			expect(evaluateSequence(doc, time).sunTimeUTC).toBe(Date.UTC(1916, 3, 26, 8));
		expect(evaluateSequence(doc, 78).sunTimeUTC).toBe(Date.UTC(1916, 3, 26, 13));
	}
});

test('Dublin aerial imagery shares a control point and extent in the flight and map', () => {
	const corners = [
		[0, 0],
		[aerial.width, 0],
		[aerial.width, aerial.height],
		[0, aerial.height]
	];
	aerialCorners.forEach(([longitude, latitude], i) => {
		const [east, south] = streetOrigin({ latitude, longitude });
		expect(east / aerial.resolution + aerial.x).toBeCloseTo(corners[i][0], 5);
		expect(south / aerial.resolution + aerial.y).toBeCloseTo(corners[i][1], 5);
	});
	for (const street of [false, true]) {
		const { stops } = validateSequence(partnerShowcase(street));
		expect(nearDublinSurvey(stops.find((stop) => stop.id === 'dublin')!.map!)).toBe(true);
		expect(nearDublinSurvey(stops.find((stop) => stop.id === 'map')!.map!)).toBe(false);
	}
});

test('the clock previews a full day of light on a fixed tour frame', () => {
	for (const street of [false, true]) {
		const doc = validateSequence(partnerShowcase(street));
		const night = evaluateSequence(doc, 88);
		const original = JSON.stringify(doc);
		const noon = previewSunTime(doc, night, 720);
		const authored = evaluateSequence(doc, 77);
		expect(noon.sunDirection).toEqual(authored.sunDirection);
		expect(noon.environment.background).toBe(authored.environment.background);
		expect(noon.environment.exposure).toBe(authored.environment.exposure);
		expect(noon.environment.keyIntensity).toBe(authored.environment.keyIntensity);
		expect(noon.time).toBe(88);
		expect(noon.activeStopId).toBe('night');
		expect(noon.camera).toBe(night.camera);
		expect(noon.instances).toBe(night.instances);
		expect(noon.activeStory).toBe(night.activeStory);
		expect(noon.activeAudio).toBe(night.activeAudio);
		for (const minute of [0, 1439]) {
			const view = previewSunTime(doc, night, minute);
			expect(view.sunTimeUTC).toBe(Date.UTC(1916, 3, 26, 0, minute));
			expect(view.sunDirection![1]).toBeLessThan(0);
			expect(view.environment.background).toBe(night.environment.background);
		}
		expect(previewSunTime(doc, night, 1440)).toBe(night);
		expect(night.environment.sun?.minutesUTC).toBe(1380);
		expect(JSON.stringify(doc)).toBe(original);
	}
});

test('the bridge clip follows seeks, stays local to the wide scene and ends before the sun moves', async () => {
	const doc = validateSequence(partnerShowcase(true));
	const actorAt = (time: number) =>
		evaluateSequence(doc, time).instances.find((item) => item.id === 'figures');
	expect(actorAt(62.99)?.visible).toBe(false);
	for (const time of [63, 67.75, 72.9, 65]) {
		const actor = actorAt(time);
		expect(actor?.visible).toBe(true);
		expect(actor?.animation).toMatchObject({ clip: 'Crossing', time: time - 63, loop: false });
	}
	expect(actorAt(73)?.visible).toBe(false);
	expect(partnerShowcase(false).instances.some((item) => item.id === 'figures')).toBe(false);
	const bytes = await Bun.file('static/studio-media/crossing.glb').arrayBuffer();
	const length = new DataView(bytes).getUint32(12, true);
	const model = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
	expect(model.animations[0].name).toBe('Crossing');
	expect(model.scenes[0].nodes).toHaveLength(5);
	expect(model.accessors[model.animations[0].samplers[0].input].max[0]).toBe(10);
});

test('timed blocks show inherited camera and model values without creating overrides', () => {
	const scene = validateSequence(partnerShowcase(true));
	const initial = JSON.stringify(scene);
	const groups = stepLanes(scene, projectSnapshotTracks(scene));
	const figures = groups.find(({ track }) => track.instanceId === 'figures')!.items;
	expect(figures.get('walk')).toMatchObject({ label: 'Crossing', fields: [] });
	expect(figures.has('night')).toBe(false);
	expect(groups.find(({ track }) => track.kind === 'camera')?.items.get('dublin')?.label).toContain(
		'43°'
	);
	expect(JSON.stringify(scene)).toBe(initial);
});

test('each step in both showcases has a visible model and a story', () => {
	for (const street of [false, true]) {
		const doc = validateSequence(JSON.parse(JSON.stringify(partnerShowcase(street))));
		expect(doc.stops.length).toBe(14);
		expect(doc.instances.find((item) => item.id === 'street')?.asset.id).toBe(
			street ? 'studio-local-street' : 'northumberland-road'
		);
		for (const stop of doc.stops) {
			const frame = evaluateSequence(doc, stop.time!);
			expect(frame.activeStopId).toBe(stop.id);
			expect(frame.instances.some((instance) => instance.visible && instance.opacity > 0)).toBe(
				true
			);
			expect(
				doc.story.some(
					(cue) => cue.stopId === stop.id && cue.start <= stop.time! && stop.time! < cue.end
				)
			).toBe(true);
		}
	}
});

test('direct Dublin start keeps the same timed tour with moving sunlight confined to Dublin', () => {
	const scene = validateSequence(partnerShowcase(true, 'dublin'));
	const full = validateSequence(partnerShowcase(true));
	expect(scene.environment.sun?.enabled).toBe(true);
	expect(scene.instances.filter((item) => item.baseline.visible).map((item) => item.id)).toEqual([
		'street'
	]);
	for (const at of [0, 7, 17, 28, 40, 49, 54, 56, 60, 63, 68, 73, 78, 82, 85, 88, 89, 90, 100]) {
		const frame = evaluateSequence(scene, at);
		const expected = evaluateSequence(full, at);
		expect(frame.camera).toEqual(expected.camera);
		expect(frame.instances).toEqual(expected.instances);
		expect(frame.environment).toEqual(expected.environment);
		expect(!!frame.sunDirection).toBe(at >= 56 && at < 89);
	}
	expect(evaluateSequence(scene, 56).sunDirection).not.toEqual(
		evaluateSequence(scene, 82).sunDirection
	);
});

test('Dublin pauses after sunset with the street still visible before Clockwork', () => {
	for (const street of [false, true]) {
		const doc = validateSequence(partnerShowcase(street));
		const morning = evaluateSequence(doc, 73);
		const dusk = evaluateSequence(doc, 85);
		const night = evaluateSequence(doc, 88);
		expect(morning.sunTimeUTC).toBe(Date.UTC(1916, 3, 26, 8));
		expect(morning.sunDirection![1]).toBeGreaterThan(0);
		expect(dusk.sunDirection![1]).toBeLessThan(0);
		expect(night.sunTimeUTC).toBe(Date.UTC(1916, 3, 26, 23));
		expect(night.sunDirection![1]).toBeLessThan(dusk.sunDirection![1]);
		expect(night.environment.ambient).toBeLessThan(dusk.environment.ambient);
		expect(dusk.environment.ambient).toBeLessThan(morning.environment.ambient);
		expect(night.environment.exposure).toBeLessThan(morning.environment.exposure);
		expect(night.environment.background).not.toBe(morning.environment.background);
		expect(doc.stops.find((stop) => stop.mode === 'wait' && stop.time! > 56)?.id).toBe('night');
		expect(night.activeStopId).toBe('night');
		expect(night.camera).toEqual(dusk.camera);
		expect(night.instances.filter((item) => item.visible).map((item) => item.id)).toEqual([
			'street'
		]);
		expect(night.activeAudio).toHaveLength(0);
		expect(evaluateSequence(doc, 88.9).environment).toEqual(night.environment);
	}
});

test('the Dublin map, solar north and shadows follow the same model through the flight, sunlight and night', () => {
	for (const street of [true, false]) {
		const scene = validateSequence(JSON.parse(JSON.stringify(partnerShowcase(street, 'dublin'))));
		const map = scene.stops.find((stop) => stop.id === 'dublin')!.map!;
		expect(map.instanceId).toBe('street');
		expect(map.modelOrigin).toBe(true);
		const { flyIn, ...placement } = map;
		expect(flyIn).toEqual({ atlas: 'dublin', duration: 7 });
		expect(scene.stops.find((stop) => stop.id === 'night')?.map).toEqual(placement);
		expect(scene.stops.find((stop) => stop.id === 'sunlight')?.map).toEqual(placement);
		const start = evaluateSequence(scene, 73);
		for (const time of [56, 60, 64, 73, 78, 88]) {
			const { environment } = evaluateSequence(scene, time);
			expect(environment.location).toEqual({ latitude: map.latitude, longitude: map.longitude });
			expect(environment.north).toBeCloseTo(map.heading, 5);
			expect(environment.sun?.castShadows).toBe(true);
			expect(environment.sun?.shadowIntensity).toBe(1);
		}
		expect(start.environment.keyIntensity * start.sunDirection![1]).toBeGreaterThan(1);
		expect(evaluateSequence(scene, 81).camera).toEqual(start.camera);
		expect(evaluateSequence(scene, 89).environment.north).toBe(0);
		expect(evaluateSequence(scene, 89).environment.keyIntensity).toBe(1.15);
		expect(() =>
			validateSequence({
				...scene,
				environment: {
					...scene.environment,
					sun: { ...scene.environment.sun, shadowIntensity: 1.1 }
				}
			})
		).toThrow();
	}
});

test('wide Dublin placement fits the three canal crossings and locates the shared house', () => {
	const placement = (street: boolean) =>
		partnerShowcase(street).stops.find((s) => s.id === 'dublin')!.map!;
	const radians = Math.PI / 180;
	const metres = 6371008.8 * radians;
	const mLon = metres * Math.cos(53.33755 * radians);
	// Local east / south metres relative to McKenny's Bridge, as in the placement fit.
	const position = (street: boolean, x: number, z: number) => {
		const { latitude, longitude, scale, heading } = placement(street);
		const c = Math.cos(heading * radians) * scale;
		const s = Math.sin(heading * radians) * scale;
		return [
			(longitude + 6.2403177) * mLon + c * x - s * z,
			(53.3375543 - latitude) * metres + s * x + c * z
		];
	};
	for (const [x, z, east, south] of [
		[-30.632, -30.397, 0, 0],
		[72.3745, -182.111, -133.19, 146.39],
		[-111.118, 88.172, 104.23, -116.29]
	]) {
		const [e, s] = position(true, x, z);
		expect(Math.hypot(e - east, s - south)).toBeLessThan(1);
	}
	// Centroid of the same 193 wall vertices in each asset. The two axes differ.
	const [e, s] = position(true, -152.22745, -149.12387);
	const [houseE, houseS] = position(false, 4.8305, -0.72199);
	expect(Math.hypot(e - houseE, s - houseS)).toBeLessThan(0.1);
});

test('animation and positional chimes share one clock and stop before the closing step', () => {
	const scene = validateSequence(partnerShowcase());
	const frame = evaluateSequence(scene, 92);
	expect(frame.instances.find((item) => item.id === 'instrument')?.animation).toMatchObject({
		clip: 'Clockwork',
		time: 3
	});
	expect(frame.activeAudio).toHaveLength(2);
	expect(frame.activeAudio.map((cue) => cue.position?.[0])).toEqual([-1.22, 1.22]);
	for (const cue of frame.activeAudio) {
		expect(cue.mode).toBe('spatial');
		expect(cue.instanceId).toBe('instrument');
		expect(cue.transcript.length).toBeGreaterThan(0);
	}
	expect(evaluateSequence(scene, 98).activeAudio).toHaveLength(0);
});

test('map placement round-trips, validates coordinates and follows model removal', () => {
	const scene = validateSequence(partnerShowcase());
	const stop = scene.stops.find((step) => step.id === 'map')!;
	expect(stop.map?.place).toBe('Maastricht');
	expect(stop.map?.instanceId).toBe('pillar');
	expect(
		validateSequence(JSON.parse(JSON.stringify(scene))).stops.find((step) => step.id === 'map')?.map
	).toEqual(stop.map);
	const pruned = pruneTourReferences({
		...scene,
		instances: scene.instances.filter((item) => item.id !== 'pillar')
	});
	expect(pruned.stops.find((step) => step.id === 'map')?.map).toBeUndefined();
	for (const patch of [
		{ latitude: 86 },
		{ longitude: -181 },
		{ scale: 0 },
		{ modelOrigin: 'false' },
		{ instanceId: 'missing' }
	]) {
		expect(() =>
			validateSequence({
				...scene,
				stops: scene.stops.map((step) =>
					step === stop ? { ...stop, map: { ...stop.map, ...patch } } : step
				)
			})
		).toThrow();
	}
});
