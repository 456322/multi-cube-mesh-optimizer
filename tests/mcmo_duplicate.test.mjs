import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const read = name => readFileSync(new URL('../mcmo_src/vbo/' + name + '.js', import.meta.url), 'utf8');
const optimizer = read('bulk_actions').split('    function installBulkActions')[0] + read('duplicate');
const fixture = String.raw`
    let id = 0;
    let nativePositions = 0, updates = 0, snapshots = 0, sliderUpdates = 0;
    Array.prototype.safePush = function(item) { if (!this.includes(item)) { this.push(item); return true; } return false; };
    Array.prototype.empty = function() { this.splice(0); };
    const Project = {elements: [], groups: [], selected_elements: [], roots: []}, activeProject = Project;
    const Outliner = {elements: Project.elements, selected: Project.selected_elements};
    const Modes = {edit: true}, Format = {bone_rig: true}, TickUpdates = {}, Transformer = {};
    const state = {enabled: true}, previewScheduler = null;
    const Blockbench = {events: {}, dispatchEvent() {}};
    function markCubeDirty() {}
    function markSelection() {}
    function markHighlight() {}
    function markVisibility() {}
    function removeCachedCube() {}
    function updateNslideValues() { sliderUpdates++; }
    function updateSelection() {
        const members = new Set(Outliner.selected);
        for (const cube of Project.elements) cube.selected = members.has(cube);
    }
    function withBulkUndoFaces(run) { snapshots++; return run(); }
    const Undo = {
        initEdit({outliner}) { this.current_save = {outliner}; },
        finishEdit(label) { this.last = label; delete this.current_save; },
    };
    const Canvas = {
        updateAllBones(groups = Project.groups) {
            for (const group of groups) group.preview_controller.updateTransform(group);
        },
        updateView({elements, groups}) {
            for (const cube of elements) {
                cube.preview_controller.updateTransform(cube);
                updates++;
            }
            for (const group of groups || []) group.preview_controller.updateVisibility(group);
            Blockbench.dispatchEvent("update_view");
        },
        updatePositions() {
            nativePositions++;
            updateNslideValues();
            const elements = Outliner.selected.slice();
            this.updateAllBones();
            this.updateView({elements});
        },
    };
    class OutlinerNode {
        static uuids = {};
        constructor(name) { this.uuid = ++id; this.name = name; this.parent = null; this.selected = false; }
        siblings(parent = this.parent) { return parent?.children || Project.roots; }
        init() { OutlinerNode.uuids[this.uuid] = this; return this; }
        addTo(parent) {
            const previous = this.siblings();
            const i = previous.indexOf(this);
            if (i >= 0) previous.splice(i, 1);
            this.parent = parent;
            this.siblings().push(this);
            return this;
        }
        sortInBefore(origin, offset) {
            this.parent = origin.parent;
            const list = this.siblings();
            list.splice(list.indexOf(origin) + offset, 0, this);
            return this;
        }
    }
    class OutlinerElement extends OutlinerNode {
        init() { super.init(); Project.elements.safePush(this); this.preview_controller.setup(this); return this; }
        duplicate() {
            const copy = new Cube(this.name, this.uv.slice());
            copy.sortInBefore(this.siblings().findLast(node => node.selected || node === this), 1).init();
            const index = Outliner.selected.indexOf(this);
            if (index >= 0) Outliner.selected[index] = copy;
            else Outliner.selected.push(copy);
            TickUpdates.selection = true;
            return copy;
        }
        markAsSelected() { Outliner.selected.safePush(this); this.selected = true; }
    }
    class Cube extends OutlinerElement {
        static preview_controller = {
            events: {setup: [markCubeDirty], update_transform: [markCubeDirty]},
            setup(cube) { cube.mesh = {parent: cube.parent}; },
            updateTransform(cube) { cube.mesh.parent = cube.parent; },
        };
        preview_controller = Cube.preview_controller;
        constructor(name, uv = [0,1,2,3]) { super(name); this.uv = uv; }
        init() { return super.init(); }
    }
    class Group extends OutlinerNode {
        static all = Project.groups;
        static multi_selected = [];
        static preview_controller = {
            events: {},
            updateTransform(group) { group.mesh = {parent: group.parent}; },
            updateVisibility() {},
        };
        children = [];
        preview_controller = Group.preview_controller;
        init() { super.init(); Project.groups.push(this); this.preview_controller.updateTransform(this); return this; }
        getChildlessCopy() { return new Group(this.name); }
        multiSelect() {
            this.selected = true;
            Group.multi_selected.safePush(this);
            this.children.forEach(node => node instanceof Group ? node.multiSelect() : node.markAsSelected());
        }
        duplicate() {
            const copy = this.getChildlessCopy(false).sortInBefore(this, 1).init();
            for (const child of this.children) child.duplicate().addTo(copy);
            Canvas.updatePositions();
            return copy;
        }
    }
    const Clipbench = {};
    const groupAction = {subject: 'outliner', run() {
        Undo.initEdit({outliner: true});
        const groups = Group.multi_selected.slice().filter(group => !group.parent?.selected);
        Group.multi_selected.empty();
        for (const group of groups) group.duplicate().multiSelect();
        updateSelection();
        Undo.finishEdit("Duplicate group");
    }};
    const elementAction = {subject: 'outliner', run() {
        Undo.initEdit({outliner: true});
        const selection = Outliner.selected.slice();
        Outliner.selected.empty();
        for (const cube of selection.reverse()) cube.duplicate().markAsSelected();
        updateSelection();
        Undo.finishEdit("Duplicate elements");
    }};
    const SharedActions = {actions: {duplicate: [groupAction, elementAction]}};
`;

