import type { Application, Entity } from 'playcanvas';
import {
	MAX_DIRECTIONAL_SHADOW_CASTERS,
	sampleSequenceSun,
	type SequenceLight
} from './svx-scene/lights';

type SolarSample = ReturnType<typeof sampleSequenceSun>;
type Slot = { entity: Entity; light: SequenceLight; seen: number; solar?: SolarSample };

// Voyager's distance 0 is unbounded; PlayCanvas local lights need a finite culling range.
const UNBOUNDED_POINT_RANGE = 10_000;
const SHADOW_RESOLUTION = 1024;
const MAX_SHADOW_DISTANCE = 10_000;
const MIN_SHADOW_DISTANCE = 0.001;

export function createStageLights(pc: typeof import('playcanvas'), app: Application) {
	const follow = new pc.Entity('Voyager lights yaw');
	app.root.addChild(follow);
	const slots = new Map<number, Slot>();
	const direction = new pc.Vec3();
	const rotation = new pc.Quat();
	let revision = 0;
	let yaw = 0;
	let shadowDistance = 40;
	let disposed = false;

	return {
		/** Does not own the native key/sun: the caller keeps those only for undefined. */
		sync(lights: SequenceLight[] | undefined) {
			if (disposed) return;
			revision++;
			let casters = 0;
			for (const light of lights ?? []) {
				let slot = slots.get(light.id);
				const parent = light.followCameraYaw ? follow : app.root;
				if (slot && slot.light.type !== light.type) {
					slot.entity.destroy();
					slot = undefined;
				}
				if (!slot) {
					const entity = new pc.Entity(`Voyager light ${light.id}`);
					entity.addComponent('light', {
						type: light.type === 'point' ? 'omni' : 'directional',
						falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED,
						...(light.type !== 'point'
							? { shadowResolution: SHADOW_RESOLUTION, numCascades: 1 }
							: {})
					});
					parent.addChild(entity);
					slot = { entity, light, seen: 0 };
					slots.set(light.id, slot);
				}
				const previous = slot.seen ? slot.light : undefined;
				const previousSolar = slot.solar;
				let solar: SolarSample | undefined;
				if (light.type === 'sun')
					solar =
						previousSolar &&
						previous?.type === 'sun' &&
						previous.sun === light.sun &&
						previous.solarBasis === light.solarBasis &&
						previous.solarOverrides === light.solarOverrides
							? previousSolar
							: sampleSequenceSun(light);
				const colour = solar?.colour ?? light.colour;
				const intensity = solar?.intensity ?? light.intensity;
				const { entity } = slot;
				const component = entity.light!;
				if (entity.parent !== parent) entity.reparent(parent);
				if (entity.enabled !== light.enabled) entity.enabled = light.enabled;
				if ((previousSolar?.colour ?? previous?.colour) !== colour)
					component.color = new pc.Color().fromString(colour);
				if ((previousSolar?.intensity ?? previous?.intensity) !== intensity) {
					// PlayCanvas decodes intensities below 1 as gamma-encoded values.
					component.intensity = intensity < 1 ? intensity ** (1 / 2.2) : intensity;
				}
				if (light.type !== 'point') {
					const shadowIntensity = light.shadowIntensity ?? 1;
					const castShadows =
						light.enabled &&
						intensity > 0 &&
						light.castShadows === true &&
						shadowIntensity > 0 &&
						casters < MAX_DIRECTIONAL_SHADOW_CASTERS;
					if (castShadows) {
						casters++;
						if (component.shadowIntensity !== shadowIntensity)
							component.shadowIntensity = shadowIntensity;
						if (component.shadowDistance !== shadowDistance)
							component.shadowDistance = shadowDistance;
					}
					// Disabling the flag releases the native map even when the light entity is reused.
					if (component.castShadows !== castShadows) component.castShadows = castShadows;
					const rays = solar?.direction ?? (light.type === 'directional' ? light.direction : null);
					const oldRays = previousSolar?.direction ??
						(previous?.type === 'directional' ? previous.direction : undefined);
					if (rays && (!oldRays || rays.some((value, i) => value !== oldRays[i])))
						entity.setLocalRotation(
							rotation.setFromDirections(pc.Vec3.DOWN, direction.set(...rays).normalize())
						);
				} else {
					if (previous?.type !== 'point' || previous.range !== light.range)
						component.range = light.range || UNBOUNDED_POINT_RANGE;
					if (
						previous?.type !== 'point' ||
						light.position.some((value, i) => value !== previous.position[i])
					)
						entity.setLocalPosition(...light.position);
				}
				slot.solar = solar;
				slot.light = light;
				slot.seen = revision;
			}
			for (const [id, slot] of slots) {
				if (slot.seen === revision) continue;
				slot.entity.destroy();
				slots.delete(id);
			}
		},
		/** Yaw is measured from the camera target towards the camera, about world +Y. */
		updateYaw(yawRad: number) {
			if (disposed || !Number.isFinite(yawRad) || yawRad === yaw) return;
			yaw = yawRad;
			follow.setLocalEulerAngles(0, (yaw * 180) / Math.PI, 0);
		},
		/** A camera-fitted distance in metres, not Voyager's light-space shadow box size. */
		setShadowDistance(distanceMetres: number) {
			if (disposed || !Number.isFinite(distanceMetres)) return;
			const distance = Math.min(
				MAX_SHADOW_DISTANCE,
				Math.max(MIN_SHADOW_DISTANCE, distanceMetres)
			);
			if (distance === shadowDistance) return;
			shadowDistance = distance;
			for (const { entity } of slots.values()) {
				if (entity.light?.castShadows) entity.light.shadowDistance = distance;
			}
		},
		destroy() {
			if (disposed) return;
			disposed = true;
			for (const { entity } of slots.values()) entity.destroy();
			slots.clear();
			follow.destroy();
		}
	};
}
