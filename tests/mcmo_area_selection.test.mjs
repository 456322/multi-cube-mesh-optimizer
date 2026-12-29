import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
import * as THREE from 'three';
import ts from 'typescript';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function block(file, start, end) {
    const source = read('js/' + file).replace(/\r\n/g, '\n');
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, 'Native fixture ' + start);
    return source.slice(from, to);
}
const native = [
    block('util/util.js', 'export function getRectangle(', 'export function doRectanglesOverlap('),
    block('util/util.js', 'export function intersectLines(', 'export function pointInTriangle('),
    block('util/math_util.js', 'Math.epsilon =', 'Math.trimDeg ='),
    'Math.clamp = (value, min, max) => Math.min(max, Math.max(min, value));',
    block('util/array_util.js', 'Array.prototype.safePush =', 'Array.prototype.allAre ='),
    block('util/array_util.js', 'Array.prototype.V3_subtract =', 'Array.prototype.V3_multiply ='),
    block('outliner/types/cube.js', 'export function adjustFromAndToForInflateAndStretch(', 'function getRescalingFactor('),
    'const Format = {meshes: true}; class Mesh {} class SplineMesh {} class OutlinerNode {}',
    'const Blockbench = {}; const Timeline = {}; const Pressing = {overrides: {}};',
    'const BarItems = {selection_mode: {value: "object"}, spline_selection_mode: {value: "object"}};',
    'const Keybinds = {extra: {preview_area_select: {keybind: {}}}}; const Modes = {edit: true};',
    'const Reusable = {vec2: new THREE.Vector3()}; const TickUpdates = {}; const Undo = {};',
    'const Project = {elements: [], selected_elements: [], mesh_selection: {}};',
    'const Outliner = {elements: Project.elements, selected: Project.selected_elements};',
    'const Group = {all: [], multi_selected: []}; const PreviewModel = {}; const state = {enabled: true};',
    'const window = globalThis; window.devicePixelRatio = 1.5; const convertTouchEvent = () => {};',
    'const UVEditor = {selected_element_faces: {}, get selected_faces() {return this.getSelectedFaces(Outliner.selected[0]);},',
    block('uv/uv.js', '\tgetSelectedFaces(element, create)', '\thasElements()'),
    '}; class OutlinerElement extends OutlinerNode {',
    block('outliner/abstract/outliner_element.ts', '\tmarkAsSelected(', '\tgetUndoCopy('),
    '}',
    'class Cube extends OutlinerElement { static behavior = {select_faces: "enum"}; static behavior_overrides = [];',
    'static get selected() {return Outliner.selected.filter(c => c instanceof Cube);}',
    'get preview_controller() {return Cube.preview_controller;}',
    'getTypeBehavior(key) {return Cube.behavior[key];}',
    block('outliner/types/cube.js', '\tmarkAsSelected(...args)', '\tgetSize(axis,'),
    '} OutlinerElement.types = {cube: Cube};',
    'Cube.preview_controller = {',
    block('outliner/types/cube.js', '\tviewportRectangleOverlap(element,', '\n})\n'),
    '}; class Preview {',
    block('preview/preview.js', '\tmoveSelRect(event)', '\tstopSelRect(event)'),
    '}',
    block('misc.js', 'export function unselectAllElements(', '// Legacy functions').replace('function unselectAllElements(', 'function hostClear('),
    'Object.assign(window, {Cube, OutlinerElement, Preview, PreviewModel, Project, Outliner, Group, Modes, UVEditor,' +
        'state, TickUpdates, Undo, pointInRectangle, lineIntersectsReactangle, unselectAllElements: hostClear});'
].join('\n').replace(/^export /gm, '');

const plugin = ['bulk_actions', 'area_selection'].map(name => read('mcmo_src/vbo/' + name + '.js')).join('\n');

