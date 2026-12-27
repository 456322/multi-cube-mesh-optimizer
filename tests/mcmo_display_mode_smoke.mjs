import assert from 'node:assert/strict';

export async function runDisplayModeSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    const restore = async label => {
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), label);
    };
    try {
        await run(() => {
            const test = window.mcmoDisplayTest = {
                previousProject: Project, previousPreview: Preview.selected,
                antialias: settings.antialiasing.value, gizmos: Canvas.show_gizmos
            };
            const form = () => {
                BarItems.mcmo_settings.click();
                return Dialog.open;
            };
            const dialog = form();
            test.settings = dialog.getFormResult();
            dialog.hide();
            test.configure = values => {
                const dialog = form();
                dialog.setFormValues(values);
                dialog.confirm();
            };
            test.configure({adaptive_render: true, frustum_culling: true, group_batches: true});
            settings.antialiasing.value = false;
            newProject(Formats.java_block);
            test.java = Project;
            test.main = Preview.selected;
            test.nativeEdit = test.main.renderer.render;
            const texture = new Texture({name: 'mcmo-display-cutout.png'}).add(false);
            texture.width = texture.height = 16;
            texture.internal = true;
            texture.ctx.fillStyle = '#8fc551';
            texture.ctx.fillRect(0, 0, 16, 16);
            texture.ctx.fillStyle = '#355466';
            texture.ctx.fillRect(4, 4, 7, 7);
            texture.ctx.clearRect(0, 0, 3, 3);
            texture.getMaterial().uniforms.map.value.needsUpdate = true;
            for (let i = 0; i < 64; i++) {
                const from = [4.125 + (i % 8) * 1.05, 5.25 + (i >> 3 & 3) * 1.45, 6.5 + (i >> 5) * 2.375];
                const cube = new Cube({from, to: from.map(n => n + .825), origin: [0, 0, 0], box_uv: false, color: 0}).init();
                for (const face of Object.values(cube.faces)) {
                    face.texture = texture.uuid;
                    face.uv = [0, 0, 16, 16];
                }
            }
            Canvas.updateAll();
            Modes.options.display.select();
            DisplayMode.load('thirdperson_righthand');
            displayReferenceObjects.refmodels.player.load(0);
            TickUpdates.Run();
            const preview = test.display = Preview.selected;
            test.nativeDisplay = preview.renderer.render;
            test.nativeCSS = preview.css_renderer?.render;
            test.area = Project.model_3d.parent.parent;
            test.base = Project.model_3d.parent;
            test.checker = function(preview, original) {
                const renderer = preview.renderer, gl = renderer.getContext();
                let previous;
                const pixels = () => {
                    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                    if (w !== 384 || h !== 256) throw new Error('Unexpected display smoke viewport size');
                    const data = new Uint8Array(w * h * 4);
                    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
                    return new Uint32Array(data.buffer);
                };
                const difference = (a, b) => a.reduce((n, p, i) => n + Number(p !== b[i]), 0);
                return name => {
                    // 4.12 applies a slot's new target on the next controls
                    // update. A hidden window can reach readback before RAF.
                    preview.controls.update();
                    renderer.setPixelRatio(1);
                    renderer.setSize(384, 256, false);
                    const camera = preview.camera;
                    if (camera.isPerspectiveCamera) camera.aspect = 1.5;
                    camera.updateProjectionMatrix();
                    renderer.render(Canvas.scene, camera);
                    const {calls, triangles} = renderer.info.render;
                    const {usingBuffers, cachedCubes, culling, edits, merged} = window.__mcmo_api.getStats();
                    const actual = pixels();
                    // The native draw follows the readback so it cannot fix
                    // stale world transforms in the draw being verified.
                    original.call(renderer, Canvas.scene, camera);
                    const result = {name, mode: Mode.selected.id, calls, triangles, usingBuffers, cachedCubes,
                        nativeCalls: renderer.info.render.calls, different: difference(actual, pixels()),
                        changed: previous ? difference(actual, previous) : 0,
                        culled: culling?.culledSlots, cullPasses: culling?.passes, builds: edits?.builds,
                        merged: merged && {...merged}};
                    previous = actual;
                    return result;
                };
            };
            test.captureTree = () => Cube.all.map(cube => [cube, cube.mesh, cube.mesh.parent, cube.mesh.material]);
            test.intact = tree => tree.every(([cube, mesh, parent, material]) =>
                cube.mesh === mesh && mesh.parent === parent && parent.children.includes(mesh) && mesh.material === material);
            test.javaTree = test.captureTree();
            test.javaCompare = test.checker(preview, test.nativeDisplay);
        });
        await until(() => evaluate(`(() => {
            const ref = displayReferenceObjects.active;
            const img = ref?.material?.map?.image;
            return ref?.id === 'player' && ref.model?.parent === Canvas.scene &&
                img?.complete && !!img.naturalWidth;
        })()`), 'Java display reference texture');
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'Java display optimization');
        const hands = await run(() => {
            const {base, javaCompare: compare} = mcmoDisplayTest;
            const ref = displayReferenceObjects.active;
            const hand = compare('third person with reference');
            const withReference = ref.id === 'player' && ref.model.parent === Canvas.scene;
            const slot = Project.display_settings.thirdperson_righthand;
            slot.rotation.splice(0, 3, 17, -29, 11);
            slot.translation.splice(0, 3, 2, -1, 3);
            slot.scale.splice(0, 3, .75, 1.25, .9);
            slot.mirror[0] = true;
            DisplayMode.updateDisplayBase(slot);
            const mirrored = compare('mirrored nonuniform hand transform');
            const negativeScale = base.scale.x < 0;
            DisplayMode.load('ground');
            Canvas.ground_animation = false;
            if (typeof ground_animation !== 'undefined') ground_animation = false;
            return {hand, mirrored, withReference, negativeScale};
        });
        await until(() => evaluate(`(() => {
            const ref = displayReferenceObjects.active;
            const img = ref?.material?.map?.image;
            return ref?.id === 'block' && (!img || (img.complete && !!img.naturalWidth));
        })()`), 'Java ground reference texture');
        const display = await run(() => {
            const {base, area, display: preview, javaCompare: compare, javaTree, intact} = mcmoDisplayTest;
            const ground = compare('ground');
            const camera = preview.camera.matrixWorld.clone();
            const x = area.position.x;
            area.position.x += 512;
            const outside = compare('ground moved out of view');
            area.position.x = x;
            const back = compare('ground moved back');
            return {cases: [ground, outside, back],
                cameraFixed: camera.equals(preview.camera.matrixWorld),
                intact: intact(javaTree) && Project.model_3d.parent === base && base.parent === area &&
                    area.parent === Canvas.scene && area.children.includes(base) && base.children.includes(Project.model_3d),
                error: preview.renderer.getContext().getError()};
        });
        const {hand, mirrored} = hands;
        const [ground, outside, back] = display.cases;
        display.cases.unshift(hand, mirrored);
        assert.ok(hands.withReference && hands.negativeScale && display.cameraFixed && display.intact, JSON.stringify({hands, display}));
        assert.equal(display.error, 0, 'Java display mode left a WebGL error');
        for (const row of display.cases) {
            const detail = JSON.stringify(row);
            assert.equal(row.mode, 'display', detail);
            assert.ok(row.usingBuffers && row.cachedCubes === 64, detail);
            assert.equal(row.different, 0, detail);
            if (row !== outside) assert.ok(row.calls < row.nativeCalls, detail);
            const {merged} = row;
            assert.ok(merged && merged.cubes === 64 && merged.meshes > 0 && merged.meshes < merged.cubes &&
                merged.bodyBuilds > 0, 'Java display must draw merged Cube surfaces ' + detail);
            assert.equal(merged.bodyBuilds, hand.merged.bodyBuilds, 'Java display rebuilt its merged geometry ' + detail);
        }
        assert.ok(mirrored.changed > 0 && mirrored.builds === hand.builds, JSON.stringify([hand, mirrored]));
        assert.ok(outside.changed > 0 && outside.culled > ground.culled && outside.triangles < ground.triangles &&
            outside.cullPasses > ground.cullPasses && back.cullPasses > outside.cullPasses &&
            back.culled === ground.culled && back.triangles === ground.triangles &&
            back.builds === ground.builds && outside.builds === ground.builds, JSON.stringify([ground, outside, back]));

        await run(() => {
            Modes.options.edit.select();
            BarItems.view_mode.set('solid');
            TickUpdates.Run();
        });
        await until(() => evaluate(`Mode.selected.id === 'edit' &&
            Project.model_3d.parent === Canvas.scene && window.__mcmo_api.getStats().usingBuffers`), 'return to Java edit');
        assert.equal(await evaluate('window.__mcmo_api.getStats().merged'), null,
            'Java editing still reports the merged display path');
        await run(() => { Modes.options.display.select(); TickUpdates.Run(); });
        await until(() => evaluate(`Mode.selected.id === 'display' &&
            Preview.selected.renderer.render !== mcmoDisplayTest.nativeDisplay &&
            window.__mcmo_api.getStats().usingBuffers`), 'return to Java display');
        assert.equal(await evaluate('window.__mcmo_api.getStats().merged?.cubes'), 64);
        await restore('restore Java display');
        const restored = await run(() => {
            const {display: preview, nativeDisplay, nativeCSS, base, area} = mcmoDisplayTest;
            const {bufferPages, merged} = window.__mcmo_api.getStats();
            return preview.renderer.render === nativeDisplay && preview.css_renderer?.render === nativeCSS &&
                Project.model_3d.parent === base && base.parent === area && area.parent === Canvas.scene &&
                bufferPages === 0 && merged === null;
        });
        assert.ok(restored, 'Restore must remove Java display wrappers and retain the native hierarchy');
        await run(async () => {
            Modes.options.edit.select();
            const test = mcmoDisplayTest;
            await test.java.close(true);
            test.java = null;
            newProject(Formats.skin);
            test.skin = Project;
            Modes.options.pose.select();
            const preview = test.pose = new Preview({id: 'mcmo_skin_pose_smoke', antialias: false});
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            Canvas.show_gizmos = false;
            const origin = [-4.125, 13.375, 0];
            const arm = new Group({name: 'Right Arm', origin}).init();
            arm.skin_original_origin = origin.slice();
            for (let i = 0; i < 36; i++) {
                const from = [origin[0] - 1.25 + (i % 3) * 1.125, 2.75 + Math.floor(i / 3) * .875, .125];
                new Cube({from, to: from.map(n => n + .625), origin, color: 0}).addTo(arm).init();
            }
            const pose = test.posePanel = Panels.skin_pose.inside_vue;
            pose.setPose('none');
            Canvas.updateAll();
            preview.controls.target.set(-3.5, 8.25, 0);
            preview.camera.position.set(14.5, 18.125, 32);
            preview.controls.update();
            TickUpdates.Run();
            test.poseTree = test.captureTree();
            test.nativePose = preview.renderer.render;
            test.poseCompare = test.checker(preview, test.nativePose);
            test.skinArm = arm;
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'skin pose optimization');
        const pose = await run(() => {
            const {poseCompare: compare, posePanel, skinArm, poseTree, intact} = mcmoDisplayTest;
            const before = compare('skin default pose');
            posePanel.setPose('walking');
            const walk = compare('skin walking pose');
            const angle = skinArm.rotation[0];
            posePanel.setPose('none');
            const after = compare('skin pose reset');
            return {cases: [before, walk, after], changedBone: angle !== 0 && skinArm.rotation[0] === 0,
                intact: intact(poseTree) && Project.model_3d.parent === Canvas.scene};
        });
        assert.ok(pose.changedBone && pose.intact, JSON.stringify(pose));
        for (const row of pose.cases) {
            const detail = JSON.stringify(row);
            assert.ok(row.mode === 'pose' && row.usingBuffers && row.cachedCubes === 36 && row.calls < row.nativeCalls, detail);
            assert.equal(row.different, 0, detail);
            assert.equal(row.builds, pose.cases[0].builds, detail);
            const {merged} = row;
            assert.ok(merged && merged.cubes === 36 && merged.meshes > 0 && merged.meshes < merged.cubes &&
                merged.bodyBuilds > 0, 'Skin pose must draw merged Cube surfaces ' + detail);
            assert.equal(merged.bodyBuilds, pose.cases[0].merged.bodyBuilds, 'Skin pose rebuilt its merged geometry ' + detail);
        }
        assert.ok(pose.cases[1].changed > 0 && pose.cases[2].changed > 0, JSON.stringify(pose));
        await restore('restore skin pose');
        const poseRestored = await run(() => {
            const {pose, nativePose} = mcmoDisplayTest;
            const {bufferPages, merged} = window.__mcmo_api.getStats();
            return pose.renderer.render === nativePose && Mode.selected.id === 'pose' &&
                bufferPages === 0 && merged === null;
        });
        assert.ok(poseRestored, 'Restore must remove skin pose wrappers');
        return {display, pose, restored, poseRestored};
    } finally {
        await run(async () => {
            const test = window.mcmoDisplayTest;
            if (!test) return;
            if (window.__mcmo_api?.isEnabled() && (Project === test.java || Project === test.skin)) {
                BarItems.mcmo_restore_model.click();
            }
            if (Modes.display && Project === test.java) Modes.options.edit.select();
            if (test.configure && test.settings) test.configure(test.settings);
            settings.antialiasing.value = test.antialias;
            Canvas.show_gizmos = test.gizmos;
            test.previousPreview?.fullscreen();
            test.previousPreview?.occupyTransformer();
            test.pose?.delete();
            await test.skin?.close(true);
            await test.java?.close(true);
            test.previousProject?.select?.();
            delete window.mcmoDisplayTest;
        });
    }
}
