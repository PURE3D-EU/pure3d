<script lang="ts" generics="T extends string">
	import type { Component } from 'svelte';
	let {
		label,
		items,
		value,
		onchange
	}: {
		label: string;
		items: readonly { id: T; label: string; icon: Component; tip: string }[];
		value: T;
		onchange: (id: T) => void;
	} = $props();
</script>

<div id="inspector-tools" role="group" aria-label={label} style:--count={items.length}>
	{#each items as item (item.id)}
		<button
			type="button"
			class="studio-button"
			aria-pressed={value === item.id}
			data-studio-tip={item.tip}
			onclick={() => onchange(item.id)}
		>
			<item.icon aria-hidden="true" />{item.label}
		</button>
	{/each}
</div>

<style>
	#inspector-tools {
		display: grid;
		grid-template-columns: repeat(var(--count), minmax(0, 1fr));
		gap: 3px;
		padding: 3px;
		border-radius: 8px;
		background: var(--studio-inset);
	}
	#inspector-tools button.studio-button {
		display: grid;
		justify-items: center;
		gap: 4px;
		padding: 6px 0;
		min-width: 0;
		font:
			550 11px/1.2 system-ui,
			sans-serif;
		letter-spacing: -0.02em;
	}
	#inspector-tools button.studio-button:not([aria-pressed='true'], :hover) {
		background: transparent;
		border-color: transparent;
		color: var(--studio-muted);
	}
	#inspector-tools button :global(svg) {
		width: 17px;
		height: 17px;
	}
	@container (max-width:254px) {
		#inspector-tools {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
