import assert from 'node:assert/strict';

export async function runSelectCopySmoke(evaluate, until) {
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    if (!await evaluate('Number(Blockbench.version.split(".")[0]) >= 5 && !!Preview.prototype.moveSelRect')) {
        return {skipped: 'legacy selection controls'};
    }

    async function exercise(optimized) {
        try {
            const setup = await run(() => {
                const previousProject = Project, previous = Preview.selected;
                newProject(Formats.free);
                const project = Project;
                const preview = new Preview({id: 'mcmo_select_copy_smoke', antialias: false});
                const saved = {
                    settings: ['undo_selections', 'undo_limit', 'outliner_reveal_on_select', 'pixel_grid',
                        'constant_outlines', 'highlight_cubes'].filter(k => settings[k]).map(k => [k, settings[k].value]),
                    showGizmos: Canvas.show_gizmos, panel: Prop.active_panel,
                    duplicateMap: Clipbench.duplicate_map
                };
                const actionMethods = id => (SharedActions.actions[id] || []).map(action => action.run);
                const originals = {
                    actions: ['select_all', 'unselect_all', 'duplicate'].map(actionMethods),
                    clear: window.unselectAllElements, sync: window.updateSelection, tick: TickUpdates.Run,
                    click: preview.click, start: preview.startSelRect, move: preview.moveSelRect, stop: preview.stopSelRect,
                    cubeSelect: Cube.prototype.select, groupSelect: Group.prototype.select,
                    mark: Cube.prototype.markAsSelected, positions: Canvas.updatePositions,
                    duplicate: Cube.prototype.duplicate, groupDuplicate: Group.prototype.duplicate,
                    render: preview.renderer.render
                };
                window.mcmoSelectCopyTest = {previousProject, previous, project, preview, saved, originals, actionMethods};
                preview.fullscreen();
                preview.occupyTransformer();
                preview.setProjectionMode(false);
                Canvas.show_gizmos = false;
                settings.undo_selections.value = true;
                settings.undo_limit.value = Math.max(64, settings.undo_limit.value);
                settings.outliner_reveal_on_select.value = settings.pixel_grid.value = false;
                if (settings.constant_outlines) settings.constant_outlines.value = false;
                settings.highlight_cubes.value = true;
                Prop.active_panel = 'preview';
                if ('duplicate_map' in Clipbench) Clipbench.duplicate_map = new Map();
                BarItems.move_tool.select();
                const cubes = [], roots = [], groups = [];
                for (let side = 0; side < 2; side++) {
                    const x = side ? 21 : -21;
                    const root = new Group({name: 'Copy root ' + side, origin: [x, 10, 0],
                        rotation: [0, side ? -12 : 15, 0]}).init();
                    roots.push(root);
                    groups.push(root);
                    for (let i = 0; i < 4; i++) {
                        const origin = [x + (i % 2 - 0.5) * 12, 8, (i < 2 ? -1 : 1) * 7];
                        const bone = new Group({name: 'Copy bone ' + (side * 4 + i), origin,
                            rotation: [3 * i, 0, i - 2]}).addTo(root).init();
                        groups.push(bone);
                        for (let j = 0; j < 80; j++) {
                            const from = [origin[0] + (j % 5 - 2) * 2,
                                origin[1] + (Math.floor(j / 5) % 4 - 1.5) * 2.2,
                                origin[2] + (Math.floor(j / 20) - 1.5) * 1.7];
                            const ordinal = cubes.length;
                            const name = 'Select cube ' + ordinal;
                            // A distinct size identifies the original even when the copy
                            // gets a new name. Include face and box UVs in each subtree.
                            const cube = new Cube({name, from, to: from.map((v, k) =>
                                v + (k === 1 ? 0.8 + ordinal / 10000 : 0.9)),
                                color: 0, origin, box_uv: ordinal % 2 !== 0, uv_offset: [2, 3],
                                faces: {north: {uv: [1, 3, 4, 6], rotation: 90, tint: 1}}})
                                .addTo(bone).init();
                            cubes.push(cube);
                        }
                    }
                }
                Canvas.updateAll();
                TickUpdates.Run();
                preview.controls.target.set(0, 9, 0);
                preview.camera.position.set(4, 20, 103);
                preview.controls.update();
                const draw = () => preview.renderer.render(Canvas.scene, preview.camera);
                const numbers = values => values.map(value => Math.round(value * 1e7) / 1e7);
                const key = c => c.from.concat(c.to).join(',');
                const gl = preview.renderer.getContext();
                const assert = (ok, why) => { if (!ok) throw Error(why); };
                const measure = async (label, perform, snapshot, afterAction) => {
                    const t = performance.now();
                    perform();
                    const sync = performance.now();
                    const immediate = afterAction?.();
                    const tickStart = performance.now();
                    TickUpdates.Run();
                    const tick = performance.now();
                    await Vue.nextTick();
                    const vue = performance.now();
                    draw();
                    const render = performance.now();
                    return {label, ms: [sync - t, tick - tickStart, vue - tick, render - vue].map(v => +v.toFixed(2)),
                        selected: Outliner.selected.length, snapshot: snapshot(label), immediate};
                };
                draw();
                Object.assign(mcmoSelectCopyTest, {cubes, roots, groups, draw, numbers, key, measure, assert, gl,
                    selected: Project.selected_elements});
                return {cubes: cubes.length, groups: groups.length};
            });
            if (optimized) {
                await evaluate('BarItems.mcmo_optimize_model.click()');
                await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'select and duplicate optimization');
            } else {
                assert.equal(await evaluate('window.__mcmo_api.isEnabled()'), false, 'native comparison is optimized');
            }

            const selection = await run(async () => {
                const t = mcmoSelectCopyTest, {preview, cubes, roots, groups, measure, assert, draw} = t;
                const ordinal = new Map(cubes.map((c, i) => [c, i]));
                const groupIndex = new Map(groups.map((g, i) => [g, i]));
                const rows = [];
                const snapshot = label => {
                    const selected = Outliner.selected;
                    const member = new Set(selected);
                    assert(selected === t.selected && member.size === selected.length, 'selection array identity or uniqueness changed');
                    assert(cubes.every(c => c.selected === member.has(c)), label + ' selected flags do not match array, optimized=' + window.__mcmo_api.isEnabled());
                    assert(t.cubes.every(c => c.mesh === Project.nodes_3d[c.uuid] && c.mesh.parent === c.parent.mesh),
                        'selection moved a native Cube mesh');
                    return {
                        elements: selected.map(c => [ordinal.get(c), UVEditor.getSelectedFaces(c).join(',')]),
                        groups: Group.multi_selected.map(g => groupIndex.get(g)),
                        groupFlags: groups.map(g => g.selected),
                        outlines: cubes.filter(c => c.mesh.outline.visible).map(c => ordinal.get(c)),
                        highlighted: cubes.filter(c => c.mesh.geometry.attributes.highlight.array[0]).map(c => ordinal.get(c)),
                        undo: Undo.index, kind: Undo.history[Undo.index - 1]?.type ?? ''
                    };
                };
                const step = async (label, action) => rows.push(await measure(label, action, snapshot));
                const click = (c, modifiers = {}) => c.clickSelect({which: 1, ...modifiers}, true);
                const setFace = (c, faces) => UVEditor.getSelectedFaces(c, true).replace(faces);
                await step('outliner click', () => click(cubes[0]));
                setFace(cubes[0], ['north', 'west']);
                await step('Ctrl add', () => click(cubes[2], {ctrlOrCmd: true}));
                await step('Shift range', () => click(cubes[10], {shiftKey: true}));
                await step('group click', () => click(roots[0]));
                await step('group only', () => click(roots[0]));
                await step('Ctrl+A', () => BarItems.select_all.click());
                assert(Outliner.selected.length === cubes.length && Group.multi_selected.length === roots.length,
                    'select all did not reach the whole fixture');
                setFace(cubes[0], ['north']);
                await step('single after all', () => click(cubes[0]));
                assert(Outliner.selected[0] === cubes[0] && Outliner.selected.length === 1 &&
                    UVEditor.getSelectedFaces(cubes[0]).includes('north'), 'single selection lost the retained UV face');

                function mouse(x, y, init = {}) {
                    const rect = preview.canvas.getBoundingClientRect();
                    return {clientX: Math.round(rect.left + x * preview.width),
                        clientY: Math.round(rect.top + y * preview.height), ...init};
                }
                const temp = new THREE.Vector3();
                let hit;
                for (const c of cubes.slice(-80)) {
                    temp.copy(c.getWorldCenter()).project(preview.camera);
                    const xy = mouse((temp.x + 1) / 2, (1 - temp.y) / 2);
                    const pick = preview.raycast(xy);
                    if (pick?.element instanceof Cube && pick.element !== cubes[0]) { hit = {xy, cube: pick.element}; break; }
                }
                assert(hit, 'could not find a viewport click target');
                await step('viewport click', () => {
                    const event = new PointerEvent('pointerdown', {...hit.xy, button: 0, buttons: 1, pointerType: 'mouse'});
                    Object.defineProperties(event, {target: {value: preview.canvas}, which: {value: 1}});
                    Transformer.hoverAxis = null;
                    preview.click(event);
                    delete preview.selection.click_target;
                });
                assert(Outliner.selected.length === 1 && Outliner.selected[0] === hit.cube, 'viewport click selected another Cube');
                await step('clear', () => BarItems.unselect_all.click());

                const hidden = cubes[0], locked = cubes[1];
                hidden.visibility = false;
                locked.locked = true;
                Cube.preview_controller.updateVisibility(hidden);
                function begin(x, y) {
                    preview.startSelRect(mouse(x, y, {offsetX: x * preview.width, offsetY: y * preview.height,
                        pointerType: 'mouse', buttons: 1}));
                    assert(preview.selection.sr_move_f || preview.sr_move_f, 'rectangle did not register document listeners');
                }
                function move(x, y, modifiers = {}) {
                    const event = new MouseEvent('mousemove', mouse(x, y, {buttons: 1, ...modifiers}));
                    if (modifiers.ctrlKey) Object.defineProperty(event, 'ctrlOrCmd', {value: true});
                    document.dispatchEvent(event);
                }
                function end(x, y) {
                    document.dispatchEvent(new MouseEvent('mouseup', mouse(x, y, {button: 0, buttons: 0})));
                    delete preview.selection.click_target;
                    assert(!preview.selection.activated && !preview.selection.sr_move_f && !preview.sr_move_f &&
                        !Undo.current_selection_save, 'rectangle left listeners or a selection edit open');
                }
                const oldHistory = Undo.index;
                begin(0.17, 0.24);
                await step('perspective rectangle', () => move(0.45, 0.76));
                assert(Outliner.selected.length > 0 && Outliner.selected.length < cubes.length,
                    'perspective rectangle fixture has no partial hit');
                await step('same rectangle', () => move(0.45, 0.76));
                await step('grow rectangle', () => move(0.53, 0.83));
                await step('reverse rectangle', () => move(0.08, 0.09));
                await step('release rectangle', () => {
                    if (String(t.originals.move).includes('click_target')) preview.selection.click_target = {element: roots[1].children[0].children[0]};
                    move(0.48, 0.76);
                    // Settle locked-element removal before the host snapshots
                    // the area on mouseup, as on an ordinary drag frame.
                    TickUpdates.Run();
                    end(0.48, 0.76);
                });
                assert(Undo.index === oldHistory + 1 && Undo.history.at(-1)?.type === 'selection' &&
                    !Outliner.selected.includes(hidden) && !Outliner.selected.includes(locked),
                    'rectangle lost selection history, visibility or lock handling');
                await step('undo rectangle', () => Undo.undo());
                assert(Outliner.selected.length === 0, 'area selection undo did not restore the empty selection');
                await step('redo rectangle', () => Undo.redo());
                assert(Outliner.selected.length > 0, 'area selection redo did not restore the selected Cubes');
                preview.setProjectionMode(true, true);
                preview.controls.update();
                draw();
                begin(0.86, 0.80);
                const previous = new Set(Outliner.selected);
                await step('orthographic Shift rectangle', () => move(0.56, 0.16, {shiftKey: true}));
                assert([...previous].every(c => Outliner.selected.includes(c)), 'Shift rectangle lost part of the initial selection');
                await step('orthographic Ctrl rectangle', () => move(0.52, 0.21, {ctrlKey: true}));
                await step('release orthographic', () => end(0.52, 0.21));
                await step('clear rectangle selection', () => BarItems.unselect_all.click());

                hidden.visibility = true;
                locked.locked = false;
                Cube.preview_controller.updateVisibility(hidden);
                assert(t.gl.getError() === 0, 'WebGL error during selection');
                return rows;
            });

            const copies = [];
            for (const grouped of [false, true]) {
                copies.push(await run(async grouped => {
                    const {cubes, groups, roots, draw, measure, key, numbers, assert} = mcmoSelectCopyTest;
                    BarItems.unselect_all.click();
                    BarItems.select_all.click();
                    if (!grouped) {
                        for (const g of groups) g.selected = false;
                        Group.multi_selected.empty();
                    }
                    TickUpdates.Run();
                    await Vue.nextTick();
                    draw();
                    const originals = new Set(cubes), originalGroups = new Set(groups);
                    assert(Outliner.selected.length === cubes.length &&
                        Group.multi_selected.length === (grouped ? roots.length : 0), 'duplicate did not start from the intended selection');
                    const before = Undo.index;
                    const sources = new Map(cubes.map(c => [key(c), c]));
                    const originalSet = new Set([...cubes, ...groups].map(c => c.uuid));
                    const newCubes = () => Project.elements.filter(c => !originalSet.has(c.uuid));
                    const nodeLabel = n => n === 'root' || !n ? '' : n instanceof Cube ?
                        (originals.has(n) ? 'original:' : 'copy:') + n.name + '/' + key(n) :
                        (originalGroups.has(n) ? 'original:' : 'copy:') + n.name;
                    const traverse = list => list.map(n => n instanceof Group ? [nodeLabel(n), traverse(n.children)] : nodeLabel(n));
                    const selected = () => [Outliner.selected.map(nodeLabel), Group.multi_selected.map(nodeLabel)];
                    const snapshot = () => ({
                        roots: traverse(Outliner.root), selected: selected(),
                        copies: newCubes().map(c => [nodeLabel(c), nodeLabel(c.parent), numbers(c.mesh.matrixWorld.elements),
                            c.visibility, c.box_uv, c.uv_offset.slice(), Object.entries(c.faces).map(([name, f]) =>
                                [name, f.uv.slice(), f.rotation, f.texture, f.tint])])
                    });
                    const recordBefore = snapshot();
                    const world = () => {
                        const deltas = newCubes().map(c => {
                            const original = sources.get(key(c));
                            const distance = Math.max(...c.mesh.matrixWorld.elements.map((v, i) =>
                                Math.abs(v - original.mesh.matrixWorld.elements[i])));
                            return [c.mesh.parent !== c.parent.mesh, distance > 1e-5];
                        });
                        return [deltas.filter(v => v[0]).length, deltas.filter(v => v[1]).length];
                    };
                    const copy = await measure(grouped ? 'duplicate groups' : 'duplicate Cubes',
                        () => BarItems.duplicate.click(), snapshot, world);
                    const duplicateIds = newCubes().map(c => c.uuid);
                    assert(Undo.index === before + 1 && Undo.history[before]?.type === 'edit' && !Undo.current_save,
                        'duplication did not commit one native undo entry');
                    assert(new Set(duplicateIds).size === cubes.length && newCubes().length === cubes.length &&
                        cubes.every(c => OutlinerNode.uuids[c.uuid] === c), 'duplicate identities or original registrations changed');
                    assert(Group.all.length === groups.length * (grouped ? 2 : 1),
                        'duplicate generated the wrong number of groups');
                    for (const c of newCubes()) {
                        const original = sources.get(key(c));
                        assert(original && c !== original && c.mesh !== original.mesh && c.from !== original.from &&
                            OutlinerNode.uuids[c.uuid] === c && !c.mesh.userData.mcmo_vbo &&
                            Object.keys(c.faces).every(k => c.faces[k] !== original.faces[k] && c.faces[k].uv !== original.faces[k].uv),
                            'duplicate shares model or face data with its source');
                    }
                    if (!grouped) assert(world().every(v => v === 0), 'ungrouped duplication left stale native matrices');
                    const undone = await measure('undo duplicate', () => Undo.undo(), snapshot);
                    assert(Undo.index === before && !newCubes().length && Group.all.length === groups.length,
                        'duplicate undo left new nodes or the wrong history index');
                    assert(JSON.stringify(undone.snapshot.roots) === JSON.stringify(recordBefore.roots),
                        'duplicate undo changed the original hierarchy');
                    const redone = await measure('redo duplicate', () => Undo.redo(), snapshot);
                    assert(Undo.index === before + 1 && duplicateIds.every(id => OutlinerNode.uuids[id]?.mesh) &&
                        newCubes().length === duplicateIds.length, 'duplicate redo did not restore the same UUIDs');
                    assert(JSON.stringify(redone.snapshot.roots) === JSON.stringify(copy.snapshot.roots),
                        'duplicate redo changed the copied hierarchy');
                    Undo.undo();
                    TickUpdates.Run();
                    return {copy, undone, redone};
                }, grouped));
            }
            const edits = await evaluate('window.__mcmo_api.getStats().edits');
            if (optimized) {
                await evaluate('BarItems.mcmo_restore_model.click()');
                await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore selection and duplication');
            }
            const restored = await run(() => {
                const {preview, originals: o, actionMethods} = mcmoSelectCopyTest;
                return preview.renderer.render === o.render && preview.click === o.click &&
                    preview.startSelRect === o.start && preview.moveSelRect === o.move && preview.stopSelRect === o.stop &&
                    window.unselectAllElements === o.clear && window.updateSelection === o.sync && TickUpdates.Run === o.tick &&
                    Cube.prototype.markAsSelected === o.mark && Cube.prototype.select === o.cubeSelect &&
                    Group.prototype.select === o.groupSelect && Canvas.updatePositions === o.positions &&
                    Cube.prototype.duplicate === o.duplicate && Group.prototype.duplicate === o.groupDuplicate &&
                    ['select_all', 'unselect_all', 'duplicate'].every((id, i) => actionMethods(id).length === o.actions[i].length &&
                        actionMethods(id).every((fn, j) => fn === o.actions[i][j]));
            });
            assert.ok(restored, 'selection or duplication left an installed wrapper after restore');
            return {setup, selection, copies, edits, restored};
        } finally {
            await run(async () => {
                const t = window.mcmoSelectCopyTest;
                if (!t) return;
                const {preview, previous, previousProject, project, saved} = t;
                try {
                    if (preview.selection.sr_move_f || preview.sr_move_f) preview.stopSelRect();
                    if (Project === project && window.__mcmo_api.isEnabled()) BarItems.mcmo_restore_model.click();
                } finally {
                    for (const [key, value] of saved.settings) settings[key].value = value;
                    if ('duplicate_map' in Clipbench) Clipbench.duplicate_map = saved.duplicateMap;
                    Canvas.show_gizmos = saved.showGizmos;
                    previous.fullscreen();
                    previous.occupyTransformer();
                    preview.delete();
                    await project.close(true);
                    previousProject?.select?.();
                    Prop.active_panel = saved.panel;
                    delete window.mcmoSelectCopyTest;
                }
            });
        }
    }

    const native = await exercise(false);
    const optimized = await exercise(true);
    const stats = optimized.edits;
    assert.ok(stats.clickQueries > 0 && stats.areaMoves > 0 && stats.areaReused > 0,
        'viewport actions did not query the index and reuse the projected Cube bounds');
    assert.ok(stats.bulkRemove > 0 && stats.selectionChanges > 0 && stats.selectionScans > 0,
        'selection actions missed the incremental synchronization path');
    assert.ok(stats.duplicateActions === 2 && stats.duplicateAdds === native.setup.cubes * 2 &&
        stats.duplicateSkippedRefreshes > 0, 'Ctrl+D used the unoptimized path for stock Cubes or groups');
    assert.deepEqual(optimized.setup, native.setup);
    assert.equal(optimized.selection.length, native.selection.length);
    optimized.selection.forEach((row, i) => {
        assert.deepEqual([row.label, row.snapshot], [native.selection[i].label, native.selection[i].snapshot],
            'selection differs at ' + row.label);
    });
    optimized.copies.forEach((copy, i) => {
        for (const step of ['copy', 'undone', 'redone']) {
            const expected = native.copies[i][step];
            assert.deepEqual(copy[step].snapshot, expected.snapshot, 'copy data differs at ' + copy.copy.label + ' ' + step);
            if (step === 'copy') {
                assert.ok(copy[step].immediate.every((total, j) => total <= expected.immediate[j]),
                    'copy regressed mesh parents or matrices before the first render');
            }
        }
    });
    const brief = ({label, selected, ms, immediate}) => ({label, selected, ms, immediate});
    return {
        ...native.setup,
        native: {selection: native.selection.map(brief), copies: native.copies.map(row => brief(row.copy))},
        optimized: {selection: optimized.selection.map(brief), copies: optimized.copies.map(row => brief(row.copy)),
            edits: optimized.edits},
        restored: native.restored && optimized.restored
    };
}
