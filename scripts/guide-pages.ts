// Seed data only. Published pages and the editor both read the content collection.
const guide = { kind: 'page', layout: 'guide', section: 'publish' };

export const guideLanding = {
	...guide,
	title: 'Publish with us',
	slug: 'documentation',
	isPublished: true,
	order: -1,
	summary: 'Create and publish a peer-reviewed 3D scholarly edition with PURE3D.',
	body: `<aside data-cms-callout="info">
<h3>Get started</h3>
<p>For researchers, educators and cultural heritage professionals</p>
<h2>Turn your 3D research into a scholarly edition.</h2>
<p>Bring your model, interpretation and supporting material together in a citable, interactive publication. PURE3D guides your edition from proposal through review to publication.</p>
<div data-cms-actions="true"><a href="/register" data-cms-action="primary">Create an author account</a><a href="/reviews" data-cms-action="secondary">Go to my work</a></div>
<div data-cms-actions="true"><a href="/learning-materials" data-cms-action="primary">Access Learning Resources</a></div>
</aside>
<section data-cms-columns="2">
<div data-cms-column="true">
<p>Before you begin</p>
<h2>Getting started with a 3D scholarly edition means submitting a concept proposal</h2>
</div>
<div data-cms-column="true">
<ul>
<li><p>Every user needs an <a href="https://orcid.org/register">ORCID iD</a>. You can create one when you log in to PURE3D for the first time.</p></li>
<li><p>One or more 3D object(s) that are central to your narrative goals and intended audience.</p></li>
<li><p>References, multimedia and any other information that can be repurposed to provide context, sources and interpretive materials.</p></li>
<li><p>Rights or permission to publish the materials used in your 3D scholarly edition.</p></li>
</ul>
</div>
</section>`
};

export const authoringDrafts = {
	...guide,
	id: 'guideauthoring1',
	title: 'Authoring drafts and editions',
	slug: 'authoring-drafts',
	isPublished: false,
	order: 8,
	summary:
		'Resume a PURE3D proposal, practise in a private sandbox, and author a scene in Voyager Story.',
	body: `<p>Learn the difference between a proposal draft and an editing workspace, then build a short story with an annotation, an article and a guided tour.</p>
<div data-cms-actions="true"><a href="/profile#my-work" data-cms-action="primary">Go to My Work</a></div>
<h2>1. Resume your proposal</h2>
<p>Sign in with ORCID. In <strong>My Work → My Proposals &amp; Editions</strong>, check <strong>Draft proposals</strong> before starting another. Choose <strong>Continue proposal</strong> to reopen your saved answers.</p>
<p>For a new proposal, enter a title and choose <strong>Save draft</strong> when you’re ready to create it. Opening the form does not create a draft. After saving, you can add files and submit for review.</p>
<p>Upload one GLB or glTF model at a time, with any separate textures and buffers. To convert an OBJ or PLY in Blender, import the model, choose <strong>File → Export → glTF 2.0</strong> and select GLB. Use <strong>Preview model</strong> to check it before submitting. Put documents under <strong>Add supporting files</strong> and web addresses under <strong>Supporting links</strong>, one complete address per line.</p>
<p>Describe the model, the story you want to tell, why 3D helps, and who the edition is for. Wait for your changes to save before leaving. Drafts are not public. Submit the proposal when it is ready for editorial review.</p>
<h2>2. Open an editing workspace</h2>
<p>After submission, open the proposal from My Work. Under <strong>Private editorial correspondence</strong> you can read feedback and reply to the editorial team. A message does not change the review decision.</p>
<p>Before approval, open <strong>My Work → Private Sandboxes</strong> and choose <strong>New private sandbox</strong>, or reopen one you already have. A sandbox is for practising: it is not reviewed or published.</p>
<p>Once your proposal is approved, choose <strong>Build your edition</strong> on its card. You can also use <strong>Transfer to approved edition</strong> from a saved sandbox. Transfer is only available to an approved edition with no existing editor content.</p>
<h2>3. Set up your Voyager scene</h2>
<ol>
<li><p>Add a 3D model you have permission to use in the edition’s assets.</p></li>
<li><p>Open <strong>Edit scene in Voyager Story</strong> from the scene controls.</p></li>
<li><p>Give the scene a meaningful title. Use <strong>Capture</strong> to save a starting view that helps readers recognise what they are looking at.</p></li>
</ol>
<h2>4. Give readers a route through the model</h2>
<ol>
<li><p><strong>Annotation:</strong> use the Annotations tool to place a hotspot on a feature worth looking at. Give it a short title and explain what the reader should notice.</p></li>
<li><p><strong>Article:</strong> make a short article that explains why the feature matters. Add a source or credited image, and link the article from the annotation.</p></li>
<li><p><strong>Tour:</strong> create an introduction and a second step that takes the reader to the feature. Preview the sequence and check that the model, text and camera position make sense together.</p></li>
</ol>
<h2>5. Save and reopen</h2>
<p>Finish editing any open article, then use PURE3D’s <strong>Save scene &amp; close</strong>. Reopen the scene and check that the starting view, annotation, article and tour are still there. When the approved edition is ready for its next review, use the action shown in its workflow.</p>
<hr>
<p>Adapted for the current PURE3D workflow from Kelly Gillikin Schoueri’s <a href="https://doi.org/10.5281/zenodo.14197229">PURE3D Voyager Story Tutorial using 25 Northumberland Road</a>, edited by Susan Schreibman (2024, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). The original has a longer worked example and screenshots; its Voyager controls may look different.</p>`
};
