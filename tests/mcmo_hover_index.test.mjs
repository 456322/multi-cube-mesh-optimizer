import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import * as THREE from 'three';

const material = new THREE.MeshBasicMaterial();
class Cube {
    static preview_controller = {updateHighlight() {}};

    get preview_controller() { return Cube.preview_controller; }

    constructor(x = 0, y = 0, z = 0) {
        this.mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
        this.mesh.name = this.uuid = this.mesh.uuid;
        this.mesh.isElement = true;
        this.mesh.geometry.setAttribute('highlight', new THREE.BufferAttribute(new Uint8Array(24), 1));
        this.mesh.position.set(x, y, z);
        this.mesh.updateMatrixWorld(true);
    }
}

const source = readFileSync(new URL('../mcmo_src/vbo/hover_index.js', import.meta.url), 'utf8');
const CubeHoverIndex = vm.runInNewContext(source + '\nCubeHoverIndex', {THREE, Cube, Float32Array});
const down = (x, y) => new THREE.Raycaster(new THREE.Vector3(x, y, 40), new THREE.Vector3(0, 0, -1));

function intersections(raycaster, cubes) {
    return raycaster.intersectObjects(cubes.map(cube => cube.mesh), false)
        .map(hit => [hit.object.uuid, hit.faceIndex, hit.distance]);
}

test('the broad phase prunes a dense grid while retaining every native hit', () => {
    const cubes = Array.from({length: 1000}, (_, i) =>
        new Cube((i % 10) * 3, (Math.floor(i / 10) % 10) * 3, Math.floor(i / 100) * 3));
    const index = new CubeHoverIndex(cubes);
    assert.equal(index.valid, true);
    for (const [x, y] of [[0, 0], [9.25, 12.25], [27, 27], [4, 7], [27.5, 27.5], [-2, 21]]) {
        const raycaster = down(x, y);
        const candidates = Array.from(index.query(raycaster.ray));
        assert.ok(candidates.length <= 10);
        assert.deepEqual(intersections(raycaster, candidates), intersections(raycaster, cubes));
    }
    assert.equal(index.query(down(0, 0).ray).length, 10);
});

test('world bounds use actual vertices under a rotated, mirrored and scaled hierarchy', () => {
    const cube = new Cube(4, -2, 1);
    const parent = new THREE.Group();
    parent.position.set(-13, 2, 20);
    parent.rotation.set(.27, .62, -.18);
    parent.scale.set(2, .75, 1.4);
    parent.add(cube.mesh);
    cube.mesh.rotation.set(.4, -.93, .53);
    cube.mesh.scale.set(-1, .9, 1.3);
    parent.updateMatrixWorld(true);
    const center = new THREE.Vector3().setFromMatrixPosition(cube.mesh.matrixWorld);
    const raycaster = new THREE.Raycaster(center.clone().add(new THREE.Vector3(13, -6, 20)),
        new THREE.Vector3(-13, 6, -20).normalize());
    const {geometry} = cube.mesh;
    // The broad phase does not mutate or rely on optional geometry bounds.
    const oldBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(9, 9, 9), new THREE.Vector3(1, 1, 1));
    geometry.boundingBox = oldBox;
    const index = new CubeHoverIndex([cube, new Cube(40, 40, 40)]);
    assert.equal(index.valid, true);
    assert.deepEqual(Array.from(index.query(raycaster.ray)), [cube]);
    assert.equal(geometry.boundingBox, oldBox);
    geometry.computeBoundingBox();
    assert.ok(intersections(raycaster, [cube]).length);
});

test('coincident and hidden cube candidates retain the original element order', () => {
    const objects = [new Cube(0, 0, 2), new Cube(5), new Cube(), new Cube(0, 0, 2), new Cube(-5)];
    objects[0].mesh.visible = false;
    objects[3].locked = true;
    const index = new CubeHoverIndex(objects);
    const raycaster = down(0, 0);
    const candidates = Array.from(index.query(raycaster.ray));
    assert.deepEqual(candidates, [objects[0], objects[2], objects[3]]);
    assert.deepEqual(intersections(raycaster, candidates), intersections(raycaster, objects));
});

