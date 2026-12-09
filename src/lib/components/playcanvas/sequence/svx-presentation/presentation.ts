export const SVX_INTERFACE_FIELDS = ['visible', 'logo', 'menu', 'tools'] as const;
type InterfaceField = (typeof SVX_INTERFACE_FIELDS)[number];

export type SequencePresentation = {
	interface?: Partial<Record<InterfaceField, boolean>>;
	/** Voyager's initial physical placement, not the Studio scene transform or its units. */
	ar?: { scale?: number; wallMount?: boolean };
};

const record = (value: unknown) =>
	value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
const boolean = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
export const isArScale = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value) && value > 0;

export function projectSvxPresentation({
	setup,
	sceneIndex,
	state
}: {
	setup: Record<string, unknown>;
	sceneIndex: number;
	state: ReadonlyMap<string, unknown>;
}): SequencePresentation | undefined {
	const read = (group: 'interface' | 'viewer', field: string) =>
		state.get(`scenes/${sceneIndex}/setup/${group}/${field}`) ?? record(setup[group])?.[field];
	const chrome: NonNullable<SequencePresentation['interface']> = {};
	for (const field of SVX_INTERFACE_FIELDS) {
		const value = boolean(read('interface', field));
		if (value !== undefined) chrome[field] = value;
	}

	const sourceScale = read('viewer', 'arScale');
	// Voyager's viewer deserialiser treats zero as its 1× default.
	const scale = sourceScale === 0 ? 1 : isArScale(sourceScale) ? sourceScale : undefined;
	const wallMount = boolean(read('viewer', 'isWallMountAR'));
	return Object.keys(chrome).length || scale !== undefined || wallMount !== undefined
		? {
				...(Object.keys(chrome).length && { interface: chrome }),
				...((scale !== undefined || wallMount !== undefined) && {
					ar: {
						...(scale !== undefined && { scale }),
						...(wallMount !== undefined && { wallMount })
					}
				})
			}
		: undefined;
}

export function validateSequencePresentation(value: unknown, path: string): SequencePresentation {
	function fields(input: unknown, at: string) {
		const result = record(input);
		if (!result) throw new Error(`${at}: expected an object.`);
		return result;
	}
	function flag(input: unknown, at: string) {
		if (typeof input !== 'boolean') throw new Error(`${at}: expected true or false.`);
		return input;
	}
	const source = fields(value, path);
	const result: SequencePresentation = {};
	if (source.interface !== undefined) {
		const chrome = fields(source.interface, `${path}.interface`);
		result.interface = {};
		for (const field of SVX_INTERFACE_FIELDS) {
			if (chrome[field] !== undefined)
				result.interface[field] = flag(chrome[field], `${path}.interface.${field}`);
		}
	}
	if (source.ar !== undefined) {
		const ar = fields(source.ar, `${path}.ar`);
		result.ar = {};
		if (ar.scale !== undefined) {
			if (!isArScale(ar.scale)) throw new Error(`${path}.ar.scale: expected a positive number.`);
			result.ar.scale = ar.scale;
		}
		if (ar.wallMount !== undefined)
			result.ar.wallMount = flag(ar.wallMount, `${path}.ar.wallMount`);
	}
	return result;
}

/** Source reader controls only. Never use these flags to hide workspace controls or an exit. */
export function presentationSlots(presentation?: SequencePresentation, restored = false) {
	const settings = presentation?.interface;
	const chrome = restored || settings?.visible !== false;
	const menu = chrome && settings?.menu !== false;
	return {
		chrome,
		logo: chrome && settings?.logo !== false,
		menu,
		tools: menu && settings?.tools !== false
	};
}
