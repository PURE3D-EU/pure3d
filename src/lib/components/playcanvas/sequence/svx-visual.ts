import { array, object } from '../authoring/svx-import-content';
import type { InspectionMaterial } from './inspection/inspection';
import type { SequenceEnvironment, SequencePoint } from './sequence-model';
import {
	projectSvxLights,
	sampleSequenceSun,
	validateSequenceLights,
	type SequenceLight
} from './svx-scene/lights';

export type SvxContext = {
	source: Record<string, unknown>;
	setup: Record<string, unknown>;
	sceneIndex: number;
	state: ReadonlyMap<string, unknown>;
	nodes: ReadonlyArray<{
		nodeIndex: number;
		modelIndex: number;
		instanceId: string;
		path: readonly number[];
	}>;
};

export type SequenceVisualMaterial = {
	colour?: string;
	roughness?: number;
	metalness?: number;
	occlusion?: number;
	doubleSided?: boolean;
};
export type SequenceSection = {
	enabled: boolean;
	axis: 'x' | 'y' | 'z';
	position: number;
	invert: boolean;
	excluded?: string[];
};
export type SequenceIbl = {
	index: 0 | 1 | 2;
	enabled: boolean;
	intensity: number;
	rotation: SequencePoint;
	/** Legacy Voyager enables the default reflection only with roughness/metalness textures. */
	legacyMappedMeshesOnly?: boolean;
};
export type SequenceVisual = {
	backdrop?: { style: 'solid' | 'linear' | 'radial'; edge?: string };
	toneMapping?: boolean;
	shader?: InspectionMaterial | 'default';
	gridColour?: string;
	gridOpacity?: number;
	floor?: {
		position: SequencePoint;
		radius: number;
		colour: string;
		opacity: number;
		autoSize: boolean;
		receiveShadow: boolean;
	};
	orthographicHeight?: number | null;
	clip?: { near: number; far: number } | null;
	orbit?: {
		enabled: boolean;
		fitOnLoad?: boolean;
		autoRotate?: boolean;
		minPitch?: number;
		maxPitch?: number;
		minYaw?: number;
		maxYaw?: number;
		minDistance?: number;
		maxDistance?: number;
	};
	lights?: SequenceLight[];
	ibl?: SequenceIbl;
	/** Null explicitly disables an inherited material override for this instance. */
	materials?: Record<string, SequenceVisualMaterial | null>;
	renderOrder?: Record<string, number>;
	section?: SequenceSection;
	tape?: {
		enabled: boolean;
		from: SequencePoint;
		to: SequencePoint;
		fromDirection?: SequencePoint;
		toDirection?: SequencePoint;
	};
};

type Read<T> = (value: unknown, path: string) => T;
const fail = (path: string, reason: string): never => {
	throw new Error(`${path}: ${reason}.`);
};
const record = (value: unknown, path: string): Record<string, unknown> => {
	if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'expected an object');
	return value as Record<string, unknown>;
};
const num =
	(min: number, max: number): Read<number> =>
	(value, path) => {
		if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
			return fail(path, `expected a number from ${min} to ${max}`);
		return value;
	};
const amount = num(0, 1);
const distance = num(0.000001, 1e9);
const coordinate = num(-1e9, 1e9);
const bool: Read<boolean> = (value, path) =>
	typeof value === 'boolean' ? value : fail(path, 'expected true or false');
const hex: Read<string> = (value, path) =>
	typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
		? value.toLowerCase()
		: fail(path, 'expected a six digit colour');
const instanceId: Read<string> = (value, path) =>
	typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,99}$/i.test(value)
		? value
		: fail(path, 'invalid instance identifier');
const vec: Read<SequencePoint> = (value, path) =>
	Array.isArray(value) && value.length === 3
		? [coordinate(value[0], path), coordinate(value[1], path), coordinate(value[2], path)]
		: fail(path, 'expected three coordinates');
