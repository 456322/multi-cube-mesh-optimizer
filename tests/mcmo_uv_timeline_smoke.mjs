import assert from 'node:assert/strict';

export async function runUVTimelineSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    async function toggle(enabled) {
        await evaluate(enabled ? 'BarItems.mcmo_optimize_model.click()' : 'BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled() === ' + enabled), 'UV/timeline toggle');
        await evaluate('Vue.nextTick().then(() => true)');
    }
    const boxesBefore = await run(async () => {
        newProject(Formats.free);
        const cubes = Array.from({length: 144}, (_, i) => new Cube({
            name: 'box_' + i, box_uv: true, uv_offset: [0, 0], from: [0, 0, 0], to: [2, 2, 2]
        }).init());
        Canvas.updateAll();
        BarItems.select_all.click();
        TickUpdates.Run();
        const vm = UVEditor.vue;
        const saved = {display_uv: vm.display_uv, texture: vm.texture, zoom: vm.zoom};
        vm.display_uv = 'all_elements';
        vm.texture = 0;
        await Vue.nextTick();
        const nodes = () => Array.from(vm.$el.querySelectorAll('.cube_box_uv'));
        const children = () => vm.$el.querySelectorAll('.cube_box_uv, .cube_box_uv > div').length;
        const geometry = () => Array.from(nodes().at(-1).children, node =>
            [node.style.left, node.style.top, node.style.width, node.style.height]);
        window.uvTest = {vm, cubes, nodes, children, saved, geometry, original: vm.$options.render};
        return {count: nodes().length, children: children(), geometry: geometry()};
    });
    assert.equal(boxesBefore.count, 144);
    await toggle(true);
    const boxesAfter = await run(async () => {
        const {vm, cubes, nodes, children, geometry} = uvTest;
        const result = {count: nodes().length, children: children(), geometry: geometry()};
        const top = nodes().at(-1).querySelector('.uv_fill');
        const lower = nodes()[0].querySelector('.uv_fill');
        const frame = vm.$refs.frame;
        frame.style.setProperty('--color-uv-background', 'rgba(20, 40, 80, .01)');
        const ctx = document.createElement('canvas').getContext('2d');
        // Chromium quantizes rgba() alpha before CSS relative color math.
        function alpha(node) {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = getComputedStyle(node).backgroundColor;
            ctx.fillRect(0, 0, 1, 1);
            return ctx.getImageData(0, 0, 1, 1).data[3] / 255;
        }
        result.single = alpha(top);
        result.alpha = alpha(lower);
        frame.style.removeProperty('--color-uv-background');
        const original = vm.selectCube;
        try {
            vm.selectCube = cube => { result.topIndex = cubes.indexOf(cube); };
            top.click();
        } finally {
            vm.selectCube = original;
        }
        const rect = top.getBoundingClientRect();
        const start = rect.left + 6;
        function mouse(el, type, clientX) {
            el.dispatchEvent(new MouseEvent(type, {button: 0, buttons: type === 'mouseup' ? 0 : 1,
                clientX, clientY: rect.top + 6, bubbles: true, cancelable: true}));
        }
        mouse(top, 'mousedown', start);
        mouse(document, 'mousemove', start + vm.inner_width / 16);
        mouse(document, 'mouseup', start + vm.inner_width / 16);
        await Vue.nextTick();
        result.moved = cubes.filter(c => c.uv_offset[0] === 1).length;
        result.movedLeft = parseFloat(nodes().at(-1).style.left);
        Undo.undo();
        await Vue.nextTick();
        result.reverted = cubes.every(c => c.uv_offset[0] === 0) && nodes().at(-1).style.left === '0px';
        cubes.at(-1).uv_offset[0] = 8;
        vm.$forceUpdate();
        await Vue.nextTick();
        result.split = nodes().length;
        vm.zoom = 5;
        await Vue.nextTick();
        const viewport = vm.$refs.viewport;
        const margin = vm.getFrameMargin();
        async function scrollTo(fraction) {
            viewport.scrollLeft = margin[0] + vm.inner_width * fraction;
            viewport.scrollTop = margin[1];
            viewport.dispatchEvent(new Event('scroll'));
            await Vue.nextTick();
            return nodes().map(n => Math.round(parseFloat(n.style.left) / vm.inner_width * 16));
        }
        result.left = await scrollTo(0);
        result.right = await scrollTo(0.7);
        await scrollTo(0);
        // Splitting a stack by selection must clear its composite fill and
        // keep the selected box above the unselected ones.
        unselectAll();
        cubes[0].select();
        TickUpdates.Run();
        await Vue.nextTick();
        result.layers = nodes().map(n => n.classList.contains('unselected'));
        result.clearedFill = !nodes()[0].querySelector('.uv_fill').style.backgroundColor;
        cubes[0].box_uv = false;
        Object.values(cubes[0].faces).forEach((face, i) => {
            face.uv = i < 2 ? [1, 1, 0, 0] : [8, 0, 9, 1];
        });
        vm.$forceUpdate();
        await Vue.nextTick();
        const faceCount = () => vm.$el.querySelectorAll('.cube_uv_face').length;
        result.facesLeft = faceCount();
        await scrollTo(0.51);
        result.facesRight = faceCount();
        Object.assign(vm, uvTest.saved);
        await Vue.nextTick();
        return result;
    });
    assert.equal(boxesAfter.count, 2);
    assert.equal(boxesAfter.children, 10);
    assert.deepEqual(boxesAfter.geometry, boxesBefore.geometry);
    assert.ok(boxesAfter.single > 0 && boxesAfter.single < .02);
    assert.ok(Math.abs(boxesAfter.alpha - (1 - (1 - boxesAfter.single) ** 143)) < 0.01, JSON.stringify(boxesAfter));
    assert.equal(boxesAfter.topIndex, 143);
    assert.equal(boxesAfter.moved, 144);
    assert.ok(boxesAfter.movedLeft > 0 && boxesAfter.reverted);
    assert.equal(boxesAfter.split, 3);
    assert.deepEqual(boxesAfter.left, [0, 0]);
    assert.deepEqual(boxesAfter.right, [8]);
    assert.deepEqual(boxesAfter.layers, [false, true, true]);
    assert.ok(boxesAfter.clearedFill);
    assert.deepEqual([boxesAfter.facesLeft, boxesAfter.facesRight], [2, 4]);
    await toggle(false);
    assert.ok(await evaluate('uvTest.vm.$options.render === uvTest.original && !uvTest.vm.mcmoUV'));
    const native = await run(async () => {
        delete window.uvTest;
        newProject(Formats.free);
        const group = new Group({name: 'animated'}).init();
        new Cube({name: 'anim'}).addTo(group).init();
        Modes.options.animate.select();
        const animation = new Animation({name: 'keyframe_test', length: 60}).add(true);
        animation.select();
        const animator = animation.getBoneAnimator(group);
        animator.addToTimeline();
        for (let i = 0; i < 1000; i++) {
            animator.addKeyframe({channel: 'position', time: i / 20, data_points: [{x: 0, y: 0, z: 0}]});
        }
        const vm = Timeline.vue;
        const oldSize = vm.size;
        vm.size = 250;
        Timeline.updateSize();
        await Vue.nextTick();
        const body = vm.$refs.timeline_body;
        const count = () => body.querySelectorAll('.keyframe').length;
        async function playbackReads() {
            let reads = 0;
            const original = vm.getColor;
            vm.getColor = (...args) => { reads++; return original(...args); };
            try {
                for (let i = 1; i <= 5; i++) {
                    Timeline.setTime(i / 20);
                    await Vue.nextTick();
                }
                return reads;
            } finally {
                vm.getColor = original;
            }
        }
        window.timelineTest = {vm, body, animation, animator, count, oldSize, playbackReads,
            original: vm.$options.render, ruler: document.getElementById('timeline_time')};
        return {count: count(), reads: await playbackReads(), width: body.clientWidth};
    });
    assert.equal(native.count, 1000);
    assert.equal(native.reads, 5000);
    await toggle(true);
    const optimized = await run(async () => {
        const {vm, body, animator, count, animation, playbackReads, ruler} = timelineTest;
        const keys = animator.position;
        const result = {count: count(), reads: await playbackReads(),
            sameBody: body === vm.$refs.timeline_body && ruler === document.getElementById('timeline_time')};
        const at = key => document.getElementById(key.uuid);
        const sample = keys[10];
        const marker = at(sample);
        const initialIcon = marker.firstElementChild.className;
        sample.color = 2;
        sample.interpolation = 'step';
        await Vue.nextTick();
        result.styleUpdated = marker === at(sample) && !!marker.style.color &&
            marker.firstElementChild.className !== initialIcon;
        marker.click();
        await Vue.nextTick();
        result.clicked = sample.selected && marker.classList.contains('selected');
        Timeline.unselect();
        await Vue.nextTick();
        body.scrollLeft = 7500;
        vm.updateScroll();
        await Vue.nextTick();
        result.scrolled = !!at(keys[600]) && !at(keys[0]);
        vm.size = 500;
        await Vue.nextTick();
        result.zoomed = !!at(keys[300]) && !at(keys[600]);
        vm.size = 250;
        animator.expanded = false;
        await Vue.nextTick();
        result.collapsed = !!document.getElementById('_' + keys[600].uuid) && count() < 1000;
        animator.expanded = true;
        await Vue.nextTick();
        const k = keys.at(-1), id = k.uuid;
        result.offscreen = !at(k);
        k.showInTimeline();
        await Vue.nextTick();
        result.revealed = !!at(k) && at(k).classList.contains('selected');
        // Finish the native scroll animation before dragging.
        $(body).stop(true, true);
        body.scrollLeft = 12000;
        vm.updateScroll();
        await Vue.nextTick();
        const el = at(k), rect = el.getBoundingClientRect();
        const x = rect.left + 6;
        function mouse(target, type, clientX) {
            target.dispatchEvent(new MouseEvent(type, {button: 0, buttons: type === 'mouseup' ? 0 : 1,
                clientX, clientY: rect.top + 6, bubbles: true, cancelable: true}));
        }
        mouse(el, 'mousedown', x);
        mouse(document, 'mousemove', x + 50);
        mouse(document, 'mouseup', x + 50);
        await Vue.nextTick();
        result.dragged = k.time > 50 && Math.abs(parseFloat(el.style.left) - (8 + k.time * 250)) < 0.1 && !Undo.current_save;
        Undo.undo();
        await Vue.nextTick();
        result.undo = animator.position.find(frame => frame.uuid === id)?.time;
        vm.graph_editor_open = true;
        await Vue.nextTick();
        result.graph = !!body.querySelector('#timeline_graph_editor') && !body.querySelector('.keyframe_section');
        vm.graph_editor_open = false;
        await Vue.nextTick();
        const effects = animation.animators.effects = new EffectAnimator(animation);
        effects.addToTimeline();
        const sound = effects.addKeyframe({channel: 'sound', time: 0});
        await Vue.nextTick();
        result.nativeSound = !!at(sound);
        effects.sound.remove(sound);
        Timeline.animators.remove(effects);
        await Vue.nextTick();
        const uvRender = UVEditor.vue.$options.render;
        async function setTimeline(value) {
            BarItems.mcmo_settings.click();
            const dialog = Dialog.open;
            dialog.setFormValues({timeline_elements: value});
            dialog.confirm();
            await Vue.nextTick();
        }
        await setTimeline(false);
        result.independent = count() === 1000 && vm.$options.render === timelineTest.original &&
            UVEditor.vue.$options.render === uvRender && window.__mcmo_api.isEnabled();
        await setTimeline(true);
        result.reenabled = count() > 0 && count() < 1000 && UVEditor.vue.$options.render === uvRender;
        return result;
    });
    assert.ok(optimized.count > 0 && optimized.count < 1000 && optimized.reads === 0, JSON.stringify(optimized));
    for (const key of ['sameBody', 'styleUpdated', 'clicked', 'scrolled', 'zoomed', 'collapsed', 'offscreen',
        'revealed', 'dragged', 'graph', 'nativeSound', 'independent', 'reenabled']) {
        assert.ok(optimized[key], key + ' failed ' + JSON.stringify(optimized));
    }
    assert.equal(optimized.undo, 49.95);
    await toggle(false);
    const restored = await run(async () => {
        const {vm, original, count, oldSize} = timelineTest;
        const ok = vm.$options.render === original && !vm.$options.components['mcmo-track'] && count() === 1000;
        delete window.timelineTest;
        vm.size = oldSize;
        Modes.options.edit.select();
        await Vue.nextTick();
        return ok;
    });
    assert.equal(restored, true);
    return {uvNodes: [boxesBefore.children, boxesAfter.children], moved: boxesAfter.moved, native, optimized, restored};
}
