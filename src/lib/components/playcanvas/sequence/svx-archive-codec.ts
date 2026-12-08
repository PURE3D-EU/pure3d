import { MAX_LIBRARY_ITEMS } from './library/tour-library';
import { MAX_SEQUENCE_BYTES, type SequenceDocument } from './sequence-model';
import type { StudioArchive } from './studio-document';

const FORMAT = 'pure3d-scene-sequence';
const MAX_RELATED_LISTS = 200;
const MAX_EXPANDED_BYTES = 24_000_000;
const fields = {
	articles: MAX_LIBRARY_ITEMS,
	media: MAX_LIBRARY_ITEMS,
	annotations: MAX_LIBRARY_ITEMS,
	stops: 250
};
const libraryFields = Object.keys(fields) as (keyof typeof fields)[];
const maxRows = (MAX_RELATED_LISTS + 1) * Object.values(fields).reduce((a, b) => a + b);
const encoder = new TextEncoder();
const bytes = (value: string) => encoder.encode(value).byteLength;
const jsonBytes = (value: unknown) => bytes(JSON.stringify(value));

function invalid(): never {
	throw new Error('The Studio archive has an invalid shared reading reference or list.');
}

function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
	return value as Record<string, unknown>;
}

function list(value: unknown, limit: number): unknown[] {
	if (!Array.isArray(value) || value.length > limit) invalid();
	return value;
}

function expandedBudget() {
	let total = 0;
	return (size: number) => {
		if (size > MAX_SEQUENCE_BYTES)
			throw new Error('A reading list exceeds the 2 MB Studio sequence limit.');
		total += size;
		if (total > MAX_EXPANDED_BYTES)
			throw new Error('The reading lists exceed the 24 MB expanded Studio archive limit.');
	};
}

function wire(raw: string) {
	if (raw.length > MAX_SEQUENCE_BYTES || bytes(raw) > MAX_SEQUENCE_BYTES)
		throw new Error(
			'The Studio archive exceeds the 2 MB file limit. Shorten the reading content before saving or exporting.'
		);
	return raw;
}

function pool<T>() {
	const items: T[] = [];
	const indexes = new Map<string, number>();
	return {
		items,
		add(item: T) {
			const key = JSON.stringify(item);
			const prior = indexes.get(key);
			if (prior !== undefined) return prior;
			const index = items.length;
			items.push(item);
			indexes.set(key, index);
			return index;
		}
	};
}

/** Call only with a validated native Studio archive. A single list keeps the original wire format. */
export function encodeStudioArchive(archive: StudioArchive): string {
	if (!archive.relatedSequences?.length) return wire(JSON.stringify(archive));
	list(archive.relatedSequences, MAX_RELATED_LISTS);
	const budget = expandedBudget();
	const rows = pool<unknown>();
	const bodies = pool<string[]>();
	const pack = (sequence: SequenceDocument) => {
		budget(jsonBytes(sequence));
		const { library } = sequence;
		if (!library) return sequence;
		return {
			...sequence,
			library: {
				...library,
				articles: library.articles.map(({ text, html, ...article }) =>
					rows.add({ ...article, body: bodies.add(html === undefined ? [text] : [text, html]) })
				),
				media: library.media.map(rows.add),
				annotations: library.annotations.map(rows.add),
				stops: library.stops.map(rows.add)
			}
		};
	};
	return wire(
		JSON.stringify({
			...archive,
			version: 2,
			sequence: pack(archive.sequence),
			relatedSequences: archive.relatedSequences.map(({ sequence, ...reading }) => ({
				...reading,
				sequence: pack(sequence)
			})),
			readingPool: { rows: rows.items, bodies: bodies.items }
		})
	);
}

/** Returns the original native shape for ordinary schema, workspace and URL validation. */
export function decodeStudioArchive(raw: string): unknown {
	const input: unknown = JSON.parse(wire(raw));
	if (
		!input ||
		typeof input !== 'object' ||
		!('format' in input) ||
		input.format !== FORMAT ||
		!('version' in input) ||
		input.version !== 2
	)
		return input;
	const archive = record(input);
	const related = list(archive.relatedSequences, MAX_RELATED_LISTS);
	if (!related.length) invalid();
	list(archive.sourceMedia, 2000);
	const { rows: rawRows, bodies: rawBodies } = record(archive.readingPool);
	const rows = list(rawRows, maxRows).map(record);
	const bodies = list(rawBodies, (MAX_RELATED_LISTS + 1) * fields.articles).map((rawBody) => {
		const body = list(rawBody, 2);
		const [text, html] = body;
		if (
			typeof text !== 'string' ||
			(body.length === 2 && typeof html !== 'string')
		)
			invalid();
		// Exact UTF-8 bytes added by the article's text and optional HTML properties.
		return {
			text,
			html: typeof html === 'string' ? html : undefined,
			size: jsonBytes(text) + 8 + (typeof html === 'string' ? 8 + jsonBytes(html) : 0)
		};
	});
	const budget = expandedBudget();
	const usedRows = new Set<number>();
	const usedBodies = new Set<number>();
	const decodedRows = new Map<
		number,
		{ value: Record<string, unknown>; size: number; article: boolean }
	>();
	const index = (value: unknown, length: number) => {
		if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= length)
			invalid();
		return value;
	};
	const unpack = (value: unknown) => {
		const sequence = record(value);
		let size = jsonBytes(sequence);
		if (sequence.library === undefined) {
			budget(size);
			return sequence;
		}
		const library = record(sequence.library);
		const selected = libraryFields.map((field) => {
			const articles = field === 'articles';
			return list(library[field], fields[field]).map((value) => {
				const ref = index(value, rows.length);
				usedRows.add(ref);
				let entry = decodedRows.get(ref);
				if (!entry) {
					const row = rows[ref];
					if (articles) {
						const { body, ...metadata } = row;
						if (typeof metadata.id !== 'string' || 'text' in metadata || 'html' in metadata)
							invalid();
						const bodyRef = index(body, bodies.length);
						usedBodies.add(bodyRef);
						const { text, html, size } = bodies[bodyRef];
						entry = {
							value: { ...metadata, text, html },
							size: jsonBytes(metadata) + size,
							article: true
						};
					} else {
						if ('body' in row) invalid();
						entry = { value: row, size: jsonBytes(row), article: false };
					}
					decodedRows.set(ref, entry);
				}
				if (entry.article !== articles) invalid();
				size += entry.size - String(ref).length;
				return entry.value;
			});
		});
		budget(size);
		return {
			...sequence,
			library: {
				...library,
				...Object.fromEntries(
					libraryFields.map((field, i) => [field, selected[i].map((row) => structuredClone(row))])
				)
			}
		};
	};
	const { readingPool: _pool, ...metadata } = archive;
	const decoded = {
		...metadata,
		version: 1,
		sequence: unpack(archive.sequence),
		relatedSequences: related.map((value) => {
			const reading = record(value);
			return { ...reading, sequence: unpack(reading.sequence) };
		})
	};
	if (usedRows.size !== rows.length || usedBodies.size !== bodies.length) invalid();
	return decoded;
}
