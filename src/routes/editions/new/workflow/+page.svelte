<script lang="ts">
	import { authStore } from '$lib/database/stores/auth.svelte';
	import EditionWorkflowPage from '$lib/components/workflow/EditionWorkflowPage.svelte';
</script>

<svelte:head><title>New proposal · PURE3D</title></svelte:head>

<div id="page">
	{#key authStore.appUserId || ''}
		<EditionWorkflowPage newProposal />
	{/key}
</div>
