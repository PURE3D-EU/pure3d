import type { SequenceDocument, SequencePoint } from '../sequence-model';
import type { SnapshotField, SnapshotItem, SnapshotValue } from './types';

type Settings = Pick<SnapshotField, 'label' | 'options' | 'min' | 'max' | 'step'>;
type Labels<T> = {
	[K in keyof T]?: NonNullable<T[K]> extends SnapshotValue | SequencePoint
		? string | Settings
		: never;
};

export const choices = (label: string, values: readonly string[]): Settings => ({
	label,
	options: values.map((value) => ({ value, label: value }))
});

export function tagField(row?: Row<string[]>, label = 'Active tags'): SnapshotField[] {
	return row
		? [
				row.field(row.value.join(', '), { label: `${label} (comma-separated)` }, (value) =>
					String(value)
						.split(',')
						.map((tag) => tag.trim())
						.filter(Boolean)
				)
			]
		: [];
}

/** Typed, immutable access to existing native records. Never interpret an editor-supplied path. */
export class Row<T> {
	constructor(
		readonly value: T,
		readonly id: string,
		readonly replace: (doc: SequenceDocument, value: T) => SequenceDocument
	) {}

	at<K extends keyof T>(key: K): Row<NonNullable<T[K]>> | undefined {
		const value = this.value[key];
		if (value == null || !Object.hasOwn(this.value as object, key)) return;
		return new Row(value, `${this.id}.${String(key)}`, (doc, next) =>
			this.replace(
				doc,
				Array.isArray(this.value)
					? (this.value.with(Number(key), next) as T)
					: { ...this.value, [key]: next }
			)
		);
	}

	field(
		value: SnapshotValue,
		settings: Settings,
		change: (value: SnapshotValue) => T
	): SnapshotField {
		return {
			...settings,
			id: this.id,
			value,
			write: (doc, next) => this.replace(doc, change(next))
		};
	}

	fields(labels: Labels<T>): SnapshotField[] {
		const result: SnapshotField[] = [];
		for (const key in labels) {
			const name: string | Settings | undefined = labels[key];
			const row = this.at(key);
			if (!row || !name) continue;
			const settings = typeof name === 'string' ? { label: name } : name;
			const { value } = row;
			if (Array.isArray(value)) {
				for (const [i, component] of value.entries()) {
					result.push({
						...settings,
						id: `${row.id}.${i}`,
						label: `${settings.label} ${'XYZ'[i]}`,
						value: component,
						write: (doc, next) => row.replace(doc, value.with(i, next) as typeof value)
					});
				}
			} else if (
				typeof value === 'string' ||
				typeof value === 'number' ||
				typeof value === 'boolean'
			) {
				result.push(row.field(value, settings, (next) => next as typeof value));
			}
		}
		return result;
	}
}

export function root(document: SequenceDocument) {
	return new Row(document, 'scene', (doc, next) => {
		if (doc !== document) throw new Error('The sequence has changed. Select the snapshot again.');
		return next;
	});
}

export function item(
	stopId: string | null,
	label: string,
	...groups: (SnapshotField[] | undefined)[]
): SnapshotItem[] {
	const fields = groups.flatMap((group) => group ?? []);
	return fields.length ? [{ stopId, label, fields }] : [];
}
