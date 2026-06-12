# Multi Cube Mesh Optimizer

Multi Cube Mesh Optimizer is a Blockbench plugin for improving viewport performance on models with many Cube elements.

It merges Cube previews into optimized three.js meshes while keeping editing workflows available through on-demand native Cube restoration, async picking, navigation throttling, and UV panel rendering optimizations.

Current version: `1.3Beta`

## Status

This is a beta snapshot. The current focus is practical testing, parameter tuning, settings cleanup, and plugin description polishing.

## Features

- Merge many Cube elements into optimized preview meshes.
- Restore selected Cube elements for editing.
- Async pick index for selecting optimized proxy cubes.
- Viewport navigation performance guards.
- Undo/redo and visibility sync safeguards.
- Cube-only UV panel optimization with static Canvas rendering in `all_elements` mode.
- Compatibility work for Blockbench 4.12 and newer versions.

## Install

Use `multi_cube_mesh_optimizer.js` as the Blockbench plugin file.

In Blockbench, install it from:

`File > Plugins > Load Plugin from File`

## Build

The generated plugin is built from the split source files in `mcmo_src/`.

```bash
node mcmo_build.mjs
```

This writes:

```text
multi_cube_mesh_optimizer.js
```

## Source Layout

```text
mcmo_src/
  00_header.js
  01_core_utils.js
  02_ui_freeze.js
  03_precision_tools.js
  04_navigation.js
  05_async_pick.js
  06_edit_transform.js
  07_mesh_runtime.js
  08_model_lifecycle.js
  09_ui_actions.js
  10_plugin_register.js
```

Do not edit the generated `multi_cube_mesh_optimizer.js` directly. Edit `mcmo_src/` and run the build script.

## License

MIT
