import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export async function runGeckoSmoke(evaluate, until, file) {
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const metadata = await run(async content => {
        if (content) {
            const model = autoParseJSON(content);
            model.meta.backup = true;
            Codecs.project.load(model, {path: 'backup.bbmodel', no_file: true});
            await Promise.all(Texture.all.map(t => t.img.decode()));
            if (Format !== Formats.geckolib_model) Formats.geckolib_model.convertTo();
        } else {
            newProject(Formats.geckolib_model);
            const tex = new Texture({name: 'gecko.png'}).add(false);
            tex.ctx.fillStyle = '#197ece';
            tex.ctx.fillRect(0, 0, 16, 16);
            tex.fromDataURL(tex.canvas.toDataURL());
            await tex.img.decode();
            const parent = new Group({name: 'root'}).init();
            for (let i = 0; i < 16; i++) {
                const bone = new Group({name: 'bone' + i, origin: [i - 8, 0, 0]}).addTo(parent).init();
                for (let j = 0; j < 16; j++) {
                    const from = [i - 8, j, 0];
                    new Cube({from, to: from.map(x => x + .92), origin: from}).addTo(bone).init();
                    if (i === 7 && j === 7) new Locator({position: [.46, 8.46, 1.5]}).addTo(bone).init();
                }
            }
        }
        const preview = new Preview({id: 'mcmo_gecko', antialias: false});
        preview.fullscreen();
        preview.occupyTransformer();
        preview.setProjectionMode(false);
        Canvas.updateAll();
        TickUpdates.Run();
        await Vue.nextTick();
        const cubes = Cube.all, locators = Locator.all;
        const box = new THREE.Box3();
        Canvas.scene.updateMatrixWorld(true);
        for (const c of cubes) {
            const g = c.mesh.geometry;
            g.computeBoundingBox();
            box.union(g.boundingBox.clone().applyMatrix4(c.mesh.matrixWorld));
        }
        const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
        const renderer = preview.renderer, native = renderer.render, gl = renderer.getContext();
        function view(x, y, z) {
            preview.controls.target.copy(center);
            preview.camera.position.set(x, y, z).normalize().multiplyScalar(size * 1.35).add(center);
            preview.controls.update();
            renderer.setPixelRatio(1);
            renderer.setSize(384, 256, false);
            preview.camera.aspect = 1.5;
            preview.camera.updateProjectionMatrix();
        }
        function pixels() {
            const buffer = new Uint8Array(384 * 256 * 4);
            gl.readPixels(0, 0, 384, 256, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
            return new Uint32Array(buffer.buffer);
        }
        const compare = name => {
            renderer.render(Canvas.scene, preview.camera);
            const {usingBuffers, activeCubes, nativeLocators, bulkActive, batches, renderFallback, edits,
                merged, selectionCubes, nativeCubes, bulkUploads} = window.__mcmo_api.getStats();
            const calls = renderer.info.render.calls, actual = pixels();
            native.call(renderer, Canvas.scene, preview.camera);
            const expected = pixels();
            return {name, usingBuffers, activeCubes, nativeLocators, bulkActive, batches, renderFallback,
                builds: edits.builds, merged, selectionCubes, nativeCubes, bulkUploads, calls, nativeCalls: renderer.info.render.calls,
                diff: actual.reduce((n, p, i) => n + (p !== expected[i]), 0), error: gl.getError()};
        };
        view(0, 0, 1);
        window.geckoTest = {view, compare, preview, cubes, locators, renderer, native, gl, center,
            move: preview.mousemove, raycast: preview.raycast, parents: Project.elements.map(e => [e.mesh,e.mesh.parent])};
        return {format: Format.id, count: cubes.length, groups: Group.all.length, locators: locators.length,
            textures: Texture.all.length, animations: Animation.all.length};
    }, file ? readFileSync(file, 'utf8') : null);
    console.log('Gecko project', JSON.stringify(metadata));
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'Gecko optimize');
    const timings = await run(() => {
        const {preview, view, renderer, gl, center} = geckoTest;
        const stats = () => window.__mcmo_api.getStats();
        const median = a => +a.sort((a,b) => a-b)[a.length>>1].toFixed(3);
        const times = fn => {
            const v = [];
            const n = 4;
            for (let sample = 0; sample < 7; sample++) {
                const start = performance.now();
                for (let i = 0; i < n; i++) fn();
                v.push((performance.now() - start) / n);
            }
            return median(v);
        };
        const frame = () => {preview.render(); Blockbench.dispatchEvent('render_frame',{});};
        const rotate = () => {
            preview.camera.position.sub(center).applyAxisAngle(axis, .008).add(center);
            preview.controls.update();
            frame();
        };
        const axis = new THREE.Vector3(0,1,0);
        view(.6,.5,1);
        for (let i = 0; i < 8; i++) rotate();
        frame();
        const start = stats(), still = times(frame), mid = stats(), orbit = times(rotate), end = stats();
        // Inspect one extra pair outside the timing loop. Count actual Float32
        // uploads, not just the number of times a texture was marked dirty.
        const original = gl.texImage2D, own = Object.hasOwn(gl, 'texImage2D');
        const bytes = [0,0];
        let phase = 0;
        gl.texImage2D = function(...args) {
            if (args[8] instanceof Float32Array) bytes[phase] += args[8].byteLength;
            return original.apply(this, args);
        };
        try { frame(); phase = 1; rotate(); } finally {
            if (own) gl.texImage2D = original;
            else delete gl.texImage2D;
        }
        return {still,orbit,draws:renderer.info.render.calls, bytes,
            stillViews:mid.bulkViewUpdates - start.bulkViewUpdates, orbitViews:end.bulkViewUpdates - mid.bulkViewUpdates,
            modelUpdates:end.bulkUploads - start.bulkUploads, builds:end.edits.builds - start.edits.builds};
    });
    console.log('Gecko timing', JSON.stringify(timings));
    const result = await run(() => {
        const {compare, view, preview} = geckoTest;
        const rows = [];
        for (const [name,x,y,z] of [['front',0,0,1],['orbit',.6,.5,1],['back',0,0,-1],['oblique',-.734, .127, .64]]) {
            view(x,y,z);
            rows.push(compare(name),compare(name+' static'));
        }
        preview.setProjectionMode(true, true);
        view(.6,.5,1);
        rows.push(compare('ortho'));
        preview.setProjectionMode(false);
        view(0,0,1);
        preview.mousemove(new MouseEvent('mousemove',{clientX:-100,clientY:-100}));
        const {hover} = window.__mcmo_api.getStats();
        return {rows,hover};
    });
    console.log('Gecko compare', JSON.stringify(result.rows.map(r=>[r.name,r.calls,r.nativeCalls,r.diff])),result.hover.path);
    assert.equal(metadata.format, 'geckolib_model');
    for (const row of result.rows) {
        assert.ok(row.usingBuffers && row.bulkActive && row.activeCubes === metadata.count && row.nativeLocators === metadata.locators &&
            row.diff === 0 && row.calls < row.nativeCalls && !row.error && row.batches > 0, JSON.stringify(row));
    }
    assert.equal(result.hover.path, 'bvh');
    assert.equal(timings.builds, 0);
    assert.equal(timings.modelUpdates, 0);
    assert.equal(timings.stillViews, 0);
    assert.equal(timings.orbitViews, 28);
    assert.deepEqual(timings.bytes, [0,Math.ceil(metadata.count / 64) * 64 * 48]);
    if (!file) {
        const animation = await run(async () => {
            const {preview, view, compare, locators: [locator], gl} = geckoTest;
            const bone = locator.parent;
            Modes.options.animate.select();
            const clip = new Animation({name: 'mcmo_gecko_animation_smoke', length: 2, loop: 'hold'}).add(true);
            clip.select();
            const animator = clip.getBoneAnimator(bone).addToTimeline();
            animator.addKeyframe({channel: 'rotation', time: 0, interpolation: 'linear',
                data_points: [{x: 0, y: 0, z: 0}]});
            animator.addKeyframe({channel: 'rotation', time: 1, interpolation: 'linear',
                data_points: [{x: 23, y: 17, z: 9}]});
            TickUpdates.Run();
            await Vue.nextTick();
            view(.6, .5, 1);
            Timeline.setTime(0);
            Animator.preview();
            TickUpdates.Run();
            const still = compare('gecko animation still');
            const old = locator.mesh.sprite.matrixWorld.clone();
            Timeline.setTime(.75);
            Animator.preview();
            TickUpdates.Run();
            const uploads = [], original = gl.texImage2D;
            let moved;
            gl.texImage2D = function(...args) {
                if (args[8] instanceof Float32Array) uploads.push(args[8].byteLength);
                return original.apply(this, args);
            };
            try { moved = compare('gecko animation moved'); }
            finally { delete gl.texImage2D; }
            const follows = !old.equals(locator.mesh.sprite.matrixWorld);
            preview.mousemove(new MouseEvent('mousemove', {clientX: -100, clientY: -100}));
            const hover = window.__mcmo_api.getStats().hover;
            bone.select();
            TickUpdates.Run();
            const selected = compare('gecko animation selected');
            Timeline.setTime(.4);
            Animator.preview();
            TickUpdates.Run();
            const scrub = compare('gecko selected scrub');
            view(-.3, .2, 1);
            const orbit = compare('gecko selected orbit');
            unselectAllElements();
            TickUpdates.Run();
            Timeline.setTime(0);
            Animator.preview();
            Timeline.start();
            return {rows: [still, moved, selected, scrub, orbit], follows, hover: hover.path, uploads};
        });
        await until(() => evaluate('Timeline.playing && Timeline.time >= .1'), 'Gecko animation playback');
        animation.rows.push(await run(async () => {
            const row = geckoTest.compare('gecko playback');
            Timeline.pause();
            Modes.options.edit.select();
            TickUpdates.Run();
            await Vue.nextTick();
            return row;
        }));
        console.log('Gecko animation', JSON.stringify(animation));
        for (const row of animation.rows) {
            assert.ok(row.usingBuffers && row.bulkActive && row.diff === 0 && !row.error && row.calls < row.nativeCalls &&
                row.nativeCubes === 0 && row.nativeLocators === 1 && row.merged?.cubes === metadata.count &&
                row.merged.bodyBuilds === animation.rows[0].merged.bodyBuilds && row.builds === animation.rows[0].builds,
                JSON.stringify(row));
        }
        assert.ok(animation.follows && animation.rows[2].selectionCubes > 0 && animation.rows[3].selectionCubes > 0);
        assert.equal(animation.hover, 'animation');
        assert.deepEqual(animation.uploads.sort((a,b) => a - b), [metadata.count * 48, metadata.count * 64]);
        const cases = await run(() => {
            const {compare, view, preview, cubes, locators: [locator], raycast} = geckoTest;
            const rows = [], hits = [];
            const pick = name => {
                const sprite = locator.mesh.sprite;
                const p = new THREE.Vector3().setFromMatrixPosition(sprite.matrixWorld).project(preview.camera);
                const rect = preview.canvas.getBoundingClientRect();
                const event = new MouseEvent('mousemove', {clientX:rect.left + (p.x + 1) * preview.width / 2,
                    clientY:rect.top + (1 - p.y) * preview.height / 2});
                const hit = raycast.call(preview, event)?.element;
                preview.mousemove(event);
                const {hover} = window.__mcmo_api.getStats();
                const match = cubes.every(c => !!c.mesh.geometry.attributes.highlight.array[0] === !!(c.selected || c === hit));
                hits.push({name,type:hit?.type,path:hover.path,match});
            };
            function check(name, hover = false) {
                TickUpdates.Run();
                rows.push(compare(name));
                if (hover) pick(name);
            }
            check('in front',true);
            locator.locked = true;
            check('locked',true);
            locator.locked = false;
            locator.visibility = false;
            locator.preview_controller.updateVisibility(locator);
            check('hidden',true);
            locator.visibility = true;
            locator.preview_controller.updateVisibility(locator);
            view(0,0,-1);
            check('behind',true);
            view(0,0,1);
            locator.select();
            check('selected');
            unselectAllElements();
            locator.position[0] += 2;
            locator.preview_controller.updateTransform(locator);
            check('moved',true);
            locator.parent.rotation[1] = 19;
            locator.parent.preview_controller.updateTransform(locator.parent);
            view(.5,.3,1);
            check('bone');
            cubes[0].select();
            check('selected cube');
            view(-.3,.5,1);
            check('orbit with selection');
            unselectAllElements();
            const second = new Locator({position: [-3, 8, 2]}).addTo(locator.parent).init();
            const third = new Locator({position: [2, 6, -2]}).addTo(locator.parent).init();
            check('multiple');
            const texture = Texture.all[0];
            texture.ctx.clearRect(0,0,16,16);
            texture.ctx.fillStyle = 'rgba(0,125,180,.55)';
            texture.ctx.fillRect(0,0,16,16);
            texture.getMaterial().uniforms.map.value.needsUpdate = true;
            check('translucent');
            second.position.replace(third.position);
            second.preview_controller.updateTransform(second);
            check('tied sprites');
            const sprite = locator.mesh.sprite, before = sprite.onBeforeRender;
            sprite.onBeforeRender = () => {};
            check('custom locator');
            sprite.onBeforeRender = before;
            const custom = new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,opacity:.4}));
            Canvas.scene.add(custom);
            check('custom');
            Canvas.scene.remove(custom);
            custom.material.dispose();
            check('recovered');
            BarItems.view_mode.set('solid');
            BarItems.view_mode.onChange();
            check('solid');
            locator.position[1] += 2;
            locator.preview_controller.updateTransform(locator);
            check('solid moved');
            BarItems.view_mode.set('textured');
            BarItems.view_mode.onChange();
            check('textured again');
            return {rows,hits};
        });
        console.log('Gecko locators', JSON.stringify(cases.hits),JSON.stringify(cases.rows.map(r=>[r.name,r.calls,r.diff,r.bulkActive])));
        for (const row of cases.rows) {
            const fallback = row.name.startsWith('custom');
            const bulk = !fallback && !row.name.startsWith('solid');
            assert.ok(!row.error && row.diff === 0 && row.usingBuffers === !fallback && row.bulkActive === bulk &&
                (fallback ? !!row.renderFallback : !row.renderFallback),JSON.stringify(row));
        }
        assert.deepEqual(cases.hits.map(h=>h.type),['locator','cube','cube','cube','locator']);
        assert.ok(cases.hits.every(h=>h.match && h.path === 'bvh'));
    }
    await evaluate('BarItems.mcmo_restore_model.click()');
    await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore Gecko');
    assert.ok(await run(() => {
        const {preview, renderer, native, parents, move, raycast} = geckoTest;
        delete window.geckoTest;
        return renderer.render === native && preview.raycast === raycast && preview.mousemove === move &&
            parents.every(([mesh,parent]) => mesh.parent === parent && parent.children.includes(mesh));
    }));
}
