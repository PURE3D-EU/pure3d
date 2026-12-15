# Work on a copy in PURE3D Studio

Studio edits a native scene and tour document. It does not update the Voyager SVX, replace
model files, submit work for review or publish an edition.

## Open a source

- **Public example:** open `/3d-lab/authoring`, then **Open edition** or **File → Open
  published Voyager SVX**. Choose a credited example or paste a public PURE3D scene address.
  The initial **Objects in the light** showcase is a separate local composition, not the
  publication. A saved standalone browser draft can reopen instead.
- **Your edition:** sign in and choose **Edit in PURE3D Studio** where offered for the
  edition. Studio checks the account, role and workflow state before opening the source.
  Published editions open as private copies. A sandbox requires its owner and draft status.
  Public viewing or a review assignment alone does not grant editing access. Opening Studio
  starts from the edition, not a previous browser draft or platform revision.

## Try the three published examples

Choose an example, then use **Tours and lists** to move beyond its introduction. Hide the
reading card to see the annotated mesh; **Show story and articles** brings it back.

- **Codex Cospi** → **Contents** → step 16, **The Water Goddess**. The manuscript and
  marker 6 appeared on the 36-step timeline.
- **The Battle at 25 Northumberland Road** → **2 - The Battle of 25 Northumberland Road**
  → step 9, **Malone's Window**. The building, map, window and Grace's Position markers
  appeared on the 16-step timeline.
- **[The Baby Doll](https://pure3d.eu/editions/aa7hn45juj3wtng)** → **History of Dolls**.
  The original model rendered with five markers on the four-step timeline. Select step 2
  and choose **Preview step** to open **Cultural and Traditional Meaning** in the reader.
  The edition credits Nina Steuermann and Lena Reichel and lists Maastricht University as
  rights holder (CC BY, version unspecified). Its four image catalogue entries are not
  imported as library attachments.

These are observations from the public desktop preview, not a check of every step, device
or protected edition. The original publication terms still apply.

Open **Import report** to compare the active source scene with what Studio imported. Counts
describe the initial projection, not later edits or successful rendering. Check **Current
model files** separately. See [SVX coverage and limits](studio-svx-coverage.md).

### Why two models show “Reduced texture preview”

Neither source offers a smaller Web3D model. Codex's six JPEGs would require 336 MiB
decoded, above Studio's 256 MiB budget. Studio reduces five 4096 × 4096 colour maps to
2048 × 2048 and keeps the normal map. The Battle map's 9915 × 5250 JPEG exceeds the
8192-pixel edge limit. Only that image is reduced, to 2479 × 1313.

Both edition loaders use `authoring/studio-viewing-copy.ts` for these exact SHA-256
fingerprints. The browser resizes one JPEG at a time, then Studio validates the viewing
copy with its ordinary GLB limits. Resampling and JPEG encoding can change fine detail
and colour. Consult the original for close study. Geometry, calibration, source references
and annotation anchors are unchanged. The viewing copy is not saved or exported.

Changed files use normal validation, not a filename exception. A tour can still open
without a mesh if the source changes, the download fails or the browser lacks the bitmap
resizing or canvas encoding support. Retry a temporary download failure; otherwise open
the original edition in Voyager.

## Edit and read

1. **Tour** opens the selected list. Voyager tours, Studio tours and generated reading
   indexes are distinct. **Language** switches between available copies of the same source
   list, retaining the corresponding source step when possible. Changes do not propagate
   across languages or lists. Choose **Create tour** for an independent tour.
2. Select a step in the outline or in **Blocks** below the stage. Each column shows
   the scene at a step. A clock marks a value sampled from the timeline. Expand a track and select a
   populated cell to inspect its available fields. Scene settings are separate from step
   overrides. Use **Step** for camera, transition and inspection settings; use **Story**
   for articles, annotations and media. Apply pending Story edits before saving or exporting.
3. Switch between **Blocks** and **Timeline** without changing the selected step or playhead.
   In **Timeline**, use **Main sequence** for timed tracks, or a step's **Local** clock for linked clips.
   The transition total excludes manual pauses. **Preview step** opens **Read tour** at
   the selected manual step. **Read tour** lets a reader move between
   steps; a manual stop waits for navigation, even after its transition or clips finish.
   A timed wait pauses the main sequence until the reader continues.
4. Undo and redo include list changes. Opening a different document or revision clears
   that history. Save or export work you want to keep before replacing it.

## Save or recover

- **Edition workspace:** **Platform drafts** or **Ctrl/⌘ S** opens private history for this
  account and edition. Choose **Save to platform…** and confirm to append a revision.
  **Open copy…** restores a revision for editing without deleting newer revisions. Save
  again to make it the latest. If another window saved first, keep your work, check history
  and decide which copy to use. Studio does not merge changes.
- **Browser fallback:** if revision storage is unavailable but access is still authorised,
  choose **File → Save in this browser** explicitly. Use **File → Reopen browser draft**
  to resume. **File → Open original edition scene** returns to the source as loaded at
  workspace entry. Neither operation changes platform history. Avoid private drafts on
  shared devices.
- **Standalone Studio:** **Save draft** or **Ctrl/⌘ S** saves one browser draft, not a
  platform revision. **File → Export scene JSON** keeps a separate native copy. JSON is
  not a model or media backup. Relink local files and retain access to source assets.
  Protected JSON still requires the matching authorised edition workspace.

Platform storage requires separate backend activation. See [private Studio revisions](studio-platform-drafts.md)
for permissions, limits, conflicts and deployment requirements.

## Extend the workspace

Paths below are relative to `src/lib/components/playcanvas/sequence/`.

- `workspace/readings.ts` groups and swaps native lists. Match translations by source tour
  index and step origin, not a local step ID. Keep stage reset, selection, pending edits
  and undo in `SceneSequenceStudio.svelte`.
- Add credited public references in `import-report/examples.ts`. `workspace/PublishedSceneDialog.svelte`
  passes both examples and pasted addresses through the same public importer. Protected
  sources use `../edition-studio.ts` and its authorised asset registry instead. Keep report
  data session-only and separate from file resolution.
- Add snapshot adapters in `snapshot-tracks/` and register them in its `index.ts`. Render
  fields in `snapshot-timeline/` through `TimelineEditor.svelte`. Route validated document
  changes through the shell's `change` callback; do not generate timed keys for manual waits.
- `platform-drafts/` owns capability checks, history and confirmation. Reuse the scoped
  archive parser and serializer in `studio-document.ts`. Only mark the exact saved snapshot
  clean, and never fall back to writing the edition or silently saving on the device.
