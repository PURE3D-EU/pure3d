<script lang="ts">
	import '$lib/database/platform-session';
	import FeedbackPill from './FeedbackPill.svelte';
	import Header from './Header.svelte';
	import SiteFooter from './SiteFooter.svelte';
	import { Toaster } from 'svelte-french-toast';
	import { onMount } from 'svelte';
	import { authStore } from '$lib/database/stores/auth.svelte';

	let { children } = $props();
	onMount(() => authStore.watchSession());
</script>

<div id="platform-shell" class="contents">
	<Header />
	<div class="-mt-10 min-h-[calc(100vh-4rem)] bg-base-100 text-base-content">
		{#if authStore.sessionLocked}
			<p role="status">Your session has expired. Please sign in with ORCID again.</p>
		{:else}
			{@render children()}
		{/if}
	</div>
	<FeedbackPill />
	<SiteFooter />
	<Toaster />
</div>
