import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

const source = ['geometry', 'frustum', 'group_batches', 'selection_batches', 'rigid_mesh', 'selection_controls', 'large_selection', 'paint_grid', 'viewport_modes', 'model', 'mode_switch', 'bulk_commit', 'edit_events', 'schedule', 'renderer', 'viewport_ui', 'hover_index'].map(name =>
    readFileSync(new URL('../mcmo_src/vbo/' + name + '.js', import.meta.url), 'utf8')).join('\n');

function fixture(count, materialCount = 1) {
    let now = 0;
    const scene = new THREE.Scene();
    const root = new THREE.Object3D();
    scene.add(root);
    const materials = Array.from({length: materialCount}, () => new THREE.MeshBasicMaterial());
    class Cube {
        constructor(i) {
            const geometry = new THREE.BoxGeometry();
            geometry.setAttribute('highlight', new THREE.BufferAttribute(new Uint8Array(24), 1));
            const mesh = this.mesh = new THREE.Mesh(geometry, materials[i % materialCount]);
            mesh.type = 'cube';
            mesh.isElement = true;
            mesh.position.x = i;
            this.selected = false;
            root.add(mesh);
        }
    }
    const elements = Array.from({length: count}, (_, i) => new Cube(i));
    const project = {model_3d: root, elements, view_mode: 'textured'};
    const context = {
        THREE, Cube, Float32Array, Uint8Array, Uint16Array, Project: project,
        Canvas: {scene, emptyMaterials: materials}, Texture: {all: []},
        state: {enabled: true}, Preview: {}, Mode: {selected: {id: 'edit'}}, Modes: {}, Transformer: {}, Undo: {},
        performance: {now: () => now},
        safe: fn => fn(), // Surface any optional UI setup failure in the headless fixture.
        Toolbox: {selected: {id: 'move_tool'}}, settings: {}, updateFloatingWidget() {}
    };
    const api = vm.runInNewContext(source + `
        activeProject = Project;
        const bulkSelectionThreshold = 128;
        ({ModelBuffers, ViewFrustum, renderers, auditLimit, markCubeDirty, markHighlight, setPaintNativeTarget,
            invalidateElements, switchWorkspace, markBuffersStale, installPreviewRenderer, uninstallPreviewRenderer})
    `, context);
    function build() {
        const cache = new api.ModelBuffers(project, scene);
        cache.build();
        assert.equal(cache.prepare(), true);
        return cache;
    }
    return {...context, ...api, build, project, elements, materials, root, scene,
        setTime(time) { now = time; }};
}

test('paint grid batches detect replacement attributes, colors, layers, callbacks and removal', () => {
    const f = fixture(3);
    f.Mode.selected.id = 'paint';
    f.settings.painting_grid = {value: true};
    for (const {mesh} of f.elements) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
        const grid = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({color: 0x999999}));
        Object.assign(grid, {name: mesh.name + '_grid_box', no_export: true, renderOrder: 2, frustumCulled: false});
        mesh.add(grid);
        mesh.grid_box = grid;
    }
    const cache = f.build(), branch = cache.model, {mesh} = f.elements[1], grid = mesh.grid_box;
    const batch = () => branch.view.children.find(o => o.isLineSegments && o.userData.mcmo_vbo);
    assert.equal(batch().geometry.attributes.position.getX(3), 2);
    let released = false;
    batch().geometry.addEventListener('dispose', () => { released = true; });
    grid.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 9, 0, 0], 3));
    assert.equal(cache.prepare(), true);
    assert.ok(released);
    assert.equal(batch().geometry.attributes.position.getX(3), 10);
    grid.material.color.set(0xff0000);
    assert.equal(cache.prepare(), true);
    assert.ok(branch.view.children.includes(grid));
    assert.equal(batch().geometry.attributes.position.count, 4);
    grid.material.color.set(0x999999);
    grid.layers.set(4);
    assert.equal(cache.prepare(), true);
    assert.ok(branch.view.children.includes(grid));
    grid.layers.set(0);
    assert.equal(cache.prepare(), true);
    assert.equal(batch().geometry.attributes.position.count, 6);
    mesh.remove(grid);
    assert.equal(cache.prepare(), true);
    assert.equal(batch().geometry.attributes.position.count, 4);
    mesh.add(grid);
    grid.onBeforeRender = () => {};
    assert.equal(cache.prepare(), true);
    assert.ok(branch.view.children.includes(mesh));
    assert.equal(mesh.grid_box.parent, mesh);
    cache.dispose();
    assert.equal(cache.paintGrid.vertices, 0);
});

test('brush transitions retain branch lists, both bone grids and independent vertex edits', () => {
    const f = fixture(8);
    f.Mode.selected.id = 'paint';
    f.Modes.paint = true;
    f.settings.painting_grid = {value: true};
    const parent = new THREE.Object3D();
    parent.isGroup = true;
    f.root.add(parent);
    for (const [i, {mesh}] of f.elements.entries()) {
        if (i >= 4) parent.add(mesh);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0,1,0,0], 3));
        const grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial());
        Object.assign(grid, {name: mesh.name + '_grid_box', no_export: true, renderOrder: 2, frustumCulled: false});
        mesh.add(grid);
        mesh.grid_box = grid;
    }
    const cache = f.build();
    f.renderers.set({}, {cache});
    const lists = Array.from(cache.branches.values(), b => [b, b.view.children, b.view.children.slice()]);
    const copied = cache.paintGrid.stats.copiedVertices;
    for (const i of [1, 2, 7, 4, 0, -1]) {
        const cube = f.elements[i];
        f.setPaintNativeTarget(cube);
        assert.ok(cache.prepare());
        assert.equal(cache.nativeCubes.size, Number(!!cube));
        assert.equal(cache.paintGrid.stats.copiedVertices, copied);
        for (const [branch, list, old] of lists) {
            assert.equal(branch.view.children, list);
            const hit = cube?.mesh.parent === branch.parent;
            assert.equal(list.length, old.length + Number(hit));
            assert.ok(old.every((child, n) => child === list[n]));
            if (hit) {
                assert.equal(list.at(-1).geometry, cube.mesh.geometry);
                assert.ok(!list.at(-1).children.includes(cube.mesh.grid_box));
                assert.ok(cube.mesh.children.includes(cube.mesh.grid_box));
            }
        }
    }
    const cube = f.elements[0], record = cache.records.get(cube);
    f.setPaintNativeTarget(cube);
    const attr = cube.mesh.geometry.attributes.position;
    attr.setX(0, 12);
    attr.needsUpdate = true;
    f.markCubeDirty({element: cube});
    assert.ok(cache.prepare());
    f.setPaintNativeTarget(null);
    assert.ok(cache.prepare());
    assert.equal(record.page.mesh.geometry.attributes.position.getX(0), 12);
    cache.dispose();
});

