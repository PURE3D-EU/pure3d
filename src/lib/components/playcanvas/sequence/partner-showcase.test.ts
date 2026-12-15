import { expect, mock, test } from 'bun:test';

mock.module('$app/paths', () => ({ base: '' }));
mock.module('$app/environment', () => ({ dev: true, browser: false }));
mock.module('$env/static/public', () => ({ PUBLIC_ASSET_BASE_URL: '' }));

const { partnerShowcase } = await import('./partner-showcase');
const { evaluateSequence } = await import('./sequence-evaluate');
const { validateSequence } = await import('./sequence-model');
const { pruneTourReferences } = await import('./tour-steps');

test('each step in both showcases has a visible model and a story', () => {
	for (const street of [false, true]) {
		const doc = validateSequence(JSON.parse(JSON.stringify(partnerShowcase(street))));
		expect(doc.stops.length).toBe(11);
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
	for (const at of [0, 7, 17, 28, 40, 49, 54, 56, 60, 65, 67, 69, 71, 72, 73, 83]) {
		const frame = evaluateSequence(scene, at);
		const expected = evaluateSequence(full, at);
		expect(frame.camera).toEqual(expected.camera);
		expect(frame.instances).toEqual(expected.instances);
		expect(frame.environment).toEqual(expected.environment);
		expect(!!frame.sunDirection).toBe(at >= 55 && at < 72);
	}
	expect(evaluateSequence(scene, 56).sunDirection).not.toEqual(
		evaluateSequence(scene, 65).sunDirection
	);
});

test('Dublin pauses after sunset with the street still visible before Clockwork', () => {
	for (const street of [false, true]) {
		const doc = validateSequence(partnerShowcase(street));
		const morning = evaluateSequence(doc, 56);
		const dusk = evaluateSequence(doc, 68);
		const night = evaluateSequence(doc, 71);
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
		expect(evaluateSequence(doc, 71.9).environment).toEqual(night.environment);
	}
});

test('animation and positional chimes share one clock and stop before the closing step', () => {
	const scene = validateSequence(partnerShowcase());
	const frame = evaluateSequence(scene, 75);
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
	expect(evaluateSequence(scene, 81).activeAudio).toHaveLength(0);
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
