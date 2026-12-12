<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { authStore } from '$lib/database/stores/auth.svelte';
	import EditionStudioHost from '$lib/components/workflow/EditionStudioHost.svelte';
	import EditionWorkflowPage from '$lib/components/workflow/EditionWorkflowPage.svelte';

	const editionId = $derived($page.params.slug || '');
	const studioRequested = $derived($page.url.searchParams.get('studio') === 'edition');

	function returnToWorkflow(models = false) {
		const url = new URL($page.url);
		url.searchParams.delete('studio');
		if (models) url.hash = 'edition-model-files';
		void goto(url, { replaceState: true });
	}
</script>

<div id="page">
	{#key `${editionId}:${authStore.appUserId || ''}`}
		{#if studioRequested && !authStore.appUserId}
			<div class="mx-auto max-w-lg space-y-4 px-4 py-12">
				<h1 class="text-2xl font-semibold">Sign in to open PURE3D Studio</h1>
				<p>Use the account that has editing access to this edition.</p>
				<button
					type="button"
					class="btn btn-primary"
					onclick={() => document.getElementById('login-modal')?.click()}
				>Sign in with ORCID</button>
				<a class="btn btn-ghost" href={resolve('/editions')}>Browse editions</a>
			</div>
		{:else if studioRequested && authStore.appUserId && $page.state.editionStudioFromWorkflow !== editionId}
			<!-- Direct links must not mount the workflow's autosave or asset initialisation. -->
			<EditionStudioHost
				{editionId}
				userId={authStore.appUserId}
				onclose={() => returnToWorkflow()}
				onmodels={() => returnToWorkflow(true)}
			/>
		{:else}
			<EditionWorkflowPage />
		{/if}
	{/key}
</div>
