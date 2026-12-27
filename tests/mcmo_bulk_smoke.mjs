import assert from 'node:assert/strict';

export async function runBulkSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    try {
        await run(() => {
            newProject(Formats.free);
            const previous = Preview.selected;
            const preview = new Preview({id: 'mcmo_bulk_smoke', antialias: false});
            const originSize = settings.origin_size.value;
            const showGizmos = Canvas.show_gizmos;
            const renderer = preview.renderer;
            const original = renderer.render;
            const cssRender = preview.css_renderer?.render;
            const raycast = preview.raycast;
            const selection = Project.selected_elements;
            const groups = Group.multi_selected;
            window.mcmoBulkTest = {previous, preview, originSize, showGizmos, renderer, original, cssRender};
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            settings.origin_size.value = 4;
            Canvas.show_gizmos = true;
            BarItems.move_tool.select();
            const modern = Number(Blockbench.version.split('.')[0]) >= 5;
            const roots = [new Group({name: 'Bulk left', origin: [-17, 5, 0]}).init()];
            // The 4.12 action selects a root group only when there is one.
            if (modern) roots.push(new Group({name: 'Bulk right', origin: [17, 5, 0]}).init());
            const bones = [], cubes = [];
            for (let i = 0; i < 12; i++) {
                const root = roots[i >= 6 && modern ? 1 : 0];
                const origin = [(i >= 6 ? 17 : -17) + (i % 2 ? 7 : -7), 7,
                    (Math.floor(i / 2) % 3 - 1) * 13];
                const bone = new Group({name: 'Bulk bone ' + i, origin}).addTo(root).init();
                bones.push([bone.mesh, root.mesh]);
                for (let j = 0; j < 100; j++) {
                    const from = [origin[0] + (j % 5 - 2) * 2,
                        origin[1] + (Math.floor(j / 5) % 5) * 2,
                        origin[2] + (Math.floor(j / 25) - 1) * 2];
                    const cube = new Cube({from, to: from.map(x => x + 1), color: 0}).addTo(bone).init();
                    cubes.push([cube, cube.mesh, bone.mesh]);
                }
            }
            Canvas.updateAll();
            TickUpdates.Run();
            preview.controls.target.set(0, 9, 0);
            preview.camera.position.set(39, 36, 101);
            preview.controls.update();
            const intact = () => preview.raycast === raycast && Project.selected_elements === selection &&
                Group.multi_selected === groups && bones.every(([bone, root]) => bone.parent === root) &&
                cubes.every(([cube, mesh, bone]) => cube.mesh === mesh && mesh.parent === bone &&
                    bone.children.includes(mesh) && !mesh.userData.mcmo_vbo);
            Object.assign(mcmoBulkTest, {modern, roots, cubes, intact});
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'bulk selection optimization');

        const result = await run(() => {
            const {preview, renderer, modern, roots, cubes, intact} = mcmoBulkTest;
            const gl = renderer.getContext();
            const cap = renderer.capabilities;
            const uniforms = cap.maxVertexUniforms;
            const supportsBulk = cap.isWebGL2 && uniforms >= 320 && cap.maxVertexTextures > 0 && cap.maxTextureSize >= 768;
            const pivot = Canvas.pivot_marker;
            const cases = [];
            let prior;
            function pixels() {
                const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                if (!w || !h) throw new Error('Empty bulk smoke viewport');
                const output = new Uint32Array(w * h);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(output.buffer));
                return output;
            }
            function differences(a, b) {
                if (a.length !== b.length) throw new Error('Bulk smoke viewport changed size');
                let count = 0;
                for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) count++;
                return count;
            }
            function compare(name, selected) {
                const lists = renderer.renderLists, get = lists.get;
                let list;
                lists.get = function(scene, depth) {
                    const result = get.call(this, scene, depth);
                    if (depth === 0) list = result;
                    return result;
                };
                const draw = () => renderer.render(Canvas.scene, preview.camera);
                try { draw(); } finally { lists.get = get; }
                const calls = renderer.info.render.calls;
                const {cachedCubes, selectionCubes, selectionDraws, edits, bulkActive, bulkUploads} = window.__mcmo_api.getStats();
                const originalParent = selected ? roots[0].mesh : null;
                const membership = new Set(Project.selected_elements);
                const selectionMatches = membership.size === (selected ? cubes.length : 0) &&
                    cubes.every(([cube]) => cube.selected === selected && membership.has(cube) === selected) &&
                    Group.multi_selected.length === (selected ? roots.length : 0) &&
                    (!selected || roots.every((root, i) => root === Group.multi_selected[i] && root.selected));
                const items = [...list.opaque, ...list.transparent];
                const helpers = pivot.children;
                const pivotMatches = pivot.parent === originalParent && helpers.every(helper =>
                    items.filter(item => item.object === helper).length === Number(selected)) &&
                    (!selected || (pivot.matrixWorld.equals(new THREE.Matrix4().multiplyMatrices(originalParent.matrixWorld, pivot.matrix)) &&
                        helpers.every(helper => helper.matrixWorld.equals(
                            new THREE.Matrix4().multiplyMatrices(pivot.matrixWorld, helper.matrix)))));
                const a = pixels();
                let b, referenceCalls;
                cap.maxVertexUniforms = 0;
                try {
                    draw();
                    referenceCalls = renderer.info.render.calls;
                    b = pixels();
                } finally {
                    cap.maxVertexUniforms = uniforms;
                }
                const changed = prior ? differences(a, prior) : 0;
                prior = a;
                cases.push({name, selected, calls, referenceCalls, cachedCubes, selectionCubes, selectionDraws,
                    builds: edits.builds, reuses: edits.bulkReuses || 0, selectionMatches, pivotMatches,
                    bulkActive, bulkUploads, changed, different: differences(a, b)});
            }
            compare('before select all', false);
            selectAll();
            TickUpdates.Run();
            compare('select all', true);
            const cameraX = preview.camera.position.x;
            preview.camera.position.x += 1e-13;
            compare('still', true);
            preview.camera.position.x = cameraX;
            preview.camera.position.x -= 26;
            preview.controls.update();
            compare('camera', true);
            const cube = cubes.at(-1)[0], to = cube.to[1];
            Undo.initEdit({elements: [cube]});
            cube.to[1] += 1.5;
            cube.preview_controller.updateGeometry(cube);
            compare('edit selected', true);
            Undo.cancelEdit(true);
            TickUpdates.Run();
            compare('cancel edit', true);
            if (modern && supportsBulk) {
                // A root-only deselection changes rotation frames without
                // changing the membership or order of selected Cubes.
                const render = () => {
                    TickUpdates.selection = true;
                    TickUpdates.Run();
                    renderer.render(Canvas.scene, preview.camera);
                    return window.__mcmo_api.getStats().bulkUploads;
                };
                const before = window.__mcmo_api.getStats().bulkUploads;
                for (const g of Group.all) g.selected = false;
                Group.multi_selected.empty();
                const local = render();
                if (local !== before + 1 || Project.selected_elements.length !== cubes.length) {
                    throw Error('Cube-only rotation pivots were not refreshed');
                }
                for (const g of Group.all) g.selected = true;
                Group.multi_selected.push(...roots);
                if (render() !== local + 1) throw Error('Group rotation pivots were not refreshed');
            }
            selectAll();
            TickUpdates.Run();
            compare('toggle off', false);
            const edited = cubes[42][0];
            edited.to[1] += 4;
            edited.preview_controller.updateGeometry(edited);
            compare('edit while unselected', false);
            selectAll();
            TickUpdates.Run();
            compare('reselect', true);
            return {supportsBulk, antialias: gl.getContextAttributes().antialias, cases, intact: intact(),
                restoredEdit: cube.to[1] === to, error: gl.getError()};
        });

        assert.equal(result.antialias, false, 'Pixel comparisons require a non-MSAA preview');
        assert.equal(result.error, 0, 'Bulk selection left a WebGL error');
        assert.ok(result.intact && result.restoredEdit, 'Bulk selection changed native objects or undo semantics');
        const byName = Object.fromEntries(result.cases.map(row => [row.name, row]));
        for (const row of result.cases) {
            const detail = JSON.stringify(row);
            assert.equal(row.different, 0, detail);
            assert.equal(row.cachedCubes, 1200, detail);
            assert.equal(row.builds, byName['before select all'].builds, detail);
            assert.ok(row.selectionMatches && row.pivotMatches, detail);
            if (row.selected && result.supportsBulk) {
                assert.equal(row.bulkActive, true, detail);
                assert.equal(row.selectionCubes, 1200, detail);
                assert.ok(row.selectionDraws > 0 && row.selectionDraws <= 10, detail);
                assert.ok(row.calls * 8 < row.referenceCalls, detail);
            }
        }
        assert.equal(byName.still.changed, 0, 'Unchanged whole selection should render identically');
        assert.equal(byName.still.bulkUploads, byName['select all'].bulkUploads, 'Unchanged frames re-uploaded matrices');
        if (result.supportsBulk) assert.ok(byName.reselect.reuses > byName['toggle off'].reuses);
        for (const name of ['select all', 'camera', 'edit selected', 'cancel edit', 'toggle off', 'edit while unselected', 'reselect']) {
            assert.ok(byName[name].changed > 0, 'Expected viewport change after ' + name);
        }

        if (result.supportsBulk) {
            result.textured = await run(() => {
                const {preview, renderer, original, cubes, roots} = mcmoBulkTest;
                const gl = renderer.getContext();
                renderer.setPixelRatio(1);
                renderer.setSize(384, 256, false);
                const camera = preview.camera;
                camera.aspect = 1.5;
                camera.updateProjectionMatrix();
                const tex = new Texture({name: 'ordered-cutout.png'}).add(false);
                tex.width = tex.height = 16;
                tex.ctx.fillStyle = '#1959a8';
                tex.ctx.fillRect(0, 0, 16, 16);
                tex.ctx.fillStyle = '#ff8c24';
                tex.ctx.fillRect(8, 0, 8, 16);
                tex.ctx.clearRect(1, 1, 2, 2);
                const map = tex.getMaterial().uniforms.map.value;
                map.needsUpdate = true;
                const [a, b] = [cubes[0][0], cubes[101][0]];
                // Deliberately overlap two bones' textured faces, with the
                // nearer pivot changing when viewed from the opposite side.
                b.from.replace(a.from);
                b.to.replace(a.to);
                b.origin[2] += 4;
                for (const [c] of cubes) {
                    c.box_uv = false;
                    c.autouv = 0;
                    for (const face of Object.values(c.faces)) {
                        face.texture = tex.uuid;
                        face.uv = c === b ? [9, 1, 15, 7] : [0, 0, 7, 7];
                    }
                }
                Canvas.updateAll();
                TickUpdates.Run();
                window.__mcmo_api.invalidate();
                const rows = [];
                const read = () => {
                    const pixels = new Uint32Array(gl.drawingBufferWidth * gl.drawingBufferHeight);
                    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA,
                        gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer));
                    return pixels;
                };
                function compare(name) {
                    renderer.render(Canvas.scene, camera);
                    const {bulkActive, selectionCubes, bulkUploads, activeCubes} = window.__mcmo_api.getStats();
                    const calls = renderer.info.render.calls;
                    const actual = read();
                    original.call(renderer, Canvas.scene, camera);
                    const native = read();
                    rows.push({name, calls, native: renderer.info.render.calls, activeCubes, selectionCubes, bulkActive,
                        bulkUploads, diff: actual.reduce((n, v, i) => n + (v !== native[i]), 0)});
                }
                compare('textured all');
                compare('textured still');
                unselectAllElements();
                TickUpdates.Run();
                compare('textured none');
                roots[0].select();
                TickUpdates.Run();
                compare('textured group');
                a.select();
                TickUpdates.Run();
                compare('textured single');
                camera.position.z *= -1;
                preview.controls.update();
                compare('textured reverse');
                for (const face of Object.values(b.faces)) face.uv = [1, 4, 3, 7];
                b.preview_controller.updateUV(b);
                compare('textured UV');
                b.visibility = false;
                b.preview_controller.updateVisibility(b);
                compare('textured hidden');
                b.visibility = true;
                b.preview_controller.updateVisibility(b);
                compare('textured visible again');
                tex.ctx.fillStyle = 'rgba(40,80,120,0.5)';
                tex.ctx.fillRect(1, 1, 2, 2);
                map.needsUpdate = true;
                compare('soft alpha');
                camera.position.z *= -1;
                preview.controls.update();
                compare('soft alpha reverse');
                const glass = new THREE.Mesh(new THREE.BoxGeometry(50, 22, 1),
                    new THREE.MeshBasicMaterial({transparent: true, opacity: .25}));
                Canvas.scene.add(glass);
                compare('interleaved glass');
                Canvas.scene.remove(glass);
                glass.geometry.dispose();
                glass.material.dispose();
                tex.ctx.clearRect(1, 1, 2, 2);
                map.needsUpdate = true;
                compare('cutout restored');
                if (gl.getError()) throw new Error('WebGL error in textured bulk drawing');
                return rows;
            });
            for (const row of result.textured) {
                assert.equal(row.diff, 0, JSON.stringify(row));
                if (row.name === 'interleaved glass') assert.ok(!row.bulkActive && !row.activeCubes, JSON.stringify(row));
                else assert.ok(row.bulkActive && row.activeCubes === (row.name === 'textured hidden' ? 1199 : 1200) &&
                    row.calls * 8 < row.native, JSON.stringify(row));
            }
            const [all, still, none, group, single] = result.textured;
            assert.equal(all.bulkUploads, still.bulkUploads);
            assert.equal(result.textured[6].bulkUploads, result.textured[5].bulkUploads, 'A UV-only edit re-uploaded matrices');
            assert.equal(all.selectionCubes, 1200);
            assert.equal(none.selectionCubes, 0);
            assert.ok(group.selectionCubes > 0 && group.selectionCubes <= 1200);
            assert.equal(single.selectionCubes, 1);
            await run(() => {
                unselectAllElements();
                selectAll();
                TickUpdates.Run();
            });
        }

        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'bulk selection restoration');
        const restored = await run(() => {
            const {preview, renderer, original, cssRender, intact, roots} = mcmoBulkTest;
            return renderer.render === original && preview.css_renderer?.render === cssRender && intact() &&
                Canvas.pivot_marker.parent === roots[0].mesh && window.__mcmo_api.getStats().bufferPages === 0;
        });
        assert.ok(restored, 'Restore left bulk render hooks, resources or a detached pivot');
        return {...result, restored};
    } finally {
        await run(() => {
            if (!window.mcmoBulkTest) return;
            const {previous, preview, originSize, showGizmos} = mcmoBulkTest;
            if (window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            settings.origin_size.value = originSize;
            Canvas.show_gizmos = showGizmos;
            previous.fullscreen();
            previous.occupyTransformer();
            preview.delete();
            delete window.mcmoBulkTest;
        });
    }
}
