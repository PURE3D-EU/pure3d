import { MAX_SEQUENCE_SECONDS, type SequenceCamera, type SequencePoint } from '../sequence-model';
import { cameraBasis } from '../stage-orientation';
import { SVX_CURVES } from '../svx-transition';
import { choices, item, tagField, type Row } from './fields';
import type { SnapshotAdapter, SnapshotTrack } from './types';

export const transitions: SnapshotAdapter = (_, steps) => [
	{
		id: 'transition',
		kind: 'transition',
		label: 'Transitions',
		items: steps.flatMap((step) => {
			const transition = step.at('transition');
			if (!transition || step.value.time !== null) return [];
			const { curve, duration } = transition.value;
			return item(
				step.value.id,
				`${duration} s · ${curve}`,
				transition.fields({
					duration: { label: 'Duration (seconds)', min: 0, max: MAX_SEQUENCE_SECONDS },
					curve: choices('Easing', SVX_CURVES),
					threshold: { label: 'Switch threshold', min: 0, max: 1 }
				})
			);
		})
	}
];

function cameraFields(camera?: Row<SequenceCamera>, inspection = false) {
	if (!camera) return [];
	const fields = camera.fields({
		position: 'Position',
		target: 'Target',
		fov: { label: 'Field of view (°)', min: inspection ? 5 : 1, max: inspection ? 120 : 150 }
	});
	// Roll is encoded in the camera up vector, not a second rotation channel.
	const up = camera.at('up');
	if (up && !inspection) {
		const basis = cameraBasis({ ...camera.value, up: undefined });
		if (!basis) return fields;
		const dot = (axis: SequencePoint) => axis.reduce((sum, n, i) => sum + n * up.value[i], 0);
		const angle = Math.atan2(dot(basis.right), dot(basis.up));
		fields.push(
			up.field((angle * 180) / Math.PI, { label: 'Roll (°)' }, (degrees) => {
				const radians = (Number(degrees) * Math.PI) / 180;
				return basis.up.map(
					(n, i) => n * Math.cos(radians) + basis.right[i] * Math.sin(radians)
				) as SequencePoint;
			})
		);
	}
	return fields;
}

export const cameras: SnapshotAdapter = (scene, steps) => {
	const byStop = scene.at('inspection')?.at('byStop');
	const views = steps.flatMap((step) => {
		const { id, time } = step.value;
		const inspection = byStop?.at(id)?.at('camera');
		const view = inspection ?? step.at('camera');
		const curve = time !== null && !inspection && view ? step.at('cameraEasing') : undefined;
		const easing =
			curve && typeof curve.value === 'string'
				? [
						curve.field(
							curve.value,
							choices('Easing', ['linear', 'cut', 'ease-in', 'ease-out', 'ease-in-out']),
							(value) => value as typeof curve.value
						)
					]
				: [];
		if (curve && typeof curve.value !== 'string') {
			const { points } = curve.value;
			points.forEach((value, i) =>
				easing.push({
					id: `${curve.id}.${i}`,
					label: `Bézier ${['X1', 'Y1', 'X2', 'Y2'][i]}`,
					value,
					min: 0,
					max: 1,
					write: (doc, next) =>
						curve.replace(doc, {
							type: 'cubic-bezier',
							points: points.with(i, Number(next)) as typeof points
						})
				})
			);
		}
		return item(
			id,
			inspection ? 'Inspection view' : 'View',
			cameraFields(view, !!inspection),
			easing,
			step.at('visual')?.fields({ orthographicHeight: 'Orthographic height' })
		);
	});
	return [
		{
			id: 'camera',
			kind: 'camera',
			label: 'Camera',
			items: [
				...item(
					null,
					'Scene camera',
					cameraFields(scene.at('camera')),
					scene.at('visual')?.fields({ orthographicHeight: 'Orthographic height' })
				),
				...views
			]
		}
	];
};

const transform = {
	position: 'Position (m)',
	rotation: 'Rotation (°)',
	scale: { label: 'Scale', min: 0.000001, max: 10000 },
	visible: 'Visible',
	opacity: { label: 'Opacity', min: 0, max: 1 }
};

export const models: SnapshotAdapter = (scene, steps) => {
	const tracks: SnapshotTrack[] = [];
	const instances = scene.at('instances')!;
	const actions = scene.at('sourceActions');
	for (const [index, { id, label }] of instances.value.entries()) {
		const instance = instances.at(index)!;
		const tags = instance.at('modelTags');
		tracks.push({
			id: `model:${id}`,
			kind: 'model',
			label,
			instanceId: id,
			items: [
				...item(
					null,
					'Scene model',
					instance.at('baseline')!.fields(transform),
					tagField(tags?.at('tags'), 'Model tags'),
					tags?.fields({
						hiddenOpacity: 'Tag-hidden opacity',
						materialOverride: 'Tag material override'
					})
				),
				...steps.flatMap((step) => {
					const object = step.at('objects')?.at(id);
					const visible = object?.value.visible;
					const summary = visible === undefined ? 'Model' : visible ? 'Visible' : 'Hidden';
					return item(
						step.value.id,
						summary,
						object?.fields(transform),
						tags && step.at('modelTagOverrides')?.fields({ [id]: 'Tag material override' })
					);
				})
			]
		});
		// Opening actions already play once in the reader. Timed clip ranges remain on their own clock.
		if (actions) {
			for (const [i, action] of actions.value.entries()) {
				if (action.instanceId !== id) continue;
				tracks.push({
					id: `animation:${action.id}`,
					kind: 'animation',
					label: `${label} · Animation`,
					instanceId: id,
					items: item(null, action.clip, actions.at(i)!.fields({ clip: 'On-load clip' }))
				});
			}
		}
	}
	return tracks;
};
