# Blockbench 4.12 compatibility notes

These notes record the compatibility checks used by the MCMO plugin.

## Source used

- Blockbench v4.12.0 was cloned into `.codex-blockbench-4.12`.
- The relevant files inspected were:
  - `.codex-blockbench-4.12/js/preview/preview.js`
  - `.codex-blockbench-4.12/js/misc.js`
  - `.codex-blockbench-4.12/js/modeling/transform_gizmo.js`

## Findings

- In 4.12, `BarItems.view_mode` changes `Project.view_mode`, but does not dispatch `Blockbench.dispatchEvent('change_view_mode', ...)`.
- Newer Blockbench versions dispatch `change_view_mode`, so a plugin that only listens for that event will not rebuild or refresh proxy mesh materials on 4.12.
- 4.12 still has `Preview.occupyTransformer(event)`, `Transformer.dispatchPointerHover`, and the global `updateSelection(options)` function. Editing can therefore work, but the plugin must call the older global selection path and refresh the active preview transformer after restoring native cubes.
- 4.12 has the viewport APIs used by the picking/navigation patches: `Preview.prototype.raycast`, `Preview.prototype.click`, `Preview.prototype.startSelRect`, `Preview.prototype.mousemove`, `Canvas.raycast`, `Canvas.updateView`, `Canvas.updateAll`, `Canvas.updatePositions`, `Canvas.updatePivotMarker`, and `Keybinds.extra.preview_area_select`.
- 4.12 has the material helpers used by proxy display modes except for newer convenience wrappers. The plugin must keep fallbacks for `Canvas.emptyMaterials`, `Canvas.coloredSolidMaterials`, `Canvas.normalHelperMaterial`, `Canvas.uvHelperMaterial`, and `Canvas.getLayeredMaterial()`.
- 4.12 `Dialog` forms support `checkbox`, but the checkbox renderer ignores custom `style` fields such as `toggle_switch`. This is visual-only; the values still read and write correctly.
- The plugin currently listens to `change_texture` and `update_texture`, but these events are not dispatched in 4.12 and are not present in the current source either. They are inert and harmless; texture rendering mostly updates through shared materials, so this is not a 4.12-only breakage.

## Plugin-side compatibility

- `getDisplayMaterialForCube` maps proxy mesh materials to `Project.view_mode`.
- `installViewModeCompatPatch` wraps `BarItems.view_mode.onChange/change/set` so 4.12 also triggers proxy mesh refresh.
- `syncNativePivotAndTransformerAfterSelection` now tries global `updateSelection(options)` before `window.updateSelection`, then calls `Preview.selected.occupyTransformer()` when available.
- `mcmo_compat_check.mjs` stubs the 4.12-style globals and should stay green after compatibility-sensitive changes.
