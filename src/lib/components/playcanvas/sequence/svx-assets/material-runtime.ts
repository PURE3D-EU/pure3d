import type { ContainerResource, MeshInstance, StandardMaterial, Texture } from 'playcanvas';

type Engine = typeof import('playcanvas');

/** Call before any stage-owned appearance overrides are applied to the instantiated meshes. */
export function makeSvxMaterialBinding(
	pc: Engine,
	container: ContainerResource,
	meshes: MeshInstance[]
) {
	// PlayCanvas exposes names as object keys, which sort integer-like names independently
	// of KHR_materials_variants declaration order. Preserve the ordinal used by Voyager.
	const data = (container as { data?: { variants?: Record<string, number> } }).data;
	const variants = data?.variants;
	const names = container.getMaterialVariants();
	if (variants) names.sort((a, b) => variants[a] - variants[b]);
	names.splice(256);
	const originals = meshes.map((mesh) => mesh.material);
	let current: number | undefined;
	return {
		names,
		select(index?: number) {
			const name = index === undefined ? undefined : names[index];
			const next = name ? index : undefined;
			if (next === current) return false;
			current = next;
			meshes.forEach((mesh, i) => (mesh.material = originals[i]));
			if (name) {
				container.applyMaterialVariantInstances(meshes, name);
				// PlayCanvas may return no mapping for this variant on a particular primitive.
				meshes.forEach((mesh, i) => {
					if (!(mesh.material instanceof pc.Material)) mesh.material = originals[i];
				});
			}
			return true;
		}
	};
}

/** Composite the Zone map over shaded colour. Never mutate the shared glTF material. */
export function applySvxZoneMap(
	pc: Engine,
	material: StandardMaterial,
	texture?: Texture,
	luminanceMask = false
) {
	const chunks = material.getShaderChunks(pc.SHADERLANGUAGE_GLSL);
	if (!texture) {
		if (!chunks.get('litUserDeclarationPS')?.includes('uSvxZoneMap')) return;
		for (const key of [
			'litUserDeclarationVS',
			'litUserMainEndVS',
			'litUserDeclarationPS',
			'litUserMainEndPS'
		])
			chunks.delete(key);
		material.deleteParameter('uSvxZoneMap');
		material.deleteParameter('uSvxZoneAdditive');
		return;
	}
	chunks.set(
		'litUserDeclarationVS',
		`#ifdef FORWARD_PASS
		#ifndef UV0
		attribute vec2 vertex_texCoord0;
		#endif
		varying vec2 vSvxZoneUv;
		#endif`
	);
	chunks.set(
		'litUserMainEndVS',
		`#ifdef FORWARD_PASS
		vSvxZoneUv = vertex_texCoord0;
		#endif`
	);
	chunks.set(
		'litUserDeclarationPS',
		`#ifdef FORWARD_PASS
		varying vec2 vSvxZoneUv;
		uniform sampler2D uSvxZoneMap;
		uniform float uSvxZoneAdditive;
		#endif`
	);
	chunks.set(
		'litUserMainEndPS',
		`#ifdef FORWARD_PASS
		vec4 svxZone = texture2D(uSvxZoneMap, vSvxZoneUv);
		vec3 svxOverlay = svxZone.rgb;
		#if LIT_BLEND_TYPE == PREMULTIPLIED
		svxOverlay *= gl_FragColor.a;
		#endif
		if (uSvxZoneAdditive > 0.5)
			gl_FragColor.rgb += svxOverlay * svxZone.a;
		else
			gl_FragColor.rgb = mix(gl_FragColor.rgb, svxOverlay, svxZone.a);
		#endif`
	);
	material.setParameter('uSvxZoneMap', texture);
	material.setParameter('uSvxZoneAdditive', luminanceMask ? 1 : 0);
}
