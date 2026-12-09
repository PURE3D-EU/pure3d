import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type {
	SequenceCamera,
	SequenceInstance,
	SequencePoint,
	SequenceTransform
} from '../sequence/sequence-model';
import { array, object, text } from './svx-import-content';

type State = ReadonlyMap<string, unknown>;
export type SvxModelNode = {
	nodeIndex: number;
	modelIndex: number;
	instanceId: string;
	path: readonly number[];
};

const units = new Map([
	['mm', 0.001],
	['cm', 0.01],
	['m', 1]
]);
const nativeUnits = new Map<string, SequenceInstance['sourceUnits']>([
	['mm', 'millimetres'],
	['cm', 'centimetres'],
	['m', 'metres']
]);
const radians = Math.PI / 180;
const finite = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e9;
const tuple = (value: unknown, length: number): value is number[] =>
	Array.isArray(value) && value.length === length && value.every(finite);
const point = (value: unknown): value is SequencePoint => tuple(value, 3);
const vector = (value: SequencePoint) => new Vector3(...value);

function quaternion(value: unknown): Quaternion | null {
	return tuple(value, 4) && Math.abs(Math.hypot(...value) - 1) < 0.001
		? new Quaternion().fromArray(value).normalize()
		: null;
}

function angles(value: unknown, order: 'XYZ' | 'ZYX'): Quaternion | null {
	return point(value)
		? new Quaternion().setFromEuler(new Euler(...value.map((v) => v * radians) as SequencePoint, order))
		: null;
}

function nodeMatrix(node: Record<string, unknown>, id: number, state: State) {
	const matrix = new Matrix4();
	const position = new Vector3();
	const rotation = new Quaternion();
	const scale = new Vector3(1, 1, 1);
	if (node.matrix !== undefined) {
		if (!tuple(node.matrix, 16)) return null;
		matrix.fromArray(node.matrix).decompose(position, rotation, scale);
	} else {
		const p = node.translation ?? [0, 0, 0];
		const q = quaternion(node.rotation ?? [0, 0, 0, 1]);
		const s = node.scale ?? [1, 1, 1];
		if (!point(p) || !q || !point(s)) return null;
		position.fromArray(p);
		rotation.copy(q);
		scale.fromArray(s);
	}
	const p = state.get(`node/${id}/position`) ?? position.toArray();
	const s = state.get(`node/${id}/scale`) ?? scale.toArray();
	const r = state.get(`node/${id}/rotation`);
	const q = r === undefined ? rotation : angles(r, 'XYZ');
	return point(p) && point(s) && q && q.toArray().every(finite)
		? matrix.compose(vector(p), q, vector(s))
		: null;
}

function modelMatrix(model: Record<string, unknown>, id: number, state: State) {
	const p = state.get(`model/${id}/position`) ?? model.translation ?? [0, 0, 0];
	const r = state.get(`model/${id}/rotation`);
	const q = r === undefined ? quaternion(model.rotation ?? [0, 0, 0, 1]) : angles(r, 'ZYX');
	return point(p) && q ? new Matrix4().compose(vector(p), q, new Vector3(1, 1, 1)) : null;
}

