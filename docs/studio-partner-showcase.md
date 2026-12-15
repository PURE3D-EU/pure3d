# Objects in the light

Open [Studio home](http://127.0.0.1:60020/studio) on the local demo machine. Choose
[Open showcase](http://127.0.0.1:60020/studio?demo=opening) for a fresh tour, or jump straight
to a chapter. The fourteen steps contain 102 seconds of playback. Allow extra time for discussion,
map interaction and loading. **Editions & drafts** reopens the existing browser workspace.

## Rehearse the presentation

1. Open the showcase in Chrome with a network connection. Allow the models to load before
   choosing **Play tour**. Choose **Enable audio** once in the reader, preferably with headphones.
   Captions work with sound off. The three layout buttons beside **Focus stage** in **Tour**
   switch the outline, timeline and inspector independently. Playback moves under the stage
   when you hide the timeline. **Focus stage** temporarily hides all panels. **Esc** returns
   to your chosen layout.
2. **Next** resumes playback at a pause. **All tour steps** jumps to a chapter without playing
   the transition. Use **Restore tour view** after exploring an object.
3. At Maastricht, explicitly choose **Open 3D map**. The map uses online OpenStreetMap tiles.
   Choose **Frame model** to recentre or **Close map** to return to the pillar. **Next** works
   even if the tiles fail. The online map is optional throughout the tour.
4. For a live edit, choose **Tour → Step**. Try **Timing** to change the advance mode,
   **Models** to override visibility, **Map** to change the placement, **Render** for shading
   or **Inspect** for materials and measurement. **Undo** restores a change. Switching workspace
   pauses playback and mutes audio. Enable it again in the reader.

**Blocks** shows one column per step. A clock marks values sampled from the timeline at
that step. **Timeline** places camera keys, stories, audio and animation on a ruler in seconds.
Switch views in the bottom toolbar without moving the playhead. Timed tours start in Timeline.
Tours with manual steps start in Blocks. In Timeline, **Main sequence** and the individual
manual steps select which clock to edit.

**Read tour** is Studio’s rehearsal view. The right panel controls navigation, sound and captions.
Use the panel button to hide it and move playback below the stage. The standalone Viewer
has reader controls without the editing workspaces. Public editions stay in Voyager until
editorial approval of a specific Studio version.

| Chapter                                                              |   Time | What to show                                                                                                               |
| -------------------------------------------------------------------- | -----: | -------------------------------------------------------------------------------------------------------------------------- |
| [Codex Cospi](http://127.0.0.1:60020/studio?demo=opening)            |    0 s | Play the opening camera movement.                                                                                          |
| [Read the grid](http://127.0.0.1:60020/studio?demo=fold)             |    7 s | Trace one row of painted signs, then choose Next.                                                                          |
| [Across the folds](http://127.0.0.1:60020/studio?demo=paint)         | 10.8 s | Compare the larger figures on a second page.                                                                               |
| [The Baby Doll](http://127.0.0.1:60020/studio?demo=doll)             |   17 s | Compare the rotation of the model with the movement of the camera.                                                         |
| [Behind the lens](http://127.0.0.1:60020/studio?demo=lens)           |   28 s | Read the object credit and explore the lens.                                                                               |
| [A table of evidence](http://127.0.0.1:60020/studio?demo=comparison) |   40 s | Three models share an illustrative scale. The camera has a clay material override.                                         |
| [Ancient Pillar](http://127.0.0.1:60020/studio?demo=pillar)          |   49 s | Orbit a native Gaussian splat and look at the edges of the photograph-based capture.                                       |
| [Place in Maastricht](http://127.0.0.1:60020/studio?demo=map)        |   54 s | Pitch the map or switch to north up. The pillar’s position, orientation and scale are illustrative.                        |
| [Dublin from above](http://127.0.0.1:60020/studio?demo=dublin)       |   56 s | Press **Next** to fly from the satellite view to the street.                                                               |
| [Crossing the bridge](http://127.0.0.1:60020/studio?demo=walk)       |   63 s | Watch five walkers in the local street scene. The public version visits the house façade.                                  |
| [Dublin in sunlight](http://127.0.0.1:60020/studio?demo=sunlight)    |   73 s | Follow the on-screen clock through 15 seconds of light and shadow from 08:00 to 23:00 UTC.                                 |
| [Dublin after dark](http://127.0.0.1:60020/studio?demo=night)        |   88 s | The tour pauses on the street. Orbit to explore. **Previous** returns to morning. **Next** moves on to Clockwork.          |
| [Clockwork and sound](http://127.0.0.1:60020/studio?demo=motion)     |   90 s | Enable audio and press **Next**. The embedded GLB clip turns the arms. Orbit the instrument to hear two positional chimes. |
| [Another look](http://127.0.0.1:60020/studio?demo=quiet)             |  100 s | Return to the manuscript. Try a new closing camera key in **Tour**.                                                        |

## Dublin demonstration

1. Start at [Dublin from above](http://127.0.0.1:60020/studio?demo=dublin). Press **Next** once.
   The satellite view resolves into aerial photographs over the Grand Canal, then fades
   into the 3D street before the bridge crossing. Both photo layers load locally and
   share the street camera. Reduced motion replaces the descent with a cut.
2. The five soldiers are fictional. Their clothing, paths and timing illustrate a possible
   interpretation. Scrub to 68 seconds in **Timeline** to inspect the animated group.
   The 10-second GLB clip follows the tour clock. Each walker uses a separate recording
   with stride, gestures and foot contact adjusted for the slope of the bridge.
3. At 73 seconds the clock advances one solar hour per second. Watch the moving shadows.
   **Dublin after dark** waits at 23:00 UTC. Drag the clock between 00:00 and 23:59 UTC
   to pause and preview the light from the current camera. The playhead, step and draft
   stay in place. **Restore tour lighting** or resume playback to return to the authored
   light. **Previous** returns to the morning.
   Adjust **Shadow strength** in **Scene setup → Sun → Sun study**.
4. **3D map** opens a separate interactive map at the overview, sunlight and night stops.
   Choose **Open 3D map** to connect to the selected provider. Switch between **Aerial**
   and **Streets** without changing the model or camera. Scroll to zoom. Drag to pan.
   Ctrl-drag to tilt. **Aerial** is the Dublin default. The city beyond the local
   photographs uses lower-resolution satellite imagery.
   **North up / top** shows the street plan. Fade **Model** towards 0% to see modern
   Dublin underneath. **Centre view** restores the starting view. **Full extent** shows
   the surrounding area. Close the map to return to the same point in the tour.

The map uses the original model origin and a uniform horizontal fit. Three model bridge centres
were matched to modern [OpenStreetMap](https://www.openstreetmap.org/copyright) crossings
using least squares in local east and south metres. The three anchors are
[McKenny’s Bridge](https://www.openstreetmap.org/way/63844804),
[Huband Bridge](https://www.openstreetmap.org/way/72097728) and
[Grand Canal Street](https://www.openstreetmap.org/way/4934597). Their fitted residuals are
under one metre. They lie along the canal, so this gives no independent accuracy guarantee
for houses or the rest of the 1916 street plan. The smaller published model uses its shared
interior wall geometry to recover its own origin and heading. Both use about 1.084 metres per
model unit. In map view, the original ground mesh masks buried foundations while leaving the map visible. Ground elevations, weather and
historical boundaries remain approximate.

## Sources and interpretation

- [Aerial Laser and Photogrammetry Survey of Dublin City, 2015](https://doi.org/10.17609/N8MQ0N),
  Debra F. Laefer, Saleh Abuwarda, Anh-Vu Vo, Linh Truong-Hong and Hamid Gharibi,
  NYU, published 2017, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The local [aerial mosaic](/static/studio-media/dublin-aerial.webp) combines six RGB frames
  from 26 March 2015 (125677, 125686, 125956, 125964, 126224 and 126235). The photographs
  were projected onto a flat ground plane, aligned using modern road and canal crossings,
  resampled to 0.22 metres per pixel and feathered at the edges. This is an approximate
  visual comparison. Building height, perspective and stitched edges introduce displacement.
  The pixel spacing does not establish positional accuracy.
- Satellite imagery from [EOxCloudless](https://cloudless.eox.at) by EOX IT Services GmbH,
  containing modified Copernicus Sentinel data 2016, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The flight mosaic combines Web Mercator tiles at zoom 13, columns 3952–3955, rows 2654–2656.
  The interactive map streams the same layer and enlarges imagery beyond zoom 14.
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
  [Local map data](/static/studio-media/dublin-map.json) extracted 15 December 2026 via
  Overpass and the OSM API. Paths are simplified and stored as alternating east and south
  metres relative to the bridge. The map shows modern geography.
- The soldiers’ faces and hands adapt the [MakeHuman base mesh](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj)
  and its adult morph targets, [CC0](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md).
  The [National Army Museum’s service dress reference](https://ww1.nam.ac.uk/videos/outbreak-uniform-1914/)
  informed the caps, khaki tunics and puttees. No particular individuals or units are identified.
- The [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) supplied walking
  sequences 07_01, 02_01, 07_03, 08_01 and 35_01. The data used in this project was obtained
  from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
  The resulting 30 Hz animation follows five predefined paths. It illustrates how a group
  could move through the scene and makes no claim to reconstruct specific movements.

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
