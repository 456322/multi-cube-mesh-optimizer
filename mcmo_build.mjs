import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(ROOT, 'mcmo_src', 'vbo');
const OUT_FILE = join(ROOT, 'multi_cube_mesh_optimizer.js');

const PARTS = [
    'header.js',
    'geometry.js',
    'frustum.js',
    'group_batches.js',
    'selection_batches.js',
    'rigid_mesh.js',
    'selection_controls.js',
    'large_selection.js',
    'paint_grid.js',
    'viewport_modes.js',
    'model.js',
    'mode_switch.js',
    'bulk_actions.js',
    'bulk_undo.js',
    'area_selection.js',
    'duplicate.js',
    'delete.js',
    'bulk_commit.js',
    'bulk_transform.js',
    'scale_dialog.js',
    'size_slider.js',
    'edit_events.js',
    'renderer.js',
    'billboard.js',
    'schedule.js',
    'viewport_ui.js',
    'resize.js',
    'hover_index.js',
    'hover.js',
    'timeline.js',
    'vue_panels.js',
    'uv_panel.js',
    'uv_drag.js',
    'fps.js',
    'ui.js',
    'plugin.js',
];

const banner = `// GENERATED FILE - DO NOT EDIT DIRECTLY.
// Edit files in mcmo_src/vbo/ and run: node mcmo_build.mjs

`;

const chunks = [];
for (const part of PARTS) {
    const file = join(SRC_DIR, part);
    if (!existsSync(file)) {
        throw new Error(`Missing source part: ${part}`);
    }
    let text = readFileSync(file, 'utf8').replace(/\s+$/u, '');
    chunks.push(`// ---- ${part} ----\n${text}`);
}

const output = `${banner}${chunks.join('\n\n')}\n`;

function assertSingleMatch(label, pattern) {
    const matches = output.match(pattern) || [];
    if (matches.length !== 1) {
        throw new Error(`Expected exactly one ${label}, found ${matches.length}`);
    }
}

assertSingleMatch('IIFE start', /^\(function\(\) \{/gm);
assertSingleMatch('IIFE end', /^\}\)\(\);$/gm);
assertSingleMatch('Plugin.register(PLUGIN_ID)', /Plugin\.register\(PLUGIN_ID/g);

writeFileSync(OUT_FILE, output, 'utf8');
execFileSync(process.execPath, ['--check', OUT_FILE], { stdio: 'inherit' });
console.log(`Built ${OUT_FILE}`);
