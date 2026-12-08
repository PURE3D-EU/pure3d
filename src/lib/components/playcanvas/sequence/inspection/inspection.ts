import type { SequenceCamera, SequencePoint } from '../sequence-model';

export type InspectionMaterial = 'clay' | 'xray' | 'wireframe' | 'normals';
export type InspectionClip = { axis: 'x' | 'y' | 'z'; position: number; invert?: boolean };
export type ObjectInspection = {
	material?: InspectionMaterial;
	clip?: InspectionClip;
	/** Points in the native source-root frame, not world coordinates or screen pixels. */
	tape?: [SequencePoint, SequencePoint];
};
export type StepInspection = {
	camera?: SequenceCamera;
	objects?: Record<string, ObjectInspection>;
};
export type SequenceInspection = { byStop?: Record<string, StepInspection> };

export function evaluateInspection(
	inspection: SequenceInspection | undefined,
	stopId?: string | null
): StepInspection | undefined {
	const byStop = inspection?.byStop;
	return stopId && byStop && Object.hasOwn(byStop, stopId) ? byStop[stopId] : undefined;
}

function invalid(path: string, reason: string): never {
	throw new Error(`${path}: ${reason}.`);
}

function record(value: unknown, path: string): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value))
		invalid(path, 'expected an object');
	return value as Record<string, unknown>;
}

function number(value: unknown, path: string, min: number, max: number) {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
		invalid(path, `expected a finite number from ${min} to ${max}`);
	return value;
}

function point(value: unknown, path: string): SequencePoint {
	if (!Array.isArray(value) || value.length !== 3) invalid(path, 'expected three coordinates');
	return [
		number(value[0], `${path}[0]`, -1e9, 1e9),
		number(value[1], `${path}[1]`, -1e9, 1e9),
		number(value[2], `${path}[2]`, -1e9, 1e9)
	];
}

function choice<const T extends string>(value: unknown, path: string, ...choices: T[]): T {
	if (!choices.includes(value as T)) invalid(path, `expected ${choices.join(' or ')}`);
	return value as T;
}

function references<T>(
	value: unknown,
	ids: ReadonlySet<string>,
	path: string,
	read: (entry: unknown, path: string) => T
): Record<string, T> {
	return Object.fromEntries(
		Object.entries(record(value, path)).map(([id, entry]) => {
			if (!ids.has(id)) invalid(path, `unknown reference ${id}`);
			return [id, read(entry, `${path}.${id}`)];
		})
	);
}

function objectInspection(value: unknown, path: string): ObjectInspection {
	const input = record(value, path);
	const result: ObjectInspection = {};
	if (input.material !== undefined) {
		result.material = choice(
			input.material,
			`${path}.material`,
			'clay',
			'xray',
			'wireframe',
			'normals'
		);
	}
	if (input.clip !== undefined) {
		const clip = record(input.clip, `${path}.clip`);
		if (clip.invert !== undefined && typeof clip.invert !== 'boolean')
			invalid(`${path}.clip.invert`, 'expected true or false');
		result.clip = {
			axis: choice(clip.axis, `${path}.clip.axis`, 'x', 'y', 'z'),
			position: number(clip.position, `${path}.clip.position`, 0, 1),
			invert: clip.invert
		};
	}
	if (input.tape !== undefined) {
		const tape = input.tape;
		if (!Array.isArray(tape) || tape.length !== 2)
			invalid(`${path}.tape`, 'expected two source points');
		const from = point(tape[0], `${path}.tape[0]`);
		const to = point(tape[1], `${path}.tape[1]`);
		if (from.every((value, i) => value === to[i])) invalid(`${path}.tape`, 'points must differ');
		result.tape = [from, to];
	}
	return result;
}

export function validateInspection(
	value: unknown,
	stopIds: ReadonlySet<string>,
	instanceIds: ReadonlySet<string>
): SequenceInspection | undefined {
	if (value === undefined) return undefined;
	const { byStop } = record(value, 'Sequence.inspection');
	if (byStop === undefined) return {};
	return {
		byStop: references(byStop, stopIds, 'Sequence.inspection.byStop', (entry, path) => {
			const { camera, objects } = record(entry, path);
			const result: StepInspection = {};
			if (camera !== undefined) {
				const view = record(camera, `${path}.camera`);
				const position = point(view.position, `${path}.camera.position`);
				const target = point(view.target, `${path}.camera.target`);
				if (Math.hypot(...position.map((value, i) => value - target[i])) < 0.000001)
					invalid(`${path}.camera`, 'position and target must differ');
				result.camera = {
					position,
					target,
					fov: view.fov === undefined ? undefined : number(view.fov, `${path}.camera.fov`, 5, 120)
				};
			}
			if (objects !== undefined)
				result.objects = references(objects, instanceIds, `${path}.objects`, objectInspection);
			return result;
		})
	};
}
