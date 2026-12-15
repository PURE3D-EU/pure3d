import type { SequenceLight, SequenceSunLight } from '../svx-scene/lights';
import { choices, item, type Row } from './fields';
import type { SnapshotAdapter, SnapshotField, SnapshotItem, SnapshotTrack } from './types';

const axis = choices('Section axis', ['x', 'y', 'z']);
const position = { label: 'Section position', min: 0, max: 1 };
const materials = ['clay', 'xray', 'wireframe', 'normals'];

function lightFields(row: Row<SequenceLight>): SnapshotField[] {
	const fields = row.fields({ enabled: 'Enabled', followCameraYaw: 'Follow camera yaw' });
	if (row.value.type === 'sun') {
		const source = row as Row<SequenceSunLight>;
		fields.push(
			...source.at('sun')!.fields({
				instant: 'Solar instant (ISO)',
				timeZone: 'Time zone',
				latitude: 'Latitude',
				longitude: 'Longitude',
				intensityFactor: 'Intensity factor'
			}),
			...source.fields({ castShadows: 'Cast shadows', shadowIntensity: 'Shadow intensity' }),
			...(source
				.at('solarOverrides')
				?.fields({ colour: 'Override colour', intensity: 'Override intensity' }) ?? [])
		);
	} else {
		fields.push(...row.fields({ colour: 'Colour', intensity: 'Intensity' }));
		if (row.value.type === 'point') {
			const point = row as Row<Extract<SequenceLight, { type: 'point' }>>;
			fields.push(...point.fields({ position: 'Position', range: 'Range' }));
		} else {
			const directional = row as Row<Extract<SequenceLight, { type: 'directional' }>>;
			fields.push(
				...directional.fields({
					direction: 'Direction',
					castShadows: 'Cast shadows',
					shadowIntensity: 'Shadow intensity'
				})
			);
		}
	}
	return fields;
}

export const surroundings: SnapshotAdapter = (scene, steps) => {
	const environment: SnapshotItem[] = [];
	const sun: SnapshotItem[] = [];
	const sections: SnapshotItem[] = [];
	const measurements: SnapshotItem[] = [];
	const lights = new Map<number, SnapshotTrack>();
	const rows = [
		{ stopId: null, environment: scene.at('environment'), visual: scene.at('visual') },
		...steps.map((step) => ({
			stopId: step.value.id,
			environment: step.at('environment'),
			visual: step.at('visual')
		}))
	];
	for (const { stopId, environment: settings, visual } of rows) {
		environment.push(
			...item(
				stopId,
				'Environment',
				settings?.fields({
					background: 'Background',
					ambient: 'Ambient light',
					exposure: 'Exposure',
					keyIntensity: 'Key intensity',
					keyAzimuth: 'Key azimuth',
					keyElevation: 'Key elevation',
					grid: 'Grid',
					ground: 'Ground',
					north: 'North offset'
				}),
				visual?.fields({
					gridColour: 'Grid colour',
					gridOpacity: 'Grid opacity',
					toneMapping: 'Tone mapping',
					shader: choices('Shader', ['default', ...materials])
				}),
				visual?.at('backdrop')?.fields({ edge: 'Backdrop edge' }),
				visual?.at('floor')?.fields({
					colour: 'Floor colour',
					opacity: 'Floor opacity',
					position: 'Floor position'
				}),
				visual?.at('ibl')?.fields({
					enabled: 'Image-based lighting',
					intensity: 'Intensity',
					rotation: 'Rotation'
				})
			)
		);
		sun.push(
			...item(
				stopId,
				'Solar settings',
				settings?.at('location')?.fields({
					latitude: 'Latitude',
					longitude: 'Longitude'
				}),
				settings?.at('sun')?.fields({
					enabled: 'Simulated sun',
					date: 'Date',
					minutesUTC: { label: 'UTC minute', min: 0, max: 1439, step: 1 },
					castShadows: 'Cast shadows',
					shadowIntensity: 'Shadow intensity',
					showPath: 'Show path',
					showInReader: 'Show in reader'
				})
			)
		);
		sections.push(
			...item(
				stopId,
				'Clipping',
				visual?.at('section')?.fields({
					enabled: 'Section enabled',
					axis,
					position,
					invert: 'Invert'
				}),
				visual?.at('clip')?.fields({ near: 'Near plane', far: 'Far plane' })
			)
		);
		measurements.push(
			...item(
				stopId,
				'Measurement',
				visual?.at('tape')?.fields({
					enabled: 'Show measurement',
					from: 'Start (m)',
					to: 'End (m)',
					fromDirection: 'Start direction',
					toDirection: 'End direction'
				})
			)
		);
		const rig = visual?.at('lights');
		if (!rig) continue;
		for (const [index, light] of rig.value.entries()) {
			const { id, type } = light;
			const track: SnapshotTrack = lights.get(id) ?? {
				id: `light:${id}`,
				kind: type === 'sun' ? 'sun' : 'environment',
				label: `${type === 'sun' ? 'Sun' : 'Light'} · ${id}`,
				items: []
			};
			track.items.push(
				...item(stopId, light.enabled ? 'Enabled' : 'Disabled', lightFields(rig.at(index)!))
			);
			lights.set(id, track);
		}
	}
	return [
		{ id: 'environment', kind: 'environment', label: 'Environment', items: environment },
		{ id: 'sun', kind: 'sun', label: 'Sun and location', items: sun },
		...lights.values(),
		{ id: 'clip', kind: 'inspection', label: 'Clipping', items: sections },
		{ id: 'tape', kind: 'inspection', label: 'Measurements', items: measurements }
	];
};

export const inspections: SnapshotAdapter = (scene, steps) => {
	const byStop = scene.at('inspection')?.at('byStop');
	if (!byStop) return [];
	return scene.value.instances.map(({ id, label }) => ({
		id: `inspection:${id}`,
		instanceId: id,
		kind: 'inspection',
		label: `${label} · Inspection`,
		items: steps.flatMap((step) => {
			const object = byStop.at(step.value.id)?.at('objects')?.at(id);
			const tape = object?.at('tape');
			return item(
				step.value.id,
				'Inspection',
				object?.fields({ material: choices('Material', materials) }),
				object?.at('clip')?.fields({ axis, position, invert: 'Invert' }),
				tape?.fields(['Start (source units)', 'End (source units)'])
			);
		})
	}));
};
