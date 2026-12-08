# Requested SuperSplat scenes and additions

Source and access review: 3 December 2026. These are the three creator publications
requested for the dark authoring studio, followed by the restored house and
Footwear_01 additions. None of their capture files is bundled
or republished by PURE3D. Existing draft IDs are not reused.

## Randers (600 million gaussians)

- Publication: <https://superspl.at/scene/cbf5b0c9>
- Creator: **kalyptos**, profile name **Nathanael @ Kalyptos**, Guldmund project.
- Status: **official view-only reference**, first in the requested options.
- Official embed: <https://superspl.at/s?id=cbf5b0c9>
- Rights: the publication disables downloads and states no licence for the
  derived Gaussian capture. Its description credits **CC BY 4.0 source imagery,
  Klimadatastyrelsen, reference epoch 2025**. That is not treated as a licence to
  copy, transform, stream independently or republish the derived capture.
- Public publication metadata reports **10,081,463,880 bytes** (9.39 GiB) and
  **606,828,763 full-detail Gaussians**, using streamed SOG with eight LoD levels.
- The official viewer's public configuration identifies `lod-meta.json`.
  Metadata GET returned HTTP 200, 353,139 compressed bytes, and CORS `*` when
  requested with an Origin header. CORS is not permission to reuse the capture.
- PURE3D delegates viewing and progressive loading to the official embed.
  No full capture download, export, native edit path, quality-budget override
  or third-party access workaround is provided.

## The Collector's Studio

- Publication: <https://superspl.at/scene/1e46a1c9>
- Creator: **TableGO Labs**, account **tablego**.
- Status: **official view-only reference**.
- Official embed: <https://superspl.at/s?id=1e46a1c9>
- Rights: downloads disabled; no capture reuse licence stated. Public viewing
  and the publication's official Embed route are not represented as native
  reuse or redistribution permission.
- Publication metadata reports **1,584,330,608 bytes** (1.48 GiB) and
  **53,780,026 full-detail Gaussians**, using streamed SOG with seven LoD levels.
- The official viewer identifies `lod-meta.json`; its metadata GET returned
  HTTP 200, 33,489 compressed bytes and CORS `*` with an Origin header.
- The creator warns that the full-detail experience needs a powerful GPU.
  PURE3D does not apply the creator's optional 54-million quality-budget
  override. Viewing stays in the official viewer; no native editing is offered.

## Carder Bee returns (trained in Lamina 3D this time)

- Publication: <https://superspl.at/scene/4a6133a8>
- Creator: **macroscans**.
- Status: **default sample, native viewing and local tour authoring**, using the public original
  streamed LoD capture rather than an iframe.
- Specific capture licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The publication explicitly shows the licence, enables Download, and includes
  a licence link. Attribution and a licence URL are retained in the sample
  credit. No creator endorsement is implied.
- Official viewer configuration:
  <https://superspl.at/s?id=4a6133a8>
- Native public source from that configuration:
  <https://d28zzqy0iyovbz.cloudfront.net/4a6133a8/v1/lod-meta.json>
- Publication metadata reports **130,723,257 bytes** (124.67 MiB) across streamed
  levels. Full detail is **3,992,326 Gaussians**; the three LoD levels together
  contain **6,986,571** entries. These are publisher-reported sizes/counts, not a
  claim that the full payload was downloaded or independently checksummed.
- The LoD metadata GET returned HTTP 200, **1,349 compressed bytes**, and CORS
  `*` with an Origin header. Its twelve referenced chunks use supported SOG v2
  `meta.json` plus WebP data textures, not a guessed single-file PLY/SOG export.
- One referenced chunk's metadata was inspected: HTTP 200, **15,491 decoded
  JSON bytes**, 629,413 Gaussians, CORS `*`. A referenced WebP texture HEAD
  returned HTTP 200, `image/webp`, **1,893,554 bytes**, CORS `*`; the texture
  payload was not downloaded during source inspection.
- The installed PlayCanvas engine explicitly recognises `lod-meta.json` and
  SOG v2. The existing native asset loader uses that supported streamed path.
  A filename-specific single-file decoder or custom unpacking is not added.
- Presentation uses an upright Z rotation and a native showcase camera outside
  the LoD bounds, without copying the publication animation or modifying capture bytes.
  Native tour drafts store text, labels and viewpoints only, not the capture.
  Initial native rendering was visually inspected in the dark authoring studio.
  The publication's opening camera produced a blank native view despite successful
  metadata/texture loading and no console errors; an outside showcase camera made
  the bee clearly visible. Authoring interactions have not been exercised.

## Delivery limits

No full multi-gigabyte scene was downloaded to inspect access. The earlier initial
preview showed Randers through its official progressive viewer. The studio now
defaults to editable Carder Bee, while keeping the three requested options in order.
Third-party embeds contact SuperSplat and use the viewer's own streaming and GPU
policies; they are not editable PURE3D scenes. The public publication link remains
available if an embed cannot render, is blocked, or exceeds the device's resources.

Knock Community Hall is restored under its original ID, public pinned source,
upright transform and framing; existing draft coordinates are unchanged. Baby
Doll, local PLY imports and the original Voyager comparison remain available.
The synthetic torus is no longer offered; its old saved drafts were not deleted,
read as a different asset, or repurposed for another sample.

## Footwear_01

- Publication: <https://superspl.at/scene/f6906885>
- Creator: **Christoph SCHINDELAR**, account **schindelar3d**.
- Specific capture licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The publication includes the licence link, enables Download, and offers the
  official Embed route. The creator describes a cloth-scanning pipeline developed
  for The APIC; no endorsement by the creator or The APIC is implied.
- Status: **native viewing and local tour authoring**, with attribution retained.
- Official public source from the viewer's configuration:
  <https://d28zzqy0iyovbz.cloudfront.net/f6906885/v4/meta.json>
- Publisher-reported total size: **11,429,863 bytes** (10.90 MiB),
  **841,924 Gaussian splats**, unbundled SOG v3 and associated WebP data textures.
- Inspected metadata GET: HTTP 200, **15,692 bytes**, SOG version 3,
  CORS `*` with an Origin header. Referenced `means_l.webp` HEAD:
  HTTP 200, **2,415,246 bytes**, `image/webp`, CORS `*`.
  The texture payload and full capture were not downloaded for inspection.
- The installed native SOG parser explicitly supports versions 2 and 3. No
  conversion, guessed download route or independent republishing is involved.
- Presentation uses the standard upright transform and the creator's telephoto
  opening camera rather than fitting all outlier bounds. Rendering of this new
  addition remains unexercised; native format/access feasibility was inspected.