const direction: Read<SequencePoint> = (value, path) => {
	const vector = vec(value, path);
	const length = Math.hypot(...vector);
	if (length < 0.000001) fail(path, 'expected a nonzero direction');
	return vector.map((value) => value / length) as SequencePoint;
};
const choice =
	<const T extends string>(...options: T[]): Read<T> =>
	(value, path) =>
		options.includes(value as T) ? (value as T) : fail(path, `expected ${options.join(' or ')}`);
const unpack =
	<T>(readers: { [K in keyof T]-?: Read<Exclude<T[K], undefined>> }): Read<Partial<T>> =>
	(value, path) => {
		const fields = record(value, path);
		return Object.fromEntries(
			Object.entries<Read<unknown>>(readers).flatMap(([key, read]) =>
				fields[key] === undefined ? [] : [[key, read(fields[key], `${path}.${key}`)]]
			)
		) as Partial<T>;
	};
const material = unpack<SequenceVisualMaterial>({
	colour: hex,
	roughness: amount,
	metalness: amount,
	occlusion: amount,
	doubleSided: bool
});
const orbit: Read<NonNullable<SequenceVisual['orbit']>> = (value, path) => {
	const read = unpack<NonNullable<SequenceVisual['orbit']>>({
		enabled: bool,
		fitOnLoad: bool,
		autoRotate: bool,
		minPitch: num(-90, 90),
		maxPitch: num(-90, 90),
		minYaw: num(-360, 360),
		maxYaw: num(-360, 360),
		minDistance: distance,
		maxDistance: distance
	})(value, path);
	for (const [min, max] of [
		[read.minPitch, read.maxPitch],
		[read.minYaw, read.maxYaw],
		[read.minDistance, read.maxDistance]
	]) {
		if (min !== undefined && max !== undefined && min > max)
			fail(path, 'minimum bounds cannot exceed maximum bounds');
	}
	return { ...read, enabled: bool(read.enabled, `${path}.enabled`) };
};

export const validateSequenceVisual = (value: unknown, path = 'visual'): SequenceVisual =>
	unpack<SequenceVisual>({
		backdrop: (value, path) => {
			const { style, edge } = record(value, path);
			const kind = choice('solid', 'linear', 'radial')(style, `${path}.style`);
			return kind === 'solid' ? { style: kind } : { style: kind, edge: hex(edge, `${path}.edge`) };
		},
		toneMapping: bool,
		shader: choice('default', 'clay', 'xray', 'wireframe', 'normals'),
		gridColour: hex,
		gridOpacity: amount,
		floor: (value, path) => {
			const { position, radius, colour, opacity, autoSize, receiveShadow } = record(value, path);
			return {
				position: vec(position, `${path}.position`),
				radius: distance(radius, `${path}.radius`),
				colour: hex(colour, `${path}.colour`),
				opacity: amount(opacity, `${path}.opacity`),
				autoSize: bool(autoSize, `${path}.autoSize`),
				receiveShadow: bool(receiveShadow, `${path}.receiveShadow`)
			};
		},
		orthographicHeight: (value, path) => (value === null ? null : distance(value, path)),
		clip: (value, path) => {
			if (value === null) return null;
			const { near, far } = record(value, path);
			const result = { near: distance(near, `${path}.near`), far: distance(far, `${path}.far`) };
			if (result.near >= result.far) fail(path, 'far distance must exceed near distance');
			return result;
		},
		orbit,
		lights: validateSequenceLights,
		ibl: (value, path) => {
			const { index, enabled, intensity, rotation, legacyMappedMeshesOnly } = record(value, path);
			if (index !== 0 && index !== 1 && index !== 2)
				return fail(`${path}.index`, 'unknown built-in HDR map');
			return {
				index,
				enabled: bool(enabled, `${path}.enabled`),
				intensity: num(0, 100)(intensity, `${path}.intensity`),
				rotation: vec(rotation, `${path}.rotation`).map((n) =>
					num(-360, 360)(n, `${path}.rotation`)
				) as SequencePoint,
				legacyMappedMeshesOnly:
					legacyMappedMeshesOnly === undefined
						? undefined
						: bool(legacyMappedMeshesOnly, `${path}.legacyMappedMeshesOnly`)
			};
		},
		materials: (value, path) => {
			const entries = Object.entries(record(value, path));
			if (entries.length > 32) fail(path, 'expected at most 32 model materials');
			return Object.fromEntries(
				entries.map(([id, value]) => {
					return [instanceId(id, path), value === null ? null : material(value, `${path}.${id}`)];
				})
			);
		},
		renderOrder: (value, path) => {
			const entries = Object.entries(record(value, path));
			if (entries.length > 32) fail(path, 'expected at most 32 model references');
			return Object.fromEntries(
				entries.map(([id, value]) => [instanceId(id, path), coordinate(value, `${path}.${id}`)])
			);
		},
		section: (value, path) => {
			const { enabled, axis, position, invert, excluded } = record(value, path);
			if (excluded !== undefined && (!Array.isArray(excluded) || excluded.length > 32))
				fail(`${path}.excluded`, 'expected at most 32 model references');
			return {
				enabled: bool(enabled, `${path}.enabled`),
				axis: choice('x', 'y', 'z')(axis, `${path}.axis`),
				position: amount(position, `${path}.position`),
				invert: bool(invert, `${path}.invert`),
				excluded: Array.isArray(excluded)
					? [...new Set(excluded.map((value) => instanceId(value, `${path}.excluded`)))]
					: undefined
			};
		},
		tape: (value, path) => {
			const { enabled, from, to, fromDirection, toDirection } = record(value, path);
			const a = vec(from, `${path}.from`);
			const b = vec(to, `${path}.to`);
			if (a.every((n, i) => n === b[i])) fail(path, 'tape endpoints must differ');
			return {
				enabled: bool(enabled, `${path}.enabled`),
				from: a,
				to: b,
				fromDirection:
					fromDirection === undefined
						? undefined
						: direction(fromDirection, `${path}.fromDirection`),
				toDirection:
					toDirection === undefined ? undefined : direction(toDirection, `${path}.toDirection`)
			};
		}
	})(value, path);

