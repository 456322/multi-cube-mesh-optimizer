import assert from 'node:assert/strict';

export async function runBulkTransformSmoke(evaluate, until) {
    if (!await evaluate('!!window.TransformerModule?.modules?.edit')) return {skipped: 'legacy transform controls'};
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const tools = [
        'move', 'rotate', 'resize', 'stretch', 'local_rig_move', 'parent_cube_move', 'parent_cube_rotate', 'local_cube_move',
        'textured_move', 'textured_rotate',
        'textured_planar_stretch', 'textured_negative_stretch', 'textured_resize', 'pivot', 'single_pivot',
        'single_stretch', 'autouv_resize'
    ];
    try {
        const fixture = await run(() => {
            const previousProject = Project;
            const previous = Preview.selected;
            newProject(Formats.free);
            const project = Project;
            const preview = new Preview({id: 'mcmo_bulk_transform_smoke', antialias: false});
            const {renderer, css_renderer: css} = preview;
            const module = TransformerModule.modules.edit;
            const methods = ['onPointerDown', 'onStart', 'onMove', 'onEnd', 'onCancel', 'calculateOffset'];
            const original = {render: renderer.render, css: css?.render, raycast: preview.raycast,
                outline: Canvas.outlineObjects, resize: Cube.prototype.resize, hasMesh: Mesh.hasSelected,
                tick: TickUpdates.Run, selection: window.updateSelection, handlers: methods.map(k => module[k]),
                faceCopy: CubeFace.prototype.getUndoCopy, ownFaceCopy: Object.hasOwn(CubeFace.prototype, 'getUndoCopy'),
                center: Cube.prototype.getWorldCenter, geometry: Cube.preview_controller.updateGeometry,
                transform: Cube.preview_controller.updateTransform, read: UndoSystem.save.prototype.fromState};
            const saved = {gizmos: Canvas.show_gizmos, origin: settings.origin_size.value, format: Format,
                stretchCubes: Format.stretch_cubes,
                moveSpace: BarItems.transform_space.get(), rotateSpace: BarItems.rotation_space.get(),
                pivotSpace: BarItems.transform_pivot_space.get(),
                settings: ['negative_size', 'constant_outlines', 'pixel_grid'].filter(k => settings[k])
                    .map(k => [k, settings[k].value])};
            window.mcmoBulkTransformTest = {previousProject, previous, project, preview, renderer, css, module, methods, original, saved};
            const gl = renderer.getContext();
            const caps = renderer.capabilities;
            if (!caps.isWebGL2 || !(caps.maxVertexUniforms >= 320) || !(caps.maxVertexTextures > 0) || !(caps.maxTextureSize >= 768)) {
                return {skipped: 'required WebGL 2 limits unavailable'};
            }
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            Canvas.show_gizmos = true;
            settings.origin_size.value = 4;
            // The generic format has the standard Cube controller but does
            // not expose stretch by default. Enable the same native tool
            // that stretch-capable formats provide for this fixture.
            Format.stretch_cubes = true;
            saved.settings.forEach(([key]) => { settings[key].value = false; });
            BarItems.transform_space.set('global');
            BarItems.rotation_space.set('global');
            BarItems.transform_pivot_space.set('global');
            BarItems.move_tool.select();
            const roots = [-15, 15].map((x, i) => new Group({name: 'Transform root ' + i, origin: [x, 10, 0]}).init());
            const cubes = [], groups = roots.slice();
            for (let g = 0; g < 6; g++) {
                const root = roots[g < 3 ? 0 : 1];
                const origin = [root.origin[0], 9, (g % 3 - 1) * 8];
                const group = new Group({name: 'Transform bone ' + g, origin}).addTo(root).init();
                groups.push(group);
                for (let i = 0; i < 100; i++) {
                    const from = [origin[0] + (i % 5 - 2) * 2.6,
                        origin[1] + (Math.floor(i / 5) % 5 - 2) * 2.4,
                        origin[2] + (Math.floor(i / 25) - 1.5) * 1.7];
                    // Include zero-thickness planes that acquire a 0.001
                    // high face in the native geometry.
                    cubes.push(new Cube({from, to: from.map((x, k) => k === 0 && i % 6 === 0 ? x : x + 0.9), origin, color: 0, box_uv: true})
                        .addTo(group).init());
                }
            }
            Object.assign(cubes[0].faces.north, {rotation: 90, tint: 3, cullface: 'south', material_name: 'test', enabled: false});
            Canvas.updateAll();
            TickUpdates.Run();
            preview.controls.target.set(0, 10, 0);
            preview.camera.position.set(34, 33, 94);
            preview.controls.update();
            const native = cubes.map(c => [c, c.mesh, c.mesh.parent]);
            const nativeMeshes = new Set(native.map(([, m]) => m));
            const intact = () => native.every(([c, mesh, parent]) =>
                c.mesh === mesh && mesh.parent === parent && parent.children.includes(mesh) &&
                !mesh.userData.mcmo_vbo);
            const draw = () => renderer.render(Canvas.scene, preview.camera);
            const stats = () => window.__mcmo_api.getStats();
            const near = (a, b) => Math.abs(a - b) < 1e-5;
            const scratch = new THREE.BufferGeometry();
            scratch.setAttribute('position', new THREE.BufferAttribute(new Float32Array(72), 3));
            const outlineVertices = [2, 3, 6, 7, 2, 0, 1, 4, 5, 0, 5, 7, 6, 4, 1, 3];
            const local = new THREE.Matrix4(), world = new THREE.Matrix4();
            const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), rot = new THREE.Euler();
            const one = new THREE.Vector3(1, 1, 1);
            const sameMatrix = (actual, expected) => actual.elements.every((value, i) => near(value, expected.elements[i]));
            const sameVector = (a, b) => a && near(a.x, b.x) && near(a.y, b.y) && near(a.z, b.z);
            const assertNativeMeshes = stage => {
                const groupWorld = new Map([['root', project.model_3d.matrixWorld]]);
                function computeWorld(node, target) {
                    const parent = node.parent;
                    pos.fromArray(node.origin);
                    if (parent !== 'root') pos.sub(worldOrigin.fromArray(parent.origin));
                    rot.fromArray(node.rotation.map(angle => angle * Math.PI / 180));
                    rot.order = Format.euler_order;
                    quat.setFromEuler(rot);
                    return target.multiplyMatrices(groupWorld.get(parent), local.compose(pos, quat, one));
                }
                const worldOrigin = new THREE.Vector3();
                for (const group of groups) {
                    const expected = computeWorld(group, new THREE.Matrix4());
                    if (!sameMatrix(group.mesh.matrixWorld, expected)) throw new Error(stage + ': stale bone world matrix for ' + group.name);
                    groupWorld.set(group, expected);
                }
                for (let j = 0; j < native.length; j++) {
                    const [cube, mesh] = native[j];
                    if (!sameMatrix(mesh.matrixWorld, computeWorld(cube, world)) || !sameMatrix(mesh.outline.matrixWorld, world)) {
                        throw new Error(stage + ': stale world matrix for Cube ' + j);
                    }
                    const lo = cube.from.slice(), hi = cube.to.slice();
                    adjustFromAndToForInflateAndStretch(lo, hi, cube);
                    for (let i = 0; i < 3; i++) {
                        lo[i] -= cube.origin[i];
                        hi[i] -= cube.origin[i];
                        if (lo[i] === hi[i]) hi[i] += 0.001;
                    }
                    scratch.setShape(lo, hi);
                    scratch.computeBoundingBox();
                    scratch.computeBoundingSphere();
                    const expected = scratch.attributes.position.array;
                    const {geometry} = mesh;
                    const body = geometry.attributes.position.array, edges = mesh.outline.geometry.attributes.position.array;
                    if (body.length !== expected.length || !body.every((value, i) => near(value, expected[i])) ||
                        edges.length !== outlineVertices.length * 3 ||
                        !edges.every((value, i) => near(value, expected[outlineVertices[Math.floor(i / 3)] * 3 + i % 3])) ||
                        !sameVector(geometry.boundingBox?.min, scratch.boundingBox.min) ||
                        !sameVector(geometry.boundingBox?.max, scratch.boundingBox.max) ||
                        !sameVector(geometry.boundingSphere?.center, scratch.boundingSphere.center) ||
                        !near(geometry.boundingSphere.radius, scratch.boundingSphere.radius)) {
                        throw new Error(stage + ': stale body, outline or bounds for Cube ' + j);
                    }
                }
            };
            const bodyPixels = timing => {
                const render = renderer.renderBufferDirect;
                const background = Canvas.scene.background;
                const alpha = renderer.getClearAlpha(), color = renderer.getClearColor(new THREE.Color()).clone();
                const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                if (!w || !h) throw new Error('Empty transform viewport');
                const result = new Uint8Array(w * h * 4);
                renderer.renderBufferDirect = function(camera, scene, geometry, material, object, group) {
                    if (nativeMeshes.has(object) || object.userData.mcmo_selection === 'body') {
                        return render.call(this, camera, scene, geometry, material, object, group);
                    }
                };
                // Read just the cube silhouettes. Ghosts and handles can move
                // during a drag even when the cube shader failed to draw.
                try {
                    Canvas.scene.background = null;
                    renderer.setClearColor(0, 0);
                    const start = performance.now();
                    draw();
                    if (timing) timing.drawMs = +(performance.now() - start).toFixed(2);
                    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, result);
                    return result;
                } finally {
                    renderer.renderBufferDirect = render;
                    renderer.setClearColor(color, alpha);
                    Canvas.scene.background = background;
                }
            };
            const mask = (a, b) => {
                if (a.length !== b.length) throw new Error('Transform viewport changed size');
                let visible = 0, changed = 0;
                for (let i = 3; i < a.length; i += 4) {
                    const aa = a[i] !== 0, bb = b[i] !== 0;
                    if (aa || bb) visible++;
                    if (aa !== bb) changed++;
                }
                return {visible, changed};
            };
            const selectionMatches = () => {
                const selected = new Set(Outliner.selected);
                return selected.size === cubes.length && cubes.every(c => c.selected && selected.has(c)) &&
                    Group.multi_selected.length === roots.length && roots.every(g => Group.multi_selected.includes(g));
            };
            const select = () => {
                // Some supported builds drop the group selection on Undo.
                if (!selectionMatches()) {
                    unselectAll();
                    selectAll();
                }
                TickUpdates.Run();
                draw();
                return selectionMatches();
            };
            Object.assign(mcmoBulkTransformTest, {gl, roots, cubes, groups, native, intact, stats, draw, bodyPixels, mask, select,
                assertNativeMeshes});
            return {cubes: cubes.length};
        });
        if (fixture.skipped) return fixture;

        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'bulk transform optimization');
        const cases = [];
        for (const tool of tools) {
            const row = await run(scenario => {
                const tool = scenario.split('_').at(-1);
                const single = scenario.startsWith('single_'), textured = scenario.startsWith('textured_');
                const localRig = scenario === 'local_rig_move';
                const parentSpace = scenario.startsWith('parent_cube_');
                const localCube = scenario === 'local_cube_move';
                const cubeSpace = parentSpace || localCube;
                const handle = scenario === 'textured_planar_stretch' ? 'XY' :
                    scenario === 'textured_negative_stretch' ? 'NX' : 'X';
                const t = mcmoBulkTransformTest;
                const {cubes, roots, groups, native, module, preview, stats, draw, bodyPixels, mask, assertNativeMeshes} = t;
                const {canvas, camera} = preview;
                const verify = (ok, detail) => {
                    if (!ok) throw new Error(scenario + ': ' + detail);
                };
                verify(t.select(), 'stock select all did not select the entire cube model and its roots');
                const bone = groups[2];
                let oldParents;
                if (cubeSpace) {
                    // A common parent gives the native gizmo one frame of
                    // reference. Select all Cubes without selecting that bone.
                    oldParents = cubes.map(c => c.parent);
                    unselectAllElements();
                    bone.rotation.replace([0, 28, 0]);
                    for (let i = 0; i < cubes.length; i++) {
                        const c = cubes[i];
                        if (c.parent !== bone) c.addTo(bone);
                        if (localCube) c.rotation.replace([0, -16, 0]);
                        c.markAsSelected();
                        native[i][2] = bone.mesh;
                    }
                    Canvas.updateAll();
                    window.__mcmo_api.invalidate();
                } else if (localRig) {
                    for (const root of roots) root.rotation.replace([0, 28, 0]);
                    Canvas.updateAll();
                    window.__mcmo_api.invalidate();
                }
                if (scenario === 'autouv_resize') {
                    cubes[1].autouv = 2;
                    cubes[1].mapAutoUV();
                }
                if (scenario === 'textured_move') {
                    const tex = new Texture({name: 'transform-cutout.png'}).add(false);
                    tex.width = tex.height = 16;
                    tex.ctx.fillStyle = '#bd481d';
                    tex.ctx.fillRect(0, 0, 16, 16);
                    tex.ctx.fillStyle = '#55aabc';
                    tex.ctx.fillRect(0, 0, 8, 16);
                    tex.ctx.clearRect(5, 5, 6, 6);
                    tex.getMaterial().uniforms.map.value.needsUpdate = true;
                    for (const c of cubes) {
                        c.box_uv = false;
                        c.autouv = 0;
                        for (const face of Object.values(c.faces)) {
                            face.texture = tex.uuid;
                            face.uv = [0, 0, 16, 16];
                        }
                    }
                    Canvas.updateAll();
                    window.__mcmo_api.invalidate();
                }
                if (textured && (tool === 'stretch' || tool === 'resize')) {
                    for (let i = 0; i < cubes.length; i++) {
                        const cube = cubes[i];
                        // Combine a zero size, existing negative stretch,
                        // inflated faces and factors that can cross zero.
                        cube.stretch.replace([[-0.75, 0, 0.25, 1, 1.5][i % 5], 1.25, 0.75]);
                        cube.inflate = i % 3 === 1 ? 0.125 : 0;
                    }
                    Canvas.updateAll();
                    window.__mcmo_api.invalidate();
                }
                if (single) {
                    unselectAllElements();
                    cubes[101].select();
                    cubes[101].rotation.replace([0, 21, 0]);
                    roots[0].rotation.replace([0, 0, 0]);
                    Canvas.updateAll();
                } else if (tool === 'pivot') {
                    // Both roots transfer to one origin. Use different
                    // rotations so each must compensate its descendants.
                    roots[0].rotation.replace([0, 27, 0]);
                    roots[1].rotation.replace([0, -16, 0]);
                    Canvas.updateAll();
                }
                BarItems[tool + '_tool'].select();
                if (parentSpace || localCube || localRig) {
                    const spaceSelect = tool === 'rotate' ? BarItems.rotation_space : BarItems.transform_space;
                    spaceSelect.set(parentSpace ? 'parent' : 'local');
                    Transformer.updateSelection();
                }
                TickUpdates.Run();
                draw();
                if (parentSpace || localCube || localRig) {
                    verify(getEditTransformSpace() === (parentSpace ? bone : 2),
                        'native gizmo did not activate the expected coordinate space');
                }
                verify((single ? stats().nativeCubes === 1 : stats().bulkActive && stats().selectionCubes === cubes.length) &&
                    stats().views === 1,
                    'large selection did not use the single viewport batch ' + JSON.stringify(stats()));
                const snapshot = () => JSON.stringify({
                    cubes: cubes.map(c => [c.from, c.to, c.origin, c.rotation, c.uv_offset,
                        Object.values(c.faces).map(f => f.uv), c.stretch, c.inflate]),
                    groups: groups.map(g => [g.origin, g.rotation])
                });
                function assertFaceCopies(entry, expectedBefore) {
                    const before = entry.before.elements, post = entry.post.elements;
                    if (!expectedBefore) {
                        verify(!before && !post && entry.before.groups?.length === roots.length &&
                            entry.post.groups?.length === roots.length, 'group-only rotation saved the wrong objects');
                        return 0;
                    }
                    verify(before && post && Object.keys(before).length === cubes.length &&
                        Object.keys(post).length === cubes.length, 'incomplete Cube snapshots');
                    const seenFaces = new Set(), seenUVs = new Set();
                    function check(actual, expected, source, key) {
                        verify(actual && actual !== source && !seenFaces.has(actual) && !seenUVs.has(actual.uv) &&
                            actual.uv !== source.uv && Object.getPrototypeOf(actual) === Object.getPrototypeOf(expected),
                            'snapshot shares a face or UV array, or changed its prototype for ' + key);
                        const names = Object.getOwnPropertyNames(expected);
                        verify(Object.getOwnPropertyNames(actual).length === names.length && names.every(name =>
                            Object.hasOwn(actual, name) && (name === 'uv' ? Array.isArray(actual.uv) &&
                                actual.uv.length === expected.uv.length && expected.uv.every((v, i) => Object.is(actual.uv[i], v)) :
                                Object.is(actual[name], expected[name]))), 'snapshot differs from native face copy for ' + key);
                        seenFaces.add(actual);
                        seenUVs.add(actual.uv);
                    }
                    for (let i = 0; i < cubes.length; i++) {
                        const cube = cubes[i];
                        for (const [side, source] of Object.entries(cube.faces)) {
                            const key = i + '/' + side;
                            check(before[cube.uuid]?.faces[side], expectedBefore[i][side], source, key + ' before');
                            check(post[cube.uuid]?.faces[side], t.original.faceCopy.call(source), source, key + ' post');
                        }
                    }
                    return seenFaces.size;
                }
                const drag = (cancel, pointerId, changeSelection = false, checkCulling = false) => {
                    const initial = snapshot(), shape = bodyPixels(), oldEdit = stats().edits, index = Undo.index;
                    if (checkCulling) verify(stats().culling.culledSlots > 0, 'no offscreen slots before translation');
                    const history = Undo.history.slice();
                    const expectedBefore = !cancel && (tool !== 'rotate' || cubeSpace) ? cubes.map(cube =>
                        Object.fromEntries(Object.entries(cube.faces).map(([side, face]) => [side, t.original.faceCopy.call(face)]))) : null;
                    const position = Transformer.getWorldPosition(new THREE.Vector3());
                    const rotationObject = Transformer.rotation_object;
                    const pivotOrigin = rotationObject.origin.slice();
                    const marker = Canvas.pivot_marker;
                    const markerPosition = marker.getWorldPosition(new THREE.Vector3());
                    const vertices = tool === 'pivot' ? cubes.map(c => new THREE.Vector3().fromBufferAttribute(
                        c.mesh.geometry.attributes.position, 0).applyMatrix4(c.mesh.matrixWorld)) : null;
                    const rect = canvas.getBoundingClientRect(), center = position.clone().project(camera);
                    const gizmo = Transformer.children.find(o => o.visible && o.pickers?.children.length);
                    verify(gizmo && Transformer.visible, 'transform handles were not visible');
                    const ray = new THREE.Raycaster(), cursor = new THREE.Vector2();
                    const client = point => ({clientX: rect.left + (point.x + 1) * rect.width / 2,
                        clientY: rect.top + (1 - point.y) * rect.height / 2});
                    let hit;
                    for (let y = -72; y <= 72 && !hit; y += 3) {
                        for (let x = -72; x <= 72 && !hit; x += 3) {
                            // MouseEvent rounds client coordinates to whole CSS pixels.
                            const px = Math.round(client(center).clientX) + x;
                            const py = Math.round(client(center).clientY) - y;
                            cursor.set(2 * (px - rect.left) / rect.width - 1, 1 - 2 * (py - rect.top) / rect.height);
                            ray.setFromCamera(cursor, camera);
                            if (ray.intersectObjects(gizmo.pickers.children, true)[0]?.object.name === handle) {
                                hit = {clientX: px, clientY: py};
                            }
                        }
                    }
                    verify(hit, 'could not hit the ' + handle + ' picker');
                    const down = {...hit, bubbles: true, cancelable: true, button: 0, buttons: 1,
                        pointerType: 'mouse', isPrimary: true, pointerId};
                    t.press = down;
                    canvas.dispatchEvent(new PointerEvent('pointermove', {...down, buttons: 0}));
                    canvas.dispatchEvent(new MouseEvent('mousemove', {...down, buttons: 0}));
                    canvas.dispatchEvent(new PointerEvent('pointerdown', down));
                    canvas.dispatchEvent(new MouseEvent('mousedown', down));
                    verify(Transformer.dragging && Transformer.axis === handle, 'native ' + handle + ' drag did not start ' +
                        JSON.stringify([Transformer.axis, Transformer.hoverAxis, Transformer.was_clicked, hit, Outliner.selected.length]));

                    function move(point) {
                        canvas.dispatchEvent(new MouseEvent('mousemove', {...down, ...point}));
                    }
                    cursor.set(2 * (hit.clientX - rect.left) / rect.width - 1, 1 - 2 * (hit.clientY - rect.top) / rect.height);
                    ray.setFromCamera(cursor, camera);
                    const anchor = ray.intersectObject(gizmo.activePlane)[0]?.point;
                    verify(anchor, 'could not hit the active transform plane');
                    const axis = handle === 'XY' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
                    if (cubeSpace || localRig) {
                        axis.applyQuaternion(Transformer.rotation_ref.getWorldQuaternion(new THREE.Quaternion()));
                    }
                    move(hit);
                    let rapidMs = 0;
                    for (const offset of (tool === 'rotate' ? [10, 20, 30] : [2, 4, 6])) {
                        const target = tool === 'rotate' ?
                            anchor.clone().sub(position).applyAxisAngle(axis, offset * Math.PI / 180).add(position) :
                            anchor.clone().addScaledVector(axis, offset);
                        const now = performance.now();
                        move(client(target.project(camera)));
                        rapidMs += performance.now() - now;
                    }
                    const last = module.previous_value;
                    const delta = tool === 'resize' || tool === 'stretch' ? last : last - module.initial_value;
                    const during = bodyPixels(), previews = stats().edits;
                    if (checkCulling) verify(!stats().culling.enabled && !stats().culling.culledSlots,
                        'GPU preview retained the starting frustum');
                    const shift = mask(shape, during);
                    verify(Number.isFinite(delta) && Math.abs(delta) > 0, 'native offset never changed');
                    if (scenario === 'single_stretch') {
                        const expected = JSON.parse(initial);
                        expected.cubes[101][6][0] += delta;
                        const changed = JSON.stringify(expected);
                        verify(Undo.current_save && snapshot() === changed && !TickUpdates.selection &&
                            previews.localDrags > oldEdit.localDrags && previews.builds === oldEdit.builds,
                            'local stretch queued a global selection sync or touched another Cube');
                        if (cancel) document.dispatchEvent(new PointerEvent('pointercancel', {...down, button: -1}));
                        else {
                            document.dispatchEvent(new MouseEvent('mouseup', {...down, buttons: 0}));
                            document.dispatchEvent(new PointerEvent('pointerup', {...down, buttons: 0}));
                        }
                        delete t.press;
                        TickUpdates.Run();
                        draw();
                        verify(!Transformer.dragging && !Undo.current_save && Undo.index === index + Number(!cancel) &&
                            snapshot() === (cancel ? initial : changed), 'incorrect local stretch commit or cancellation');
                        if (!cancel) {
                            Undo.undo();
                            TickUpdates.Run();
                            draw();
                            verify(snapshot() === initial, 'local stretch undo failed');
                        }
                        return {localDrags: previews.localDrags - oldEdit.localDrags};
                    }
                    if (scenario === 'autouv_resize') {
                        verify(Undo.current_save && snapshot() !== initial && previews.bulkPreviews === oldEdit.bulkPreviews,
                            'automatic UVs did not use live native resize');
                        document.dispatchEvent(new PointerEvent('pointercancel', {...down, button: -1}));
                        delete t.press;
                        TickUpdates.Run();
                        draw();
                        verify(!Transformer.dragging && !Undo.current_save && index === Undo.index && snapshot() === initial,
                            'native UV resize cancellation left changes behind');
                        return {liveUV: true};
                    }
                    verify(previews.bulkPreviews >= oldEdit.bulkPreviews + 2, 'native moves did not reach the preview');
                    if (tool === 'stretch') verify(previews.stretchPreviews >= oldEdit.stretchPreviews + 2,
                        'stretch did not use its GPU preview');
                    verify(previews.updates === oldEdit.updates && previews.builds === oldEdit.builds,
                        'drag updated cubes or rebuilt the model before release');
                    verify(!Undo.current_save && Undo.index === index && snapshot() === initial,
                        'drag changed model data or opened a native edit before release');
                    verify((single || stats().bulkActive) && Canvas.outlines.children.length === 0, 'drag returned to native cube or ghost drawing');
                    if (tool === 'pivot') {
                        const expect = p => p.clone().addScaledVector(axis, delta);
                        verify(previews.pivotPreviews >= oldEdit.pivotPreviews + 2 && shift.visible > 200 && shift.changed === 0 &&
                            Transformer.getWorldPosition(new THREE.Vector3()).distanceTo(expect(position)) < 1e-5 &&
                            marker.getWorldPosition(new THREE.Vector3()).distanceTo(expect(markerPosition)) < 1e-5,
                            'pivot preview moved the model or left the marker behind');
                    } else {
                        verify(shift.visible > 200 && shift.changed > 100, 'cube silhouettes did not move during the GPU preview');
                    }

                    const timings = {}, releaseEvents = [];
                    const expectedEvents = ['init_edit', 'finish_edit', 'finished_edit', 'update_selection'];
                    const listeners = expectedEvents.map(name => Blockbench.on(name, () => { releaseEvents.push(name); }));
                    if (changeSelection) listeners.push(Blockbench.on('finish_edit', () => cubes.at(-1).unselect()));
                    let settled;
                    try {
                        if (cancel) {
                            document.dispatchEvent(new PointerEvent('pointercancel', {...down, pointerId: pointerId + 1, button: -1}));
                            verify(Transformer.dragging, 'unrelated pointer cancelled the native drag');
                        } else if (scenario === 'move' || scenario === 'textured_move') {
                            // A cache invalidation between the last motion and release
                            // must never discard an otherwise valid transform.
                            window.__mcmo_api.invalidate([cubes[0]]);
                        }
                        const releaseStart = performance.now();
                        if (cancel) {
                            document.dispatchEvent(new PointerEvent('pointercancel', {...down, button: -1}));
                        } else {
                            document.dispatchEvent(new MouseEvent('mouseup', {...down, buttons: 0}));
                            document.dispatchEvent(new PointerEvent('pointerup', {...down, buttons: 0}));
                        }
                        timings.releaseMs = +(performance.now() - releaseStart).toFixed(2);
                        delete t.press;
                        // Read the native objects before any viewport traversal
                        // can repair old matrices or flush stale geometry.
                        assertNativeMeshes(cancel ? 'cancel before render' : 'release before render');
                        if (!cancel && tool !== 'rotate' && tool !== 'pivot') {
                            const center = getSelectionCenter();
                            verify(Transformer.position.toArray().every((v, i) => Math.abs(v - center[i]) < 1e-6),
                                'handle did not follow the native selection center');
                        }
                        const tickStart = performance.now();
                        TickUpdates.Run();
                        timings.tickMs = +(performance.now() - tickStart).toFixed(2);
                        settled = bodyPixels(timings);
                        if (checkCulling) verify(stats().culling.enabled, 'frustum did not resume after translation');
                        const afterDrawStart = performance.now();
                        Blockbench.dispatchEvent('render_frame', {});
                        timings.afterDrawMs = +(performance.now() - afterDrawStart).toFixed(2);
                    } finally {
                        for (const listener of listeners) listener.delete();
                    }
                    const edits = stats().edits, value = snapshot();
                    const releaseStats = Object.fromEntries(['bulkFaceCopies', 'bulkRefreshes', 'bulkGroupMoves',
                        'reusedShapes', 'reusedOutlines', 'boundsRefits']
                        .map(key => [key, Number.isFinite(edits[key]) ? edits[key] - (oldEdit[key] ?? 0) : null]));
                    verify(CubeFace.prototype.getUndoCopy === t.original.faceCopy &&
                        Object.hasOwn(CubeFace.prototype, 'getUndoCopy') === t.original.ownFaceCopy, 'release leaked a face copy hook');
                    verify(Cube.prototype.getWorldCenter === t.original.center && Cube.preview_controller.updateGeometry === t.original.geometry &&
                        Cube.preview_controller.updateTransform === t.original.transform && UndoSystem.save.prototype.fromState === t.original.read,
                        'release leaked a temporary method');
                    verify(!Transformer.dragging && !Transformer.was_clicked && !Undo.current_save && t.intact(),
                        'ending drag left native input or mesh state altered');
                    let checkedFaces = 0;
                    if (cancel) {
                        verify(edits.bulkCancels === oldEdit.bulkCancels + 1 && edits.bulkCommits === oldEdit.bulkCommits,
                            'pointercancel did not discard exactly one preview');
                        verify(Undo.index === index && Undo.history.length === history.length &&
                            Undo.history.every((e, i) => e === history[i]) && value === initial && mask(shape, settled).changed === 0 &&
                            releaseEvents.every(name => name === 'update_selection'),
                            'pointercancel changed data, history or silhouettes');
                        if (tool === 'pivot') verify(edits.pivotCommits === oldEdit.pivotCommits &&
                            marker.getWorldPosition(new THREE.Vector3()).distanceTo(markerPosition) < 1e-5 &&
                            Transformer.getWorldPosition(new THREE.Vector3()).distanceTo(position) < 1e-5,
                            'pivot cancellation did not restore the marker and handle');
                        if (tool === 'stretch') verify(edits.stretchCommits === oldEdit.stretchCommits,
                            'cancel recorded a stretch commit');
                    } else {
                        verify(releaseEvents.join() === expectedEvents.join(), 'release event sequence was ' + releaseEvents.join(', '));
                        verify(edits.bulkCommits === oldEdit.bulkCommits + 1 && edits.bulkCancels === oldEdit.bulkCancels,
                            'mouseup did not commit exactly one preview');
                        verify(Undo.index === index + 1 && Undo.history[index]?.type === 'edit' && value !== initial,
                            'mouseup did not create one native edit');
                        if (!single) checkedFaces = assertFaceCopies(Undo.history[index], expectedBefore);
                        verify(single || (releaseStats.bulkFaceCopies === checkedFaces && releaseStats.bulkRefreshes === (changeSelection ? 0 : 1)),
                            'stock release skipped snapshot or selection optimization ' + JSON.stringify(releaseStats));
                        if (changeSelection) {
                            const last = cubes.at(-1);
                            verify(!Outliner.selected.includes(last) && !last.selected && !last.mesh.outline.visible &&
                                last.mesh.geometry.attributes.highlight.array[0] === 0 && !stats().bulkActive,
                                'finish_edit selection change did not receive the full native refresh');
                        }
                        if (scenario === 'move' || scenario === 'textured_move') verify(
                            releaseStats.bulkGroupMoves === 1 && releaseStats.reusedShapes === cubes.length - 1,
                            'group move did not preserve the explicit invalidation ' + JSON.stringify(releaseStats));
                        if (tool === 'resize') verify(releaseStats.reusedOutlines === cubes.length, 'resize replaced line buffers');
                        if (tool === 'stretch') verify(edits.stretchCommits === oldEdit.stretchCommits + 1 &&
                            releaseStats.reusedOutlines === cubes.length, 'stretch did not reuse the outline buffers on commit');
                        const from = JSON.parse(initial), to = JSON.parse(value);
                        const near = (a, b) => Math.abs(a - b) < 1e-5;
                        const allNear = (a, b, dx = 0) => a.every((v, i) => near(v + (i === 0 ? dx : 0), b[i]));
                        if (localRig) {
                            const shift = axis.toArray().map(v => v * delta);
                            const moved = (a, b) => a.every((v, i) => near(v + shift[i], b[i]));
                            verify(from.cubes.every(([f, e, o, r], i) =>
                                moved(f, to.cubes[i][0]) && moved(e, to.cubes[i][1]) &&
                                moved(o, to.cubes[i][2]) && allNear(r, to.cubes[i][3])) &&
                                from.groups.every(([o, r], i) => moved(o, to.groups[i][0]) && allNear(r, to.groups[i][1])),
                                'local rig translation did not follow the shared bone axis');
                        } else if (cubeSpace && tool === 'move') {
                            verify(from.cubes.every(([f, e, o, r], i) =>
                                allNear(f, to.cubes[i][0], delta) && allNear(e, to.cubes[i][1], delta) &&
                                allNear(o, to.cubes[i][2], parentSpace ? delta : 0) && allNear(r, to.cubes[i][3])) &&
                                JSON.stringify(from.groups) === JSON.stringify(to.groups),
                                'the Cube move applied the wrong local geometry or origin change');
                        } else if (cubeSpace && tool === 'rotate') {
                            const quat = values => new THREE.Quaternion().setFromEuler(new THREE.Euler(
                                ...values.map(v => v * Math.PI / 180), Format.euler_order));
                            const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), delta * Math.PI / 180);
                            verify(from.cubes.every((before, i) => before.every((field, key) => key === 3 ?
                                near(Math.abs(quat(to.cubes[i][key]).dot(turn.clone().multiply(quat(field)))), 1) :
                                JSON.stringify(field) === JSON.stringify(to.cubes[i][key]))) &&
                                JSON.stringify(from.groups) === JSON.stringify(to.groups),
                                'parent-space rotation changed the wrong Cube transforms or geometry');
                        } else if (tool === 'move') {
                            verify(from.cubes.every(([f, e, o, r], i) =>
                                allNear(f, to.cubes[i][0], delta) && allNear(e, to.cubes[i][1], delta) &&
                                allNear(o, to.cubes[i][2], delta) && allNear(r, to.cubes[i][3])) &&
                                from.groups.every(([o, r], i) => allNear(o, to.groups[i][0], delta) && allNear(r, to.groups[i][1])),
                                'native translation did not apply the snapped X movement to every cube and bone');
                        } else if (tool === 'rotate') {
                            verify(JSON.stringify(from.cubes) === JSON.stringify(to.cubes) && roots.every((root, i) =>
                                allNear(from.groups[i][0], to.groups[i][0]) &&
                                near(Math.sin(root.rotation[0] * Math.PI / 180), Math.sin(delta * Math.PI / 180)) &&
                                near(Math.cos(root.rotation[0] * Math.PI / 180), Math.cos(delta * Math.PI / 180)) &&
                                allNear(root.rotation.slice(1), [0, 0])),
                                'native rotation did not rotate the selected roots around their own X axes');
                        } else if (tool === 'pivot') {
                            const expected = pivotOrigin.map((v, i) => v + (i === 0 ? delta : 0));
                            verify(edits.pivotCommits === oldEdit.pivotCommits + 1 &&
                                edits.pivotRefreshesSkipped === oldEdit.pivotRefreshesSkipped + (single ? 0 : roots.length) &&
                                (single ? allNear(expected, rotationObject.origin) : roots.every(root => allNear(expected, root.origin))) &&
                                cubes.every((c, i) => vertices[i].distanceTo(new THREE.Vector3().fromBufferAttribute(
                                    c.mesh.geometry.attributes.position, 0).applyMatrix4(c.mesh.matrixWorld)) < 1e-5) &&
                                Transformer.getWorldPosition(new THREE.Vector3()).distanceTo(position.clone().addScaledVector(axis, delta)) < 1e-5,
                                'pivot commit changed world geometry, missed a root, or repeated its geometry pass');
                        } else if (tool === 'stretch') {
                            const stretchAxes = handle === 'XY' ? [0, 1] : [0];
                            verify(from.cubes.every((before, i) => {
                                const after = to.cubes[i];
                                return before.every((field, key) => key === 6 ?
                                    field.every((v, axis) => near(after[key][axis], v + (stretchAxes.includes(axis) ? delta : 0))) :
                                    JSON.stringify(field) === JSON.stringify(after[key]));
                            }) && JSON.stringify(from.groups) === JSON.stringify(to.groups),
                                'native stretch did not apply the snapped factor or changed Cube transforms or UVs');
                            verify(handle !== 'NX' || delta < 0, 'the negative handle did not reverse the stretch direction');
                        } else {
                            verify(from.cubes.every(([f, e, o, r], i) =>
                                allNear(f, to.cubes[i][0]) && allNear(e, to.cubes[i][1], delta) &&
                                allNear(o, to.cubes[i][2]) && allNear(r, to.cubes[i][3])) &&
                                JSON.stringify(from.groups) === JSON.stringify(to.groups), 'native resize did not update every positive X face');
                        }
                        const drift = mask(during, settled);
                        verify(drift.changed / drift.visible < 0.02, 'preview silhouette drifted on commit ' + JSON.stringify(drift));
                        if (textured) {
                            let different = 0;
                            for (let i = 0; i < during.length; i += 4) {
                                if (during[i] !== settled[i] || during[i+1] !== settled[i+1] ||
                                    during[i+2] !== settled[i+2] || during[i+3] !== settled[i+3]) different++;
                            }
                            verify(different < drift.visible * .02, 'textured preview changed color on commit ' + different);
                        }
                        Undo.undo();
                        TickUpdates.Run();
                        draw();
                        verify(Undo.index === index && snapshot() === initial, 'Undo did not restore the transformation');
                        assertNativeMeshes('undo');
                        Undo.redo();
                        TickUpdates.Run();
                        draw();
                        verify(Undo.index === index + 1 && snapshot() === value, 'Redo did not restore the committed transformation');
                        assertNativeMeshes('redo');
                        Undo.undo();
                        TickUpdates.Run();
                        draw();
                    }
                    return {delta, updateMs: +rapidMs.toFixed(2), ...timings, releaseEvents, releaseStats, checkedFaces, changedPixels: shift.changed,
                        commitDrift: cancel ? 0 : mask(during, settled).changed};
                };
                const cancelled = drag(true, 71);
                if (scenario === 'autouv_resize') return {tool: scenario, cancelled};
                if (scenario === 'move') {
                    // Crop the view between the two clusters. A translation
                    // brings previously excluded Cubes across the left edge.
                    const position = camera.position.clone();
                    try {
                        camera.position.set(0, 10, 10 / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect));
                        preview.controls.update();
                        Transformer.update();
                        drag(false, 72, false, true);
                    } finally {
                        camera.position.copy(position);
                        preview.controls.update();
                        Transformer.update();
                    }
                    verify(t.select(), 'could not restore the selection after the cropped translation');
                }
                const committed = drag(false, 73);
                let changedSelection;
                if (scenario === 'move') {
                    verify(t.select(), 'could not restore the selection before listener test');
                    changedSelection = drag(false, 75, true);
                }
                if (oldParents) {
                    bone.rotation.replace([0, 0, 0]);
                    for (let i = 0; i < cubes.length; i++) {
                        const c = cubes[i], p = oldParents[i];
                        if (c.parent !== p) c.addTo(p);
                        if (localCube) c.rotation.replace([0, 0, 0]);
                        native[i][2] = p.mesh;
                    }
                } else if (localRig) {
                    for (const root of roots) root.rotation.replace([0, 0, 0]);
                }
                if (cubeSpace || localRig) {
                    BarItems.transform_space.set('global');
                    BarItems.rotation_space.set('global');
                    Canvas.updateAll();
                    window.__mcmo_api.invalidate();
                    verify(t.select(), 'could not restore the rig and selection');
                }
                if (textured && (tool === 'stretch' || tool === 'resize')) {
                    for (const cube of cubes) {
                        cube.stretch.replace([1, 1, 1]);
                        cube.inflate = 0;
                    }
                    Canvas.updateAll();
                    window.__mcmo_api.invalidate();
                }
                verify(t.gl.getError() === 0, 'WebGL reported an error after transformations');
                return {tool: scenario, cancelled, committed, changedSelection};
            }, tool);
            cases.push(row);
        }

        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'bulk transform restoration');
        const restored = await run(() => {
            const {preview, renderer, css, module, methods, original, intact} = mcmoBulkTransformTest;
            return renderer.render === original.render && css?.render === original.css && preview.raycast === original.raycast &&
                Canvas.outlineObjects === original.outline && Cube.prototype.resize === original.resize &&
                CubeFace.prototype.getUndoCopy === original.faceCopy &&
                Object.hasOwn(CubeFace.prototype, 'getUndoCopy') === original.ownFaceCopy &&
                Mesh.hasSelected === original.hasMesh && TickUpdates.Run === original.tick &&
                window.updateSelection === original.selection && methods.every((k, i) => module[k] === original.handlers[i]) &&
                !Transformer.dragging && intact() && window.__mcmo_api.getStats().bufferPages === 0;
        });
        assert.ok(restored, 'Model restoration left transformed preview hooks or buffers active');
        return {cubes: fixture.cubes, cases, restored};
    } finally {
        await run(async () => {
            const t = window.mcmoBulkTransformTest;
            if (!t) return;
            const {preview, project, previous, previousProject, saved, press} = t;
            try {
                if (press && (Transformer.dragging || Transformer.was_clicked)) {
                    document.dispatchEvent(new PointerEvent('pointercancel', {...press, button: -1}));
                    if (Transformer.dragging || Transformer.was_clicked) {
                        Transformer.cancelMovement(new MouseEvent('mouseup', {button: 0}), false);
                    }
                }
                if (Project === project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            } finally {
                Canvas.show_gizmos = saved.gizmos;
                settings.origin_size.value = saved.origin;
                saved.format.stretch_cubes = saved.stretchCubes;
                saved.settings.forEach(([key, value]) => { settings[key].value = value; });
                BarItems.transform_space.set(saved.moveSpace);
                BarItems.rotation_space.set(saved.rotateSpace);
                BarItems.transform_pivot_space.set(saved.pivotSpace);
                previous.fullscreen();
                previous.occupyTransformer();
                preview.delete();
                await project.close(true);
                previousProject?.select?.();
                delete window.mcmoBulkTransformTest;
            }
        });
    }
}