test('paint queries keep native elements ordered with Cube hits and detect replacement', () => {
    const locator = {}, mesh = {};
    const elements = [locator, new Cube(30), new Cube(), mesh, new Cube()];
    const native = new Map([[locator, {cube: locator, order: 0}], [mesh, {cube: mesh, order: 3}]]);
    const index = new CubeHoverIndex(elements, native);
    const returning = new CubeHoverIndex(elements, native);
    assert.ok(returning.refit(elements, () => true, new Map(native)));
    assert.deepEqual(Array.from(index.query(down(0, 0).ray)), [locator, elements[2], mesh, elements[4]]);
    assert.deepEqual(Array.from(index.query(down(10, 0).ray)), [locator, mesh]);
    elements[0] = {};
    const changed = new Map([[elements[0], {cube: elements[0], order: 0}], [mesh, {cube: mesh, order: 3}]]);
    assert.equal(returning.refit(elements, () => true, changed), false);
    assert.deepEqual(Array.from(index.query(down(0, 0).ray)), elements);
    assert.equal(index.valid, false);
});

test('changes to geometry and world matrices refit the leaf and every ancestor', () => {
    const cubes = Array.from({length: 16}, (_, i) => new Cube(i * 3));
    const index = new CubeHoverIndex(cubes);
    const cube = cubes[2];
    cube.mesh.geometry.translate(2, -1, 0);
    cube.mesh.position.set(80, -5, 0);
    cube.mesh.updateMatrixWorld(true);
    index.update(cube);
    assert.equal(index.valid, true);
    assert.deepEqual(Array.from(index.query(down(82, -6).ray)), [cube]);
    assert.equal(index.query(down(6, 0).ray).length, 0);
    assert.deepEqual(intersections(down(82, -6), [cube]), intersections(down(82, -6), cubes));
    assert.deepEqual(Array.from(index.query(down(33, 0).ray)), [cubes[11]]);
});

test('unsupported meshes and unknown updates invalidate the index', () => {
    for (const modify of [
        cube => { delete cube.mesh; },
        cube => { cube.mesh.raycast = () => {}; },
        cube => { cube.mesh.isSkinnedMesh = true; },
        cube => { cube.mesh.isInstancedMesh = true; },
        cube => { cube.mesh.geometry.morphAttributes.position = [cube.mesh.geometry.attributes.position.clone()]; },
        cube => { cube.mesh.geometry.attributes.position.setX(0, NaN); },
        cube => { cube.mesh.scale.setScalar(0); cube.mesh.updateMatrixWorld(true); }
    ]) {
        const cube = new Cube();
        modify(cube);
        assert.equal(new CubeHoverIndex([cube]).valid, false);
    }
    const cubes = [new Cube()];
    const known = new CubeHoverIndex(cubes);
    cubes[0].mesh.raycast = () => {};
    known.update(cubes[0]);
    assert.equal(known.valid, false);
    assert.deepEqual(Array.from(known.query(down(40, 0).ray)), cubes);

    const unknown = new CubeHoverIndex([new Cube()]);
    unknown.update(new Cube());
    assert.equal(unknown.valid, false);
    assert.equal(new CubeHoverIndex([]).query(down(0, 0).ray).length, 0);
});