function sourceColour(value: unknown, linear = false) {
	if (
		!Array.isArray(value) ||
		value.length !== 3 ||
		!value.every((n) => typeof n === 'number' && n >= 0 && n <= 1)
	)
		throw new Error('invalid source colour');
	const srgb = (n: number) =>
		!linear ? n : n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055;
	return (
		'#' +
		value
			.map((n) =>
				Math.round(srgb(n) * 255)
					.toString(16)
					.padStart(2, '0')
			)
			.join('')
	);
}

/** Project only reviewed properties of the active scene; no resource resolution happens here. */
export function projectSvxVisual(context: SvxContext): {
	visual?: SequenceVisual;
	environment: Partial<
		Pick<SequenceEnvironment, 'background' | 'grid' | 'ground' | 'exposure' | 'ambient'>
	>;
	warnings: string[];
} {
	const { source, setup, sceneIndex, state, nodes: bindings } = context;
	const scene = object(array(source.scenes)[sceneIndex]);
	const metre = new Map([
		['m', 1],
		['cm', 0.01],
		['mm', 0.001]
	]).get(String(scene.units ?? 'cm'));
	const visual: SequenceVisual = {};
	const environment: ReturnType<typeof projectSvxVisual>['environment'] = {};
	const warnings: string[] = [];
	const get = (component: string, key: string, fallback?: unknown) =>
		state.get(`scenes/${sceneIndex}/setup/${component}/${key}`) ??
		object(setup[component])[key] ??
		fallback;
	const has = (component: string) =>
		setup[component] !== undefined ||
		[...state.keys()].some((key) => key.startsWith(`scenes/${sceneIndex}/setup/${component}/`));
	const tryRead = (path: string, read: () => void) => {
		try {
			read();
		} catch {
			warnings.push(`${path}: unsupported or invalid source values were omitted.`);
		}
	};
	const spatial = (value: unknown, path: string): SequencePoint => {
		if (!metre) fail(path, 'unsupported scene units');
		return vec(value, path).map((component) => component * metre!) as SequencePoint;
	};
	if (has('background'))
		tryRead('Background', () => {
			const style = choice(
				'Solid',
				'LinearGradient',
				'RadialGradient'
			)(get('background', 'style', 'Solid'), 'background.style');
			const background = sourceColour(get('background', 'color0'));
			const backdrop: SequenceVisual['backdrop'] =
				style === 'Solid'
					? { style: 'solid' }
					: {
							style: style === 'LinearGradient' ? 'linear' : 'radial',
							edge: sourceColour(get('background', 'color1'))
						};
			environment.background = background;
			visual.backdrop = backdrop;
		});
	for (const [component, field] of [
		['grid', 'grid'],
		['floor', 'ground']
	] as const) {
		const value = get(component, 'visible');
		if (value !== undefined)
			tryRead(`${component}.visible`, () => {
				environment[field] = bool(value, `${component}.visible`);
			});
	}
	if (has('grid') && get('grid', 'color') !== undefined)
		tryRead('Grid colour', () => {
			visual.gridColour = sourceColour(get('grid', 'color'));
		});
	// CVGrid snapshot opacity is independent of its initial visible checkbox.
	if (has('grid'))
		tryRead('Grid opacity', () => {
			visual.gridOpacity = amount(get('grid', 'opacity', 1), 'grid.opacity');
		});
	if (has('floor'))
		tryRead('Floor', () => {
			if (!metre) fail('floor', 'unsupported scene units');
			visual.floor = {
				position: spatial(get('floor', 'position'), 'floor.position'),
				radius: distance(distance(get('floor', 'size'), 'floor.size') * metre!, 'floor.radius'),
				colour: sourceColour(get('floor', 'color'), true),
				opacity: amount(get('floor', 'opacity'), 'floor.opacity'),
				autoSize: bool(get('floor', 'autoSize', true), 'floor.autoSize'),
				receiveShadow: bool(get('floor', 'receiveShadow', false), 'floor.receiveShadow')
			};
		});
	if (has('viewer')) {
		const tone = get('viewer', 'toneMapping');
		if (tone !== undefined)
			tryRead('Tone mapping', () => {
				visual.toneMapping = bool(tone, 'viewer.toneMapping');
			});
		const exposure = get('viewer', 'exposure');
		if (exposure !== undefined)
			tryRead('Exposure', () => {
				environment.exposure = num(0.01, 16)(exposure, 'viewer.exposure');
			});
		const shader = get('viewer', 'shader');
		if (shader !== undefined)
			tryRead('Viewer shader', () => {
				const names = ['Default', 'Clay', 'XRay', 'Normals', 'Wireframe'] as const;
				const modes = ['default', 'clay', 'xray', 'normals', 'wireframe'] as const;
				const index =
					typeof shader === 'number' ? shader : names.indexOf(shader as (typeof names)[number]);
				if (!modes[index]) fail('viewer.shader', 'invalid source shader');
				visual.shader = modes[index];
			});
	}
	if (has('navigation'))
		tryRead('Navigation', () => {
			const nav = object(setup.navigation);
			if (get('navigation', 'type') !== 'Orbit') fail('navigation.type', 'only orbit is supported');
			const limits = object(nav.orbit);
			const bound = (key: string, index: number, factor = 1) => {
				const value = array(
					state.get(`scenes/${sceneIndex}/setup/navigation/${key}`) ?? limits[key]
				)[index];
				return value == null ? undefined : coordinate(value, key) * factor;
			};
			visual.orbit = orbit(
				{
					enabled: get('navigation', 'enabled'),
					fitOnLoad: get('navigation', 'autoZoom'),
					autoRotate: get('navigation', 'autoRotation'),
					minPitch: bound('minOrbit', 0),
					maxPitch: bound('maxOrbit', 0),
					minYaw: bound('minOrbit', 1),
					maxYaw: bound('maxOrbit', 1),
					minDistance: metre && bound('minOffset', 2, metre),
					maxDistance: metre && bound('maxOffset', 2, metre)
				},
				'navigation.orbit'
			);
			if (
				['minOffset', 'maxOffset', 'minOrbit', 'maxOrbit'].some((key) =>
					key.endsWith('Offset')
						? array(limits[key])
								.slice(0, 2)
								.some((n) => n != null)
						: array(limits[key])[2] != null
				)
			)
				warnings.push('Voyager pan and roll limits remain in the original viewer.');
		});
	const sceneNodes = array(source.nodes);
	const cameras = array(source.cameras);
	const open = [...array(scene.nodes)];
	const seen = new Set<number>();
	const activeCameras: number[] = [];
	for (let i = 0; i < open.length && i < 2000; i++) {
		const id = open[i];
		if (typeof id !== 'number' || !Number.isInteger(id) || seen.has(id) || !sceneNodes[id])
			continue;
		seen.add(id);
		const node = object(sceneNodes[id]);
		if (typeof node.camera === 'number' && Number.isInteger(node.camera) && cameras[node.camera])
			activeCameras.push(node.camera);
		open.push(...array(node.children).slice(0, 2000 - open.length));
	}
	if (activeCameras.length === 1)
		tryRead('Camera optics', () => {
			const id = activeCameras[0];
			const camera = object(cameras[id]);
			const read = (key: string, fallback: unknown) => state.get(`camera/${id}/${key}`) ?? fallback;
			const projection = get('navigation', 'projection', read('projection', camera.type));
			const orthographic = projection === 'orthographic' || projection === 'Orthographic';
			const lens = object(camera[orthographic ? 'orthographic' : 'perspective']);
			if (orthographic) {
				if (!metre) fail('camera.ymag', 'unsupported scene units');
				const nav = object(setup.navigation);
				const usesOrbit =
					get('navigation', 'enabled') === true && get('navigation', 'type') === 'Orbit';
				const offset = array(get('navigation', 'offset', object(nav.orbit).offset));
				visual.orthographicHeight = distance(
					(distance(usesOrbit ? offset[2] : read('size', lens.ymag), 'camera.ymag') * metre!) / 2,
					'camera.height'
				);
				const max = array(get('navigation', 'maxOffset', object(nav.orbit).maxOffset))[2];
				if (usesOrbit && typeof max === 'number' && max > 0) {
					const far = distance(max * metre! * 2, 'camera.far');
					const near = distance(
						distance(read('near', lens.znear), 'camera.near') * metre!,
						'camera.near'
					);
					if (near < far) visual.clip = { near, far };
				}
			} else if (projection !== 'perspective' && projection !== 'Perspective') {
				fail('camera.projection', 'unsupported source camera projection');
			}
			if (!visual.clip && read('autoNearFar', camera.autoNearFar) === false) {
				if (!metre) fail('camera.clip', 'unsupported scene units');
				const near = distance(
					distance(read('near', lens.znear), 'camera.near') * metre!,
					'camera.near'
				);
				const far = distance(distance(read('far', lens.zfar), 'camera.far') * metre!, 'camera.far');
				if (near >= far) fail('camera.clip', 'far must exceed near');
				visual.clip = { near, far };
			}
		});
	else if (activeCameras.length > 1)
		warnings.push('Multiple active-scene cameras were not projected.');
	if (has('slicer'))
		tryRead('Scene section', () => {
			const axis = get('slicer', 'axis');
			visual.section = {
				enabled: bool(get('slicer', 'enabled'), 'slicer.enabled'),
				axis: choice(
					'x',
					'y',
					'z'
				)(
					typeof axis === 'number' ? ['x', 'y', 'z'][axis] : String(axis).toLowerCase(),
					'slicer.axis'
				),
				position: amount(get('slicer', 'position'), 'slicer.position'),
				invert: bool(get('slicer', 'inverted'), 'slicer.inverted'),
				excluded: bindings
					.filter(({ modelIndex }) => state.get(`model/${modelIndex}/slicerEnabled`) === false)
					.map(({ instanceId }) => instanceId)
			};
		});
	if (has('tape'))
		tryRead('Scene tape', () => {
			// Voyager's serialized "enabled" configures tape visibility; snapshots address visible.
			const enabled = bool(get('tape', 'visible', get('tape', 'enabled', false)), 'tape.visible');
			const from = get('tape', 'startPosition');
			const to = get('tape', 'endPosition');
			if (!enabled && (from === undefined || to === undefined)) return;
			const a = spatial(from, 'tape.startPosition');
			const b = spatial(to, 'tape.endPosition');
			if (a.every((n, i) => n === b[i])) {
				if (enabled) fail('tape', 'endpoints must differ');
				return;
			}
			visual.tape = { enabled, from: a, to: b };
			const start = get('tape', 'startDirection');
			const end = get('tape', 'endDirection');
			if (start !== undefined)
				tryRead('Tape start direction', () => {
					visual.tape!.fromDirection = direction(start, 'tape.startDirection');
				});
			if (end !== undefined)
				tryRead('Tape end direction', () => {
					visual.tape!.toDirection = direction(end, 'tape.endDirection');
				});
		});
	const models = array(source.models);
	const materials: NonNullable<SequenceVisual['materials']> = {};
	for (const { modelIndex, instanceId } of bindings) {
		const data = object(models[modelIndex]);
		const original = object(data.material);
		const read = (key: string) => state.get(`model/${modelIndex}/${key}`) ?? original[key];
		if (data.renderOrder !== undefined || state.has(`model/${modelIndex}/renderOrder`))
			tryRead(`Model ${modelIndex + 1} render order`, () => {
				(visual.renderOrder ??= {})[instanceId] = coordinate(
					state.get(`model/${modelIndex}/renderOrder`) ?? data.renderOrder,
					'model.renderOrder'
				);
			});
		if (data.shadowSide !== undefined)
			warnings.push(
				'Voyager’s independent shadow face preference is not reproduced; shadows use native mesh culling.'
			);
		const enabled = state.get(`model/${modelIndex}/override`) ?? Object.keys(original).length > 0;
		if (enabled !== true) continue;
		const override: SequenceVisualMaterial = {};
		for (const key of ['roughness', 'metalness', 'occlusion'] as const) {
			const value = read(key);
			if (value !== undefined)
				tryRead(`Model ${modelIndex + 1} ${key}`, () => {
					override[key] = amount(value, key);
				});
		}
		const tint = read('color');
		if (tint !== undefined)
			tryRead(`Model ${modelIndex + 1} colour`, () => {
				override.colour = sourceColour(tint, true);
			});
		const sides = read('doubleSided');
		if (sides !== undefined)
			tryRead(`Model ${modelIndex + 1} sidedness`, () => {
				override.doubleSided = bool(sides, 'material.doubleSided');
			});
		if (Object.keys(override).length) materials[instanceId] = override;
	}
	if (Object.keys(materials).length) visual.materials = materials;
	const lights = projectSvxLights(context);
	if (lights.lights !== undefined) {
		visual.lights = lights.lights;
		environment.ambient = 0;
	}
	warnings.push(...lights.warnings);
	const gamma = get('viewer', 'gamma');
	if (gamma !== undefined && gamma !== 2)
		warnings.push(
			'Voyager stores this gamma value but its deployed viewer does not apply custom gamma.'
		);
	if (setup.environment !== undefined) {
		const definitions = array(source.lights);
		const supportedEnvironment = [...seen].flatMap((nodeIndex) => {
			const lightIndex = object(sceneNodes[nodeIndex]).light;
			const lamp = object(definitions[Number(lightIndex)]);
			return lamp.type === 'environment' ? [{ lamp, lightIndex }] : [];
		});
		const index = get('environment', 'index', 0);
		const explicit = supportedEnvironment[0];
		if (get('environment', 'visible') === true)
			warnings.push(
				'The Voyager environment backdrop is not reproduced; Studio preserves the authored colour backdrop.'
			);
		if (supportedEnvironment.length > 1)
			warnings.push(
				'Multiple environment light nodes share one reflection map in Voyager; Studio uses the first active-scene reference.'
			);
		if (index !== 0 && index !== 1 && index !== 2) {
			warnings.push('The custom Voyager reflection map remains in the original viewer.');
		} else
			tryRead('Environment lighting', () => {
				const enabled = explicit
					? bool(
							state.get(`light/${explicit.lightIndex}/enabled`) ?? explicit.lamp.enabled ?? true,
							'environment.enabled'
						)
					: true;
				const intensity = explicit
					? num(0, 100)(
							state.get(`light/${explicit.lightIndex}/intensity`) ?? explicit.lamp.intensity ?? 1,
							'environment.intensity'
						)
					: 1;
				const rotation = vec(get('environment', 'rotation', [0, 0, 0]), 'environment.rotation').map(
					(n) => ((((n + 180) % 360) + 360) % 360) - 180
				) as SequencePoint;
				visual.ibl = { index, enabled, intensity, rotation, legacyMappedMeshesOnly: !explicit };
			});
	}
	return { visual: Object.keys(visual).length ? visual : undefined, environment, warnings };
}

