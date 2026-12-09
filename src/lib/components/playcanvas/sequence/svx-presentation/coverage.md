# SVX reader presentation

The published inventory and an anonymous, hash-matched second read cover 67 unique SVX
documents. Interface visibility, menu and tools are true in all 67; logo is true in 66 and
false in one. The runtime snapshot inventory found interface participation in 58 documents
but no aligned targets for these controls or for AR scale or placement.

Voyager defaults all four interface flags to true. `visible` gates the viewer chrome;
`logo` and `menu` gate their own regions, and `tools` gates the tools action within the
menu. These flags apply to reader slots only. A keyboard-accessible button restores the
authored chrome without changing the draft; the workspace and exit controls stay available.

AR scale is 1× in all 61 documents that declare it. Wall placement is true in one and false
in 60; six documents omit both settings. Voyager applies both settings during WebXR
hit placement, not in the 3D viewer or in its external Quick Look and Scene Viewer handoffs.
All 693 published derivatives are `Web3D` with no `AR` quality declared. Studio retains
editable scale and placement independently of scene metres and offers no AR launch or
asset fallback. PlayCanvas exposes immersive AR and hit tests, but Studio does not wire a
session, placement or teardown path. A future native flow would need a compatible declared
asset, device capability checks, an explicit action, verified wall and floor hit placement,
and isolated AR transforms with cleanup.