test('ordered animation bounds include Cube pivots and refit only parent transforms on playback', () => {
    const f = fixture(1);
    f.Mode.selected.id = 'animate';
    const cube = f.elements[0];
    cube.mesh.position.x = 50;
    cube.mesh.rotation.z = .33;
    f.root.position.x = -50;
    const cache = f.build();
    const entry = {mesh: cube.mesh, record: cache.records.get(cube), slot: 0};
    const position = cube.mesh.geometry.attributes.position;
    const bulk = {entries: [entry], body: {geometry: {attributes: {position}}},
        edges: {geometry: {attributes: {position: {array: new Float32Array(48)}}}}};
    const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, .1, 20);
    camera.position.z = 6;
    camera.updateMatrixWorld(true);
    const cull = new f.ViewFrustum(cache);
    cull.enabled = true;
    cull.updateCamera(camera);
    cull.filterRigid(bulk);
    assert.ok(entry.block.visible && entry.block.world.containsPoint(new THREE.Vector3()));
    const bounds = entry.block.box;
    cull.expand = () => assert.fail('a pose change must reuse local bounds');
    f.root.position.x = 20;
    cache.view.updateMatrixWorld(true);
    cull.filterRigid(bulk);
    assert.equal(entry.block.box, bounds);
    assert.equal(cull.stats.culledSlots, 1);
    f.root.position.x = -50;
    cache.view.updateMatrixWorld(true);
    cull.filterRigid(bulk);
    assert.equal(cull.stats.culledSlots, 0);
    cache.dispose();
});

test('animated bones reuse the native pose but late parent scaling still updates picking matrices', () => {
    const f = fixture(2);
    f.Mode.selected.id = 'animate';
    const cache = f.build();
    const mesh = f.elements[1].mesh;
    const update = mesh.updateMatrixWorld;
    let count = 0;
    mesh.updateMatrixWorld = function(force) { count++; update.call(this, force); };
    f.root.position.x = 4;
    f.scene.updateMatrixWorld(true);
    cache.animatedFrame = true;
    cache.view.updateMatrixWorld(true);
    assert.equal(count, 1);
    assert.equal(mesh.matrixWorld.elements[12], 5);
    f.root.position.x = 7;
    f.scene.updateMatrixWorld(true);
    f.root.scale.x = 3;
    cache.view.updateMatrixWorld(true);
    assert.equal(count, 3);
    assert.equal(mesh.matrixWorld.elements[12], 10);
    f.Mode.selected.id = 'edit';
    assert.equal(cache.prepare(), false);
    cache.dispose();
});

test('rigid bodies preserve compact triangles and invalidate real edits without repacking a pose', () => {
    const f = fixture(4);
    f.Mode.selected.id = 'pose';
    const [a, b, c, d] = f.elements;
    b.mesh.visible = false;
    c.mesh.geometry.setIndex([0, 2, 1, 2, 2, 2]);
    d.mesh.geometry.setIndex([]);
    const cache = f.build();
    f.renderers.set({}, {cache});
    const [page] = cache.pages;
    const {geometry} = page.mesh;
    assert.deepEqual([...page.offsets], [0, 36, 36, 39, 39]);
    assert.deepEqual([...geometry.index.array.slice(-3)], [48, 50, 49]);
    assert.equal(geometry.drawRange.count, 39);
    const {position, uv, normal} = geometry.attributes;
    for (const attr of [position, uv, normal, geometry.index]) assert.equal(attr.usage, THREE.StaticDrawUsage);
    f.root.position.y = 9;
    for (const element of f.elements) f.markCubeDirty({element});
    assert.ok(cache.prepare());
    cache.view.updateMatrixWorld(true);
    assert.equal(page.mesh.matrixWorld.elements[13], 9);
    assert.equal(cache.merged.bodyBuilds, 1);
    assert.equal(page.mesh.geometry, geometry);
    assert.ok([position, uv, normal, geometry.index].every(attr => attr.version === 0));
    a.mesh.geometry.attributes.position.array[0]++;
    f.invalidateElements([a]);
    assert.equal(cache.prepare(), false);
    cache.dispose();
    const rebuilt = f.build();
    f.renderers.set({}, {cache: rebuilt});
    assert.equal([...rebuilt.pages][0].mesh.geometry.attributes.position.array[0], a.mesh.geometry.attributes.position.array[0]);
    c.mesh.visible = false;
    f.markCubeDirty({element: c});
    assert.equal(rebuilt.prepare(), false);
    rebuilt.dispose();
});

test('rapid draws still advance the audit and each cache has an independent clock', () => {
    const {state, auditLimit, setTime} = fixture(0);
    state.settings = {adaptive_render: false};
    const first = {}, second = {};
    assert.equal(auditLimit(first, 128), 16, 'first pass');
    assert.equal(auditLimit(first, 128), 8, 'same timestamp');
    setTime(.25);
    assert.equal(auditLimit(first, 128), 8);
    assert.equal(auditLimit(second, 128), 16, 'first pass of a different cache');
    setTime(.875);
    assert.equal(auditLimit(second, 128), 8);
    setTime(1.625);
    assert.equal(auditLimit(first, 128), 11, 'the second cache did not advance the first clock');
    setTime(3.625);
    assert.equal(auditLimit(first, 128), 16, 'normal frame interval');
    setTime(25);
    assert.equal(auditLimit(first, 128), 16, 'slow frames keep the cap');
    assert.equal(auditLimit(first, 16), 16, 'small lists fit in one pass');
    state.settings.adaptive_render = true;
    assert.equal(auditLimit(first, 128), 16, 'adaptive rendering keeps its existing budget');
});

