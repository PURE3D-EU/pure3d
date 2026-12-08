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
- Use **Advance** to choose a manual step, a timed pause or a timed continuation.
  Timed steps run in ruler order; manual steps follow in list order and have
  no imposed duration. Use **Move up/down** within either clock; moving a
  timed step also moves its linked cues, provided they still fit. Duplicating
  a timed step makes a manual copy instead of inventing a time on the ruler.
  Step edits, including deletion, can be undone.
- The **Tour library** holds reusable articles, accessible media and mesh
  annotations. Link an article to the current step or a marker. Attach
  images with alt text, audio with a transcript, or video with a transcript
  or description and optional English WebVTT. Put annotations into tags and
  choose which groups appear at the step. Preview by choosing **Read tour**.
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

## Scope against the Voyager training handout

Page numbers are the printed footer numbers in _Voyager Story Training Material_,
v5.2 (28 May 2024), not the PDF page indexes.

| Handout                        | Studio equivalent and limits                                                                                                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §1–2, pp. 4–5                  | Scene outline, stage, properties, step panel, timeline and reader; scene title and baseline camera capture. Studio is a different workspace, not a Voyager UI clone.                                                                                                         |
| §3, p. 6; §5.2–5.4, pp. 11–14  | Session media library, ordered rich articles with leads, links and accessible media. The worked tour includes a diagram only; no copy of the handout’s images, recordings or text. Media is attached below articles, not positioned freely within text.                      |
| §4, pp. 7–9; §5.5, p. 15       | Place/reposition named mesh annotations and connect them to reusable articles. Marker position follows the model rather than a screen pixel.                                                                                                                                 |
| §5.6, p. 16; Part II §1, p. 21 | Choose a side article or dismissible centre detail for each step. No claim of Voyager’s global Left/Right settings.                                                                                                                                                          |
| §6, pp. 17–20                  | Indexed steps, named camera/scene capture, recapture, reorder, duplicate, delete, manual reader navigation and timed playback with waits. No Voyager snapshot or archive format conversion is implied.                                                                       |
| Part II §2, p. 22              | Authors may attach their own transcribed introduction to the opening article or use an existing narration cue. No published recording or invented transcript is shipped with this sample.                                                                                    |
| Part II §3–5, pp. 23–26        | A visibility change reveals a second placement of the very same manuscript mesh. Two independent annotation groups demonstrate step filtering. This is not the house/map pair or a new artefact; grouping filters annotations independently of the model visibility control. |
| Part II §6, p. 26              | Wireframe and clay provide alternate readings of the manuscript. Studio also offers mesh X-ray and normals; these do not infer missing geometry.                                                                                                                             |
| Part II §7–8, pp. 27–28        | Clipping and model-local tape persist at their respective steps. The sample tape connects two locations from the public 3D scene, not a known physical span. Clipping is single-plane, uncapped and mesh-only.                                                               |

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
