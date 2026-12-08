# Rich published edition for the Studio

## Selected: Codex Cospi, publication 14 / edition 1

- Studio sample ID: `pure3d-codex-cospi-14-1`.
- Public record: `6uo0xp24uoruesr`.
- Edition: <https://pure3d.eu/editions/6uo0xp24uoruesr>.
- Source SVX: <https://api.pure3d.eu/assets/project/14/edition/1/scene.svx.json>.
- Original model: <https://api.pure3d.eu/assets/project/14/edition/1/CodiceCospi.glb>.
- Creators: **Alice Bordignon and Davide Domenici**. Public rights holder:
  **University of Bologna**. The public edition states **“CC BY: Attribution
  required.”**, without specifying a version. The GLB asset copyright is
  **“Alice Bordignon - UNIBO FICLIT”**. Retain the publication link and original
  credits; do not infer a licence version, publication date or endorsement.
- The SVX document's Smithsonian generator copyright is not the model/content
  reuse licence. No dates occur in its `asset` metadata.
- Everything remains remotely hosted; no model, article or audio is redistributed.

The sample supplies `edition: { root, document, collection: 14, edition: 1 }`.
`edition.root` is the canonical absolute public HTTPS source above, never a local
proxy or a relative URL. The separate model `resolve()` path calls
`getEditionRoot(14, 1)`, so the existing configured asset base and development proxy
remain in effect for the secure model resolver. It selects model 0 rather than an arbitrary filename.
It returns the **raw original GLB**, not a transformed or re-exported scene.
The importer owns mapping original content and reporting representation limits.

Canonical SVX GET returned HTTP 200 with
`Access-Control-Allow-Origin: https://pure3d.eu` when requested from that origin.
The same request with Origin `http://127.0.0.1:60020` returned no CORS header.
Keep provenance and trusted-source validation canonical; a development importer
may need the existing safe asset proxy as a separate transport concern. Do not
relabel a local proxy as the source root or relax source validation to make it work.

## Actual content and manageable assets

Read-only inspection on **3 December 2026** found:

- **39 distinct annotations**, with EN and IT titles; 37 reference articles and
  38 reference saved views. Some individual translated text fields are absent,
  so language fallback must be explicit rather than invented translation.
- **18 distinct article records**, each with EN and IT URIs: **36 HTML files**.
  All 36 article HEAD requests returned HTTP 200; their declared total size is
  **109,922 bytes**. The EN/IT introduction bodies were also read successfully.
- **4 authored tours / 77 steps**: Introduction (3), History of the manuscript
  (18), Contents (36), Materials (20), all with EN/IT titles.
- **126 snapshot states**, including matching IDs for every authored tour step.
  Extra states also support annotation views; they are not extra tour steps.
- **One model**, `CodiceCospi.glb`, Web3D High: **9,916,464 bytes** by HEAD and GLB
  header. Valid glTF 2, JSON chunk 6,012 bytes, no external URI dependencies,
  no GLB animation tracks. Only header/JSON prefixes were read, not the mesh payload.
- Four enabled directional lights and a disabled environment light; exposure 1,
  gamma 2, tone mapping disabled, orbit navigation, default language EN.
- Real audio embedded in the introduction articles:
  `articles/0_introduction_en.mp3` (**884,205 bytes**) and
  `articles/0_introduzione_it.mp3` (**836,205 bytes**), both HEAD HTTP 200.
  Resolve their relative `src` against the **article URL**, not the edition root;
  root-level versions returned HTTP 403. Other linked media were not exhaustively
  fetched or counted.

The importer acceptance inspection additionally reported successful GETs of **all
36 EN/IT HTML bodies**, **109,922 bytes total**, containing **35 audio elements
and 0 track elements**. Preserve each audio element's direct association with its
source article and language. This does not establish that no separately published
transcripts exist. No explicit transcript association was identified for the
imported audio; adjacent article prose must not be presented as a transcript or
fabricated native stop narration. The published-import panel offers separately
labelled original-source playback, with canonical article/audio links and
development transport mapping only on the playback URL.

## Placement and camera mapping evidence

The selected scene is `scenes[0]`, its roots are nodes `[0, 1, 7]`, and setup 0 is
active. Node 7 references model 0 and meta 0, with **no node-level translation,
quaternion or scale**. This does **not** make the complete model pose identity:
live `models[0]` also contains
**`translation: [0.311089, -0.0391872, -0.0008348]` metres**.
Its exact keys are `units`, `translation`, `boundingBox`, `derivatives` and
`annotations`: **model-level rotation and scale are absent**. Scene and model
units are both metres, so the unit conversion factor is 1. GLB node 0 has no
transform, but the authored SVX annotation positions are **not raw GLB points**.

Voyager `CVModel2.fromData` reads the model-level translation/rotation in addition
to the scene-node hierarchy; `updateMatrixFromProps` applies the model pose and
updates annotations. The importer must invert both levels. For this edition,
with an identity scene node and no model rotation or extra scale, raw-GLB anchor
coordinates are **`pRaw = pAuthored - [0.311089, -0.0391872, -0.0008348]`**.
For example, annotation `SQbEHgXCufan` changes from
`[-1.3356237, -0.0633921, 0.0409498]` to
`[-1.6467127, -0.0242049, 0.0417846]`.
After reconstructing a camera position and target in authored scene coordinates,
subtract the same translation from both to obtain the raw-GLB frame.

The existing importer owns this conversion. The geometry resolver deliberately
returns the untouched raw GLB: do not add another transform there, apply a generic
splat upright rotation, or recenter the mesh independently of its content.