test('uncapped audits eventually find silent edits and notified geometry updates on the next draw', () => {
    const {state, build, elements, renderers, markCubeDirty, setTime} = fixture(40);
    state.settings = {adaptive_render: false};
    const cache = build();
    renderers.set({}, {cache});
    // This entry was already audited during build and needs a full wrap.
    const quiet = elements[0], notified = elements.at(-1);
    const notifiedRecord = cache.records.get(notified);
    const positions = notifiedRecord.page.mesh.geometry.attributes.position;
    const vertex = notifiedRecord.slot * notified.mesh.geometry.attributes.position.count;
    const previousZ = positions.getZ(vertex);
    quiet.mesh.visible = false;
    notified.mesh.position.z += 2;
    markCubeDirty({element: notified});

    setTime(.125);
    assert.ok(cache.prepare());
    assert.equal(positions.getZ(vertex), previousZ + 2);
    assert.equal(cache.records.get(quiet).active, true, 'the first short audit has not wrapped yet');

    // A coarse clock can assign the same timestamp to multiple draws.
    // The half-budget minimum must still carry the scanner past its wrap.
    for (let i = 0; i <= Math.ceil(elements.length / 8) && cache.records.get(quiet).active; i++) assert.ok(cache.prepare());
    assert.equal(cache.records.get(quiet).active, false);
    assert.equal(cache.activeCount, elements.length - 1);
});

test('index slots are stable across selection, visibility, removal, and reuse', () => {
    const {build, elements, root} = fixture(6);
    const original = root.children.slice();
    const cache = build();
    const [page] = cache.pages;
    const {index, attributes} = page.mesh.geometry;
    for (const attribute of [index, ...Object.values(attributes)]) attribute.onUploadCallback();
    const previous = index.array.slice();
    const selected = elements[3];
    selected.selected = true;
    cache.dirty.add(selected);
    assert.ok(cache.prepare());
    assert.deepEqual(index.updateRange, {offset: 108, count: 36});
    assert.deepEqual([...index.array.slice(108, 144)], Array(36).fill(72));
    assert.equal(cache.activeCount, 5);
    assert.ok(cache.model.view.children.includes(selected.mesh));
    assert.deepEqual(root.children, original);
    selected.selected = false;
    cache.dirty.add(selected);
    assert.ok(cache.prepare());
    assert.deepEqual(index.array, previous);
    assert.equal(cache.activeCount, 6);
    const removed = elements.splice(1, 1)[0];
    root.remove(removed.mesh);
    cache.removed.add(removed);
    assert.ok(cache.prepare());
    root.add(removed.mesh);
    elements.push(removed);
    cache.dirty.add(removed);
    assert.ok(cache.prepare());
    assert.equal(cache.records.get(removed).slot, 1);
    assert.equal(cache.pages.size, 1);
    assert.deepEqual(index.array, previous);
    assert.equal(attributes.position.updateRange.count, -1);
    removed.mesh.visible = false;
    for (let i = 0; i < 2; i++) assert.ok(cache.prepare());
    assert.equal(cache.activeCount, 5, 'a direct visibility edit is eventually detected');
    assert.equal(removed.mesh.visible, false);
});

test('selection changes immediately recheck page routing and native-only render state', () => {
    const {build, elements} = fixture(6);
    const cache = build();
    const [layer, order, callback, range, extra, unchanged] = elements;
    const original = cache.records.get(unchanged);
    const toggle = selected => {
        for (const cube of elements) {
            cube.selected = selected;
            cache.selectionDirty.add(cube);
        }
        assert.ok(cache.prepare());
        for (const cube of [layer, order, unchanged]) {
            const r = cache.records.get(cube);
            assert.equal(r.page.mesh.layers.mask, cube.mesh.layers.mask);
            assert.equal(r.page.mesh.renderOrder, cube.mesh.renderOrder);
            assert.equal(r.active, !selected);
        }
        assert.equal(cache.records.get(unchanged), original);
        for (const cube of [callback, range, extra]) {
            assert.ok(!cache.records.has(cube));
            assert.ok(cache.model.view.children.includes(cube.mesh));
        }
    };
    layer.mesh.layers.set(2);
    order.mesh.renderOrder = 3;
    callback.mesh.onBeforeRender = () => {};
    range.mesh.geometry.setDrawRange(0, 6);
    extra.mesh.add(new THREE.Object3D());
    toggle(true);
    order.mesh.renderOrder = 4;
    toggle(false);
});

test('partial edits union only their affected spans and preserve other attributes', () => {
    const {build, elements} = fixture(15);
    const cache = build();
    const [page] = cache.pages;
    const {index, attributes} = page.mesh.geometry;
    for (const attribute of [index, ...Object.values(attributes)]) attribute.onUploadCallback();
    for (const i of [10, 4]) {
        const c = elements[i];
        c.mesh.position.z = 1;
        cache.dirty.add(c);
        assert.ok(cache.prepare());
    }
    assert.deepEqual(attributes.position.updateRange, {offset: 4 * 72, count: 7 * 72});
    for (const attr of [attributes.normal, attributes.uv, attributes.highlight, index]) {
        assert.equal(attr.updateRange.count, -1);
    }
    assert.equal(page.mesh.geometry.attributes.position.getZ(4 * 24), elements[4].mesh.geometry.attributes.position.getZ(0) + 1);
    const originalIndex = elements[2].mesh.geometry.index;
    elements[2].mesh.geometry.setIndex([...originalIndex.array.slice(0, 6)]);
    cache.dirty.add(elements[2]);
    assert.ok(cache.prepare());
    assert.deepEqual(index.updateRange, {offset: 72, count: 36});
    assert.deepEqual([...index.array.slice(78, 108)], Array(30).fill(48));
});

test('page sizes follow per-material populations and cap at 1024 slots', () => {
    const multi = fixture(300, 60).build();
    assert.equal(multi.pages.size, 60);
    assert.equal([...multi.pages].reduce((n, p) => n + p.capacity, 0), 300);
    const cache = fixture(2050).build();
    assert.deepEqual([...cache.pages].map(p => p.capacity), [1024, 1024, 2]);
    let disposed = 0;
    for (const page of cache.pages) page.mesh.geometry.addEventListener('dispose', () => disposed++);
    cache.dispose();
    assert.equal(disposed, 3);
    assert.equal(cache.pages.size, 0);
});

