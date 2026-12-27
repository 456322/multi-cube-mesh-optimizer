import assert from 'node:assert/strict';

export async function runSizeSliderSmoke(evaluate, until) {
    if (!await evaluate('parseInt(Blockbench.version) >= 5 && ["x","y","z"].every(axis => BarItems["slider_size_" + axis]?.slide)')) {
        return {skipped: 'legacy size controls'};
    }
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const cases = [
        {name: 'size_x', axis: 0, moves: [[1], [4], [6, true], [7], [6, true], [6]]},
        {name: 'centered_y', axis: 1, centered: true, moves: [[1], [2], [4, true], [3, true]]},
        {name: 'inverted_z', axis: 2, moves: [[-1], [-2], [-4, true], [-3, true]]},
        {name: 'integer_fallback', axis: 0, integer: true, moves: [[1], [3], [7, true], [6, true]]}
    ];
    try {
        await run(() => {
            const previousProject = Project, previous = Preview.selected;
            newProject(Formats.free);
            const preview = new Preview({id: 'mcmo_size_slider_smoke', antialias: false});
            const sliders = ['x', 'y', 'z'].map(axis => BarItems['slider_size_' + axis]);
            const keys = ['edit_size', 'shift_size', 'pixel_grid', 'constant_outlines', 'negative_size',
                'transform_cube_from_center', 'undo_selections'].filter(key => settings[key]);
            const t = window.mcmoSizeSliderTest = {
                previousProject, previous, project: Project, format: Format, integerSize: Format.integer_size,
                preview, sliders, refs: new Map(), renderer: preview.renderer,
                saved: keys.map(k => [k, settings[k].value])
            };
            const hooks = ['slide', 'onBefore', 'onAfter', 'change', 'get', 'update'];
            t.methods = sliders.map(slider => hooks.map(key => [key, slider[key], Object.hasOwn(slider, key)]));
            t.savedSliders = sliders.map(slider => ['sliding', 'pre', 'sliding_start_pos', 'last_value']
                .map(key => [key, slider[key], Object.hasOwn(slider, key)]));
            for (const key of keys) settings[key].value = {edit_size: 16, shift_size: 64}[key] || false;
            Format.integer_size = false;
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            preview.controls.target.set(0, 13, 0);
            preview.camera.position.set(29, 32, 71);
            preview.controls.update();
            BarItems.move_tool.select();
            const cubes = t.cubes = [];
            for (let i = 0; i < 600; i++) {
                const from = [(i % 20 - 9.5) * 1.375, 4 + (i / 20 | 0) % 10 * 1.625, (i / 200 | 0) * 3.5];
                const to = from.map((v, axis) => v + .75 + (i + axis) % 3 * .125);
                const cube = new Cube({name: 'size_slider_' + i, from, to, origin: [0, 0, 0],
                    autouv: 0, box_uv: false, color: 0}).init();
                Object.values(cube.faces).forEach((face, j) => { face.uv = [j, 0, j + 3, 2]; });
                cube.markAsSelected();
                cubes.push(cube);
            }
            const renderer = t.renderer, gl = renderer.getContext();
            const meshes = cubes.map(c => c.mesh), nativeMeshes = new Set(meshes);
            const selection = Project.selected_elements;
            const check = t.check = (ok, why) => { if (!ok) throw new Error(why); };
            t.stats = () => window.__mcmo_api.getStats();
            t.draw = () => renderer.render(Canvas.scene, preview.camera);
            t.flush = () => { TickUpdates.Run(); t.draw(); };
            t.snapshot = stage => {
                check(Project.selected_elements === selection && selection.length === cubes.length &&
                    selection.every((c, i) => c === cubes[i] && c.selected), stage + ' changed the selection');
                return JSON.stringify(cubes.map((c, i) => {
                    const mesh = c.mesh;
                    check(mesh === meshes[i] && mesh.parent === Project.model_3d && Project.elements[i] === c,
                        stage + ' changed Cube order or mesh identity');
                    const {geometry} = mesh;
                    return [c.from, c.to, c.origin, c.rotation, c.stretch, c.inflate, c.autouv, c.uv_offset,
                        Object.values(c.faces).map(f => f.uv), Array.from(geometry.attributes.position.array),
                        Array.from(geometry.attributes.uv.array), Array.from(mesh.outline.geometry.attributes.position.array),
                        geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()];
                }));
            };
            t.geometryVersions = () => meshes.map(m => [m.geometry.attributes.position.version,
                m.outline.geometry.attributes.position, m.outline.geometry.attributes.position.version]);
            t.pixels = () => {
                const render = renderer.renderBufferDirect;
                const background = Canvas.scene.background;
                const alpha = renderer.getClearAlpha(), color = renderer.getClearColor(new THREE.Color()).clone();
                const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                check(w && h, 'empty size slider viewport');
                const data = new Uint8Array(w * h * 4);
                renderer.renderBufferDirect = function(camera, scene, geometry, material, object, group) {
                    if (nativeMeshes.has(object) || object.userData.mcmo_selection === 'body') {
                        return render.call(this, camera, scene, geometry, material, object, group);
                    }
                };
                try {
                    Canvas.scene.background = null;
                    renderer.setClearColor(0, 0);
                    t.draw();
                    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
                    return data;
                } finally {
                    renderer.renderBufferDirect = render;
                    renderer.setClearColor(color, alpha);
                    Canvas.scene.background = background;
                }
            };
            t.diff = (a, b) => {
                check(a.length === b.length, 'size slider viewport changed resolution');
                let changed = 0, visible = 0;
                for (let i = 3; i < a.length; i += 4) {
                    const lhs = !!a[i], rhs = !!b[i];
                    changed += lhs !== rhs;
                    visible += lhs || rhs;
                }
                return {changed, visible};
            };
            t.begin = slider => {
                slider.update();
                slider.last_value = slider.value;
                slider.onBefore();
                slider.sliding = true;
                slider.pre = 0;
                slider.sliding_start_pos = 500;
            };
            t.move = (slider, offset, shiftKey = false) => {
                const x = slider.sliding_start_pos + offset * slider.sensitivity;
                slider.slide(x, new MouseEvent('mousemove', {clientX: x, shiftKey, buttons: 1}));
                return Number.parseFloat(slider.value);
            };
            t.end = slider => {
                delete slider.sliding;
                Blockbench.setStatusBarText();
                slider.onAfter(Number.parseFloat(slider.value) - Number.parseFloat(slider.last_value));
            };
            Canvas.updateAll();
            updateSelection();
            renderer.setSize(384, 256, false);
            t.flush();
        });

        const result = {};
        for (const optimized of [false, true]) {
            if (optimized) {
                await evaluate('BarItems.mcmo_optimize_model.click()');
                await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'size slider optimization');
            }
            const rows = [];
            for (const item of cases) rows.push(await run(({name, axis, centered, integer, moves, optimized}) => {
                const t = mcmoSizeSliderTest, {check, stats, snapshot, pixels, diff, refs, sliders, cubes} = t;
                const slider = sliders[axis];
                settings.transform_cube_from_center.value = !!centered;
                Format.integer_size = !!integer;
                t.flush();
                const fast = optimized && !integer;
                const index = Undo.index, start = snapshot(name + ' before');
                const versions = t.geometryVersions(), firstPixels = pixels(), beforeStats = stats();
                if (optimized) check(beforeStats.bulkActive && beforeStats.views === 1,
                    'size slider did not start with the full-selection batch');
                const beginStart = performance.now();
                t.begin(slider);
                const beginMs = performance.now() - beginStart;
                const labels = [];
                let inputMs = 0, firstInputMs = 0;
                for (const [offset, shiftKey] of moves) {
                    const startTime = performance.now();
                    const value = t.move(slider, offset, shiftKey);
                    const elapsed = performance.now() - startTime;
                    if (!labels.length) firstInputMs = elapsed;
                    inputMs += elapsed;
                    labels.push(value);
                    check(Number.parseFloat(slider.jq_inner.text()) === value,
                        name + ' numeric value and displayed label diverged');
                    if (fast) t.draw();
                }
                const previewPixels = pixels(), during = stats();
                check(diff(firstPixels, previewPixels).changed > 25, name + ' visible Cube shapes did not change');
                check(labels[0] !== labels.at(-1), name + ' slider label did not follow input');
                check(Undo.index === index, name + ' recorded an edit during the drag');
                if (fast) {
                    check(snapshot(name + ' preview') === start, name + ' modified model data before release');
                    check(t.geometryVersions().every((v, i) => v.every((part, j) => part === versions[i][j])),
                        name + ' rebuilt a Cube geometry or outline during input');
                    check(during.edits.updates === beforeStats.edits.updates && during.edits.builds === beforeStats.edits.builds &&
                        during.bulkUploads === beforeStats.bulkUploads && during.bulkActive,
                        name + ' did CPU geometry work, changed draw route or uploaded matrix data');
                    check(during.edits.sizeSliderPreviews > beforeStats.edits.sizeSliderPreviews && !during.culling?.enabled,
                        name + ' missed the preview or used the starting frustum');
                } else {
                    check(snapshot(name + ' live') !== start && !!Undo.current_save, name + ' did not use native live resize');
                }
                const releaseStart = performance.now();
                t.end(slider);
                const releaseMs = performance.now() - releaseStart;
                t.flush();
                check(Undo.index === index + 1 && !Undo.current_save, name + ' did not commit a single Undo entry');
                if (optimized) check(stats().edits.sizeSliderCommits === beforeStats.edits.sizeSliderCommits + Number(fast),
                    name + ' used an unexpected commit path');
                const committed = snapshot(name + ' commit'), resultPixels = pixels();
                const drift = diff(previewPixels, resultPixels);
                check(!fast || drift.changed <= Math.max(4, drift.visible * 0.01),
                    name + ' visible preview snapped on release ' + JSON.stringify(drift));
                if (name === 'inverted_z') check(cubes[0].size(axis) < 0 && labels.at(-1) < 0, 'size could not cross zero');
                if (!optimized) refs.set(name, {labels, committed, previewPixels});
                else {
                    const native = refs.get(name), silhouette = diff(native.previewPixels, previewPixels);
                    check(labels.every((label, i) => Math.abs(label - native.labels[i]) < 1e-7),
                        name + ' slider feedback differs from native ' + JSON.stringify([labels, native.labels]));
                    check(committed === native.committed,
                        name + ' resulting geometry or UV differs from native');
                    check(silhouette.changed <= Math.max(4, silhouette.visible * 0.01),
                        name + ' preview differs from the native silhouette ' + JSON.stringify(silhouette));
                    refs.delete(name);
                }
                Undo.undo();
                t.flush();
                check(Undo.index === index && snapshot(name + ' undo') === start, name + ' undo mismatch');
                Undo.redo();
                t.flush();
                check(Undo.index === index + 1 && snapshot(name + ' redo') === committed, name + ' redo mismatch');
                Undo.undo();
                Format.integer_size = false;
                t.flush();
                return {name, beginMs: +beginMs.toFixed(2), firstInputMs: +firstInputMs.toFixed(2),
                    inputMs: +inputMs.toFixed(2), releaseMs: +releaseMs.toFixed(2),
                    updates: (during.edits?.updates ?? 0) - (beforeStats.edits?.updates ?? 0),
                    uploads: during.bulkUploads - beforeStats.bulkUploads, drift: drift.changed};
            }, {...item, optimized}));
            result[optimized ? 'optimized' : 'native'] = rows;
        }

        const cancellation = await run(() => {
            const t = mcmoSizeSliderTest, slider = t.sliders[0];
            settings.transform_cube_from_center.value = false;
            t.flush();
            const undo = Undo.index, initial = t.snapshot('cancel before'), before = t.pixels();
            const beforeCancel = t.stats().edits.sizeSliderCancels;
            t.begin(slider);
            t.move(slider, 2);
            t.check(t.diff(before, t.pixels()).changed > 25 && t.snapshot('cancel preview') === initial,
                'cancellation did not start in the GPU preview');
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', keyCode: 27,
                bubbles: true, cancelable: true}));
            t.end(slider);
            t.flush();
            t.check(Undo.index === undo && !Undo.current_save && t.snapshot('cancel after') === initial &&
                t.stats().edits.sizeSliderCancels === beforeCancel + 1,
                'cancelled size drag changed the model or history');
            return t.diff(before, t.pixels()).changed === 0;
        });
        assert.ok(cancellation, 'cancelled slider left a transformed preview on screen');
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore size slider optimization');
        const restored = await run(() => {
            const t = mcmoSizeSliderTest;
            return t.methods.every((methods, i) => methods.every(([key, fn, own]) =>
                t.sliders[i][key] === fn && Object.hasOwn(t.sliders[i], key) === own)) &&
                t.stats().bufferPages === 0 && t.renderer.getContext().getError() === 0;
        });
        assert.ok(restored, 'size slider smoke left hooks, buffers or a WebGL error');
        return {cubes: 600, ...result, cancellation, restored};
    } finally {
        await run(async () => {
            const t = window.mcmoSizeSliderTest;
            if (!t) return;
            if (t.project === Project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            if (t.project === Project && Undo.current_save) Undo.cancelEdit(true);
            for (const [key, value] of t.saved) settings[key].value = value;
            t.format.integer_size = t.integerSize;
            t.sliders.forEach((slider, i) => {
                for (const [key, value, own] of t.savedSliders[i]) {
                    if (own) slider[key] = value;
                    else delete slider[key];
                }
            });
            Blockbench.setStatusBarText();
            t.previous?.fullscreen();
            t.previous?.occupyTransformer();
            t.preview.delete();
            await t.project.close(true);
            t.previousProject?.select?.();
            delete window.mcmoSizeSliderTest;
        });
    }
}