test('bulk refit keeps the tree and recomputes each ancestor once with accurate world bounds', () => {
    const parent = new THREE.Group();
    const cubes = Array.from({length: 640}, (_, i) => {
        const cube = new Cube((i % 16) * 3, Math.floor(i / 16) * 3);
        parent.add(cube.mesh);
        return cube;
    });
    parent.updateMatrixWorld(true);
    const index = new CubeHoverIndex(cubes);
    const root = index.root;
    const merge = THREE.Box3.prototype.union;
    let merges = 0;
    function countMerges(node) {
        if (!node.left) return;
        node.box.union = function(box) {
            merges++;
            return merge.call(this, box);
        };
        countMerges(node.left);
        countMerges(node.right);
    }
    countMerges(root);
    parent.position.set(-50, 3, 1);
    parent.rotation.set(.3, .19, .77);
    parent.scale.set(-1.5, .6, 1);
    const edited = cubes[37];
    edited.mesh.geometry.attributes.position.setX(23, 30);
    edited.mesh.position.z -= 3;
    parent.updateMatrixWorld(true);
    assert.equal(index.refit(cubes, () => true), true);
    assert.equal(index.root, root);
    assert.equal(merges, cubes.length - 1);
    const expected = new CubeHoverIndex(cubes);
    assert.ok(root.box.equals(expected.root.box));
    assert.ok(cubes.every(c => index.leaves.get(c).box.equals(expected.leaves.get(c).box)));
    for (const cube of [cubes[0], cubes[639], edited]) {
        const center = cube.mesh.getWorldPosition(new THREE.Vector3());
        const raycaster = new THREE.Raycaster(center.clone().add(new THREE.Vector3(0, 0, 60)), new THREE.Vector3(0, 0, -1));
        assert.deepEqual(intersections(raycaster, Array.from(index.query(raycaster.ray))), intersections(raycaster, cubes));
    }
});

test('an incompatible bulk refit cannot leave a query using partially updated bounds', () => {
    for (const change of [
        cubes => cubes.reverse(),
        cubes => { cubes[1].mesh = new Cube(3).mesh; },
        cubes => { cubes[1].mesh.geometry.attributes.position.setX(23, Infinity); }
    ]) {
        const cubes = [new Cube(), new Cube(3)];
        const index = new CubeHoverIndex(cubes);
        cubes[0].mesh.position.x = 15;
        cubes[0].mesh.updateMatrixWorld(true);
        change(cubes);
        assert.equal(index.refit(cubes, () => true), false);
        assert.equal(index.valid, false);
        assert.deepEqual(Array.from(index.query(down(50, 0).ray)), cubes);
    }
});

test('large selection updates reuse the hover index on release', () => {
    const hover = readFileSync(new URL('../mcmo_src/vbo/hover.js', import.meta.url), 'utf8');
    const edits = readFileSync(new URL('../mcmo_src/vbo/edit_events.js', import.meta.url), 'utf8');
    const elements = Array.from({length: 512}, (_, i) => Object.assign(new Cube(i * 3), {selected: true}));
    const Project = {elements, selected_elements: elements.slice()};
    const Transformer = {dragging: false};
    const editStats = {boundsBuilds: 0, boundsUpdates: 0};
    const context = {THREE, Cube, Float32Array, Project, Transformer, editStats, activeProject: Project, Canvas: {updateCubeHighlights() {}},
        Toolbox: {selected: {id: 'move_tool'}}, Undo: {}, Modes: {edit: true}, Blockbench: {}, listen() {}};
    const Session = vm.runInNewContext([source, edits, hover, 'CubeHoverSession'].join('\n'), context);
    const session = new Session();
    session.refresh(false);
    const initial = session.index;
    const cube = elements[0];
    cube.mesh.position.y = 10;
    cube.mesh.updateMatrixWorld(true);
    Transformer.dragging = true;
    session.invalidateBounds();
    session.refresh(false);
    assert.equal(editStats.boundsRefits, 0);
    assert.equal(session.boundsStale, true);
    Transformer.dragging = false;
    session.refresh(false);
    assert.equal(session.index, initial);
    assert.equal(session.boundsStale, false);
    assert.deepEqual(Array.from(initial.query(down(0, 10).ray)), [cube]);
    assert.equal(initial.query(down(0, 0).ray).length, 0);
    for (const element of elements) session.dirty.add(element);
    session.refresh(false);
    assert.equal(editStats.boundsRefits, 2);
    assert.equal(session.dirty.size, 0);
    assert.equal(session.index, initial);
    assert.equal(editStats.boundsBuilds, 1);
    assert.equal(editStats.boundsUpdates, 0);

    Project.selected_elements.pop().selected = false;
    session.invalidateBounds();
    session.refresh(false);
    assert.equal(editStats.boundsRefits, 2);
    assert.equal(editStats.boundsBuilds, 2);
    assert.notEqual(session.index, initial);
});
