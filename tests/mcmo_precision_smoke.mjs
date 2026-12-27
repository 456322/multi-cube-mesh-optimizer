import assert from 'node:assert/strict';

export async function runPrecisionSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    const supported = await evaluate(`!!(BarItems.vertex_snap_tool && BarItems.knife_tool &&
        typeof Vertexsnap !== 'undefined' && typeof KnifeToolContext === 'function' &&
        typeof KnifeToolCubeContext === 'function')`);
    if (!supported) return {skipped: 'Cube knife tool unavailable'};

    try {
        await run(() => {
            const previous = {project: Project, preview: Preview.selected, tool: Toolbox.selected,
                gizmos: Canvas.show_gizmos, editSize: settings.edit_size.value,
                snapMode: BarItems.vertex_snap_mode.get()};
            newProject(Formats.free);
            const test = window.mcmoPrecisionTest = {previous, project: Project};
            const preview = test.preview = new Preview({id: 'mcmo_precision_smoke', antialias: false});
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            Canvas.show_gizmos = true;
            settings.edit_size.value = 16;
            BarItems.vertex_snap_mode.set('move');
            BarItems.move_tool.select();

            const group = new Group({name: 'Precision stress grid'}).init();
            group.isOpen = false;
            for (let i = 0; i < 576; i++) {
                const from = [(i % 24 - 12) * 2.5, (Math.floor(i / 24) - 12) * 2.5, -24];
                new Cube({from, to: from.map(n => n + 1.5), color: 0}).addTo(group).init();
            }
            function cube(name, from) {
                return new Cube({name, from, to: from.map(n => n + 4), origin: from.slice(),
                    color: 0, box_uv: false}).init();
            }
            const source = cube('Snap source', [-7, -3, 0]);
            const target = cube('Snap target', [3, -3, 0]);
            const sliced = cube('Knife target', [-2, 8, 0]);
            const count = Project.elements.length;
            Canvas.updateAll();
            TickUpdates.Run();
            preview.controls.target.set(0, 0, 0);
            preview.camera.position.set(0, 0, 95);
            preview.camera.fov = 42;
            preview.controls.update();
            preview.camera.updateMatrixWorld(true);

            const renderer = preview.renderer;
            const native = {render: renderer.render, move: preview.mousemove, raycast: preview.raycast,
                canvasRaycast: Canvas.raycast, vertexHover: Vertexsnap.hoverCanvas};
            const check = (condition, message) => { if (!condition) throw new Error(message); };
            const same = (a, b) => a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 1e-6);
            const gl = renderer.getContext();
            function setupDraw() {
                renderer.setPixelRatio(1);
                renderer.setSize(384, 256, false);
                preview.camera.aspect = 1.5;
                preview.camera.updateProjectionMatrix();
            }
            function draw() {
                setupDraw();
                renderer.render(Canvas.scene, preview.camera);
            }
            function position(cube, x, y, z) {
                const geometry = cube.mesh.geometry;
                geometry.computeBoundingBox();
                const {min, max} = geometry.boundingBox;
                return cube.mesh.localToWorld(new THREE.Vector3(Math.lerp(min.x, max.x, x),
                    Math.lerp(min.y, max.y, y), Math.lerp(min.z, max.z, z)));
            }
            function coords(point) {
                const p = point.clone().project(preview.camera);
                const rect = preview.canvas.getBoundingClientRect();
                return {clientX: rect.left + (p.x + 1) * preview.width / 2,
                    clientY: rect.top + (1 - p.y) * preview.height / 2,
                    bubbles: true, cancelable: true};
            }
            function move(where) {
                preview.canvas.dispatchEvent(new MouseEvent('mousemove', where));
            }
            function click(where) {
                const down = Blockbench.version.startsWith('4.') ? 'mousedown' : 'pointerdown';
                preview.canvas.dispatchEvent(new PointerEvent(down, {
                    ...where, pointerId: 10, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1
                }));
            }
            const miss = {clientX: -10000, clientY: -10000, bubbles: true};
            const snapAt = cube => coords(position(cube, 1, 1, 1));
            const cutAt = y => coords(position(sliced, .52, y, 1));
            draw();

            function select(cube) {
                cube.select();
                TickUpdates.Run();
                draw();
            }
            function measure(events) {
                const {raycaster} = preview;
                // Count the objects that reach Three's narrow phase. A
                // per-preview override intentionally disables acceleration.
                const proto = THREE.Raycaster.prototype;
                const intersect = proto.intersectObjects;
                let candidates = 0, raycasts = 0;
                proto.intersectObjects = function(objects, ...args) {
                    if (this === raycaster) {
                        candidates += objects.length;
                        raycasts++;
                    }
                    return intersect.call(this, objects, ...args);
                };
                try {
                    for (const event of events) move(event);
                } finally {
                    proto.intersectObjects = intersect;
                }
                return {candidates, raycasts, moves: events.length};
            }
            function measurements() {
                BarItems.vertex_snap_tool.select();
                select(source);
                const snap = measure([snapAt(source), miss, snapAt(source), miss]);
                BarItems.knife_tool.select();
                const knife = measure([cutAt(.52), miss, cutAt(.75), miss]);
                BarItems.move_tool.select();
                return {snap, knife};
            }

            // Count the real objects in the render list. Tool markers stay
            // owned by Blockbench even when the model uses an alternate view.
            function rendered(drawCall, markers) {
                setupDraw();
                const lists = renderer.renderLists, get = lists.get;
                let list;
                lists.get = function(scene, depth) {
                    const result = get.call(this, scene, depth);
                    if (depth === 0) list = result;
                    return result;
                };
                try { drawCall.call(renderer, Canvas.scene, preview.camera); }
                finally { lists.get = get; }
                const items = [...list.opaque, ...list.transparent];
                return {calls: renderer.info.render.calls, markers: markers.map(marker => items.filter(({object}) =>
                    object === marker || Object.prototype.isPrototypeOf.call(marker, object)).length)};
            }
            function compare(label, ...markers) {
                for (const marker of markers) check(marker?.parent, label + ' marker is detached');
                const optimized = rendered(renderer.render, markers);
                const {usingBuffers, activeCubes} = window.__mcmo_api.getStats();
                const reference = rendered(native.render, markers);
                check(reference.markers.every(n => n === 1) && same(optimized.markers, reference.markers),
                    label + ' marker mismatch ' + JSON.stringify({optimized, reference}));
                return {label, optimized: optimized.calls, native: reference.calls, usingBuffers, activeCubes};
            }
            Object.assign(test, {source, target, sliced, count, native, gl, check, same, draw, position, coords,
                move, click, miss, snapAt, cutAt, select, compare, measurements});
        });
        const native = await evaluate('mcmoPrecisionTest.measurements()');
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'enable precision tools');
        const result = await run(() => {
            const {source, target, sliced, count, gl, check, same, draw, position, coords, move, click, miss,
                snapAt, cutAt, select, compare, measurements, preview} = mcmoPrecisionTest;
            const optimized = measurements();
            const frames = [];
            BarItems.vertex_snap_tool.select();
            select(source);
            const sourceMarker = source.mesh.vertex_points;
            // Pick just beyond the Cube's corner. The native Points
            // tolerance extends outside the box used for body picking.
            const sourcePoint = position(source, 1, 1, 1);
            const outside = coords(sourcePoint.clone().add(new THREE.Vector3(.08, .08, 0)));
            const sourceHit = preview.raycast(new MouseEvent('mousemove', outside));
            check(sourceHit?.type === 'vertex' && sourceHit.element === source && Array.isArray(sourceHit.vertex) &&
                sourceHit.intersects.every(hit => hit.object !== source.mesh),
                'Native vertex tolerance missed the source corner');
            move(outside);
            const color = new THREE.Color().fromBufferAttribute(sourceMarker.geometry.attributes.color, sourceHit.vertex_index);
            check(same(color.toArray(), gizmo_colors.outline.toArray()), 'Source vertex did not highlight');
            const beforeColor = sourceMarker.geometry.attributes.color;
            move(outside);
            check(sourceMarker.geometry.attributes.color === beforeColor, 'Unchanged hover replaced the marker color buffer');
            frames.push(compare('vertex highlight', sourceMarker));
            const from = source.from.slice(), to = source.to.slice(), origin = source.origin.slice();
            const start = Vertexsnap.getGlobalVertexPos(source, sourceHit.vertex);
            click(outside);
            check(!Vertexsnap.step1 && !sourceMarker.parent, 'Source click did not start snapping');
            click(coords(position(target, .5, .5, 1)));
            draw();
            const toPoint = snapAt(target);
            const targetHit = preview.raycast(new MouseEvent('mousemove', toPoint));
            check(targetHit?.type === 'vertex' && targetHit.element === target, 'Target vertex missing after selecting target');
            move(toPoint);
            frames.push(compare('vertex distance line', target.mesh.vertex_points, Vertexsnap.line));
            const end = Vertexsnap.getGlobalVertexPos(target, targetHit.vertex);
            const delta = end.sub(start).toArray();
            click(toPoint);
            TickUpdates.Run();
            check(Vertexsnap.step1 && !Vertexsnap.line.parent && !same(delta, [0, 0, 0]), 'Snap did not finish');
            check(same(source.from, from.map((n, i) => n + delta[i])) &&
                same(source.to, to.map((n, i) => n + delta[i])), 'Snap changed the wrong Cube or coordinates');
            Undo.undo();
            TickUpdates.Run();
            check(same(source.from, from) && same(source.to, to) && same(source.origin, origin),
                'Undo did not restore the snapped Cube');
            BarItems.move_tool.select();
            check(!source.mesh.vertex_points && !target.mesh.vertex_points && !Vertexsnap.line.parent,
                'Snap left a stale marker on tool change');

            const lo = sliced.from.slice(), hi = sliced.to.slice();
            BarItems.knife_tool.select();
            draw();
            const first = cutAt(.52), second = cutAt(.92);
            move(first);
            const context = KnifeToolContext.current;
            check(context instanceof KnifeToolCubeContext && context.cube === sliced, 'Knife hover chose the wrong Cube');
            const crosshair = context.cross_mesh, plane = context.preview_mesh;
            frames.push(compare('knife crosshair', crosshair));
            move(miss);
            check(!crosshair.parent, 'Knife did not hide its crosshair after a miss');
            move(first);
            click(first);
            check(context.first_point_set, 'Knife did not place the first point');
            move(second);
            const axis = context.axis;
            const cut = context.offset + sliced.origin[axis];
            check(cut > lo[axis] && cut < hi[axis], 'Knife preview did not choose an interior cut');
            frames.push(compare('knife plane', plane));
            click(second);
            TickUpdates.Run();
            check(!KnifeToolContext.current && !crosshair.parent && !plane.parent, 'Knife left a stale marker after cutting');
            const half = Cube.all.find(cube => cube !== sliced && same(cube.from, lo.map((n, i) => i === axis ? cut : n)) &&
                same(cube.to, hi));
            check(Cube.all.length === count + 1 && !!half && same(sliced.to, hi.map((n, i) => i === axis ? cut : n)),
                'Knife did not split the Cube into matching halves');
            Undo.undo();
            TickUpdates.Run();
            check(Cube.all.length === count && same(sliced.from, lo) && same(sliced.to, hi),
                'Undo did not restore the original Cube after cutting');
            BarItems.move_tool.select();
            frames.push(compare('return to move'));
            return {optimized, frames, error: gl.getError()};
        });
        assert.equal(result.error, 0);
        for (const key of ['snap', 'knife']) {
            assert.ok(native[key].candidates >= 4 * 579 && native[key].raycasts >= 4, JSON.stringify({key, native}));
            assert.ok(result.optimized[key].candidates * 8 < native[key].candidates,
                JSON.stringify({key, native, optimized: result.optimized}));
        }
        for (const frame of result.frames) {
            assert.ok(frame.usingBuffers && frame.activeCubes >= 512 && frame.optimized < frame.native, JSON.stringify(frame));
        }
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore precision tools');
        const restored = await run(() => {
            const {preview, native} = mcmoPrecisionTest;
            return preview.renderer.render === native.render && preview.mousemove === native.move &&
                preview.raycast === native.raycast && Canvas.raycast === native.canvasRaycast &&
                Vertexsnap.hoverCanvas === native.vertexHover && !KnifeToolContext.current &&
                window.__mcmo_api.getStats().bufferPages === 0;
        });
        assert.ok(restored, 'Restore left precision tool wrappers or cache state installed');
        return {...result, native, restored};
    } finally {
        await run(async () => {
            const test = window.mcmoPrecisionTest;
            if (!test) return;
            const {previous, preview, project} = test;
            if (Project === project) {
                KnifeToolContext.current?.cancel();
                BarItems.move_tool.select();
                if (window.__mcmo_api.isEnabled()) BarItems.mcmo_restore_model.click();
            }
            settings.edit_size.value = previous.editSize;
            Canvas.show_gizmos = previous.gizmos;
            BarItems.vertex_snap_mode.set(previous.snapMode);
            previous.preview?.fullscreen();
            previous.preview?.occupyTransformer();
            preview?.delete();
            await project.close(true);
            previous.project?.select?.();
            previous.tool?.select?.();
            delete window.mcmoPrecisionTest;
        });
    }
}
