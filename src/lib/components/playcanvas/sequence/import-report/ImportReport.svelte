<script lang="ts">
	import type { SvxImportReport } from './report';

	let { report }: { report?: SvxImportReport } = $props();
</script>

<section id="import-report" aria-labelledby="import-report-title" class="grid min-w-0 gap-2">
	<h3 id="import-report-title">Import compatibility</h3>
	{#if report}
		{#if report.example}
			<p>
				<a href={report.example.edition} target="_blank" rel="noopener noreferrer">
					{report.example.title}</a
				>
				· {report.example.credit}. {report.example.rights}.
			</p>
		{/if}
		<p>
			Active scene {report.scene} of {report.sceneCount} only · Languages including the default:
			{report.languages.join(', ')}
		</p>
		<p class="studio-hint">
			Imported / source. Counts describe the source projection, not later edits or visual fidelity.
			Tours and steps count once across languages. Articles and annotations count distinct IDs.
		</p>
		<dl>
			{#each report.summary as row (row.label)}
				<div>
					<dt>{row.label}</dt>
					<dd class:gap={row.imported < row.source}>{row.imported} / {row.source}</dd>
				</div>
			{/each}
		</dl>
		{#each report.sections as section (section.title)}
			<details>
				<summary>{section.title} ({section.items.length})</summary>
				<ul class="list-disc space-y-2 px-4 pb-2">
					{#each section.items as item}<li>{item}</li>{/each}
				</ul>
			</details>
		{/each}
	{:else}
		<p class="studio-hint">
			No SVX report is available. Studio needs a readable source scene to compare the import.
		</p>
	{/if}
</section>

<style>
	section {
		overflow-wrap: anywhere;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
		gap: 0.5rem;
	}
	dl > div {
		padding: 0.5rem;
		background: var(--studio-inset);
		border-radius: 0.375rem;
	}
	dt {
		color: var(--studio-muted);
		font-size: 0.75rem;
	}
	dd {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
	.gap {
		color: var(--studio-error);
	}
	summary {
		padding-block: 0.5rem;
	}
	summary:hover,
	details[open] > summary {
		color: var(--studio-accent);
	}
</style>
