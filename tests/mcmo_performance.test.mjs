import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import Vue from 'vue/dist/vue.common.js';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
function findNode(file, predicate) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    let found;
    function visit(node) {
        if (!found && predicate(node)) found = node;
        if (!found) ts.forEachChild(node, visit);
    }
    visit(source);
    assert.ok(found, 'Source declaration missing in ' + file);
    return found;
}
function loadFunctions(context, file, names) {
    for (const name of names) {
        const node = findNode(file, node => ts.isFunctionDeclaration(node) && node.name?.text === name);
        vm.runInContext(node.getText().replace(/^export\s+/, ''), context);
    }
}
function member(file, owner, name) {
    const node = findNode(file, node => ts.isPropertyAssignment(node)
        && node.name.getText() === owner && ts.isObjectLiteralExpression(node.initializer)
        && node.initializer.properties.some(p => p.name?.getText() === name));
    return node.initializer.properties.find(p => p.name?.getText() === name).getText();
}
function optionsMember(file, owner, name, globals = {}) {
    return vm.runInNewContext('({' + member(file, owner, name) + '})', globals)[name];
}
const noop = () => {};
function fakeTimers() {
    let next = 0;
    const callbacks = new Map();
    return {
        callbacks,
        setTimeout(fn) { const id = ++next; callbacks.set(id, fn); return id; },
        clearTimeout(id) { callbacks.delete(id); },
        requestIdleCallback(fn) { return this.setTimeout(fn); },
        drain() {
            let limit = 1000;
            while (callbacks.size && --limit) {
                const [id, fn] = callbacks.entries().next().value;
                callbacks.delete(id);
                fn();
            }
            assert.ok(limit, 'Task queue must settle');
        }
    };
}
function taskContext() {
    const timers = fakeTimers();
    const context = vm.createContext({
        console, update_timers: new Map(),
        Project: {name: 'untitled'},
        mcmo_project_identity: new WeakMap(), mcmo_project_identity_counter: 0,
        setTimeout: timers.setTimeout.bind(timers), clearTimeout: timers.clearTimeout.bind(timers),
        requestIdleCallback: timers.requestIdleCallback.bind(timers)
    });
    loadFunctions(context, 'mcmo_src/01_core_utils.js', ['safe', 'normalizeDelay', 'cancelTimer', 'scheduleUpdateTimer', 'cancelUpdateTimer']);
    loadFunctions(context, 'mcmo_src/08_model_lifecycle.js', ['getMCMOProjectKey']);
    return {context, timers};
}

test('task keys coalesce independently and reject cancelled or foreign-project callbacks', () => {
    const {context: c, timers} = taskContext();
    const calls = [];
    c.scheduleUpdateTimer(() => calls.push('undo'), 20, 'undo_visual');
    c.scheduleUpdateTimer(() => calls.push('obsolete'), 10, 'selection_sync');
    const cancelled = Array.from(timers.callbacks.values())[1];
    c.scheduleUpdateTimer(() => calls.push('selection'), 10, 'selection_sync');
    cancelled();
    timers.drain();
    assert.deepEqual(calls, ['undo', 'selection']);
    c.scheduleUpdateTimer(() => calls.push('foreign'), 10);
    c.Project = {name: 'untitled'};
    timers.drain();
    assert.deepEqual(calls, ['undo', 'selection']);
    c.scheduleUpdateTimer(() => calls.push('cancelled'), 0);
    const delayed = Array.from(timers.callbacks.values())[0];
    c.cancelUpdateTimer();
    delayed();
    assert.equal(c.update_timers.size, 0);
    assert.equal(calls.length, 2);
});

function pickContext() {
    const {context: c, timers} = taskContext();
    const rebuilds = [];
    Object.assign(c, {
        state: {enabled: true, settings: {async_pick_enabled: true}},
        async_pick_index: [], last_async_pick_index: [], async_pick_spatial_index: null,
        async_pick_build_token: 0, async_pick_active_build_token: 0,
        async_pick_spatial_build_token: 0, async_pick_spatial_build_timer: null,
        async_pick_timer: null, async_pick_rebuild_scheduled: false, async_pick_rebuild_pending: false,
        mcmo_pick_index_rebuilding: false, hover_rebuild_pending_until: 0,
        nowMs: () => 0, getNavigationWorkDeferDelay: () => 0,
        shouldUseAnimationProxyMode: () => false, getTHREE: () => ({}),
        getPickIndexSyncRefreshLimit: () => 96,
        noteAsyncPickIndexMutating: noop, updateFloatingWidget: noop,
        rememberAsyncPickIndexSnapshot: noop, setHoverRecoveryWindow: noop,
        refreshAsyncPickIndexHistoryForCubes: noop, schedulePostBlockHoverRefresh: noop,
        scheduleAsyncPickIndexHistoryClear: noop, log: noop,
        scheduleAsyncPickIndexRebuild: (...args) => rebuilds.push(args),
        makeAsyncPickIndexItem: cube => ({cube, x: cube.x,
            worldBBox: {min: {x: cube.x, y: 0, z: 0}, max: {x: cube.x + 1, y: 1, z: 1}}})
    });
    loadFunctions(c, 'mcmo_src/05_async_pick.js', [
        'createAsyncPickSpatialBuilder', 'prepareAsyncPickSpatialBuilder', 'getAsyncPickCellKey',
        'appendAsyncPickSpatialItem', 'finishAsyncPickSpatialBuilder', 'invalidateAsyncPickSpatialIndex',
        'scheduleAsyncPickSpatialIndexRebuild', 'refreshAsyncPickIndexForCubes', 'buildAsyncPickIndexAsync',
        'getRayBoxInterval', 'collectAsyncPickSpatialCandidates'
    ]);
    return {c, timers, rebuilds};
}