test('unusual layouts, custom callbacks, material arrays and helper children stay native', () => {
    const {build, elements, materials} = fixture(7);
    elements[0].mesh.geometry.index.array[0] = 24;
    elements[1].mesh.geometry.setDrawRange(0, 12);
    elements[2].mesh.material = [materials[0]];
    elements[3].mesh.onBeforeRender = () => {};
    elements[4].mesh.add(new THREE.Object3D());
    elements[5].mesh.geometry.attributes.uv.normalized = true;
    const cache = build();
    assert.equal(cache.records.size, 1);
    assert.equal(cache.activeCount, 1);
    for (const {mesh} of elements.slice(0, 6)) assert.ok(cache.model.view.children.includes(mesh));
});

test('moving a bone updates native picking matrices without rewriting its local VBO', () => {
    const {build, elements, root} = fixture(3);
    const bone = new THREE.Object3D();
    bone.isGroup = true;
    root.add(bone);
    for (const {mesh} of elements) bone.add(mesh);
    const cache = build();
    const [page] = cache.pages;
    const version = page.mesh.geometry.attributes.position.version;
    bone.position.y = 7;
    cache.view.updateMatrixWorld(true);
    assert.equal(page.mesh.matrixWorld.elements[13], 7);
    assert.equal(elements[2].mesh.matrixWorld.elements[13], 7);
    assert.equal(elements[2].mesh.parent, bone);
    assert.equal(page.mesh.geometry.attributes.position.version, version);
    assert.equal(bone.children.length, 3);
});

test('a third-party shader override invalidates cached materials', () => {
    const {build, materials} = fixture(4);
    const cache = build();
    materials[0].onBeforeCompile = () => {};
    assert.equal(cache.prepare(), false);
    assert.equal(build().records.size, 0);
});

function groupedFixture() {
    const f = fixture(16);
    f.state.settings = {group_batches: true};
    const material = f.materials[0] = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: {SHADE: {value: true}},
        vertexShader: 'attribute float highlight; void main(){vec3 n=vec3(modelMatrix*vec4(normal,0.0));' +
            'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}'
    });
    for (const {mesh} of f.elements) {
        const bone = new THREE.Object3D();
        bone.isGroup = true;
        f.root.add(bone);
        bone.add(mesh);
        mesh.material = material;
    }
    const renderer = {capabilities: {isWebGL2: true, maxVertexUniforms: 1024}};
    return {...f, renderer, material};
}

test('cutout bones isolate intersecting Cubes and rejoin the original static mesh after separation', () => {
    const f = groupedFixture();
    const {renderer, material, elements} = f;
    f.Mode.selected.id = 'animate';
    f.Canvas.emptyMaterials = [];
    material.transparent = true;
    const map = new THREE.Texture({width: 1, height: 1, getContext: () => ({
        getImageData: () => ({data: new Uint8Array([0, 0, 0, 255])})
    })});
    map.minFilter = map.magFilter = THREE.NearestFilter;
    material.uniforms.map = {value: map};
    f.Texture.all.push({getMaterial: () => material});
    for (const cube of elements) cube.mesh.position.x *= 4;
    const bone = elements[1].mesh.parent;
    bone.add(elements[3].mesh);
    const cache = f.build();
    function draw(fallbacks) {
        assert.ok(cache.prepare());
        assert.equal(cache.chooseBatches(renderer), 1);
        cache.view.updateMatrixWorld(true);
        cache.view.onBeforeRender(renderer, cache.view);
        assert.equal(cache.modeFallbacks, fallbacks);
        assert.equal(cache.view.children.length, 1 + fallbacks);
        const body = cache.groupBatches.draws[0].geometry;
        assert.equal(body.drawRange.count, (elements.length - fallbacks) * 36);
        return body;
    }
    const geometry = draw(0);
    const version = geometry.index.version;
    assert.equal(draw(0), geometry);
    assert.equal(geometry.index.version, version);
    bone.position.x = -4;
    assert.equal(draw(4), geometry);
    const sorted = geometry.index.version;
    assert.ok(sorted > version);
    assert.equal(draw(4), geometry);
    assert.equal(geometry.index.version, sorted);
    bone.position.x = 0;
    assert.equal(draw(0), geometry);
    assert.equal(geometry.attributes.position.version, 0);
    assert.equal(geometry.attributes.uv.version, 0);
    assert.ok(geometry.index.version > sorted);
    cache.dispose();
});

test('group draws respect dynamic uniforms, render state and independent dirty edits', () => {
    const f = groupedFixture();
    const {renderer, material} = f;
    const cache = f.build();
    f.renderers.set(renderer, {cache});
    const draw = () => {
        assert.ok(cache.prepare());
        const count = cache.chooseBatches(renderer);
        cache.view.updateMatrixWorld(true);
        return count;
    };
    assert.equal(draw(), 1);
    const group = cache.view.children[0].children[0];
    const cube = f.elements[0], source = cache.records.get(cube).page.mesh.geometry.attributes;
    const positionVersion = source.position.version;
    const highlight = cube.mesh.geometry.attributes.highlight;
    highlight.array.fill(1);
    highlight.needsUpdate = true;
    f.markHighlight({element: cube});
    assert.equal(cache.dirty.size, 0);
    assert.equal(draw(), 1);
    assert.equal(source.position.version, positionVersion);
    assert.equal(group.geometry.attributes.highlight.getX(0), 1);
    cube.mesh.position.z = 2;
    f.markCubeDirty({element: cube});
    highlight.array.fill(0);
    highlight.needsUpdate = true;
    f.markHighlight({element: cube});
    assert.equal(cache.dirty.size, 1);
    material.uniforms.SHADE = {value: false};
    assert.equal(draw(), 1);
    assert.equal(group.material.uniforms.SHADE, material.uniforms.SHADE);
    assert.equal(group.geometry.attributes.highlight.getX(0), 0);
    assert.equal(group.geometry.attributes.position.getZ(0), cube.mesh.geometry.attributes.position.getZ(0) + 2);
    for (const [key, changed] of [['polygonOffsetFactor', 3], ['alphaTest', .4], ['stencilWrite', true]]) {
        const value = material[key];
        material[key] = changed;
        assert.equal(draw(), 16);
        material[key] = value;
        assert.equal(draw(), 1);
    }
    const bone = cube.mesh.parent;
    bone.visible = false;
    assert.equal(draw(), 16);
    bone.visible = true;
    bone.position.x = 7;
    assert.equal(draw(), 1);
    assert.equal(cube.mesh.matrixWorld.elements[12], 7);
    renderer.capabilities.isWebGL2 = false;
    assert.equal(draw(), 16);
    renderer.capabilities.isWebGL2 = true;
    renderer.capabilities.maxVertexUniforms = 128;
    assert.equal(draw(), 16);
    let disposed = 0;
    group.material.addEventListener('dispose', () => disposed++);
    group.geometry.addEventListener('dispose', () => disposed++);
    cache.dispose();
    assert.equal(disposed, 2);
});

