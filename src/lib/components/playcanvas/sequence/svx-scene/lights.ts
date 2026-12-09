import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { validSolarDate } from '../../authoring/solar';
import type { SequencePoint } from '../sequence-model';
import type { SvxContext } from '../svx-visual';

type Light = {
	/** Index of the active scene's node, not its referenced lights[] entry. */
	id: number;
	enabled: boolean;
	colour: string;
	intensity: number;
	followCameraYaw: boolean;
};
type LightShadows = {
	castShadows?: boolean;
	/** Dimensionless depth of shadow darkening; omitted means 1. */
	shadowIntensity?: number;
};
export type SequenceSunSettings = {
	/** Absolute ISO instant; timeZone is retained for displaying/editing local civil time. */
	instant: string;
	timeZone?: string;
	latitude: number;
	longitude: number;
	intensityFactor: number;
};
type SolarBasis = [SequencePoint, SequencePoint, SequencePoint];
export type SequenceSunLight = Light &
	LightShadows & {
		type: 'sun';
		sun: SequenceSunSettings;
		/** Voyager-to-stage directional basis before any live camera yaw. */
		solarBasis?: SolarBasis;
		solarOverrides?: Partial<Pick<Light, 'colour' | 'intensity'>>;
	};
export type SequenceLight = Light &
	(
		| ({ type: 'directional'; direction: SequencePoint } & LightShadows)
		| { type: 'point'; position: SequencePoint; range: number }
		| SequenceSunLight
	);

export const MAX_DIRECTIONAL_SHADOW_CASTERS = 2;
export const MAX_SUN_INTENSITY_FACTOR = 400;
const MAX_NODES = 2000;
const MAX_LIGHTS = 32;
const MAX_COORDINATE = 1e9;
const MAX_INTENSITY = 1000;
const MIN_RANGE = 1e-8;
const metres = new Map([
	['m', 1],
	['cm', 0.01],
	['mm', 0.001]
]);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const record = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
const numberIn = (value: unknown, min: number, max: number): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const index = (value: unknown, limit: number): value is number =>
	numberIn(value, 0, limit - 1) && Number.isInteger(value);
const vector = (value: unknown, min = -MAX_COORDINATE, max = MAX_COORDINATE): value is SequencePoint =>
	Array.isArray(value) &&
	value.length === 3 &&
	numberIn(value[0], min, max) &&
	numberIn(value[1], min, max) &&
	numberIn(value[2], min, max);
const lightRange = (value: unknown): value is number =>
	value === 0 || numberIn(value, MIN_RANGE, MAX_COORDINATE);
const hex = (value: unknown): value is string =>
	typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
const linearHex = (colour: SequencePoint) =>
	'#' +
	colour
		.map((n) => (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055))
		.map((n) => Math.round(n * 255).toString(16).padStart(2, '0'))
		.join('');

function solarSettings(value: unknown): SequenceSunSettings | undefined {
	const { instant, timeZone, latitude, longitude, intensityFactor } = record(value);
	if (
		typeof instant !== 'string' ||
		!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(instant) ||
		!validSolarDate(instant.slice(0, 10)) ||
		!numberIn(latitude, -90, 90) ||
		!numberIn(longitude, -180, 180) ||
		!numberIn(intensityFactor, 0, MAX_SUN_INTENSITY_FACTOR)
	) return;
	const timestamp = Date.parse(instant);
	if (!Number.isFinite(timestamp)) return;
	const utc = new Date(timestamp).toISOString();
	if (!validSolarDate(utc.slice(0, 10))) return;
	if (timeZone !== undefined) {
		if (typeof timeZone !== 'string' || !/^[A-Za-z][\w+/-]{0,79}$/.test(timeZone)) return;
		try {
			new Intl.DateTimeFormat('en-GB', { timeZone });
		} catch {
			return;
		}
	}
	return {
		instant: utc,
		latitude,
		longitude,
		intensityFactor,
		...(timeZone === undefined ? {} : { timeZone })
	};
}

