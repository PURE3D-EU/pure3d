// Native Studio wire boundary. Keep in step with studio-document.ts and svx-archive-codec.ts.
const maxBytes = 2000000;
const libraryLimits = { articles: 100, media: 100, annotations: 100, stops: 250 };
const assetId = /^edition-[0-9a-f]{64}$/;
const jsonBytes = (value) => toBytes(JSON.stringify(value)).length;

function invalid(message = 'The native Studio document is incomplete or invalid.') {
	throw new BadRequestError(message);
}
function object(value, keys) {
	if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
	if (keys && Object.keys(value).some((key) => !keys.includes(key)))
		invalid('The Studio archive contains unsupported fields.');
	return value;
}
function list(value, limit) {
	if (!Array.isArray(value) || value.length > limit) invalid('Invalid or oversized Studio list.');
	return value;
}
function text(value, limit, required = false) {
	if (typeof value !== 'string' || value.length > limit || (required && !value.trim()))
		invalid('A Studio text field is missing or too long.');
}
function unique(values, key = 'id') {
	const ids = new Set();
	for (const item of values) {
		const id = object(item)[key];
		if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(id) || ids.has(id))
			invalid('Studio identifiers must be valid and unique within each list.');
		ids.add(id);
	}
	return ids;
}

// Inspect decoded strings, including rich text and pooled rows, before persistence. The browser
// still rebuilds the native schema and sanitises HTML on open; the server never renders it.
function inspect(value, depth = 0, field = '') {
	if (depth > 32) invalid('Studio content is nested too deeply.');
	if (typeof value === 'string') {
		text(value, 150000);
		const decoded = value
			.replace(/%([0-9a-f]{2})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
			.replace(/&#(x[\da-f]+|\d+);/gi, (_, code) =>
				String.fromCharCode(/^x/i.test(code) ? parseInt(code.slice(1), 16) : Number(code))
			)
			.replace(/&amp;/gi, '&');
		if (
			/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) ||
			/\/api\/files\/|\/project\/\d+\/edition\/\d+\/|(?:[?&#]|\b)(?:token|access_token|refresh_token|signature|api[_-]?key|password|x-amz-[\w-]+|x-goog-[\w-]+)=/i.test(
				decoded
			) ||
			/\b(?:blob|file):\/|(?:https?:)?\/\/[^/\s"'<>]+@|eyJ[\w-]+\.[\w-]+\.[\w-]+|\bbearer\s+[\w.-]+|-----BEGIN [\w ]*PRIVATE KEY/i.test(
				decoded
			) ||
			/\b(?:javascript|vbscript):|\bdata:[^\s,]*,|;base64,|<\s*(?:script|iframe|object|embed|img|svg|video|audio|style)\b|<[^>]*\son\w+\s*=/i.test(
				decoded
			) ||
			(decoded.length >= 512 && /[a-z0-9+/]{512}/i.test(decoded))
		)
			invalid('Remove credentials, private links, embedded files or active markup before saving.');
	} else if (Array.isArray(value)) {
		if (
			value.length > 4 &&
			!Object.keys(libraryLimits).includes(field) &&
			value.some((entry) => typeof entry === 'number')
		)
			invalid('Do not embed binary arrays in a Studio document.');
		for (const item of value) inspect(item, depth + 1);
	} else if (value && typeof value === 'object') {
		for (const key of Object.keys(value)) {
			if (
				!/^[\w-]{1,100}$/.test(key) ||
				/^(?:__proto__|constructor|prototype|token|accessToken|password|credentials?|secret|authorization|signature|base64|binary|bytes|data|raw|uri|src|href|editionId|accountId|publishedSvx)$/i.test(
					key
				) ||
				(depth && key === 'edition')
			)
				invalid('Unsupported Studio field, credential or external reference.');
			if (
				key === 'url' ||
				key === 'image' ||
				(key === 'source' && typeof value[key] === 'string')
			) {
				text(value[key], 2048);
				if (!/^https:\/\/[^/@\s\\]+(?:[/?#][^\s\\]*)?$/i.test(value[key]))
					invalid('Studio links must be public HTTPS links without credentials.');
			}
			inspect(value[key], depth + 1, key);
		}
	} else if (typeof value === 'number' && !Number.isFinite(value)) invalid();
}

function asset(assets, id, kind) {
	if (typeof id !== 'string' || !assetId.test(id) || (assets.has(id) && assets.get(id) !== kind))
		invalid('Use a model or attachment from this edition only.');
	assets.set(id, kind);
}

function media(item, assets) {
	object(item, [
		'id',
		'source',
		'file',
		'caption',
		'credit',
		'alt',
		'transcript',
		'captions',
		'silent'
	]);
	text(item.caption, 1000);
	text(item.credit, 500);
	text(item.alt, 500);
	text(item.transcript, 20000);
	if (item.captions !== undefined) text(item.captions, 32000);
	if (item.source && !('file' in item)) {
		const { assetId: id, name, kind } = object(item.source, ['assetId', 'name', 'kind']);
		text(name, 200, true);
		if (!['image', 'audio', 'video'].includes(kind) || /[\\/]/.test(name))
			invalid('Use media from this edition only.');
		asset(assets, id, kind);
	} else if (item.file && !('source' in item)) {
		// Local media is only a relinking descriptor, never file bytes or a storage URL.
		const file = object(item.file, ['name', 'size', 'mime', 'sha256']);
		text(file.name, 200, true);
		if (
			/[\\/]/.test(file.name) ||
			!Number.isSafeInteger(file.size) ||
			file.size < 1 ||
			file.size > 67108864 ||
			typeof file.sha256 !== 'string' ||
			typeof file.mime !== 'string' ||
			!/^[a-f0-9]{64}$/.test(file.sha256) ||
			!/^(?:image\/(?:jpeg|png|webp|gif|avif)|audio\/(?:mpeg|wav)|video\/(?:mp4|webm))$/.test(
				file.mime
			)
		)
			invalid('Invalid Studio media relinking details.');
	} else invalid('Only edition media and local media references can be saved.');
}

function poolFor(archive) {
	const pool = object(archive.readingPool, ['rows', 'bodies']);
	const rows = list(pool.rows, 201 * 550);
	const bodies = list(pool.bodies, 201 * 100).map((body) => {
		list(body, 2);
		text(body[0], 20000);
		if (body.length === 2) text(body[1], 150000);
		return jsonBytes(body[0]) + 8 + (body.length === 2 ? jsonBytes(body[1]) + 8 : 0);
	});
	const used = new Map();
	const referenced = new Set();
	function row(index, field) {
		if (!Number.isInteger(index) || index < 0 || index >= rows.length) invalid();
		const prior = used.get(index);
		if (prior) {
			if (prior.field !== field) invalid('Incompatible Studio reading references.');
			return prior;
		}
		const value = object(rows[index]);
		let size;
		if (field === 'articles') {
			const { body, ...metadata } = value;
			if (
				!Number.isInteger(body) ||
				body < 0 ||
				body >= bodies.length ||
				'text' in value ||
				'html' in value
			)
				invalid('Invalid shared Studio article.');
			referenced.add(body);
			size = jsonBytes(metadata) + bodies[body];
		} else {
			if ('body' in value) invalid();
			size = jsonBytes(value);
		}
		const entry = { field, value, extraBytes: size - String(index).length };
		used.set(index, entry);
		return entry;
	}
	return {
		row,
		finish() {
			if (used.size !== rows.length || referenced.size !== bodies.length)
				invalid('The Studio archive has unused reading data.');
		}
	};
}

function librarySize(library, pool, assets, models, stops) {
	object(library, [
		...Object.keys(libraryLimits),
		'provenance',
		'sceneTags',
		'sceneNarrationId',
		'articlePlacement'
	]);
	let extra = 0;
	const rows = {};
	const ids = {};
	for (const field of Object.keys(libraryLimits)) {
		const entries = list(library[field], libraryLimits[field]);
		rows[field] = pool
			? entries.map((index) => {
					const row = pool.row(index, field);
					extra += row.extraBytes;
					return row.value;
				})
			: entries;
		ids[field] = unique(rows[field], field === 'stops' ? 'stopId' : 'id');
	}
	for (const item of rows.media) media(item, assets);
	for (const article of rows.articles) {
		object(article, [
			'id',
			'title',
			'lead',
			'text',
			'html',
			'body',
			'links',
			'mediaIds',
			'tags',
			'origin',
			'sourceUnavailable'
		]);
		text(article.title, 160, true);
		text(article.lead, 1000);
		list(article.mediaIds, 24);
		if (!pool) {
			text(article.text, 20000);
			if (article.html !== undefined) text(article.html, 150000);
			if ('body' in article) invalid();
		}
		for (const link of list(article.links ?? [], 24))
			if (!ids.articles.has(object(link).articleId)) invalid('Unknown linked Studio article.');
	}
	for (const item of [...rows.articles, ...rows.annotations])
		for (const id of list(item.mediaIds ?? [], 24))
			if (!ids.media.has(id)) invalid('Unknown Studio media attachment.');
	for (const pin of rows.annotations) {
		text(pin.title, 160, true);
		text(pin.description, 2000);
		if (pin.anchor && !models.has(pin.anchor.instanceId)) invalid('Unknown annotation model.');
	}
	for (const item of [...rows.annotations, ...rows.stops])
		if (item.articleId !== undefined && !ids.articles.has(item.articleId)) invalid();
	for (const stop of rows.stops)
		if (
			!stops.has(stop.stopId) ||
			(stop.annotationId !== undefined && !ids.annotations.has(stop.annotationId)) ||
			(stop.narrationId !== undefined && !ids.media.has(stop.narrationId))
		)
			invalid();
	if (library.sceneNarrationId !== undefined && !ids.media.has(library.sceneNarrationId)) invalid();
	return extra;
}

function point(value) {
	if (list(value, 3).length !== 3 || !value.every(Number.isFinite))
		invalid('Expected three Studio coordinates.');
}

function camera(value) {
	object(value, ['position', 'target', 'up', 'fov']);
	point(value.position);
	point(value.target);
	if (value.up !== undefined) point(value.up);
	if (value.fov !== undefined && (!Number.isFinite(value.fov) || value.fov < 1 || value.fov > 150))
		invalid('Invalid Studio camera field of view.');
}

function keys(values, duration, read) {
	let previous = -1;
	for (const key of list(values, 1000)) {
		object(key, ['time', 'value', 'easing']);
		if (
			!Number.isFinite(key.time) ||
			key.time < 0 ||
			key.time > duration ||
			key.time <= previous ||
			!('value' in key)
		)
			invalid('Invalid Studio keyframe timing.');
		if (read) read(key.value);
		previous = key.time;
	}
}

function sequenceSize(sequence, pool, assets) {
	object(sequence, [
		'version',
		'title',
		'duration',
		'captureFeatures',
		'instances',
		'camera',
		'cameraKeys',
		'environment',
		'environmentTracks',
		'sunTimeKeys',
		'visual',
		'presentation',
		'assetSelections',
		'stops',
		'audio',
		'story',
		'library',
		'sourceActions',
		'inspection'
	]);
	const { duration, instances, stops } = sequence;
	if (sequence.version !== 1 || !Number.isFinite(duration) || duration < 0.001 || duration > 86400)
		invalid('Expected a version 1 Studio sequence with a valid duration.');
	text(sequence.title, 200, true);
	const models = unique(list(instances, 32));
	const stopIds = unique(list(stops, 250));
	for (const item of instances) {
		object(item, [
			'id',
			'label',
			'asset',
			'baseline',
			'metresPerUnit',
			'sourceUnits',
			'calibrated',
			'modelTags',
			'tracks'
		]);
		const { kind, id } = object(item.asset, ['kind', 'id']);
		if (kind !== 'edition') invalid('Studio models must belong to this edition.');
		asset(assets, id, 'model');
		text(item.label, 200, true);
		const transform = ['position', 'rotation', 'scale', 'visible', 'opacity'];
		const baseline = object(item.baseline, transform);
		point(baseline.position);
		point(baseline.rotation);
		point(baseline.scale);
		if (
			typeof baseline.visible !== 'boolean' ||
			!Number.isFinite(baseline.opacity) ||
			baseline.opacity < 0 ||
			baseline.opacity > 1
		)
			invalid('Invalid Studio model visibility.');
		for (const track of Object.values(object(item.tracks, [...transform, 'animation'])))
			keys(track, duration);
		if (
			!Number.isFinite(item.metresPerUnit) ||
			item.metresPerUnit < 0.000001 ||
			item.metresPerUnit > 10000
		)
			invalid();
	}
	if (sequence.camera !== null) camera(sequence.camera);
	keys(sequence.cameraKeys, duration, camera);
	if (sequence.sunTimeKeys !== undefined) keys(sequence.sunTimeKeys, duration);
	const environment = [
		'grid',
		'ground',
		'background',
		'ambient',
		'keyIntensity',
		'keyAzimuth',
		'keyElevation',
		'exposure',
		'north',
		'location',
		'sun',
		'soundtrack'
	];
	const scene = object(sequence.environment, environment);
	if (
		typeof scene.grid !== 'boolean' ||
		typeof scene.ground !== 'boolean' ||
		!/^#[\da-f]{6}$/i.test(scene.background) ||
		!['ambient', 'keyIntensity', 'keyAzimuth', 'keyElevation', 'exposure', 'north'].every((key) =>
			Number.isFinite(scene[key])
		)
	)
		invalid('Invalid Studio environment.');
	for (const track of Object.values(object(sequence.environmentTracks, environment)))
		keys(track, duration);
	const manual = new Set();
	for (const stop of stops) {
		object(stop, [
			'id',
			'label',
			'mode',
			'time',
			'camera',
			'cameraEasing',
			'transition',
			'visual',
			'presentation',
			'assetSelections',
			'modelTagOverrides',
			'environment',
			'objects'
		]);
		text(stop.label, 200, true);
		if (stop.time === null) manual.add(stop.id);
		if (stop.camera != null) camera(stop.camera);
		if (stop.environment !== undefined) object(stop.environment, environment);
		if (
			!['wait', 'continue'].includes(stop.mode) ||
			(stop.time !== null && (!Number.isFinite(stop.time) || stop.time < 0 || stop.time > duration))
		)
			invalid('Invalid Studio stop timing.');
	}
	for (const frame of [sequence, ...stops]) {
		for (const references of [
			frame.objects,
			frame.modelTagOverrides,
			frame.assetSelections?.models,
			frame.visual?.materials,
			frame.visual?.renderOrder
		])
			if (references !== undefined && Object.keys(object(references)).some((id) => !models.has(id)))
				invalid('A Studio snapshot refers to an unknown model.');
	}
	for (const action of list(sequence.sourceActions ?? [], 32))
		if (!models.has(object(action).instanceId)) invalid('Unknown Studio animation model.');
	for (const field of ['audio', 'story']) {
		unique(list(sequence[field], 500));
		for (const clip of sequence[field]) {
			if (
				!Number.isFinite(clip.start) ||
				!Number.isFinite(clip.end) ||
				clip.start < 0 ||
				clip.end <= clip.start ||
				clip.end > 86400 ||
				(!manual.has(clip.stopId) && clip.end > duration) ||
				(clip.stopId !== undefined && !stopIds.has(clip.stopId)) ||
				(clip.instanceId !== undefined && !models.has(clip.instanceId))
			)
				invalid();
			if (field === 'audio') {
				text(clip.url, 2048, true);
				text(clip.transcript, 20000, true);
			} else {
				text(clip.title, 200, true);
				text(clip.text, 20000);
			}
		}
	}
	return (
		jsonBytes(sequence) +
		(sequence.library === undefined
			? 0
			: librarySize(sequence.library, pool, assets, models, stopIds))
	);
}

function validate(raw, identity) {
	const bytes = toBytes(raw).length;
	if (bytes > maxBytes) throw new ApiError(413, 'The Studio archive exceeds the 2 MB limit.');
	let archive;
	try {
		archive = JSON.parse(raw);
	} catch {
		invalid('The Studio document is not valid JSON.');
	}
	object(archive, [
		'format',
		'version',
		'edition',
		'sourceMedia',
		'sequence',
		'reading',
		'relatedSequences',
		'readingPool',
		'svxInfo'
	]);
	if (
		archive.format !== 'pure3d-scene-sequence' ||
		![1, 2].includes(archive.version) ||
		archive.edition !== identity ||
		list(archive.sourceMedia, 0).length
	)
		invalid('Use a native Studio archive for this edition, without source links.');
	inspect(archive);
	// Only the native encoder's compact JSON is accepted. Duplicate keys must not hide payloads.
	if (JSON.stringify(archive) !== raw)
		invalid('Re-export this document with Studio before saving.');
	if (archive.svxInfo !== undefined)
		for (const value of Object.values(
			object(archive.svxInfo, ['generator', 'version', 'copyright'])
		))
			text(value, 2000);
	const related = archive.relatedSequences === undefined ? [] : list(archive.relatedSequences, 200);
	if (archive.version === 2 ? !related.length : 'readingPool' in archive) invalid();
	if ('reading' in archive || 'relatedSequences' in archive) {
		if (!('relatedSequences' in archive)) invalid();
		object(archive.reading, ['id', 'kind', 'language']);
		const readings = [archive.reading, ...related];
		unique(readings);
		for (const reading of readings) {
			object(reading, ['id', 'kind', 'language', 'sequence']);
			if (
				!/^[a-z0-9-]{1,100}$/.test(reading.id) ||
				!['tour', 'scene', 'articles', 'annotations'].includes(reading.kind) ||
				typeof reading.language !== 'string' ||
				!/^[a-z0-9-]{1,35}$/i.test(reading.language)
			)
				invalid('Invalid Studio reading list.');
		}
	}
	const assets = new Map();
	const pool = archive.version === 2 ? poolFor(archive) : null;
	let expanded = 0;
	for (const { sequence } of [archive, ...related]) {
		const size = sequenceSize(sequence, pool, assets);
		expanded += size;
		if (size > maxBytes || expanded > 24000000)
			throw new ApiError(413, 'Studio allows 2 MB per sequence and 24 MB across expanded lists.');
	}
	pool?.finish();
	return { bytes, title: archive.sequence.title, assets };
}

function checkAssets(draft, { edition, identity, publishedCopy }, app) {
	if (!draft.assets.size) return;
	const files = [edition.getString('modelFile'), ...edition.getStringSlice('modelAssets')].filter(
		Boolean
	);
	// Legacy hashes include the browser's asset proxy URL. They are inert lookup keys in the
	// current edition's registry only; never use archive data to fetch a file or select a record.
	if (
		!edition.getString('sceneDocument') &&
		(publishedCopy || !files.length) &&
		edition.getInt('pubNum') > 0 &&
		edition.getString('collection') &&
		app.findRecordById('collections', edition.getString('collection')).getInt('pubNum') > 0
	)
		return;
	const allowed = new Map();
	for (const file of files) {
		const kind = /\.(glb|ply)$/i.test(file)
			? 'model'
			: /\.(mp3|wav|ogg|m4a)$/i.test(file)
				? 'audio'
				: /\.(mp4|webm)$/i.test(file)
					? 'video'
					: /\.(png|jpe?g|avif|webp|gif)$/i.test(file)
						? 'image'
						: null;
		if (!kind) continue;
		const parts = kind === 'model' ? [identity, 'upload:' + file] : [identity, file, kind];
		allowed.set('edition-' + $security.sha256(JSON.stringify(parts)), kind);
	}
	for (const [id, kind] of draft.assets)
		if (allowed.get(id) !== kind)
			invalid('A model or attachment is not in this edition. Reopen the current source.');
}

module.exports = { maxBytes, validate, checkAssets };
