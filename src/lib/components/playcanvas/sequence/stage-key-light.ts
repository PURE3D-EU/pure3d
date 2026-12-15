import type { Application, BoundingBox, Entity } from 'playcanvas';
import { DEFAULT_SHADOW_INTENSITY } from '../authoring/solar';
import type { StageFrame } from './stage-types';

export type StudyLighting = Pick<StageFrame, 'environment' | 'sunDirection'>;

/** Stage and geographic view share the same light in model axes. The map parent supplies yaw. */
export function createStageKeyLight(
	pc: typeof import('playcanvas'),
	app: Application,
	parent: Entity = app.root
) {
	const entity = new pc.Entity('Sequence key light', app);
	entity.addComponent('light', {
		type: 'directional',
		intensity: 1.5,
		shadowResolution: 2048,
		shadowType: pc.SHADOW_PCF3,
		normalOffsetBias: 0.01
	});
	entity.setLocalEulerAngles(45, 30, 0);
	parent.addChild(entity);
	const light = entity.light!;
	const direction = new pc.Vec3();
	const rotation = new pc.Quat();
	return {
		get castShadows() {
			return light.castShadows;
		},
		fit(bounds: BoundingBox) {
			// A street-sized shadow map spans tens of centimetres per texel. Offset the
			// depth slope across the PCF kernel to avoid stripes on grazing surfaces.
			light.shadowBias = bounds.halfExtents.length() > 30 ? 0.16 : 0.05;
			light.shadowBounds = bounds;
		},
		sync({ environment: env, sunDirection: sun }: StudyLighting, useKey = true) {
			entity.enabled = sun ? sun[1] > 0 : useKey;
			const strength = env.sun?.shadowIntensity ?? DEFAULT_SHADOW_INTENSITY;
			light.castShadows =
				!!sun &&
				sun[1] > 0 &&
				env.keyIntensity > 0 &&
				env.sun?.castShadows === true &&
				strength > 0;
			if (!entity.enabled) return;
			light.shadowIntensity = strength;
			if (sun) direction.set(...sun);
			else {
				const azimuth = ((env.keyAzimuth - env.north) * Math.PI) / 180;
				const elevation = (env.keyElevation * Math.PI) / 180;
				direction.set(
					Math.sin(azimuth) * Math.cos(elevation),
					Math.sin(elevation),
					-Math.cos(azimuth) * Math.cos(elevation)
				);
			}
			light.intensity = env.keyIntensity * (sun ? Math.max(0, direction.y) : 1);
			entity.setLocalRotation(
				rotation.setFromDirections(pc.Vec3.DOWN, direction.normalize().mulScalar(-1))
			);
		}
	};
}
