import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, existsSync, realpathSync } from 'node:fs';
import {rm} from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = dirname(fileURLToPath(import.meta.url));
const {values} = parseArgs({options: {
    source: {type: 'string', default: '.'}, 'load-optimizer': {type: 'boolean'},
    headless: {type: 'boolean'}, 'merged-only': {type: 'boolean'}, 'paint-vue-only': {type: 'boolean'}
}});
assert.ok(!values['merged-only'] || !values['load-optimizer'], 'Choose one smoke suite');
assert.ok(!values['paint-vue-only'] || !values['load-optimizer'], 'Paint/Vue smoke requires MCMO');
const bb = resolve(root, values.source);
const pkg = JSON.parse(readFileSync(join(bb, 'package.json'), 'utf8'));
const plugin = join(root, values['load-optimizer'] ? 'model_load_optimizer.js' : 'multi_cube_mesh_optimizer.js');
const executable = process.platform === 'win32' ? 'electron.exe' : 'electron';
const electron = join(bb, 'node_modules', 'electron', 'dist', executable);
assert.ok(existsSync(electron), 'Missing Electron runtime for ' + bb);
assert.ok(existsSync(plugin), 'Missing plugin ' + plugin);
const tempRoot = realpathSync(tmpdir());
const userData = mkdtempSync(join(tempRoot, 'mcmo-smoke-'));
mkdirSync(join(userData, 'thumbnails'));
const server = createServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const port = server.address().port;
await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));

