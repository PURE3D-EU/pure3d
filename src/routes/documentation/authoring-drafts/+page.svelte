<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<svelte:head>
	<title>Authoring drafts and editions | PURE3D</title>
	<meta
		name="description"
		content="Resume a PURE3D proposal, practise in a private sandbox, and author a scene in Voyager Story."
	/>
</svelte:head>

<article id="authoring-drafts" class="max-w-3xl space-y-8 pb-8">
	<header class="space-y-3">
		<h1 class="text-4xl font-semibold tracking-tight">Authoring drafts and editions</h1>
		<p class="text-lg text-base-content/75">
			Learn the difference between a proposal draft and an editing workspace, then build a short
			story with an annotation, an article and a guided tour.
		</p>
		<a class="btn btn-outline btn-sm" href={`${resolve('/profile')}#my-work`}>Go to My Work</a>
	</header>

	<section class="space-y-3">
		<h2 class="text-2xl font-semibold">1. Resume your proposal</h2>
		<p>
			Sign in with ORCID. In <strong>My Work → My Proposals &amp; Editions</strong>, check
			<strong>Draft proposals</strong> before starting another. Choose
			<strong>Continue proposal</strong>
			to reopen your saved answers.
		</p>
		<p>
			For a new proposal, enter a title and choose <strong>Save draft</strong> when you’re ready
			to create it. Opening the form does not create a draft. After saving, you can add files and
			submit for review.
		</p>
		<p>
			Upload one GLB or glTF model at a time, with any separate textures and buffers. To convert
			an OBJ or PLY in Blender, import the model, choose <strong>File → Export → glTF 2.0</strong>
			and select GLB. Use <strong>Preview model</strong> to check it before submitting.
			Put documents under <strong>Add supporting files</strong> and web addresses under
			<strong>Supporting links</strong>, one complete address per line.
		</p>
		<p>
			Describe the model, the story you want to tell, why 3D helps, and who the edition is for. Wait
			for your changes to save before leaving. Drafts are not public. Submit the proposal when it is
			ready for editorial review.
		</p>
	</section>

	<section class="space-y-3">
		<h2 class="text-2xl font-semibold">2. Open an editing workspace</h2>
		<p>
			After submission, open the proposal from My Work. Under <strong>Private editorial
			correspondence</strong> you can read feedback and reply to the editorial team.
			A message does not change the review decision.
		</p>
		<p>
			Before approval, open <strong>My Work → Private Sandboxes</strong> and choose
			<strong>New private sandbox</strong>, or reopen one you already have. A sandbox is for
			practising: it is not reviewed or published.
		</p>
		<p>
			Once your proposal is approved, choose <strong>Build your edition</strong> on its card. You
			can also use <strong>Transfer to approved edition</strong> from a saved sandbox. Transfer is only
			available to an approved edition with no existing editor content.
		</p>
	</section>

	<section class="space-y-3">
		<h2 class="text-2xl font-semibold">3. Set up your Voyager scene</h2>
		<ol class="list-decimal space-y-2 pl-6">
			<li>Add a 3D model you have permission to use in the edition’s assets.</li>
			<li>Open <strong>Edit scene in Voyager Story</strong> from the scene controls.</li>
			<li>
				Give the scene a meaningful title. Use <strong>Capture</strong> to save a starting view that
				helps readers recognise what they are looking at.
			</li>
		</ol>
	</section>

	<section class="space-y-3">
		<h2 class="text-2xl font-semibold">4. Give readers a route through the model</h2>
		<ol class="list-decimal space-y-2 pl-6">
			<li>
				<strong>Annotation:</strong> use the Annotations tool to place a hotspot on a feature worth looking
				at. Give it a short title and explain what the reader should notice.
			</li>
			<li>
				<strong>Article:</strong> make a short article that explains why the feature matters. Add a source
				or credited image, and link the article from the annotation.
			</li>
			<li>
				<strong>Tour:</strong> create an introduction and a second step that takes the reader to the
				feature. Preview the sequence and check that the model, text and camera position make sense together.
			</li>
		</ol>
	</section>

	<section class="space-y-3">
		<h2 class="text-2xl font-semibold">5. Save and reopen</h2>
		<p>
			Finish editing any open article, then use PURE3D’s <strong>Save scene &amp; close</strong>.
			Reopen the scene and check that the starting view, annotation, article and tour are still
			there. When the approved edition is ready for its next review, use the action shown in its
			workflow.
		</p>
	</section>

	<footer class="border-t border-base-300 pt-4 text-sm text-base-content/70">
		Adapted for the current PURE3D workflow from Kelly Gillikin Schoueri’s
		<a class="link" href="https://doi.org/10.5281/zenodo.14197229">
			PURE3D Voyager Story Tutorial using 25 Northumberland Road
		</a>, edited by Susan Schreibman (2024,
		<a class="link" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). The original
		has a longer worked example and screenshots; its Voyager controls may look different.
	</footer>
</article>
