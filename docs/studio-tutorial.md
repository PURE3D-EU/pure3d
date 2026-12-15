# Studio tutorial: Reading the Codex Cospi

Open [PURE3D Studio](/3d-lab/authoring), then **Tutorial → Open worked tutorial**.
The sample is an editable local copy. Opening it does not replace a saved draft
until you explicitly save. **Read tour** shows the stage beside the current step,
article and navigation. **All tour steps** lets you jump directly to a named
view, even when playback is paused.

1. Start at **Read the whole strip**. The article’s diagram is a new schematic
   for this exercise, not a scan of the manuscript and not to scale.
2. Select **Play tour**. The camera glides to **Follow a fold** and waits. Open
   the **Fold** marker and its linked article, then select **Next** to resume.
3. **Compare two views** introduces a wireframe instance of the same model.
   Dismiss the centred article to compare it with the textured manuscript.
4. Continue manually through **Read the surface without colour**, **Isolate
   part of the strip**, **Record a comparison span** and **Return to the whole**.
   The slice hides existing surfaces; there is no reconstructed interior or
   new cut face. The tape is a digital comparison, not a calibrated physical
   dimension. Both effects clear on leaving their step.

## Make it your own

- In **Scene setup**, name the scene and use **Use as starting view** to change
  the baseline. This is separate from step captures.
- In **Tour steps**, orbit the stage and **Create step from stage**. Select
  any numbered step, rename it, **Recapture view** to update its camera and
  visible scene state, or **Restore view** to discard camera exploration.
- Use **Blocks** below the stage to compare steps side by side. Switch to **Timeline**
  to edit the timing of camera moves, stories and sounds. Both views keep the same playhead.
- Use **Advance** to choose a manual step, a timed pause or a timed continuation.
  Timed steps run in ruler order; manual steps follow in list order and have
  no imposed duration. Use **Move up/down** within either clock; moving a
  timed step also moves its linked cues, provided they still fit. Duplicating
  a timed step makes a manual copy instead of inventing a time on the ruler.
  Step edits, including deletion, can be undone.
- The **Tour library** holds reusable articles, accessible media and mesh
  annotations. Link an article to the current step or a marker. Add images with
  alt text, audio with a transcript, or video with a transcript or description
  and captions where needed. Choose media in **Article body** to insert it
  between text; select a placement to move or align it. Legacy attachments can
  stay below the body. Put annotations into tags and choose which groups
  appear at the step. Preview by choosing **Read tour**.
- **Step inspection** sets a mesh’s display material, clipping plane or
  two-point tape separately from its baseline settings. To place a surface
  annotation or tape, use a visible mesh; splats do not provide a pickable
  mesh surface. Use **Scene setup** to calibrate a model before interpreting a
  tape as a real measurement.
- **Tour timeline** exposes underlying camera, model and environment keys,
  story cues, narration and stop markers. For manual steps, linked cues use
  a step-local clock rather than seconds on the main ruler. Playback halts at a
  timed wait until the reader continues; selecting another step is a direct jump.
- **Save draft** keeps the document in this browser. **File → Export scene JSON**
  saves an editable copy without the model or media binaries. Reconnect any
  local files when prompted. Nothing is published or changed in the source
  edition.

## Light, orient and add sound to a scene

- In **Scene setup**, select **Scene** rather than a model. Under **Scene rendering → Environment
  lights (HDR)**, enable a built-in light map and adjust its intensity or rotation. HDR lighting
  changes mesh illumination and reflections, not the backdrop or the colours baked into splats.
- Under **Environment → Scene compass and sunlight**, set the north offset or orbit to the intended
  direction and select **Use current view as north**. The compass follows the live camera in Studio
  and Read Tour. Its default north is scene −Z, not a geographic reading. Set latitude and longitude,
  enable the sun, then choose a date and time in UTC. The solar light uses the same scene north.
  This is a geometric sunlight simulation, not a survey of the model or a reconstruction of weather.
- In **Tour timeline**, add an audio cue with a public HTTPS recording and a transcript. Choose
  **Narration** for unpositioned playback or **Positional sound** to place a sound at a scene point
  (metres) or on a model (file units from its origin). A model sound follows the model’s placement
  and calibration; it is silent until the model is loaded. Removing the model converts its cue to
  narration without losing the recording or transcript. **Reference distance** sets where the
  sound begins to fade as the camera moves away. The recording host must allow cross-origin access
  for positional sound. Select **Enable audio**, then play the timeline or tour; pause, seek and
  mute control cue playback. Captions remain available without sound.

## Feature requirements from the Voyager training handout