Source model bounds:
`min [-1.7081903, -0.028363, -0.0918465]`,
`max [1.7530096, 0.0595102, 0.093545]`.
It is a long, thin manuscript: avoid a generic side-on opening camera.

Static camera node 0 has:

- Position `[0.1965949, 1.2735915, 1.1817131]`.
- Quaternion `[-0.4114875, -0.0137151, -0.006193, 0.9112912]`.
- Perspective `yfov: 52`, near `0.0069346`, far `6.9345501`, automatic clipping.

The authored default navigation instead stores orbit
`[-70.5857946, -0.7094998, 0]` and offset `[0, 0, 1.726074]`.
Snapshot target indices **8 / 9** hold orbit / offset. Read the actual target
paths, not hardcoded positions, when importing general scenes; null values and
partial snapshots require the original state semantics.

In the checked Voyager source, `CameraController.ts:240–249` passes radians to
`threeMath.composeOrbitMatrix`; `libs/ff-three/source/math.ts:40–85` composes
`position = R * offset`. For the orbit controller a target can be derived as
`position - R.columnZ * offset.z`; offset is not a world-space target vector.
Source `setup.units` says `cm` while these camera/navigation values use the
scene's metre coordinate space: do not multiply all setup numbers by 0.01 merely
because of that display-unit label.

The native tour camera cannot represent every source FOV, roll, clipping,
navigation limit or viewer feature. Preserve raw provenance and report coverage
limitations rather than claiming exact Voyager parity. The authored tour IDs,
article IDs, annotation IDs and languages should remain traceable.

## Compressed geometry decoder

The GLB declares `KHR_draco_mesh_compression` as required, on five primitives;
it also uses `KHR_materials_specular` and `KHR_materials_ior`. PlayCanvas 2.24.1's
unconfigured decoder falls back to relative `draco.wasm.js` / `draco.wasm.wasm`
URLs, which are not bundled application routes.

Both native authoring engines configure the supported `dracoInitialize` API
before loading assets, with lazy worker initialisation. They reuse the existing
matching wrapper/WASM pair in `static/voyager/0.59.0/js/draco/`, using
`getVoyagerResourceRoot(DEFAULT_VOYAGER_VERSION)` so the deployment base prefix
is retained. No decoder files are copied, no unpinned remote JavaScript is loaded,
and no source model is altered. Draco is Google's open-source codec under
[Apache 2.0](https://github.com/google/draco/blob/master/LICENSE); the existing
Voyager distribution retains its Apache licence at
`static/voyager/0.59.0/LICENSE.md`.

Local static asset inspection returned HTTP 200 without redirects:

- `http://127.0.0.1:60020/voyager/0.59.0/js/draco/draco_wasm_wrapper.js`:
  `text/javascript`, 58,301 bytes.
- `http://127.0.0.1:60020/voyager/0.59.0/js/draco/draco_decoder.wasm`:
  `application/wasm`, 285,747 bytes, magic `00 61 73 6d 01 00 00 00`.

Both served payloads matched the repository files by SHA-256. These are asset
content checks, not a claim that the full decoder/rendering journey was exercised.
Reload a page with a previously failed decoder queue before visual recapture.

The separate MapLibre inspector in `geo-map-model.ts` uses Three.js `GLTFLoader`
with Meshopt but no `DRACOLoader`; its Draco-compressed model rendition remains a
separate limitation. This fix covers the native authoring and native world-map
PlayCanvas engines, not that Three.js inspector.

## Bounded selection method and ranking

The anonymous official public API was queried with `isPublished = true`, expanded
collection publication coordinates and selected metadata fields. Its 68 published
records yielded 67 unique publication coordinates. Public SVX inspection used at
most **two concurrent GETs**, a **1 MiB per-scene read cap**, and 15-second request
timeouts. **66 scenes** were parsed, totalling **7,033,163 JSON bytes**. Publication
24/1 exceeded the cap and was not ranked; this is not a claim of exhaustive
content-quality ranking across that excluded edition.

Candidates were shortlisted by annotations, articles, tours/steps, languages and
scene features, then prioritised for a complete but manageable native experience.
Article IDs and file URIs were deduplicated: 1/1 contains 70 article appearances
across metadata entries but only 35 distinct article IDs/files.

| Candidate                               | Annotations |          Distinct articles | Tours / steps | Languages  | Models | Suitability                                                                                    |
| --------------------------------------- | ----------: | -------------------------: | ------------: | ---------- | -----: | ---------------------------------------------------------------------------------------------- |
| **14/1 Codex Cospi**                    |      **39** | **18 / 36 language files** |    **4 / 77** | **EN, IT** |  **1** | Selected: bilingual content, audio, most steps in this shortlist, self-contained 9.9 MB model  |
| 1/1 Battle at 25 Northumberland Road    |          12 |                         35 |        4 / 53 | EN         |      1 | Strong alternative, 19.1 MB GLB; model metres vs scene millimetres; public rights all reserved |
| 7/3 A 4D walk around the block          |          35 |                         50 |        5 / 61 | EN         |     30 | Rich chronology; importing only the first GLB would omit much of its scene                     |
| 18/1 Pieter De Graeff's private library |          48 |                         36 |        4 / 72 | EN         |     72 | Rich environment; requires many placed models and derivatives                                  |
| 3/2 Maastricht 333 CE                   |          68 |                         42 |        3 / 43 | EN         |     34 | Rich annotations; many reconstruction layers and model visibility states                       |

This ranks **delivery suitability**, not scholarly quality. Selection is based
on the actual content graph, multilingual breadth and asset footprint, not title
or largest mesh. No authentication, private/admin API, production writes, full model
downloads, application tests, build or rendering checks were used. Registration
does not itself establish that the separate Studio importer renders every feature.
