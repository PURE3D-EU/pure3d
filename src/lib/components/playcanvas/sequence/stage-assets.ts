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
	Texture,
	Vec3
} from 'playcanvas';
import type { EvaluatedAnimation, SequencePoint } from './sequence-model';
import type { InspectionClip, InspectionMaterial, ObjectInspection } from './inspection/inspection';
import type { StageAsset, StageAssetInfo } from './stage-types';
import type { SequenceVisualMaterial } from './svx-visual';
import { applySvxZoneMap, makeSvxMaterialBinding } from './svx-assets/material-runtime';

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
	const overlayMaterials = new Map<StandardMaterial, StandardMaterial>();
	const inspectionMaterials = new Map<InspectionMaterial, StandardMaterial>();
	const originals = new Map<MeshInstance, { material: StandardMaterial; renderStyle: number }>();
	let variants: ReturnType<typeof makeSvxMaterialBinding> | undefined;
	let zoneMap: Texture | undefined;
	let additiveZoneMap = false;
	const resetPose: (() => void)[] = [];
	let clipName: string | null = null;
	let clipTime = NaN;
	let lastOpacity = NaN;
	let materialMode: InspectionMaterial | undefined;
	let twoSided = false;
	let clipSettings: InspectionClip | undefined;
	let clipKey = '';
	let clipPlane: Plane | undefined;
	let sectionPlane: Plane | undefined;
	let appliedPlanes: [Plane | undefined, Plane | undefined] = [undefined, undefined];
	let materialKey = '';
	const inverse = new pc.Mat4();
	const normal = new pc.Vec3();
	const planePoint = new pc.Vec3();
	let bounds: BoundingBox;
	const pieces: { bounds: BoundingBox; matrix?: Mat4 }[] = [];
	try {
		if (source.kind === 'mesh') {
			const container = asset.resource as ContainerResource;
			model = container.instantiateRenderEntity({ castShadows: true, receiveShadows: true });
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
			variants = makeSvxMaterialBinding(pc, container, meshInstances);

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
			}
		} else {
			const { axis, position, invert } = clipSettings;
			const matrix = native.getWorldTransform();
			const key = `${axis}:${position}:${invert}:${matrix.data}`;
			if (key !== clipKey) {
				clipKey = key;
				const index = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
				const data = inverse.copy(matrix).invert().data;
				// An inverse-transpose preserves the normal under non-uniform authored scaling.
				normal
					.set(data[index], data[index + 4], data[index + 8])
					.normalize()
					.mulScalar(invert ? 1 : -1);
				const coordinate = bounds.getMin()[axis] + 2 * bounds.halfExtents[axis] * position;
				planePoint.set(0, 0, 0)[axis] = coordinate;
				matrix.transformPoint(planePoint, planePoint);
				clipPlane = new pc.Plane().setFromPointNormal(planePoint, normal);
			}
		}
		if (appliedPlanes[0] === sectionPlane && appliedPlanes[1] === clipPlane) return;
		appliedPlanes = [sectionPlane, clipPlane];
		const planes = [sectionPlane, clipPlane].filter((plane): plane is Plane => !!plane);
		for (const mesh of meshInstances) mesh.clippingPlanes = planes;
	}

	return {
		native,
		splat,
		meshInstances,
		clips,
		variantNames: variants?.names,
		hasReflectiveTextures() {
			return Array.from(originals.values()).some(
				({ material }) => !!material.glossMap || !!material.metalnessMap
			);
		},
		selectVariant(index?: number) {
			if (!variants?.select(index)) return;
			for (const mesh of meshInstances) {
				const source = originals.get(mesh);
				if (mesh.material instanceof pc.StandardMaterial)
					originals.set(mesh, {
						material: mesh.material,
						renderStyle: source?.renderStyle ?? pc.RENDERSTYLE_SOLID
					});
				else originals.delete(mesh);
			}
			lastOpacity = NaN;
		},
		selectZoneMap(texture?: Texture, luminanceMask = false) {
			if (texture === zoneMap && luminanceMask === additiveZoneMap) return;
			zoneMap = texture;
			additiveZoneMap = luminanceMask;
			lastOpacity = NaN;
			// A cleared or replaced map is detached before releasing its texture.
			for (const material of overlayMaterials.values())
				applySvxZoneMap(pc, material, texture, luminanceMask);
		},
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
			return [sectionPlane, clipPlane].some(
				(plane) => !!plane && plane.normal.dot(point) + plane.distance < 0
			);
		},
		setAppearance(
			opacity: number,
			inspection?: ObjectInspection,
			section?: Plane,
			visual?: SequenceVisualMaterial,
			replaceAssetOpacity = false
		) {
			if (splat) {
				if (lastOpacity !== opacity) {
					lastOpacity = opacity;
					splat.setParameter('uStageOpacity', opacity);
					splat.workBufferUpdate = pc.WORKBUFFER_UPDATE_ONCE;
				}
				return;
			}
			sectionPlane = section;
			clipSettings = inspection?.clip;
			refreshClip();
			const mode = inspection?.material;
			const doubleSided = !!clipSettings || !!sectionPlane || mode === 'xray';
			const key = JSON.stringify([visual ?? null, replaceAssetOpacity]);
			if (
				opacity === lastOpacity &&
				mode === materialMode &&
				twoSided === doubleSided &&
				key === materialKey
			)
				return;
			lastOpacity = opacity;
			materialMode = mode;
			twoSided = doubleSided;
			materialKey = key;
			const replacement = mode && override(mode);
			const update = (material: StandardMaterial, original?: StandardMaterial) => {
				const blend = opacity < 1 || mode === 'xray';
				material.blendType = blend
					? original && original.blendType !== pc.BLEND_NONE
						? original.blendType
						: pc.BLEND_NORMAL
					: (original?.blendType ?? pc.BLEND_NONE);
				material.depthWrite = !blend && (original?.depthWrite ?? true);
				material.opacity = original && !replaceAssetOpacity ? original.opacity * opacity : opacity;
				material.alphaTest = (original?.alphaTest ?? 0) * opacity;
				const faces = original ? visual?.doubleSided : undefined;
				material.cull =
					doubleSided || faces
						? pc.CULLFACE_NONE
						: faces === false
							? pc.CULLFACE_BACK
							: (original?.cull ?? pc.CULLFACE_BACK);
				material.twoSidedLighting = doubleSided || (faces ?? !!original?.twoSidedLighting);
				if (original) {
					material.diffuse = visual?.colour
						? new pc.Color().fromString(visual.colour)
						: original.diffuse.clone();
					material.gloss =
						visual?.roughness !== undefined
							? original.glossInvert
								? visual.roughness
								: 1 - visual.roughness
							: original.gloss;
					material.metalness = visual?.metalness ?? original.metalness;
					material.useMetalness = visual?.metalness !== undefined || original.useMetalness;
					material.aoIntensity = visual?.occlusion ?? original.aoIntensity;
				}
				material.update();
			};
			if (replacement) update(replacement);
			const updated = new Set<StandardMaterial>();
			for (const [mesh, { material, renderStyle }] of originals) {
				let next = replacement || material;
				const textured = !!zoneMap && !!mesh.mesh?.vertexBuffer?.format.hasUv(0);
				// Picking temporarily enables depth writes. Keep even originally translucent
				// materials stage-owned, so that pass cannot touch a shared container material.
				if (
					!replacement &&
					(textured ||
						visual ||
						replaceAssetOpacity ||
						opacity < 1 ||
						doubleSided ||
						!material.depthWrite)
				) {
					const cache = textured ? overlayMaterials : clonedMaterials;
					next = cache.get(material) ?? material.clone();
					if (textured && !cache.has(material)) applySvxZoneMap(pc, next, zoneMap, additiveZoneMap);
					cache.set(material, next);
					if (!updated.has(next)) {
						update(next, material);
						updated.add(next);
					}
				}
				if (mesh.material !== next) mesh.material = next;
				// Blend fades and diagnostic modes must not leave opaque silhouettes on the floor.
				mesh.castShadows = !mode && opacity === 1 && next.blendType === pc.BLEND_NONE;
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
			for (const material of overlayMaterials.values()) material.destroy();
			for (const material of inspectionMaterials.values()) material.destroy();
		}
	};
}
