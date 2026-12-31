# Changelog

## 2.2

- Refresh only the selected Cubes when dragging UVs. Compatible full selections of box UVs preview a shared GPU offset and write back on release. Preserve snapping, undo and redo.
- Reuse compatible geometry when switching between Edit, Paint and Animate. Reduce repeated layout work while dragging panel, viewport and timeline dividers.
- Keep compatible textured GeckoLib rigs with locators on the batched path in Edit and Animate. Blockbench still draws and picks the locators.
- Reduce repeated Cube scans during paint hover and brush strokes. Keep native picking for other supported element types in mixed projects.

## 2.1

- Restore only the Cube currently receiving a 3D paint stroke to Blockbench's native mesh path. Return it to cached rendering immediately after release, pointer cancellation, window blur, or plugin cleanup.
- Use the spatial index for Painter's document-level stroke move raycasts, including empty hits, to avoid a second full model traversal.
- Render compatible, unselected Cube faces in painting-mode UV overlays with a shared Canvas wireframe. Keep selected faces, non-standard Cube faces, and other element types on Blockbench's native Vue path.
- Add Blockbench 4.12 coverage for painting-mode UV overlays and stroke cancellation.

## 2.0-Preview

- Cache Cube vertex and index buffers while preserving native scene objects for editing and other plugins.
- Batch compatible geometry and outlines, cull offscreen regions and reduce repeated work during camera movement.
- Accelerate selection, viewport box selection, duplication, deletion and large transform previews.
- Preview model scaling on the GPU, including Bedrock box-UV models. Apply geometry and UV changes on confirmation and discard cancelled previews without rebuilding the model.
- Reduce outliner, UV and timeline updates. Reuse geometry across painting, animation, pose and display modes.
- Show the scale preview path in the dialog and preserve enabled projects when reloading this version from a local file.

## 1.3.0

- Promoted the 1.3 beta line to a stable release.
- Reorganized the settings dialog into recommended, editing, view/panel, and advanced diagnostic sections.
- Added safer bounds for high-risk parameters such as UV display count, edit restore depth, navigation pixel ratio, and undo visual cache size.
- Removed the user-facing group/material chunk mode from the stable path; normal optimized rendering now stays on one root proxy path, while animation mode can still use internal parent proxies.
- Kept the stable default path: culled faces, empty geometry plus detach, async proxy picking, UV panel performance mode, and undo visual cache.
- Added clearer about text, plugin description, install URL, status buttons, settings, known limits, and performance diagnostics.
- Kept the latest render audit and lazy navigation LOD object behavior from the development build.

## 1.3Beta

- UV panel optimization now follows MCMO optimized mode.
- Undo/index rebuild work avoids viewport navigation.
- Current beta baseline for parameter tuning and settings cleanup.

## 1.2

- Paint mode grid support.
- Stable tool switch fallback for Blockbench 4.12.
- Optimized runtime baseline.

