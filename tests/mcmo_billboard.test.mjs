import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../mcmo_src/vbo/billboard.js', import.meta.url), 'utf8');

function fixture(style = 'named') {
    const legacy = style === 'arrow';
    const alias = style === 'named' ? 'Billboard' : legacy ? 'ga' : 'za';
    const native = legacy
        ? 'i=>{ga.all.forEach(e=>{ga.preview_controller.updateFacingCamera(e)})}'
        : `function ${style === 'named' ? 'updateBillboardOrientation' : 'RN'}() {
            ${alias}.all.forEach(billboard => {
                ${alias}.preview_controller.updateFacingCamera(billboard);
            })
        }`;
    const context = vm.createContext({});
    const run = (script) => vm.runInContext(script, context);
    run(`
        class Cube {}
        class Billboard {}
        ${alias !== 'Billboard' ? 'const ' + alias + ' = Billboard;' : ''}
        let clock = 0, scans = 0;
        const performance = {now() { return clock; }};
        const state = {enabled: true}, stats = {billboardSkips: 0};
        const cleanups = [];
        let history = [];
        let Project = {elements: makeElements(10)};
        let activeProject = Project;
        function makeElements(count) {
            const elements = Array.from({length: count}, () => new Cube());
            elements.find = function(fn) {
                scans++;
                return Array.prototype.find.call(this, fn);
            };
            return elements;
        }
        function installList(type) {
            Object.defineProperty(type, 'all', {
                configurable: true,
                get() {
                    return (Project.elements?.length && Project.elements.find(element => element instanceof type))
                        ? Project.elements.filter(element => element instanceof type)
                        : [];
                }
            });
        }
        installList(Billboard);
        installList(Cube);
        const Blockbench = {events: {}};
        Billboard.preview_controller = {
            events: {},
            updateFaces(element) {
                ${style === 'minified' ? 'element.visible = true,' : ''}
                ${alias}.preview_controller.dispatchEvent('update_faces', {element});
            },
            updateFacingCamera(element) {
                history.push(element.name ?? 'billboard');
            },
            dispatchEvent(type) {
                for (const callback of this.events[type] ?? []) callback();
            }
        };
        function listen(target, types, callback, cleanups) {
            for (const type of types.split(' ')) {
                (target.events[type] ??= []).push(callback);
                cleanups.push(() => {
                    const events = target.events[type];
                    const index = events.indexOf(callback);
                    if (index !== -1) events.splice(index, 1);
                });
            }
        }
        const original = ${native};
        const cameraEvent = 'update_camera_position';
        const callbacks = Blockbench.events[cameraEvent] = [
            () => history.push('before'), original, () => history.push('after')
        ];
        Blockbench.events.select_project = [original];
        const change = () => Blockbench.events[cameraEvent].forEach(callback => callback({preview: {}}));
        const edit = (type, event = {}) => Blockbench.events[type]?.forEach(callback => callback(event));
        const dispose = () => cleanups.splice(0).forEach(cleanup => cleanup());
        ${source}
    `);
    return run;
}

for (const style of ['named', 'minified', 'arrow']) {
    test(`recognizes the ${style} callback and preserves listener order`, () => {
        const run = fixture(style);
        assert.equal(run(`
            installBillboardGuard(cleanups, stats);
            for (let i = 0; i < 4; i++) change();
            JSON.stringify({
                skips: stats.billboardSkips, scans,
                stableList: Blockbench.events[cameraEvent] === callbacks,
                sameSelection: Blockbench.events.select_project[0] === original,
                history: history.join()
            });
        `), JSON.stringify({
            skips: 4, scans: 1, stableList: true, sameSelection: true,
            history: 'before,after,before,after,before,after,before,after'
        }));
        assert.equal(run('dispose(); callbacks[1] === original'), true);
    });
}

test('refreshes membership after additions, removals, edits and project changes', () => {
    const run = fixture();
    run('installBillboardGuard(cleanups, stats); change();');

    assert.equal(run(`
        Project.elements[3] = Object.assign(new Billboard(), {name: 'added'});
        Billboard.preview_controller.dispatchEvent('setup');
        history.length = 0;
        change();
        history.join();
    `), 'before,added,after');
    assert.equal(run(`
        Project.elements[3] = new Cube();
        Billboard.preview_controller.dispatchEvent('remove');
        change();
        Project.elements[4] = Object.assign(new Billboard(), {name: 'undo'});
        edit('undo');
        history.length = 0;
        change();
        history.join();
    `), 'before,undo,after');
    assert.equal(run(`
        Project = {elements: [Object.assign(new Billboard(), {name: 'other project'})]};
        history.length = 0;
        change();
        history.join();
    `), 'before,other project,after');
    assert.equal(run('stats.billboardSkips'), 2);
});