function fixture(minified, usePlugin) {
    const ctx = vm.createContext({THREE});
    const run = code => vm.runInContext(code, ctx);
    run(minified ? transformSync(native, {loader: 'ts', target: 'es2022', minify: true}).code :
        ts.transpileModule(native, {compilerOptions: {target: ts.ScriptTarget.ESNext}}).outputText);
    run(String.raw`
        const root = new THREE.Object3D();
        for (let i = 0; i < 200; i++) {
            const mesh = new THREE.Object3D();
            mesh.position.set((i % 10 - 5) * 3, (Math.floor(i / 10) % 10 - 5) * 2,
                i % 14 === 8 ? 70 : -i % 19);
            mesh.rotation.set(i % 6 * .44, i % 7 * -.35, .017 * i);
            root.add(mesh);
            Project.elements.push(Object.assign(new Cube(), {uuid: 'cube' + i, mesh, selected: false,
                visibility: i % 11 !== 3, locked: i % 13 === 1, inflate: i % 5 * .05,
                stretch: [1.1, 1, 1.3], origin: [1, 2, 3], from: [-1, 0, 1],
                to: [i % 3 ? 2 : -1, i % 29 ? 3 : -2, 3], faces: {north: {}}}));
        }
        root.rotation.set(.03, .1, .16);
        root.updateMatrixWorld(true);
        const view = Object.assign(new Preview(), {
            width: 876, height: 492, canvas: {width: 1314, height: 738},
            camera: new THREE.PerspectiveCamera(45, 876/492, .1, 500),
            sr_move_f() {},
            selection: {start_x: 140, start_y: 145, client_x: 140, client_y: 145, activated: false,
                old_selected: [], box: {style: {}, css(key, value) {this.style[key] = value;}}}
        });
        view.camera.position.set(0, 0, 55);
        view.camera.updateMatrixWorld(true);
        const stats = {}, cleanups = [];
        let replays = 0;
        const activeProject = Project;
        const orig = Preview.prototype.moveSelRect, clear = window.unselectAllElements;
        const mark = Cube.prototype.markAsSelected, overlap = Cube.preview_controller.viewportRectangleOverlap;
        function snapshot() {
            return JSON.stringify({
                selected: Outliner.selected.map(c => c.uuid),
                flags: Outliner.elements.filter(c => c.selected).map(c => c.uuid),
                uv: Object.fromEntries(Outliner.elements.filter(c => UVEditor.selected_element_faces[c.uuid])
                    .map(c => [c.uuid, UVEditor.selected_element_faces[c.uuid]])),
                box: view.selection.box.style
            });
        }
        function moveTo(clientX, clientY, modifiers = {}) {
            view.moveSelRect({clientX, clientY, ...modifiers});
            return snapshot();
        }
    `);
    if (usePlugin) run(plugin + '\ninstallAreaSelection(cleanups, stats, fn => { replays++; return fn(); });');
    return run;
}

for (const minified of [false, true]) {
    const runtime = minified ? 'compressed' : 'development';
    test('area selection matches the ' + runtime + ' host while the rectangle and camera change', () => {
        const native = fixture(minified, false), fast = fixture(minified, true);
        const sequence = [
            'moveTo(143, 149)',
            'moveTo(470, 360)',
            'moveTo(470, 360)',
            'moveTo(472, 338)',
            'moveTo(750, 448)',
            'moveTo(90, 60)',
            'view.selection.old_selected = [Project.elements[13], Project.elements[1], Project.elements[3]]; moveTo(340, 200, {shiftKey: true})',
            'moveTo(340, 200, {ctrlOrCmd: true})',
            'view.camera = new THREE.OrthographicCamera(-32, 32, 18, -18, .3, 500); ' +
                'view.camera.position.set(-10, 5, 55); view.camera.lookAt(0, 0, 0); ' +
                'view.camera.updateMatrixWorld(true); moveTo(730, 380)',
            'Project.elements[10].mesh.position.x += 40; root.updateMatrixWorld(true); moveTo(730, 380)',
            'Project.elements[17].to[0] += 9; moveTo(730, 380)'
        ];
        for (const expr of sequence) assert.equal(fast(expr), native(expr), expr);
        assert.equal(fast('stats.areaMoves'), sequence.length - 1);
        assert.ok(fast('stats.areaUnchanged') >= 1);
        assert.ok(fast('stats.areaReused') > 0);
        assert.equal(fast('replays'), 0);
        assert.equal(fast('window.unselectAllElements === clear && Cube.prototype.markAsSelected === mark && ' +
            'Cube.preview_controller.viewportRectangleOverlap === overlap'), true);
        assert.equal(fast('cleanups.forEach(cleanup => cleanup()); Preview.prototype.moveSelRect === orig'), true);
    });
}

test('area selection retains native UV clearing, group cleanup and an existing refresh', () => {
    const native = fixture(false, false), fast = fixture(false, true);
    for (const expr of [
        'moveTo(700, 400)',
        'Group.all.push({selected: true, unselect() {this.selected = false; Group.multi_selected.remove(this);}});' +
            'Group.multi_selected.push(Group.all[0]); UVEditor.selected_faces.push("north"); moveTo(700, 400)',
        'moveTo(710, 400)'
    ]) assert.equal(fast(expr), native(expr));
    assert.equal(fast('Group.multi_selected.length'), 0);
    assert.equal(fast('Group.all.some(g => g.selected)'), false);
    assert.equal(fast('replays'), 1);
    assert.equal(fast('TickUpdates.selection = true; moveTo(710, 400); TickUpdates.selection'), true);
    assert.equal(fast('delete TickUpdates.selection; moveTo(710, 400); Object.hasOwn(TickUpdates, "selection")'), false);
});

test('area selection preserves native behavior when another plugin locks the mark handler', () => {
    const native = fixture(true, false), fast = fixture(true, true);
    const expr = 'Object.defineProperty(Cube.prototype, "markAsSelected", {writable: false}); moveTo(700, 400)';
    assert.equal(fast(expr), native(expr));
    assert.equal(fast('stats.areaMoves'), 0);
});