/** SunCalc's geometric position and Voyager CSunLight's authored curves (no refraction). */
export function sampleSequenceSun(
	light: Pick<SequenceSunLight, 'sun' | 'solarBasis' | 'solarOverrides'>
) {
	const { latitude, longitude, instant, intensityFactor } = light.sun;
	const rad = Math.PI / 180;
	const days = Math.floor(Date.parse(instant) / 1000) / 86400 - 10957.5;
	const mean = (357.5291 + 0.98560028 * days) * rad;
	const longitudeEcliptic =
		mean + Math.PI +
		rad * (102.9372 + 1.9148 * Math.sin(mean) + 0.02 * Math.sin(2 * mean) + 0.0003 * Math.sin(3 * mean));
	const obliquity = 23.4397 * rad;
	const declination = Math.asin(Math.sin(obliquity) * Math.sin(longitudeEcliptic));
	const ascension = Math.atan2(Math.sin(longitudeEcliptic) * Math.cos(obliquity), Math.cos(longitudeEcliptic));
	const hour = (280.16 + 360.9856235 * days + longitude) * rad - ascension;
	const lat = latitude * rad;
	const sinAltitude =
		Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour);
	const altitude = Math.asin(Math.max(-1, Math.min(1, sinAltitude)));
	const azimuth = Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat));
	const degrees = altitude / rad;
	// CSunLight puts altitude on source Z; the emitted rays point towards the target.
	const incoming = [
		-Math.cos(altitude) * Math.sin(azimuth),
		-Math.cos(altitude) * Math.cos(azimuth),
		-Math.sin(altitude)
	];
	const basis = light.solarBasis;
	const direction = new Vector3();
	if (basis) {
		for (let i = 0; i < 3; i++) direction.addScaledVector(new Vector3(...basis[i]), incoming[i]);
	} else direction.fromArray(incoming);
	const twilight = Math.max(0, 1 + degrees / 10);
	const sunrise = degrees / 10;
	const morning = (degrees - 10) / 20;
	const noon = Math.min(1, (degrees - 30) / 30);
	const colour = linearHex(
		degrees < 0 ? [1, 0.3 + 0.3 * twilight, 0.1 * twilight] :
		degrees < 10 ? [1, 0.6 + 0.3 * sunrise, 0.2 + 0.3 * sunrise] :
		degrees < 30 ? [1, 0.9 + 0.1 * morning, 0.5 + 0.4 * morning] :
		[1 - 0.05 * noon, 1 - 0.02 * noon, 0.9 + 0.1 * noon]
	);
	const level = degrees < -6 ? 0 : degrees < 0 ? 0.3 * (degrees + 6) / 6 :
		degrees < 10 ? 0.3 + 0.7 * sunrise : degrees < 30 ? 1 + morning :
		2 + 0.5 * Math.min(1, (degrees - 30) / 60);
	return {
		direction: direction.normalize().toArray(),
		colour: light.solarOverrides?.colour ?? colour,
		intensity: light.solarOverrides?.intensity ?? level * intensityFactor
	};
}

export function validateSequenceLights(value: unknown, path: string): SequenceLight[] {
	if (!Array.isArray(value) || value.length > MAX_LIGHTS)
		throw new Error(`${path}: expected an array of at most ${MAX_LIGHTS} lights.`);
	const ids = new Set<number>();
	return Array.from(value, (entry, i) => {
		const {
			id,
			enabled,
			colour,
			intensity,
			followCameraYaw,
			type,
			direction,
			position,
			range,
			castShadows,
			shadowIntensity,
			sun,
			solarBasis,
			solarOverrides
		} = record(entry);
		if (
			!index(id, MAX_NODES) ||
			ids.has(id) ||
			typeof enabled !== 'boolean' ||
			!hex(colour) ||
			!numberIn(intensity, 0, MAX_INTENSITY) ||
			typeof followCameraYaw !== 'boolean'
		)
			throw new Error(`${path}[${i}]: invalid light properties or duplicate node index.`);
		ids.add(id);
		const base = { id, enabled, colour: colour.toLowerCase(), intensity, followCameraYaw };
		const validShadows = (castShadows === undefined || typeof castShadows === 'boolean') &&
			(shadowIntensity === undefined || numberIn(shadowIntensity, 0, 1));
		const shadows = {
			...(typeof castShadows === 'boolean' ? { castShadows } : {}),
			...(numberIn(shadowIntensity, 0, 1) ? { shadowIntensity } : {})
		};
		if (type === 'sun' && validShadows && direction === undefined && position === undefined && range === undefined) {
			const settings = solarSettings(sun);
			const basis = readSolarBasis(solarBasis);
			const overrides = record(solarOverrides);
			const tint = overrides.colour;
			const level = overrides.intensity;
			if (
				!settings ||
				(solarBasis !== undefined && !basis) ||
				(solarOverrides !== undefined &&
					(!solarOverrides || typeof solarOverrides !== 'object' || Array.isArray(solarOverrides))) ||
				(tint !== undefined && !hex(tint)) ||
				(level !== undefined && !numberIn(level, 0, MAX_INTENSITY))
			) throw new Error(`${path}[${i}]: invalid solar settings.`);
			const light: SequenceSunLight = {
				...base, ...shadows, type: 'sun', sun: settings,
				...(basis ? { solarBasis: basis } : {}),
				...(tint !== undefined || level !== undefined
					? { solarOverrides: { ...(tint === undefined ? {} : { colour: tint.toLowerCase() }),
						...(level === undefined ? {} : { intensity: level }) } }
					: {})
			};
			const sample = sampleSequenceSun(light);
			return { ...light, colour: sample.colour, intensity: sample.intensity };
		}
		if (sun !== undefined || solarBasis !== undefined || solarOverrides !== undefined)
			throw new Error(`${path}[${i}]: invalid solar settings.`);
		if (
			type === 'directional' &&
			vector(direction, -1.000001, 1.000001) &&
			Math.hypot(...direction) > 1e-6 &&
			position === undefined &&
			range === undefined &&
			validShadows
		)
			return {
				...base,
				type,
				direction: [...direction],
				...shadows
			};
		if (
			type === 'point' &&
			vector(position) &&
			lightRange(range) &&
			direction === undefined &&
			castShadows === undefined &&
			shadowIntensity === undefined
		)
			return { ...base, type, position: [...position], range };
		throw new Error(`${path}[${i}]: invalid directional light or point light geometry.`);
	});
}

