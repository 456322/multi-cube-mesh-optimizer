import assert from 'node:assert/strict';

export async function runTransformActionsSmoke(evaluate, until) {
    if (!await evaluate('Number(Blockbench.version.split(".")[0]) >= 5')) return {skipped: 'legacy transform tools'};
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const sliders = [
        ['slider_stretch_x', .125], ['slider_stretch_y', .25, true], ['slider_inflate', .125],
        ['slider_pos_x', .5], ['slider_size_x', .5], ['slider_rotation_x', 15]
    ];
    const actions = ['rotate_x_cw', 'flip_x', 'center_x'];
    try {
        const fixture = await run(({sliders, actions}) => {
            const previousProject = Project, previous = Preview.selected;
            newProject(Formats.free);
            const preview = new Preview({id: 'mcmo_transform_actions_smoke', antialias: false});
            const controller = Cube.preview_controller, renderer = preview.renderer;
            const settingsBefore = ['pixel_grid', 'constant_outlines', 'negative_size', 'stretch_linked',
                'transform_cube_from_center', 'undo_selections'].filter(k => settings[k]).map(k => [k, settings[k].value]);
            const t = window.mcmoTransformActionsTest = {
                previousProject, previous, project: Project, preview, renderer, format: Format,
                stretchCubes: Format.stretch_cubes, settingsBefore, references: new Map(),
                positionPerElement: BarItems.position_slider_per_element?.value
            };
            const handlers = [
                ...sliders.flatMap(([id]) => ['onBefore', 'change', 'onAfter'].map(method => [BarItems[id], method])),
                ...actions.map(id => [BarItems[id], 'onClick']), [renderer, 'render'],
                [Canvas, 'updatePositions'], [controller, 'updateGeometry'], [controller, 'updateTransform'],
                [window, 'updateSelection'], [UndoSystem.save.prototype, 'fromState'], [CubeFace.prototype, 'getUndoCopy']
            ];
            t.hooks = handlers.map(([target, key]) => [target, key, target?.[key], target && Object.hasOwn(target, key)]);
            const available = id => !!BarItems[id];
            if (!sliders.every(([id]) => available(id)) || !actions.every(available)) return {skipped: 'native commands unavailable'};
            for (const [k] of settingsBefore) settings[k].value = false;
            Format.stretch_cubes = true;
            if (BarItems.position_slider_per_element) BarItems.position_slider_per_element.value = false;
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            preview.controls.target.set(0, 12, 0);
            preview.camera.position.set(29, 32, 78);
            preview.controls.update();
            BarItems.move_tool.select();
            const cubes = t.cubes = [];
            for (let i = 0; i < 540; i++) {
                const from = [3 + i % 18, 4 + (i / 18 | 0) % 10, (i / 180 | 0) * 3];
                const to = from.map((v, axis) => v + .5 + (i + axis) % 3 * .125);
                const cube = new Cube({name: 'numeric_' + i, from, to, origin: [0, 0, 0],
                    color: 0, autouv: 0, box_uv: false}).init();
                Object.values(cube.faces).forEach((face, j) => {
                    const u = (i + j) % 12;
                    face.uv = [u, j, u + 3, j + 2];
                    face.rotation = (i + j) % 4 * 90;
                });
                cube.markAsSelected();
                cubes.push(cube);
            }
            Canvas.updateAll();
            updateSelection();
            TickUpdates.Run();
            const selection = Project.selected_elements;
            const meshes = cubes.map(c => c.mesh);
            const check = (ok, why) => { if (!ok) throw new Error(why); };
            t.check = check;
            t.stats = () => window.__mcmo_api.getStats();
            t.draw = () => renderer.render(Canvas.scene, preview.camera);
            t.flush = () => { TickUpdates.Run(); t.draw(); };
            t.snapshot = (stage) => {
                check(Project.selected_elements === selection && selection.length === cubes.length &&
                    !Group.multi_selected.length && selection.every((c, i) => c === cubes[i] && c.selected),
                    stage + ' changed selected elements');
                return cubes.map((c, i) => {
                    const mesh = c.mesh, {geometry} = mesh;
                    check(mesh === meshes[i] && mesh.parent === Project.model_3d && Project.nodes_3d[c.uuid] === mesh &&
                        OutlinerNode.uuids[c.uuid] === c && Project.elements[i] === c,
                        stage + ' changed Cube or native mesh identity ' + i);
                    return JSON.stringify([c.from, c.to, c.origin, c.rotation, c.inflate, c.stretch, c.uv_offset,
                        Object.values(c.faces).map(f => [f.uv, f.rotation, f.texture, f.enabled]),
                        mesh.outline.visible, mesh.matrixWorld.elements,
                        ...['position', 'normal', 'uv'].map(k => Array.from(geometry.attributes[k].array)),
                        Array.from(geometry.index.array), Array.from(mesh.outline.geometry.attributes.position.array),
                        geometry.boundingBox?.min.toArray(), geometry.boundingBox?.max.toArray()]);
                });
            };
            t.draw();
            return {cubes: cubes.length, linked: !!settings.stretch_linked};
        }, {sliders, actions});
        if (fixture.skipped) return fixture;
        const cases = sliders.filter(([, , linked]) => !linked || fixture.linked)
            .map(([id, delta, linked = false]) => ({id, delta, linked})).concat(actions.map(id => ({id})));
        const results = [];
        for (const optimized of [false, true]) {
            if (optimized) {
                await evaluate('BarItems.mcmo_optimize_model.click()');
                await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'numeric transform optimization');
            }
            const rows = [];
            for (const options of cases) rows.push(await run(async ({id, delta, linked, optimized}) => {
                const {check, references, snapshot, stats, flush} = mcmoTransformActionsTest;
                const action = BarItems[id];
                flush();
                const edits = stats().edits || {}, index = Undo.index, nativeCalls = BarItems[id].click;
                const before = snapshot(id + ' before');
                const compare = (stage, actual, expected, reason) => {
                    const i = actual.findIndex((data, j) => data !== expected[j]);
                    check(i === -1 && actual.length === expected.length, id + ' ' + stage + ' ' + reason + ' at Cube ' + i);
                };
                const againstNative = (stage, actual) => {
                    const key = id + ' ' + stage;
                    if (!optimized) references.set(key, actual);
                    else {
                        compare(stage, actual, references.get(key), 'differs from native');
                        references.delete(key);
                    }
                };
                let ms, commitMs = 0;
                if (delta != null) {
                    if (settings.stretch_linked) settings.stretch_linked.value = linked;
                    check(Condition(action.condition), id + ' is unavailable for the fixture');
                    action.onBefore();
                    check(Undo.current_save && Undo.index === index, id + ' did not begin one edit');
                    let start = performance.now();
                    action.change(value => value + delta);
                    action.change(value => value + delta);
                    ms = performance.now() - start;
                    flush();
                    againstNative('during', snapshot(id + ' during'));
                    start = performance.now();
                    action.onAfter(delta * 2);
                    commitMs = performance.now() - start;
                } else {
                    const start = performance.now();
                    action.click();
                    ms = performance.now() - start;
                }
                check(Undo.index === index + 1 && !Undo.current_save && BarItems[id].click === nativeCalls,
                    id + ' did not complete one native edit');
                flush();
                await Vue.nextTick();
                const changed = snapshot(id + ' changed');
                check(changed.some((data, i) => data !== before[i]), id + ' had no effect');
                againstNative('changed', changed);
                const after = stats();
                if (optimized) check(after.usingBuffers && after.cachedCubes === changed.length, id + ' lost the VBO cache');
                Undo.undo();
                flush();
                check(Undo.index === index, id + ' undo did not restore the history index');
                compare('undo', snapshot(id + ' undo'), before, 'failed to restore the model');
                Undo.redo();
                flush();
                check(Undo.index === index + 1, id + ' redo did not restore the history index');
                compare('redo', snapshot(id + ' redo'), changed, 'failed to restore the edited model');
                Undo.undo();
                flush();
                return {id, ms: +ms.toFixed(2), commitMs: +commitMs.toFixed(2),
                    live: (after.edits?.liveTransforms || 0) - (edits.liveTransforms || 0),
                    faces: (after.edits?.bulkFaceCopies || 0) - (edits.bulkFaceCopies || 0),
                    outlines: (after.edits?.reusedOutlines || 0) - (edits.reusedOutlines || 0)};
            }, {...options, optimized}));
            results.push(rows);
        }
        const [native, optimized] = results;
        assert.ok(optimized.some(row => row.live > 0), 'numeric transforms did not enter the accelerated path');
        assert.ok(optimized.some(row => row.outlines > 0), 'numeric transforms did not reuse outline geometry');
        assert.ok(optimized.every(row => row.faces > 0), 'transform action skipped the compatible Undo snapshot path ' +
            JSON.stringify(optimized.map(row => [row.id, row.faces, row.live])));
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore numeric transforms');
        const restored = await run(() => mcmoTransformActionsTest.hooks.every(([target, key, value, own]) =>
            target?.[key] === value && !!(target && Object.hasOwn(target, key)) === !!own) &&
            !Undo.current_save && window.__mcmo_api.getStats().bufferPages === 0);
        assert.ok(restored, 'numeric transforms left hooks or resources installed');
        return {cubes: fixture.cubes, native, optimized, restored};
    } finally {
        await run(async () => {
            const t = window.mcmoTransformActionsTest;
            if (!t) return;
            if (Project === t.project && Undo.current_save) Undo.cancelEdit(true);
            if (Project === t.project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            for (const [key, value] of t.settingsBefore) settings[key].value = value;
            t.format.stretch_cubes = t.stretchCubes;
            if (BarItems.position_slider_per_element) BarItems.position_slider_per_element.value = t.positionPerElement;
            t.previous?.fullscreen();
            t.previous?.occupyTransformer();
            t.preview.delete();
            await t.project.close(true);
            t.previousProject?.select?.();
            delete window.mcmoTransformActionsTest;
        });
    }
}