export function blendSequenceVisual(
	from: SequenceVisual | undefined,
	to: SequenceVisual | undefined,
	factor: number,
	switched: boolean
): SequenceVisual | undefined {
	const current = switched ? to : from;
	if (!current || !from || !to) return current;
	const mix = (a: number, b: number) => a + (b - a) * factor;
	const point = (a: SequencePoint, b: SequencePoint) =>
		a.map((n, i) => mix(n, b[i])) as SequencePoint;
	const optional = (a: number | undefined, b: number | undefined, result: number | undefined) =>
		a !== undefined && b !== undefined ? mix(a, b) : result;
	const colour = (a: string | undefined, b: string | undefined, result: string | undefined) =>
		a && b
			? '#' +
				[1, 3, 5]
					.map((i) =>
						Math.round(
							mix(parseInt(a.substring(i, i + 2), 16), parseInt(b.substring(i, i + 2), 16))
						)
							.toString(16)
							.padStart(2, '0')
					)
					.join('')
			: result;
	const next = { ...current };
	if (typeof from.orthographicHeight === 'number' && typeof to.orthographicHeight === 'number')
		next.orthographicHeight = mix(from.orthographicHeight, to.orthographicHeight);
	next.gridColour = colour(from.gridColour, to.gridColour, current.gridColour);
	next.gridOpacity = optional(from.gridOpacity, to.gridOpacity, current.gridOpacity);
	if (current.backdrop)
		next.backdrop = {
			...current.backdrop,
			edge: colour(from.backdrop?.edge, to.backdrop?.edge, current.backdrop.edge)
		};
	if (current.floor && from.floor && to.floor)
		next.floor = {
			...current.floor,
			position: point(from.floor.position, to.floor.position),
			radius: mix(from.floor.radius, to.floor.radius),
			opacity: mix(from.floor.opacity, to.floor.opacity),
			colour: colour(from.floor.colour, to.floor.colour, current.floor.colour)!
		};
	if (current.clip && from.clip && to.clip)
		next.clip = { near: mix(from.clip.near, to.clip.near), far: mix(from.clip.far, to.clip.far) };
	if (current.ibl && from.ibl && to.ibl)
		next.ibl = {
			...current.ibl,
			intensity: mix(from.ibl.intensity, to.ibl.intensity),
			rotation: point(from.ibl.rotation, to.ibl.rotation)
		};
	if (current.section && from.section?.axis === to.section?.axis && from.section && to.section)
		next.section = {
			...current.section,
			position: mix(from.section.position, to.section.position)
		};
	if (current.tape && from.tape && to.tape)
		next.tape = {
			...current.tape,
			from: point(from.tape.from, to.tape.from),
			to: point(from.tape.to, to.tape.to)
		};
	if (current.lights && from.lights && to.lights) {
		const previous = new Map(from.lights.map((lamp) => [lamp.id, lamp]));
		const destination = new Map(to.lights.map((lamp) => [lamp.id, lamp]));
		next.lights = current.lights.map((lamp) => {
			const a = previous.get(lamp.id);
			const b = destination.get(lamp.id);
			if (!a || !b) return lamp;
			const base = {
				...lamp,
				intensity: mix(a.intensity, b.intensity),
				colour: colour(a.colour, b.colour, lamp.colour)!
			};
			if (base.type === 'directional' && a.type === 'directional' && b.type === 'directional') {
				const direction = point(a.direction, b.direction);
				return {
					...base,
					direction: Math.hypot(...direction) > 1e-6 ? direction : base.direction,
					shadowIntensity: mix(a.shadowIntensity ?? 1, b.shadowIntensity ?? 1)
				};
			}
			if (base.type === 'point' && a.type === 'point' && b.type === 'point')
				return {
					...base,
					position: point(a.position, b.position),
					range: a.range && b.range ? mix(a.range, b.range) : base.range
				};
			if (
				base.type === 'sun' &&
				a.type === 'sun' &&
				b.type === 'sun' &&
				(a.solarOverrides || b.solarOverrides || a.sun.intensityFactor !== b.sun.intensityFactor)
			) {
				const before = sampleSequenceSun(a);
				const after = sampleSequenceSun(b);
				return {
					...base,
					shadowIntensity: mix(a.shadowIntensity ?? 1, b.shadowIntensity ?? 1),
					solarOverrides: {
						intensity: mix(before.intensity, after.intensity),
						colour: colour(before.colour, after.colour, lamp.colour)
					}
				};
			}
			return base;
		});
	}
	if (current.materials && from.materials && to.materials) {
		next.materials = Object.fromEntries(
			Object.entries(current.materials).map(([id, material]) => {
				const a = from.materials![id];
				const b = to.materials![id];
				return [
					id,
					a && b && material
						? {
								...material,
								colour: colour(a.colour, b.colour, material.colour),
								roughness: optional(a.roughness, b.roughness, material.roughness),
								metalness: optional(a.metalness, b.metalness, material.metalness),
								occlusion: optional(a.occlusion, b.occlusion, material.occlusion)
							}
						: material
				];
			})
		);
	}
	return next;
}

