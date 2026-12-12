# Published Voyager SVX in PURE3D Studio

Studio opens an editable, native projection. Voyager remains the authoritative source; Studio
does not overwrite it. A Studio browser draft or JSON archive is not a Voyager/SVX export.

## Reading the import report

The report compares the loaded SVX with the Studio copy made from it, before subsequent edits.
It is rebuilt from the source on reconnection, not saved in Studio JSON. A reconnected source
may differ from the one used for an older draft. Without a readable SVX, the workspace shows
the loader notes rather than inventing a comparison.

- **Imported / source** compares active model nodes with Studio instances and declared tours
  and steps with their editable counterparts. The first imported language counts once per
  source tour index. Generated article and annotation indexes are not tours. Annotations and
  articles count distinct nonempty source IDs. A record can survive without a pin or article
  body. A language list does not guarantee every field has a translation.
- **Native Studio content** counts registered derivatives per instance, distinct model file
  references and library media handles. Several qualities can share a file; one audio record
  can have several language files. These counts do not verify downloads or playback.
- **Not imported or unsupported** and **Import notes** identify gaps including unavailable
  files, missing snapshot links and unsupported placement. Tour/step and target numbers start
  at one. Use the original edition to check missing material before sharing the copy.
- **Approximations** and **Retained metadata** distinguish rendering differences from saved
  information such as AR placement intent. **Unknown or unverified** flags snapshot targets
  outside the report vocabulary and samples unclassified keys on the document, active scene,
  setup, viewer, nodes, models and metadata. This is not exhaustive nested schema validation.
  A recognised field, a matched count or a clean import is not a fidelity score.

