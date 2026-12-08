<script lang="ts">
	import { onMount } from 'svelte';
	import { base } from '$app/paths';
	import VoyagerViewer from '$lib/components/voyager/VoyagerViewer.svelte';
	import {
		DEFAULT_VOYAGER_VERSION,
		getEditionRoot,
		getVoyagerResourceRoot
	} from '$lib/utils/asset-urls';
	import { demoAssets } from './demo-assets';
	import { publishedSvxTransportUrl } from './svx-import-content';

	let {
		sample
	}: {
		sample?: {
			name: string;
			credit: string;
			edition?: { root: string; document: string; collection: number; edition: number };
		};
	} = $props();
	const publishedRoot = $derived(sample?.edition?.root ?? getEditionRoot(13, 1));
	const viewerRoot = $derived(
		sample?.edition ? publishedSvxTransportUrl(sample.edition.root) : publishedRoot
	);
	const publishedDocument = $derived(sample?.edition?.document ?? 'scene.svx.json');
	const publishedName = $derived(sample?.name ?? 'The Baby Doll');
	const publishedSource = $derived(`${publishedRoot.replace(/\/?$/, '/')}${publishedDocument}`);
	let frame = $state<HTMLIFrameElement>();
	let session = $state('');
	let modelUrl = $state('');
	let filename = $state('');
	let loading = $state(false);
	let ready = $state(false);
	let error = $state('');
	let message = $state('');
	let mode = $state<'published' | 'story'>('published');
	let mounted = false;
	let attempt = 0;
	let timeout: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		mounted = true;
		const receive = (event: MessageEvent) => {
			if (
				event.origin !== location.origin ||
				event.source !== frame?.contentWindow ||
				!session ||
				event.data?.session !== session
			)
				return;
			if (event.data.type === 'ready') {
				clearTimeout(timeout);
				loading = false;
				ready = true;
			} else if (event.data.type === 'error') {
				clearTimeout(timeout);
				loading = false;
				error = String(event.data.message || 'Voyager Story could not load.');
			} else if (event.data.type === 'save-request') {
				message =
					'This is a throwaway session. Changes stay in this frame and are not saved to PURE3D.';
			}
		};
		window.addEventListener('message', receive);
		return () => {
			mounted = false;
			attempt++;
			clearTimeout(timeout);
			window.removeEventListener('message', receive);
		};
	});

	async function startStory() {
		if (sample?.edition) return;
		const current = ++attempt;
		clearTimeout(timeout);
		mode = 'story';
		session = '';
		modelUrl = '';
		ready = false;
		loading = true;
		error = '';
		message = '';
		try {
			const model = await demoAssets.find((asset) => asset.id === 'baby-doll')!.resolve();
			if (!mounted || current !== attempt) return;
			modelUrl = model.url;
			filename = model.filename || 'baby-doll.glb';
			session = crypto.randomUUID();
			timeout = setTimeout(() => {
				loading = false;
				error = 'Voyager Story took too long to respond. Restart the temporary scene to retry.';
			}, 60_000);
		} catch (cause) {
			if (!mounted || current !== attempt) return;
			loading = false;
			error = cause instanceof Error ? cause.message : 'The public mesh could not load.';
		}
	}

	function initialiseStory() {
		frame?.contentWindow?.postMessage(
			{
				type: 'init',
				session,
				// A non-existent local directory scopes the bridge's in-memory writes.
				// Only the public mesh is read remotely; no edition or database save is connected.
				root: new URL(`${base}/3d-lab/throwaway/${session}/`, location.origin).href,
				resourceRoot: getVoyagerResourceRoot(DEFAULT_VOYAGER_VERSION),
				document: '',
				model: modelUrl,
				title: 'The Baby Doll · temporary comparison',
				assets: { [filename]: modelUrl },
				companionFiles: []
			},
			location.origin
		);
	}

	function showPublished() {
		if (!confirm('Discard this temporary Voyager scene and return to the published edition?'))
			return;
		attempt++;
		clearTimeout(timeout);
		session = '';
		mode = 'published';
		loading = false;
		ready = false;
		error = '';
		message = '';
	}
</script>

