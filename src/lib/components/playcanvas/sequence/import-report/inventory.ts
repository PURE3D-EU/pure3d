import { array, object, text } from '../../authoring/svx-import-content';

// Classification vocabulary, not a second schema validator or a guarantee of playback.
const fields = {
	document: 'asset scene scenes nodes setups metas models cameras lights',
	scene: 'name units nodes setup meta',
	setup:
		'language tours snapshots viewer interface navigation background floor grid environment slicer tape audio reader derivatives units',
	viewer:
		'shader exposure gamma toneMapping annotationsVisible activeAnnotation activeTags radioTags sortedTags arScale isWallMountAR variant',
	model:
		'units rotation translation visible boundingBox tags renderOrder shadowSide material derivatives annotations meta quality variant overlayMap',
	meta: 'collection articles audio images process actions',
	node: 'name children meta model camera light translation rotation scale matrix'
};

const objectTargets: Record<string, string> = {
	node: 'position rotation scale',
	model:
		'position rotation visible quality variant overlayMap renderOrder override slicerEnabled color opacity hiddenOpacity roughness metalness occlusion doubleSided',
	light: 'color enabled intensity',
	camera: 'projection near far autoNearFar size'
};
const setupTargets: Record<string, string> = {
	background: 'style color0 color1',
	floor: 'visible position size color opacity autoSize receiveShadow',
	grid: 'visible color opacity',
	navigation:
		'orbit offset minOrbit maxOrbit minOffset maxOffset type enabled autoZoom autoRotation projection',
	reader: 'enabled position articleId',
	slicer: 'axis position enabled inverted',
	tape: 'visible enabled startDirection startPosition endDirection endPosition',
	viewer: 'activeAnnotation activeTags annotationsVisible exposure shader variant toneMapping',
	audio: 'narrationId',
	language: 'language'
};

function recognisedTarget(target: string, sceneIndex: number) {
	const prefix = `scenes/${sceneIndex}/setup/`;
	const setup = target.startsWith(prefix);
	const group = setup ? setupTargets : objectTargets;
	const match = setup
		? /^(\w+)\/(\w+)$/.exec(target.slice(prefix.length))
		: /^(\w+)\/\d+\/(\w+)$/.exec(target);
	return !!match && Object.hasOwn(group, match[1]) && group[match[1]].split(' ').includes(match[2]);
}

/** Inspect only records reachable from the validated active scene. Never return source paths as links. */
export function inventorySvx(source: Record<string, unknown>) {
	const sceneIndex = Number.isInteger(source.scene) ? Number(source.scene) : 0;
	const scenes = array(source.scenes);
	const scene = object(scenes[sceneIndex]);
	const setup = object(array(source.setups)[Number(scene.setup)]);
	const unknown = new Set<string>();
	const inspect = (group: keyof typeof fields, value: unknown) => {
		const known = fields[group].split(' ');
		for (const key of Object.keys(object(value))) {
			if (!known.includes(key))
				unknown.add(`${group}.${/^[a-zA-Z]\w{0,39}$/.test(key) ? key : '(other field)'}`);
		}
	};
	inspect('document', source);
	inspect('scene', scene);
	inspect('setup', setup);
	inspect('viewer', setup.viewer);
	const metadata = new Set<unknown>([scene.meta]);
	const nodes = new Set(array(scene.nodes));
	const models = new Set<unknown>();
	let modelNodes = 0;
	let derivatives = 0;
	let cameras = 0;
	let lights = 0;
	for (const id of nodes) {
		if (!Number.isInteger(id)) continue;
		const node = object(array(source.nodes)[Number(id)]);
		inspect('node', node);
		metadata.add(node.meta);
		if (Number.isInteger(node.camera)) cameras++;
		if (Number.isInteger(node.light)) lights++;
		if (Number.isInteger(node.model)) {
			const model = array(source.models)[Number(node.model)];
			modelNodes++;
			derivatives += array(object(model).derivatives).length;
			if (model) models.add(model);
		}
		for (const child of array(node.children)) nodes.add(child);
	}
	for (const model of models) {
		inspect('model', model);
		metadata.add(object(model).meta);
	}
	const audioIds = new Set<string>();
	let actions = 0;
	let images = 0;
	let processNotes = 0;
	for (const index of metadata) {
		if (!Number.isInteger(index)) continue;
		const meta = object(array(source.metas)[Number(index)]);
		inspect('meta', meta);
		for (const item of array(meta.audio)) {
			const id = text(object(item).id);
			if (id) audioIds.add(id);
		}
		actions += array(meta.actions).length;
		images += array(meta.images).length;
		processNotes += array(object(meta.process).notes).length;
	}
	const snapshots = object(setup.snapshots);
	const targets = array(snapshots.targets);
	const unknownTargets = targets.flatMap((target, i) =>
		recognisedTarget(text(target), sceneIndex) ? [] : [i + 1]
	);
	const states = array(snapshots.states);
	const stateIds = new Set<string>();
	let ambiguousStates = 0;
	for (const value of states) {
		const state = object(value);
		const id = text(state.id);
		if (!id || stateIds.has(id) || array(state.values).length !== targets.length) ambiguousStates++;
		if (id) stateIds.add(id);
	}
	return {
		scene: sceneIndex + 1,
		sceneCount: scenes.length,
		setup,
		shadowSide: [...models].some((model) => object(model).shadowSide !== undefined),
		modelNodes,
		derivatives,
		cameras,
		lights,
		actions,
		images,
		processNotes,
		audio: audioIds.size,
		stateIds,
		states: states.length,
		ambiguousStates,
		targets: targets.length,
		unknownTargets,
		unknownFields: [...unknown]
	};
}