The public import dialog offers the real
[Codex Cospi edition](https://pure3d.eu/editions/6uo0xp24uoruesr)
([14/1 SVX](https://api.pure3d.eu/assets/project/14/edition/1/scene.svx.json)) by Alice Bordignon
and Davide Domenici, University of Bologna (CC BY, version unspecified), and
[The Battle at 25 Northumberland Road](https://pure3d.eu/editions/9jg8xfo1rdqesyz)
([1/1 SVX](https://api.pure3d.eu/assets/project/1/edition/1/scene.svx.json)) by Susan Schreibman,
Kelly Gillikin Schoueri, John Kaulakis, Luca Moine and Sandra Martinez Bohme (all rights reserved).
Both use the same validated public importer as a pasted address. They require access to the
remote publication. No example assets are bundled and there is no replacement scene on failure.
Access does not confer redistribution rights. Protected editions keep their own authorised loader.

## Evidence and scope

The public catalogue census on 8 December 2026 counted **67 published editions in 15 collections**. The public
inventory retrieved both declared scene references (134 requests, all HTTP 200 within the inventory
limit). Each pair contained the same document, so the census counts 67 edition documents, not 134.
This does not make the fields interchangeable: the current edition page uses the uploaded
`sceneDocument` when present, otherwise `settingsSceneFile` or `scene.svx.json`. Inventory is
read-only and is not end-to-end rendering or an audit of private drafts, every media file, or
Voyager versions not used by the catalogue. The census found 279 schema paths, including container,
array and locale paths. These are not 279 independent features. All default language settings
were EN; editorial maps include EN, DE, IT and NL. No article publication date was inferred from
filename, catalogue timestamps or model metadata; dated process notes occur in two editions and
two light configurations have an authored solar date/time. These are different kinds of dates.

## Observed static paths and native behaviour

Notation: `x[].{a,b}` covers the array, entry, and each named child. Locale maps include the
observed child keys EN, DE, IT and NL where present; an individual edition need not have all four.
Grouped paths include their intervening containers. **Native** describes the implemented
editor/reader/storage route, not a claim that every scene has been rendered. **Partial** means
that a mechanism exists but a named Voyager behaviour differs. **Source only** is not support.

| Observed paths | Existing → native Studio projection / dependency | Boundary or examples |
| --- | --- | --- |
| `asset.{type,version,generator,copyright}`; `scene`; `scenes[].{name,units,nodes,setup,meta}`; `nodes[].{name,children,meta,model,camera,light,translation,rotation,scale}` | Before: catalogue or edition model references, with synthetic placement in the edition entry. Now: stable bound active nodes, exact hierarchy and independent scene/model units flattened into editor instance pose/calibration; node/meta refs structural. Read-only SVX generator/version/copyright, not a reuse licence. | Source document, other scene selections, unbound files and root metadata aren't exported as Voyager JSON. Mirrored/sheared flat poses, ambiguous graphs and unavailable files are not guessed. Scene unit counts: mm 15, cm 42, m 10; model records: mm 1, cm 404, m 218. |
| `models[].{units,rotation,translation,visible,boundingBox.{min,max},tags,renderOrder,shadowSide}` | Before: uniform native scale, transform/visibility and bounds from loaded geometry. Now: model transforms resolved before node placement, explicit visibility, model tags, authored render-order overrides and source-root annotation points. | Native geometry supplies real bounds. Independent shadow-side culling cannot be reproduced without altering visible/pick culling in the native renderer. |
| `models[].material.{color,opacity,hiddenOpacity,roughness,metalness,occlusion,doubleSided}` | Native per-instance material and opacity editing and snapshot playback. A static material enables override; a recalled `override:false` restores intrinsic material. A tag-excluded otherwise visible model uses absolute `hiddenOpacity` only if override is active. | Ghosting is separate from explicit model visibility and intrinsic alpha. 138 `hiddenOpacity` values in 17 documents; material appearance varies across engines. |
| `models[].derivatives[].{usage,quality,assets[].{uri,type,mimeType,mapType}}`; `setups[].derivatives.enabled` | Native resolved edition model choices, quality fallback, actual GLB variants and vetted Zone rasters via runtime handles; additive JPEG and alpha texture overlays differ by source blend mode. | 693 Web3D derivative entries; 623 model records. Some qualities point to the same asset. Multi-part or external-resource models and runtime streaming budgets are not replicated. All 16 declared automatic derivative switches were false; 51 absent. One Zone image declaration, not a count of successfully drawn maps. No AR assets observed. |
| `cameras[].{type,autoNearFar,perspective.{yfov,znear,zfar},orthographic.{ymag,znear,zfar}}`; `setups[].navigation.{type,enabled,autoZoom,autoRotation,lightsFollowCamera,orbit.{orbit,offset,minOrbit,maxOrbit,minOffset,maxOffset}}` | Before: orbit position/aim projection for one untransformed model; native camera/FOV. Now: active scene frame, perspective and orthographic optics, orbit limits, initial fit and final orbit/node up axis including authored roll. | 66 perspective, 1 orthographic. Perspective SVX `yfov` is degrees (2–55 observed). Orthographic Orbit `offset.z` is full camera size; physical orbit distance is `maxOffset.z`. Auto orbit is setup-only and honours reduced motion; it cannot move an authored tour camera in the reader. Roll count was not confirmed; native interpolation is not Voyager's exact orbit trajectory. |
| `setups[].viewer.{shader,exposure,gamma,toneMapping}`; `setups[].background.{style,color0,color1}`; `setups[].grid.{visible,color}`; `setups[].floor.{visible,position,size,color,opacity,receiveShadow,autoSize}` | Native scene defaults and stop differences use stage shader/exposure/tone mapping/backdrop/grid/floor settings; geometry and camera use the same metre frame. | Codex 14/1 has radial background, hidden floor/grid, disabled tone mapping, stored gamma 2 and perspective 52° with auto clip. The deployed Voyager bundle stores custom gamma but does not apply the custom value; not an active rendering control in Studio. |
| `lights[].{type,color,intensity,enabled,shadowEnabled,shadowBlur,shadowIntensity,shadowResolution,shadowSize,point.{decay,distance},sun.{datetime,intensityFactor,latitude,longitude,timezone}}`; `setups[].environment.{index,visible,rotation}` | Native bounded directional/point lighting and camera-relative rigs. The two active suns (3/2, 1/2) use SunCalc with authored ISO instant, optional IANA timezone, lat/lon and intensity factor; do not multiply saved intensity again. Voyager 0.67 module 6389 supplies three packaged HDRs for native image-based lighting. | 244 directional, 17 environment, 2 sun, 2 point definitions. Native directional shadows cap at two 1024² maps: 57/67 rigs have one or two eligible lights, 8 none, 2 exceed the cap. Strength 50/60 clamps to 1 with a warning; point attenuation, off-origin solar offsets, shadow filters and exact photometry differ. Codex Key and Fill #1 are enabled. IBL is not a custom HDR upload or visible HDR backdrop. |
| `setups[].slicer.{axis,color,enabled,inverted,position}`; `setups[].tape.{enabled,startPosition,startDirection,endPosition,endDirection}`; `setups[].units` | Native inspection tools and validated scene/stop slicer/tape state; numeric snapshot state interpolates through the shared evaluator where representable. | Section colouring and automatic geometry extent/details differ. A measurement is in the resolved scene coordinates, not from assuming setup units equal model units (setup units cm 65, m 2). |
| `setups[].snapshots.{features,targets,states[].{id,curve,duration,threshold,values}}`; `setups[].tours[].{titles,leads,taglist,steps[].{id,titles,altTexts}}`; `setups[].language.language` | Before: first-list projection used manual stops and collapsed duration to cut/glide. Now: authored lists distinguished from generated indexes, locale-specific editable copies, validated native destination transitions and per-stop reader state. Identifiers bind snapshots and references. | Sparse state is accumulated from setup independently per tour; Prev/Next uses destination seconds/easing, direct step selection recalls immediately. Manual stops never advance because an authored transition completed. Studio uses deterministic sparse recall; Voyager's non-tween null setter differs. Features are declarations, not proof of an active override. |
| `models[].annotations[].{id,titles,leads,marker,taglist,articleId,audioId,imageUri,imageAltText,imageCredit,viewId,visible,position,direction,scale,offset,style,color}`; `setups[].viewer.{annotationsVisible,activeTags,radioTags,sortedTags}` | Native editable tags, pins/stems, localized content, exact links, visibility, attachment refs and saved annotation views. Raw model frame is inverted once. Reader tag changes update model and annotations transiently. Radio affects new clicks, and unranked options precede ranked options. | Pins/stems are not Voyager's sprite occlusion, angle fade or material/texture styling. In-place annotation viewpoint tweens its camera only; generated annotation stops also carry scene changes. `radioTags` and `sortedTags` occur in four documents each; no radio snapshot target. |
| `metas[].articles[].{id,leads,taglist,titles,uris}`; `setups[].reader.{enabled,position}`; `metas[].collection.{intros,titles}` | Native library records and left/right/overlay reading placement; editable sanitised text/rich content, controlled edition-relative media, exact internal article references, ordinary safe web links. | No arbitrary HTML execution, layout recreation, generated translations or inferred title/credit claims. Collection intros and metadata are not assumed to be articles. Non-native article markup remains authoritative in Voyager. |
| `metas[].audio[].{id,name,IsNarration,captionUris,durations,uris}`; `setups[].audio.narrationId` | Native runtime-bound article, annotation and narration associations with user-initiated source playback and validated available WebVTT; preserved published text without invented transcripts. | Media files aren't copied into exports, captions are not reconstructed. Caption at 18/3 returned HTTP 403 in sampled access. Media associations, caption content and loaded playback are distinct claims. |
| `metas[].images[].{byteSize,height,width,quality,uri}`; `metas[].process.notes[].{date,text,user}` | Source editorial reference/attribution, not editable model geometry. | Source only: collection image catalogue and process log are not public Studio media merely because present. No inferred licence, author link or source publication date. |
| `metas[].actions[].{id,animation,style,trigger,type}` | Verified SVX `PlayAnimation` `OnLoad`/`Single` named clip becomes a native model-bound opening action; playback only if that exact clip is loaded, never fallback to another model/clip. | Two `OnClick` actions (24/7 and 24/8) contain no clip name; one `OnLoad` in 24/8 names a clip. No binary clip availability or matching rendered action was independently confirmed. |
| `setups[].interface.{visible,logo,menu,tools}`; `setups[].viewer.{arScale,isWallMountAR}` | Editable source reader chrome only; persistent workspace/exit controls never hidden. AR placement intent retained as typed editable metadata. | Interface visible/menu/tools true for all 67; logo false once. AR scale 1 in 61, absent 6; wall mount true once, false 60, absent 6. No native XR surface placement/export or AR derivative (0 of 693). Metadata retention is not AR runtime support. |

## All observed snapshot target templates

67 documents had snapshots: 7,466 target declarations, 6,221 states and 940,271 aligned
state/target cells, with no length mismatch. Counts below are non-null values, not distinct
settings or evidence that a rendered change occurred. Repeated counts across model or node
properties do not represent separate states. The scene prefix is `scenes/<index>/setup/`.

| Target templates | Non-null per template | Mapping / limitation |
| --- | --- | --- |
| `light/<index>/{color,enabled,intensity}` | 3,672; 1,296; 4,104 | Native light rig colour, enabled and intensity; environment probes are separate. |
| `model/<index>/{color,metalness,opacity,override,roughness,slicerEnabled}` | 42,228 each | Native material, model alpha and section participation. 8,067 override true; 34,161 false, so raw alpha/roughness on inactive overrides is not evidence of applied material. |
| `model/<index>/{overlayMap,quality,visible}` | 42,527 each | Vetted Zone asset, enum quality and explicit visibility; overlay values all zero (no overlay), quality varied, 25,445 visibility values false. |
| `model/<index>/variant` | 21,876 | All values zero; map to an actual loaded GLB material variant only. An index is not evidence a variant exists. |
| `node/<index>/{position,rotation,scale}` | 46,539 each | Recompose graph and convert once; modeled World transform uses native pose. Non-representable shear isn't approximated. |
| `background/{color0,color1}` | 1,357 each | Native background colours. |
| `floor/opacity`, `grid/opacity` | 1,000; 984 | Stage alpha; not tied to visibility unless Voyager source states it. |
| `navigation/{offset,orbit}` | 6,221 each | Camera recall in source units, including orthographic size rules; physical stage interpolation differs. |
| `reader/{articleId,enabled,position}` | 2,519; 2,519; 2,436 | Keep exact article association even when disabled; position has 2,404 numeric and 32 string values. |
| `slicer/{axis,enabled,inverted,position}` | 1,863 each | Native section; 62 enabled assignments, inverted values all false here. |
| `tape/{endDirection,endPosition,startDirection,startPosition,visible}` | 2,783 each | Endpoints and visibility; 158 visible. Endpoint directions are source geometry context, not another tape segment. |
| `viewer/{activeAnnotation,activeTags,annotationsVisible,exposure,shader,variant}` | 4,158; 2,506; 2,506; 2,506; 2,506; 627 | Reader selection/filter, native exposure/shader, scene material variant. 627 scene variant values were zero (not proof of a multi-option scene). |

Snapshot curves: EaseOutQuad 6,106; Linear 17; EaseInQuad 7; EaseInCubic 5; EaseOutCubic 6.
Structural source IDs, locale codes and permissions are not arbitrary scriptable template paths.
The platform's public default is Voyager 0.59.0, with per-edition runtime configuration. Model
tag matching and ghost opacity agreed in 0.59.0 and 0.67.0. In later versions enabling radio live
can narrow the current selection (0.60.1+) and annotation placeholder-tag handling differs
(0.61+). Native Studio does not rewrite authored selections and does not infer a runtime version
for catalogue rows. No light/node tag settings occurred in this census. Gamma's inert custom
path was confirmed in the inspected 0.67 explorer modules, not every Voyager build.

## Authoring controls from the Voyager training handout

The [original Voyager Story training handout](https://zenodo.org/records/14197229), printed
pp. 17–18 and 23–28, covers creating a named tour, selecting snapshot features, capturing
reader and annotation state, and separating explicit model visibility from tag filtering.
In Studio, **File → Create tour** adds an independent scene/library copy in the current
archive, without steps, tracks, cues, opening actions or the previous tour introduction.
It keeps previous lists, including annotation/article indexes, intact. New tours initially
capture Reader and Navigation; earlier sequences without a selection keep their original
camera, model and full scene-environment capture. An empty selection adds a step without
capturing feature state. Configuration applies to future captures, not existing steps.

| Snapshot group | Captures |
| --- | --- |
| Reader | Effective authored article association, open/closed state and placement. |
| Navigation | Current stage camera pose, orbit settings and native projection/clipping. |
| Interface | Reader chrome only; never Studio workspace chrome. |
| Viewer | Authored annotation selection, visibility and tag filter plus shader, exposure and tone mapping. An explicit empty filter means no selected tags. |
| Tape / Slicer | Independent scene settings and corresponding per-model inspection marks; explicit disabled settings remain disabled. |
| Audio | Authored step narration association and soundtrack, including no soundtrack; no autoplay or copied tour introduction. |
| Models | Transforms, selected assets and material state, and raw model visibility/opacity before tag filtering. Hiding or ghosting a model through tags does not bake that visibility into the snapshot. |
| Scene environment | Backdrop, floor, grid, lighting and scene settings; exposure and soundtrack belong to Viewer and Audio when using configured groups. |

Captures use the stage view and authored step controls, not transient reading popups or
temporary reader tag changes. Recapturing leaves unselected groups alone. Native tour
selection remains explicit; there is no configurable snapshot-driven Tours jump.

## Archive and verification boundaries

- Draft/JSON contains validated native fields and opaque source handles, not the raw SVX, binaries
  or credentials. Public copies reconnect only to their canonical PURE3D public scene; protected
  sources reconnect only under the authorised edition workspace. A load error never rewrites an
  existing browser draft. Imported lists are independent editable scene copies.
- Multi-list JSON v2 pools exact repeated content and remains readable alongside native v1 and
  existing plain sequences. The file cap remains 2,000,000 bytes; the separate expanded aggregate
  and per-list bounds limit decode. Static corpus maxima: 82 annotations, 50 articles, 5 tours,
  36 steps in one tour, and 12 projected lists estimated. Nine native projections were measured,
  not 67 saves: Codex 14/1 was 1,335,853 → 366,789 bytes (12 lists); 24/1 1,450,722 → 475,381
  bytes; 18/2 1,681,425 → 644,853 bytes; 7/3 with 50 articles encoded to 388,004 bytes.
  These are projection/codec sizes, not a browser save/reopen success rate.
- The source, native authoring, stage evaluator, reader/playback and archive boundaries are separate.
  Missing files, unsupported effects and rendered fidelity must be reported separately from path
  coverage. The canonical frontend returned HTTP 200 on `/3d-lab/authoring`, but the public
  Codex proxy returned HTTP 502 while direct DNS failed to resolve `api.pure3d.eu`; attempted
  isolated Chrome and Chromium processes also failed to start. No integrated rendered preview or
  authenticated edition save/reopen is claimed. No original Voyager files, production records
  or publication state were changed.