<section id="voyager-comparison" class="space-y-4 rounded-lg bg-base-200 p-4">
	<div class="space-y-2">
		<h2 class="text-xl font-semibold">Compare with original Voyager</h2>
		<p class="text-sm text-base-content/70">
			{sample?.credit ?? 'The Baby Doll by Nina Steuermann and Lena Reichel.'}
			{#if sample?.edition}
				This is the exact published scene for collection {sample.edition.collection}, edition
				{sample.edition.edition}, not a reconstructed or empty authoring scene. The native Studio
				copy is separate; unsupported content remains available in this original view.
			{:else}
				The published view includes its original scene. The separate temporary Story exercise starts
				with the Baby Doll mesh only, without copying annotations, articles or tours.
			{/if}
		</p>
		<a
			class="link text-sm break-words"
			href={publishedSource}
			target="_blank"
			rel="noopener noreferrer"
		>
			Original source: {publishedDocument} ↗
		</a>
	</div>

	<div class="flex flex-wrap gap-2">
		{#if mode === 'published' && !sample?.edition}
			<button type="button" class="btn btn-outline btn-sm" onclick={startStory}>
				Separate exercise: temporary Baby Doll Story
			</button>
		{:else if mode === 'story'}
			<button
				type="button"
				class="btn btn-outline btn-sm"
				onclick={() => {
					if (confirm('Discard this temporary Voyager scene and start again?')) void startStory();
				}}
			>
				Restart temporary scene
			</button>
			<button type="button" class="btn btn-outline btn-sm" onclick={showPublished}>
				Return to published view
			</button>
		{/if}
	</div>

	{#if mode === 'published'}
		{#key publishedSource}
			<VoyagerViewer
				url={viewerRoot}
				document={publishedDocument}
				title={`${publishedName} · original published Voyager scene`}
				direct
				showControls
				height="560px"
				voyagerVersion={DEFAULT_VOYAGER_VERSION}
				resourceRoot={getVoyagerResourceRoot(DEFAULT_VOYAGER_VERSION)}
			/>
		{/key}
	{:else}
		<p class="text-sm">
			Temporary session only. No account permissions are changed, no database writes are connected,
			and Save does not publish or persist anything. Reloading or restarting discards your work.
		</p>
		{#if loading}
			<p class="text-sm text-base-content/70">Loading the public mesh and Voyager Story…</p>
		{/if}
		{#if error}
			<p role="alert" class="text-sm text-error">{error}</p>
		{/if}
		{#if session}
			{#key session}
				<iframe
					bind:this={frame}
					src={`${base}/voyager/alpha-story.html?session=${session}`}
					title="Voyager Story · throwaway Baby Doll authoring session"
					class="h-[640px] w-full rounded-lg border border-base-300 bg-base-300"
					onload={initialiseStory}
					allow="fullscreen"
					allowfullscreen
				></iframe>
			{/key}
		{/if}
		<p role="status" class="text-sm text-base-content/70">
			{message || (ready ? 'Temporary authoring scene ready.' : '')}
		</p>
	{/if}

	<div class="space-y-2 text-sm">
		{#if sample?.edition}
			<h3 class="font-semibold">Read the original alongside the editable local copy</h3>
			<p>
				Use Voyager’s original annotations, articles and tours to inspect the publication. Return to
				Design or Read tour for the selected local import. Import coverage identifies partial
				translations; this comparison does not imply identical cameras, materials or rendering.
			</p>
		{:else}
			<h3 class="font-semibold">Try the same authoring task</h3>
			<ol class="list-decimal space-y-1 pl-6">
				<li>In the native lab, frame the mesh and create a labelled annotation on its surface.</li>
				<li>
					In temporary Story, frame the same detail, then use Annotations to add a title and text.
				</li>
				<li>
					Compare camera placement, annotation editing and presentation. Story’s tour and article
					tools belong to Voyager; the native lab’s scene format is separate and is not an SVX
					editor.
				</li>
			</ol>
		{/if}
		<p class="text-base-content/70">
			Publishing and editing real editions still require the existing protected PURE3D workflow and
			normal edition permissions. This comparison does not grant access to that workflow.
		</p>
	</div>
</section>
