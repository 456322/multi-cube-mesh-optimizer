import assert from 'node:assert/strict';

export async function runAnimateModeSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    try {
        await run(async () => {
            const previousProject = Project, previousPreview = Preview.selected;
            const saved = {
                gizmos: Canvas.show_gizmos,
                pivotSize: settings.origin_size.value,
                background: settings.background_rendering.value,
                speed: Timeline.playback_speed,
                range: Timeline.custom_range.slice()
            };
            newProject(Formats.free);
            const test = window.mcmoAnimateTest = {project: Project, previousProject, previousPreview, saved};
            const preview = test.preview = new Preview({id: 'mcmo_animate_smoke', antialias: false});
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            Canvas.show_gizmos = false;
            settings.background_rendering.value = true;
            Timeline.playback_speed = 100;
            Timeline.custom_range.replace([0, 0]);

            const root = new Group({name: 'Animation fixture root', origin: [0, 8, 0]}).init();
            const bones = [], cubes = [];
            for (let i = 0; i < 12; i++) {
                // The last bone travels from above the viewport to the last row.
                const y = 4 + Math.floor(i / 4) * 6 + (i === 11 ? 140 : 0);
                const origin = [(i % 4 - 1.5) * 6, y, 0];
                const bone = new Group({name: 'Animation bone ' + i, origin}).addTo(root).init();
                bones.push(bone);
                for (let j = 0; j < 6; j++) {
                    const from = [origin[0] + (j % 2) * 2 - 1.125, y + Math.floor(j / 2) * 1.5 - 1.75, i % 3 * .625];
                    // Selecting a Cube in Animate selects its group. Give the
                    // last Cube its own group to exercise a one-Cube selection.
                    const parent = i === 11 && j === 5 ?
                        new Group({name: 'Single Cube group', origin: origin.slice()}).addTo(bone).init() : bone;
                    cubes.push(new Cube({from, to: from.map(n => n + 1.125), origin: from, color: j % 3}).addTo(parent).init());
                }
            }
            Canvas.updateAll();
            Modes.options.animate.select();
            const clip = new Animation({name: 'mcmo_animation_smoke', length: 10, loop: 'hold'}).add(true);
            clip.select();
            function keyPair(bone, channel, first, last) {
                const animator = clip.getBoneAnimator(bone).addToTimeline();
                return [first, last].map(([x, y, z], time) =>
                    animator.addKeyframe({channel, time, interpolation: 'linear', data_points: [{x, y, z}]}));
            }
            const [startKey, rotationKey] = keyPair(bones[0], 'rotation', [0, 0, 0], [19, 37, 11]);
            keyPair(bones[0], 'scale', [1, 1, 1], [1.125, 1, 1.25]);
            keyPair(bones.at(-1), 'position', [0, 0, 0], [0, -140, 0]);
            preview.controls.target.set(.875, 12.625, 0);
            preview.camera.position.set(11.375, 24.125, 59.375);
            preview.camera.fov = 36;
            preview.controls.update();
            TickUpdates.Run();
            await Vue.nextTick();

            const renderer = preview.renderer, original = renderer.render, raycast = preview.raycast;
            const cssRender = preview.css_renderer?.render, gl = renderer.getContext();
            const timeline = Timeline.vue.$options, nativeTimelineRender = timeline.render;
            const hierarchy = cubes.map(cube => [cube, cube.mesh, cube.mesh.parent, cube.mesh.material, cube.mesh.outline]);
            const intact = () => preview.raycast === raycast && hierarchy.every(([cube, mesh, parent, material, outline]) =>
                cube.mesh === mesh && mesh.parent === parent && parent.children.includes(mesh) && mesh.material === material &&
                mesh.outline === outline && outline.parent === mesh && mesh.children.includes(outline));
            function form() {
                BarItems.mcmo_settings.click();
                return Dialog.open;
            }
            const dialog = form();
            test.settings = dialog.getFormResult();
            dialog.hide();
            const set = test.set = value => {
                const dialog = form();
                dialog.setFormValues(value);
                dialog.confirm();
            };
            set({adaptive_render: true, group_batches: true, frustum_culling: true, timeline_elements: true});
            const pixels = () => {
                const {drawingBufferWidth: w, drawingBufferHeight: h} = gl;
                if (w !== 384 || h !== 256) throw Error('Unexpected animation test viewport dimensions');
                const data = new Uint8Array(w * h * 4);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
                return new Uint32Array(data.buffer);
            };
            const difference = (a, b) => a.reduce((n, p, i) => n + Number(p !== b[i]), 0);
            let previous;
            function pointFor(cube) {
                cube.mesh.geometry.computeBoundingBox();
                const p = cube.mesh.geometry.boundingBox.getCenter(new THREE.Vector3())
                    .applyMatrix4(cube.mesh.matrixWorld).project(preview.camera);
                const rect = preview.canvas.getBoundingClientRect();
                return {clientX: rect.left + (p.x + 1) * preview.width / 2,
                    clientY: rect.top + (1 - p.y) * preview.height / 2};
            }
            function compare(name, pick) {
                renderer.setPixelRatio(1);
                renderer.setSize(384, 256, false);
                const camera = preview.camera;
                camera.aspect = 1.5;
                camera.updateProjectionMatrix();
                const frame = renderer.info.render.frame;
                renderer.render(Canvas.scene, camera);
                const draws = renderer.info.render.frame - frame, {calls, triangles} = renderer.info.render;
                const {usingBuffers, cachedCubes, activeCubes, nativeCubes, culling, edits, merged} = window.__mcmo_api.getStats();
                const actual = pixels();
                const picked = pick ? preview.raycast(pointFor(pick))?.element === pick : undefined;
                // Read back the optimized view before the stock draw can update native matrices.
                original.call(renderer, Canvas.scene, camera);
                const result = {name, mode: Mode.selected.id, draws, usingBuffers, cachedCubes, activeCubes, nativeCubes,
                    selected: Project.selected_elements.length, outlines: cubes.filter(c => c.mesh.outline.visible).length, calls, triangles,
                    nativeCalls: renderer.info.render.calls, different: difference(actual, pixels()),
                    changed: previous ? difference(actual, previous) : 0, picked, culled: culling?.culledSlots,
                    builds: edits?.builds, merged: merged && {...merged}, time: Timeline.time};
                previous = actual;
                return result;
            }
            function scrub(time) {
                Timeline.setTime(time);
                Animator.preview();
            }
            Object.assign(test, {renderer, original, cssRender, intact, timeline, nativeTimelineRender, scrub,
                compare, pointFor, rotationKey, startKey, cubes, root, gl});
            scrub(0);
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'animate mode optimization');
        const result = await run(async () => {
            const {compare, scrub, cubes, rotationKey, startKey, timeline, nativeTimelineRender, gl} = mcmoAnimateTest;
            // The earlier keyframe smoke scrolls a 60-second timeline to
            // its last page. Explicitly bring this fixture's first key into view.
            const body = Timeline.vue.$refs.timeline_body;
            $(body).stop(true, true);
            body.scrollLeft = 0;
            Timeline.vue.updateScroll();
            await Vue.nextTick();
            const timelineOptimized = timeline.render !== nativeTimelineRender &&
                !!timeline.components['mcmo-track'] && !!document.getElementById(startKey.uuid);
            const cases = [compare('start')];
            scrub(.5);
            cases.push(compare('scrub'));
            scrub(1);
            cases.push(compare('bone enters', cubes.at(-1)));
            rotationKey.set('y', 59);
            Animator.preview();
            cases.push(compare('keyframe edit'));
            scrub(0);
            cases.push(compare('bone leaves'));
            const test = mcmoAnimateTest;
            scrub(1);
            Canvas.show_gizmos = true;
            settings.origin_size.value = 10;
            // The source mesh stays in the native tree for raycasting, even
            // while only its outline and pivot need independent rendering.
            const cube = cubes.at(-1), preview = test.preview;
            test.renderer.render(Canvas.scene, preview.camera);
            const event = new PointerEvent('pointerdown', {...test.pointFor(cube), button: 0, buttons: 1, pointerType: 'mouse'});
            Object.defineProperties(event, {target: {value: preview.canvas}, which: {value: 1}});
            Transformer.hoverAxis = null;
            preview.click(event);
            delete preview.selection.click_target;
            TickUpdates.Run();
            const single = compare('select animated cube', cube);
            const pivot = Canvas.pivot_marker, pivotWorld = pivot.matrixWorld.clone();
            const singleGroup = Group.first_selected === cube.parent && Project.selected_elements[0] === cube &&
                pivot.parent === cube.parent.mesh;
            scrub(.96875);
            const selectedScrub = compare('scrub with selected cube', cube);
            const pivotMoved = pivot.parent === cube.parent.mesh && !pivotWorld.equals(pivot.matrixWorld);
            test.root.select();
            TickUpdates.Run();
            const group = compare('select all animation bones');
            scrub(.9375);
            const groupScrub = compare('scrub with all bones selected');
            const depth = Canvas.outlineMaterial.depthTest;
            let seeThrough, depthRestored;
            try {
                Canvas.outlineMaterial.depthTest = false;
                seeThrough = compare('see-through outlines');
                Canvas.outlineMaterial.depthTest = true;
                depthRestored = compare('restore depth with same selection');
            } finally {
                Canvas.outlineMaterial.depthTest = depth;
            }
            unselectAllElements();
            TickUpdates.Run();
            Canvas.show_gizmos = false;
            scrub(0);
            const deselected = compare('clear animation selection');
            test.playbackStart = test.renderer.info.render.frame;
            test.playbackTicks = 0;
            test.countPlaybackTick = () => { test.playbackTicks++; };
            Blockbench.on('render_frame', test.countPlaybackTick);
            Timeline.start();
            return {cases, selection: {single, selectedScrub, group, groupScrub, seeThrough, depthRestored,
                deselected, singleGroup, pivotMoved},
                timelineOptimized, antialias: gl.getContextAttributes().antialias};
        });
        await until(() => evaluate('Timeline.playing && Timeline.time >= .2'), 'native animation playback');
        const transition = await run(() => {
            const {compare, scrub, renderer, playbackStart, playbackTicks, countPlaybackTick, intact, gl} = mcmoAnimateTest;
            Blockbench.removeListener('render_frame', countPlaybackTick);
            mcmoAnimateTest.countPlaybackTick = null;
            const playbackDraws = renderer.info.render.frame - playbackStart;
            const playback = compare('playback');
            Timeline.pause();
            scrub(1);
            Modes.options.edit.select();
            TickUpdates.Run();
            const edit = compare('return to edit');
            Modes.options.animate.select();
            TickUpdates.Run();
            scrub(.5);
            return {playbackDraws, playbackTicks, playback, edit, animate: compare('return to animate'),
                intact: intact(), error: gl.getError()};
        });
        const {single, selectedScrub, group, groupScrub, deselected, singleGroup, pivotMoved} = result.selection;
        const selectedCases = [single, selectedScrub, group, groupScrub, result.selection.seeThrough,
            result.selection.depthRestored, deselected];
        const cases = [...result.cases, ...selectedCases, transition.playback, transition.edit, transition.animate];
        const [start, scrubbed, enters, edited, leaves] = cases;
        assert.equal(result.antialias, false, 'Animation pixels require a non-MSAA preview');
        assert.ok(result.timelineOptimized, 'Timeline keyframes must still display with timeline optimization active');
        assert.ok(transition.intact, 'Animation draw changed the native Cube hierarchy, material or picker');
        assert.equal(transition.error, 0, 'Animation draw left a WebGL error');
        const assertMerged = row => {
            const {merged} = row;
            assert.ok(merged && merged.cubes === 72 && merged.meshes > 0 && merged.meshes < merged.cubes,
                'Animation must draw merged Cube surfaces ' + JSON.stringify(row));
            assert.ok(merged.bodyBuilds > 0 && merged.outlineBuilds >= 0, JSON.stringify(row));
        };
        for (const row of cases) {
            const detail = JSON.stringify(row);
            assert.ok(row.usingBuffers && row.cachedCubes === 72 && row.calls < row.nativeCalls, detail);
            assert.equal(row.different, 0, detail);
            assert.equal(row.draws, 1, detail);
            if (row.mode === 'animate') assertMerged(row);
            if (row.mode === 'edit') assert.equal(row.merged, null, detail);
        }
        for (const row of [scrubbed, enters, edited, leaves, transition.playback]) {
            assert.ok(row.changed > 0, 'The animated pose did not change pixels ' + JSON.stringify(row));
            assert.equal(row.builds, start.builds, 'An animated pose rebuilt the Cube buffers ' + JSON.stringify(row));
        }
        for (const row of [...result.cases, ...selectedCases, transition.playback]) {
            assert.equal(row.merged.bodyBuilds, start.merged.bodyBuilds,
                'A pose or selection change rebuilt merged surfaces ' + JSON.stringify(row));
        }
        for (const row of selectedCases) {
            assert.equal(row.activeCubes, row.cachedCubes, JSON.stringify(row));
            assert.equal(row.nativeCubes, 0, JSON.stringify(row));
            assert.equal(row.builds, start.builds, JSON.stringify(row));
        }
        assert.ok(singleGroup && pivotMoved && single.picked && selectedScrub.picked &&
            single.selected === 1 && single.outlines === 1 && selectedScrub.outlines === 1 &&
            selectedScrub.changed > 0, JSON.stringify(result.selection));
        assert.ok(group.selected === 72 && group.outlines === 72 && group.calls - single.calls < group.selected / 2,
            JSON.stringify(result.selection));
        assert.ok(groupScrub.selected === group.selected && groupScrub.outlines === group.outlines && groupScrub.changed > 0,
            JSON.stringify(groupScrub));
        assert.equal(selectedScrub.merged.outlineBuilds, single.merged.outlineBuilds,
            'Moving one selected bone rebuilt its outline geometry');
        assert.equal(groupScrub.merged.outlineBuilds, group.merged.outlineBuilds,
            'Moving all selected bones rebuilt their outline geometry');
        assert.ok(deselected.selected === 0 && deselected.outlines === 0, JSON.stringify(deselected));
        assert.ok(start.culled > 0 && enters.culled < start.culled && enters.triangles > scrubbed.triangles,
            'Animated bounds did not admit a batch entering the view ' + JSON.stringify([start, enters]));
        assert.equal(leaves.culled, start.culled, 'Moved batch did not leave the view again');
        assert.ok(enters.picked, 'Native picking missed the Cube in its animated pose');
        assert.ok(transition.playbackTicks > 0 && transition.playbackDraws >= transition.playbackTicks,
            'Native playback skipped WebGL draws ' + JSON.stringify([transition.playbackDraws, transition.playbackTicks]));
        assert.equal(transition.edit.mode, 'edit');
        assert.equal(transition.animate.mode, 'animate');

        // A stock motion trail is transparent at order zero. It must not
        // send the whole cutout model through native rendering. Overlapping
        // faces with different UVs also catch a reordered partial selection.
        const textured = await run(async () => {
            const {cubes, compare, root, scrub, preview} = mcmoAnimateTest;
            const texture = new Texture({name: 'motion.png'}).add(false);
            texture.ctx.fillStyle = '#197ece';
            texture.ctx.fillRect(0, 0, 16, 16);
            texture.ctx.fillStyle = '#ed611d';
            texture.ctx.fillRect(8, 0, 8, 16);
            texture.fromDataURL(texture.canvas.toDataURL());
            await texture.img.decode();
            const saved = cubes.map(c => Object.values(c.faces).map(f => [f.texture, f.uv.slice()]));
            const earlier = cubes[12], later = cubes[13], other = cubes[18];
            const otherFrom = other.from.slice(), otherTo = other.to.slice();
            const from = later.from.slice(), to = later.to.slice();
            function refresh(c) {
                c.preview_controller.updateGeometry(c);
                c.preview_controller.updateFaces(c);
                c.preview_controller.updateUV(c);
            }
            try {
                later.from.replace(earlier.from);
                later.to.replace(earlier.to);
                for (const c of cubes) {
                    for (const face of Object.values(c.faces)) {
                        face.texture = texture.uuid;
                        face.uv = c === later ? [9, 1, 12, 4] : [1, 1, 4, 4];
                    }
                    refresh(c);
                }
                scrub(1);
                (later.markAsSelected || later.selectLow).call(later);
                TickUpdates.Run();
                const single = compare('coincident cutout faces');
                root.select();
                TickUpdates.Run();
                const full = compare('textured bones with motion trail');
                scrub(.875);
                const regular = [single, full, compare('scrub textured bones')];
                // Same face and texture, different UVs, different Z pivots.
                // Three r129 orders cutouts by projected object origin.
                unselectAllElements();
                other.from.replace(earlier.from);
                other.to.replace(earlier.to);
                refresh(other);
                TickUpdates.Run();
                const crossing = [1, -1].map(side => {
                    preview.controls.target.set(0, 11, 0);
                    preview.camera.position.set(0, 11, side * 58);
                    preview.controls.update();
                    return compare('overlapping bones from ' + side);
                });
                return {regular, crossing};
            } finally {
                unselectAllElements();
                later.from.replace(from);
                later.to.replace(to);
                other.from.replace(otherFrom);
                other.to.replace(otherTo);
                cubes.forEach((c, i) => {
                    Object.values(c.faces).forEach((f, j) => { [f.texture, f.uv] = saved[i][j]; });
                    refresh(c);
                });
                TickUpdates.Run();
            }
        });
        for (const row of textured.regular) {
            assert.ok(row.usingBuffers && row.activeCubes === 72 && !row.nativeCubes &&
                row.calls < row.nativeCalls && !row.different, JSON.stringify(row));
            assertMerged(row);
            assert.equal(row.merged.bodyBuilds, textured.regular[0].merged.bodyBuilds,
                'Selecting or scrubbing textured bones rebuilt merged surfaces ' + JSON.stringify(row));
        }
        const [one, all, scrubbedTexture] = textured.regular;
        assert.equal(one.selected, 1);
        assert.equal(all.selected, 72);
        assert.equal(scrubbedTexture.builds, one.builds);
        assert.equal(scrubbedTexture.merged.outlineBuilds, all.merged.outlineBuilds);
        for (const row of textured.crossing) {
            assert.ok(row.usingBuffers && row.calls < row.nativeCalls && !row.different, JSON.stringify(row));
            assert.equal(row.merged.cubes, 69, 'Only the three overlapping faces need native sorting');
            assert.equal(row.nativeCubes, 3);
        }
        cases.push(...textured.regular, ...textured.crossing);

        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'animate mode restore');
        const restored = await run(() => {
            const {renderer, original, preview, cssRender, timeline, nativeTimelineRender, intact} = mcmoAnimateTest;
            const {bufferPages, merged} = window.__mcmo_api.getStats();
            return Modes.animate === true && renderer.render === original && preview.css_renderer?.render === cssRender &&
                timeline.render === nativeTimelineRender && !timeline.components['mcmo-track'] && intact() &&
                bufferPages === 0 && merged === null;
        });
        assert.ok(restored, 'Animation restore did not remove the render hooks or return the native timeline');
        return {cases, playbackDraws: transition.playbackDraws, playbackTicks: transition.playbackTicks,
            timelineOptimized: result.timelineOptimized, restored};
    } finally {
        await run(async () => {
            const test = window.mcmoAnimateTest;
            if (!test) return;
            const {project, previousProject, previousPreview, preview, saved, set, settings: oldSettings} = test;
            if (test.countPlaybackTick) Blockbench.removeListener('render_frame', test.countPlaybackTick);
            if (Project === project) {
                if (Modes.animate) Modes.options.edit.select();
                if (window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
                if (set && oldSettings) set(oldSettings);
            }
            Timeline.playback_speed = saved.speed;
            Timeline.custom_range.replace(saved.range);
            settings.background_rendering.value = saved.background;
            settings.origin_size.value = saved.pivotSize;
            Canvas.show_gizmos = saved.gizmos;
            previousPreview?.fullscreen();
            previousPreview?.occupyTransformer();
            preview?.delete();
            await project.close(true);
            previousProject?.select?.();
            delete window.mcmoAnimateTest;
        });
    }
}