test('selected meshes keep native parents and one live outline while the other bones stay batched', () => {
    const f = groupedFixture();
    const [a, b] = f.elements;
    const parent = a.mesh.parent;
    const outline = a.mesh.outline = new THREE.LineSegments();
    const pivot = f.Canvas.pivot_marker = new THREE.Object3D();
    a.mesh.add(outline, pivot);
    a.selected = true;
    const cache = f.build();
    f.renderers.set(f.renderer, {cache});
    let batch;
    function draw(...live) {
        assert.ok(cache.prepare());
        assert.equal(cache.chooseBatches(f.renderer), 1, 'keep the original grouped draw');
        cache.view.updateMatrixWorld(true);
        const children = cache.view.children[0].children;
        const grouped = children.filter(m => m.userData.mcmo_vbo);
        assert.equal(grouped.length, 1);
        if (!batch) batch = grouped[0];
        assert.equal(grouped[0], batch, 'selection should not recreate the VBO');
        assert.equal(children.length, 1 + live.length);
        for (const cube of live) assert.ok(children.includes(cube.mesh));
        assert.equal(batch.geometry.drawRange.count, (f.elements.length - live.length) * 36);
        assert.equal(cache.activeCount, f.elements.length - live.length);
        assert.equal(a.mesh.parent, parent);
        assert.equal(pivot.parent, a.mesh);
        assert.equal(outline.parent, a.mesh);
    }
    draw(a);
    // A pivot can change independently of the bone or the selection.
    pivot.scale.setScalar(3);
    draw(a);
    assert.equal(pivot.matrixWorld.elements[0], 3);
    a.mesh.position.z += 4;
    f.markCubeDirty({element: a});
    draw(a);
    assert.equal(pivot.matrixWorld.elements[14], 4);
    a.selected = false;
    f.markCubeDirty({element: a});
    draw(a); // visible outline alone still requires native drawing
    outline.visible = false;
    b.selected = true;
    f.markCubeDirty({element: a});
    f.markCubeDirty({element: b});
    draw(b);
    assert.equal(batch.geometry.attributes.position.getZ(0), a.mesh.geometry.attributes.position.getZ(0) + 4);
    b.selected = false;
    f.markCubeDirty({element: b});
    draw();
    cache.dispose();
});

test('an unrelated native helper still blocks grouping when a cube is selected', () => {
    const f = groupedFixture();
    const cube = f.elements[0];
    cube.selected = true;
    const helper = new THREE.Mesh(new THREE.BoxGeometry(), f.material);
    cube.mesh.parent.add(helper);
    const cache = f.build();
    assert.equal(cache.chooseBatches(f.renderer), 16);
    const branch = cache.branches.get(cube.mesh.parent);
    assert.ok(branch.view.children.includes(helper));
    assert.ok(branch.view.children.includes(cube.mesh));
    cache.dispose();
});

test('grouped slot changes survive a temporary fallback and detach with the grouped buffers', () => {
    const f = groupedFixture();
    const cube = f.elements[5], selected = f.elements[7];
    const cache = f.build();
    f.renderers.set(f.renderer, {cache});
    function draw() {
        assert.ok(cache.prepare());
        const batches = cache.chooseBatches(f.renderer);
        cache.view.updateMatrixWorld(true);
        return batches;
    }
    assert.equal(draw(), 1);
    const grouped = cache.view.children[0].children[0].geometry;
    const page = cache.records.get(cube).page;
    const source = page.mesh.geometry;
    function uploaded(geometry) {
        for (const attr of [geometry.index, ...Object.values(geometry.attributes)]) attr.updateRange.count = -1;
    }
    uploaded(grouped);
    const initial = grouped.index.version;
    for (let i = 0; i < 5; i++) assert.equal(draw(), 1);
    assert.equal(grouped.index.version, initial);
    const parent = f.elements[1].mesh.parent;
    parent.visible = false;
    assert.equal(draw(), 16);
    const highlight = cube.mesh.geometry.attributes.highlight;
    highlight.array.fill(1);
    highlight.needsUpdate = true;
    f.markHighlight({element: cube});
    cube.mesh.position.y += 3;
    f.markCubeDirty({element: cube});
    selected.selected = true;
    f.markCubeDirty({element: selected});
    assert.equal(draw(), 16);
    // The individual renderer consumes only its own upload ranges.
    uploaded(source);
    uploaded(cache.records.get(selected).page.mesh.geometry);
    parent.visible = true;
    assert.equal(draw(), 1);
    assert.equal(cache.view.children[0].children[0].geometry, grouped);
    assert.equal(grouped.drawRange.count, 15 * 36);
    assert.equal(grouped.index.version, initial + 1);
    assert.deepEqual(grouped.attributes.highlight.updateRange, {offset: 5 * 24, count: 24});
    assert.deepEqual(grouped.attributes.position.updateRange, {offset: 5 * 72, count: 72});
    assert.equal(grouped.attributes.highlight.getX(5 * 24), 1);
    assert.equal(grouped.attributes.position.getY(5 * 24), cube.mesh.geometry.attributes.position.getY(0) + 3);
    f.state.settings.group_batches = false;
    assert.equal(draw(), 16);
    assert.ok(!page.groupPart);
    const old = grouped.attributes.highlight.version;
    highlight.array.fill(0);
    highlight.needsUpdate = true;
    f.markHighlight({element: cube});
    assert.equal(grouped.attributes.highlight.version, old);
    f.state.settings.group_batches = true;
    assert.equal(draw(), 1);
    assert.equal(cache.view.children[0].children[0].geometry.attributes.highlight.getX(5 * 24), 0);
    cache.dispose();
    assert.ok(!page.groupPart);
});