// A covered test window can be suspended for longer than a complete smoke
// run on Windows. Keep the test clock active without changing user launches.
const testFlags = process.platform === 'win32'
    ? ['--disable-features=CalculateNativeWinOcclusion', '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] : [];
const entry = values.headless ? join(root, 'tests', 'mcmo_headless.mjs') : '.';
// A hidden Chromium compositor can throttle RAF to one tick per second
// after startup. Keep the real RAF clock running throughout scheduler tests.
if (values.headless) testFlags.push('--disable-frame-rate-limit', '--disable-gpu-vsync');
const child = spawn(electron, [entry, ...testFlags, '--remote-debugging-port=' + port, '--userData', userData], {
    cwd: bb, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    env: {...process.env, TEMP: userData, TMP: userData, TMPDIR: userData}
});
const closed = new Promise(resolve => {
    child.once('close', resolve);
    child.once('error', resolve);
});
const logs = [];
child.stdout.on('data', chunk => logs.push(String(chunk)));
child.stderr.on('data', chunk => logs.push(String(chunk)));
child.on('error', error => logs.push(error.message));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
let nextId = 0;
const pending = new Map();

function request(method, params = {}) {
    return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error('Timed out: ' + method));
        }, 15000);
        pending.set(id, {resolve, reject, timer, operation: params.expression?.slice(0, 160) || method});
        ws.send(JSON.stringify({id, method, params}));
    });
}
async function evaluate(expression) {
    // CDP may only weakly retain an immediately invoked async function
    // while closing a project releases thousands of meshes and triggers GC.
    // Keep a remote handle until the fixture (including IndexedDB cleanup)
    // has settled. Never retry a partially executed test action.
    const asyncFixture = /^\s*\(async\b/.test(expression);
    let result = await request('Runtime.evaluate', {expression, returnByValue: !asyncFixture, awaitPromise: !asyncFixture});
    if (asyncFixture && !result.exceptionDetails && result.result?.subtype === 'promise') {
        const promiseObjectId = result.result.objectId;
        try {
            result = await request('Runtime.awaitPromise', {promiseObjectId, returnByValue: true});
        } finally {
            await request('Runtime.releaseObject', {objectId: promiseObjectId});
        }
    }
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result?.value;
}
async function until(callback, label) {
    const deadline = Date.now() + 25000;
    while (Date.now() < deadline) {
        if (child.exitCode !== null) throw new Error('Electron exited before ' + label);
        const result = await callback();
        if (result) return result;
        await wait(150);
    }
    throw new Error('Timed out waiting for ' + label);
}

async function runSmoke() {
    const target = await until(async () => {
        try {
            const pages = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
            return pages.find(page => page.webSocketDebuggerUrl && page.url?.includes('index.html'));
        } catch { return null; }
    }, 'DevTools');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, {once: true});
        ws.addEventListener('error', reject, {once: true});
    });
    ws.addEventListener('message', event => {
        const data = JSON.parse(String(event.data));
        if (data.method === 'Runtime.consoleAPICalled') {
            logs.push(data.params.args.map(arg => arg.description || String(arg.value)).join(' '));
        }
        if (data.method === 'Runtime.exceptionThrown') logs.push(JSON.stringify(data.params.exceptionDetails));
        const item = pending.get(data.id);
        if (!item) return;
        pending.delete(data.id);
        clearTimeout(item.timer);
        if (data.error) item.reject(new Error(JSON.stringify(data.error) + ' in ' + item.operation));
        else item.resolve(data.result);
    });
    await request('Runtime.enable');
    if (values.headless) await request('Emulation.setFocusEmulationEnabled', {enabled: true});
    await until(() => evaluate("typeof Blockbench !== 'undefined' && Blockbench.setup_successful && typeof Plugin === 'function'"), 'app setup');
    // setup_successful precedes the installed-plugin pass on both module and
    // classic builds. Injecting before that pass can load the plugin twice.
    await evaluate('Promise.resolve(Plugins.loading_promise).then(() => new Promise(resolve => setTimeout(resolve, 0)))');
    if (values.headless) {
        await until(() => logs.join('').includes('MCMO: hidden and unfocused'), 'hidden Electron window');
        const status = await evaluate(`(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const gl = Preview.selected.renderer.getContext();
            return {webgl: gl.getParameter(gl.VERSION), raf: true};
        })()`);
        assert.match(status.webgl, /^WebGL/);
        console.log('Headless', pkg.version, 'hidden and unfocused', JSON.stringify(status));
    }
    if (values['load-optimizer']) {
        const {runLoadSmoke} = await import('./tests/model_load_optimizer_smoke.mjs');
        const version = await evaluate('Blockbench.version');
        assert.equal(version, pkg.version);
        console.log('Model Load Optimizer', version, JSON.stringify(await runLoadSmoke(evaluate, until, plugin)));
        const {runLoadThumbnailSmoke} = await import('./tests/model_load_thumbnail_smoke.mjs');
        console.log('Model Load Thumbnail', version, JSON.stringify(await runLoadThumbnailSmoke(evaluate, plugin)));
        const {runLoadUVSmoke} = await import('./tests/model_load_uv_smoke.mjs');
        console.log('Model Load UV', version, JSON.stringify(await runLoadUVSmoke(evaluate, plugin)));
        const {runLoadTextureSmoke} = await import('./tests/model_load_texture_smoke.mjs');
        console.log('Model Load Texture', version, JSON.stringify(await runLoadTextureSmoke(evaluate, plugin)));
        return;
    }
    await evaluate("new Plugin().loadFromFile({path: " + JSON.stringify(plugin) + "}, false)");
    const loaded = await evaluate("({version: Blockbench.version, plugin: !!window.__mcmo_api, errors: (window.ErrorLog || []).slice()})");
    assert.equal(loaded.version, pkg.version);
    assert.equal(loaded.plugin, true, 'Plugin must run its onload handler');
    if (values['paint-vue-only']) {
        const {runPaintUVOverlaySmoke} = await import('./tests/mcmo_vue_smoke.mjs');
        console.log('Paint UV overlay', JSON.stringify(await runPaintUVOverlaySmoke(evaluate, until)));
        const {runVueSmoke} = await import('./tests/mcmo_vue_smoke.mjs');
        const vue = await runVueSmoke(evaluate, until);
        console.log('Vue panels', JSON.stringify({nativeRows: vue.native.list.icons,
            optimizedRows: vue.optimized.list.icons, paintFaces: vue.optimized.uv.paintOverlay.faces,
            canvasFaces: vue.optimized.uv.paintOverlay.canvasFaces, pixels: vue.optimized.uv.paintOverlay.pixels,
            restored: vue.restored}));
        const {runPaintModeSmoke} = await import('./tests/mcmo_paint_mode_smoke.mjs');
        console.log('Paint mode', JSON.stringify(await runPaintModeSmoke(evaluate, until)));
        return;
    }
    const waitForSchedule = (check, label) => until(async () => {
        if (!values.headless && await evaluate('document.hidden')) await request('Page.bringToFront');
        return check();
    }, label);
    async function runMergedSmoke() {
        const {runAnimateModeSmoke} = await import('./tests/mcmo_animate_mode_smoke.mjs');
        console.log('Animation mode', JSON.stringify(await runAnimateModeSmoke(evaluate, waitForSchedule)));
        const {runDisplayModeSmoke} = await import('./tests/mcmo_display_mode_smoke.mjs');
        console.log('Display and pose', JSON.stringify(await runDisplayModeSmoke(evaluate, until)));
    }
    if (values['merged-only']) return runMergedSmoke();
    const {runVueSmoke} = await import('./tests/mcmo_vue_smoke.mjs');
    const panels = await runVueSmoke(evaluate, until);
    console.log('Vue panels', JSON.stringify(panels));
    const counter = await evaluate(`(async () => {
        const readout = () => document.querySelector('#status_bar > #mcmo_fps_counter');
        const count = () => Blockbench.events.render_frame.length;
        const initialCount = count();
        const native = readout()?.nextElementSibling;
        if (!native || native.style.display !== 'none' || !/FPS/.test(native.textContent)) throw Error('Native counter not found');
        const toggle = enabled => {
            BarItems.mcmo_settings.click();
            Dialog.open.setFormValues({elapsed_fps: enabled});
            Dialog.open.confirm();
        };
        toggle(false);
        const off = !readout() && native.style.display !== 'none' && count() === initialCount - 1;
        const previousProgress = Prop.progress;
        Prop.progress = .5;
        await Vue.nextTick();
        toggle(true);
        Prop.progress = previousProgress;
        await Vue.nextTick();
        const on = readout()?.nextElementSibling === native && native.style.display === 'none' && count() === initialCount;
        document.dispatchEvent(new Event('visibilitychange'));
        const reset = readout()?.textContent === '— FPS' && window.__mcmo_api.getStats().frameRate === null;
        window.mcmoNativeFPS = native;
        return {off, on, reset};
    })()`);
    assert.deepEqual(counter, {off: true, on: true, reset: true});
    console.log('Frame counter', JSON.stringify(counter));
    const {runUVTimelineSmoke} = await import('./tests/mcmo_uv_timeline_smoke.mjs');
    console.log('UV and keyframes', JSON.stringify(await runUVTimelineSmoke(evaluate, until)));
    const {runHoverSmoke} = await import('./tests/mcmo_hover_smoke.mjs');
    console.log('Cube hover', JSON.stringify(await runHoverSmoke(evaluate, until)));
    const {runPrecisionSmoke} = await import('./tests/mcmo_precision_smoke.mjs');
    console.log('Precision tools', JSON.stringify(await runPrecisionSmoke(evaluate, until)));
    const {runScheduleSmoke} = await import('./tests/mcmo_schedule_smoke.mjs');
    // The scheduler test measures real RAF delivery. A hidden Electron
    // document can suspend RAF even with background timer throttling disabled.
    if (!values.headless && await evaluate('document.hidden')) await request('Page.bringToFront');
    console.log('Preview scheduling', JSON.stringify(await runScheduleSmoke(evaluate, waitForSchedule)));
    const {runGroupBatchesSmoke} = await import('./tests/mcmo_group_batches_smoke.mjs');
    console.log('Grouped VBO', JSON.stringify(await runGroupBatchesSmoke(evaluate, until)));
    const {runBulkSmoke} = await import('./tests/mcmo_bulk_smoke.mjs');
    console.log('Bulk VBO', JSON.stringify(await runBulkSmoke(evaluate, until)));
    const {runBulkTransformSmoke} = await import('./tests/mcmo_bulk_transform_smoke.mjs');
    console.log('Bulk tools', JSON.stringify(await runBulkTransformSmoke(evaluate, until)));
    const {runTransformActionsSmoke} = await import('./tests/mcmo_transform_actions_smoke.mjs');
    console.log('Transform actions', JSON.stringify(await runTransformActionsSmoke(evaluate, until)));
    const {runScaleDialogSmoke} = await import('./tests/mcmo_scale_dialog_smoke.mjs');
    console.log('Scale dialog', JSON.stringify(await runScaleDialogSmoke(evaluate, until)));
    const {runBedrockScaleSmoke} = await import('./tests/mcmo_bedrock_scale_smoke.mjs');
    console.log('Bedrock scale', JSON.stringify(await runBedrockScaleSmoke(evaluate, waitForSchedule, request)));
    const {runSizeSliderSmoke} = await import('./tests/mcmo_size_slider_smoke.mjs');
    console.log('Size sliders', JSON.stringify(await runSizeSliderSmoke(evaluate, until)));
    const {runSelectCopySmoke} = await import('./tests/mcmo_select_copy_smoke.mjs');
    console.log('Select and duplicate', JSON.stringify(await runSelectCopySmoke(evaluate, until)));
    const {runDeleteSmoke} = await import('./tests/mcmo_delete_smoke.mjs');
    console.log('Delete actions', JSON.stringify(await runDeleteSmoke(evaluate, until)));
    const {runPreviewOptionsSmoke} = await import('./tests/mcmo_preview_options_smoke.mjs');
    console.log('Preview options', JSON.stringify(await runPreviewOptionsSmoke(evaluate, until)));
    const {runCullingSmoke} = await import('./tests/mcmo_culling_smoke.mjs');
    console.log('Frustum culling', JSON.stringify(await runCullingSmoke(evaluate, until)));
    const {runPaintModeSmoke} = await import('./tests/mcmo_paint_mode_smoke.mjs');
    console.log('Paint mode', JSON.stringify(await runPaintModeSmoke(evaluate, until)));
    await runMergedSmoke();
    await evaluate(String.raw`(() => {
        newProject(Formats.free);
        // Native MSAA can vary along alpha-tested edges on repeated identical
        // draws. Use Blockbench's non-MSAA preview for deterministic readback.
        const preview = new Preview({id: 'mcmo_smoke', antialias: false});
        preview.fullscreen();
        preview.occupyTransformer();
        preview.controls.update();
        Preview.split_screen.previews[0] = preview;
        const renderer = preview.renderer, scene = Canvas.scene;
        const gl = renderer.getContext(), original = renderer.render, raycast = preview.raycast;
        const css = preview.css_renderer?.render;
        for (let i = 0; i < 1000; i++) {
            const from = [i % 10 - 5, Math.floor(i / 10) % 10 - 5, Math.floor(i / 100) - 5];
            new Cube({from, to: from.map(n => n + 0.9), color: 0}).init();
        }
        Canvas.updateAll();
        const draw = () => renderer.render(scene, preview.camera);
        draw();
        const snapshot = Cube.all.map(c => {
            const m = c.mesh;
            return {c, m, parent: m.parent, geometry: m.geometry, material: m.material,
                raycast: m.raycast, count: m.geometry.drawRange.count};
        });
        const intact = () => preview.raycast === raycast && snapshot.every(({c, m, parent, geometry, material, raycast, count}) =>
            c.mesh === m && m.parent === parent && m.geometry === geometry && m.material === material &&
            m.visible && m.raycast === raycast && m.geometry.drawRange.count === count &&
            !window.__mcmo_api.isCubeHidden(c)) && !Project.model_3d.children.some(m => m.userData.mcmo_vbo);
        function pick() {
            const rect = preview.canvas.getBoundingClientRect();
            const ndc = new THREE.Vector3(0.4, 0.4, 0.4).project(preview.camera);
            const hit = preview.raycast(new MouseEvent('click', {button: 0,
                clientX: rect.left + (ndc.x + 1) * rect.width / 2,
                clientY: rect.top + (1 - ndc.y) * rect.height / 2}));
            if (!hit?.element) throw new Error('Ray missed the model');
            return {index: Cube.all.indexOf(hit.element), face: hit.face};
        }
        const before = pick();
        let uploads;
        for (const name of ['bufferData', 'bufferSubData']) {
            const fn = gl[name];
            gl[name] = function(...args) {
                if (uploads) {
                    const alloc = name === 'bufferData', array = args[alloc ? 1 : 2];
                    const bytes = typeof array === 'number' ? array : args[4] ? args[4] * array.BYTES_PER_ELEMENT :
                        array.byteLength - (args[3] || 0) * array.BYTES_PER_ELEMENT;
                    uploads.push({alloc, index: args[0] === gl.ELEMENT_ARRAY_BUFFER, bytes});
                }
                return fn.apply(this, args);
            };
        }
        function pixels() {
            const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
            if (!w || !h) throw new Error('Empty viewport');
            const bytes = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            return new Uint32Array(bytes.buffer);
        }
        function compare(label) {
            // Render the cache first, so a native traversal cannot repair stale matrices.
            let visits = 0;
            const undo = Cube.all.map(cube => {
                const m = cube.mesh, fn = m.updateMatrixWorld, own = Object.hasOwn(m, 'updateMatrixWorld');
                m.updateMatrixWorld = function(...args) { visits++; return fn.apply(this, args); };
                return () => { if (own) m.updateMatrixWorld = fn; else delete m.updateMatrixWorld; };
            });
            try {
                uploads = [];
                draw();
                const updates = uploads;
                uploads = null;
                const cached = {calls: renderer.info.render.calls, visits};
                const a = pixels();
                visits = 0;
                original.call(renderer, scene, preview.camera);
                const native = {calls: renderer.info.render.calls, visits};
                const b = pixels();
                let difference = 0;
                for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) difference++;
                return {label, cached, native, difference, pixels: a.length, updates,
                    stats: window.__mcmo_api.getStats()};
            } finally {
                uploads = null;
                undo.forEach(fn => fn());
            }
        }
        function orbit() {
            const cam = preview.camera, target = preview.controls.target;
            const pos = cam.position.clone(), q = cam.quaternion.clone();
            uploads = [];
            for (let i = 0; i < 10; i++) {
                cam.position.sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.04).add(target);
                cam.lookAt(target);
                draw();
            }
            cam.position.copy(pos);
            cam.quaternion.copy(q);
            cam.updateMatrixWorld();
            const list = uploads;
            uploads = null;
            return list;
        }
        function select(index) {
            const cube = Cube.all[index];
            document.getElementById(cube.uuid).querySelector(':scope > .outliner_object').click();
            TickUpdates.Run();
            if (Cube.selected.length !== 1 || Cube.selected[0] !== cube) throw new Error('Outliner click failed');
        }
        function resize() {
            const cube = Cube.all[before.index];
            Undo.initEdit({elements: [cube], groups: []});
            cube.to[0] += 0.15;
            Canvas.updateView({elements: [cube], element_aspects: {geometry: true, uv: true}, selection: true});
            Undo.finishEdit('Resize');
        }
        window.testView = {before, pick, draw, compare, select, orbit, resize, intact, preview, original, css,
            project: Project, initialX: Cube.all[before.index].to[0]};
    })()`);
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'optimization');
    await wait(200);
    const baseline = await evaluate(`({
        frame: testView.compare('static'), before: testView.before, after: testView.pick(),
        intact: testView.intact(), orbitUploads: testView.orbit()
    })`);
    assert.deepEqual(baseline.after, baseline.before);
    assert.ok(baseline.intact);
    assert.equal(baseline.frame.stats.activeCubes, 1000);
    assert.equal(baseline.frame.stats.batches, 1);
    assert.equal(baseline.frame.cached.visits, 0);
    assert.equal(baseline.frame.native.visits, 1000);
    assert.equal(baseline.frame.native.calls - baseline.frame.cached.calls, 999);
    assert.deepEqual(baseline.orbitUploads, []);
    const frames = [baseline.frame];
    async function frame(label, action, active) {
        const result = await evaluate(`(() => {
            const t = testView, cube = Cube.all[t.before.index];
            ${action}
            return t.compare(${JSON.stringify(label)});
        })()`);
        frames.push(result);
        if (active != null) assert.equal(result.stats.activeCubes, active, JSON.stringify(result));
        return result;
    }
    const selection = await frame('outliner', `
        t.preview.canvas.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, button: 1, buttons: 4, clientX: 10, clientY: 10}));
        if (document.querySelector('.mcmo_outliner_navigation_mask')) throw new Error('Outliner covered');
        document.dispatchEvent(new PointerEvent('pointercancel', {bubbles: true, button: 1}));
        window.dispatchEvent(new Event('blur'));
        t.select(t.before.index);
    `, 999);
    assert.ok(selection.updates.some(u => u.index && !u.alloc && u.bytes === 72), JSON.stringify(selection));
    const exerciseDrag = async resize => evaluate(`(() => {
        const t = testView, canvas = t.preview.canvas, camera = t.preview.camera;
        const resize = ${resize};
        if (resize) {
            BarItems.resize_tool.select();
            TickUpdates.Run();
            t.draw();
        }
        const gizmo = Transformer.children.find(o => o.pickers?.children.length && o.visible)
            || Transformer.children.find(o => o.pickers?.children.length);
        if (!gizmo || !Transformer.visible) throw new Error('Transform handles unavailable');
        const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
        const world = Transformer.getWorldPosition(new THREE.Vector3()).project(camera);
        const rect = canvas.getBoundingClientRect();
        let hit;
        for (let y = -54; y <= 54 && !hit; y += 3) {
            for (let x = -54; x <= 54 && !hit; x += 3) {
                const clientX = Math.round(rect.left + (world.x + 1) * rect.width / 2) + x;
                const clientY = Math.round(rect.top + (1 - world.y) * rect.height / 2) + y;
                pointer.set(2*(clientX-rect.left)/rect.width-1, 1-2*(clientY-rect.top)/rect.height);
                ray.setFromCamera(pointer, camera);
                const first = ray.intersectObjects(gizmo.pickers.children, true)[0];
                if (first?.object.name === 'X') hit = {clientX, clientY};
            }
        }
        if (!hit) throw new Error('No native handle hit');
        const down = {...hit, bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 7, isPrimary: true};
        canvas.dispatchEvent(new PointerEvent('pointermove', {...down, buttons: 0}));
        canvas.dispatchEvent(new MouseEvent('mousemove', {...down, buttons: 0}));
        canvas.dispatchEvent(new PointerEvent('pointerdown', down));
        canvas.dispatchEvent(new MouseEvent('mousedown', down));
        const started = !!Transformer.dragging;
        const hover = () => window.__mcmo_api.getStats().hover;
        const editsBefore = window.__mcmo_api.getStats().edits;
        const updateSelectionBefore = window.updateSelection;
        const nativeMoves = hover().nativeMoves;
        const caster = t.preview.raycaster, originalIntersect = caster.intersectObjects;
        let tested = 0, dragMoves = 0;
        caster.intersectObjects = function(objects, ...args) {
            tested += objects.length;
            return originalIntersect.call(this, objects, ...args);
        };
        try {
            for (const dx of [5, 32, 50]) {
                canvas.dispatchEvent(new MouseEvent('mousemove', {...down, clientX: hit.clientX + dx, clientY: hit.clientY + dx / 2}));
                if (hover().path === 'transform') dragMoves++;
            }
        } finally {
            delete caster.intersectObjects;
        }
        const drag = {dragMoves, tested, fallbacks: hover().nativeMoves - nativeMoves, edit: !!Undo.current_save};
        const editsAfter = window.__mcmo_api.getStats().edits;
        if (window.updateSelection !== updateSelectionBefore) throw Error('Leaked drag selection hook');
        if (editsBefore.builds !== editsAfter.builds || editsBefore.boundsBuilds !== editsAfter.boundsBuilds) {
            throw Error('Drag rebuilt a model or hover index');
        }
        if (typeof TransformerModule !== 'undefined' && TransformerModule.modules?.edit && (
            editsAfter.localDrags <= editsBefore.localDrags || editsAfter.skippedSelection !== editsBefore.skippedSelection ||
            editsAfter.skippedHighlight !== editsBefore.skippedHighlight)) {
            throw Error('Drag refreshed the full selection ' + JSON.stringify({started, resize, drag, axis: Transformer.axis,
                count: Outliner.selected.length, tool: Toolbox.selected.id, editsBefore, editsAfter}));
        }
        document.dispatchEvent(new PointerEvent('pointercancel', {...down, pointerId: 8, button: -1}));
        const unrelated = !!Transformer.dragging;
        document.dispatchEvent(new PointerEvent('pointercancel', {...down, button: -1}));
        if (resize) {
            BarItems.move_tool.select();
            TickUpdates.Run();
            t.draw();
        }
        return {started, unrelated, drag, stuck: !!(Transformer.dragging || Transformer.was_clicked), undoOpen: !!Undo.current_save};
    })()`);
    const recovery = await exerciseDrag(false);
    assert.deepEqual(recovery, {started: true, unrelated: true, stuck: false, undoOpen: false,
        drag: {dragMoves: 3, tested: 0, fallbacks: 0, edit: true}});
    if (await evaluate('!!window.TransformerModule?.modules?.edit')) assert.deepEqual(await exerciseDrag(true), recovery);
    await frame('switch selection', 't.select((t.before.index + 1) % Cube.all.length);', 999);
    await frame('edit selected', 't.select(t.before.index); t.resize();', 999);
    await frame('deselect', 'unselectAll(); TickUpdates.Run();', 1000);
    const edit = await frame('edit cached', 't.resize();', 1000);
    assert.ok(edit.updates.some(u => !u.index && !u.alloc && u.bytes === 288), JSON.stringify(edit));
    assert.ok(!edit.updates.some(u => u.alloc || u.bytes > 288), JSON.stringify(edit));
    const undo = await frame('undo', 'Undo.undo(); TickUpdates.Run();', 1000);
    const size = () => evaluate('Cube.all[testView.before.index].to[0] - testView.initialX');
    assert.ok(Math.abs(await size() - 0.15) < 0.00001);
    const redo = await frame('redo', 'Undo.redo(); TickUpdates.Run();', 1000);
    for (const [previous, current] of [[edit, undo], [undo, redo]]) {
        const a = previous.stats.edits, b = current.stats.edits;
        assert.equal(b.builds, a.builds, 'Local undo/redo rebuilt VBOs');
        assert.equal(b.boundsBuilds, a.boundsBuilds, 'Local undo/redo rebuilt the hover index');
        assert.equal(b.updates - a.updates, 1, 'Local undo/redo must update only the edited cube');
    }
    for (const step of [undo, redo]) {
        assert.ok(step.updates.some(u => !u.index && !u.alloc && u.bytes === 288), JSON.stringify(step));
        assert.ok(step.updates.every(u => !u.alloc && u.bytes <= 288), JSON.stringify(step));
    }
    assert.ok(Math.abs(await size() - 0.30) < 0.00001);
    await frame('hide', 'cube.visibility = false; cube.preview_controller.updateVisibility(cube);', 999);
    await frame('show', 'cube.visibility = true; cube.preview_controller.updateVisibility(cube);', 1000);
    await frame('add', 't.extra = new Cube({from: [6,0,0], to: [7,1,1], color: 0}).init();', 1001);
    await frame('remove', 't.extra.remove();', 1000);
    const precision = await frame('vertex snap', 'BarItems.vertex_snap_tool.select();', 1000);
    assert.ok(precision.cached.calls < precision.native.calls);
    await frame('move tool', 'BarItems.move_tool.select();', 1000);
    assert.ok(await evaluate('testView.intact()'), 'Original meshes must survive editing');
    await evaluate('newProject(Formats.free);');
    assert.equal(await evaluate('window.__mcmo_api.isEnabled()'), false);
    await evaluate('testView.project.select()');
    await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'project reactivation');
    await frame('reopened', 't.draw();', 1000);
    async function switchLayout(mode, views) {
        await evaluate('Preview.split_screen.setMode(' + JSON.stringify(mode) + ')');
        // Hidden Electron windows can stop requesting frames after a layout
        // change. Drive the same post-render notification in that case.
        await until(() => evaluate(`(() => {
            if (document.hidden) Blockbench.dispatchEvent('render_frame', {});
            return window.__mcmo_api.getStats().views === ${views};
        })()`), mode + ' preview layout');
    }
    await switchLayout('double_horizontal', 2);
    const split = await evaluate(`(() => {
        const a = testView.preview;
        const b = Preview.all.find(p => p.canvas.isConnected && p !== a);
        const render = p => p.renderer.render(Canvas.scene, p.camera);
        render(a);
        render(b);
        const gl = b.renderer.getContext(), sub = gl.bufferSubData;
        const spans = [];
        gl.bufferSubData = function(target, offset, data, first, count) {
            if (target === gl.ARRAY_BUFFER) spans.push([offset, count ? count * data.BYTES_PER_ELEMENT : data.byteLength]);
            return sub.apply(this, arguments);
        };
        try {
            const resize = i => {
                const c = Cube.all[i];
                c.to[1] += 0.1;
                c.preview_controller.updateGeometry(c);
                render(a);
            };
            resize(4);
            resize(9);
            render(b);
            return {spans, calls: b.renderer.info.render.calls};
        } finally {
            gl.bufferSubData = sub;
        }
    })()`);
    assert.ok(split.calls < 50 && split.spans.some(([offset, bytes]) => offset === 4 * 288 && bytes === 6 * 288),
        'Second viewport must catch up both pending edits: ' + JSON.stringify(split));
    await switchLayout('single', 1);
    await frame('split edits', 't.draw();', 1000);
    await frame('cutout texture', `
        const tex = t.texture = new Texture({name: 'vbo-test.png'}).add(false);
        tex.width = tex.height = 16;
        tex.ctx.fillStyle = '#7bb58c';
        tex.ctx.fillRect(0, 0, 16, 16);
        tex.ctx.clearRect(0, 0, 6, 6);
        tex.getMaterial().uniforms.map.value.needsUpdate = true;
        for (const c of Cube.all) {
            for (const f of Object.values(c.faces)) {
                f.texture = tex.uuid;
                f.uv = [0, 0, 16, 16];
            }
            c.preview_controller.updateFaces(c);
            c.preview_controller.updateUV(c);
        }
        window.__mcmo_api.invalidate();
    `, 1000);
    const uv = await frame('UV edit', `
        for (const f of Object.values(cube.faces)) f.uv = [1, 1, 3, 3];
        cube.preview_controller.updateUV(cube);
    `, 1000);
    assert.ok(uv.updates.some(u => !u.alloc && u.bytes === 192), JSON.stringify(uv));
    await frame('mixed transparency', `
        t.glass = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 0.4),
            new THREE.MeshBasicMaterial({color: 0x8899ff, opacity: 0.5, transparent: true}));
        Canvas.scene.add(t.glass);
    `, 0);
    await frame('remove glass', `
        Canvas.scene.remove(t.glass);
        t.glass.geometry.dispose();
        t.glass.material.dispose();
    `, 1000);
    // compare() wraps every Cube's updateMatrixWorld to count visits.
    // Real translucency with custom transforms must preserve native sort.
    // mcmo_bulk_smoke covers the corresponding stock accelerated path.
    await frame('alpha change', `
        t.texture.ctx.clearRect(0, 0, 16, 16);
        t.texture.ctx.fillStyle = 'rgba(80,40,200,0.5)';
        t.texture.ctx.fillRect(0, 0, 16, 16);
        t.texture.getMaterial().uniforms.map.value.needsUpdate = true;
    `, 0);
    await frame('opaque again', `
        t.texture.ctx.fillStyle = '#7bb58c';
        t.texture.ctx.fillRect(0, 0, 16, 16);
        t.texture.getMaterial().uniforms.map.value.needsUpdate = true;
    `, 1000);
    await frame('additive blending', 't.texture.getMaterial().blending = THREE.AdditiveBlending;', 0);
    await frame('restore materials', `
        for (const c of Cube.all) {
            for (const f of Object.values(c.faces)) f.texture = false;
            c.preview_controller.updateFaces(c);
        }
        window.__mcmo_api.invalidate();
    `, 1000);
    await evaluate('BarItems.mcmo_restore_model.click()');
    await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore');
    const restored = await evaluate(`({
        intact: testView.intact(), renderer: testView.preview.renderer.render === testView.original,
        css: testView.preview.css_renderer?.render === testView.css, errors: (window.ErrorLog || []).slice()
    })`);
    assert.deepEqual(restored, {intact: true, renderer: true, css: true, errors: []});
    await evaluate(`(() => {
        const t = testView;
        t.uv = UVEditor.vue.getDisplayedUVElements;
        t.uvRender = UVEditor.vue.$options.render;
        t.timelineRender = Timeline.vue.$options.render;
        t.nativeMove = t.preview.mousemove;
        t.nativeGizmo = t.preview.orbit_gizmo?.update;
        t.nativeFacing = WinterskyScene.updateFacingRotation;
        t.editMethods = () => [Cube.preview_controller.updateSelection, Cube.preview_controller.updateVisibility,
            Cube.preview_controller.updateHighlight, Undo.loadSave, Canvas.updateVisibility, window.updateSelection,
            window.TransformerModule?.modules?.edit?.onMove];
        t.beforeEditMethods = t.editMethods();
        t.listenerCount = () => (Cube.preview_controller.events.update_highlight || []).length;
        t.inactiveListeners = t.listenerCount();
        BarItems.mcmo_optimize_model.click();
    })()`);
    await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'reactivation');
    const unloaded = await evaluate(`(() => {
        const t = testView;
        t.draw();
        document.querySelector('#mcmo_floating_widget [data-mcmo="uv"]').click();
        const uvInstalled = t.uv !== UVEditor.vue.getDisplayedUVElements;
        const panelsInstalled = t.uvRender !== UVEditor.vue.$options.render && t.timelineRender !== Timeline.vue.$options.render;
        const subscribed = t.listenerCount() === t.inactiveListeners + 1;
        Plugins.registered.multi_cube_mesh_optimizer.unload();
        return {
            uvInstalled, subscribed, nativeUV: t.uv === UVEditor.vue.getDisplayedUVElements,
            nativeMove: t.preview.mousemove === t.nativeMove,
            nativeEdits: t.editMethods().every((method, i) => method === t.beforeEditMethods[i]),
            nativeCamera: t.preview.orbit_gizmo?.update === t.nativeGizmo &&
                WinterskyScene.updateFacingRotation === t.nativeFacing,
            nativeFPS: !document.getElementById('mcmo_fps_counter') && mcmoNativeFPS.isConnected &&
                mcmoNativeFPS.style.display !== 'none',
            panelsInstalled, nativePanels: t.uvRender === UVEditor.vue.$options.render &&
                t.timelineRender === Timeline.vue.$options.render && !Timeline.vue.$options.components['mcmo-track'],
            listeners: t.listenerCount() === t.inactiveListeners,
            renderer: t.preview.renderer.render === t.original, css: t.preview.css_renderer?.render === t.css,
            cleaned: !window.__mcmo_api && !document.getElementById('mcmo_floating_widget'),
            errors: (window.ErrorLog || []).slice()
        };
    })()`);
    assert.deepEqual(unloaded, {uvInstalled: true, subscribed: true, nativeUV: true, listeners: true,
        panelsInstalled: true, nativePanels: true, nativeMove: true, nativeEdits: true, nativeCamera: true, nativeFPS: true,
        renderer: true, css: true, cleaned: true, errors: []});
    assert.ok(!logs.some(line => line.includes('mcmo_') && line.includes('duplicate ID')));
    const changed = frames.filter(f => f.difference);
    assert.deepEqual(changed, [], 'Cached rendering must match native pixels');
    console.log(JSON.stringify({version: loaded.version, baseline, split, recovery, selectionUploads: selection.updates.filter(u => !u.alloc),
        editUploads: edit.updates, matched: frames.map(f => f.label), restored, unloaded}, null, 2));
}

