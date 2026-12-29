import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { transformSync } from 'esbuild';
import Vue from 'vue';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = ['bulk_actions', 'edit_events', 'bulk_undo'].map(name =>
    read('mcmo_src/vbo/' + name + '.js')).join('\n');
const face = read('js/outliner/abstract/face.ts');
const cube = read('js/outliner/types/cube.js');
const property = read('js/util/property.ts');
const util = read('js/util/util.js');
const native = [
    'const Condition = value => value === undefined || !!value;',
    'class Texture { static all = []; }',
    'const canvasGridSize = () => 1;',
    util.slice(util.indexOf('var Merge ='), util.indexOf('export function onVueSetup')),
    property.slice(property.indexOf('export class Property'), property.indexOf('const global =')),
    face.slice(face.indexOf('export abstract class Face'), face.indexOf('const global =')),
    cube.slice(cube.indexOf('export class CubeFace'), cube.indexOf('CubeFace.opposite')),
    'Object.assign(globalThis, {Face, CubeFace, Property, Merge});'
].join('\n').replace(/^export /gm, '');

function fixture(minified) {
    const context = vm.createContext({Vue, assert});
    const run = code => vm.runInContext(code, context);
    run(transformSync(native, {loader: 'ts', target: 'es2022', minify: minified}).code);
    run('class UndoSystem {}; UndoSystem.save = class Save {' +
        'constructor(aspects) { this.fromState(aspects); }' +
        'fromState(aspects) { this.elements = aspects.elements.map(element => element.getUndoCopy()); }' +
        '}; const safe = fn => fn(); const bulkThreshold = 512;');
    run(source);
    run(String.raw`
        const meta = {uuid: 'cube1', geometry: [1, 2, 3]};
        class CubeStub {
            constructor(face) { this.face = face; }
            getUndoCopy() { return {...meta, geometry: meta.geometry.slice(), face: this.face.getUndoCopy()}; }
        }
        const save = UndoSystem.save.prototype;
        const fromState = save.fromState;
        const copy = Face.prototype.getUndoCopy;
        const stats = {};
        const makeFace = () => new CubeFace('south', {uv: [-0, 2.25, -5, 7], rotation: 180, tint: 1,
            enabled: false, texture: 'texture-id', material_name: 'material', cullface: 'west'}, {});
        const context = face => ({elements: Array.from({length: bulkThreshold}, () => new CubeStub(face))});
        function optimized(aspects) {
            return withBulkUndoFaces(() => new UndoSystem.save(aspects), stats);
        }
    `);
    return run;
}

for (const minified of [false, true]) {
    const kind = minified ? 'minified' : 'development';
    test('bulk snapshots match native ' + kind + ' face copies', () => fixture(minified)(String.raw`
        const face = Vue.observable(makeFace());
        const aspects = context(face);
        const expected = new UndoSystem.save(aspects);
        const before = optimized(aspects), after = optimized(aspects);
        assert.equal(stats.bulkFaceCopies, 2 * bulkThreshold);
        assert.deepEqual(before, expected);
        assert.deepEqual(after, expected);
        const a = before.elements[0].face, b = after.elements[0].face;
        assert.equal(Object.getPrototypeOf(a), CubeFace.prototype);
        assert.deepEqual(Object.getOwnPropertyDescriptors(a), Object.getOwnPropertyDescriptors(expected.elements[0].face));
        assert.ok(Object.is(a.uv[0], -0));
        face.uv[0] = 11;
        b.uv[1] = 19;
        assert.equal(b.uv[0], -0);
        assert.deepEqual(a.uv, [-0, 2.25, -5, 7]);
        assert.notEqual(a.uv, before.elements[1].face.uv);
        assert.equal(save.fromState, fromState);
        assert.equal(CubeFace.prototype.getUndoCopy, copy);
        assert.ok(!Object.hasOwn(CubeFace.prototype, 'getUndoCopy'));
    `));
}

test('face data and registries with custom behavior keep native snapshots', () => fixture(true)(String.raw`
    const extra = makeFace();
    extra.pluginData = 1;
    const unusual = makeFace();
    unusual.uv[0] = '3.5';
    const subclass = new (class extends CubeFace {})('north', {uv: [4, 5, 6, 7]}, {});
    const accessor = makeFace();
    Object.defineProperty(accessor, 'rotation', {get() { return 15; }});
    for (const face of [extra, unusual, subclass, accessor]) {
        const aspects = context(face);
        assert.deepEqual(optimized(aspects), new UndoSystem.save(aspects));
    }
    new Property(CubeFace, 'string', 'plugin_face', {default: 'custom'});
    const face = makeFace();
    const as = context(face);
    assert.deepEqual(optimized(as), new UndoSystem.save(as));
    assert.equal(stats.bulkFaceCopies, undefined);
`));

test('a shared numeric rotation property retains native values', () => fixture(true)(String.raw`
    CubeFace.properties.rotation.class = Face;
    const face = makeFace();
    const aspects = context(face);
    assert.deepEqual(optimized(aspects), new UndoSystem.save(aspects));
    assert.equal(stats.bulkFaceCopies, bulkThreshold);
`));

test('temporary hooks restore even when a snapshot throws', () => fixture(true)(String.raw`
    const face = makeFace();
    const aspects = context(face);
    aspects.elements.push({getUndoCopy() { throw new Error('test error'); }});
    assert.throws(() => optimized(aspects), /test error/);
    assert.equal(stats.bulkFaceCopies, bulkThreshold);
    assert.equal(save.fromState, fromState);
    assert.equal(CubeFace.prototype.getUndoCopy, copy);
    assert.ok(!Object.hasOwn(CubeFace.prototype, 'getUndoCopy'));
`));
