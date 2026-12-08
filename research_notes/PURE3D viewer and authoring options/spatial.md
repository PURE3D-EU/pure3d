# Spatial viewing, PlayCanvas and geospatial partners

Research date: 3 December 2026. Research only: upstream documentation was inspected; no application behaviour was exercised. “Shipped” below means documented upstream capability, not implemented or verified in PURE3D.

## What does PlayCanvas supply, and what would PURE3D still have to build?

### Takeaway

Use the standalone Engine as a candidate rendering foundation, not as a ready-made scholarly authoring replacement. The hosted Editor is an optional general-purpose scene-development service; its open-source frontend is not evidence that the whole hosted backend can be self-hosted unchanged. [Engine](https://developer.playcanvas.com/user-manual/engine/); [Editor source](https://github.com/playcanvas/editor).

### Cited Findings

- **Shipped Engine:** MIT-licensed browser engine, usable standalone through JavaScript/TypeScript, with WebGPU and WebGL 2, meshes, animation, physics, XR and Gaussian splats. No hosted Editor account or subscription is inherently needed for standalone use. [Engine manual](https://developer.playcanvas.com/user-manual/engine/).
- **Shipped Editor:** visual scene composition and scripts built on the same Engine. Its frontend is MIT-licensed; documented local development loads a local frontend into a scene hosted at `playcanvas.com`. This is not a documented independent replacement for project storage, accounts, conversion, collaboration and publication services. [Editor README](https://github.com/playcanvas/editor).
- **Mesh distinction:** runtime Engine directly loads GLB/glTF. Editor imports GLB; converts FBX, COLLADA and OBJ to GLB; `.gltf` is uploaded as a binary asset rather than imported as a model. Do not promise runtime OBJ/FBX loading from the Engine alone. GLB is the recommended model format. [Supported formats](https://developer.playcanvas.com/user-manual/assets/supported-formats/).
- **Hosted conversion:** Editor's import pipeline runs conversion tasks on its server, including optional mesh compression; Draco decoding must be included when using Draco assets. Hosted import documentation states a 340 MB file limit. [Import pipeline](https://developer.playcanvas.com/user-manual/editor/assets/import-pipeline/); [Uploading](https://developer.playcanvas.com/user-manual/editor/assets/importing/).
- **Shipped splat runtime formats:** PLY, SOG, Streamed SOG, splat GLB with `KHR_gaussian_splatting`, SPZ via a supplied parser script, and directly streamed XGRIDS LCC2. A splat GLB and an ordinary mesh GLB are different payloads despite sharing the extension. SOG is lossy; the vendor cites 15–20× reduction versus PLY, not a guarantee for PURE3D assets. [Splat formats](https://developer.playcanvas.com/user-manual/gaussian-splatting/formats/).
- **Shipped editing/conversion tools:** SuperSplat imports splat PLY, compressed PLY, SOG, SPZ, SPLAT, KSPLAT, LCC/LCC2 and Streamed SOG; support is directional, not a universal round-trip promise. Ordinary mesh/point-cloud PLY is not splat PLY. It exports standalone HTML or a viewer ZIP for self-hosting. [SuperSplat import/export](https://developer.playcanvas.com/user-manual/gaussian-splatting/editing/supersplat/import-export/).
- **Shipped splat LOD pipeline:** SplatTransform accepts existing detail levels or generates reduced levels through decimation, then writes `lod-meta.json` and SOG chunks. Adaptive decimation trades higher memory use for local-error allocation. A single `.sog` or `.ply` does not acquire multiple LODs just by changing runtime LOD settings. [LOD generation](https://developer.playcanvas.com/user-manual/splat-transform/streamed-sog/); [GSplat settings](https://developer.playcanvas.com/user-manual/editor/scenes/components/gsplat/).
- **Shipped hosted SuperSplat automation:** publishing can generate Streamed SOG automatically for scenes with at least one million Gaussians; smaller scenes use a single SOG. This is a SuperSplat publishing workflow, not evidence that PURE3D already has this asset-processing service. [Streaming and performance](https://developer.playcanvas.com/user-manual/supersplat/streaming).
- **Mesh/geospatial LOD is separate:** PlayCanvas documents a separately installed NASA-AMMOS `3d-tiles-renderer/playcanvas` integration, with screen-space-error refinement and cache budgets. Supported tile contents are glTF, GLB and B3DM; bounds must be box/sphere, not region-only; engine transforms are 32-bit and require double-precision recentering for globe coordinates; raycasting tiles is unsupported. Do not equate this with a complete GIS globe or automatic mesh LOD generation from one GLB. [3D Tiles integration](https://developer.playcanvas.com/user-manual/engine/libraries/3d-tiles/).
- **Existing domain-specialist upstream alternative:** Voyager Explorer and Story already target viewing, quality inspection, annotations, articles and tours; Smithsonian also supplies The Cook processing pipeline. These are relevant baselines for retained functionality, rather than features automatically supplied by a general-purpose Engine. [Voyager](https://smithsonian.github.io/dpo-voyager/).

### Inferences

- **Custom PURE3D work:** scholarly annotation models, citations/provenance, permissions, review/publication workflow, editor UX, import/migration of SVX articles/tours/cameras, backend asset processing and reproducible derivatives. General scene-editing APIs do not establish compatibility with Voyager documents. This boundary follows the contrast between the [Engine's generic systems](https://developer.playcanvas.com/user-manual/engine/) and [Voyager's domain tools](https://smithsonian.github.io/dpo-voyager/).
- Keep full-quality source captures/meshes and splat PLY separately from web derivatives. Compression and decimation improve delivery but do not certify measurement accuracy, surface topology or scholarly fidelity. This recommendation follows documented [lossy formats](https://developer.playcanvas.com/user-manual/gaussian-splatting/formats/) and [LOD generation](https://developer.playcanvas.com/user-manual/splat-transform/streamed-sog/).
- A staged product can retain Voyager for published mesh scholarship while offering PlayCanvas for new splat experiences; moving the renderer should not silently discard existing articles/tours. Basis: [Voyager feature scope](https://smithsonian.github.io/dpo-voyager/) versus [PlayCanvas Engine scope](https://developer.playcanvas.com/user-manual/engine/).

### Gaps

- Exact installed PURE3D Engine version and compatibility with current upstream LCC2/splat-GLB/3D-Tiles features were not audited.
- No complete mesh-LOD auto-generation product or importer for existing Voyager scholarly documents was established in the inspected PlayCanvas sources.
- PlayCanvas documentation contains evolving examples and older paths; pin compatible Engine/tool/format versions before promising interchange. In particular, converter pages differed on whether splat GLB input is supported: the newer CLI reference lists input/output, while an older editing page listed output only. [CLI reference](https://developer.playcanvas.com/user-manual/splat-transform/cli-reference/); [older editing guide](https://developer.playcanvas.com/user-manual/gaussian-splatting/editing/splat-transform/).

## Should GIS mean a linked map, an aligned site, or a full globe?

### Takeaway

These are three different product scopes. A linked MapLibre map is the lowest-coupling starting point; accurate site alignment requires explicit survey metadata and transforms; Cesium is the stronger documented starting point for high-precision globe-scale tiled datasets. MapLibre also ships globe support, so “MapLibre cannot do a globe” would be incorrect. [MapLibre](https://maplibre.org/projects/gl-js/); [CesiumJS](https://cesium.com/platform/cesiumjs/).

### Cited Findings

- **Linked map primitives, shipped:** MapLibre provides interactive vector/raster maps, clustering, GeoJSON, popups, terrain and custom layers. Applications can associate map features with edition URLs without rendering the archaeological model in the map canvas. [MapLibre overview and examples](https://maplibre.org/projects/gl-js/).
- **Aligned models, shipped example but integration required:** the current official MapLibre example combines MapLibre, Three.js and `3d-tiles-renderer` through `maplibre-gl-three`. It places GLTF models and 3D Tiles using Earth-centred transforms, geographical positions, heights and local offsets; the example also uses terrain and globe projection. This is evidence for an available integration pattern, not a native PlayCanvas adapter. [Official complete example](https://maplibre.org/maplibre-gl-js/docs/examples/add-3d-tiles-3d-objects-and-models-using-threejs/).
- **Globe and GIS, shipped:** CesiumJS is Apache-2.0-licensed, supports high-precision WGS84, 3D Tiles, glTF, imagery/terrain, GeoJSON/KML/CZML and time-dynamic visualisation. Tiles may come from ion or another source. [CesiumJS](https://cesium.com/platform/cesiumjs/).
- **Splat LOD is real, not merely a roadmap item:** Cesium's April 2026 announcement documents splat 3D Tiles with hierarchical LOD, ion reconstruction/tiling from photos and CesiumJS rendering. However the current API documentation still explicitly marks splat content with the named glTF/SPZ extensions experimental and subject to change without the normal deprecation policy. Report this conflict as “available, with API/format stability caveats”, not uniformly mature/stable. [Announcement](https://cesium.com/blog/2026/04/27/3d-gaussian-splats-lod/); [API caveat](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTileset.html).
- **Limits to photoreal interpretation:** Cesium's splat tutorial says splats do not use traditional physically based mesh materials and do not behave like mesh lighting models. [Splat LOD tutorial](https://cesium.com/learn/cesiumjs-learn/3d-guassian-splat-tilesets-lods/).

### Inferences

- **Scope A — linked catalogue map:** retain each viewer and connect edition IDs to geographical points/footprints. Custom work is metadata capture, uncertainty/privacy rules, feature-to-edition navigation and optional selection synchronisation. This uses [MapLibre's existing map primitives](https://maplibre.org/projects/gl-js/) without a shared render loop or model georeferencing.
- **Scope B — aligned excavation/site:** define source CRS, horizontal/vertical datum, origin, units, orientation, scale, transform and accuracy/provenance; a geographical pin is insufficient for survey alignment. The need for explicit placement is demonstrated by the [MapLibre ECEF/height example](https://maplibre.org/maplibre-gl-js/docs/examples/add-3d-tiles-3d-objects-and-models-using-threejs/) and [PlayCanvas recentering restrictions](https://developer.playcanvas.com/user-manual/engine/libraries/3d-tiles/). These metadata/editor decisions remain custom PURE3D work.
- **Scope C — multi-site globe:** prefer a separate Cesium spatial experience when global precision, terrain and tiled reality datasets are first-class requirements. Keep close-up scholarly editing separate unless the product requires a unified editor. Basis: [Cesium's shipped geospatial scope](https://cesium.com/platform/cesiumjs/).
- **Potential partners, not existing agreements:** MapLibre/community integrators for linked maps and custom layers; Cesium/Bentley for 3D Tiles, georeferencing and large splat pipelines; PlayCanvas for browser splat rendering/tooling; Smithsonian for retaining scholarly authoring and processing semantics. None of the cited product pages establishes an existing PURE3D partnership. [MapLibre community](https://maplibre.org/projects/gl-js/); [Cesium](https://cesium.com/platform/cesiumjs/); [PlayCanvas](https://developer.playcanvas.com/user-manual/engine/); [Smithsonian](https://smithsonian.github.io/dpo-voyager/).

### Gaps

- No verified off-the-shelf PlayCanvas↔MapLibre shared-canvas integration was established; do not present Three.js examples as proof that a PlayCanvas adapter ships.
- PURE3D's actual survey CRSs, control points, vertical datum, privacy requirements and geospatial accuracy tolerances were not established in this research.
- No runtime interoperability or scholarly measurement validation was performed for splat GLB/SPZ across PlayCanvas and Cesium.

## What are the hosting, cost and operational constraints?

### Takeaway

Distinguish free/open rendering libraries from hosted authoring, tiling, imagery and delivery services. Self-hosting avoids a mandatory Editor subscription but still incurs storage, processing, delivery and maintenance; Cesium ion's funded-research and outward-facing integration terms need particular attention. [PlayCanvas plans](https://playcanvas.com/pricing); [ion pricing](https://cesium.com/platform/cesium-ion/pricing/).

### Cited Findings

- **PlayCanvas hosted Editor prices:** Free $0/month, 1 GB storage and public projects; Personal $15/month with 10 GB/private projects; Organization $50/seat/month with 50 GB/team management. The page advertises free app hosting and downloads for self-hosting. These are Editor service prices, not Engine royalties. [Live pricing](https://playcanvas.com/pricing).
- **Private-project exit condition:** cancelling leaves published apps unaffected but private projects become inaccessible until resubscribing or making them public. Education discounts are not a formal programme; the vendor invites proposals. [Plan FAQ](https://playcanvas.com/pricing).
- **MapLibre library:** BSD-3-Clause-style licence permits redistribution/modification with notice and non-endorsement conditions. Its own project offers PMTiles integration for cloud-storage delivery; a library licence is not an entitlement to unlimited basemap, satellite or terrain service use. [Licence](https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/LICENSE.txt); [MapLibre integrations](https://maplibre.org/projects/gl-js/).
- **Cesium library versus service:** CesiumJS is free for commercial and non-commercial use under Apache 2.0 and can use non-ion sources. This is distinct from ion hosted data/services. [CesiumJS](https://cesium.com/platform/cesiumjs/).
- **ion prices, USD/month:** Community free individual, 10 GB storage/15 GB monthly streaming; Commercial $149 individual or $524 team, 100 GB/150 GB; Premium $499 individual or $874 team, 500 GB/500 GB; Custom and self-hosted ion require sales contact. Team plans list five members. [Pricing/quotas](https://cesium.com/platform/cesium-ion/pricing/).
- **Important research licensing constraint:** ion's FAQ requires a commercial account for funded educational research, government work, relevant company funding/revenue thresholds or exceeding free limits; unfunded education/evaluation can qualify for Community. It separately asks customers integrating ion into solutions used outside their organisation to contact sales. Do not assume PURE3D's public research platform is covered by the free tier or the listed individual price. [ion licensing FAQ](https://cesium.com/platform/cesium-ion/pricing/).
- **Compute/stability constraints:** PlayCanvas splat rendering and LOD have CPU/GPU/memory budgets; web delivery needs generated chunks, not merely a monolithic uploaded source. PlayCanvas's tiled mesh integration also needs separately deployed Draco/Basis decoders and warns cache pressure can prevent loading convergence. [Splat performance](https://developer.playcanvas.com/user-manual/gaussian-splatting/building/performance/); [3D Tiles constraints](https://developer.playcanvas.com/user-manual/engine/libraries/3d-tiles/).

### Inferences

- Preferred initial architecture: retain existing publication storage and permissions, serve a standalone Engine viewer plus explicitly generated derivatives, and add MapLibre as a linked spatial index. Buy hosted Editor or ion services only for a defined workflow gap, not because the runtime is mistaken for SaaS. Basis: [standalone Engine](https://developer.playcanvas.com/user-manual/engine/), [Editor service boundaries](https://github.com/playcanvas/editor), [MapLibre](https://maplibre.org/projects/gl-js/).
- Budget separately for source preservation, derivative multiplicity/LOD chunks, CDN requests/egress, tile/imagery licences, processing jobs/GPU access, maintenance and data-governance review. These are operational implications of the documented [chunked pipeline](https://developer.playcanvas.com/user-manual/splat-transform/streamed-sog/) and [metered ion services](https://cesium.com/platform/cesium-ion/pricing/), not measured costs for PURE3D.

### Gaps

- Total costs cannot be responsibly quoted without dataset sizes, visitor traffic, geographical tile/imagery requirements, processing frequency and institutional contracts. Price pages were read on the research date; no purchase, account creation or vendor enquiry occurred.
- No guarantee of unlimited hosting/bandwidth, a private-data agreement, data residency, or service-level commitment was established for PlayCanvas/SuperSplat. A free hosting claim is not sufficient assurance for research archival hosting.
- Work record: 2026-12-03, OpenCode, PURE3D spatial options — completed primary-source research and documented shipped/custom boundaries and unresolved pricing/stability constraints. No tests, builds, application changes or deployments; configured model `openai/gpt-6.1-sol`, effort medium; runtime-effective metadata unknown.
