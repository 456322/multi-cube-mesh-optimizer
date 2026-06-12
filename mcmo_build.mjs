import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(ROOT, 'mcmo_src');
const OUT_FILE = join(ROOT, 'multi_cube_mesh_optimizer.js');

const PARTS = [
    '00_header.js',
    '01_core_utils.js',
    '02_ui_freeze.js',
    '03_precision_tools.js',
    '04_navigation.js',
    '05_async_pick.js',
    '06_edit_transform.js',
    '07_mesh_runtime.js',
    '08_model_lifecycle.js',
    '09_ui_actions.js',
    '10_plugin_register.js',
];

const banner = `// GENERATED FILE - DO NOT EDIT DIRECTLY.
// Edit files in mcmo_src/ and run: node mcmo_build.mjs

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