function selectionFixture(flat = false) {
    const f = groupedFixture();
    f.Canvas.outlineMaterial = new THREE.LineBasicMaterial({transparent: true});
    for (const cube of f.elements) {
        const m = cube.mesh;
        if (flat) {
            f.root.remove(m.parent);
            f.root.add(m);
        }
        cube.selected = true;
        m.position.z = -m.position.x - 1;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3));
        m.outline = new THREE.Line(geometry, f.Canvas.outlineMaterial);
        m.outline.renderOrder = 2;
        m.add(m.outline);
    }
    const camera = new THREE.PerspectiveCamera();
    const cache = f.build();
    f.renderer.sortObjects = true;
    f.renderers.set(f.renderer, {cache});
    function draw() {
        assert.ok(cache.prepare());
        cache.chooseBatches(f.renderer, camera);
        cache.view.updateMatrixWorld(true);
        camera.updateMatrixWorld();
        cache.view.onBeforeRender(f.renderer, cache.view, camera);
        return cache.view.children[cache.viewIndex].children.filter(m => m.userData.mcmo_selection);
    }
    return {...f, cache, camera, draw};
}

test('selection palettes preserve opposite depth orders, use independent ranges and recover after fallback', () => {
    for (const flat of [false, true]) {
        const {cache, draw, elements, markCubeDirty, camera} = selectionFixture(flat);
        const [body, lines] = draw();
        assert.equal(cache.selectionCubes, 16);
        assert.equal(cache.selectionDraws, 2);
        assert.equal(cache.selection.draws[0].slots[0].mesh, elements[0].mesh);
        assert.equal(cache.selection.edges[0].slots[0].mesh, elements[15].mesh);
        const pos = body.geometry.attributes.position, edge = lines.geometry.attributes.position;
        pos.onUploadCallback();
        edge.onUploadCallback();
        const cube = elements[5], m = cube.mesh;
        const parent = m.parent;
        m.geometry.attributes.position.setX(0, 8);
        m.geometry.attributes.position.needsUpdate = true;
        m.outline.geometry.attributes.position.setX(0, 9);
        m.outline.geometry.attributes.position.needsUpdate = true;
        markCubeDirty({element: cube});
        assert.equal(draw()[0], body);
        assert.deepEqual(pos.updateRange, {offset: 5 * 72, count: 72});
        assert.deepEqual(edge.updateRange, {offset: 10 * 48, count: 48});
        const version = pos.version;
        m.position.y += 3;
        draw();
        assert.equal(pos.version, version);
        assert.equal(cache.selection.draws[0].view[5 * 16 + 13], 3);
        assert.equal(m.matrixWorld.elements[13], 3);
        const callback = m.outline.onBeforeRender;
        m.outline.onBeforeRender = () => {};
        assert.equal(draw().length, 0);
        m.outline.onBeforeRender = callback;
        assert.equal(draw()[0], body);
        const edges = m.outline.material;
        edges.depthWrite = false;
        assert.equal(draw().length, 0);
        edges.depthWrite = true;
        assert.equal(draw()[0], body);
        const overlay = new THREE.Group();
        const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({transparent: true}));
        line.renderOrder = 2;
        overlay.add(line);
        cache.scene.add(overlay);
        assert.equal(draw().length, 0);
        cache.scene.remove(overlay);
        assert.equal(draw()[0], body);
        line.material.dispose();
        line.geometry.dispose();
        camera.position.z = -30;
        camera.rotation.y = Math.PI;
        draw();
        assert.equal(cache.selection.draws[0].slots[0].mesh, elements[15].mesh);
        assert.equal(cache.selection.edges[0].slots[0].mesh, elements[0].mesh);
        assert.equal(m.parent, parent);
        assert.equal(m.outline.parent, m);
        let disposed = 0;
        for (const item of [body, lines]) {
            item.geometry.addEventListener('dispose', () => disposed++);
            item.material.addEventListener('dispose', () => disposed++);
        }
        cache.dispose();
        assert.equal(disposed, 4);
    }
});

function unmergedPageFixture(setup) {
    const f = fixture(103);
    f.state.settings = {frustum_culling: true, group_batches: false};
    setup?.(f);
    const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 20);
    camera.position.set(41, 0, 10);
    let draws = 0;
    const renderer = {
        render(scene, actualCamera) {
            assert.equal(actualCamera, camera);
            draws++;
            scene.updateMatrixWorld(true);
            camera.updateMatrixWorld();
            const keys = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix'];
            const before = keys.map(key => camera[key].clone());
            scene.onBeforeRender(this, scene, camera);
            assert.ok(keys.every((key, i) => camera[key].equals(before[i])), 'culling changed the drawn camera');
            return scene;
        },
        getRenderTarget: () => null, shadowMap: {enabled: false}
    };
    f.installPreviewRenderer({camera, renderer});
    const binding = f.renderers.get(renderer);
    const draw = () => renderer.render(f.scene, camera);
    draw();
    const {cache} = binding;
    const [page] = cache.pages;
    const {geometry} = page.mesh;
    return {...f, camera, binding, draw, cache, page, geometry, draws: () => draws};
}

test('rigid culling uses compact per-cube offsets for blocks with hidden cubes and missing faces', () => {
    const f = unmergedPageFixture(f => {
        f.Mode.selected.id = 'animate';
        f.elements[0].mesh.visible = false;
        f.elements[33].mesh.geometry.setIndex([0, 2, 1]);
        f.elements[100].mesh.visible = false;
    });
    const {camera, draw, page, geometry, binding} = f;
    assert.deepEqual(geometry.drawRange, {start: 31 * 36, count: 31 * 36 + 3});
    camera.position.x = 100;
    draw();
    assert.deepEqual(geometry.drawRange, {start: 94 * 36 + 3, count: 6 * 36});
    camera.position.x = 200;
    draw();
    assert.equal(page.mesh.visible, false);
    f.state.settings.frustum_culling = false;
    draw();
    assert.deepEqual(geometry.drawRange, {start: 0, count: 100 * 36 + 3});
    assert.equal(geometry.index.version, 0);
    f.uninstallPreviewRenderer(binding);
});

