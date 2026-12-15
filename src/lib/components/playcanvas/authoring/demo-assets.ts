import {
	loadKompakktScene,
	resolveKompakktResource
} from '$lib/components/kompakkt/kompakkt-resource';

export type DemoAsset = {
	id: string;
	kind: 'mesh' | 'splat';
	name: string;
	credit: string;
	edition?: { root: string; document: string; collection: number; edition: number };
	viewOnly?: { url: string; embedUrl: string; reason: string };
	resolve: () => Promise<{ url: string; filename?: string; mapBackdrop?: string }>;
};

const codexEdition = {
	root: 'https://api.pure3d.eu/assets/project/14/edition/1/',
	document: 'scene.svx.json',
	collection: 14,
	edition: 1
};

export const demoAssets: DemoAsset[] = [
	{
		id: 'pure3d-codex-cospi-14-1',
		kind: 'mesh',
		name: 'Codex Cospi · published edition',
		credit:
			'Alice Bordignon and Davide Domenici · University of Bologna · https://pure3d.eu/editions/6uo0xp24uoruesr. Public metadata: CC BY, attribution required (version not specified). Original model and authored SVX content remain remote; not redistributed.',
		edition: codexEdition,
		async resolve() {
			const { getEditionRoot } = await import('$lib/utils/asset-urls');
			const signal = AbortSignal.timeout(30_000);
			const scene = await loadKompakktScene(
				getEditionRoot(codexEdition.collection, codexEdition.edition),
				codexEdition.document,
				{},
				signal
			);
			const model = scene.models.find((entry) => entry.id === 0);
			if (!model) throw new Error('The published Codex Cospi model is unavailable.');
			const url = await resolveKompakktResource(model, scene.directory, {}, signal);
			return { url, filename: 'CodiceCospi.glb' };
		}
	},
	{
		id: 'supersplat-cbf5b0c9',
		kind: 'splat',
		name: 'Randers (600 million gaussians)',
		credit:
			'kalyptos (Nathanael @ Kalyptos), Guldmund project · https://superspl.at/scene/cbf5b0c9. Source imagery: Klimadatastyrelsen, epoch 2025, CC BY 4.0; this is not a licence for the derived splat.',
		viewOnly: {
			url: 'https://superspl.at/scene/cbf5b0c9',
			embedUrl: 'https://superspl.at/s?id=cbf5b0c9',
			reason:
				'Official viewer only. Downloads are disabled and no licence is stated for the derived capture. The publication reports 10,081,463,880 bytes (9.39 GiB) and 606.8 million full-detail splats; the official viewer streams levels of detail, not the whole scene at once.'
		},
		async resolve() {
			throw new Error('Randers is available only through its official view-only reference.');
		}
	},
	{
		id: 'supersplat-1e46a1c9',
		kind: 'splat',
		name: "The Collector's Studio",
		credit:
			"TableGO Labs (@tablego) · The Collector's Studio · https://superspl.at/scene/1e46a1c9. No download or redistribution licence is stated.",
		viewOnly: {
			url: 'https://superspl.at/scene/1e46a1c9',
			embedUrl: 'https://superspl.at/s?id=1e46a1c9',
			reason:
				'Official viewer only. Downloads are disabled and no reuse licence is stated. The publication reports 1,584,330,608 bytes (1.48 GiB) and 53.8 million full-detail splats. The official viewer streams levels of detail; no quality-limit override is applied.'
		},
		async resolve() {
			throw new Error(
				"The Collector's Studio is available only through its official view-only reference."
			);
		}
	},
	{
		id: 'supersplat-4a6133a8',
		kind: 'splat',
		name: 'Carder Bee returns (trained in Lamina 3D this time)',
		credit:
			'macroscans · https://superspl.at/scene/4a6133a8 · CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Native streamed original capture, not bundled or modified; upright display transform and static opening camera. Publication reports 130,723,257 bytes (124.67 MiB) across streamed levels of detail.',
		async resolve() {
			return {
				url: 'https://d28zzqy0iyovbz.cloudfront.net/4a6133a8/v1/lod-meta.json',
				filename: 'lod-meta.json'
			};
		}
	},
	{
		id: 'knock-community-hall',
		kind: 'splat',
		name: 'Knock Community Hall',
		credit:
			'Knock Community Hall by scbenoit · CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) · https://superspl.at/scene/0ff2e6dc. Native SOG from PlayCanvas, 27.8 MB; compressed derivative.',
		async resolve() {
			return {
				url: 'https://raw.githubusercontent.com/playcanvas/engine/289bc2b0f93b3d023cefdbe062976b97c97ea4b9/examples/assets/splats/knock-community-hall.sog',
				filename: 'knock-community-hall.sog'
			};
		}
	},
	{
		id: 'supersplat-f6906885',
		kind: 'splat',
		name: 'Footwear_01',
		credit:
			'Christoph SCHINDELAR (@schindelar3d) · Footwear_01 · https://superspl.at/scene/f6906885 · CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Native original SOG v3, 841,924 splats; publication reports 11,429,863 bytes. Not bundled or modified; upright display transform.',
		async resolve() {
			return {
				url: 'https://d28zzqy0iyovbz.cloudfront.net/f6906885/v4/meta.json',
				filename: 'meta.json'
			};
		}
	},
	{
		id: 'baby-doll',
		kind: 'mesh',
		name: 'The Baby Doll',
		credit:
			'Nina Steuermann and Lena Reichel · public PURE3D edition 13/1. Streamed from the original publication; not redistributed.',
		async resolve() {
			const { getEditionRoot } = await import('$lib/utils/asset-urls');
			const signal = AbortSignal.timeout(30_000);
			const scene = await loadKompakktScene(getEditionRoot(13, 1), 'scene.svx.json', {}, signal);
			const model = scene.models[0];
			const url = await resolveKompakktResource(model, scene.directory, {}, signal);
			return { url, filename: decodeURIComponent(new URL(url).pathname.split('/').pop() || '') };
		}
	},
	{
		id: 'supersplat-623a62c9',
		kind: 'splat',
		name: 'Ancient Pillar',
		credit:
			'Kirill Mitsurov (don_siamese) · https://superspl.at/scene/623a62c9 · CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Original capture streamed from SuperSplat with an upright display transform and a new camera path.',
		async resolve() {
			return {
				url: 'https://d28zzqy0iyovbz.cloudfront.net/623a62c9/v1/meta.json',
				filename: 'meta.json'
			};
		}
	},
	{
		id: 'northumberland-road',
		kind: 'mesh',
		name: 'The Battle at 25 Northumberland Road',
		credit:
			'Susan Schreibman, Kelly Gillikin Schoueri, John Kaulakis, Luca Moine and Sandra Martinez Bohme · https://pure3d.eu/editions/9jg8xfo1rdqesyz · All rights reserved.',
		async resolve() {
			const { getEditionAssetUrl } = await import('$lib/utils/asset-urls');
			return {
				url: getEditionAssetUrl(1, 1, '25north_map.glb'),
				filename: '25north_map.glb',
				mapBackdrop: 'Plane001'
			};
		}
	},
	{
		id: 'studio-crossing',
		kind: 'mesh',
		name: 'Soldiers walking · Dublin, 1916',
		credit:
			'PURE3D Studio · Fictional period figures. Faces and hands adapted from MakeHuman (CC0). Walks adapted from the CMU Graphics Lab Motion Capture Database, NSF EIA-0196217.',
		async resolve() {
			const { base } = await import('$app/paths');
			return { url: base + '/studio-media/crossing.glb', filename: 'crossing.glb' };
		}
	},
	{
		id: 'studio-orrery',
		kind: 'mesh',
		name: 'Clockwork orrery',
		credit:
			'PURE3D Studio · Original animated demonstration. Orbital periods and proportions are illustrative.',
		async resolve() {
			const { base } = await import('$app/paths');
			return { url: base + '/studio-media/orrery.glb', filename: 'orrery.glb' };
		}
	},
	{
		id: 'ux3d-antique-camera',
		kind: 'mesh',
		name: 'Antique Camera',
		credit:
			'Maximillan Kamps for Everything, © 2018 UX3D · published by Khronos glTF Sample Assets. Model CC0 1.0; the UX3D mark has separate terms. https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/AntiqueCamera',
		async resolve() {
			return {
				url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/f2683341097992cd5484874907a8280dbef53df0/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb',
				filename: 'AntiqueCamera.glb'
			};
		}
	}
];
