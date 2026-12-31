import assert from 'node:assert/strict';

export async function runPaintUVOverlaySmoke(evaluate, until) {
    const baseline = await evaluate(`(async () => {
        newProject(Formats.free);
        const cubes = Array.from({length: 256}, (_, i) => {
            const x = i % 16, y = Math.floor(i / 16);
            return new Cube({name: 'paint_uv_' + i, from: [x, y, 0], to: [x + 1, y + 1, 1]}).init();
        });
        Canvas.updateAll();
        const uv = UVEditor.vue;
        uv.all_elements = cubes;
        uv.elements = cubes.slice(0, 40);
        uv.display_uv = 'all_elements';
        uv.texture = 0;
        uv.mode = 'paint';
        uv.uv_overlay = true;
        await Vue.nextTick();
        const frame = uv.$refs.frame;
        const result = {faces: frame.querySelectorAll('.cube_uv_face').length,
            canvasFaces: Number(frame.querySelector('.mcmo-uv-background')?.dataset.faces || 0),
            hasCanvas: !!frame.querySelector('.mcmo-uv-background')};
        uv.display_uv = 'selected_faces';
        await Vue.nextTick();
        result.filtered = frame.querySelectorAll('.cube_uv_face').length;
        uv.display_uv = 'all_elements';
        await Vue.nextTick();
        window.mcmoPaintUVSmoke = {project: Project, cubes, uv, result, originalRender: uv.$options.render};
        return result;
    })()`);
    assert.equal(baseline.faces, 1536, JSON.stringify(baseline));
    assert.equal(baseline.hasCanvas, false, JSON.stringify(baseline));
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled() && mcmoPaintUVSmoke.uv.$options.render !== mcmoPaintUVSmoke.originalRender'),
        'paint UV overlay optimization');
    const optimized = await evaluate(`(async () => {
        const {uv} = mcmoPaintUVSmoke;
        await Vue.nextTick();
        const frame = uv.$refs.frame;
        const overlay = {faces: frame.querySelectorAll('.cube_uv_face').length,
            canvasFaces: Number(frame.querySelector('.mcmo-uv-background')?.dataset.faces || 0),
            hasCanvas: !!frame.querySelector('.mcmo-uv-background'),
            textureWrapper: !!uv.$refs.texture_canvas_wrapper,
            toggle: !!document.getElementById('toggle_uv_overlay_anchor')};
        uv.uv_overlay = false;
        await Vue.nextTick();
        overlay.off = {faces: frame.querySelectorAll('.cube_uv_face').length,
            hasCanvas: !!frame.querySelector('.mcmo-uv-background')};
        // Toggle without any intervening camera/tool refresh. Vue applies
        // the frame's overlay_mode class after running the render function.
        uv.uv_overlay = true;
        await Vue.nextTick();
        await Vue.nextTick();
        const canvas = frame.querySelector('.mcmo-uv-background');
        const ctx = canvas?.getContext('2d');
        overlay.reopened = {width: ctx?.lineWidth, fill: ctx?.fillStyle,
            nativeWidth: parseFloat(getComputedStyle(frame).getPropertyValue('--uv-line-width'))};
        uv.texture = null;
        await Vue.nextTick();
        uv.texture = 0;
        await Vue.nextTick();
        await Vue.nextTick();
        overlay.remounted = Number(uv.$refs.frame.querySelector('.mcmo-uv-background')?.dataset.faces || 0);
        uv.display_uv = 'selected_faces';
        await Vue.nextTick();
        const selected = uv.$refs.frame;
        overlay.filtered = selected.querySelectorAll('.cube_uv_face').length +
            Number(selected.querySelector('.mcmo-uv-background')?.dataset.faces || 0);
        return overlay;
    })()`);
    try {
        assert.equal(optimized.faces, 240, JSON.stringify(optimized));
        assert.equal(optimized.canvasFaces, 1296, JSON.stringify(optimized));
        assert.ok(optimized.hasCanvas && optimized.textureWrapper && optimized.toggle, JSON.stringify(optimized));
        assert.deepEqual(optimized.off, {faces: 0, hasCanvas: false}, JSON.stringify(optimized));
        assert.equal(optimized.reopened.width, optimized.reopened.nativeWidth, JSON.stringify(optimized));
        assert.equal(optimized.reopened.fill, 'rgba(0, 0, 0, 0)', JSON.stringify(optimized));
        assert.equal(optimized.remounted, 1296, JSON.stringify(optimized));
        assert.equal(optimized.filtered, baseline.filtered, JSON.stringify(optimized));
    } finally {
        await evaluate(`(async () => {
            const {project, uv} = mcmoPaintUVSmoke;
            uv.uv_overlay = false;
            if (window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            await Vue.nextTick();
            await project.close(true);
            delete window.mcmoPaintUVSmoke;
        })()`);
    }
    return {baseline, optimized};
}

