export const SVX_CURVES = [
	'Linear',
	'EaseQuad',
	'EaseInQuad',
	'EaseOutQuad',
	'EaseCubic',
	'EaseInCubic',
	'EaseOutCubic',
	'EaseQuart',
	'EaseInQuart',
	'EaseOutQuart',
	'EaseQuint',
	'EaseInQuint',
	'EaseOutQuint',
	'EaseSine',
	'EaseInSine',
	'EaseOutSine'
] as const;

export type SvxCurve = (typeof SVX_CURVES)[number];
export type SvxTransition = { duration: number; curve: SvxCurve; threshold: number };

/** Snapshot/Studio transition seconds, not time spent reading a stop. */
export function readSvxTransition(value: unknown): SvxTransition | undefined {
	if (value === undefined) return;
	if (!value || typeof value !== 'object' || Array.isArray(value))
		throw new Error('Invalid Voyager snapshot transition.');
	const { duration = 2, curve = 'EaseQuad', threshold = 0.5 } = value as Record<string, unknown>;
	if (
		typeof duration !== 'number' ||
		!Number.isFinite(duration) ||
		duration < 0 ||
		typeof threshold !== 'number' ||
		!Number.isFinite(threshold) ||
		threshold < 0 ||
		threshold > 1 ||
		!SVX_CURVES.includes(curve as SvxCurve)
	)
		throw new Error('Invalid Voyager snapshot duration, curve or threshold.');
	return { duration, curve: curve as SvxCurve, threshold };
}

/** Numeric targets ease; reader and other discrete inputs switch at the uneased threshold. */
export function sampleSvxTransition(transition: SvxTransition, seconds: number) {
	const progress = transition.duration
		? Math.max(0, Math.min(1, seconds / transition.duration))
		: 1;
	const { curve } = transition;
	let factor = progress;
	if (curve !== 'Linear') {
		const exponent = curve.endsWith('Quad')
			? 2
			: curve.endsWith('Cubic')
				? 3
				: curve.endsWith('Quart')
					? 4
					: curve.endsWith('Quint')
						? 5
						: 0;
		if (exponent) {
			factor = curve.startsWith('EaseIn')
				? progress ** exponent
				: curve.startsWith('EaseOut')
					? 1 - (1 - progress) ** exponent
					: progress < 0.5
						? (2 * progress) ** exponent / 2
						: 1 - (2 * (1 - progress)) ** exponent / 2;
		} else {
			factor =
				curve === 'EaseInSine'
					? 1 - Math.cos((progress * Math.PI) / 2)
					: curve === 'EaseOutSine'
						? Math.sin((progress * Math.PI) / 2)
						: (1 - Math.cos(progress * Math.PI)) / 2;
		}
	}
	return { progress, factor, switched: progress >= transition.threshold };
}