test('an unmerged page trims outer blocks, keeps stable slot offsets and restores its full range', () => {
    const f = unmergedPageFixture();
    const {camera, draw, cache, page, geometry, binding} = f;
    const indices = geometry.index.array.slice();
    assert.deepEqual(geometry.drawRange, {start: 32 * 36, count: 32 * 36});
    const passes = cache.culler.stats.passes;
    draw();
    assert.equal(cache.culler.stats.passes, passes);
    camera.position.x = 100;
    draw();
    assert.deepEqual(geometry.drawRange, {start: 96 * 36, count: 7 * 36});
    camera.position.x = 200;
    draw();
    assert.equal(page.mesh.visible, false);
    f.elements[0].mesh.position.x = 200;
    f.markCubeDirty({element: f.elements[0]});
    draw();
    assert.equal(page.mesh.visible, true);
    assert.deepEqual(geometry.drawRange, {start: 0, count: 32 * 36});
    f.state.settings.frustum_culling = false;
    draw();
    assert.deepEqual(geometry.drawRange, {start: 0, count: 103 * 36});
    assert.deepEqual(geometry.index.array, indices);
    assert.ok(f.elements.every(c => c.mesh.visible && c.mesh.parent === f.root));
    f.uninstallPreviewRenderer(binding);
});

test('static camera rounding does not repeat frustum checks or skip draws', () => {
    const {camera, cache, draw, draws, geometry} = unmergedPageFixture();
    const priorPasses = cache.culler.stats.passes;
    const priorDraws = draws();
    const inverse = camera.matrixWorldInverse.clone();
    for (let i = 0; i < 48; i++) {
        camera.position.x = 41 + (i % 2 ? 1 : -1) * 1e-13;
        camera.rotation.y = (i % 2 ? 1 : -1) * 1e-15;
        draw();
    }
    assert.ok(!camera.matrixWorldInverse.equals(inverse), 'fixture did not perturb the native view matrix');
    assert.equal(draws(), priorDraws + 48, 'continuous rendering stopped submitting unchanged scenes');
    assert.equal(cache.culler.stats.passes, priorPasses, 'static view rounding invalidated the cached frustum');
    assert.deepEqual(geometry.drawRange, {start: 32 * 36, count: 32 * 36});

    camera.zoom = 0.05;
    camera.updateProjectionMatrix();
    draw();
    assert.ok(cache.culler.stats.passes > priorPasses, 'changing the projection must invalidate the frustum');
    assert.deepEqual(geometry.drawRange, {start: 0, count: 96 * 36});
});

test('small camera movements accumulate against the last tested frustum', () => {
    const {camera, cache, draw} = unmergedPageFixture();
    const {stats} = cache.culler;
    const origin = camera.position.x;
    let span = 1e-13;
    // Find a movement large enough to update the frustum. Each step below
    // uses a fraction of it so the test doesn't hardcode the noise tolerance.
    while (span < 0.001) {
        const passes = stats.passes;
        camera.position.x = origin + span;
        draw();
        if (stats.passes > passes) break;
        span *= 2;
    }
    assert.ok(span < 0.001, 'a real camera movement did not update the frustum');
    camera.position.x = origin;
    draw();
    const start = stats.passes;
    for (let i = 1; i <= 16; i++) {
        camera.position.x = origin + (i * span) / 8;
        draw();
        if (i === 1) assert.equal(stats.passes, start, 'a single tiny step should reuse the frustum');
    }
    assert.ok(stats.passes > start, 'subthreshold steps hid cumulative camera motion');
});

test('disabled frustum culling restores draw ranges and ignores subsequent camera motion', () => {
    const {state, camera, cache, draw, geometry} = unmergedPageFixture();
    state.settings.frustum_culling = false;
    draw();
    assert.equal(cache.culler.stats.enabled, false);
    assert.deepEqual(geometry.drawRange, {start: 0, count: 103 * 36});
    const priorPasses = cache.culler.stats.passes;
    for (const x of [72, 200, 100]) {
        camera.position.x = x;
        draw();
    }
    assert.equal(cache.culler.stats.passes, priorPasses, 'disabled culling still scanned pages during a camera move');
    assert.deepEqual(geometry.drawRange, {start: 0, count: 103 * 36});

    state.settings.frustum_culling = true;
    draw();
    assert.equal(cache.culler.stats.enabled, true);
    assert.ok(cache.culler.stats.passes > priorPasses);
    assert.deepEqual(geometry.drawRange, {start: 96 * 36, count: 7 * 36});
});

test('full-rate submissions only flush after repeated stalls and stop when the view changes', () => {
    const f = fixture(32);
    f.state.settings = {adaptive_render: false};
    const camera = new THREE.PerspectiveCamera();
    let clock = 0, cost = 0, draws = 0, flushes = 0;
    const gl = {flush() { flushes++; }};
    const renderer = {
        render() { draws++; f.setTime(clock += cost); },
        getRenderTarget: () => null, getContext: () => gl, shadowMap: {enabled: false}
    };
    const preview = f.Preview.selected = {camera, renderer};
    f.installPreviewRenderer(preview);
    function draw(ms) {
        cost = ms;
        f.setTime(clock += 0.2);
        camera.updateMatrixWorld();
        renderer.render(f.scene, camera);
    }
    function burst() {
        for (let i = 0; i < 80; i++) draw(0.2);
        draw(7);
        draw(0.2);
        draw(6);
    }
    burst();
    assert.equal(flushes, 0);
    draw(5);
    draw(0.2);
    assert.equal(flushes, 2);
    assert.equal(draws, 85);
    camera.position.x += 0.1;
    draw(0.2);
    assert.equal(flushes, 2);
    burst();
    draw(4);
    assert.equal(flushes, 3);
    for (let i = 0; i < 800; i++) draw(2);
    const afterTimeout = flushes;
    draw(0.2);
    assert.equal(flushes, afterTimeout, 'flush burst did not expire');
    f.state.settings.adaptive_render = true;
    burst();
    draw(7);
    assert.equal(flushes, afterTimeout);
    f.uninstallPreviewRenderer(f.renderers.get(renderer));
});

function switchingView() {
    const f = fixture(128);
    const renderer = {render: scene => scene, getRenderTarget: () => null, shadowMap: {enabled: false}};
    const preview = f.Preview.selected = {renderer, camera: new THREE.PerspectiveCamera()};
    f.installPreviewRenderer(preview);
    const binding = f.renderers.get(renderer);
    function select(id) {
        f.Mode.selected = {id};
        f.switchWorkspace({mode: f.Mode.selected});
        renderer.render(f.scene, preview.camera);
        return binding.cache;
    }
    return {...f, binding, select};
}