function readSolarBasis(value: unknown): SolarBasis | undefined {
	if (!Array.isArray(value) || value.length !== 3) return;
	const [a, b, c] = value;
	if (!vector(a) || !vector(b) || !vector(c)) return;
	const determinant = new Vector3(...a).cross(new Vector3(...b)).dot(new Vector3(...c));
	if (Math.abs(determinant) < 1e-12) return;
	return [[...a], [...b], [...c]];
}

function nodeTransform(
	node: Record<string, unknown>,
	id: number,
	state: SvxContext['state'],
	rig: boolean,
	follow: boolean
) {
	const matrix = new Matrix4();
	const position = new Vector3();
	const rotation = new Quaternion();
	const scale = new Vector3(1, 1, 1);
	if (node.matrix !== undefined) {
		const data = node.matrix;
		if (
			!Array.isArray(data) ||
			data.length !== 16 ||
			!Array.from(data).every((n) => numberIn(n, -MAX_COORDINATE, MAX_COORDINATE))
		)
			return null;
		matrix.fromArray(data).decompose(position, rotation, scale);
	} else {
		const p = node.translation ?? [0, 0, 0];
		const q = node.rotation ?? [0, 0, 0, 1];
		const s = node.scale ?? [1, 1, 1];
		if (
			!vector(p) ||
			!vector(s) ||
			!Array.isArray(q) ||
			q.length !== 4 ||
			!Array.from(q).every((n) => numberIn(n, -1.001, 1.001)) ||
			Math.abs(Math.hypot(...q) - 1) >= 0.001
		)
			return null;
		position.fromArray(p);
		rotation.fromArray(q).normalize();
		scale.fromArray(s);
	}
	const p = state.get(`node/${id}/position`) ?? position.toArray();
	const s = rig ? [1, 1, 1] : (state.get(`node/${id}/scale`) ?? scale.toArray());
	const r = state.get(`node/${id}/rotation`);
	// CVOrbitNavigation replaces the named rig's rotation with the live yaw. CVScene resets its scale.
	if (follow) rotation.identity();
	else if (r != null) {
		if (!vector(r)) return null;
		const degrees = Math.PI / 180;
		rotation.setFromEuler(new Euler(r[0] * degrees, r[1] * degrees, r[2] * degrees, 'XYZ'));
	}
	return vector(p) && vector(s) && rotation.toArray().every(Number.isFinite)
		? matrix.compose(position.fromArray(p), rotation, scale.fromArray(s))
		: null;
}

