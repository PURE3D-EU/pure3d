# Objects in the light

Open [Studio home](http://127.0.0.1:60020/studio) on the local demo machine. Choose
[Open showcase](http://127.0.0.1:60020/studio?demo=opening) for a fresh tour, or jump straight
to a chapter. The eleven steps contain 85 seconds of playback. Allow extra time for discussion,
map interaction and loading. **Editions & drafts** reopens the existing browser workspace.

## Rehearse the presentation

1. Open the showcase in Chrome with a network connection. Allow the models to load before
   choosing **Play tour**. Choose **Enable audio** once in the reader, preferably with headphones.
   Captions work with sound off. **Focus stage** hides the editing panels. **Esc** restores them.
2. **Next** resumes playback at a pause. **All tour steps** jumps to a chapter without playing
   the transition. Use **Restore tour view** after exploring an object.
3. At Maastricht, explicitly choose **Open 3D map**. The map uses online OpenStreetMap tiles.
   Choose **Frame model** to recentre or **Object** to close the map. **Next** works even if
   the tiles fail. No other step requires the map.
4. For a live edit, choose **Tour → Step**. Try **Timing** to change the advance mode,
   **Models** to override visibility, **Map** to change the placement, **Render** for shading
   or **Inspect** for materials and measurement. **Undo** restores a change. Switching workspace
   pauses playback and mutes audio. Enable it again in the reader.

| Chapter                                                              | Time | What to show                                                                                                                                  |
| -------------------------------------------------------------------- | ---: | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [Codex Cospi](http://127.0.0.1:60020/studio?demo=opening)            |  0 s | Play the opening camera movement.                                                                                                             |
| [Look closer](http://127.0.0.1:60020/studio?demo=fold)               |  7 s | Open the fold annotation and its article.                                                                                                     |
| [The Baby Doll](http://127.0.0.1:60020/studio?demo=doll)             | 17 s | Compare the rotation of the model with the movement of the camera.                                                                            |
| [Behind the lens](http://127.0.0.1:60020/studio?demo=lens)           | 28 s | Read the object credit and explore the lens.                                                                                                  |
| [A table of evidence](http://127.0.0.1:60020/studio?demo=comparison) | 40 s | Three models share an illustrative scale. The camera has a clay material override.                                                            |
| [Ancient Pillar](http://127.0.0.1:60020/studio?demo=pillar)          | 49 s | Orbit a native Gaussian splat and look at the edges of the photograph-based capture.                                                          |
| [Place in Maastricht](http://127.0.0.1:60020/studio?demo=map)        | 54 s | Pitch the map or switch to north up. The pillar’s position, orientation and scale are illustrative.                                           |
| [Dublin in sunlight](http://127.0.0.1:60020/studio?demo=dublin)      | 56 s | Press **Next** for 15 seconds of light and shadow from 08:00 to 23:00 UTC. Edit the study in **Scene setup → Environment → Sun → Sun study**. |
| [Dublin after dark](http://127.0.0.1:60020/studio?demo=night)        | 71 s | The tour pauses on the street. Orbit to explore. **Previous** returns to morning. **Next** moves on to Clockwork.                             |
| [Clockwork and sound](http://127.0.0.1:60020/studio?demo=motion)     | 73 s | Enable audio and press **Next**. The embedded GLB clip turns the arms. Orbit the instrument to hear two positional chimes.                    |
| [Another look](http://127.0.0.1:60020/studio?demo=quiet)             | 83 s | Return to the manuscript. Try a new closing camera key in **Tour**.                                                                           |

## Sources and interpretation

- [Codex Cospi](https://pure3d.eu/editions/6uo0xp24uoruesr) by Alice Bordignon and Davide
  Domenici, University of Bologna. The public record states CC BY, version unspecified.
- [The Baby Doll](https://pure3d.eu/editions/aa7hn45juj3wtng) by Nina Steuermann and Lena
  Reichel. The original publication terms apply.
- [Antique Camera](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/AntiqueCamera)
  by Maximillan Kamps for Everything, © 2018 UX3D. The geometry is CC0 1.0. The UX3D mark
  has separate terms. The home image shows the rendered camera. This guest reference makes
  no claim about how the other objects were digitised.
- [Ancient Pillar](https://superspl.at/scene/623a62c9) by Kirill Mitsurov (don_siamese),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original capture streams
  from SuperSplat with a display rotation and a new camera path. The MapLibre view uses a
  pitched flat basemap with [OpenStreetMap](https://www.openstreetmap.org/copyright)
  attribution. It has no terrain, building occlusion or surveyed registration.
- [The Battle at 25 Northumberland Road](https://pure3d.eu/editions/9jg8xfo1rdqesyz) by
  Susan Schreibman, Kelly Gillikin Schoueri, John Kaulakis, Luca Moine and Sandra Martinez
  Bohme. All rights reserved. The sun study uses an approximate location and model north
  on [26 April 1916](https://ojs.gold.ac.uk/index.php/bjmh/article/view/769).
  It illustrates the effect of time on light. The alignment and weather are unverified.
- The clockwork orrery and synthesised chimes were made for this demonstration. Their
  proportions, orbital periods and sound design are illustrative.

## Local and public versions

The wider Dublin scene is a private local rehearsal copy. It combines the environment,
Clanwilliam House, neighbouring buildings, Roberts and Bolands. The copy keeps the scene
geometry, reduces texture resolution and treats materials without a metalness value as
non-metallic for the Studio lighting. Source files are unchanged.

On the loopback Vite development server only, Studio checks for a locally provisioned
`data/studio-rehearsal/dublin.glb`. Neither this file nor its preparation materials belong in
Git or the static build. With no rehearsal file, the showcase uses the smaller published
house and street map. [Open that version explicitly](http://127.0.0.1:60020/studio?demo=dublin&street=public)
when preparing a portable example. The local rehearsal depends on the original machine.

**Save draft** keeps the document in this browser. Exported JSON contains model references,
not their binaries. Private preview references need the same development setup. The original
Voyager publication stays unchanged. Publishing a Studio version requires a separate editorial
decision. The Codex training exercise is still available under **Tutorial**.