test('mode cache retains the same pages and drops every parked buffer on invalidation or shutdown', () => {
    const f = switchingView(), edit = f.select('edit'), paint = f.select('paint'), animation = f.select('animate');
    const first = [...edit.pages][0];
    const versions = [first.mesh.geometry.attributes.position.version, first.mesh.geometry.index.version];
    assert.equal(f.select('edit'), edit);
    assert.deepEqual([first.mesh.geometry.attributes.position.version, first.mesh.geometry.index.version], versions);
    assert.equal(f.select('paint'), paint);
    assert.equal(f.select('animate'), animation);
    assert.equal(f.binding.inactive.size, 2);
    f.markBuffersStale();
    assert.equal(f.binding.inactive.size, 0);
    assert.ok(!edit.pages.size && !paint.pages.size);
    const fresh = f.select('edit');
    assert.notEqual(fresh, edit);
    const other = f.select('paint');
    f.uninstallPreviewRenderer(f.binding);
    assert.ok(!fresh.pages.size && !other.pages.size && !animation.pages.size);
});

test('mode cache rejects edited, replaced, moved, hidden or incompatible sources before the first draw', () => {
    for (const change of [
        (f, c) => { c.mesh.geometry.attributes.position.setX(0, 15); f.invalidateElements([c]); },
        (f, c) => { c.mesh.geometry.setAttribute('uv', c.mesh.geometry.attributes.uv.clone()); },
        (f, c) => { c.mesh.position.x += 5; },
        (f, c) => { c.mesh.visible = false; },
        (f, c) => { c.mesh.onBeforeRender = () => {}; },
        (f, c) => { c.mesh.geometry.attributes.normal.needsUpdate = true; }
    ]) {
        const f = switchingView(), edit = f.select('edit');
        f.select('paint');
        change(f, f.elements.at(-1));
        const rebuilt = f.select('edit');
        assert.notEqual(rebuilt, edit, String(change));
        assert.equal(edit.pages.size, 0);
        f.uninstallPreviewRenderer(f.binding);
    }
});

test('a second viewport releases retained mode pages and cannot borrow the first WebGL buffers', () => {
    const f = switchingView(), edit = f.select('edit');
    f.select('paint');
    assert.equal(f.binding.inactive.get('edit'), edit);
    const renderer = {render: scene => scene, getRenderTarget: () => null, shadowMap: {enabled: false}};
    const other = {renderer, camera: new THREE.PerspectiveCamera()};
    f.installPreviewRenderer(other);
    assert.equal(f.binding.inactive.size, 0);
    assert.equal(edit.pages.size, 0);
    const main = f.select('edit');
    renderer.render(f.scene, other.camera);
    const second = f.renderers.get(renderer);
    assert.notEqual([...main.pages][0].mesh.geometry, [...second.cache.pages][0].mesh.geometry);
    f.uninstallPreviewRenderer(second);
    f.uninstallPreviewRenderer(f.binding);
});

test('mode cache reconciles selection and pre-existing highlights, and bounds inactive retention', () => {
    const f = switchingView(), edit = f.select('edit'), cube = f.elements.at(-1);
    f.select('paint');
    cube.selected = true;
    assert.equal(f.select('edit'), edit);
    assert.equal(edit.nativeCubes.get(cube.mesh), cube);
    f.select('animate');
    cube.selected = false;
    const highlight = cube.mesh.geometry.attributes.highlight;
    highlight.array.fill(1);
    highlight.needsUpdate = true;
    assert.equal(f.select('edit'), edit);
    const record = edit.records.get(cube);
    assert.equal(record.page.mesh.geometry.attributes.highlight.getX(record.slot * 24), 1);
    assert.equal(edit.nativeCubes.size, 0);
    record.page.capacity = 20000;
    f.select('paint');
    assert.equal(edit.pages.size, 0);
    assert.ok(!f.binding.inactive.has('edit'));
    f.uninstallPreviewRenderer(f.binding);
});

test('invalid VBO pages are disposed before building replacement geometry', () => {
    const f = fixture(3);
    const renderer = {render: scene => scene, getRenderTarget: () => null, shadowMap: {enabled: false}};
    const preview = {renderer, camera: new THREE.PerspectiveCamera()};
    f.installPreviewRenderer(preview);
    const binding = f.renderers.get(renderer);
    renderer.render(f.scene, preview.camera);
    const old = binding.cache;
    const phases = [];
    for (const page of old.pages) page.mesh.geometry.addEventListener('dispose', () => phases.push('dispose'));
    const build = f.ModelBuffers.prototype.build;
    f.ModelBuffers.prototype.build = function() {
        phases.push('build');
        return build.call(this);
    };
    old.rebuild = true;
    renderer.render(f.scene, preview.camera);
    assert.notEqual(binding.cache, old);
    assert.deepEqual(phases, ['dispose', 'build']);
    f.uninstallPreviewRenderer(binding);
});

test('viewports own independent buffers, respect offscreen passes and preserve later wrappers', () => {
    const f = fixture(8);
    function createView() {
        const original = scene => scene;
        const renderer = {render: original, getRenderTarget: () => null, shadowMap: {enabled: false}};
        const preview = {renderer, camera: new THREE.PerspectiveCamera(), css_renderer: {render: original}};
        f.installPreviewRenderer(preview);
        const binding = f.renderers.get(renderer);
        const draw = () => renderer.render(f.scene, preview.camera);
        assert.notEqual(draw(), f.scene);
        assert.equal(preview.css_renderer.render(f.scene, preview.camera), binding.cache.view);
        return {binding, renderer, original, draw};
    }
    const a = createView(), b = createView();
    const attr = view => [...view.binding.cache.pages][0].mesh.geometry.attributes.position;
    assert.notEqual(attr(a), attr(b));
    attr(a).onUploadCallback();
    attr(b).onUploadCallback();
    for (const i of [2, 5]) {
        f.elements[i].mesh.position.y += 2;
        f.markCubeDirty({element: f.elements[i]});
        a.draw();
        assert.equal(attr(a).updateRange.count, 72);
        attr(a).updateRange.count = -1;
    }
    b.draw();
    assert.deepEqual(attr(b).updateRange, {offset: 144, count: 288});
    b.renderer.getRenderTarget = () => ({});
    assert.equal(b.draw(), f.scene);
    const older = a.renderer.render;
    const newer = a.renderer.render = (...args) => older(...args);
    f.uninstallPreviewRenderer(a.binding);
    f.uninstallPreviewRenderer(b.binding);
    assert.equal(a.renderer.render, newer);
    assert.equal(a.draw(), f.scene);
    assert.equal(b.renderer.render, b.original);
    assert.equal(f.renderers.size, 0);
});