try {
    await runSmoke();
} catch (error) {
    if (ws?.readyState === WebSocket.OPEN) {
        try {
            console.error(await evaluate(`({
                version: Blockbench.version, enabled: window.__mcmo_api?.isEnabled(),
                cubeCount: Cube.all.length, mode: Modes.id, tool: Toolbox.selected?.id,
                status: document.querySelector('#mcmo_floating_widget')?.textContent,
                visibility: document.visibilityState, stats: window.__mcmo_api?.getStats(),
                errors: (window.ErrorLog || []).slice()
            })`));
        } catch {}
    }
    console.error(logs.join('').slice(-5000));
    throw error;
} finally {
    for (const item of pending.values()) clearTimeout(item.timer);
    pending.clear();
    if (ws) ws.close();
    if (child.exitCode === null) child.kill();
    await closed;
    // Remove only the profile created by this test, after Electron closes.
    if (dirname(userData) === tempRoot && /^mcmo-smoke-[a-zA-Z0-9]{6}$/.test(basename(userData)) &&
        existsSync(userData) && realpathSync(userData) === userData) {
        // GPU and storage subprocesses can hold locks briefly on Windows.
        await rm(userData, {recursive: true, force: true, maxRetries: 5, retryDelay: 200})
            .catch(error => console.warn('Temporary profile cleanup:', error.message));
    }
}
