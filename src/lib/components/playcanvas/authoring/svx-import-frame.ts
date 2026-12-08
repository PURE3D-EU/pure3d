import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Camera, Point } from './tour-model';
import { array, object } from './svx-import-content';

const point = (value: unknown): value is Point =>
	Array.isArray(value) &&
	value.length === 3 &&
	value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e9);
const vector = (value: Point) => new Vector3(...value);
const asPoint = (value: Vector3): Point | null => {
	const result = value.toArray();
	return point(result) ? result : null;
};

function transform(node: Record<string, unknown>, state: Map<string, unknown>, index: number) {
	// Matrix-authored nodes need decomposition before applying component snapshots.
	if (node.matrix !== undefined) return null;
	const position = state.get(`node/${index}/position`) ?? node.translation ?? [0, 0, 0];
	const scale = state.get(`node/${index}/scale`) ?? node.scale ?? [1, 1, 1];
	const rotation = state.get(`node/${index}/rotation`);
	const quaternion = node.rotation ?? [0, 0, 0, 1];
	if (!point(position) || !point(scale) || scale.some((v) => v === 0)) return null;
	const q = new Quaternion();
	if (rotation !== undefined) {
		if (!point(rotation)) return null;
		q.setFromEuler(new Euler(...(rotation.map((v) => (v * Math.PI) / 180) as Point), 'XYZ'));
	} else {
		if (
			!Array.isArray(quaternion) ||
			quaternion.length !== 4 ||
			!quaternion.every((n) => typeof n === 'number' && Number.isFinite(n)) ||
			Math.abs(Math.hypot(...quaternion) - 1) > 0.001
		)
			return null;
		q.fromArray(quaternion).normalize();
	}
	return new Matrix4().compose(vector(position), q, vector(scale));
}

/**
 * Native viewport displays the first Web3D GLB without SVX transforms.
 * Voyager CVModel2 composes unitScale * translation, quaternion, unitScale.
 * Annotation positions already include that model translation/rotation in model units;
 * they are NOT raw mesh coordinates. CameraController uses a ZYX orbit matrix.
 */
export function sourceFrame(source: Record<string, unknown>, sceneIndex: number) {
	const scenes = array(source.scenes);
	const scene = object(scenes[sceneIndex]);
	const nodes = array(source.nodes);
	const models = array(source.models);
	const paths: { model: number; path: number[] }[] = [];
	const pending = array(scene.nodes).map((id) => ({ id, path: [] as number[] }));
	const seen = new Set<number>();
	let ambiguous = false;
	for (let cursor = 0; cursor < pending.length; cursor++) {
		const { id, path } = pending[cursor];
		if (typeof id !== 'number' || !Number.isInteger(id) || !nodes[id] || seen.has(id)) {
			ambiguous = true;
			continue;
		}
		seen.add(id);
		const node = object(nodes[id]);
		const nextPath = [...path, id];
		if (typeof node.model === 'number') paths.push({ model: node.model, path: nextPath });
		for (const child of array(node.children)) pending.push({ id: child, path: nextPath });
	}
	const selected = paths.length === 1 && !ambiguous ? paths[0] : null;
	const model = object(models[selected?.model ?? -1]);
	// Only these conversions are needed by the inspected sources and have verified Voyager semantics.
	const units: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1 };
	const localUnit = units[String(model.units ?? 'cm')];
	const sceneUnit = units[String(scene.units ?? 'cm')];
	const modelMatrix = transform(model, new Map(), -1);
	const valid =
		!!selected &&
		Number.isInteger(selected.model) &&
		selected.model >= 0 &&
		!!models[selected.model] &&
		!!localUnit &&
		!!sceneUnit &&
		!!modelMatrix;
	const anchor = (value: unknown): Point | null =>
		valid && point(value)
			? asPoint(vector(value).applyMatrix4(modelMatrix!.clone().invert()))
			: null;
	const camera = (state: Map<string, unknown>, setup: Record<string, unknown>): Camera | null => {
		if (!valid) return null;
		const navigation = object(setup.navigation);
		if (navigation.type !== 'Orbit' || navigation.enabled !== true) return null;
		const cameras = array(source.cameras);
		if (cameras.length !== 1 || object(cameras[0]).type !== 'perspective') return null;
		// The orbit controller writes a camera-local matrix. Nested camera frames are unsupported.
		const cameraRoots = array(scene.nodes).filter((id) => object(nodes[Number(id)]).camera === 0);
		if (cameraRoots.length !== 1) return null;
		const prefix = `scenes/${sceneIndex}/setup/navigation/`;
		if (state.has(`${prefix}projection`) || state.get(`${prefix}enabled`) === false) return null;
		const orbit = state.get(`${prefix}orbit`) ?? object(navigation.orbit).orbit;
		const offset = state.get(`${prefix}offset`) ?? object(navigation.orbit).offset;
		if (!point(orbit) || !point(offset) || offset[2] <= 0) return null;
		// Native Camera has no roll/up or projection fields; retain only representable aims.
		if (Math.abs(orbit[2]) > 1e-6) return null;
		let world = new Matrix4();
		for (const id of selected!.path) {
			const matrix = transform(object(nodes[id]), state, id);
			if (!matrix) return null;
			world.multiply(matrix);
		}
		const scale = localUnit / sceneUnit;
		const scaledModel = modelMatrix!.clone();
		scaledModel.premultiply(new Matrix4().makeScale(scale, scale, scale));
		world.multiply(scaledModel);
		if (Math.abs(world.determinant()) < 1e-15) return null;
		const inverse = world.invert();
		const rotation = new Quaternion().setFromEuler(
			new Euler(...(orbit.map((v) => (v * Math.PI) / 180) as Point), 'ZYX')
		);
		const position = asPoint(vector(offset).applyQuaternion(rotation).applyMatrix4(inverse));
		const target = asPoint(
			new Vector3(offset[0], offset[1], 0).applyQuaternion(rotation).applyMatrix4(inverse)
		);
		if (!position || !target) return null;
		return { position, target };
	};
	return { modelIndex: selected?.model ?? null, anchor, camera, valid };
}
