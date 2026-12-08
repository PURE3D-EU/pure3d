import { DEFAULT_VOYAGER_VERSION, getVoyagerResourceRoot } from '$lib/utils/asset-urls';

export function configureAuthoringDraco(pc: typeof import('playcanvas')) {
	const root = `${getVoyagerResourceRoot(DEFAULT_VOYAGER_VERSION)}js/draco/`;
	pc.dracoInitialize({
		jsUrl: `${root}draco_wasm_wrapper.js`,
		wasmUrl: `${root}draco_decoder.wasm`,
		lazyInit: true
	});
}
