import { array, object, omitSvxTransport, text } from '../authoring/svx-import-content';
import type { SvxContext } from './svx-visual';

/** The census has one named OnLoad/Single action; the OnClick rows contain no clip name. */
export type SequenceSourceAction = { id: string; instanceId: string; clip: string };

export function readSequenceSourceActions(value: unknown, path: string): SequenceSourceAction[] {
	if (!Array.isArray(value) || value.length > 32) throw new Error(`${path}: invalid action list.`);
	const seen = new Set<string>();
	return value.map((entry) => {
		const { id, instanceId, clip } = object(entry);
		if (typeof id !== 'string' || !/^svx-action-\d+-\d+$/.test(id) || seen.has(id) ||
			typeof instanceId !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(instanceId) ||
			typeof clip !== 'string' || !clip.trim() || clip.length > 300 || clip !== omitSvxTransport(clip))
			throw new Error(`${path}: invalid action identity or animation name.`);
		seen.add(id);
		return { id, instanceId, clip };
	});
}

export function projectSvxActions({ source, nodes }: SvxContext) {
	const actions: SequenceSourceAction[] = [];
	const warnings = new Set<string>();
	for (const { instanceId, nodeIndex } of nodes) {
		const node = object(array(source.nodes)[nodeIndex]);
		const records = Number.isInteger(node.meta) ? array(object(array(source.metas)[Number(node.meta)]).actions) : [];
		for (const [index, raw] of records.entries()) {
			const action = object(raw);
			if (action.type !== 'PlayAnimation') continue;
			const clip = text(action.animation);
			if (!clip.trim()) {
				warnings.add('A source animation action has no named clip. No replacement animation was assigned.');
				continue;
			}
			if (action.trigger !== 'OnLoad' || action.style !== 'Single' ||
				clip.length > 300 || clip !== omitSvxTransport(clip)) {
				warnings.add('An unsupported source animation action was not enabled.');
				continue;
			}
			if (actions.length >= 32) {
				warnings.add('The source has more than 32 supported animation actions.');
				break;
			}
			actions.push({ id: `svx-action-${nodeIndex}-${index}`, instanceId, clip });
		}
	}
	return { actions, warnings: [...warnings] };
}
