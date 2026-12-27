import assert from 'node:assert/strict';

export async function runGroupBatchesSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    await run(() => {
        newProject(Formats.free);
        const previous = Preview.selected;
        const preview = new Preview({id: 'mcmo_group_batches_smoke', antialias: false});
        preview.fullscreen();
        preview.occupyTransformer();
        preview.setProjectionMode(false);
        const root = new Group({name: 'Palette parent', origin: [0, 16, 0], rotation: [5, 12, -3]}).init();
        const groups = [], cubes = [];
        // Forty populated child groups cross the 32-matrix batch boundary.
        for (let i = 0; i < 40; i++) {
            const origin = [(i % 8 - 3.5) * 6, 5 + Math.floor(i / 8) * 6, i % 3];
            const group = new Group({name: 'Palette child ' + i, origin,
                rotation: [i % 7 - 3, (i % 5 - 2) * 7, i % 4 - 2]}).addTo(root).init();
            groups.push(group);
            for (let j = 0; j < 4; j++) {
                const from = [origin[0] + (j % 2) * 2 - 2, origin[1] + Math.floor(j / 2) * 2 - 2, origin[2]];
                cubes.push(new Cube({from, to: from.map(v => v + 1.5), color: 0}).addTo(group).init());
            }
        }
        Canvas.updateAll();
        TickUpdates.Run();
        preview.controls.target.set(0, 16, 0);
        preview.camera.position.set(27, 38, 83);
        preview.controls.update();

        const renderer = preview.renderer, original = renderer.render;
        const {css_renderer: css, raycast} = preview;
        const cssRender = css?.render;
        const gl = renderer.getContext();
        const originalMeshes = cubes.map(cube => [cube, cube.mesh, cube.mesh.parent, cube.mesh.material]);
        const intact = () => preview.raycast === raycast && originalMeshes.every(([cube, mesh, parent, mat]) =>
            cube.mesh === mesh && mesh.parent === parent && parent.children.includes(mesh) && mesh.material === mat) &&
            groups.every(group => group.mesh.parent === root.mesh);
        const toggle = value => {
            BarItems.mcmo_settings.click();
            Dialog.open.setFormValues({group_batches: value});
            Dialog.open.confirm();
        };
        const draw = () => {
            renderer.render(Canvas.scene, preview.camera);
            const {calls, triangles} = renderer.info.render;
            const {bufferPages, batches, activeCubes, selectionCubes, selectionDraws} = window.__mcmo_api.getStats();
            return {calls, triangles, bufferPages, batches, activeCubes, selectionCubes, selectionDraws};
        };
        const pixels = () => {
            const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
            if (!w || !h) throw new Error('Empty grouped viewport');
            const bytes = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            return new Uint32Array(bytes.buffer);
        };
        window.mcmoGroupBatchTest = {previous, preview, renderer, original, css, cssRender,
            gl, root, groups, cubes, intact, toggle, draw, pixels};
    });
    try {
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'group batch optimization');
        const result = await run(() => {
            const {preview, renderer, gl, root, groups, cubes, intact, draw, pixels} = mcmoGroupBatchTest;
            const capabilities = renderer.capabilities;
            const vertexUniforms = capabilities.maxVertexUniforms;
            const supportsPalette = capabilities.isWebGL2 && vertexUniforms >= 320;
            const antialias = gl.getContextAttributes().antialias;
            const rows = [];
            const cube = cubes[16 * 4], other = cubes[17 * 4];
            const differences = (a, b) => {
                if (a.length !== b.length) throw new Error('Viewport dimensions changed during comparison');
                let count = 0;
                for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) count++;
                return count;
            };
            const boneMatrices = new Set(groups.map(group => group.mesh.matrixWorld));
            function measureDraw() {
                const matrices = {world: 0, view: 0, products: 0};
                const proto = THREE.Matrix4.prototype;
                const {toArray, multiplyMatrices} = proto;
                const lists = renderer.renderLists;
                const getList = lists.get;
                let renderList;
                lists.get = function(scene, depth) {
                    const list = getList.call(this, scene, depth);
                    if (depth === 0) renderList = list;
                    return list;
                };
                const inverse = preview.camera.matrixWorldInverse;
                const start = renderer.info.render.frame;
                proto.toArray = function(array, offset) {
                    // The grouped shader stores 32 matrices in each uniform array.
                    if (array instanceof Float32Array && array.length === 32 * 16) {
                        matrices[boneMatrices.has(this) ? 'world' : 'view']++;
                    }
                    return toArray.call(this, array, offset);
                };
                proto.multiplyMatrices = function(a, b) {
                    if (a === inverse && boneMatrices.has(b)) matrices.products++;
                    return multiplyMatrices.call(this, a, b);
                };
                try {
                    const grouped = draw();
                    const rendered = new Set([renderList.opaque, renderList.transparent, renderList.transmissive || []]
                        .flatMap(list => list.map(item => item.object)));
                    return {grouped, matrices, rendered, frames: renderer.info.render.frame - start};
                } finally {
                    proto.toArray = toArray;
                    proto.multiplyMatrices = multiplyMatrices;
                    lists.get = getList;
                }
            }
            function snapshot(meshes) {
                return new Map(meshes.map(mesh => {
                    const {geometry} = mesh;
                    return [mesh, [geometry.index, ...Object.values(geometry.attributes)].filter(Boolean)
                        .map(attr => [attr, attr.version])];
                }));
            }
            function diffAttributes(current, before) {
                if (!before || current.size !== before.size) return null;
                let count = 0;
                for (const [mesh, attrs] of current) {
                    const previous = before.get(mesh);
                    if (attrs.length !== previous?.length) return null;
                    for (let i = 0; i < attrs.length; i++) {
                        if (attrs[i][0] !== previous[i][0]) return null;
                        if (attrs[i][1] !== previous[i][1]) count++;
                    }
                }
                return count;
            }
            let previous, previousBatches, previousAttributes, previousSelection;
            function compare(label, change, selected = [], useSelectionBatches = false) {
                const before = cube.mesh.matrixWorld.clone();
                change?.();
                // Draw the optimized view first so the reference cannot
                // refresh stale native matrices before they are checked.
                const {grouped, matrices, rendered, frames} = measureDraw();
                const draws = [...rendered];
                const batches = draws.filter(mesh => mesh.userData.mcmo_vbo && !mesh.userData.mcmo_selection &&
                    mesh.geometry?.getAttribute('mcmoBone'));
                const reused = !previousBatches || batches.length === previousBatches.length &&
                    batches.every(mesh => previousBatches.includes(mesh));
                const attributes = snapshot(batches);
                const ordinaryUpdates = diffAttributes(attributes, previousAttributes);
                previousAttributes = attributes;
                previousBatches = batches;
                const selectionBatches = draws.filter(mesh => ['body', 'outline'].includes(mesh.userData.mcmo_selection));
                const selectionSnapshot = snapshot(selectionBatches);
                const selectionUpdates = diffAttributes(selectionSnapshot, previousSelection);
                previousSelection = selectionSnapshot;
                const sources = new Set(draws.map(mesh => Object.getPrototypeOf(mesh)));
                const isRendered = mesh => rendered.has(mesh) || sources.has(mesh);
                const batchedSelection = supportsPalette && useSelectionBatches;
                const native = batchedSelection ? [] : selected;
                const selectionMatches = !useSelectionBatches || Cube.selected.length === selected.length &&
                    selected.every(c => c.selected && Cube.selected.includes(c));
                const nativeCount = cubes.filter(c => isRendered(c.mesh)).length;
                const nativeMatches = nativeCount === native.length &&
                    native.every(c => isRendered(c.mesh) && isRendered(c.mesh.outline));
                const pivot = Canvas.pivot_marker;
                const pivotExpected = native.length === 1 && native[0].selected && Format.rotate_cubes &&
                    settings.origin_size.value > 0;
                const pivotDraw = draws.find(mesh => mesh.name === 'MCMO pivot axes');
                const pivotMatches = !pivotExpected || pivot.parent === native[0].mesh &&
                    (pivotDraw ? pivotDraw.matrixWorld.equals(pivot.matrixWorld) &&
                        pivot.children.every(helper => !rendered.has(helper)) :
                        pivot.children.every(helper => rendered.has(helper))) &&
                    pivot.children.every(helper =>
                        helper.matrixWorld.equals(new THREE.Matrix4().multiplyMatrices(pivot.matrixWorld, helper.matrix)));
                const moved = !before.equals(cube.mesh.matrixWorld);
                const a = pixels();
                // Limit only the reference draw. The grouped meshes and
                // index buffers remain warm across every selection change.
                let individual, b;
                capabilities.maxVertexUniforms = 0;
                try {
                    individual = draw();
                    b = pixels();
                } finally {
                    capabilities.maxVertexUniforms = vertexUniforms;
                }
                rows.push({label, grouped, individual, matrices, frames, reused, nativeMatches, pivotMatches,
                    ghostCount: Canvas.outlines?.children.length || 0,
                    ordinaryUpdates, selectionUpdates, selectionMatches,
                    expectedSelectionCubes: batchedSelection ? selected.length : 0,
                    bodyDraws: selectionBatches.filter(mesh => mesh.userData.mcmo_selection === 'body').length,
                    outlineDraws: selectionBatches.filter(mesh => mesh.userData.mcmo_selection === 'outline').length,
                    different: differences(a, b), changed: previous ? differences(a, previous) : 0, moved});
                previous = a;
            }
            draw();
            compare('initial');
            const cameraX = preview.camera.position.x;
            compare('camera rounding', () => { preview.camera.position.x += 1e-13; });
            preview.camera.position.x = cameraX;
            compare('highlight', () => cube.preview_controller.updateHighlight(cube, cube));
            compare('camera motion', () => { preview.camera.position.x += 3; });
            compare('ancestor motion', () => { root.mesh.position.x += 4; });
            compare('geometry edit', () => {
                cube.from[0] -= 0.9;
                cube.preview_controller.updateGeometry(cube);
            });
            compare('partial index', () => {
                other.faces.north.texture = null;
                other.preview_controller.updateFaces(other);
            });
            compare('hide cube', () => {
                cube.visibility = false;
                cube.preview_controller.updateVisibility(cube);
            });
            compare('show cube', () => {
                cube.visibility = true;
                cube.preview_controller.updateVisibility(cube);
            });
            compare('selection', () => { cube.select(); TickUpdates.Run(); }, [cube]);
            compare('selected move', () => {
                Undo.initEdit({elements: [cube]});
                cube.moveVector([0, 0, 1.25]);
                Undo.finishEdit('Move selected fixture cube');
                TickUpdates.Run();
            }, [cube]);
            compare('undo selected move', () => { Undo.undo(); TickUpdates.Run(); }, [cube]);
            compare('redo selected move', () => { Undo.redo(); TickUpdates.Run(); }, [cube]);
            const pivot = Canvas.pivot_marker;
            const pivotZ = pivot.position.z;
            try {
                compare('selected pivot motion', () => { pivot.position.z += 1; }, [cube]);
            } finally {
                pivot.position.z = pivotZ;
            }
            compare('selected ancestor motion', () => { cube.mesh.parent.position.z += 2; }, [cube]);
            compare('switch selection', () => { other.select(); TickUpdates.Run(); }, [other]);
            compare('multiple selection', () => { cube.select({ctrlOrCmd: true}); TickUpdates.Run(); }, [other, cube]);
            compare('deselection', () => { unselectAll(); TickUpdates.Run(); });
            compare('outline only', () => {
                cube.mesh.outline.visible = true;
                window.__mcmo_api.invalidate([cube]);
            }, [cube]);
            compare('clear outline', () => {
                cube.mesh.outline.visible = false;
                window.__mcmo_api.invalidate([cube]);
            });
            const sceneX = Canvas.scene.position.x;
            try {
                compare('scene motion', () => { Canvas.scene.position.x += 2; });
            } finally {
                Canvas.scene.position.x = sceneX;
                draw();
            }
            // Cross two full 32-matrix palettes, with cubes distributed over multiple bones.
            const many = cubes.filter((_, i) => i % 4 < 2).slice(0, 65);
            const compareMany = (label, change) => compare(label, change, many, true);
            compareMany('large selection', () => {
                for (const selected of many) selected.select({ctrlOrCmd: true});
                TickUpdates.Run();
            });
            compareMany('large selection static');
            const overlay = new THREE.Object3D();
            const nested = many[0].mesh.outline.clone();
            nested.geometry = nested.geometry.clone();
            nested.geometry.applyMatrix4(many[0].mesh.matrixWorld);
            nested.material = nested.material.clone();
            nested.material.color.setHex(0xff2277);
            overlay.add(nested);
            Canvas.scene.add(overlay);
            try {
                compare('nested overlay fallback', null, many);
            } finally {
                Canvas.scene.remove(overlay);
                nested.geometry.dispose();
                nested.material.dispose();
            }
            if (Canvas.outlines && Canvas.outlineObjects) {
                try {
                    compareMany('drag outlines', () => {
                        Canvas.outlineObjects(many);
                        many[0].mesh.position.x += 0.5;
                    });
                } finally {
                    many[0].mesh.position.x -= 0.5;
                    Canvas.outlines.children.length = 0;
                }
                compareMany('clear drag outlines');
            }
            compareMany('large selection camera', () => {
                preview.camera.position.x -= 60;
                preview.camera.lookAt(preview.controls.target);
            });
            const edited = many[8];
            compareMany('large selection highlight cleared', () => {
                edited.preview_controller.updateHighlight(edited, null, true);
            });
            compareMany('large selection highlight restored', () => {
                edited.preview_controller.updateHighlight(edited);
            });
            compareMany('large selection resize', () => {
                Undo.initEdit({elements: [edited], groups: []});
                edited.to[0] += 1.25;
                Canvas.updateView({elements: [edited], element_aspects: {geometry: true, uv: true}});
            });
            compareMany('large selection commit', () => {
                Undo.finishEdit('Resize one cube in a large selection');
                TickUpdates.Run();
            });
            compareMany('large selection undo', () => { Undo.undo(); TickUpdates.Run(); });
            compareMany('large selection redo', () => { Undo.redo(); TickUpdates.Run(); });
            compareMany('large selection switch', () => {
                const replacement = cubes[2], changed = many[0];
                changed.select({ctrlOrCmd: true});
                replacement.select({ctrlOrCmd: true});
                many[0] = replacement;
                TickUpdates.Run();
            });
            compare('large selection cleared', () => { unselectAll(); TickUpdates.Run(); });
            return {rows, supportsPalette, antialias, intact: intact(), error: gl.getError()};
        });
        assert.equal(result.antialias, false, 'Pixel comparisons need the non-MSAA test preview');
        assert.ok(result.intact, 'Native Cube meshes or their parents were changed');
        assert.equal(result.error, 0, 'Grouped WebGL path left an error');
        for (const row of result.rows) {
            const detail = JSON.stringify(row);
            assert.equal(row.different, 0, detail);
            assert.equal(row.frames, 1, detail);
            assert.ok(row.nativeMatches, 'Native Cube or outline differs from the selection ' + detail);
            assert.ok(row.pivotMatches, 'Native pivot marker is missing or stale ' + detail);
            assert.ok(row.selectionMatches, 'Selection differs from the fixture ' + detail);
            assert.equal(row.grouped.selectionCubes ?? 0, row.expectedSelectionCubes, detail);
            assert.equal(row.grouped.selectionDraws ?? 0, row.bodyDraws + row.outlineDraws, detail);
            assert.equal(row.individual.selectionCubes ?? 0, 0, detail);
            assert.equal(row.individual.selectionDraws ?? 0, 0, detail);
            if (row.expectedSelectionCubes) {
                assert.ok(row.bodyDraws > 0 && row.outlineDraws > 0, detail);
                assert.ok(row.bodyDraws + row.outlineDraws <= Math.ceil(row.expectedSelectionCubes / 32) +
                    Math.ceil((row.expectedSelectionCubes + row.ghostCount) / 32), detail);
                assert.ok(row.grouped.calls < row.individual.calls / 4, detail);
                assert.equal(row.grouped.activeCubes, 160, detail);
            }
            assert.ok(row.individual.bufferPages > 32, detail);
            assert.equal(row.individual.batches, row.individual.bufferPages, detail);
            if (result.supportsPalette) {
                assert.ok(row.grouped.batches < row.grouped.bufferPages / 2, detail);
                if (row.label === 'nested overlay fallback') {
                    assert.equal(row.grouped.selectionCubes, 0, detail);
                    assert.ok(row.grouped.calls < row.individual.calls, detail);
                } else assert.ok(row.grouped.calls < row.individual.calls / 2, detail);
            } else {
                assert.deepEqual(row.grouped, row.individual, detail);
            }
        }
        const cases = Object.fromEntries(result.rows.map(row => [row.label, row]));
        const {initial, highlight, selection, deselection} = cases;
        const camera = cases['camera motion'], motion = cases['ancestor motion'], edit = cases['geometry edit'];
        const partial = cases['partial index'], hide = cases['hide cube'], show = cases['show cube'];
        const scene = cases['scene motion'], selectedAncestor = cases['selected ancestor motion'];
        assert.ok(highlight.changed > 0, 'Expected rendered highlight');
        assert.ok(camera.changed > 0 && !camera.moved, 'Expected camera motion to keep the bone pose');
        assert.ok(motion.changed > 0 && motion.moved, 'Expected current world matrices after moving the ancestor');
        assert.ok(scene.changed > 0 && scene.moved, 'Expected current world matrices after moving the scene');
        assert.ok(selectedAncestor.changed > 0 && selectedAncestor.moved, 'Expected updated selected Cube matrices after moving its parent');
        assert.ok(edit.changed > 0, 'Expected geometry edit to alter the rendered cube');
        assert.ok(hide.changed > 0 && show.changed > 0, 'Expected visibility edits to alter the rendered cube');
        assert.equal(initial.grouped.activeCubes, 160);
        assert.equal(hide.grouped.activeCubes, 159);
        assert.equal(selection.grouped.activeCubes, 159);
        assert.equal(deselection.grouped.activeCubes, 160);
        for (const label of ['selected move', 'undo selected move', 'redo selected move',
            'switch selection', 'multiple selection', 'deselection', 'outline only', 'clear outline']) {
            assert.ok(cases[label].changed > 0, 'Expected changed viewport pixels for ' + label);
        }
        for (const label of ['selected move', 'undo selected move', 'redo selected move', 'selected pivot motion',
            'selected ancestor motion', 'switch selection', 'outline only']) {
            assert.equal(cases[label].grouped.activeCubes, 159, label);
        }
        assert.equal(cases['multiple selection'].grouped.activeCubes, 158);
        assert.equal(cases['clear outline'].grouped.activeCubes, 160);
        assert.equal(cases['large selection cleared'].grouped.activeCubes, 160);
        assert.equal(cases['large selection static'].changed, 0);
        assert.equal(cases['large selection commit'].changed, 0);
        for (const label of ['large selection', 'large selection camera', 'large selection highlight cleared',
            'large selection highlight restored', 'large selection resize',
            'large selection undo', 'large selection redo', 'large selection switch', 'large selection cleared']) {
            assert.ok(cases[label].changed > 0, 'Expected changed viewport pixels for ' + label);
        }
        if (result.supportsPalette) {
            for (const label of ['selection', 'selected move', 'selected pivot motion', 'selected ancestor motion',
                'switch selection', 'multiple selection', 'deselection', 'outline only', 'clear outline']) {
                assert.ok(cases[label].reused, 'Grouped meshes were recreated after ' + label);
                assert.equal(cases[label].grouped.batches, initial.grouped.batches, label);
            }
            assert.deepEqual(initial.matrices, {world: 0, view: 0, products: 0}, 'Static draw rewrote the matrix palette');
            assert.deepEqual(cases['camera rounding'].matrices, initial.matrices, 'Camera noise rewrote the matrix palette');
            assert.equal(cases['camera rounding'].changed, 0);
            for (const row of [camera, motion, scene, selectedAncestor]) {
                assert.ok(row.matrices.products > 0, JSON.stringify(row));
                assert.equal(row.matrices.view, row.matrices.products, JSON.stringify(row));
                assert.equal(row.matrices.world, row === camera ? 0 : row.matrices.view, JSON.stringify(row));
            }
            assert.equal(edit.grouped.triangles - partial.grouped.triangles, 2, 'Omit triangles of a disabled face');
            assert.equal(partial.grouped.triangles - hide.grouped.triangles, 12, 'Omit triangles of a hidden cube');
            assert.equal(cases['large selection static'].selectionUpdates, 0, 'Static selection rewrote its VBO attributes');
            assert.equal(cases['large selection commit'].selectionUpdates, 0, 'Committing already rendered edits rewrote selection buffers');
            for (const label of ['large selection highlight cleared', 'large selection highlight restored',
                'large selection resize', 'large selection undo', 'large selection redo']) {
                assert.equal(cases[label].ordinaryUpdates, 0, 'Local edit touched the ordinary model VBO in ' + label);
                assert.ok(cases[label].selectionUpdates > 0, 'Local edit failed to update the retained selection VBO in ' + label);
            }
            for (const label of ['large selection', 'large selection static', 'large selection camera',
                'large selection highlight cleared', 'large selection highlight restored', 'large selection resize',
                'large selection commit', 'large selection undo', 'large selection redo', 'large selection switch',
                'large selection cleared']) {
                assert.ok(cases[label].reused, 'Ordinary grouped buffers were recreated after ' + label);
                assert.equal(cases[label].grouped.batches, initial.grouped.batches, label);
            }
        }

        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'group batch restoration');
        const restored = await run(() => {
            const {renderer, original, css, cssRender, intact} = mcmoGroupBatchTest;
            return renderer.render === original && css?.render === cssRender && intact() &&
                window.__mcmo_api.getStats().bufferPages === 0;
        });
        assert.ok(restored, 'Restore must return the preview methods and release the buffer pages');
        return {supportsPalette: result.supportsPalette, restored, cases: result.rows.map(row => ({
            name: row.label, calls: [row.grouped.calls, row.individual.calls], pixelsDifferent: row.different,
            batches: row.grouped.batches, activeCubes: row.grouped.activeCubes, matrices: row.matrices,
            selectionCubes: row.grouped.selectionCubes, selectionDraws: row.grouped.selectionDraws,
            ordinaryUpdates: row.ordinaryUpdates, selectionUpdates: row.selectionUpdates, reused: row.reused
        }))};
    } finally {
        await run(() => {
            const {previous, preview, toggle} = mcmoGroupBatchTest;
            toggle(true);
            previous.fullscreen();
            previous.occupyTransformer();
            preview.delete();
            delete window.mcmoGroupBatchTest;
        });
    }
}
