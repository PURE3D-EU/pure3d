# Standalone PURE3D Studio

Open **`/studio`** to choose a [demonstration](studio-partner-showcase.md) or start a local project.
Choose **New or open local project** for the editor (**`/studio?editor=local`**).
The read-only PlayCanvas viewer is at **`/studio/viewer`**.
On the standard local frontend these are `http://localhost:60020/studio` and
`http://localhost:60020/studio/viewer`. For a subdirectory deployment, add the site base path.
These are routes in the web application, not packaged applications or an offline distribution.
Use HTTPS or localhost for browser file fingerprinting, and a browser with WebGL support.

Neither local file workspace needs a sign-in, a PocketBase record, an edition asset host or a Voyager runtime.
Both start with an empty stage. The **Files**
dialog links to the other interface in a new tab; it does not transfer files or live state.

## Create, save and reopen

1. In the editor, drop a self-contained `.glb` (up to 100 MiB) onto the stage or choose
   **Open files → New project from GLB**. Studio refuses files with external resource
   references or unsupported content.
   **Add model** can add more local GLBs or supported Gaussian PLY files to the current scene.
2. Arrange models in **Scene setup**. Choose **Use as starting view** to save the camera.
   Choose **Start tour** or **Tour**, frame the view and choose **Create step from stage**.
   The first manual step opens **Blocks**. Switch to **Timeline** to work in seconds.
   In **Blocks**, select a column to edit a step or
   **Edit local clips** to add a cue on that step’s clock. In **Story → New article**, choose
   **Apply and open at this step** to link the article when the step has no article yet.
   **Read tour** previews the project without leaving the editor.
3. **Save JSON** (`Ctrl+S` or `⌘S`) downloads a JSON file named after the current scene or tour.
   If the title has no usable filename characters, Studio uses `pure3d-scene-sequence.json`.
   Check that the download completed. This native Studio archive is the editable project.
   Keep the original models and library media alongside it. The download does not contain
   those bytes, grant access to them or publish anything.
4. In either interface drop the saved JSON onto the stage or choose **Files → Open Studio JSON**.
   Reconnect each missing model and media file in the current list.
   Choose byte-identical originals: a matching name is not
   enough. Repeated references reuse the selected file in this tab. Changing reading lists
   can reveal more files to reconnect.
5. In the viewer, choose a tour or list if present. Select a step or use **Previous** and
   **Next**. Timed content has playback controls; manual stops need not have a duration.
   Orbit and frame the stage without changing the saved scene. The viewer can also open a GLB
   directly. It has no editing, draft, history or export actions. At an untimed step with a
   soundtrack but no local clips, **Enable audio** reveals a separate player. Playing it does
   not advance the tour.

Choose **Focus stage** in the stage toolbar to hide the surrounding panels without leaving
the page. **Exit focus** or `Esc` brings them back. Close an open dialogue or cancel a pick
first. The editor keeps your tools, selection and unfinished work. Tour views keep their
16:9 frame; turn a narrow screen sideways for a larger view. **Previous** and **Next**
remain available in focus for multi-step tours.

In the editor, use the magnifying glass or `Ctrl+K` (`⌘K` on Mac) outside text fields to search
available commands and step titles or numbers. Use `#2` to match only the second step. You can
add part of its title, then use the arrow keys and Enter. Escape closes the menu.
**Review edits** returns to unfinished
soundtracks, timeline placements or library edits. Apply or discard them before saving, changing
workspace or using Undo. A file dropped onto the stage opens a project rather than adding a model;
choose **Cancel** at the replacement prompt to keep unsaved work.

There is no project autosave. Replacing an edited project asks for confirmation, and leaving
with unsaved changes requests a navigation warning. Browsers can suppress unload prompts.
Panel-size preferences may persist. File registrations last only for this workspace, including
files checked during selection. Limits are 2 MB per Studio JSON file, 250 MiB of local models
per session and 64 MiB per library media file (192 MiB total). Save before reloading to release
the session. Use the original workspace for protected copies, published SVX, catalogue assets,
edition media or Voyager HDR maps. The native reader can still open authored external links
or request remote recordings and story images on user action. Do not put credentials in content.

## IIIF exchange

**Files → Open IIIF manifest** accepts local JSON up to 1 MB in both interfaces. Review the
title, labels, metadata, model addresses and warnings. Select a local GLB for each distinct
model address, then choose **Open local scene**. Studio inspects and fingerprints each file;
it cannot establish that the bytes match the source address. It does not retrieve the manifest's
context, models or other resources. Keep the original manifest for details not carried over.

In the editor, **Files → Export IIIF manifest** requires a public manifest ID and a public
HTTPS `.glb` URL for each eligible model. These must be supplied explicitly, without credentials,
queries or fragments. Choose **Review manifest**, check the warnings, labels (which may include
filenames), rights and JSON, then **Download manifest**. Nothing is hosted or uploaded for you.
Only the active static baseline is exchanged, not tours, articles or a full Studio project.
This is a limited **IIIF Presentation 4.0.0-draft** profile. See [Studio and IIIF](studio-iiif.md).

## Implementation boundary

- `src/hooks.client.ts` and `src/routes/+layout.svelte` separate direct standalone launches
  from the normal session guard and `PlatformShell.svelte`. `src/routes/studio/` selects the
  editor or viewer mode of `src/lib/components/playcanvas/sequence/SceneSequenceStudio.svelte`.
- `sequence/workspace/StandaloneFiles.svelte` and `local-project.ts` use the native
  `studio-document.ts` archive and restrict all readings to local projects. `registerFile`
  uses `authoring/studio-assets.ts`; `LocalMediaLinks.svelte` uses `library/tour-media.ts`.
  The shared `SceneStage.svelte` and `stage-engine.ts` render both modes. The lazy Draco decoder
  uses assets from the installed Three.js package.
- `sequence/workspace/IiifImport.svelte` and `IiifExport.svelte` call `sequence/iiif/index.ts`.
  These actions are not offered in 3D Lab, edition workflows or the published viewer.