/** Project only direct lamps referenced by the active scene. No source objects are modified. */
export function projectSvxLights(ctx: SvxContext): { lights?: SequenceLight[]; warnings: string[] } {
	const { source, setup, sceneIndex, state } = ctx;
	const scene = record(list(source.scenes)[sceneIndex]);
	const nodes = list(source.nodes);
	const definitions = list(source.lights);
	const warnings = new Set<string>();
	const lights: SequenceLight[] = [];
	let shadowCasters = 0;
	function readShadows(light: Light & LightShadows, data: Record<string, unknown>) {
		if (typeof data.shadowEnabled === 'boolean') light.castShadows = data.shadowEnabled;
		if (light.castShadows && data.shadowIntensity !== undefined) {
			const value = data.shadowIntensity;
			if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
				delete light.castShadows;
				warnings.add('A Voyager light has an invalid shadow intensity.');
			} else {
				// Voyager passes the value directly to the shader, not as a percentage.
				light.shadowIntensity = Math.min(value, 1);
				if (value > 1) warnings.add('Studio caps Voyager directional shadow intensity at 1.');
			}
		}
		if (!light.enabled || light.intensity <= 0 || !light.castShadows || light.shadowIntensity === 0)
			return;
		shadowCasters++;
		if (data.shadowSize !== undefined || data.shadowResolution !== undefined || data.shadowBlur !== undefined)
			warnings.add('Studio fits directional shadows to its camera; Voyager shadow size, resolution and blur are not reproduced.');
		if (shadowCasters > MAX_DIRECTIONAL_SHADOW_CASTERS)
			warnings.add(`Studio renders at most ${MAX_DIRECTIONAL_SHADOW_CASTERS} Voyager directional shadow casters.`);
	}
	const navigation = record(setup.navigation);
	const nav = (field: string) =>
		state.get(`scenes/${sceneIndex}/setup/navigation/${field}`) ?? navigation[field];
	const wantsFollow = nav('lightsFollowCamera') === true;
	const orbit = record(navigation.orbit).orbit;
	const authoredOrbit = nav('orbit');
	const yaw = vector(authoredOrbit) ? authoredOrbit[1] : vector(orbit) ? orbit[1] : 0;
	const active: { id: number; parents: readonly number[] }[] = [];
	const seen = new Set<number>();
	const roots = list(scene.nodes);
	const invalidGraph = { warnings: ['The active Voyager light hierarchy is invalid or too large.'] };
	if (nodes.length > MAX_NODES || roots.length > MAX_NODES) return invalidGraph;
	const queue = roots.map((id) => ({ id, parents: [] as readonly number[] }));
	for (const { id, parents } of queue) {
		if (!index(id, nodes.length) || !nodes[id] || seen.has(id) || parents.length >= 100)
			return invalidGraph;
		seen.add(id);
		active.push({ id, parents });
		const children = list(record(nodes[id]).children);
		if (queue.length + children.length > MAX_NODES) return invalidGraph;
		for (const child of children) queue.push({ id: child, parents: [...parents, id] });
	}
	const rig = active.find(({ id }) => record(nodes[id]).name === 'Lights')?.id;
	const metre = metres.get(String(scene.units ?? 'cm'));
	let hasLightReference = false;
	for (const { id, parents } of active) {
		const reference = record(nodes[id]).light;
		if (reference === undefined) continue;
		hasLightReference = true;
		if (!index(reference, definitions.length)) {
			warnings.add('The active Voyager scene contains an invalid light reference.');
			continue;
		}
		const data = record(definitions[reference]);
		// Voyager snapshots refer to the light definition; multiple nodes can share it.
		const read = (field: string, fallback: unknown) =>
			state.get(`light/${reference}/${field}`) ?? data[field] ?? fallback;
		const enabled = read('enabled', true);
		const intensity = read('intensity', 1);
		if (data.type === 'environment') continue; // The IBL projection owns environment light settings.
		if (data.type !== 'directional' && data.type !== 'point' && data.type !== 'sun') {
			warnings.add('The active Voyager scene contains a light type Studio does not support.');
			continue;
		}
		if (lights.length >= MAX_LIGHTS) {
			warnings.add(`Studio supports at most ${MAX_LIGHTS} Voyager direct lights.`);
			continue;
		}
		const colour = read('color', [1, 1, 1]);
		if (
			typeof enabled !== 'boolean' || !metre ||
			(data.type !== 'sun' && (!numberIn(intensity, 0, MAX_INTENSITY) || !vector(colour, 0, 1)))
		) {
			warnings.add('An active Voyager light uses invalid properties or unsupported scene units.');
			continue;
		}
		const world = new Matrix4().makeScale(metre, metre, metre);
		let followCameraYaw = false;
		let valid = true;
		// CSunLight owns its local translation; the saved node pose is derived, not a second transform.
		for (const nodeId of data.type === 'sun' ? parents : [...parents, id]) {
			const isRig = nodeId === rig;
			const matrix = nodeTransform(record(nodes[nodeId]), nodeId, state, isRig, isRig && wantsFollow);
			if (!matrix) {
				valid = false;
				break;
			}
			if (isRig && wantsFollow) {
				// The observed named rigs are all roots at the origin. Other pivots/axes stay at saved yaw.
				followCameraYaw =
					nodeId === parents[0] &&
					matrix.elements.slice(12, 15).every((n) => n === 0) &&
					nav('enabled') !== false &&
					(nav('type') ?? 'Orbit') === 'Orbit';
				if (!followCameraYaw) {
					const radians = (yaw * Math.PI) / 180;
					matrix.multiply(new Matrix4().makeRotationY(radians));
					warnings.add('A Voyager light rig’s camera following is shown at its saved yaw only.');
				}
			}
			world.multiply(matrix);
		}
		if (!valid) {
			warnings.add('An active Voyager light has an invalid node transform.');
			continue;
		}
		const context = { id, enabled, followCameraYaw };
		if (data.type === 'sun') {
			const sourceSun = record(data.sun);
			const override = (key: string) => state.get(`light/${reference}/${key}`);
			const value = (key: string, fallback?: unknown) => override(key) ?? sourceSun[key] ?? fallback;
			const sun = solarSettings({
				instant: value('datetime'),
				timeZone: value('timezone'),
				latitude: value('latitude', 52.3676),
				longitude: value('longitude', 4.9041),
				intensityFactor: value('intensityFactor', 5)
			});
			const e = world.elements;
			const basis = readSolarBasis([0, 4, 8].map((i) => e.slice(i, i + 3).map((n) => n / metre)));
			if (!sun || !basis) {
				warnings.add('A Voyager sun has an invalid instant, time zone, solar input or parent transform.');
				continue;
			}
			if (e.slice(12, 15).some((n) => n !== 0))
				warnings.add('Studio preserves the Voyager sun’s directional basis but not offsets from the scene origin.');
			const solarOverrides: SequenceSunLight['solarOverrides'] = {};
			// A change to computed solar inputs takes precedence over recalled colour/intensity in Voyager.
			if (!['datetime', 'timezone', 'latitude', 'longitude', 'intensityFactor'].some((key) => override(key) != null)) {
				const tint = override('color');
				const level = override('intensity');
				if (vector(tint, 0, 1)) solarOverrides.colour = linearHex(tint);
				if (numberIn(level, 0, MAX_INTENSITY)) solarOverrides.intensity = level;
				if ((tint != null && solarOverrides.colour === undefined) ||
					(level != null && solarOverrides.intensity === undefined))
					warnings.add('An invalid Voyager sun colour or intensity override was omitted.');
			}
			const settings = {
				sun,
				solarBasis: basis,
				...(Object.keys(solarOverrides).length ? { solarOverrides } : {})
			};
			const { colour, intensity } = sampleSequenceSun(settings);
			const light: SequenceSunLight = { ...context, type: 'sun', ...settings, colour, intensity };
			readShadows(light, data);
			lights.push(light);
			continue;
		}
		const base: Light = { ...context, intensity: intensity as number, colour: linearHex(colour as SequencePoint) };
		if (data.type === 'directional') {
			// Voyager targets local -Y; PlayCanvas also emits directional light along local -Y.
			const direction = new Vector3(0, -1, 0).transformDirection(world).toArray();
			if (!vector(direction, -1.000001, 1.000001) || Math.hypot(...direction) <= 1e-6) {
				warnings.add('An active Voyager directional light has no valid direction.');
				continue;
			}
			const light: SequenceLight = { ...base, type: 'directional', direction };
			readShadows(light, data);
			lights.push(light);
		} else {
			const point = record(data.point);
			const distance = point.distance ?? 0;
			const position = new Vector3().setFromMatrixPosition(world).toArray();
			const range = typeof distance === 'number' ? distance * metre : NaN;
			if (vector(position) && lightRange(range)) {
				lights.push({ ...base, type: 'point', position, range });
				warnings.add('Studio approximates Voyager point-light attenuation.');
				if (range === 0)
					warnings.add('Studio uses a finite viewing range for unbounded Voyager point lights.');
			} else warnings.add('An active Voyager point light has an invalid position or range.');
			if (enabled && data.shadowEnabled === true)
				warnings.add('Voyager point-light shadows are not reproduced by Studio.');
		}
	}
	return {
		lights: hasLightReference || Array.isArray(source.lights) ? lights : undefined,
		warnings: [...warnings]
	};
}