This is a capability comparison, not a requirement to reproduce the exercise.
Evidence: the original 29-page [Zenodo handout](https://zenodo.org/records/14197229),
_Voyager Story Training Material_, v5.2 (28 May 2024), for Voyager v0.39.0.
Page references below are the printed footer numbers. The pages and native
author → archive validation → reader code were inspected directly; the matrix
does not claim a browser walkthrough or scientific validation. The final focused
Node Svelte check for tour creation and capture exited 0 with no errors or
warnings. Playback and saving then reopening a draft were not exercised. The separate
[published SVX census](studio-svx-coverage.md) concerns later catalogue data
and import fidelity, not requirements from this handout.

| Authorable capability                                                                                    | Printed pages  | Studio status and boundary                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name a scene; save a distinct opening view                                                               | 4–5            | **Implemented.** Scene setup captures the starting camera separately from tour steps.                                                                                                                                                                                                                                                                                                                                         |
| Reuse uploaded images, audio and video                                                                   | 6, 11, 14      | **Implemented with limits.** The library keeps vetted session and edition references. JSON does not contain binaries; local files must be relinked. Voyager folder management is not reproduced.                                                                                                                                                                                                                              |
| Place and move annotations; edit names, descriptive lead, image, alt text and credit; link to an article | 7–9, 15, 23–24 | **Implemented with differences.** Mesh anchors, description, linked articles and image details are editable and appear in the reader. Studio pins, stems and reading cards do not reproduce the exact Voyager Standard and Extended sprites.                                                                                                                                                                                  |
| Create rich articles and show a lead in the article index; add ordinary hyperlinks                       | 10–14          | **Implemented.** The article index uses the article’s lead, independently of annotation descriptions. Safe links open separately; private file and signed URLs are not authoring inputs.                                                                                                                                                                                                                                      |
| Place media amongst prose; reposition and align an image; play article audio/video                       | 11–14          | **Implemented with limits.** Insert vetted media at the text cursor, then move or align the block with keyboard controls. At a nested list or quote, insertion uses the following top-level boundary. Right and left images align beside prose where space permits. No arbitrary pixel width, iframe, raw media HTML or imported free-form layout. Existing below-body attachments still render unless already placed inline. |
| Set the default Left/Right/Overlay article position; override it for one step                            | 16, 21         | **Implemented.** The baseline applies when no step placement is specified. A step can change it without changing the default; narrow layouts use the reading shelf.                                                                                                                                                                                                                                                           |
| Create a named tour; add, capture, update, reorder, delete and read named steps                          | 17–20          | **Implemented.** **File → Create tour** adds another named, independent tour in the same archive. It copies the current scene and library, not the existing steps, tracks, cues, opening actions or tour introduction. Existing authored lists and generated indexes remain separate. |
| Choose which categories of scene state are captured per tour                                             | 17, 25         | **Implemented with differences.** **Tour steps → Snapshot configuration** sets which groups to capture or recapture. New tours start with Reader and Navigation; other choices are Interface, Viewer, Tape, Slicer, Audio, Models and Scene environment. Recapture leaves unselected groups alone, and older drafts without a selection keep their original capture behaviour. Tour selection is explicit; snapshots do not jump to another tour. |
| Define a reader-triggered audio introduction independently of the tour clock                             | 22             | **Implemented.** Assign a vetted audio item as the scene introduction and play it from the reader index. It does not autoplay or use spatial positioning, and closes with the index.                                                                                                                                                                                                                                          |
| Place multiple models; switch visibility per step; share tags between models and annotations             | 23–26          | **Implemented.** Native model instances have explicit visibility, tag matching and optional fading; annotations have independent visibility and tags. Capturing a model records its visibility and opacity before tag filtering, so reader choices do not turn temporary hiding or fading into saved step settings. |
| Change display modes during a tour                                                                       | 26             | **Implemented with differences.** Mesh wireframe, clay, X-ray and normal display are editable; appearance is not an exact Voyager material rendering.                                                                                                                                                                                                                                                                         |
| Record a slice and a measurement at one step, then turn them off; respect real scale                     | 27–28          | **Implemented with limits.** Persist mesh clipping and two-point tape separately from the baseline. Clipping is uncapped and does not create missing geometry; physical distances depend on correct calibration.                                                                                                                                                                                                              |

Compass, spatial sound and lighting controls are separate Studio work, not
requirements inferred from this PDF.

## Source and dependencies

This is an adaptation using the [public Codex Cospi edition](https://pure3d.eu/editions/6uo0xp24uoruesr)
by Alice Bordignon and Davide Domenici, University of Bologna (its public record
states CC BY, version unspecified). The unchanged model streams through Studio’s
existing public catalogue resolver. Reading the model requires network access to
that source and a supported 3D stage; the diagram is the only bundled sample media.
See [public edition asset and coordinate notes](3d-lab-edition.md).

The handout lists two GLBs and additional files supplied separately. Those
companions were not alongside the PDF. The public Northumberland Road scene
record lists one `25north_map.glb` derivative, not the two separately supplied
model files; the public edition is marked all rights reserved. This tutorial
does not copy or request that packet, assets or authored content.
