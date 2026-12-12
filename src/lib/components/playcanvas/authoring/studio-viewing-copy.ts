import { inspectStudioFile, LOCAL_FILE_LIMIT } from './studio-assets';

// Neither publication supplies a smaller Web3D derivative. Pin the complete inspected GLB,
// not a filename or a URL: a changed upload must go through the ordinary limits unchanged.
const previews = [
	{
		size: 9_916_464,
		sha256: '1bda736d90a9d8d7bd904bd6345abd654a2e55ee940734eb731ab86cd95fdaac',
		images: [1, 2, 3, 4, 5], // Codex: five 4096² colour maps, not the shared normal map.
		width: 2048,
		height: 2048
	},
	{
		size: 19_088_920,
		sha256: '12d08d87f0735af9fc75efa8526e741319816fc32ccd7be4203d5b6d5d60576c',
		images: [15], // Northumberland Road: the 9915 × 5250 baseline JPEG map only.
		width: 2479,
		height: 1313
	}
];

async function viewingCopy(file: File, signal: AbortSignal) {
	const plan = previews.find(({ size }) => file.size === size);
	if (!plan || !/\.glb$/i.test(file.name)) return { file };
	const bytes = new Uint8Array(await file.arrayBuffer());
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	signal.throwIfAborted();
	if (Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('') !== plan.sha256)
		return { file };

	if (typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined')
		throw new Error(
			'This browser cannot prepare the reduced texture preview. Open the original in Voyager.'
		);
	const header = new DataView(bytes.buffer);
	const bin = 20 + header.getUint32(12, true);
	const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, bin)));
	const { width, height } = plan;
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d');
	if (!context) throw new Error('A 2D canvas is required for the reduced texture preview.');
	// Decode serially at the requested size. The largest pinned input is 52,053,750 pixels;
	// no more than 4,194,304 pixels are requested or accepted per output bitmap.
	for (const index of plan.images) {
		signal.throwIfAborted();
		const image = gltf.images[index];
		const view = gltf.bufferViews[image.bufferView];
		const start = bin + 8 + view.byteOffset;
		const end = start + view.byteLength;
		const bitmap = await createImageBitmap(file.slice(start, end, 'image/jpeg'), {
			resizeWidth: width,
			resizeHeight: height,
			resizeQuality: 'high',
			imageOrientation: 'none'
		});
		try {
			signal.throwIfAborted();
			if (bitmap.width !== width || bitmap.height !== height)
				throw new Error('The browser could not resize the source texture safely.');
			context.drawImage(bitmap, 0, 0);
		} finally {
			bitmap.close();
		}
		const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
		if (jpeg.type !== 'image/jpeg' || !jpeg.size || jpeg.size > view.byteLength)
			throw new Error('Could not encode the reduced texture within its original buffer view.');
		bytes.set(new Uint8Array(await jpeg.arrayBuffer()), start);
		bytes.fill(0, start + jpeg.size, end);
		view.byteLength = jpeg.size;
	}

	// Keep every BIN-relative offset, including Draco payloads, and all non-image views.
	const json = new TextEncoder().encode(JSON.stringify(gltf));
	const padding = new Uint8Array((4 - (json.length % 4)) % 4).fill(0x20);
	header.setUint32(12, json.length + padding.length, true);
	header.setUint32(8, 20 + json.length + padding.length + bytes.length - bin, true);
	return {
		file: new File([bytes.subarray(0, 20), json, padding, bytes.subarray(bin)], file.name, {
			type: 'model/gltf-binary'
		}),
		preview: `Reduced texture preview · ${plan.images.length} ${plan.images.length === 1 ? 'JPEG' : 'JPEGs'} at ${width} × ${height}. Original unchanged.`
	};
}

/** Edition registries retain their source IDs. Only the validated runtime blob is replaced. */
export async function studioViewingFile(source: File, signal: AbortSignal, limit: number) {
	signal.throwIfAborted();
	const { file, preview } = await viewingCopy(source, signal);
	signal.throwIfAborted();
	const size = Math.max(source.size, file.size);
	if (size > Math.min(limit, LOCAL_FILE_LIMIT)) throw new Error('Studio model budget exceeded.');
	const { kind } = await inspectStudioFile(file, signal);
	return { file, kind, size, preview };
}
