type Point = readonly [number, number, number];
type Bounds = [number, number, number, number, number, number];
type Node = { bounds: Bounds; start: number; end: number; left?: Node; right?: Node };

const LEAF = 12;

/** Reorder triangle IDs only; mesh buffers and area strata retain their original ordering. */
export async function makeExposureBvh(
	triangles: Float32Array,
	checkpoint: (progress: number) => Promise<void> | undefined
) {
	const count = triangles.length / 9;
	const order = new Uint32Array(count);
	const bounds = new Float64Array(count * 6);
	for (let i = 0; i < count; i++) {
		order[i] = i;
		const a = i * 9;
		for (let axis = 0; axis < 3; axis++) {
			const x = triangles[a + axis];
			const y = triangles[a + axis + 3];
			const z = triangles[a + axis + 6];
			bounds[i * 6 + axis] = Math.min(x, y, z);
			bounds[i * 6 + axis + 3] = Math.max(x, y, z);
		}
		if ((i & 1023) === 0) {
			const rest = checkpoint((i / count) * 0.4);
			if (rest) await rest;
		}
	}

	let partitioned = 0;
	const root: Node = { bounds: emptyBounds(), start: 0, end: count };
	const pending = [root];
	while (pending.length) {
		const node = pending.pop()!;
		const { start, end } = node;
		const box = node.bounds;
		const centres = emptyBounds();
		for (let i = start; i < end; i++) {
			const at = order[i] * 6;
			for (let axis = 0; axis < 3; axis++) {
				const lo = bounds[at + axis];
				const hi = bounds[at + axis + 3];
				box[axis] = Math.min(box[axis], lo);
				box[axis + 3] = Math.max(box[axis + 3], hi);
				const centre = lo + (hi - lo) / 2;
				centres[axis] = Math.min(centres[axis], centre);
				centres[axis + 3] = Math.max(centres[axis + 3], centre);
			}
			if ((i & 1023) === 0) {
				const rest = checkpoint(0.4 + (0.6 * partitioned) / count);
				if (rest) await rest;
			}
		}
		if (end - start <= LEAF) {
			partitioned += end - start;
			continue;
		}
		let axis = 0;
		for (let i = 1; i < 3; i++)
			if (centres[i + 3] - centres[i] > centres[axis + 3] - centres[axis]) axis = i;
		const pivot = centres[axis] + (centres[axis + 3] - centres[axis]) / 2;
		let split = start;
		for (let i = start; i < end; i++) {
			const id = order[i];
			const lo = bounds[id * 6 + axis];
			const hi = bounds[id * 6 + axis + 3];
			if (lo + (hi - lo) / 2 < pivot) {
				order[i] = order[split];
				order[split++] = id;
			}
			if ((i & 1023) === 0) {
				const rest = checkpoint(0.4 + (0.6 * partitioned) / count);
				if (rest) await rest;
			}
		}
		// Avoid deep trees for concentrated/identical centres, even with hostile asset geometry.
		const quarter = (end - start) / 4;
		if (split - start < quarter || end - split < quarter) split = Math.floor((start + end) / 2);
		node.left = { bounds: emptyBounds(), start, end: split };
		node.right = { bounds: emptyBounds(), start: split, end };
		pending.push(node.right, node.left);
	}
	return { root, order };
}

const emptyBounds = (): Bounds => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
export type ExposureBvh = Awaited<ReturnType<typeof makeExposureBvh>>;

function enters(bounds: Bounds, origin: Point, ray: Point, inverse: Point) {
	let near = 0;
	let far = Infinity;
	for (let axis = 0; axis < 3; axis++) {
		const lo = bounds[axis] - origin[axis];
		const hi = bounds[axis + 3] - origin[axis];
		if (ray[axis] === 0) {
			if (lo > 0 || hi < 0) return false;
		} else {
			const a = lo * inverse[axis];
			const b = hi * inverse[axis];
			near = Math.max(near, Math.min(a, b));
			far = Math.min(far, Math.max(a, b));
			if (near > far) return false;
		}
	}
	return true;
}

function intersects(v: Float32Array, triangle: number, origin: Point, ray: Point) {
	const a = triangle * 9;
	const b = a + 3;
	const c = a + 6;
	const ux = v[b] - v[a];
	const uy = v[b + 1] - v[a + 1];
	const uz = v[b + 2] - v[a + 2];
	const vx = v[c] - v[a];
	const vy = v[c + 1] - v[a + 1];
	const vz = v[c + 2] - v[a + 2];
	const px = ray[1] * vz - ray[2] * vy;
	const py = ray[2] * vx - ray[0] * vz;
	const pz = ray[0] * vy - ray[1] * vx;
	const determinant = ux * px + uy * py + uz * pz;
	if (determinant === 0) return false;
	const tx = origin[0] - v[a];
	const ty = origin[1] - v[a + 1];
	const tz = origin[2] - v[a + 2];
	const u = (tx * px + ty * py + tz * pz) / determinant;
	if (u < 0 || u > 1) return false;
	const qx = ty * uz - tz * uy;
	const qy = tz * ux - tx * uz;
	const qz = tx * uy - ty * ux;
	const w = (ray[0] * qx + ray[1] * qy + ray[2] * qz) / determinant;
	return w >= 0 && u + w <= 1 && (vx * qx + vy * qy + vz * qz) / determinant > 0;
}

/** Two-sided opaque blockers. Visiting any triangle other than the sampled face can end a ray. */
export function exposureRaycaster(triangles: Float32Array, bvh: ExposureBvh) {
	const stack: Node[] = [];
	let remaining = 30_000_000;
	const exhausted = () => new Error('This scene is too complex for the direct sunlight ray budget.');
	return (point: Point, ray: Point, inverse: Point, skip: number) => {
		const magnitude = Math.max(Math.abs(point[0]), Math.abs(point[1]), Math.abs(point[2]));
		const epsilon = Math.max(1e-8, magnitude * Number.EPSILON * 16);
		const origin: Point = [
			point[0] + ray[0] * epsilon,
			point[1] + ray[1] * epsilon,
			point[2] + ray[2] * epsilon
		];
		let visits = 0;
		stack.length = 0;
		stack.push(bvh.root);
		while (stack.length) {
			const node = stack.pop()!;
			visits++;
			if (visits > 80_000 || --remaining < 0) throw exhausted();
			if (!enters(node.bounds, origin, ray, inverse)) continue;
			if (node.left && node.right) stack.push(node.left, node.right);
			else {
				for (let i = node.start; i < node.end; i++) {
					const triangle = bvh.order[i];
					if (triangle === skip) continue;
					if (++visits > 80_000 || --remaining < 0) throw exhausted();
					if (intersects(triangles, triangle, origin, ray)) return true;
				}
			}
		}
		return false;
	};
}
