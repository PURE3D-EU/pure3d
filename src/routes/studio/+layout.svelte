<script lang="ts">
	let { children } = $props();
</script>

<main id="layout" data-theme="dark">
	{@render children()}
</main>

<style>
	main {
		position: fixed;
		inset: 0;
		height: 100dvh;
		background: #181818;
		color: #e7e7e7;
		color-scheme: dark;
		--color-base-100: #181818;
		--color-base-200: #1f1f1f;
		--color-base-300: #313131;
		--color-base-content: #e7e7e7;
		--color-primary: #315b45;
		--color-primary-content: #eef9f3;
		--color-accent: #a7d8bc;
		--color-accent-content: #181818;
	}
</style>
