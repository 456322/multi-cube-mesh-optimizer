# Changelog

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
