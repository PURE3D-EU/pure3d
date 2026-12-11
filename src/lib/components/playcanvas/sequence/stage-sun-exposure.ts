import type { Application, Mesh, MeshInstance } from 'playcanvas';
import { MAX_EXPOSURE_TRIANGLES, type ExposureResult } from './sun-study/exposure';

/**
 * Snapshot only supported, opaque triangles. Never approximate missing geometry with bounds.
 * The stage supplies visible mesh instances and owns invalidation of the returned array.
 */
export function snapshotSunTriangles(pc: typeof import('playcanvas'), instances: MeshInstance[]) {
	const pieces: { instance: MeshInstance; mesh: Mesh; base: number; count: number; indexed: boolean }[] = [];
	const counted = new Set<Mesh>();
	let triangleCount = 0;
	let vertexCount = 0;
	let indexCount = 0;
	const capacity = MAX_EXPOSURE_TRIANGLES * 3;
	const limit = new Intl.NumberFormat('en-GB').format(MAX_EXPOSURE_TRIANGLES);
	const tooLarge = `Exposure supports up to ${limit} triangles with a bounded vertex and index budget.`;
	for (const instance of instances) {
		const { mesh, material } = instance;
		if (!instance.visible || instance.node.enabled === false) continue;
		if (!mesh || !material) throw new Error('A visible mesh is missing geometry or a material.');
		const primitive = mesh.primitive[pc.RENDERSTYLE_SOLID];
		if (!primitive?.count) continue;
		if (
			primitive.type !== pc.PRIMITIVE_TRIANGLES ||
			primitive.count % 3 ||
			instance.skinInstance ||
			instance.morphInstance ||
			instance.instancingData
		)
			throw new Error('Exposure needs undeformed triangle meshes. Skins, morphs and instancing are not supported.');
		if (material.blendType !== pc.BLEND_NONE || material.alphaTest > 0 || material.alphaToCoverage)
			throw new Error('Exposure needs opaque meshes. Hide models with transparent or cut-out materials.');
		const vertices = mesh.vertexBuffer?.numVertices ?? 0;
		const indices = mesh.indexBuffer[0]?.numIndices ?? 0;
		const { base, count } = primitive;
		const indexed = primitive.indexed === true;
		if (!vertices || base < 0 || base + count > (indexed ? indices : vertices))
			throw new Error('The rendered triangle data is not available for exposure.');
		triangleCount += count / 3;
		if (!counted.has(mesh)) {
			vertexCount += vertices;
			indexCount += indices;
			counted.add(mesh);
		}
		if (triangleCount > MAX_EXPOSURE_TRIANGLES || vertexCount > capacity || indexCount > capacity)
			throw new Error(tooLarge);
		pieces.push({ instance, mesh, base, count, indexed });
	}
	if (!triangleCount) throw new Error('Load at least one visible opaque mesh to analyse direct sunlight.');

	const result = new Float32Array(triangleCount * 9);
	const point = new pc.Vec3();
	const sourceData = new WeakMap<Mesh, { positions: Float32Array; indices?: Uint32Array }>();
	let offset = 0;
	for (const { instance, mesh, base, count, indexed } of pieces) {
		const { node } = instance;
		let source = sourceData.get(mesh);
		if (!source) {
			const positions = new Float32Array(mesh.vertexBuffer!.numVertices * 3);
			if (mesh.getPositions(positions) !== positions.length / 3)
				throw new Error('A mesh position stream could not be read for exposure.');
			source = { positions };
			sourceData.set(mesh, source);
		}
		if (indexed && !source.indices) {
			const indices = new Uint32Array(mesh.indexBuffer[0]!.numIndices);
			if (mesh.getIndices(indices) !== indices.length)
				throw new Error('A mesh index stream could not be read for exposure.');
			source.indices = indices;
		}
		const matrix = node.getWorldTransform();
		const reflected = matrix.scaleSign < 0;
		const { positions } = source;
		for (let i = base; i < base + count; i++) {
			const corner = (i - base) % 3;
			const index = reflected && corner ? i + (corner === 1 ? 1 : -1) : i;
			const vertex = (indexed ? source.indices![index] : index) * 3;
			if (vertex + 2 >= positions.length)
				throw new Error('A triangle refers to a vertex outside the mesh.');
			point.set(positions[vertex], positions[vertex + 1], positions[vertex + 2]);
			matrix.transformPoint(point, point);
			result[offset++] = point.x;
			result[offset++] = point.y;
			result[offset++] = point.z;
		}
	}
	return result;
}

/** Separate, depth-tested world markers; never modify model textures, materials or lighting. */
export function createExposureProbes(pc: typeof import('playcanvas'), app: Application) {
	const material = new pc.StandardMaterial();
	material.useLighting = false;
	material.useTonemap = false;
	material.emissive = pc.Color.WHITE;
	material.emissiveVertexColor = true;
	material.cull = pc.CULLFACE_NONE;
	material.update();
	const axes = [
		[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]
	];
	const faces = [4, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 5, 1, 0, 5, 2, 1, 5, 3, 2, 5, 0, 3];
	let entity: InstanceType<typeof pc.Entity> | undefined;
	let shown: ExposureResult | undefined;
	return {
		sync(result: ExposureResult | undefined, span = 1) {
			if (shown === result) return;
			entity?.destroy();
			entity = undefined;
			shown = result;
			if (!result?.minutes.length) return;
			const size = Math.max(0.0000001, span * 0.006);
			const positions = new Float32Array(result.minutes.length * faces.length * 3);
			const colours = new Uint8Array(result.minutes.length * faces.length * 4);
			let p = 0, c = 0;
			for (let i = 0; i < result.positions.length; i += 3) {
				const x = result.positions[i] + result.normals[i] * size * 0.75;
				const y = result.positions[i + 1] + result.normals[i + 1] * size * 0.75;
				const z = result.positions[i + 2] + result.normals[i + 2] * size * 0.75;
				for (const index of faces) {
					const axis = axes[index];
					positions[p++] = x + axis[0] * size;
					positions[p++] = y + axis[1] * size;
					positions[p++] = z + axis[2] * size;
					colours[c++] = result.colours[i];
					colours[c++] = result.colours[i + 1];
					colours[c++] = result.colours[i + 2];
					colours[c++] = 255;
				}
			}
			const mesh = new pc.Mesh(app.graphicsDevice);
			mesh.setPositions(positions);
			mesh.setColors32(colours);
			mesh.update(pc.PRIMITIVE_TRIANGLES);
			const instance = new pc.MeshInstance(mesh, material);
			instance.pick = false;
			entity = new pc.Entity('Direct sunlight exposure probes');
			entity.addComponent('render', { meshInstances: [instance], castShadows: false, receiveShadows: false });
			app.root.addChild(entity);
		},
		destroy() {
			entity?.destroy();
			material.destroy();
		}
	};
}
