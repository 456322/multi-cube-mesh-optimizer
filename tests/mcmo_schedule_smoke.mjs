import assert from 'node:assert/strict';

export async function runScheduleSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    await run(() => {
        newProject(Formats.free);
        const preview = Preview.selected.fullscreen();
        preview.setProjectionMode(false);
        const group = new Group({name: 'Scheduler smoke', isOpen: false}).init();
        for (let i = 0; i < 125; i++) {
            const from = [i % 5 - 2, Math.floor(i / 5) % 5 - 2, Math.floor(i / 25) - 2];
            new Cube({from, to: from.map(n => n + .9), color: 0}).addTo(group).init();
        }
        Canvas.updateAll();
        TickUpdates.Run();
        const renderer = preview.renderer;
        function cssLayer(target) {
            if (!target?.css_renderer || !CSS.supports('selector(div:has(> div:only-child:empty))')) return null;
            const outer = target.css_renderer.domElement;
            const view = outer.firstElementChild;
            const camera = view?.firstElementChild;
            if (!camera || !outer.classList.contains('preview_css_renderer_canvas') ||
                camera.style.transformStyle !== 'preserve-3d') throw new Error('Unexpected CSS3D renderer structure');
            return {outer, view, camera};
        }
        function cssState(target) {
            const layer = cssLayer(target);
            if (!layer) return null;
            return JSON.stringify([getComputedStyle(layer.view).display, layer.view.getAttributeNames().sort(),
                layer.camera.getAttributeNames().sort()]);
        }
        const initial = {
            render: preview.render,
            webgl: renderer.render,
            css: preview.css_renderer?.render,
            cssLayer: cssState(preview),
            cssStylesheet: document.getElementById('mcmo_empty_css_camera'),
            tick: TickUpdates.Run,
            facing: WinterskyScene.updateFacingRotation,
            cameraListeners: (Blockbench.events.update_camera_position || []).slice(),
            background: settings.background_rendering.value,
            limit: settings.fps_limit.value
        };
        settings.background_rendering.value = true;
        settings.fps_limit.value = 144;
        const frame = () => renderer.info.render.frame;
        const stats = () => window.__mcmo_api.getStats();
        function afterTick(condition = () => true) {
            return new Promise((resolve, reject) => {
                function check() {
                    const count = frame();
                    if (condition(count)) {
                        clearTimeout(timer);
                        Blockbench.removeListener('render_frame', check);
                        resolve(count);
                    }
                }
                const timer = setTimeout(() => {
                    Blockbench.removeListener('render_frame', check);
                    reject(new Error('Timed out awaiting a matching preview tick'));
                }, 2500);
                Blockbench.on('render_frame', check);
            });
        }
        function afterSkip() {
            let previous = frame();
            return afterTick(count => {
                const skipped = count === previous;
                previous = count;
                return skipped;
            });
        }
        function toggle(value) {
            BarItems.mcmo_settings.click();
            const previous = Dialog.open.getFormResult().adaptive_render;
            Dialog.open.setFormValues({adaptive_render: value});
            Dialog.open.confirm();
            return previous;
        }
        window.mcmoScheduleTest = {preview, renderer, initial, frame, stats, afterTick, afterSkip, toggle, cssLayer, cssState};
    });

    try {
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'enable optimization');
        const initialMode = await run(async () => {
            const {stats, frame, afterTick, toggle} = mcmoScheduleTest;
            const start = await afterTick();
            for (let i = 0; i < 8; i++) await afterTick();
            const continuous = stats().scheduler === null && stats().usingBuffers && frame() - start >= 8;
            return {continuous, checked: toggle(true)};
        });
        assert.deepEqual(initialMode, {continuous: true, checked: false}, 'Static throttling must be opt-in');
        const waitForIdle = () => until(() =>
            evaluate('window.__mcmo_api.getStats().scheduler?.skipped > 0'), 'scheduler idle');
        await waitForIdle();
        const idle = await run(async () => {
            const {frame, stats} = mcmoScheduleTest;
            // Re-register FPS after the scheduler's own render_frame listener.
            for (const elapsed_fps of [false, true]) {
                BarItems.mcmo_settings.click();
                Dialog.open.setFormValues({elapsed_fps});
                Dialog.open.confirm();
            }
            const start = frame(), skipped = stats().scheduler.skipped, startTime = performance.now();
            let ticks = 0;
            const count = () => ticks++;
            Blockbench.on('render_frame', count);
            try {
                await new Promise(resolve => setTimeout(resolve, 1150));
            } finally {
                Blockbench.removeListener('render_frame', count);
            }
            const ms = performance.now() - startTime;
            const label = document.querySelector('#mcmo_fps_counter > canvas');
            if (!label || !/^[\d.]+ FPS$/.test(label.textContent) ||
                label.getAttribute('aria-label') !== label.textContent ||
                !label.getContext('2d').getImageData(0, 0, label.width, label.height).data.some((v, i) => i % 4 === 3 && v)) {
                throw new Error('The isolated FPS readout lost its pixels or accessible text');
            }
            return {
                draws: frame() - start,
                ticks,
                ms,
                skipped: stats().scheduler.skipped - skipped,
                fps: stats().frameRate?.fps
            };
        });
        assert.ok(idle.draws > 0 && idle.draws * 2 < idle.ticks && idle.skipped > 0, JSON.stringify(idle));
        assert.ok(idle.draws * 1000 / idle.ms <= 25, 'Redraws exceed the idle cadence ' + JSON.stringify(idle));
        assert.ok(idle.fps > 0 && idle.fps <= 25 && idle.fps < idle.ticks * 500 / idle.ms,
            'FPS must reflect submitted frames ' + JSON.stringify(idle));

        const interaction = await run(async () => {
            const {preview, renderer, frame, stats, afterTick, afterSkip} = mcmoScheduleTest;
            async function wake(label, mutate) {
                const before = await afterSkip();
                mutate();
                if (await afterTick() <= before) throw new Error(label + ' did not draw on the next native tick');
                return true;
            }
            const camera = await wake('camera position', () => preview.camera.position.x += 6);
            const projection = await wake('projection matrix', () => {
                preview.camera.fov += 7;
                preview.camera.updateProjectionMatrix();
            });
            const geometry = await wake('Cube geometry', () => {
                const cube = Project.elements[0];
                cube.from[0] -= 1;
                Cube.preview_controller.updateGeometry(cube);
            });
            const hover = await wake('Cube hover', () => {
                const ndc = new THREE.Vector3(.45, .45, .45).project(preview.camera);
                const rect = preview.canvas.getBoundingClientRect();
                const move = new MouseEvent('mousemove', {
                    clientX: rect.left + (ndc.x + 1) * preview.width / 2,
                    clientY: rect.top + (1 - ndc.y) * preview.height / 2,
                    bubbles: true
                });
                preview.mousemove(move);
                if (!Project.elements.some(cube => cube.mesh.geometry.attributes.highlight.array[0])) {
                    throw new Error('Synthetic hover missed the test model');
                }
            });
            const beforeTick = await afterSkip();
            TickUpdates.Run();
            preview.render();
            if (frame() <= beforeTick) throw new Error('Manual tick blocked an explicit draw');
            const playback = TextureAnimator.isPlaying;
            try {
                await afterSkip();
                TextureAnimator.isPlaying = true;
                for (let i = 0; i < 6; i++) {
                    const count = frame();
                    if (await afterTick() <= count) throw new Error('Skipped a texture animation frame');
                }
            } finally {
                TextureAnimator.isPlaying = playback;
            }
            let before = await afterSkip();
            preview.render();
            const explicitPreview = frame() > before;
            before = frame();
            renderer.render(Canvas.scene, preview.camera);
            const explicitRenderer = frame() > before;
            if (typeof Billboard === 'undefined') return {camera, projection, geometry, hover, explicitPreview, explicitRenderer};

            let events = 0;
            const extra = event => { if (event.preview === preview) events++; };
            const dispatch = () => {
                const before = events;
                Blockbench.dispatchEvent('update_camera_position', {preview});
                if (events !== before + 1) throw new Error('Extra camera listener missed or duplicated a notification');
            };
            const skips = () => stats().scheduler.billboardSkips;
            Blockbench.on('update_camera_position', extra);
            try {
                const count = skips();
                dispatch();
                const absent = skips() === count + 1;
                const billboard = new Billboard({name: 'Camera facing', facing_mode: 'lookat'}).init();
                let present;
                try {
                    const rotation = billboard.mesh.quaternion.clone(), before = skips();
                    preview.camera.position.x += 12;
                    dispatch();
                    present = skips() === before && rotation.angleTo(billboard.mesh.quaternion) > .001;
                } finally {
                    billboard.remove();
                }
                const beforeRemovalDispatch = skips();
                dispatch();
                return {camera, projection, geometry, hover, explicitPreview, explicitRenderer, absent, present,
                    removed: skips() === beforeRemovalDispatch + 1};
            } finally {
                Blockbench.removeListener('update_camera_position', extra);
            }
        });
        for (const [name, ok] of Object.entries(interaction)) assert.equal(ok, true, name);

        const split = await run(async () => {
            const {preview, afterTick, frame, stats, cssLayer} = mcmoScheduleTest;
            function testCSSLayer(other) {
                const main = cssLayer(preview);
                if (!main) return null;
                const split = cssLayer(other);
                const hidden = layer => getComputedStyle(layer.view).display === 'none';
                const check = (ok, label) => { if (!ok) throw new Error(label); };
                for (const layer of [main, split]) {
                    check(layer && !layer.camera.hasChildNodes() && hidden(layer) &&
                        getComputedStyle(layer.outer).display !== 'none', 'Only the empty CSS3D view should be hidden');
                }
                const sibling = document.createElement('div');
                const position = preview.camera.position.clone();
                main.view.append(sibling);
                try {
                    check(!hidden(main) && hidden(split), 'A sibling supplied by a plugin must keep only its own view visible');
                    preview.render();
                    const transform = main.camera.style.transform;
                    preview.camera.position.x += 3;
                    preview.render();
                    check(main.camera.style.transform !== transform, 'A custom CSS layer must still run the native draw');
                } finally {
                    sibling.remove();
                    preview.camera.position.copy(position);
                    preview.controls.update();
                }
                const parent = new THREE.Object3D();
                const fixture = new THREE.Object3D();
                const element = document.createElement('div');
                element.style.cssText = 'position:absolute;width:16px;height:16px';
                const copy = element.cloneNode();
                let before = 0, after = 0;
                Object.assign(fixture, {
                    isCSS3DObject: true, element, getCopyElement: () => copy,
                    onBeforeRender() { before++; },
                    onAfterRender() { after++; }
                });
                parent.add(fixture);
                Canvas.scene.add(parent);
                try {
                    preview.render();
                    check(element.parentNode === main.camera && !hidden(main) && element.getClientRects().length &&
                        before === 1 && after === 1, 'The first CSS3D draw must display the original and call its callbacks');
                    check(hidden(split), 'A CSS3D node in one view opened a different empty view');
                    other.render();
                    check(copy.parentNode === split.camera && !hidden(split) && copy.getClientRects().length &&
                        before === 2 && after === 2, 'The first split draw must display its own CSS3D copy');
                    const transform = main.camera.style.transform;
                    preview.camera.position.x += 5;
                    preview.render();
                    check(transform && main.camera.style.transform !== transform && element.parentNode === main.camera,
                        'The mounted CSS3D layer did not follow the camera');
                } finally {
                    parent.removeFromParent();
                    element.remove();
                    copy.remove();
                    preview.camera.position.copy(position);
                    preview.controls.update();
                }
                check(hidden(main) && hidden(split), 'Removing the last CSS3D nodes must hide both empty views');
                return true;
            }
            Preview.split_screen.previews[0] = preview;
            Preview.split_screen.setMode('double_horizontal');
            try {
                await afterTick(() => stats().views === 2);
                const other = Preview.all.find(p => p.canvas.isConnected && p !== preview);
                const second = () => other.renderer.info.render.frame;
                await new Promise(resolve => setTimeout(resolve, 350));
                let resting = 0;
                for (let i = 0; i < 12; i++) {
                    const a = frame(), b = second();
                    preview.camera.position.x += .1;
                    if (await afterTick() <= a) throw new Error('Missed a moving split preview');
                    if (second() === b) resting++;
                }
                const a = frame(), b = second();
                const cube = Project.elements[0];
                cube.to[1] += .2;
                Cube.preview_controller.updateGeometry(cube);
                await afterTick();
                const bothUpdated = frame() > a && second() > b;
                return {resting, bothUpdated, cssLayer: testCSSLayer(other)};
            } finally {
                Preview.split_screen.setMode('single');
            }
        });
        assert.ok(split.resting > 0 && split.bothUpdated, JSON.stringify(split));

        const disabled = await run(async () => {
            const {toggle, stats, frame, afterTick, cssLayer} = mcmoScheduleTest;
            toggle(false);
            if (typeof Billboard !== 'undefined') {
                const count = stats().camera.billboardSkips;
                Blockbench.dispatchEvent('update_camera_position', {preview: Preview.selected});
                if (stats().camera.billboardSkips !== count + 1) throw Error('Continuous render lost camera cache');
            }
            const start = frame();
            for (let i = 0; i < 8; i++) await afterTick();
            const result = stats().scheduler === null && stats().usingBuffers && frame() - start >= 8;
            // A fresh full-rate sample must update the pixels, accessible
            // name and readable value without replacing the canvas text node.
            const counter = document.getElementById('mcmo_fps_counter');
            const label = counter.querySelector('canvas');
            const readout = document.createTreeWalker(label, NodeFilter.SHOW_TEXT).nextNode();
            const title = counter.title;
            const mutations = [];
            const observer = new MutationObserver(changes => mutations.push(...changes));
            observer.observe(counter, {subtree: true, childList: true});
            try {
                await new Promise(resolve => setTimeout(resolve, 1100));
                if (mutations.length || !readout ||
                    readout.data !== label.getAttribute('aria-label') || readout.data !== counter.textContent) {
                    throw Error('Full-rate FPS update replaced or lost the readable value');
                }
                if (!counter.matches(':hover, :focus') && counter.title !== title) {
                    throw Error('Full-rate FPS changed the tooltip while idle');
                }
                counter.dispatchEvent(new PointerEvent('pointerenter'));
                const sample = stats().frameRate;
                if (!counter.title.includes(sample.frames + ' 个帧间隔共 ' + sample.elapsedMs.toFixed(1))) {
                    throw Error('FPS tooltip did not expose the latest sample on entry');
                }
            } finally {
                observer.disconnect();
            }
            const preview = Preview.selected;
            const layer = cssLayer(preview);
            if (layer && getComputedStyle(layer.view).display !== 'none') {
                throw new Error('Continuous rendering must still hide the empty CSS3D view');
            }
            if (layer) {
                const camera = preview.camera, position = camera.position.clone();
                const matrix = camera.matrixWorldInverse.clone();
                const startFrame = frame();
                const cssMutations = new MutationObserver(() => {});
                cssMutations.observe(layer.view, {attributes: true, subtree: true, attributeFilter: ['style']});
                try {
                    for (let i = 0; i < 16; i++) {
                        camera.position.copy(position);
                        camera.position.x += (i % 2 ? 1 : -1) * 1e-9;
                        preview.render();
                    }
                    if (camera.matrixWorldInverse.equals(matrix) || frame() - startFrame !== 16) {
                        throw new Error('The CSS test must perturb the camera and submit every WebGL draw');
                    }
                    if (cssMutations.takeRecords().length) throw new Error('The empty CSS3D view still writes camera styles');
                } finally {
                    cssMutations.disconnect();
                    camera.position.copy(position);
                    preview.controls.update();
                }
            }
            const detachedLayer = cssLayer(Preview.split_screen.previews[1]);
            if (detachedLayer && !detachedLayer.outer.isConnected && detachedLayer.camera.hasAttribute('data-mcmo-css-camera')) {
                throw new Error('Removed split preview kept its CSS3D marker');
            }
            toggle(true);
            return result;
        });
        assert.equal(disabled, true, 'Switching off scheduling should keep VBOs and draw every tick');
        await waitForIdle();
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore scheduler');
        const restored = await run(() => {
            const {preview, renderer, initial, stats, cssState} = mcmoScheduleTest;
            const events = Blockbench.events.update_camera_position || [];
            return stats().scheduler === null && preview.render === initial.render && renderer.render === initial.webgl &&
                preview.css_renderer?.render === initial.css && cssState(preview) === initial.cssLayer &&
                document.getElementById('mcmo_empty_css_camera') === initial.cssStylesheet &&
                TickUpdates.Run === initial.tick &&
                WinterskyScene.updateFacingRotation === initial.facing &&
                events.length === initial.cameraListeners.length &&
                events.every((fn, i) => fn === initial.cameraListeners[i]);
        });
        assert.equal(restored, true, 'Scheduler and original render functions should be restored');
        return {initialMode, idle, interaction, split, disabled, restored};
    } finally {
        await run(() => {
            const {initial} = mcmoScheduleTest;
            settings.background_rendering.value = initial.background;
            settings.fps_limit.value = initial.limit;
            mcmoScheduleTest.toggle(false);
            delete window.mcmoScheduleTest;
        });
    }
}