test('commands survive suspended frames and ignore late, superseded or foreign-project work', () => {
    const {context: c, timers} = taskContext();
    const frames = fakeTimers();
    Object.assign(c, {
        mcmo_command_epoch: 0, mcmo_command_timer: null, mcmo_command_raf: null,
        requestAnimationFrame: frames.setTimeout.bind(frames),
        cancelAnimationFrame: frames.clearTimeout.bind(frames)
    });
    loadFunctions(c, 'mcmo_src/vbo/header.js', ['cancelFrame', 'cancelTimer', 'getMCMOProjectKey']);
    loadFunctions(c, 'mcmo_src/vbo/ui.js', ['cancelMCMOCommand', 'afterMCMOProgressPaint']);
    const calls = [];
    c.afterMCMOProgressPaint(() => calls.push('fallback'));
    const lateFrame = Array.from(frames.callbacks.values())[0];
    timers.drain();
    lateFrame();
    timers.drain();
    assert.deepEqual(calls, ['fallback']);
    c.afterMCMOProgressPaint(() => calls.push('superseded'));
    c.afterMCMOProgressPaint(() => calls.push('latest'));
    frames.drain();
    timers.drain();
    assert.deepEqual(calls, ['fallback', 'latest']);
    c.afterMCMOProgressPaint(() => calls.push('foreign'));
    c.Project = {name: 'untitled'};
    timers.drain();
    c.afterMCMOProgressPaint(() => calls.push('cancelled'));
    c.cancelMCMOCommand();
    timers.drain();
    frames.drain();
    assert.deepEqual(calls, ['fallback', 'latest']);
});

test('spatial bounds yield before scanning the full model and retain ray candidates', () => {
    const {c} = pickContext();
    let reads = 0;
    const items = Array.from({length: 4096}, (_, x) => ({
        get worldBBox() { reads++; return {min: {x, y: 0, z: 0}, max: {x: x + 1, y: 1, z: 1}}; }
    }));
    const builder = c.createAsyncPickSpatialBuilder(items);
    assert.equal(reads, 0, 'Creating a builder must not scan bounds');
    assert.equal(c.prepareAsyncPickSpatialBuilder(builder), false);
    assert.ok(reads > 0 && reads <= 256);
    while (!c.prepareAsyncPickSpatialBuilder(builder)) {}
    items.forEach(item => c.appendAsyncPickSpatialItem(builder, item));
    c.async_pick_spatial_index = c.finishAsyncPickSpatialBuilder(builder);
    const candidates = c.collectAsyncPickSpatialCandidates(items, {
        origin: {x: 512.5, y: -1, z: 0.5}, direction: {x: 0, y: 1, z: 0}
    });
    assert.ok(candidates.includes(items[512]));
    assert.ok(candidates.length < items.length);
    const invalid = c.createAsyncPickSpatialBuilder([{}]);
    c.prepareAsyncPickSpatialBuilder(invalid);
    assert.equal(c.finishAsyncPickSpatialBuilder(invalid), null);
});

test('local edits invalidate an unfinished full pick build before it can publish stale entries', () => {
    const {c, timers, rebuilds} = pickContext();
    const cubes = Array.from({length: 600}, (_, x) => ({x, mesh: {}}));
    c.async_pick_index = cubes.map(c.makeAsyncPickIndexItem);
    c.buildAsyncPickIndexAsync(cubes);
    assert.equal(c.mcmo_pick_index_rebuilding, true);
    cubes[0].x = 9000;
    c.refreshAsyncPickIndexForCubes([cubes[0]]);
    timers.drain();
    assert.equal(c.async_pick_index[0].x, 9000);
    assert.equal(c.mcmo_pick_index_rebuilding, false);
    assert.equal(rebuilds.length, 1);
    c.buildAsyncPickIndexAsync(cubes);
    timers.drain();
    assert.equal(c.async_pick_index.length, 600);
    assert.equal(c.async_pick_index[0].x, 9000);
    assert.equal(c.async_pick_spatial_index.source, c.async_pick_index);
});

