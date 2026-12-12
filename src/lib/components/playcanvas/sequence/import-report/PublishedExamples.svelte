<script lang="ts">
	import { publishedExamples } from './examples';

	let { busy = false, onopen }: { busy?: boolean; onopen: (address: string) => void } = $props();
</script>

<section id="published-examples" class="grid gap-2" aria-labelledby="published-examples-title">
	<h3 id="published-examples-title">Open an example from PURE3D</h3>
	<ul class="grid gap-3">
		{#each publishedExamples as example (example.address)}
			<li class="grid gap-1">
				<button
					type="button"
					class="studio-button"
					disabled={busy}
					onclick={() => onopen(example.address)}
				>
					Open {example.title}
				</button>
				<p class="studio-hint">
					{example.credit}. {example.rights}.
					<a
						href={example.edition}
						aria-label="Published edition: {example.title}"
						target="_blank"
						rel="noopener noreferrer">Published edition</a
					>
					·
					<a
						href={example.address}
						aria-label="Source SVX: {example.title}"
						target="_blank"
						rel="noopener noreferrer">Source SVX</a
					>
				</p>
			</li>
		{/each}
	</ul>
	<p class="studio-hint">
		Files load from the publication. Opening a copy does not grant permission to redistribute it.
	</p>
</section>
