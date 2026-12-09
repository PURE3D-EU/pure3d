import { getVoyagerResourceRoot } from '$lib/utils/asset-urls';
import type { Application, Asset, Texture } from 'playcanvas';
import type { SequenceIbl } from './svx-visual';

// Order verified against CVEnvironment in the deployed Voyager 0.67.0 bundle.
const files = [
	'studio_small_08_1k.hdr',
	'capture_tent_mockup-v2-1k.hdr',
	'spruit_sunrise_1k_HDR.hdr'
] as const;

export function createStageIbl(
	pc: typeof import('playcanvas'),
	app: Application,
	load: (url: string, filename: string) => { result: Promise<Asset>; release: () => void },
	onerror: (failed: boolean) => void
) {
	let entry: ReturnType<typeof load> | undefined;
	let index: SequenceIbl['index'] | undefined;
	let atlas: Texture | undefined;
	let rotation = '';
	let disposed = false;
	const { scene } = app;

	function clear() {
		scene.envAtlas = null;
		atlas?.destroy();
		atlas = undefined;
		entry?.release();
		entry = undefined;
		index = undefined;
		rotation = '';
		scene.skyboxIntensity = 1;
		scene.skyboxRotation = pc.Quat.IDENTITY;
	}

	return {
		sync(settings?: SequenceIbl) {
			if (disposed) return;
			if (!settings?.enabled || settings.intensity === 0) {
				if (index !== undefined) {
					clear();
					onerror(false);
				}
				return;
			}
			if (index !== settings.index) {
				clear();
				index = settings.index;
				onerror(false);
				const filename = files[index];
				const source = load(`${getVoyagerResourceRoot('0.67.0')}images/${filename}`, filename);
				entry = source;
				void source.result
					.then(({ resource }) => {
						if (disposed || entry !== source) return;
						if (!(resource instanceof pc.Texture)) throw new Error('Unsupported HDR environment.');
						const lighting = pc.EnvLighting.generateLightingSource(resource);
						try {
							atlas = pc.EnvLighting.generateAtlas(lighting);
							scene.envAtlas = atlas;
						} finally {
							lighting.destroy();
						}
					})
					.catch(() => {
						if (!disposed && entry === source) onerror(true);
					})
					.finally(() => {
						if (entry === source) {
							entry = undefined;
							source.release();
						}
					});
			}
			scene.skyboxIntensity = settings.intensity;
			const key = settings.rotation.join(':');
			if (rotation !== key) {
				rotation = key;
				const [x, y, z] = settings.rotation;
				// Voyager's environment Euler uses XYZ; PlayCanvas's convenience Euler reverses it.
				scene.skyboxRotation = new pc.Quat()
					.setFromAxisAngle(pc.Vec3.RIGHT, x)
					.mul(new pc.Quat().setFromAxisAngle(pc.Vec3.UP, y))
					.mul(new pc.Quat().setFromAxisAngle(pc.Vec3.BACK, z));
			}
		},
		retry: clear,
		destroy() {
			disposed = true;
			clear();
		}
	};
}