// Run inside the real desktop renderer. Keep the timings diagnostic, and
// assert component counts and behavior instead of machine-dependent timings.
export async function runVueSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    const native = await run(async () => {
        newProject(Formats.free);
        const dest = new Group({name: 'destination'}).init();
        const group = new Group({name: 'source'}).init();
        group.isOpen = true;
        const cubes = Array.from({length: 1000}, (_, i) =>
            new Cube({name: 'fixture_' + i, color: i % 2}).addTo(group).init());
        Canvas.updateAll();
        await Vue.nextTick();
        const panel = Outliner.vue, uv = UVEditor.vue;
        const tree = Vue.component('vue-tree-item');
        const list = document.getElementById('cubes_list');
        const row = node => document.getElementById(node.uuid)?.firstElementChild;
        const rows = () => panel.$children.find(c => c.node === group).$children.filter(c => c.node instanceof Cube);
        const initialRow = row(cubes[0]), input = initialRow.querySelector('input.cube_name');
        const initialHeight = list.scrollHeight;
        const originalIsolation = list.style.isolation;
        const uvRender = uv.$options.render, hooks = tree.options.beforeMount;
        const rowRender = rows()[0].$options.render;
        const originalIcon = Vue.component('dynamic-icon');
        async function measure() {
            const items = rows();
            const icons = items.reduce((n, row) => n + row.$children.length, 0);
            let checks = 0;
            const proto = Cube.prototype;
            const descriptor = Object.getOwnPropertyDescriptor(proto, 'isIconEnabled');
            const original = proto.isIconEnabled;
            proto.isIconEnabled = function(...args) {
                checks++;
                return original.apply(this, args);
            };
            try {
                const start = performance.now();
                for (const cube of cubes) cube.selected = true;
                await Vue.nextTick();
                const elapsed = performance.now() - start;
                const selected = list.querySelectorAll('.outliner_object.selected').length;
                const selectChecks = checks;
                for (const cube of cubes) cube.selected = false;
                await Vue.nextTick();
                return {icons, selectChecks, selected, cleared: !list.querySelector('.outliner_object.selected'),
                    ms: Math.round(elapsed * 10) / 10};
            } finally {
                if (descriptor) Object.defineProperty(proto, 'isIconEnabled', descriptor);
                else delete proto.isIconEnabled;
            }
        }
        async function measureUV() {
            const descriptor = Object.getOwnPropertyDescriptor(uv, 'mappable_elements');
            const snapshot = {all_elements: uv.all_elements, elements: uv.elements, display_uv: uv.display_uv,
                texture: uv.texture, mode: uv.mode, uv_overlay: uv.uv_overlay};
            let reads = 0;
            Object.defineProperty(uv, 'mappable_elements', {...descriptor, get() {
                reads++;
                return descriptor.get.call(this);
            }});
            try {
                uv.all_elements = cubes.slice(0, 100);
                uv.elements = cubes.slice(0, 40);
                uv.display_uv = 'all_elements';
                uv.mode = 'uv';
                uv.texture = 0;
                const flags = () => {
                    const faces = Array.from(uv.$el.querySelectorAll('.cube_uv_face'));
                    return [faces.length, faces.filter(f => !f.classList.contains('unselected')).length,
                        faces[0]?.classList.contains('unselected')];
                };
                await Vue.nextTick();
                reads = 0;
                uv.$forceUpdate();
                await Vue.nextTick();
                const sample = {reads, initial: flags()};
                uv.elements.splice(0, 1, cubes[51]);
                await Vue.nextTick();
                sample.swap = flags();
                cubes[51].locked = true;
                await Vue.nextTick();
                sample.locked = flags();
                cubes[51].locked = false;
                uv.display_uv = 'selected_elements';
                await Vue.nextTick();
                sample.selectedOnly = flags();

                uv.all_elements = cubes.slice(0, 256);
                uv.elements = cubes.slice(0, 40);
                uv.display_uv = 'all_elements';
                uv.mode = 'paint';
                uv.uv_overlay = true;
                uv.texture = 0;
                await Vue.nextTick();
                await Vue.nextTick();
                const paintFrame = uv.$refs.frame;
                const paintFaces = Array.from(paintFrame.querySelectorAll('.cube_uv_face'));
                const frameRect = paintFrame.getBoundingClientRect();
                const frameStyle = getComputedStyle(paintFrame);
                const borderLeft = parseFloat(frameStyle.borderLeftWidth) || 0;
                const borderTop = parseFloat(frameStyle.borderTopWidth) || 0;
                const rectangles = paintFaces.slice(40 * 6).map(face => {
                    const rect = face.getBoundingClientRect();
                    const style = getComputedStyle(face);
                    // Absolutely positioned UV rows use the frame's inner
                    // padding edge as their origin, while the DOM rect starts
                    // at the outer border box.
                    return [rect.left - frameRect.left - borderLeft, rect.top - frameRect.top - borderTop,
                        rect.width, rect.height,
                        style.borderTopColor, parseFloat(style.borderTopWidth)];
                });
                const overlayCanvas = paintFrame.querySelector('.mcmo-uv-background');
                function compareOverlayPixels(canvas, reference) {
                    if (!canvas || !reference?.length) return null;
                    const ref = document.createElement('canvas');
                    ref.width = canvas.width;
                    ref.height = canvas.height;
                    const context = ref.getContext('2d');
                    const x = parseFloat(canvas.style.left) || 0;
                    const y = parseFloat(canvas.style.top) || 0;
                    const width = parseFloat(canvas.style.width);
                    const height = parseFloat(canvas.style.height);
                    if (!(width > 0 && height > 0)) return null;
                    const sx = canvas.width / width, sy = canvas.height / height;
                    context.setTransform(sx, 0, 0, sy, -x * sx, -y * sy);
                    for (const [left, top, w, h, color, line] of reference) {
                        context.strokeStyle = color;
                        context.lineWidth = line;
                        context.strokeRect(left + line / 2, top + line / 2, w - line, h - line);
                    }
                    const actual = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
                    const expected = context.getImageData(0, 0, ref.width, ref.height).data;
                    let different = 0, painted = 0;
                    for (let i = 0; i < actual.length; i += 4) {
                        if (actual[i + 3] || actual[i] || actual[i + 1] || actual[i + 2]) painted++;
                        if (actual[i] !== expected[i] || actual[i + 1] !== expected[i + 1] ||
                            actual[i + 2] !== expected[i + 2] || actual[i + 3] !== expected[i + 3]) different++;
                    }
                    return {different, painted};
                }
                sample.paintOverlay = {faces: paintFaces.length,
                    canvasFaces: Number(overlayCanvas?.dataset.faces || 0), hasCanvas: !!overlayCanvas,
                    selectionOutline: !!paintFrame.querySelector('#uv_selection_outline'),
                    textureWrapper: !!uv.$refs.texture_canvas_wrapper,
                    overlayToggle: !!document.getElementById('toggle_uv_overlay_anchor'),
                    rectangles, pixels: compareOverlayPixels(overlayCanvas, window.vueProbe?.paintOverlayReference)};
                if (!window.vueProbe?.paintOverlayReference) window.vueProbePaintOverlayReference = rectangles;
                else sample.paintOverlay.pixels = compareOverlayPixels(overlayCanvas, window.vueProbe.paintOverlayReference);

                uv.uv_overlay = false;
                await Vue.nextTick();
                sample.paintOverlayOff = {faces: uv.$refs.frame.querySelectorAll('.cube_uv_face').length,
                    hasCanvas: !!uv.$refs.frame.querySelector('.mcmo-uv-background'),
                    selectionOutline: !!uv.$refs.frame.querySelector('#uv_selection_outline')};
                return sample;
            } finally {
                Object.defineProperty(uv, 'mappable_elements', descriptor);
                Object.assign(uv, snapshot);
                await Vue.nextTick();
            }
        }
        const result = {list: await measure(), uv: await measureUV()};
        // A third party may override a row method without using event listeners.
        const custom = rows().at(-1);
        if (custom.getOutlinerNodeClasses) {
            const original = custom.getOutlinerNodeClasses;
            custom.getOutlinerNodeClasses = node => original(node).concat('external_class');
            custom.$forceUpdate();
            await Vue.nextTick();
        }
        window.vueProbe = {dest, group, panel, uv, cubes, list, row, rows, initialRow, input, initialHeight,
            uvRender, hooks, tree, originalIcon, rowRender, measure, measureUV, custom, originalIsolation,
            paintOverlayReference: window.vueProbePaintOverlayReference};
        delete window.vueProbePaintOverlayReference;
        return result;
    });
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled() && vueProbe.rows()[0].mcmoRowSelected === false'),
        'mounted Vue rows');
    const optimized = await run(async () => {
        const {row, cubes, initialRow, input, initialHeight, list, custom, measure, measureUV} = vueProbe;
        return {list: await measure(), uv: await measureUV(), sameRow: row(cubes[0]) === initialRow,
            sameInput: initialRow.querySelector('input.cube_name') === input, height: list.scrollHeight === initialHeight,
            isolated: getComputedStyle(list).isolation === 'isolate',
            custom: !custom.getOutlinerNodeClasses || row(custom.node).classList.contains('external_class')};
    });
    for (const sample of [native, optimized]) {
        assert.equal(sample.list.selected, 1000);
        assert.equal(sample.list.cleared, true);
        assert.deepEqual(sample.uv.initial, [600, 240, false]);
        assert.deepEqual(sample.uv.swap, [600, 240, true]);
        assert.deepEqual(sample.uv.locked, [594, 234, true]);
        assert.deepEqual(sample.uv.selectedOnly, [240, 240, false]);
    }
    assert.equal(native.uv.paintOverlay.faces, 1536, JSON.stringify(native.uv.paintOverlay));
    assert.equal(native.uv.paintOverlay.hasCanvas, false);
    assert.equal(optimized.uv.paintOverlay.faces, 240, JSON.stringify(optimized.uv.paintOverlay));
    assert.equal(optimized.uv.paintOverlay.canvasFaces, 1296, JSON.stringify(optimized.uv.paintOverlay));
    assert.ok(optimized.uv.paintOverlay.hasCanvas && optimized.uv.paintOverlay.selectionOutline &&
        optimized.uv.paintOverlay.textureWrapper && optimized.uv.paintOverlay.overlayToggle, JSON.stringify(optimized.uv.paintOverlay));
    // Keep the CSS-vs-Canvas raster comparison diagnostic. Fractional device
    // edges can differ even when the same face rectangles are covered.
    assert.ok(optimized.uv.paintOverlay.pixels?.painted > 0, JSON.stringify(optimized.uv.paintOverlay));
    for (const sample of [native, optimized]) {
        assert.deepEqual(sample.uv.paintOverlayOff, {faces: 0, hasCanvas: false, selectionOutline: true});
    }
    assert.ok(native.list.icons >= 2000 && optimized.list.icons <= 2, JSON.stringify({native, optimized}));
    assert.ok(native.list.selectChecks >= 3000 && optimized.list.selectChecks <= 3);
    assert.ok(optimized.sameRow && optimized.sameInput && optimized.height && optimized.custom && optimized.isolated);
    assert.ok(optimized.uv.reads < 50, JSON.stringify(optimized.uv));
    const actions = await run(async () => {
        const {dest, group, panel, cubes, list, row, rows, originalIcon} = vueProbe;
        const [a, b] = cubes;
        const check = (ok, label) => { if (!ok) throw new Error(label); };
        const tick = async () => { TickUpdates.Run(); await Vue.nextTick(); };
        const mouse = (el, type, point = {}) => el.dispatchEvent(new MouseEvent(type, {
            button: 0, buttons: type === 'mouseup' ? 0 : 1, bubbles: true, cancelable: true, ...point
        }));
        row(a).click();
        await tick();
        check(a.selected && row(a).classList.contains('selected'), 'click did not select');
        row(b).click();
        await tick();
        check(!a.selected && b.selected && !row(a).classList.contains('selected') &&
            row(b).classList.contains('selected'), 'selection did not move');
        const visibility = item => row(item).querySelector('[toggle="visibility"]');
        mouse(visibility(a), 'mousedown');
        mouse(visibility(b), 'mousemove');
        mouse(document, 'mouseup');
        await tick();
        check(!a.visibility && !b.visibility && !a.mesh.visible && !b.mesh.visible &&
            visibility(a).classList.contains('icon_off'), 'drag toggle did not hide both Cubes');
        Undo.undo();
        await tick();
        check(a.visibility && b.visibility && !visibility(a).classList.contains('icon_off'), 'toggle undo');
        a.rename();
        const input = row(a).querySelector('input.cube_name');
        check(!input.disabled && document.activeElement === input, 'rename did not focus the input');
        input.value = 'unique_renamed';
        input.dispatchEvent(new Event('input', {bubbles: true}));
        await Vue.nextTick();
        stopRenameOutliner(true);
        await tick();
        check(a.name === 'unique_renamed' && input.disabled, 'name was not saved');
        panel.options.search_term = 'unique_renamed';
        await Vue.nextTick();
        check(row(a) && !row(b), 'search filter');
        panel.options.search_term = '';
        await Vue.nextTick();
        check(!!row(b), 'search reset');
        row(group).querySelector('.icon-open-state').click();
        await Vue.nextTick();
        check(!row(a), 'collapse');
        row(group).querySelector('.icon-open-state').click();
        await Vue.nextTick();
        check(!!row(a) && rows()[0].$children.length === 0, 'expand with optimized rows');
        list.scrollTop = 0;
        row(a).click();
        await tick();
        const point = el => {
            const rect = el.getBoundingClientRect();
            return {clientX: rect.left + 50, clientY: rect.top + rect.height / 2};
        };
        const from = point(row(a)), to = point(row(dest));
        mouse(row(a), 'mousedown', from);
        mouse(document, 'mousemove', to);
        mouse(document, 'mousemove', to);
        mouse(document, 'mouseup', to);
        await tick();
        check(a.parent === dest, 'native hierarchy drag did not reparent the Cube');
        check(Vue.component('dynamic-icon') === originalIcon, 'global icon registration changed');
        const testRow = rows()[0];
        const sample = testRow.node;
        if (testRow.getOutlinerNodeClasses) {
            const listener = ({node, classes}) => {
                if (node === sample && node.selected) classes.push('late_plugin_class');
            };
            Blockbench.on('get_outliner_node_classes', listener);
            try {
                sample.selected = true;
                await Vue.nextTick();
                check(row(sample).classList.contains('late_plugin_class'), 'dynamically registered class hook');
                sample.selected = false;
                await Vue.nextTick();
                check(!row(sample).classList.contains('late_plugin_class'), 'removed plugin class');
            } finally {
                Blockbench.removeListener('get_outliner_node_classes', listener);
            }
        }
        const configure = value => {
            BarItems.mcmo_settings.click();
            const dialog = Dialog.open;
            dialog.setFormValues({vue_panels: value});
            dialog.confirm();
        };
        sample.selected = true;
        await Vue.nextTick();
        sample.selected = false;
        configure(false);
        await Vue.nextTick();
        check(!row(sample).classList.contains('selected') && testRow.$children.length >= 2,
            'disabling while selection is pending');
        check(window.__mcmo_api.isEnabled() && UVEditor.vue.$options.render === vueProbe.uvRender,
            'panel setting must preserve VBO and restore the UV template');
        check(list.style.isolation === vueProbe.originalIsolation, 'outliner isolation survived disabling panel optimization');

        const cameraListeners = Blockbench.events.update_camera_position?.length ?? 0;
        const preview = Preview.selected;
        const {controls} = preview;
        const controlListeners = ['start', 'end', 'change'].map(type => controls._listeners?.[type]?.length ?? 0);
        const position = preview.camera.position.clone();
        const inputBeforeMotion = row(sample).querySelector('input.cube_name');
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const allNative = () => rows().every(r => !('mcmoRowSelected' in r));
        const turnCamera = () => {
            controls.rotateLeft(0.0125);
            const changed = controls.update();
            // Blockbench 4.12 emits this host event through its camera
            // update path. Calling OrbitControls.update() directly in this
            // fixture bypasses that wrapper, so reproduce the real signal.
            Blockbench.dispatchEvent('update_camera_position', {preview});
            return changed;
        };
        // Let Chromium lay out the 1,000 restored native rows before timing
        // continuous motion. In a hidden window this first paint alone can
        // exceed the 100ms idle interval between synthetic camera events.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        try {
            configure(true);
            check((Blockbench.events.update_camera_position?.length ?? 0) === cameraListeners + 1,
                'mounted rows did not listen for camera motion');
            check(['start', 'end'].every((type, i) => controls._listeners[type].length === controlListeners[i] + 1),
                'mounted rows did not listen for camera navigation');
            check(turnCamera() && !preview.camera.position.equals(position), 'camera did not turn');
            row(sample).click();
            await tick();
            check(sample.selected && row(sample).classList.contains('selected') &&
                row(sample).querySelector('input.cube_name') === inputBeforeMotion, 'native row was not usable during motion');
            for (let i = 0; i < 12; i++) {
                turnCamera();
                await wait(12);
            }
            check(allNative(), 'background row conversion ran during camera motion');

            // Exercise the notifications from OrbitControls without picking a
            // viewport hit or moving the camera during the held interval.
            controls.dispatchEvent({type: 'start'});
            const height = list.scrollHeight;
            list.scrollTop = height;
            await wait(180);
            check(allNative(), 'background row conversion ran while navigation was held without movement');
            const last = row(cubes[cubes.length - 1]);
            const bounds = last.getBoundingClientRect();
            check(list.scrollTop > 0 && list.scrollHeight === height && last.contains(document.elementFromPoint(
                bounds.left + 35, bounds.top + bounds.height / 2)), 'held camera broke outliner scrolling or hit testing');
            list.scrollTop = 0;
            controls.dispatchEvent({type: 'end'});
            const deadline = performance.now() + 2500;
            while (allNative() && performance.now() < deadline) await wait(20);
            check(!allNative(), 'background row conversion did not resume after native navigation ended');

            configure(false);
            await tick();
            configure(true);
            controls.dispatchEvent({type: 'start'});
            await wait(180);
            check(allNative(), 'background row conversion ran while waiting for a navigation cancellation');
            // The stock controls need not emit end on pointer cancellation.
            document.dispatchEvent(new PointerEvent('pointercancel', {pointerType: 'mouse'}));
        } finally {
            preview.camera.position.copy(position);
            controls.update();
        }
        return {drag: true, rename: true, search: true, toggle: true, settings: true, cameraPaused: true, heldCamera: true,
            cameraListeners, controlListeners, errors: (window.ErrorLog || []).slice()};
    });
    assert.deepEqual(actions.errors, []);
    await until(() => evaluate(`vueProbe.rows().every(r => 'mcmoRowSelected' in r) &&
        (Blockbench.events.update_camera_position?.length ?? 0) === ${actions.cameraListeners} &&
        ['start', 'end', 'change'].every((type, i) =>
            (Preview.selected.controls._listeners?.[type]?.length ?? 0) === ${JSON.stringify(actions.controlListeners)}[i])`),
        'resume converting rows after camera cancellation');
    const overlayCleanupReady = await run(async () => {
        const {uv, cubes} = vueProbe;
        uv.all_elements = cubes.slice(0, 256);
        uv.elements = cubes.slice(0, 40);
        uv.display_uv = 'all_elements';
        uv.mode = 'paint';
        uv.uv_overlay = true;
        uv.texture = 0;
        await Vue.nextTick();
        await Vue.nextTick();
        return !!uv.$refs.frame.querySelector('.mcmo-uv-background');
    });
    assert.equal(overlayCleanupReady, true, 'paint overlay canvas did not mount before cleanup');
    await evaluate('BarItems.mcmo_restore_model.click()');
    await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'Vue restore');
    const restored = await run(async () => {
        await Vue.nextTick();
        const {tree, hooks, uv, uvRender, rows, rowRender} = vueProbe;
        const result = vueProbe.list.style.isolation === vueProbe.originalIsolation &&
            tree.options.beforeMount === hooks && uv.$options.render === uvRender &&
            !uv.$el.querySelector('.mcmo-uv-background') &&
            rows().every(r => r.$options.render === rowRender && r.$children.length >= 2 && !('mcmoRowSelected' in r));
        delete window.vueProbe;
        return result;
    });
    assert.equal(restored, true);
    return {native, optimized, actions, restored};
}
