import { analyseModel } from '$lib/utils/model-optimisation';
import { dev } from '$app/environment';
import { demoAssets } from './demo-assets';

export const studioAssets = demoAssets.filter((asset) => !asset.viewOnly);
if (dev) {
	studioAssets.push({
		id: 'studio-local-street',
		name: 'Dublin · local street study',
		kind: 'mesh',
		credit:
			'Private rehearsal · Clanwilliam House and surroundings. Reduced textures and adjusted metalness for preview lighting. Original rights reserved.',
		async resolve() {
			const url = '/studio-preview/dublin.glb';
			if (!(await fetch(url, { method: 'HEAD' })).ok)
				throw new Error(
					'Private rehearsal file missing. Open the public showcase from Studio home.'
				);
			return { url, filename: 'dublin.glb', mapBackdrop: 'GlobalGround' };
		}
	});
}
export const LOCAL_FILE_LIMIT = 100 * 1024 * 1024;
export const LOCAL_FILE_TOTAL = 250 * 1024 * 1024;
export const LOCAL_FILE_ACCEPT = '.glb,.ply';

export type LocalStudioFile = {
	id: string;
	name: string;
	kind: 'mesh' | 'splat';
	size: number;
};

const gaussianProperties = [
	'x',
	'y',
	'z',
	'f_dc_0',
	'f_dc_1',
	'f_dc_2',
	'opacity',
	'scale_0',
	'scale_1',
	'scale_2',
	'rot_0',
	'rot_1',
	'rot_2',
	'rot_3'
];

export function validateGaussianPly(bytes: ArrayBuffer) {
	const prefix = new TextDecoder().decode(bytes.slice(0, 65_536));
	const end = /^end_header\r?\n/m.exec(prefix);
	if (!end) throw new Error('The PLY header is missing, incomplete or larger than 64 KiB.');
	const header = prefix.slice(0, end.index + end[0].length);
	if (!/^[\x09\x0a\x0d\x20-\x7e]*$/.test(header))
		throw new Error('Only ASCII PLY headers are supported.');
	const lines = header.trim().split(/\r?\n/);
	if (lines[0] !== 'ply' || lines[1] !== 'format binary_little_endian 1.0')
		throw new Error('Choose an uncompressed binary little-endian Gaussian PLY, not a mesh PLY.');
	const elements = lines.filter((line) => line.startsWith('element '));
	const count = Number(/^element vertex ([1-9]\d*)$/.exec(elements[0] ?? '')?.[1]);
	if (elements.length !== 1 || !Number.isSafeInteger(count) || count > 1_000_000)
		throw new Error('A PLY must contain only one vertex element and at most 1,000,000 splats.');
	const properties: string[] = [];
	let inVertices = false;
	for (const line of lines.slice(2, -1)) {
		if (line.startsWith('comment ') || line.startsWith('obj_info ')) continue;
		if (line === elements[0]) {
			inVertices = true;
			continue;
		}
		const property = /^property float ([a-zA-Z_]\w*)$/.exec(line)?.[1];
		if (!inVertices || !property || properties.includes(property) || properties.length >= 128)
			throw new Error('Choose a PLY with unique scalar float vertex properties.');
		properties.push(property);
	}
	const stride = properties.length * 4;
	if (
		!gaussianProperties.every((name) => properties.includes(name)) ||
		header.length + count * stride !== bytes.byteLength
	)
		throw new Error('The PLY Gaussian properties or payload size do not match its header.');
	const scales = new Set(['scale_0', 'scale_1', 'scale_2'].map((name) => properties.indexOf(name)));
	const view = new DataView(bytes);
	for (let start = header.length; start < bytes.byteLength; start += stride) {
		for (let i = 0; i < properties.length; i++) {
			const value = view.getFloat32(start + 4 * i, true);
			if (!Number.isFinite(value) || Math.abs(value) > (scales.has(i) ? 30 : 1e12))
				throw new Error('The PLY contains non-finite or unsupported Gaussian values.');
		}
	}
}

export async function inspectStudioFile(
	file: File,
	signal?: AbortSignal
): Promise<LocalStudioFile> {
	const extension = /\.(glb|ply)$/i.exec(file.name)?.[1]?.toLowerCase();
	if (!extension || !file.size || file.size > LOCAL_FILE_LIMIT || file.name.length > 200)
		throw new Error('Choose a self-contained GLB or Gaussian PLY file up to 100 MiB.');
	const bytes = await file.arrayBuffer();
	signal?.throwIfAborted();
	if (extension === 'ply') validateGaussianPly(bytes);
	else {
		const report = await analyseModel(file, signal);
		const error = report.findings.find((finding) => finding.tone === 'error');
		if (error) throw new Error(error.detail);
		const view = new DataView(bytes);
		// Reject URI fields in optional extension data as well as core glTF resources.
		JSON.parse(
			new TextDecoder().decode(new Uint8Array(bytes, 20, view.getUint32(12, true))),
			(key, value) => {
				if (key.toLowerCase() === 'uri')
					throw new Error('Local GLBs must not refer to external resources.');
				return value;
			}
		);
	}
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	signal?.throwIfAborted();
	const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
		''
	);
	return {
		id: `local-${extension}-${hex}`,
		name: file.name,
		kind: extension === 'glb' ? 'mesh' : 'splat',
		size: file.size
	};
}