test('large pick builds converge when duplicate force requests arrive mid-build', () => {
    const {c, timers} = pickContext();
    const cubes = Array.from({length: 35569}, (_, x) => ({x, mesh: {}}));
    c.buildAsyncPickIndexAsync(cubes);
    assert.equal(c.mcmo_pick_index_rebuilding, true);
    const tokenDuringBuild = c.async_pick_build_token;
    // Simulate repeated visibility/collection audits while idle slices are
    // pending. These calls must coalesce instead of cancelling the active
    // snapshot on every frame.
    for (let i = 0; i < 20; i++) c.buildAsyncPickIndexAsync(cubes);
    assert.equal(c.async_pick_build_token, tokenDuringBuild);
    timers.drain();
    assert.equal(c.mcmo_pick_index_rebuilding, false);
    assert.equal(c.async_pick_index.length, cubes.length);
    assert.equal(c.async_pick_index[35568].cube, cubes[35568]);
});

const vueVersions = [Vue];
const legacyVue = new URL('.codex-blockbench-4.12/lib/vue.min.js', root);
if (existsSync(legacyVue)) {
    const legacy = vm.createContext({module: {exports: {}}, exports: {}, setTimeout, clearTimeout, console});
    vm.runInContext(readFileSync(legacyVue, 'utf8'), legacy);
    vueVersions.push(legacy.module.exports);
}
for (const Runtime of vueVersions) {
    test('UV selection lookup follows reactive changes on Vue ' + Runtime.version, async () => {
        const file = 'js/uv/uv.js';
        const computed = optionsMember(file, 'computed', 'mappable_elements');
        const watcher = optionsMember(file, 'watch', 'mappable_elements');
        const a = {uuid: 'same', faces: {}, locked: false};
        const b = {uuid: 'same', faces: {}, locked: false};
        const panel = new Runtime({
            data: () => ({elements: [a], mappable_element_set: new Set(), pulse: 0}),
            computed: {mappable_elements: computed},
            watch: {mappable_elements: watcher}
        });
        const frames = [];
        panel.$watch(function() {
            this.pulse;
            return [this.mappable_element_set.has(a), this.mappable_element_set.has(b)];
        }, value => frames.push(value), {immediate: true});
        assert.deepEqual(frames.at(-1), [true, false]);
        const lookup = panel.mappable_element_set;
        panel.pulse++;
        await Runtime.nextTick();
        assert.equal(panel.mappable_element_set, lookup, 'Unrelated UI changes reuse the lookup');
        panel.elements.splice(0, 1, b);
        await Runtime.nextTick();
        assert.deepEqual(frames.at(-1), [false, true]);
        b.locked = true;
        await Runtime.nextTick();
        assert.deepEqual(frames.at(-1), [false, false]);
        b.locked = false;
        await Runtime.nextTick();
        assert.equal(panel.mappable_element_set.has(b), true);
        panel.elements = [];
        await Runtime.nextTick();
        assert.equal(panel.mappable_element_set.size, 0);
        panel.$destroy();
    });
}

test('outliner opener caches display tests and reacts to search/rule/structure changes', async () => {
    let scans = 0;
    const opener = optionsMember('js/outliner/outliner.js', 'computed', 'has_visible_children');
    const panel = new Vue({
        data: () => ({node: {children: [{name: 'a'}]}, options: {update_conditions: 1, search: ''}}),
        computed: {has_visible_children: opener},
        methods: {isNodeDisplayed(child) { scans++; return child.name.includes(this.options.search); }}
    });
    assert.equal(panel.has_visible_children, true);
    assert.equal(panel.has_visible_children, true);
    assert.equal(scans, 1);
    panel.options.search = 'b';
    assert.equal(panel.has_visible_children, false);
    panel.node.children.push({name: 'b'});
    assert.equal(panel.has_visible_children, true);
    const before = scans;
    panel.options.update_conditions++;
    assert.equal(panel.has_visible_children, true);
    assert.ok(scans > before);
    panel.$destroy();
});

test('Canvas deduplicates element work without changing synchronous event payloads', () => {
    const c = vm.createContext({Modes: {}, settings: {}, Blockbench: {}, Canvas: {}});
    let updates = 0, dispatched;
    c.Blockbench.dispatchEvent = (event, data) => { dispatched = data; };
    const method = findNode('js/preview/canvas.js', node => ts.isMethodDeclaration(node) && node.name?.getText() === 'updateView');
    const update = vm.runInContext('({' + method.getText() + '}).updateView', c);
    const element = {constructor: {preview_controller: {updateGeometry() { updates++; }}}};
    const options = {elements: [element, element], element_aspects: {geometry: true}};
    update(options);
    assert.equal(updates, 1);
    assert.equal(dispatched, options);
    assert.equal(options.elements.length, 2, 'Caller-owned arrays are unchanged');
});

