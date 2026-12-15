import jsUrl from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url';
import wasmUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url';

export function configureAuthoringDraco(pc: typeof import('playcanvas')) {
	pc.dracoInitialize({ jsUrl, wasmUrl, lazyInit: true });
}
