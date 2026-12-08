<script lang="ts">
	import type {
		PublishedSvxSample,
		SvxImportCoverage,
		PublishedSvxImport as PublishedSvxResult
	} from './svx-import';
	import { publishedSvxTransportUrl } from './svx-import-content';
	let {
		sample,
		loading,
		error,
		coverage,
		choices,
		selected,
		onchoice,
		onopen,
		onload,
		oncompare,
		provenance = '',
		sourceMedia = []
	}: {
		sample: PublishedSvxSample & { credit: string };
		loading: boolean;
		error: string;
		coverage: SvxImportCoverage | null;
		choices: { name: string }[];
		selected: number;
		onchoice: (index: number) => void;
		onopen: (index: number) => void;
		onload: () => void;
		oncompare: () => void;
		provenance?: string;
		sourceMedia?: NonNullable<PublishedSvxResult['sourceMedia']>;
	} = $props();
	const uid = $props.id();
	const source = $derived(`${sample.edition.root.replace(/\/?$/, '/')}${sample.edition.document}`);
	const sourceAudio = $derived(sourceMedia.filter((media) => media.kind === 'audio'));
</script>

<section id="published-svx-import" class="space-y-3 rounded-lg bg-base-200 p-3 text-sm">
	<div>
		<h3 class="font-semibold">Published edition → local copy</h3>
		<p class="text-xs text-base-content/70">
			Collection {sample.edition.collection}, edition {sample.edition.edition} · {sample.name}
		</p>
	</div>
	<p class="text-xs break-words">
		<a class="link" href={source} target="_blank" rel="noopener noreferrer">
			Original SVX · {sample.edition.document} ↗
		</a>
	</p>
	<p class="text-xs text-base-content/70">{sample.credit}</p>
	{#if provenance}
		<details open>
			<summary class="cursor-pointer text-xs font-medium"
				>Source dates and attribution · as recorded</summary
			>
			<p class="mt-2 text-xs [overflow-wrap:anywhere] whitespace-pre-wrap text-base-content/70">
				{provenance}
			</p>
			<p class="mt-2 text-xs text-base-content/70">
				Only metadata explicitly supplied by the source is shown. Generator copyright is not a model
				reuse licence; no date or historical period is inferred.
			</p>
		</details>
	{/if}
	{#if loading}
		<p role="status">Reading the original scene and its published tour content…</p>
	{:else if error}
		<p role="status" class="text-error">{error}</p>
		<button type="button" class="btn btn-outline btn-sm" onclick={onload}
			>Retry published import</button
		>
	{:else if coverage}
		<p>{coverage.summary}</p>
		{#if choices.length}
			<div class="space-y-2">
				<label for={`${uid}-tour`} class="block font-medium"
					>Original tour or standalone group</label
				>
				<select
					id={`${uid}-tour`}
					class="select w-full"
					value={selected}
					onchange={(event) => onchoice(Number(event.currentTarget.value))}
				>
					{#each choices as choice, index}
						<option value={index}>{choice.name}</option>
					{/each}
				</select>
				<button type="button" class="btn w-full btn-outline btn-sm" onclick={() => onopen(selected)}
					>Open selected as editable copy</button
				>
			</div>
		{/if}
		<details>
			<summary class="cursor-pointer font-medium"
				>Import coverage and original-only features</summary
			>
			<ul class="mt-3 space-y-3">
				{#each coverage.items as item}
					<li class="space-y-1">
						<p class="font-medium">
							{item.label}
							<span class="badge badge-outline badge-sm"
								>{item.status === 'voyager'
									? 'Original Voyager only'
									: item.status === 'partial'
										? 'Partial import'
										: 'Imported'}</span
							>
						</p>
						<p class="text-xs text-base-content/70">{item.detail}</p>
					</li>
				{/each}
			</ul>
		</details>
	{:else}
		<button type="button" class="btn btn-outline btn-sm" onclick={onload}
			>Read published tours</button
		>
	{/if}
	{#if !loading && !error && sourceAudio.length}
		<details>
			<summary class="cursor-pointer font-medium"
				>Original source audio · {sourceAudio.length}</summary
			>
			<p id={`${uid}-source-audio-notice`} class="mt-2 text-xs text-base-content/70">
				No explicit transcript association was identified for this imported audio. Article prose is
				not treated as a transcript; separate published transcripts have not been checked. Playback
				is not linked to the current tour stop.
			</p>
			<ul class="mt-3 space-y-3">
				{#each sourceAudio as media, index}
					<li class="space-y-2">
						<p class="font-medium">Original source audio {index + 1} · {media.language}</p>
						<audio
							controls
							preload="none"
							src={publishedSvxTransportUrl(media.url)}
							aria-label={`Original source audio ${index + 1} · ${media.language}`}
							aria-describedby={`${uid}-source-audio-notice`}
							class="w-full"
						></audio>
						<p class="text-xs">
							<a class="link" href={media.articleUrl} target="_blank" rel="noopener noreferrer">
								Original source article ↗
							</a>
							·
							<a class="link" href={media.url} target="_blank" rel="noopener noreferrer">
								Original audio file ↗
							</a>
						</p>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	<p class="text-xs text-base-content/70">
		The published files are immutable here. Opening a copy changes only the local workspace; saved
		drafts are not replaced until you explicitly save. Compare opens this exact original Voyager
		scene, including features the native import cannot reproduce.
	</p>
	<button type="button" class="btn w-full btn-outline btn-sm" onclick={oncompare}>
		Read articles / play source audio in Voyager
	</button>
	<p class="text-xs text-base-content/70">
		Published recordings without a linked transcript stay in the original articles. Article prose is
		not treated as a transcript. Playback is not started automatically here.
	</p>
</section>
