import assert from 'node:assert/strict';

export async function runScaleDialogSmoke(evaluate, until) {
    if (!await evaluate('!!window.ModelScaler?.dialog && typeof ModelScaler.scaleElements === "function"')) {
        return {skipped: 'legacy scale dialog'};
    }
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    try {
        const fixture = await run(() => {
            const previousProject = Project, previous = Preview.selected;
            newProject(Formats.free);
            const preview = new Preview({id: 'mcmo_scale_dialog_smoke', antialias: false});
            const {renderer} = preview, gl = renderer.getContext(), dialog = ModelScaler.dialog;
            const settingsBefore = ['constant_outlines', 'pixel_grid', 'undo_selections', 'origin_size']
                .filter(key => settings[key]).map(key => [key, settings[key].value]);
            const hooks = [
                [renderer, 'render'], [ModelScaler, 'openDialog'], [ModelScaler, 'scaleElements'],
                ...['onOpen', 'onFormChange', 'onConfirm', 'onCancel', 'hide'].map(key => [dialog, key])
            ].map(([target, key]) => [target, key, target[key], Object.hasOwn(target, key)]);
            const t = window.mcmoScaleDialogTest = {
                previousProject, previous, project: Project, preview, dialog, hooks, settingsBefore,
                gizmos: Canvas.show_gizmos, reference: new Map()
            };
            const caps = renderer.capabilities;
            if (!caps.isWebGL2 || caps.maxVertexUniforms < 320 || !caps.maxVertexTextures || caps.maxTextureSize < 768) {
                return {skipped: 'required WebGL 2 limits unavailable'};
            }
            for (const [key, value] of settingsBefore) settings[key].value = typeof value === 'boolean' ? false : 0;
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(true);
            Canvas.show_gizmos = false;
            BarItems.move_tool.select();

            const group = t.group = new Group({name: 'Scale dialog group', origin: [2.25, 7.5, 1.25]}).init();
            const tex = new Texture({name: 'scale-dialog-smoke.png'}).add(false);
            tex.width = tex.height = 16;
            tex.ctx.fillStyle = '#155bc6';
            tex.ctx.fillRect(0, 0, 16, 16);
            tex.ctx.fillStyle = '#f6a131';
            tex.ctx.fillRect(8, 0, 8, 16);
            tex.getMaterial().uniforms.map.value.needsUpdate = true;
            const cubes = t.cubes = [];
            for (let i = 0; i < 640; i++) {
                const j = i - 576;
                // The last two 32-Cube blocks begin fully to the right of
                // the viewport. Shrinking toward the pivot brings them in.
                const from = j < 0
                    ? [(i % 24) / 2 - 5.75, (i / 24 | 0) / 2 + 2, 0]
                    : [14 + (j % 8) / 2, 6 + (j / 8 | 0) / 2, 0];
                const cube = new Cube({
                    name: 'Scale dialog ' + i, from, to: from.map(v => v + .25),
                    origin: from.map(v => v + .125), box_uv: false, autouv: 0
                }).addTo(group).init();
                for (const face of Object.values(cube.faces)) {
                    face.texture = tex.uuid;
                    face.uv = [0, 0, 16, 16];
                }
                cubes.push(cube);
            }
            const meshes = new Set(cubes.map(c => c.mesh));
            const verify = (ok, detail) => { if (!ok) throw new Error(detail); };
            const draw = () => {
                const camera = preview.camera;
                if (camera.left !== -12 || camera.right !== 12 || camera.top !== 8 ||
                    camera.bottom !== -8 || camera.zoom !== 1) {
                    Object.assign(camera, {left: -12, right: 12, top: 8, bottom: -8, zoom: 1});
                    camera.updateProjectionMatrix();
                }
                renderer.render(Canvas.scene, camera);
            };
            const stats = () => window.__mcmo_api.getStats();
            const flush = () => { TickUpdates.Run(); draw(); };
            const select = (grouped, partial = false) => {
                unselectAllElements();
                if (grouped) group.select();
                else for (const cube of partial ? cubes.slice(320) : cubes) cube.markAsSelected();
                updateSelection();
                flush();
                verify(Outliner.selected.length === (partial ? 320 : cubes.length) &&
                    cubes.every((c,i) => c.selected === (!partial || i >= 320)) &&
                    (!grouped || Group.first_selected === group), 'wrong scale selection');
            };
            const snapshot = () => {
                verify(cubes.every(c => meshes.has(c.mesh) && c.mesh.parent === group.mesh &&
                    c.mesh === Project.nodes_3d[c.uuid]), 'scale changed native Mesh identity or parent');
                return JSON.stringify([group.origin, group.mesh.matrixWorld.elements, cubes.map(c => {
                    const {geometry, matrixWorld, outline} = c.mesh;
                    return [c.from, c.to, c.origin, c.autouv, c.uv_offset, c.inflate, c.stretch,
                        Object.values(c.faces).map(f => [f.texture, f.uv, f.rotation, f.enabled]),
                        matrixWorld.elements, Array.from(geometry.attributes.position.array),
                        Array.from(geometry.attributes.uv.array), Array.from(outline.geometry.attributes.position.array)];
                })]);
            };
            const pixels = () => {
                const direct = renderer.renderBufferDirect, background = Canvas.scene.background;
                const alpha = renderer.getClearAlpha(), color = renderer.getClearColor(new THREE.Color()).clone();
                const w = 384, h = 256;
                if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) {
                    renderer.setPixelRatio(1);
                    renderer.setSize(w, h, false);
                }
                renderer.renderBufferDirect = function(camera, scene, geometry, material, object, group) {
                    if (meshes.has(object) || object.userData.mcmo_selection === 'body') {
                        return direct.call(this, camera, scene, geometry, material, object, group);
                    }
                };
                try {
                    Canvas.scene.background = null;
                    renderer.setClearColor(0, 0);
                    draw();
                    const frame = new Uint32Array(w * h);
                    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(frame.buffer));
                    return frame;
                } finally {
                    renderer.renderBufferDirect = direct;
                    renderer.setClearColor(color, alpha);
                    Canvas.scene.background = background;
                }
            };
            const diff = (a, b) => {
                let changed = 0, visible = 0;
                for (let i = 0; i < a.length; i++) {
                    if ((a[i] | b[i]) >>> 24) visible++;
                    if (a[i] !== b[i]) changed++;
                }
                return {changed, visible};
            };
            const farPixels = frame => frame.reduce((total, p, i) =>
                total + Number(i % 384 >= 296 && (p >>> 24) !== 0), 0);
            Canvas.updateAll();
            preview.controls.target.set(0, 8, 0);
            const camera = preview.camera;
            camera.position.set(0, 8, 64);
            preview.controls.update();
            select(false);
            Object.assign(t, {verify, flush, select, snapshot, pixels, diff, farPixels, stats, gl});
            return {cubes: cubes.length};
        });
        if (fixture.skipped) return fixture;

        const cases = [
            {label: 'uniform apply', grouped: false, axes: {x: true, y: true, z: true}, apply: true},
            {label: 'axis scale selected group', grouped: true, axes: {x: true, y: false, z: false}, apply: true},
            {label: 'rotated group', grouped: true, rotated: true, axes: {x: true, y: false, z: false}, apply: true},
            {label: 'cancel selected group', grouped: true, axes: {x: true, y: true, z: true}, apply: false},
            {label: 'partial solid selection', partial: true, axes: {x: true, y: true, z: false}, apply: true},
            {label: 'textured box UV', box: true, axes: {x: true, y: true, z: true}, apply: true}
        ];
        const results = [];
        for (const optimized of [false, true]) {
            if (optimized) {
                await evaluate('BarItems.mcmo_optimize_model.click()');
                await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'scale dialog optimization');
            }
            const rows = [];
            for (const options of cases) rows.push(await run(({label, grouped, axes, apply, optimized, partial, box, rotated}) => {
                const {dialog, cubes, verify, select, flush, snapshot, pixels, diff, farPixels, stats, reference, gl} =
                    mcmoScaleDialogTest;
                const mode = partial ? 'solid' : 'textured';
                if (rotated) {
                    mcmoScaleDialogTest.group.rotation.replace([0, 0, 17]);
                    Canvas.updateAll();
                }
                if (Project.view_mode !== mode) {
                    BarItems.view_mode.set(mode);
                    BarItems.view_mode.onChange();
                }
                if (box) {
                    for (const c of cubes) c.box_uv = true;
                    Canvas.updateAll();
                }
                select(grouped, partial);
                const base = snapshot(), initial = pixels(), index = Undo.index;
                if (!rotated) verify(farPixels(initial) === 0, 'The scale fixture is visible outside its starting footprint');
                if (optimized && !partial) verify(stats().bulkActive && stats().selectionCubes === cubes.length,
                    'Scale dialog fixture did not enter the bulk draw');
                const selected = Outliner.selected;
                BarItems.scale.click();
                verify(Dialog.open === dialog && Undo.current_save && Undo.index === index,
                    'The stock scale dialog did not begin one edit');
                dialog.setFormValues({axis: axes, origin: [1.25, 7.75, .5]}, false);
                const range = dialog.object.querySelector('input[type="range"]#scale');
                verify(range, 'Scale input is unavailable');
                const versions = cubes.map(c => c.mesh.geometry.attributes.position.version);
                const beforeStats = stats();
                const input = new Event('input', {bubbles: true});
                const factors = [1.25, .75, 1.5, .5];
                let inputMs = 0, changedPixels = 0, visiblePixels = 0, previewUploads;
                for (let i = 0; i < factors.length; i++) {
                    range.value = factors[i];
                    const start = performance.now();
                    range.dispatchEvent(input);
                    inputMs += performance.now() - start;
                    verify(dialog.getFormResult().scale === factors[i], 'Range input did not change the form value');
                    if (optimized) verify(snapshot() === base && Undo.index === index && Outliner.selected === selected,
                        label + ' scale preview changed model data, history or the selection ' +
                            JSON.stringify([i, stats().bulkActive, stats().selectionCubes, stats().edits.scalePreviews,
                                stats().cachedCubes, stats().edits.updates, stats().usingBuffers]));
                    const visual = pixels();
                    // During box UV preview only the silhouette should match
                    // native. UV remapping runs when the user applies the edit.
                    if (box) for (let j = 0; j < visual.length; j++) visual[j] &= 0xff000000;
                    if (i === 0) previewUploads = stats().bulkUploads;
                    const key = label + '/' + i;
                    if (!optimized) reference.set(key, visual);
                    else {
                        const d = diff(reference.get(key), visual);
                        changedPixels += d.changed;
                        visiblePixels += d.visible;
                        verify(d.visible > 0 && d.changed <= d.visible * .01, 'Scale preview pixel mismatch ' + JSON.stringify(d));
                    }
                    if (!rotated && i === factors.length - 1) verify(farPixels(visual) > 64,
                        'Scaling toward the pivot did not bring the offscreen Cubes into view');
                }
                const during = stats(), geometryUpdates = cubes.reduce((updates, c, i) =>
                    updates + Number(c.mesh.geometry.attributes.position.version !== versions[i]), 0);
                const previews = (during.edits?.scalePreviews || 0) - (beforeStats.edits?.scalePreviews || 0);
                if (optimized) {
                    verify(previews >= factors.length && !geometryUpdates &&
                        during.edits.builds === beforeStats.edits.builds && during.edits.updates === beforeStats.edits.updates,
                    'Scale inputs updated Cube geometry or rebuilt the cache');
                    verify(during.bulkUploads === previewUploads, 'Scale inputs reuploaded the transform texture');
                } else verify(geometryUpdates === selected.length, 'Native comparison did not update the Cube geometry');
                const commit = performance.now();
                if (apply) dialog.confirm();
                else dialog.cancel();
                const commitMs = performance.now() - commit;
                verify(Dialog.open !== dialog && Undo.index === index + Number(apply), 'Wrong scale edit history');
                if (optimized || apply) verify(!Undo.current_save, 'Scale dialog left an open edit');
                else if (Undo.current_save) Undo.cancelEdit(false);
                flush();
                const after = snapshot();
                if (!apply) verify(after === base, 'Cancelling scale changed the model');
                else verify(after !== base, 'Applying scale did not change the model');
                if (!optimized) reference.set(label, after);
                else verify(after === reference.get(label), 'Scale commit differs from the native geometry or UV');
                if (apply) {
                    verify(Undo.history[index].action === 'Scale model', 'Scale edit lost the original action name');
                    Undo.undo();
                    flush();
                    verify(Undo.index === index && snapshot() === base, 'Undo did not restore the unscaled model');
                    Undo.redo();
                    flush();
                    verify(Undo.index === index + 1 && snapshot() === after, 'Redo did not restore the scaled model');
                    Undo.undo();
                    flush();
                }
                verify(gl.getError() === 0, 'WebGL error after model scale');
                if (rotated) {
                    mcmoScaleDialogTest.group.rotation.replace([0, 0, 0]);
                    Canvas.updateAll();
                    flush();
                }
                if (box) {
                    for (const c of cubes) {
                        c.box_uv = false;
                        for (const f of Object.values(c.faces)) f.uv = [0, 0, 16, 16];
                    }
                    Canvas.updateAll();
                    flush();
                }
                return {label, inputMs: +inputMs.toFixed(2), commitMs: +commitMs.toFixed(2),
                    geometryUpdates, previews, changedPixels, visiblePixels,
                    uploads: Math.max(0, during.bulkUploads - beforeStats.bulkUploads)};
            }, {...options, optimized}));
            results.push(rows);
        }
        // The dialog may be hidden by another UI action without first calling
        // cancel(). Its initial scale=1 pass must not leave auto UV disabled.
        await run(() => {
            const {cubes, select, verify, dialog, snapshot, flush, stats} = mcmoScaleDialogTest;
            cubes[0].autouv = 1;
            cubes[1].autouv = 2;
            select(false);
            const before = snapshot(), index = Undo.index, cancels = stats().edits.scaleCancels;
            BarItems.scale.click();
            dialog.setFormValues({scale: 1.75});
            flush();
            verify(snapshot() === before, 'Scale preview cleared automatic UV mapping');
            dialog.hide();
            flush();
            verify(stats().edits.scaleCancels === cancels + 1 && !Undo.current_save && Undo.index === index &&
                snapshot() === before, 'Hiding the scale dialog left an edit or changed automatic UV mapping');
        });
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore scale dialog');
        const restored = await run(() => mcmoScaleDialogTest.hooks.every(([target, key, method, own]) =>
            target[key] === method && Object.hasOwn(target, key) === own) && !Undo.current_save);
        assert.ok(restored, 'Restoring native mode left a scale dialog wrapper or Undo transaction');
        return {cubes: fixture.cubes, native: results[0], optimized: results[1], restored};
    } finally {
        await run(async () => {
            const t = window.mcmoScaleDialogTest;
            if (!t) return;
            if (Dialog.open === t.dialog) t.dialog.cancel();
            if (Project === t.project && Undo.current_save) Undo.cancelEdit(false);
            if (Project === t.project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            for (const [key, value] of t.settingsBefore) settings[key].value = value;
            Canvas.show_gizmos = t.gizmos;
            t.previous?.fullscreen();
            t.previous?.occupyTransformer();
            t.preview.delete();
            await t.project.close(true);
            t.previousProject?.select?.();
            delete window.mcmoScaleDialogTest;
        });
    }
}