/** Snapshot appearance fields are sparse. Null material rows explicitly restore the asset. */
export function mergeSequenceVisual(
	base?: SequenceVisual,
	patch?: SequenceVisual
): SequenceVisual | undefined {
	if (!base || !patch) return patch ?? base;
	const visual = { ...base, ...patch };
	if (patch.materials) {
		const materials = { ...base.materials };
		for (const [id, override] of Object.entries(patch.materials))
			materials[id] = override === null ? null : { ...materials[id], ...override };
		visual.materials = materials;
	}
	if (patch.renderOrder) visual.renderOrder = { ...base.renderOrder, ...patch.renderOrder };
	return visual;
}

/** Convert a complete source frame to a stop patch without baking the scene defaults. */
export function diffSequenceVisual(
	base?: SequenceVisual,
	frame?: SequenceVisual
): SequenceVisual | undefined {
	if (!base || !frame) return frame;
	const { materials, renderOrder, ...rest } = frame;
	const patch: SequenceVisual = Object.fromEntries(
		Object.entries(rest).filter(
			([key, value]) => JSON.stringify(base[key as keyof SequenceVisual]) !== JSON.stringify(value)
		)
	);
	if (base.clip && frame.clip === undefined) patch.clip = null;
	if (base.orthographicHeight !== undefined && frame.orthographicHeight === undefined)
		patch.orthographicHeight = null;
	for (const [id, order] of Object.entries(renderOrder ?? {})) {
		if (order !== (base.renderOrder?.[id] ?? 0)) (patch.renderOrder ??= {})[id] = order;
	}
	const ids = new Set([...Object.keys(base.materials ?? {}), ...Object.keys(materials ?? {})]);
	for (const id of ids) {
		const before = base.materials?.[id];
		const after = materials?.[id];
		if (!after) {
			if (before) (patch.materials ??= {})[id] = null;
			continue;
		}
		const difference = Object.fromEntries(
			Object.entries(after).filter(
				([field, value]) => value !== before?.[field as keyof SequenceVisualMaterial]
			)
		);
		if (Object.keys(difference).length) (patch.materials ??= {})[id] = difference;
	}
	return Object.keys(patch).length ? patch : undefined;
}