test('retains membership across local Cube edits, with structural edits using the native list', () => {
    const run = fixture();
    assert.deepEqual(JSON.parse(run(`
        const cube = Project.elements[0];
        const OutlinerNode = {uuids: {a: cube}};
        const aspects = {elements: [cube], groups: [], outliner: false};
        const saved = {type: 'cube', from: [0, 0, 0], to: [1, 1, 1]};
        const makeSave = (elements, options = aspects) => ({elements, aspects: options});
        const entry = {
            type: 'edit',
            before: makeSave({a: saved}),
            post: makeSave({a: {...saved, from: [1, 0, 0], to: [2, 1, 1]}})
        };
        const Undo = {history: [entry], index: 1};
        installBillboardGuard(cleanups, stats);
        change();
        edit('finished_edit', {aspects});
        change();
        edit('undo', {entry});
        change();
        edit('redo', {entry});
        change();
        const localScans = stats.billboardScans;
        const localSkips = stats.billboardSkips;
        edit('undo', {entry: {...entry, post: makeSave({a: saved}, {...aspects, textures: [{}]})}});
        change();
        const textureScans = stats.billboardScans;
        Project.elements[4] = Object.assign(new Billboard(), {name: 'structure'});
        edit('redo', {entry: {...entry, post: makeSave({b: saved})}});
        history.length = 0;
        change();
        JSON.stringify({localScans, localSkips, textureScans,
            structuralScans: stats.billboardScans, history: history.join()});
    `)), {
        localScans: 1,
        localSkips: 4,
        textureScans: 2,
        structuralScans: 3,
        history: 'before,structure,after'
    });
});

test('reuses the native ordered list and leaves saved native listeners independent', () => {
    const run = fixture('minified');
    assert.deepEqual(JSON.parse(run(`
        Project.elements[1] = Object.assign(new Billboard(), {name: 'first'});
        Project.elements[7] = Object.assign(new Billboard(), {name: 'second'});
        const getAll = Object.getOwnPropertyDescriptor(Billboard, 'all').get;
        const saved = Blockbench.events[cameraEvent][1];
        installBillboardGuard(cleanups, stats);
        change();
        change();
        change();
        const cameraHistory = history.join();
        const recorded = {...stats};
        Project.elements[9] = Object.assign(new Billboard(), {name: 'new'});
        history.length = 0;
        saved();
        JSON.stringify({cameraHistory, recorded, savedHistory: history.join(),
            getterUnchanged: getAll === Object.getOwnPropertyDescriptor(Billboard, 'all').get});
    `)), {
        cameraHistory: 'before,first,second,after,before,first,second,after,before,first,second,after',
        recorded: {billboardGuarded: true, billboardSkips: 0, billboardScans: 1, billboardUpdates: 6},
        savedHistory: 'first,second,new',
        getterUnchanged: true
    });
});

test('checks cached positions for same-length removals and changes in order', () => {
    const run = fixture();
    assert.equal(run(`
        const first = Project.elements[3] = Object.assign(new Billboard(), {name: 'first'});
        const second = Project.elements[8] = Object.assign(new Billboard(), {name: 'second'});
        installBillboardGuard(cleanups, stats);
        change();
        Project.elements[3] = second;
        Project.elements[8] = first;
        change();
        Project.elements[8] = new Cube();
        change();
        history.join();
    `), 'before,first,second,after,before,second,first,after,before,second,after');
    assert.equal(run('stats.billboardScans'), 3);
});

test('uses native dispatch if a plugin changes the method or getter after installation', () => {
    const run = fixture();
    assert.equal(run(`
        Project.elements[4] = Object.assign(new Billboard(), {name: 'visible'});
        installBillboardGuard(cleanups, stats);
        change();
        const controller = Billboard.preview_controller;
        const nativeFacing = controller.updateFacingCamera;
        controller.updateFacingCamera = function(element) {
            history.push(this === controller ? 'plugin' : 'wrong receiver');
            nativeFacing.call(this, element);
        };
        change();
        controller.updateFacingCamera = nativeFacing;
        Object.defineProperty(Billboard, 'all', {
            get() { return [{name: 'custom getter'}]; }
        });
        change();
        history.join();
    `), 'before,visible,after,before,plugin,visible,after,before,custom getter,after');
    assert.equal(run('stats.billboardUpdates'), 1);
});

test('rechecks array length, identity and unannounced same-length writes', () => {
    const run = fixture();
    assert.equal(run(`
        installBillboardGuard(cleanups, stats);
        change();
        Project.elements.push(Object.assign(new Billboard(), {name: 'push'}));
        change();
        Project.elements = makeElements(11);
        change();
        Project.elements[7] = Object.assign(new Billboard(), {name: 'direct'});
        clock = 200;
        change();
        history.join();
    `), 'before,after,before,push,after,before,after,before,direct,after');
});

test('leaves ambiguous callbacks and non-stock getters untouched', () => {
    const run = fixture('arrow');
    assert.equal(run(`
        callbacks.push(i=>{ga.all.forEach(e=>{ga.preview_controller.updateFacingCamera(e)})});
        installBillboardGuard(cleanups, stats);
        callbacks[1] === original && cleanups.length === 0;
    `), true);
    assert.equal(run(`
        callbacks.pop();
        Object.defineProperty(Billboard, 'all', {get() { return []; }});
        installBillboardGuard(cleanups, stats);
        callbacks[1] === original && cleanups.length === 0;
    `), true);
});

test('leaves third party replacements in place on disposal', () => {
    const run = fixture();
    assert.equal(run(`
        installBillboardGuard(cleanups, stats);
        const extension = () => history.push('extension');
        const cloned = Blockbench.events[cameraEvent] = callbacks.slice();
        cloned[1] = extension;
        dispose();
        callbacks[1] === original && cloned[1] === extension &&
            stats.billboardGuarded === false &&
            Billboard.preview_controller.events.setup.length === 0 &&
            Blockbench.events.select_project.length === 1;
    `), true);
});