function run(task, minify = false) {
    const context = vm.createContext({});
    const host = transformSync(fixture, {target: 'es2022', minifyWhitespace: minify, minifySyntax: minify}).code;
    vm.runInContext(host + '\n' + optimizer, context);
    return JSON.parse(vm.runInContext(task, context));
}

test('duplicate Cubes in native order and restore temporary methods', () => {
    const task = String.raw`
        const cleanups = [], stats = {};
        const action = elementAction.run, init = Cube.prototype.init, duplicate = Cube.prototype.duplicate;
        const original = [];
        for (let i = 0; i < 128; i++) {
            const cube = new Cube('cube' + i).addTo(null).init();
            cube.markAsSelected();
            original.push(cube);
        }
        installDuplicateActions(cleanups, stats);
        elementAction.run();
        const copies = Project.elements.slice(original.length);
        const sameOrder = copies.every((copy, i) =>
            copy.name === original.at(-i - 1).name && copy.uv !== original.at(-i - 1).uv && copy.selected &&
            copy === Outliner.selected[i] && copy === Project.roots[original.length + i]);
        cleanups.reverse().forEach(dispose => dispose());
        JSON.stringify({sameOrder, stats, snapshots, label: Undo.last, length: Project.elements.length,
            restored: elementAction.run === action && Cube.prototype.init === init && Cube.prototype.duplicate === duplicate &&
                !Object.hasOwn(Outliner.selected, 'indexOf') && !Object.hasOwn(Project.elements, 'safePush')});
    `;
    for (const minify of [false, true]) {
        const result = run(task, minify);
        assert.equal(result.sameOrder, true);
        assert.equal(result.stats.duplicateAdds, 128);
        assert.equal(result.stats.duplicateLookups, 128);
        assert.equal(result.snapshots, 1);
        assert.equal(result.label, 'Duplicate elements');
        assert.equal(result.length, 256);
        assert.equal(result.restored, true);
    }
});

test('refresh a duplicated group tree once and preserve native refresh for a view listener', () => {
    const task = String.raw`
        const cleanups = [], stats = {};
        const root = new Group('root').addTo(null).init();
        const inner = new Group('inner').addTo(root).init();
        for (let i = 0; i < 128; i++) new Cube('cube' + i).addTo(inner).init();
        root.multiSelect();
        installDuplicateActions(cleanups, stats);
        groupAction.run();
        const copied = Project.roots[1], child = copied.children[0];
        JSON.stringify({valid: child.mesh.parent === copied && child.children.every(c => c.mesh.parent === child),
            nativePositions, updates, stats, label: Undo.last});
    `;
    const optimized = run(task, true);
    assert.equal(optimized.valid, true);
    assert.equal(optimized.nativePositions, 0);
    assert.equal(optimized.updates, 128);
    assert.equal(optimized.stats.duplicateGroupRefreshes, 1);
    assert.equal(optimized.stats.duplicateSkippedRefreshes, 1);
    assert.equal(optimized.label, 'Duplicate group');
    const compatible = run(task.replace('groupAction.run();', 'Blockbench.events.update_view = [() => {}]; groupAction.run();'));
    assert.equal(compatible.stats.duplicateGroupRefreshes, 0);
    assert.equal(compatible.nativePositions, 2);
});

test('refresh cached selection membership between duplicated root groups', () => {
    const result = run(String.raw`
        for (let i = 0; i < 2; i++) {
            const root = new Group('root' + i).addTo(null).init();
            const inner = new Group('inner' + i).addTo(root).init();
            for (let j = 0; j < 64; j++) new Cube('cube' + j).addTo(inner).init();
            root.multiSelect();
        }
        const stats = {};
        const safePush = Array.prototype.safePush;
        function runSelection(apply) {
            if (Outliner.selected.safePush !== safePush) return apply();
            let members, length;
            function mark() {
                if (!members || length !== Outliner.selected.length) {
                    members = new Set(Outliner.selected);
                    length = Outliner.selected.length;
                }
                if (!members.has(this)) Outliner.selected.push(this);
                this.selected = true;
            }
            return withBulkMethod(Cube.prototype, 'markAsSelected', mark, apply);
        }
        installDuplicateActions([], stats, runSelection);
        groupAction.run();
        const selected = new Set(Outliner.selected);
        JSON.stringify({length: Outliner.selected.length, size: selected.size,
            originalsSelected: Project.elements.slice(0, 128).some(cube => selected.has(cube)),
            refreshes: stats.duplicateGroupRefreshes});
    `);
    assert.deepEqual(result, {length: 128, size: 128, originalsSelected: false, refreshes: 2});
});
