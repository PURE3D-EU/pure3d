# Published Voyager SVX in PURE3D Studio

Studio opens an editable, native projection. Voyager remains the authoritative source; Studio
does not overwrite it. A Studio browser draft or JSON archive is not a Voyager/SVX export.

## Evidence and scope

The public catalogue census on 8 December 2026 counted **67 published editions**. The public
inventory retrieved both declared scene references (134 requests, all HTTP 200 within the inventory
limit). Each pair contained the same document, so the census counts 67 edition documents, not 134.
This does not make the fields interchangeable: the current edition page uses the uploaded
`sceneDocument` when present, otherwise `settingsSceneFile` or `scene.svx.json`. Inventory is
read-only and is not end-to-end rendering or an audit of private drafts, every media file, or
Voyager versions not used by the catalogue.

## Compatibility matrix (integration in progress)

| SVX option | Existing Studio support | Compatibility boundary |
| --- | --- | --- |
| Active scene, node/model references, model units and transforms | First-sample preview and edition-scoped GLB/PLY resolver; prior edition projection placed models at arbitrary evenly spaced positions. | Resolve the active scene and authored geometry, compose the graph and model transform once into metres, and keep native model-space markers. Duplicate/cyclic graphs, unsupported assets and non-representable flattened transforms are not guessed. |
| Reader articles, annotations, locales and authored tour order | Standalone reading projection picked one list; the edition entry did not retain additional lists in its editable draft. Native library supports searchable articles, tags and placed annotations. | Keep authored tours distinct from synthetic annotation/article lists and label each language. Never invent translations, transcripts, rights or background stories. |
| Snapshot state, duration, easing, switch threshold | Manual stops, native timeline keyframes and easings. Legacy import collapsed timing to cut/glide and did not keep saved timing through conversion. | A destination transition is not a dwell or an automatic advance. Theatre/reader state and track persistence must use the same validated representation. |
| Baseline and per-step camera, viewer, backdrop, illumination and material settings | Native camera pose/FOV, lighting, exposure, grid/ground, inspection and model controls exist; their presence did not establish SVX import or fidelity. | Mark a field supported only when its typed import, actual stage/reader behaviour and edit–save–reopen paths connect. Codex example: radial background, four camera-following directional lamps, hidden floor/grid, disabled tone mapping, gamma 2, and perspective 52° with automatic clipping. |
| Source content and media | Sanitised text extraction and source-media references; native article library and local media. | Keep untrusted article markup inert, use authorised runtime resolution for scoped media, and do not persist signed/credentialled links or fabricate captions. |
| Identifiers, derivative inventory, attribution and provenance | Source citation retained only selected metadata, not arbitrary fields. | Structural data supplies references and context rather than editable knobs. Format/licence distinctions and unsupported runtime semantics remain explicit. |

Remaining implementation: connect spatial and visual projection, reading/library/media bindings,
tour switching and exact transition playback; reconcile findings with the complete observed path/value
inventory and report actual check results. No publishing or production change is part of this work.
