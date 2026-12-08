import type {
	AnimTrack,
	Asset,
	BoundingBox,
	ContainerResource,
	Entity,
	GSplatResource,
	Mat4,
	MeshInstance,
	Plane,
	StandardMaterial,
	Vec3
} from 'playcanvas';
import type { EvaluatedAnimation, SequencePoint } from './sequence-model';
import type { InspectionClip, InspectionMaterial, ObjectInspection } from './inspection/inspection';
import type { StageAsset, StageAssetInfo } from './stage-types';

type Engine = typeof import('playcanvas');

export function resolvedStageUrl(url: string) {
	const parsed = new URL(url, document.baseURI);
	if (
		parsed.username ||
		parsed.password ||
		!(
			['http:', 'https:'].includes(parsed.protocol) ||
			(parsed.protocol === 'blob:' && parsed.origin === location.origin)
		)
	) {
		throw new Error('Unsupported asset URL.');
	}
	return parsed.href;
}

export function makeStageAsset(pc: Engine, root: Entity, source: StageAsset, asset: Asset) {
	const native = new pc.Entity('Native asset frame');
	root.addChild(native);
	let meshInstances: MeshInstance[] = [];
	let splat = null;
	let model: Entity | undefined;
	const tracks: { name: string; track: AnimTrack }[] = [];
	const clonedMaterials = new Map<StandardMaterial, StandardMaterial>();
	const inspectionMaterials = new Map<InspectionMaterial, StandardMaterial>();
	const originals = new Map<MeshInstance, { material: StandardMaterial; renderStyle: number }>();
	const resetPose: (() => void)[] = [];
	let clipName: string | null = null;
	let clipTime = NaN;
	let lastOpacity = NaN;
	let materialMode: InspectionMaterial | undefined;
	let twoSided = false;
	let clipSettings: InspectionClip | undefined;
	let clipKey = '';
	let clipPlane: Plane | undefined;
	const inverse = new pc.Mat4();
	const normal = new pc.Vec3();
	const planePoint = new pc.Vec3();
	let bounds: BoundingBox;
	const pieces: { bounds: BoundingBox; matrix?: Mat4 }[] = [];
	try {
		if (source.kind === 'mesh') {
			const container = asset.resource as ContainerResource;
			model = container.instantiateRenderEntity();
			native.addChild(model);
			// A GLB's embedded cameras and lights must not override sequence settings.
			for (const component of [
				...model.findComponents('camera'),
				...model.findComponents('light')
			]) {
				component.enabled = false;
			}
			meshInstances = model.findComponents('render').flatMap((render) => render.meshInstances);
			if (!meshInstances.length) throw new Error('No renderable mesh.');

			// The root/native transform is still identity: these are uncalibrated source coordinates.
			bounds = meshInstances[0].aabb.clone();
			for (const mesh of meshInstances.slice(1)) bounds.add(mesh.aabb);
			for (const mesh of meshInstances) {
				pieces.push(
					mesh.skinInstance || mesh.morphInstance || !mesh.mesh
						? { bounds: mesh.aabb.clone() }
						: { bounds: mesh.mesh.aabb, matrix: mesh.node.getWorldTransform().clone() }
				);
				if (mesh.material instanceof pc.StandardMaterial)
					originals.set(mesh, { material: mesh.material, renderStyle: mesh.renderStyle });
				const morph = mesh.morphInstance;
				if (morph) {
					const weights = morph.morph.targets.map((_, index) => morph.getWeight(index));
					resetPose.push(() => weights.forEach((value, index) => morph.setWeight(index, value)));
				}
			}
			const used = new Set<string>();
			for (const animation of container.animations) {
				const track = animation.resource;
				if (!(track instanceof pc.AnimTrack) || !Number.isFinite(track.duration)) continue;
				const label = track.name?.trim() || 'Animation';
				let name = label;
				for (let suffix = 2; used.has(name); suffix++) name = `${label} (${suffix})`;
				used.add(name);
				tracks.push({ name, track });
			}
			if (tracks.length) {
				model.forEach((node) => {
					const position = node.getLocalPosition().clone();
					const rotation = node.getLocalRotation().clone();
					const scale = node.getLocalScale().clone();
					resetPose.push(() => {
						node.setLocalPosition(position);
						node.setLocalRotation(rotation);
						node.setLocalScale(scale);
					});
				});
				model.addComponent('anim', { activate: false });
				// Engine playback stays paused; the sequence transport is the only clock.
				tracks.forEach(({ track }, index) =>
					model!.anim!.assignAnimation(`clip-${index}`, track, undefined, 1, false)
				);
			}
		} else {
			native.addComponent('gsplat', { asset, unified: true });
			splat = native.gsplat!;
			bounds = (asset.resource as GSplatResource).aabb.clone();
			pieces.push({ bounds });
			splat.setWorkBufferModifier({
				glsl: `
					uniform float uStageOpacity;
					void modifySplatCenter(inout vec3 centre) {}
					void modifySplatRotationScale(vec3 a, vec3 b, inout vec4 rotation, inout vec3 scale) {}
					void modifySplatColor(vec3 centre, inout vec4 color) { color.a *= uStageOpacity; }
				`
			});
			splat.setParameter('uStageOpacity', 1);
		}
		if (
			!Number.isFinite(bounds.halfExtents.length()) ||
			bounds.halfExtents.length() <= 0 ||
			![bounds.center.x, bounds.center.y, bounds.center.z].every(Number.isFinite)
		) {
			throw new Error('The asset has invalid bounds.');
		}
		native.setLocalEulerAngles(...(source.initialRotation ?? [0, 0, 0]));
	} catch (error) {
		native.destroy();
		throw error;
	}

	const clips: StageAssetInfo['clips'] = tracks.map(({ name, track }) => ({
		name,
		duration: track.duration
	}));
	const tuple = (v: Vec3): SequencePoint => [v.x, v.y, v.z];
	function transformedBounds(matrix: Mat4) {
		const result = new pc.BoundingBox();
		const part = new pc.BoundingBox();
		const combined = new pc.Mat4();
		for (const [index, piece] of pieces.entries()) {
			part.setFromTransformedAabb(
				piece.bounds,
				piece.matrix ? combined.mul2(matrix, piece.matrix) : matrix
			);
			if (index === 0) result.copy(part);
			else result.add(part);
		}
		return result;
	}
	const corrected = transformedBounds(native.getLocalTransform());

	function override(mode: InspectionMaterial) {
		const cached = inspectionMaterials.get(mode);
		if (cached) return cached;
		const material = new pc.StandardMaterial();
		material.name = `Step inspection: ${mode}`;
		material.diffuse = new pc.Color(0.7, 0.64, 0.53);
		material.gloss = 0.22;
		const chunks = material.getShaderChunks(pc.SHADERLANGUAGE_GLSL);
		if (mode === 'xray' || mode === 'normals') {
			// Leave pick and depth shaders intact. Clipping is handled by each mesh instance.
			chunks.set(
				'litUserMainEndPS',
				`#if !defined(PICK_PASS) && !defined(PREPASS_PASS) && !defined(SHADOW_PASS)
				#ifdef LIT_NEEDS_NORMAL
				${
					mode === 'xray'
						? `float rim = pow(1.0 - clamp(abs(dot(normalize(dVertexNormalW), dViewDirW)), 0.0, 1.0), 2.0);
						gl_FragColor.rgb = mix(vec3(0.19, 0.55, 0.73), vec3(0.68, 0.90, 1.0), rim);
						gl_FragColor.a *= mix(0.14, 0.70, rim);`
						: 'gl_FragColor.rgb = normalize(dVertexNormalW) * 0.5 + 0.5;'
				}
				#else
				${
					mode === 'xray'
						? 'gl_FragColor.rgb = vec3(0.19, 0.55, 0.73); gl_FragColor.a *= 0.24;'
						: 'gl_FragColor.rgb = normalize(cross(dFdx(vPositionW), dFdy(vPositionW))) * 0.5 + 0.5;'
				}
				#endif
				#endif`
			);
		}
		if (mode === 'wireframe') {
			material.useLighting = false;
			material.emissive = new pc.Color(0.06, 0.47, 0.56);
		}
		inspectionMaterials.set(mode, material);
		return material;
	}

	function refreshClip() {
		if (!clipSettings) {
			if (clipPlane) {
				clipPlane = undefined;
				clipKey = '';
				for (const mesh of meshInstances) mesh.clippingPlanes = [];
			}
			return;
		}
		const { axis, position, invert } = clipSettings;
		const matrix = native.getWorldTransform();
		const key = `${axis}:${position}:${invert}:${matrix.data}`;
		if (key === clipKey) return;
		clipKey = key;
		const index = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
		const data = inverse.copy(matrix).invert().data;
		// Inverse-transpose normal and ordinary point transformation preserve the cut under
		// source correction and non-uniform authored scaling, including live gizmo drags.
		normal
			.set(data[index], data[index + 4], data[index + 8])
			.normalize()
			.mulScalar(invert ? 1 : -1);
		const coordinate = bounds.getMin()[axis] + 2 * bounds.halfExtents[axis] * position;
		planePoint.set(0, 0, 0)[axis] = coordinate;
		matrix.transformPoint(planePoint, planePoint);
		clipPlane = (clipPlane ?? new pc.Plane()).setFromPointNormal(planePoint, normal);
		const planes = [clipPlane];
		for (const mesh of meshInstances) mesh.clippingPlanes = planes;
	}

	return {
		native,
		splat,
		meshInstances,
		clips,
		dimensions(scale: SequencePoint, metresPerUnit: number) {
			return tuple(corrected.halfExtents).map(
				(half, i) => 2 * half * metresPerUnit * Math.abs(scale[i])
			) as SequencePoint;
		},
		worldBounds() {
			return transformedBounds(native.getWorldTransform());
		},
		refreshClip,
		clipsPoint(point: Vec3) {
			return !!clipPlane && clipPlane.normal.dot(point) + clipPlane.distance < 0;
		},
		setAppearance(opacity: number, inspection?: ObjectInspection) {
			if (splat) {
				if (lastOpacity !== opacity) {
					lastOpacity = opacity;
					splat.setParameter('uStageOpacity', opacity);
					splat.workBufferUpdate = pc.WORKBUFFER_UPDATE_ONCE;
				}
				return;
			}
			clipSettings = inspection?.clip;
			refreshClip();
			const mode = inspection?.material;
			const doubleSided = !!clipSettings || mode === 'xray';
			if (opacity === lastOpacity && mode === materialMode && twoSided === doubleSided) return;
			lastOpacity = opacity;
			materialMode = mode;
			twoSided = doubleSided;
			const replacement = mode && override(mode);
			const update = (material: StandardMaterial, original?: StandardMaterial) => {
				const blend = opacity < 1 || mode === 'xray';
				material.blendType = blend
					? original && original.blendType !== pc.BLEND_NONE
						? original.blendType
						: pc.BLEND_NORMAL
					: (original?.blendType ?? pc.BLEND_NONE);
				material.depthWrite = !blend && (original?.depthWrite ?? true);
				material.opacity = (original?.opacity ?? 1) * opacity;
				material.alphaTest = (original?.alphaTest ?? 0) * opacity;
				material.cull = doubleSided ? pc.CULLFACE_NONE : (original?.cull ?? pc.CULLFACE_BACK);
				material.twoSidedLighting = doubleSided || (original?.twoSidedLighting ?? false);
				material.update();
			};
			if (replacement) update(replacement);
			const updated = new Set<StandardMaterial>();
			for (const [mesh, { material, renderStyle }] of originals) {
				let next = replacement || material;
				// Picking temporarily enables depth writes. Keep even originally translucent
				// materials stage-owned, so that pass cannot touch a shared container material.
				if (!replacement && (opacity < 1 || doubleSided || !material.depthWrite)) {
					next = clonedMaterials.get(material) ?? material.clone();
					clonedMaterials.set(material, next);
					if (!updated.has(next)) {
						update(next, material);
						updated.add(next);
					}
				}
				if (mesh.material !== next) mesh.material = next;
				const style =
					mode === 'wireframe' &&
					mesh.mesh?.primitive[pc.RENDERSTYLE_SOLID]?.type === pc.PRIMITIVE_TRIANGLES
						? pc.RENDERSTYLE_WIREFRAME
						: renderStyle;
				if (mesh.renderStyle !== style) mesh.renderStyle = style;
			}
		},
		setAnimation(animation: EvaluatedAnimation | null) {
			const layer = model?.anim?.baseLayer;
			if (!layer) return;
			const index = animation ? tracks.findIndex(({ name }) => name === animation.clip) : -1;
			const next = index === -1 ? null : `clip-${index}`;
			if (next !== clipName) {
				layer.reset();
				resetPose.forEach((reset) => reset());
				if (next) {
					layer.play(next);
					layer.pause();
				}
				clipName = next;
				clipTime = NaN;
			}
			if (next && animation) {
				const duration = tracks[index].track.duration;
				const time =
					animation.loop && duration > 0
						? ((animation.time % duration) + duration) % duration
						: Math.max(0, Math.min(duration, animation.time));
				if (time !== clipTime) layer.activeStateCurrentTime = clipTime = time;
			}
		},
		destroy() {
			native.destroy();
			for (const material of clonedMaterials.values()) material.destroy();
			for (const material of inspectionMaterials.values()) material.destroy();
		}
	};
}