function selectionArray(items) {
    return Object.assign(items, {
        forEachReverse(fn) { for (let i = this.length - 1; i >= 0; i--) fn(this[i], i); },
        remove(item) { const i = this.indexOf(item); if (i >= 0) this.splice(i, 1); }
    });
}
test('native selection keeps mesh and spline sub-selection refreshes, locks and deleted elements', () => {
    const c = vm.createContext({
        Project: {elements: [], selected_elements: [], mesh_selection: {}, spline_selection: {}},
        Modes: {}, Format: {}, Toolbox: {selected: {id: 'move_tool'}},
        UVEditor: {selected_element_faces: {}, vue: {_computedWatchers: {mappable_elements: {run: noop}}, mode: 'uv'}},
        Panels: {uv: {condition: false}}, Condition: () => false,
        BarItems: {cube_counter: {update: noop}, layer_opacity: {}, layer_blend_mode: {}},
        Interface: {status_bar: {vue: {updateSelectionInfo: noop}}},
        settings: {highlight_cubes: {value: false}},
        updateNslideValues: noop, updateCubeHighlights: noop,
        Canvas: {updatePivotMarker: noop}, Transformer: {updateSelection: noop},
        Preview: {all: []}, BARS: {updateConditions: noop}, MenuBar: {update: noop},
        TickUpdates: {}, Blockbench: {dispatchEvent: noop}
    });
    class Element {
        constructor(uuid) {
            Object.assign(this, {uuid, selected: true, locked: false, refreshes: 0});
            this.preview_controller = {updateSelection: el => { el.refreshes++; }};
        }
        markAsSelected() { this.selected = true; }
        unselect() {
            this.selected = false;
            const i = c.Project.selected_elements.indexOf(this);
            if (i >= 0) c.Project.selected_elements.splice(i, 1);
        }
    }
    class Mesh extends Element {}
    class SplineMesh extends Element {}
    class Group {}
    Mesh.all = [];
    Group.multi_selected = [];
    Object.assign(c, {Mesh, SplineMesh, Group, Outliner: {
        get selected() { return c.Project.selected_elements; }
    }});
    loadFunctions(c, 'js/misc.js', ['updateSelection']);
    const mesh = new Mesh('mesh');
    mesh.vertices = {keep: [0, 0, 0]};
    mesh.faces = {keep: {}};
    const spline = new SplineMesh('spline');
    spline.vertices = {keep: [0, 0, 0]};
    const locked = new Element('locked');
    locked.locked = true;
    const removed = new Element('removed');
    const subSelection = () => ({
        vertices: selectionArray(['keep', 'missing']),
        edges: selectionArray([['keep', 'missing']]),
        faces: selectionArray(['keep', 'missing'])
    });
    c.Project.elements = [mesh, spline, locked];
    c.Project.selected_elements = [mesh, spline, locked, removed];
    c.Project.mesh_selection.mesh = subSelection();
    c.Project.spline_selection.spline = subSelection();
    c.updateSelection();
    assert.deepEqual(c.Project.selected_elements, [mesh, spline]);
    assert.equal(locked.selected, false);
    assert.deepEqual(Array.from(c.Project.mesh_selection.mesh.vertices), ['keep']);
    assert.equal(c.Project.mesh_selection.mesh.edges.length, 0);
    assert.deepEqual(Array.from(c.Project.spline_selection.spline.vertices), ['keep']);
    delete mesh.vertices.keep;
    delete spline.vertices.keep;
    c.updateSelection();
    assert.equal(mesh.refreshes, 2);
    assert.equal(spline.refreshes, 2);
    assert.equal(c.Project.mesh_selection.mesh.vertices.length, 0);
    assert.equal(c.Project.spline_selection.spline.vertices.length, 0);
    for (const size of [1000, 10000, 50000]) {
        c.Project.elements = Array.from({length: size}, (_, i) => new Element(String(i)));
        c.Project.selected_elements = c.Project.elements.slice();
        c.Project.mesh_selection = {};
        c.Project.spline_selection = {};
        const started = performance.now();
        c.updateSelection();
        console.log('Selection sync, ' + size + ' elements: ' + (performance.now() - started).toFixed(1) + ' ms (stub controllers)');
        assert.equal(c.Project.selected_elements.length, size);
        assert.equal(c.Project.elements.at(-1).refreshes, 1);
    }
});
