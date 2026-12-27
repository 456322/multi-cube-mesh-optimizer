import assert from 'node:assert/strict';

export async function runCullingSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    try {
        await run(() => {
            const previousProject = Project;
            const previousPreview = Preview.selected;
            newProject(Formats.free);
            const project = Project;
            const preview = new Preview({id: 'mcmo_culling_smoke', antialias: false});
            const renderer = preview.renderer;
            const original = renderer.render;
            const saved = {gizmos: Canvas.show_gizmos, originSize: settings.origin_size.value};
            const test = window.mcmoCullingTest = {project, preview, previousProject, previousPreview,
                renderer, original, saved, raycast: preview.raycast, cssRender: preview.css_renderer?.render};
            const settingsForm = () => {
                BarItems.mcmo_settings.click();
                return Dialog.open;
            };
            const dialog = settingsForm();
            test.settings = dialog.getFormResult();
            dialog.hide();
            if (typeof test.settings?.frustum_culling !== 'boolean') throw new Error('Missing frustum culling toggle');
            test.set = values => {
                const form = settingsForm();
                form.setFormValues(values);
                form.confirm();
            };
            preview.fullscreen();
            preview.occupyTransformer();
            Canvas.show_gizmos = false;
            settings.origin_size.value = 0;
            BarItems.move_tool.select();

            const root = new Group({name: 'Culling fixture root', origin: [0, 0, 0]}).init();
            const bones = [], cubes = [];
            for (let i = 0; i < 40; i++) {
                // One complete 32-matrix draw can be outside the view, as
                // can individual pages in the second draw during a pan.
                const far = i < 32, j = i % 32;
                const origin = [(far ? 300 : 0) + j % 4 * 6 - 9, 5 + Math.floor(j / 4) * 8,
                    far ? i % 4 + 2 : 0];
                const bone = new Group({name: 'Culling bone ' + i, origin}).addTo(root).init();
                bones.push(bone);
                for (let k = 0; k < 32; k++) {
                    const from = [origin[0] + k % 4 - 1.5, origin[1] + Math.floor(k / 4) % 4 - 1.5,
                        origin[2] + (k < 16 ? -2 : 2)];
                    const cube = new Cube({from, to: from.map(v => v + 0.75), origin: from, color: 0})
                        .addTo(bone).init();
                    cubes.push(cube);
                }
            }
            Canvas.updateAll();
            TickUpdates.Run();

            const gl = renderer.getContext();
            const base = cubes.map(cube => {
                const mesh = cube.mesh;
                return {mesh, parent: mesh.parent, material: mesh.material, frustumCulled: mesh.frustumCulled,
                    outline: mesh.outline, outlineCulled: mesh.outline.frustumCulled};
            });
            test.intact = () => cubes.length === Project.elements.length && cubes.every((cube, i) => {
                const {mesh, parent, material, frustumCulled, outline, outlineCulled} = base[i];
                return cube.mesh === mesh && mesh.parent === parent && parent.children.includes(mesh) &&
                    mesh.material === material && mesh.frustumCulled === frustumCulled &&
                    mesh.visible === cube.visibility && mesh.outline === outline && outline.parent === mesh &&
                    outline.frustumCulled === outlineCulled && outline.visible === !!cube.selected;
            });
            test.setCamera = (ortho, targetX = 0) => {
                if (preview.isOrtho !== ortho) preview.setProjectionMode(ortho);
                const camera = preview.camera;
                preview.controls.target.set(targetX, 9, 0);
                camera.position.set(targetX, 9, 65);
                preview.controls.update();
                if (ortho) {
                    // This plane cuts through the outer column of Cubes.
                    camera.left = -10;
                    camera.right = 10;
                    camera.bottom = -20 / 3;
                    camera.top = 20 / 3;
                    camera.zoom = 1;
                } else {
                    camera.aspect = 1.5;
                }
                camera.updateProjectionMatrix();
                renderer.setPixelRatio(1);
                renderer.setSize(480, 320, false);
            };
            test.pixels = () => {
                const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                if (w !== 480 || h !== 320) throw new Error('Unexpected culling smoke viewport dimensions');
                const bytes = new Uint8Array(w * h * 4);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
                return new Uint32Array(bytes.buffer);
            };
            Object.assign(test, {gl, bones, cubes});
            test.setCamera(false);
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'frustum culling');

        const result = await run(() => {
            const {preview, renderer, original, gl, bones, cubes, intact, setCamera, set, pixels} = mcmoCullingTest;
            const capabilities = renderer.capabilities;
            const supportsGrouped = capabilities.isWebGL2 && capabilities.maxVertexUniforms >= 320;
            const supportsBulk = supportsGrouped && capabilities.maxVertexTextures > 0 && capabilities.maxTextureSize >= 768;
            const mov = bones[0], oldOrigin = mov.origin[0];
            const edited = cubes[0], oldFrom = edited.from[0];
            const snapshot = (enabled) => {
                set({frustum_culling: enabled, group_batches: true});
                const rows = [];
                const diff = (a, b) => {
                    let n = 0;
                    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
                    return n;
                };
                let last;
                function compare(name, pickCube) {
                    // A selection change can resize the host preview to the
                    // panel. Restore the comparison target before both draws.
                    renderer.setPixelRatio(1);
                    renderer.setSize(480, 320, false);
                    renderer.render(Canvas.scene, preview.camera);
                    const {triangles, calls, lines} = renderer.info.render;
                    const stats = window.__mcmo_api.getStats();
                    const actual = pixels();
                    let picked;
                    if (pickCube) {
                        const {geometry, matrixWorld} = pickCube.mesh;
                        const point = geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(matrixWorld)
                            .project(preview.camera);
                        const rect = preview.canvas.getBoundingClientRect();
                        const hit = preview.raycast({clientX: rect.left + (point.x + 1) * preview.width / 2,
                            clientY: rect.top + (1 - point.y) * preview.height / 2});
                        picked = hit?.element === pickCube;
                    }
                    // Render the original model after the optimized draw so
                    // it cannot refresh matrices for the draw under test.
                    original.call(renderer, Canvas.scene, preview.camera);
                    rows.push({name, triangles, lines, calls, picked, different: diff(actual, pixels()),
                        changed: last ? diff(actual, last) : 0, cached: stats.cachedCubes,
                        selected: Outliner.selected.length, bulk: stats.bulkActive,
                        pages: stats.bufferPages, batches: stats.batches,
                        ...(stats.culling ? {culling: stats.culling} : {})});
                    last = actual;
                }

                unselectAll();
                TickUpdates.Run();
                setCamera(false);
                compare('perspective near', cubes[32 * 32 + 17]);
                setCamera(false, 300);
                compare('perspective pan', cubes[17]);
                setCamera(false);
                compare('perspective return');
                setCamera(true);
                compare('orthographic edge');
                mov.origin[0] = 0;
                mov.preview_controller.updateTransform(mov);
                compare('bone enters', cubes[17]);
                mov.origin[0] = oldOrigin;
                mov.preview_controller.updateTransform(mov);
                compare('bone leaves');
                // Make a formerly offscreen page cross the frustum without
                // moving its bone. Losing its dirty bounds hides this strip.
                edited.from[0] = -2;
                edited.preview_controller.updateGeometry(edited);
                compare('geometry enters');
                edited.from[0] = oldFrom;
                edited.preview_controller.updateGeometry(edited);
                compare('geometry leaves');
                for (let i = 0; i < cubes.length; i += 16) {
                    if (cubes[i].markAsSelected) cubes[i].markAsSelected();
                    else cubes[i].selectLow();
                }
                TickUpdates.Run();
                compare('partial selection');
                selectAll();
                TickUpdates.Run();
                compare('all selected');
                // The two clusters otherwise coincide in orthographic XY.
                setCamera(true, 301.25);
                compare('selected pan');
                unselectAll();
                TickUpdates.Run();
                set({group_batches: false});
                setCamera(false);
                compare('unmerged pages');
                return rows;
            };
            const on = snapshot(true), off = snapshot(false);
            set({frustum_culling: true});
            renderer.render(Canvas.scene, preview.camera);
            const reenabled = renderer.info.render.triangles;
            return {supportsGrouped, supportsBulk, on, off, reenabled, intact: intact(),
                antialias: gl.getContextAttributes().antialias, error: gl.getError()};
        });

        assert.equal(result.antialias, false, 'Pixel comparisons require a non-MSAA preview');
        assert.equal(result.error, 0, 'Culling left a WebGL error');
        assert.ok(result.intact, 'Culling changed a native Cube, its outline or hierarchy');
        const enabled = Object.fromEntries(result.on.map(row => [row.name, row]));
        const disabled = Object.fromEntries(result.off.map(row => [row.name, row]));
        for (const row of [...result.on, ...result.off]) {
            assert.equal(row.different, 0, JSON.stringify(row));
            assert.equal(row.cached, 1280, JSON.stringify(row));
        }
        if (result.supportsGrouped) {
            assert.ok(enabled['partial selection'].lines < disabled['partial selection'].lines,
                'Offscreen partial selection outlines were still submitted');
            assert.ok(enabled['perspective near'].batches < enabled['perspective near'].pages,
                'Expected grouped draws for the first culling check');
        }
        const trimmed = ['perspective near', 'perspective pan', 'orthographic edge', 'partial selection', 'unmerged pages'];
        if (result.supportsBulk) {
            for (const name of ['all selected', 'selected pan']) {
                assert.ok(enabled[name].bulk && disabled[name].bulk, 'Expected whole selection VBO for ' + name);
                assert.ok(enabled[name].lines < disabled[name].lines,
                    'Expected fewer selected outline segments ' + JSON.stringify([enabled[name], disabled[name]]));
                trimmed.push(name);
            }
        }
        for (const name of trimmed) {
            assert.ok(enabled[name].triangles < disabled[name].triangles,
                'Frustum culling should submit fewer triangles ' + JSON.stringify([enabled[name], disabled[name]]));
        }
        assert.equal(enabled['perspective return'].triangles, enabled['perspective near'].triangles);
        assert.equal(enabled['bone leaves'].triangles, enabled['orthographic edge'].triangles);
        assert.equal(enabled['geometry leaves'].triangles, enabled['orthographic edge'].triangles);
        for (const name of ['perspective pan', 'perspective return', 'bone enters', 'bone leaves',
            'geometry enters', 'geometry leaves', 'partial selection', 'all selected', 'selected pan']) {
            assert.ok(enabled[name].changed > 0, 'Expected visible pixel change for ' + name);
        }
        assert.equal(enabled['partial selection'].selected, 80);
        assert.equal(enabled['all selected'].selected, 1280);
        for (const name of ['perspective near', 'perspective pan', 'bone enters']) {
            assert.ok(enabled[name].picked && disabled[name].picked, 'Native picking changed for ' + name);
        }
        assert.equal(result.reenabled, enabled['unmerged pages'].triangles, 'Culling did not resume after re-enabling');

        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'frustum culling restoration');
        const restored = await run(() => {
            const {preview, renderer, original, raycast, cssRender, intact} = mcmoCullingTest;
            return renderer.render === original && preview.raycast === raycast &&
                preview.css_renderer?.render === cssRender && intact() && window.__mcmo_api.getStats().bufferPages === 0;
        });
        assert.ok(restored, 'Culling hooks or draw buffers remained active after restore');
        return {supportsGrouped: result.supportsGrouped, supportsBulk: result.supportsBulk, restored,
            cases: result.on.map(row => ({name: row.name, triangles: [row.triangles, disabled[row.name].triangles],
                lines: [row.lines, disabled[row.name].lines], pixelsDifferent: row.different, selected: row.selected,
                ...(row.picked !== undefined ? {picked: row.picked} : {})}))};
    } finally {
        await run(async () => {
            const test = window.mcmoCullingTest;
            if (!test) return;
            const {project, preview, previousProject, previousPreview, saved, settings: oldSettings, set} = test;
            try {
                if (Project === project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
                if (set && oldSettings) set(oldSettings);
            } finally {
                Canvas.show_gizmos = saved.gizmos;
                settings.origin_size.value = saved.originSize;
                previousPreview.fullscreen();
                previousPreview.occupyTransformer();
                preview.delete();
                await project.close(true);
                previousProject?.select?.();
                delete window.mcmoCullingTest;
            }
        });
    }
}
