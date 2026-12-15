<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.png';
	import { page } from '$app/state';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if /^\/studio(?:\/viewer)?$/.test(page.route.id ?? '')}
	{@render children()}
{:else}
	{#await import('$lib/components/ui/PlatformShell.svelte') then { default: PlatformShell }}
		<PlatformShell>{@render children()}</PlatformShell>
	{/await}
{/if}