export function svxPlacement(source: Record<string, unknown>) {
	const scenes = array(source.scenes);
	const sceneIndex = Number.isInteger(source.scene) ? Number(source.scene) : 0;
	if (!scenes[sceneIndex]) throw new Error('The active Voyager scene is invalid.');
	const scene = object(scenes[sceneIndex]);
	const setup = object(array(source.setups)[Number(scene.setup)]);
	const nodes = array(source.nodes);
	const models = array(source.models);
	if (nodes.length > 2000 || models.length > 2000)
		throw new Error('The active Voyager scene exceeds Studio’s node limit.');
	const paths: { nodeIndex: number; path: number[] }[] = [];
	const modelNodes: SvxModelNode[] = [];
	const pending = array(scene.nodes).map((id) => ({ id, parent: [] as number[] }));
	const seen = new Set<number>();
	for (let cursor = 0; cursor < pending.length; cursor++) {
		const { id, parent } = pending[cursor];
		if (typeof id !== 'number' || !Number.isInteger(id) || !nodes[id] ||
			seen.has(id) || pending.length > 2000 || parent.length >= 100)
			throw new Error('The active Voyager scene has an ambiguous or very deep node graph.');
		seen.add(id);
		const node = object(nodes[id]);
		const path = [...parent, id];
		paths.push({ nodeIndex: id, path });
		if (typeof node.model === 'number' && Number.isInteger(node.model) && models[node.model])
			modelNodes.push({ nodeIndex: id, modelIndex: node.model, instanceId: `svx-node-${id}`, path });
		for (const child of array(node.children)) pending.push({ id: child, parent: path });
	}
	const metre = units.get(text(scene.units) || 'cm');
	const world = (path: readonly number[], state: State) => {
		if (!metre) return null;
		const result = new Matrix4().makeScale(metre, metre, metre);
		for (const id of path) {
			const matrix = nodeMatrix(object(nodes[id]), id, state);
			if (!matrix) return null;
			result.multiply(matrix);
		}
		return result;
	};
	const instance = (node: SvxModelNode, state: State) => {
		const data = object(models[node.modelIndex]);
		const code = text(data.units) || 'cm';
		const metresPerUnit = units.get(code);
		const placement = world(node.path, state);
		const local = modelMatrix(data, node.modelIndex, state);
		if (!metre || !metresPerUnit || !placement || !local) return null;
		// Voyager converts model units into scene units before applying the node hierarchy.
		const ratio = metresPerUnit / metre;
		placement.multiply(new Matrix4().makeScale(ratio, ratio, ratio)).multiply(local);
		const position = new Vector3();
		const orientation = new Quaternion();
		const scale = new Vector3();
		placement.decompose(position, orientation, scale);
		const recomposed = new Matrix4().compose(position, orientation, scale);
		if (placement.elements.some((value, i) =>
			Math.abs(value - recomposed.elements[i]) > 1e-8 * Math.max(1, Math.abs(value))
		)) return null; // A flat Studio instance cannot represent shear.
		const euler = new Euler().setFromQuaternion(orientation, 'ZYX'); // PlayCanvas setLocalEulerAngles
		const p = position.toArray();
		const s = scale.divideScalar(metresPerUnit).toArray();
		if (!point(p) || s.some((v) => !finite(v) || v < 0.000001 || v > 10_000)) return null;
		const override = state.get(`model/${node.modelIndex}/override`) ?? (data.material !== undefined);
		const opacity = override === true
			? state.get(`model/${node.modelIndex}/opacity`) ?? object(data.material).opacity
			: undefined;
		const visible = state.get(`model/${node.modelIndex}/visible`) ?? data.visible;
		const baseline: SequenceTransform = {
			position: p,
			rotation: [euler.x / radians, euler.y / radians, euler.z / radians],
			scale: s,
			visible: visible !== false,
			opacity: typeof opacity === 'number' && opacity >= 0 && opacity <= 1 ? opacity : 1
		};
		return { baseline, metresPerUnit, sourceUnits: nativeUnits.get(code), calibrated: true };
	};
	const anchor = (modelIndex: number, value: unknown): SequencePoint | null => {
		const matrix = modelMatrix(object(models[modelIndex]), modelIndex, new Map());
		if (!matrix || !point(value)) return null;
		// The SVX annotation point already includes the model translation/rotation.
		const native = vector(value).applyMatrix4(matrix.invert()).toArray();
		return point(native) ? native : null;
	};
	const camera = (state: State): SequenceCamera | null => {
		const cameras = array(source.cameras);
		const cameraPaths = paths.filter(({ nodeIndex }) => Number.isInteger(object(nodes[nodeIndex]).camera));
		if (!metre || cameraPaths.length !== 1) return null;
		const { nodeIndex, path } = cameraPaths[0];
		const index = Number(object(nodes[nodeIndex]).camera);
		if (!cameras[index]) return null;
		const cameraRecord = object(cameras[index]);
		const prefix = `scenes/${sceneIndex}/setup/navigation/`;
		const navigation = object(setup.navigation);
		const enabled = state.get(`${prefix}enabled`) ?? navigation.enabled ?? true;
		const type = state.get(`${prefix}type`) ?? navigation.type ?? 'Orbit';
		let matrix: Matrix4 | null;
		let distance: number;
		if (enabled && type === 'Orbit') {
			const settings = object(navigation.orbit);
			const orbit = state.get(`${prefix}orbit`) ?? settings.orbit;
			const offset = state.get(`${prefix}offset`) ?? settings.offset;
			const orientation = angles(orbit, 'ZYX');
			if (!orientation || !point(offset) || offset[2] <= 0) return null;
			const maximum = settings.maxOffset ?? [0, 0, 1000];
			if (cameraRecord.type === 'orthographic' && (!point(maximum) || maximum[2] <= 0))
				return null;
			distance = cameraRecord.type === 'orthographic' ? (maximum as SequencePoint)[2] : offset[2];
			const parent = world(path.slice(0, -1), state);
			if (!parent) return null;
			matrix = parent.multiply(new Matrix4().compose(
				new Vector3(offset[0], offset[1], distance).applyQuaternion(orientation),
				orientation,
				new Vector3(1, 1, 1)
			));
		} else if (!enabled) {
			matrix = world(path, state);
			distance = 1;
		} else return null;
		if (!matrix) return null;
		const position = new Vector3().setFromMatrixPosition(matrix).toArray();
		const target = new Vector3(0, 0, -distance).applyMatrix4(matrix).toArray();
		const up = new Vector3(0, 1, 0).transformDirection(matrix).toArray();
		const fov = state.get(`camera/${index}/fov`) ?? object(cameraRecord.perspective).yfov;
		if (!point(position) || !point(target) || !point(up)) return null;
		const look = vector(target).sub(vector(position));
		if (look.lengthSq() <= 1e-20 || vector(up).lengthSq() <= 1e-20 ||
			Math.abs(look.normalize().dot(vector(up))) > 1 - 1e-8) return null;
		return { position, target, up, ...(typeof fov === 'number' && fov >= 1 && fov <= 150 ? { fov } : {}) };
	};
	return { sceneIndex, sceneCount: scenes.length, setup, modelNodes, instance, anchor, camera };
}
