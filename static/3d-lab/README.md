# Native Gaussian splat demonstrations

The active requested scenes are Randers, The Collector's Studio and Carder Bee.
See [their access, rights and native/view-only status](requested-scenes.md).
Carder Bee is the initial native editable sample. The three requested options
remain in their supplied order, with Randers and The Collector's Studio available
as official view-only references. Knock Community Hall, Footwear_01, Baby Doll and
local PLY files also offer native authoring. The synthetic torus was retired from
the picker; no existing local drafts were deleted or reassigned.

## Knock Community Hall

The restored authoring sample streams a real architectural capture by **scbenoit**
directly into the native PlayCanvas renderer, under its original
`knock-community-hall` draft ID.

- Original title: **Knock Community Hall**
- Creator: [scbenoit](https://superspl.at/user/scbenoit)
- Original publication: <https://superspl.at/scene/0ff2e6dc>
- Licence: [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
- Per-asset licence and attribution:
  <https://github.com/playcanvas/engine/blob/289bc2b0f93b3d023cefdbe062976b97c97ea4b9/examples/assets/splats/knock-community-hall.txt>
- Native asset:
  <https://raw.githubusercontent.com/playcanvas/engine/289bc2b0f93b3d023cefdbe062976b97c97ea4b9/examples/assets/splats/knock-community-hall.sog>

Both the creator's publication and PlayCanvas's per-asset licence explicitly
identify CC BY 4.0. Commercial reuse and redistribution are permitted with
attribution and a licence link; the engine's software licence is not being
assumed to cover this capture. No endorsement by the creator is implied.

The creator describes a Phantom 4 drone capture of the community hall at
Innisfil, using 185 images, Metashape and Brush. The lab uses PlayCanvas's
compressed SOG derivative as supplied, without modifying its geometry or
appearance. The derivative is not the creator's full original publication file.

Verified on 3 December 2026: HTTP 200, **27,830,709 bytes** (26.54 MiB),
SHA-256 `2c9ef67e619878cdb85d8f972cc6b1b8a8c76cbd7b4ed1137ac97bbd78785202`.
The single-file ZIP-based SOG v2 contains 1,935,100 Gaussian splats and all
seven WebP data textures; it needs no remote texture companions. The immutable
revision avoids silently changing the asset. The response includes
`Access-Control-Allow-Origin: *`, allowing native browser loading.

The capture is streamed, not bundled in this repository. Loading requires an
internet connection and downloads roughly 28 MB; decoded GPU memory and sorting
cost are larger and depend on the device. Its captured surface is an appearance
representation, not a watertight measured mesh. Source publication details,
licence and checksum are recorded here to preserve attribution and provenance.

The viewport retains the original upright display rotation of 180° about Z for
this asset and the original elevated opening framing. Saved anchor coordinates
and viewpoints keep the same world-coordinate meaning as earlier house drafts.
Downloaded capture bytes are unchanged.

## Retired procedural asset provenance (not an active sample)

The retained `synthetic-torus.ply` file is original procedural geometry created
for the PURE3D lab, no longer offered in the sample picker.
It is **synthetic**, not photogrammetry, a cultural heritage scan, or a scientific record.
Attribution: PURE3D lab procedural geometry.

The asset is dedicated to the public domain under
[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).
No third-party scan, photograph, texture, or training data is included.

The binary little-endian PLY contains 2,048 Gaussian splats, with standard 3DGS
position, degree-zero spherical harmonic colour, opacity logit, logarithmic
scale, and identity quaternion properties. It can be loaded by PlayCanvas's
native Gaussian splat parser without an external viewer.

Construction: sample a torus at 64 equally spaced major angles and 32 equally
spaced minor angles. Major radius is 1, minor radius is 0.35, and the symmetry
axis is Y. Colours vary smoothly with those angles. Each Gaussian has isotropic
standard deviation 0.045 and opacity logit 2.5. This deliberately small asset
demonstrates native loading and authoring, not reconstruction quality.

The Baby Doll mesh is not bundled here. The lab streams it through the existing
public edition resolver from PURE3D publication 13, edition 1, with credit to
Nina Steuermann and Lena Reichel. Its original publication terms continue to apply;
public availability is not a new redistribution licence.
