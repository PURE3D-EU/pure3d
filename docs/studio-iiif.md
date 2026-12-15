# Studio and IIIF 3D interchange

**Keep Studio JSON and the original files.** `StudioArchive` and its `SequenceDocument` remain
the editable project. The IIIF adapter exchanges one static 3D scene, not a complete project,
a Voyager document or a publication. It does not publish, download or upload anything.

## Draft used

Checked on **12 December 2026**: the [IIIF Presentation API 4.0 introduction](https://iiif.io/api/presentation/4.0/)
identifies this version as **4.0.0-draft** and [3.0.0](https://iiif.io/api/presentation/3.0/) as
the latest stable version. The [4.0 data model](https://iiif.io/api/presentation/4.0/model/)
defines the terms. This is a limited draft interchange profile, not a claim of IIIF compliance
or compatibility with Presentation 3 viewers.

The [context rule](https://iiif.io/api/presentation/4.0/model/#json-ld-contexts) specifies the
literal `http://iiif.io/api/presentation/4/context.json` (HTTP, not HTTPS). The
[HTTPS endpoint](https://iiif.io/api/presentation/4/context.json) returned `{}` when checked.
Studio recognises the documented identifier as data, never resolves it and does not expand JSON-LD.

Official examples: [Basic Scene](https://iiif.io/api/presentation/4.0/example/uc06_3d.json)
and [Multiple Objects](https://iiif.io/api/presentation/4.0/example/uc06_multiple_3d_objects.json).
The latter illustrates repeated paintings of one GLB, point targets and ordered transforms,
as well as lights and cameras outside this profile.

## Opening a manifest

1. Supply a local JSON file. Review its model list and warnings. No URL in the file is opened.
2. Relink every distinct model URL to the corresponding **local self-contained GLB**. Repeated
   placements share one binding. The file is inspected and fingerprinted by Studio, not matched
   by filename. The manifest does not prove that the local bytes match the public resource.
3. Keep the original manifest for identifiers, translations, credits and unsupported content.
   The new native project stores only local asset references, not the public URLs or GLB bytes.

The adapter accepts one embedded `Manifest → Scene → AnnotationPage[] → Annotation[]` tree.
Each model painting has `motivation: ["painting"]`, a `Model` body or a `SpecificResource`
whose source is a `Model`, and a target referring back to that Scene. The model URL ends in
`.glb`; `format`, when present, must be `model/gltf-binary`. Structural resources, including
Specific Resources, need distinct IDs. External pages, multiple Scenes and mixed containers
are not merged. A six-digit RGB `backgroundColor` is supported.

[Language maps](https://iiif.io/api/presentation/4.0/model/#language-of-property-values) use
arrays of plain strings. The preview retains Manifest, Scene and placement label maps and ordered
plain-text Manifest `metadata` pairs. Native titles and placement labels are single strings:
the first value of `en-GB`, `en`, another English tag, `none`, or the first available language,
in that order. A painting label takes precedence over its body and model labels. Unlabelled
models get numbered names. HTML, links and credential-like text are not accepted as labels.
Metadata, alternative labels and language tags are not stored in the native project.
[`requiredStatement`](https://iiif.io/api/presentation/4.0/model/#requiredStatement) is refused,
not silently dropped: Studio cannot guarantee its continued display.

## Placement and units

- Both spaces are right-handed, with +Y up. A direct Scene target places the local origin at
  `(0, 0, 0)`. A `SpecificResource` target with the Scene as `source` can instead supply a
  one-element `selector` array containing a static `PointSelector` with finite `x`, `y`, `z`.
- The body can apply one each of `ScaleTransform`, `RotateTransform` and `TranslateTransform`,
  in that [order](https://iiif.io/api/presentation/4.0/model/#transform), with any steps absent.
  Rotation uses degrees around X, then Y, then Z. Translation after rotation adds to the target
  point. Reordered or repeated operations, reflections, zero scales, timed selectors and values
  outside Studio's ranges are rejected rather than approximated.
- [Scene coordinates are arbitrary](https://iiif.io/api/presentation/4.0/model/#Scene) unless
  [`spatialScale`](https://iiif.io/api/presentation/4.0/model/#spatialScale) supplies a positive
  `Quantity` in `m`. Its `quantityValue` multiplies both the final position and the model scale
  to express the placement in Studio scene metres. Without it, numbers transfer one-to-one
  with **no assertion of physical size**. Neither case establishes the GLB's original source
  units or a calibration measurement; these remain unknown. Re-export therefore omits physical
  scale unless units are declared or calibrated in Studio.

## Exporting and sharing

Supply a public HTTPS manifest ID, plain title and a separate public HTTPS `.glb` URL for
each distinct eligible local asset. The manifest must ultimately be retrievable at its ID,
and each URL must serve the corresponding GLB. The publisher is responsible for access, CORS,
permissions, attribution, metadata, provider, summary and thumbnails. A downloaded JSON file
does not establish any of these. Review all labels: they can include local filenames.

Export uses the **active sequence's visible baseline**, not a timeline frame. It writes one
painting per placement, with IDs derived from the manifest URL, `none` labels (no language
inferred), and a point target for non-zero positions. Instance scale includes `metresPerUnit`;
rotation follows scale. Only when every exported instance has declared units or calibration
does the Scene carry a one-metre `spatialScale`. Calibration history is not exported.
[`exclude`](https://iiif.io/api/presentation/4.0/model/#exclude) requests no embedded audio,
cameras, lights or animations. This does **not** remove anything from the linked GLB. On
import, exclusion directives are not stored; embedded clips can still be available to authors.

Splats, hidden instances, opacity overrides, variants, clipping, inspection, presentation
settings, lighting, cameras, audio, animation, tracks, stops, tours, related readings and
library content are not exported. In particular, Studio pins attach to raw model coordinates;
[IIIF comments](https://iiif.io/api/presentation/4.0/#commenting-about-3d-sculpture) can have
different targets and display positions. Neither private commentary nor rich text is projected
onto the Scene. Unsupported extra properties and non-model annotations produce warnings;
unsafe or ambiguous model placement fails the import.

## Adapter boundary

`src/lib/components/playcanvas/sequence/iiif/index.ts` exports synchronous functions. Errors
throw; callers show the warnings before replacing or sharing a project.

- `IIIF_MAX_BYTES = 1_000_000`, `IIIF_VERSION_LABEL = 'IIIF Presentation 4.0.0-draft'`.
- `readIiifManifest(raw)` returns `title`, `labels`, `sceneLabels`, `metadata`, `background`,
  `models: { id, label, url }[]`, `placements` and `warnings`. Treat all text as plain text.
- `importIiifManifest(parsed, bindings)` takes the unchanged preview and a
  `Record<string, LocalStudioFile>` keyed by preview model ID. **Only** pass results from the
  existing `registerFile` / `inspectStudioFile` path. Metadata alone cannot prove inspection.
  The adapter uses `createSequence`, `createSequenceInstance` and `prepareStudioArchive`
  and returns a validated `StudioArchive` directly. Conversion warnings are in the preview.
- `iiifExportModels(archive)` lists `{ id, label }` once per eligible asset. IDs are local
  lookup keys only. `exportIiifManifest(archive, { manifestId, title, modelUrls })` takes a
  `Record<string, string>` keyed by those IDs and returns `{ manifest, warnings }`.
  Edition, published SVX and catalogue assets are not export sources.

The input limit is UTF-8 bytes, with up to 24 nesting levels, 20,000 visited values, 512
entries per array, 32 embedded pages, 128 annotations per page and 32 model placements.
Local GLBs retain Studio's 100 MiB per file and 250 MiB session budgets. Only the exact context
or a single-element array containing it is allowed. No remote extension contexts, services,
scripts, HTML rendering, platform access, storage writes or URL resolution are needed.
IDs use simple HTTPS DNS names and paths (ASCII unreserved characters, slashes and `%20`).
IP literals, local host suffixes, explicit ports, credentials, query strings, fragments,
protected paths and known transport tokens are refused. This syntactic policy **cannot**
verify DNS, redirects, opaque secrets, rights or public availability. It is not an SSRF
defence for a downloader: the adapter deliberately makes no requests.
