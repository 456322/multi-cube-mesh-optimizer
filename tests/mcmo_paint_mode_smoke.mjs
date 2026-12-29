import assert from 'node:assert/strict';

export async function runPaintModeSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    try {
        await run(() => {
            const previous = Project, oldPreview = Preview.selected;
            newProject(Formats.free);
            const preview = new Preview({id: 'mcmo_paint_smoke', antialias: false});
            const t = window.mcmoPaintTest = {previous, oldPreview, preview, project: Project,
                grid: settings.painting_grid.value, cursor: settings.brush_cursor_3d.value,
                outlines: settings.outlines_in_paint_mode.value};
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            settings.painting_grid.value = settings.brush_cursor_3d.value = settings.outlines_in_paint_mode.value = true;
            const texture = t.texture = new Texture({name: 'paint.png'}).add(false);
            texture.ctx.fillStyle = '#58b58a';
            texture.ctx.fillRect(0, 0, 16, 16);
            texture.fromDataURL(texture.canvas.toDataURL());
        });
        await until(() => evaluate('mcmoPaintTest.texture.img.complete && mcmoPaintTest.texture.img.naturalWidth === 16'),
            'load paint texture');
        await run(() => {
            const t = mcmoPaintTest, {texture, preview} = t;
            texture.select();
            const cubes = t.cubes = [];
            const group = t.group = new Group({name: 'Painter selection group'}).init();
            for (let i = 0; i < 144; i++) {
                const from = [i % 16 - 8, Math.floor(i / 16) + 4, 0];
                const cube = new Cube({from, to: from.map(n => n + .875), origin: [32, 4, 1]});
                if (i < 16) cube.addTo(group);
                cube.init();
                for (const face of Object.values(cube.faces)) {
                    face.texture = texture.uuid;
                    face.uv = [0, 0, 4, 4];
                }
                cubes.push(cube);
            }
            Canvas.updateAll();
            Modes.options.paint.select();
            BarItems.brush_tool.select();
            preview.controls.target.set(0, 8.5, 0);
            preview.camera.position.set(0, 8.5, 22);
            preview.controls.update();
            TickUpdates.Run();
            const {renderer, camera} = preview;
            const native = t.native = renderer.render, gl = renderer.getContext();
            t.raycast = preview.raycast;
            t.move = preview.mousemove;
            const hierarchy = cubes.map(c => [c, c.mesh, c.mesh.parent, c.mesh.outline]);
            t.intact = () => hierarchy.every(([cube, mesh, parent, outline]) => cube.mesh === mesh &&
                mesh.parent === parent && parent.children.includes(mesh) && mesh.grid_box.parent === mesh &&
                mesh.outline === outline && outline.parent === mesh && mesh.children.includes(outline));
            const pixels = () => {
                const bytes = new Uint8Array(480 * 320 * 4);
                gl.readPixels(0, 0, 480, 320, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
                return new Uint32Array(bytes.buffer);
            };
            let previousPixels;
            const diff = (a, b) => a.reduce((n, p, i) => n + (p !== b[i]), 0);
            t.compare = name => {
                renderer.setPixelRatio(1);
                renderer.setSize(480, 320, false);
                camera.aspect = 1.5;
                camera.updateProjectionMatrix();
                renderer.render(Canvas.scene, camera);
                const {calls, lines} = renderer.info.render;
                const {usingBuffers, cachedCubes, activeCubes, nativeCubes, edits} = window.__mcmo_api.getStats();
                const actual = pixels();
                native.call(renderer, Canvas.scene, camera);
                const changed = previousPixels && diff(actual, previousPixels);
                previousPixels = actual;
                return {name, calls, lines, reference: renderer.info.render.calls, different: diff(actual, pixels()),
                    changed, usingBuffers, cachedCubes, activeCubes, nativeCubes, builds: edits.builds,
                    selected: Project.selected_elements.length, outlines: cubes.filter(c => c.mesh.outline.visible).length};
            };
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'enable in paint mode');
        const first = await run(() => {
            const t = mcmoPaintTest, {preview, cubes, texture, compare} = t;
            const grid = compare('grid on');
            const point = new THREE.Vector3(.45, 8.45, .875).project(preview.camera);
            const rect = preview.canvas.getBoundingClientRect();
            const move = new MouseEvent('mousemove', {clientX: rect.left + (point.x + 1) * preview.width / 2,
                clientY: rect.top + (1 - point.y) * preview.height / 2});
            t.point = {clientX: move.clientX, clientY: move.clientY};
            const hit = preview.raycast(move);
            t.move.call(preview, move);
            const brush = Canvas.brush_outline.matrix.clone();
            preview.mousemove(move);
            preview.mousemove(move);
            const hover = window.__mcmo_api.getStats().hover;
            const cursor = compare('brush cursor');
            const picked = hit?.element === cubes[72] && !!hit.face && !!hit.intersects[0].uv &&
                Canvas.brush_outline.parent === Canvas.scene && brush.equals(Canvas.brush_outline.matrix);
            Canvas.scene.remove(Canvas.brush_outline);
            const clean = compare('cursor removed');
            Painter.edit(texture, (canvas, {ctx}) => {
                ctx.fillStyle = '#ee3344';
                ctx.fillRect(0, 0, 4, 4);
            }, {edit_name: 'MCMO paint test'});
            const stroke = compare('stroke');
            return {grid, cursor, clean, stroke, picked, hover};
        });
        assert.ok(first.picked, JSON.stringify(first));
        assert.ok(first.grid.lines > 0 && first.grid.calls * 10 < first.grid.reference, JSON.stringify(first.grid));
        assert.ok(first.stroke.changed > 0 && first.stroke.builds === first.grid.builds, JSON.stringify(first));
        if (await evaluate('Number(Blockbench.version.split(".")[0]) >= 5')) {
            assert.ok(first.hover.path === 'paint' && first.hover.candidates > 0 && first.hover.candidates < 10,
                JSON.stringify(first.hover));
        }
        const replay = async (command, red) => {
            await evaluate('Undo.' + command + '(); true');
            await until(() => evaluate('mcmoPaintTest.texture.ctx.getImageData(0,0,1,1).data[0] === ' + red), command + ' bitmap');
            return evaluate('mcmoPaintTest.compare(' + JSON.stringify(command) + ')');
        };
        const undo = await replay('undo', 88), redo = await replay('redo', 238);
        assert.ok(undo.changed > 0 && redo.changed > 0, JSON.stringify([undo, redo]));
        assert.equal(redo.builds, first.stroke.builds, 'Bitmap replay should retain all Cube buffers');
        const selection = await run(() => {
            const {preview, cubes, group, point, compare} = mcmoPaintTest;
            const lock = BarItems.brush_lock_mode, projection = BarItems.screen_space_brush_projection;
            const lockWas = lock?.value, projectionWas = projection?.value;
            lock?.set('none');
            projection?.set(false);
            const down = new PointerEvent('pointerdown', {...point, button: 0, pointerType: 'mouse', buttons: 1});
            Object.defineProperties(down, {target: {value: preview.canvas}, which: {value: 1}});
            const reference = preview.raycast(down);
            const edits = () => window.__mcmo_api.getStats().edits;
            const before = edits();
            let hit;
            try {
                Transformer.hoverAxis = null;
                preview.click(down);
                hit = preview.selection.click_target;
            } finally {
                Painter.stopPaintToolCanvas();
                delete preview.selection.click_target;
                lock?.set(lockWas);
                projection?.set(projectionWas);
            }
            TickUpdates.Run();
            const clicked = hit?.element === cubes[72] && hit.element === reference?.element &&
                hit.face === reference.face && hit.intersects[0].object === hit.element.mesh &&
                hit.intersects[0].uv.distanceToSquared(reference.intersects[0].uv) === 0 &&
                Project.selected_elements[0] === hit.element && UVEditor.getSelectedFaces(hit.element)?.includes(hit.face);
            const clickStats = edits();
            const clickQueries = clickStats.clickQueries - before.clickQueries;
            const single = compare('paint viewport selection');
            group.clickSelect({which: 1}, true);
            TickUpdates.Run();
            const groupSelected = Group.first_selected === group && Project.selected_elements.every(c => c.parent === group);
            const grouped = compare('paint group selection');
            SharedActions.runSpecific('select_all', 'outliner');
            TickUpdates.Run();
            const all = compare('paint select all');
            settings.outlines_in_paint_mode.value = false;
            TickUpdates.selection = true;
            TickUpdates.Run();
            const hidden = compare('paint outlines hidden');
            settings.outlines_in_paint_mode.value = true;
            SharedActions.runSpecific('unselect_all', 'outliner');
            TickUpdates.Run();
            const cleared = compare('paint clear selection');
            const after = edits();
            return {clicked, groupSelected, rows: [single, grouped, all, hidden, cleared], clickQueries,
                clickCandidates: clickStats.clickCandidates,
                bulkMark: after.bulkMark - before.bulkMark, bulkRemove: after.bulkRemove - before.bulkRemove,
                bulkSync: after.bulkSync - before.bulkSync};
        });
        const [single, grouped, all, hidden, cleared] = selection.rows;
        assert.ok(selection.clicked && selection.groupSelected && single.selected === 1 && single.outlines === 1 &&
            grouped.selected === 16 && grouped.outlines === 16, JSON.stringify(selection));
        if (await evaluate('Number(Blockbench.version.split(".")[0]) >= 5')) {
            assert.ok(selection.clickQueries > 0 && selection.clickCandidates > 0 && selection.clickCandidates < 10 &&
                selection.bulkMark >= 144 && selection.bulkRemove > 0 && selection.bulkSync > 0, JSON.stringify(selection));
        }
        assert.ok(all.selected === 144 && all.outlines === 144 && all.lines > hidden.lines &&
            all.calls - hidden.calls < all.selected / 2, JSON.stringify(selection));
        assert.ok(hidden.selected === all.selected && hidden.outlines === 0 && hidden.changed > 0 &&
            cleared.selected === 0 && cleared.outlines === 0, JSON.stringify(selection));
        for (const row of selection.rows) {
            assert.equal(row.activeCubes, row.cachedCubes, JSON.stringify(row));
            assert.equal(row.nativeCubes, 0, JSON.stringify(row));
            assert.equal(row.builds, redo.builds, JSON.stringify(row));
        }
        const rest = await run(() => {
            const {preview, texture, compare, cubes, point} = mcmoPaintTest;
            const results = [];
            Canvas.withoutGizmos(() => results.push(compare('screenshot')));
            results.push(compare('after screenshot'));
            settings.painting_grid.value = false;
            Canvas.updatePixelGrid();
            results.push(compare('grid off'));
            const down = new PointerEvent('pointerdown', {...point, button: 0, pointerType: 'mouse', buttons: 1});
            const data = preview.raycast(down);
            // The selection click already painted at this point. Use a
            // different color so this stroke still has a visible effect.
            const color = ColorPanel.get();
            let strokePick;
            try {
                ColorPanel.set('#16eedd');
                Painter.startPaintToolCanvas(data, down);
                results.push(compare('brush down'));
                const strokeMoves = window.__mcmo_api.getStats().hover.paintStrokeMoves;
                const nativeCanvasRaycast = Canvas.raycast;
                let raycasts = 0, miss;
                Canvas.raycast = function(event) {
                    raycasts++;
                    const hit = nativeCanvasRaycast.call(this, event);
                    if (event.clientX < 0) miss = !hit;
                    return hit;
                };
                try {
                    Painter.movePaintToolCanvas(new MouseEvent('mousemove', {
                        clientX: point.clientX, clientY: point.clientY
                    }));
                    const hitRaycasts = raycasts;
                    const hitCandidates = window.__mcmo_api.getStats().hover.paintStrokeCandidates;
                    Painter.movePaintToolCanvas(new MouseEvent('mousemove', {clientX: -10000, clientY: -10000}));
                    const strokeHover = window.__mcmo_api.getStats().hover;
                    strokePick = {moves: strokeHover.paintStrokeMoves - strokeMoves,
                        hitCandidates, missCandidates: strokeHover.paintStrokeCandidates, path: strokeHover.path,
                        hitRaycasts, missRaycasts: raycasts - hitRaycasts, miss};
                } finally {
                    Canvas.raycast = nativeCanvasRaycast;
                }
                results.push(compare('stroke move'));
            } finally {
                Painter.stopPaintToolCanvas();
                ColorPanel.set(color);
            }
            results.push(compare('brush released'));
            ColorPanel.set('#21bbdd');
            Painter.startPaintToolCanvas(data, down);
            const cancelDown = compare('cancel brush down');
            results.push(cancelDown);
            document.dispatchEvent(new PointerEvent('pointercancel', {pointerType: 'mouse', bubbles: true}));
            results.push(compare('cancel brush released'));
            ColorPanel.set(color);
            let projected;
            if (Painter.projectScreenSpaceBrush && String(Painter.projectScreenSpaceBrush).includes('render_target_snapshot')) {
                const prior = Painter.current;
                const materials = cubes.map(c => c.mesh.material);
                Painter.current = {texture, element: data.element, face: data.face, control_scale: 4};
                try {
                    const rect = preview.canvas.getBoundingClientRect();
                    Painter.projectScreenSpaceBrush(texture.ctx, {texture, size: 2, softness: 0, shape: 'square',
                        client_x: point.clientX, client_y: point.clientY}, color => color);
                    const snapshot = Painter.current.render_target_snapshot;
                    const hit = snapshot.readPixel(point.clientX - rect.left, point.clientY - rect.top);
                    projected = hit?.object === data.element.mesh && Math.floor(hit.face_index / 2) ===
                        Math.floor(data.intersects[0].faceIndex / 2) && hit.uv.distanceTo(data.intersects[0].uv) < .05 &&
                        cubes.every((c, i) => !c.mesh.geometry.attributes.faceIndex && c.mesh.material === materials[i]);
                } finally {
                    Painter.current.render_target_snapshot?.render_target.dispose();
                    Painter.current = prior;
                }
            }
            settings.painting_grid.value = true;
            Canvas.updatePixelGrid();
            results.push(compare('grid restored'));
            const {renderer, camera} = preview;
            const target = new THREE.WebGLRenderTarget(32, 32);
            renderer.setRenderTarget(target);
            let offscreen;
            try {
                renderer.render(Canvas.scene, camera);
                offscreen = renderer.info.render.calls;
            } finally {
                renderer.setRenderTarget(null);
                target.dispose();
            }
            const canvas = texture.ctx;
            canvas.clearRect(0, 0, 2, 2);
            canvas.fillStyle = 'rgba(20,40,60,0.5)';
            canvas.fillRect(0, 0, 2, 2);
            texture.getMaterial().uniforms.map.value.needsUpdate = true;
            results.push(compare('soft alpha'));
            canvas.clearRect(0, 0, 2, 2);
            texture.getMaterial().uniforms.map.value.needsUpdate = true;
            results.push(compare('cutout'));
            const intact = mcmoPaintTest.intact();
            Modes.options.edit.select();
            TickUpdates.Run();
            results.push(compare('return to edit'));
            return {results, intact, offscreen, projected, strokePick};
        });
        assert.ok(rest.intact && rest.offscreen >= 144, JSON.stringify(rest));
        assert.notEqual(rest.projected, false, 'Projected brush lost its mesh, face or UV');
        assert.ok(rest.strokePick.moves === 2 && rest.strokePick.hitCandidates > 0 &&
            rest.strokePick.hitCandidates < 10 && rest.strokePick.missCandidates === 0 &&
            rest.strokePick.hitRaycasts === 1 && rest.strokePick.missRaycasts === 1 && rest.strokePick.miss &&
            rest.strokePick.path === 'paint_stroke', JSON.stringify(rest.strokePick));
        const cases = [first.grid, first.cursor, first.clean, first.stroke, undo, redo, ...selection.rows, ...rest.results];
        for (const row of cases) {
            const fallback = ['soft alpha', 'screenshot'].includes(row.name);
            assert.equal(row.different, 0, JSON.stringify(row));
            assert.equal(row.usingBuffers, !fallback, JSON.stringify(row));
            if (!fallback) assert.ok(row.calls < row.reference, JSON.stringify(row));
        }
        const byName = Object.fromEntries(cases.map(row => [row.name, row]));
        assert.equal(byName['after screenshot'].builds, redo.builds, 'Screenshot invalidated the paint cache');
        assert.ok(byName.screenshot.lines < first.grid.lines && byName['grid off'].lines < first.grid.lines &&
            byName['grid restored'].lines === first.grid.lines, JSON.stringify(rest));
        assert.ok(byName['brush down'].changed > 0 && byName['brush down'].nativeCubes === 1 &&
            byName['brush down'].activeCubes === byName['brush down'].cachedCubes - 1 &&
            byName['brush released'].nativeCubes === 0 &&
            byName['brush released'].activeCubes === byName['brush released'].cachedCubes &&
            byName['brush released'].builds === byName['grid off'].builds,
            JSON.stringify(rest));
        assert.ok(byName['cancel brush down'].nativeCubes === 1 && byName['cancel brush down'].activeCubes === 143 &&
            byName['cancel brush released'].nativeCubes === 0 && byName['cancel brush released'].activeCubes === 144,
            JSON.stringify(rest));
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore paint mode');
        const restored = await run(() => {
            const {preview, move, raycast, native} = mcmoPaintTest;
            return preview.mousemove === move && preview.raycast === raycast && preview.renderer.render === native;
        });
        assert.ok(restored);
        return {cases, restored, candidates: first.hover.candidates, projected: rest.projected,
            selection: {clickQueries: selection.clickQueries, clickCandidates: selection.clickCandidates,
                bulkMark: selection.bulkMark, bulkRemove: selection.bulkRemove, bulkSync: selection.bulkSync}};
    } finally {
        await run(async () => {
            const t = window.mcmoPaintTest;
            if (!t) return;
            if (Project === t.project && Modes.paint) Modes.options.edit.select();
            settings.painting_grid.value = t.grid;
            settings.brush_cursor_3d.value = t.cursor;
            settings.outlines_in_paint_mode.value = t.outlines;
            t.oldPreview?.fullscreen();
            t.oldPreview?.occupyTransformer();
            t.preview.delete();
            await t.project.close(true);
            t.previous?.select?.();
            delete window.mcmoPaintTest;
        });
    }
}
