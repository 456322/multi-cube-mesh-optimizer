import assert from 'node:assert/strict';

export async function runUVDragSmoke(evaluate, until, baseline) {
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const count = Number(process.env.MCMO_UV_COUNT || 512);
    const meta = await run(async count => {
        newProject(Formats.free);
        if (settings.fps_limit) settings.fps_limit.value = 60;
        settings.pixel_grid.value = false;
        const vm = UVEditor.vue, preview = new Preview({id:'mcmo_uv_move', antialias:false});
        preview.fullscreen();
        preview.occupyTransformer();
        const tex = new Texture({name:'uv-test.png'}).add(false);
        for (let y=0; y<16; y++) for (let x=0; x<16; x++) {
            tex.ctx.fillStyle = 'rgb(' + x * 16 + ',' + y * 16 + ',155)';
            tex.ctx.fillRect(x,y,1,1);
        }
        tex.fromDataURL(tex.canvas.toDataURL());
        await tex.img.decode();
        tex.select();
        if (tex.wrap_mode) tex.wrap_mode = 'limited';
        BarItems.move_texture_with_uv.value = false;
        const cubes = [];
        let group;
        for (let i=0; i<count; i++) {
            const x = i % 32 - 16, y = Math.floor(i / 32);
            if (i%32 === 0) group = new Group({name:'row' + y}).init();
            const cube = new Cube({box_uv:true, uv_offset:[0,0], from:[x,y,0], to:[x+1,y+1,1]}).addTo(group).init();
            for (const face of Object.values(cube.faces)) face.texture = tex.uuid;
            cubes.push(cube);
        }
        Canvas.updateAll();
        const cx = Math.min(32,count)/2-16, cy = Math.ceil(count/32)/2;
        preview.controls.target.set(cx,cy,0);
        preview.camera.position.set(cx,cy,count < 8 ? 8 : 32);
        preview.controls.update();
        cubes.at(-1).select();
        TickUpdates.Run();
        vm.display_uv = 'all_elements';
        await Vue.nextTick();
        const target = () => Array.from(vm.$refs.frame.querySelectorAll('.cube_box_uv:not(.unselected)')).at(-1);
        const press = (box = target()) => {
            const fill = box.querySelector('.uv_fill'), rect = fill.getBoundingClientRect();
            const x = rect.left+3, y = rect.top+3;
            const mouse = (type,u,v) => {
                const node = type === 'mousedown' ? fill : document;
                node.dispatchEvent(new MouseEvent(type, {button:0, buttons:type === 'mouseup' ? 0 : 1, bubbles:true,
                    cancelable:true, clientX:x+u*vm.inner_width/UVEditor.getResolution(0),
                    clientY:y+v*vm.inner_height/UVEditor.getResolution(1)}));
            };
            mouse('mousedown',0,0);
            return mouse;
        };
        const sample = () => {
            const {renderer, camera} = preview;
            renderer.setPixelRatio(1);
            renderer.setSize(320,224,false);
            camera.aspect = 320/224;
            camera.updateProjectionMatrix();
            renderer.render(Canvas.scene, camera);
            const gl = renderer.getContext(), pixels = new Uint8Array(320*224*4);
            gl.readPixels(0,0,320,224,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            return new Uint32Array(pixels.buffer);
        };
        window.uvMove = {cubes, vm, preview, press, target, sample, tex, drag:vm.drag, face:vm.dragFace,
            stats:() => window.__mcmo_api.getStats(), frame:() => new Promise(resolve => requestAnimationFrame(() => resolve()))};
        return {count: cubes.length, width: vm.inner_width, grid: UVEditor.getResolution(0),
            box: !!target(), selected: Project.selected_elements.length, version:Blockbench.version};
    }, count);
    console.log('UV fixture', JSON.stringify(meta));
    assert.ok(meta.box && meta.width && meta.selected === 1);
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled() && window.__mcmo_api.getStats().usingBuffers'), 'UV optimization');
    const rows = [];
    for (const all of [false,true]) {
        const row = await run(async all => {
            const {cubes, vm, press, target, sample, stats, frame} = uvMove;
            if (all) {
                unselectAllElements();
                for (const c of cubes) (c.markAsSelected || c.selectLow).call(c);
                updateSelection();
                TickUpdates.Run();
            }
            await Vue.nextTick();
            sample();
            const selected = Project.selected_elements.length;
            const active = cubes.at(-1), before = stats(), index = Undo.index;
            const version = c => c.mesh.geometry.attributes.uv.version;
            const initial = cubes.map(version);
            const offset = () => active.uv_offset.slice();
            const mouse = press();
            const start = performance.now();
            for (let i=0; i<16; i++) mouse('mousemove', i%6+1, i%4+1);
            const input = performance.now()-start;
            await frame();
            await Vue.nextTick();
            const first = offset(), mid = sample();
            const display = parseFloat(target().style.left), expected = parseFloat(vm.toPixels(first[0]));
            const visits = cubes.reduce((n,c,i) => n+version(c)-initial[i],0);
            const last = performance.now();
            mouse('mousemove', 3, 2);
            mouse('mouseup', 3, 2);
            const release = performance.now()-last;
            await Vue.nextTick();
            const final = offset(), visible = parseFloat(target().style.left);
            const rendered = sample(), end = stats(), saved = Undo.index-index;
            const updates = end.edits.updates-before.edits.updates;
            const bounds = end.edits.boundsUpdates-before.edits.boundsUpdates;
            const versions = cubes.map((c,i) => version(c)-initial[i]);
            const moved = cubes.filter(c => c.uv_offset[0] === 3 && c.uv_offset[1] === 2).length;
            const attr = active.mesh.geometry.attributes.uv.array.slice();
            active.preview_controller.updateUV(active);
            const same = attr.every((v,i) => v === active.mesh.geometry.attributes.uv.array[i]);
            Undo.undo();
            await Vue.nextTick();
            const undone = cubes.every(c => c.uv_offset[0] === 0 && c.uv_offset[1] === 0);
            Undo.redo();
            await Vue.nextTick();
            const redone = cubes.filter(c => c.uv_offset[0] === 3 && c.uv_offset[1] === 2).length;
            Undo.undo();
            await Vue.nextTick();
            await new Promise(resolve => setTimeout(resolve,20));
            return {selected, first, final, display, expected, visible, expectedFinal:parseFloat(vm.toPixels(3)),
                input:+input.toFixed(2), release:+release.toFixed(2), visits, total:versions.reduce((n,v)=>n+v,0),
                untouched:versions.filter(v=>!v).length, saved, moved, same, undone, redone, updates, bounds,
                bulk:before.bulkActive, draws:end.batches, changed:mid.some((p,i)=>p!==rendered[i]),
                drags:end.edits.uvDrags, previews:end.edits.uvPreviews, slots:end.edits.uvSlots,
                gpu:end.edits.uvGPUPreviews-before.edits.uvGPUPreviews,
                boxes:end.edits.uvBoxPreviews-before.edits.uvBoxPreviews};
        }, all);
        rows.push(row);
        console.log('UV drag',JSON.stringify(row));
        assert.equal(row.selected, all ? count : 1);
        assert.deepEqual(row.first,[4,4]);
        assert.deepEqual(row.final,[3,2]);
        assert.ok(Math.abs(row.display-row.expected)<.01 && Math.abs(row.visible-row.expectedFinal)<.01);
        assert.ok(row.same && row.saved === 1 && row.undone && row.moved === row.selected && row.redone === row.selected);
        if (!baseline) {
            assert.equal(row.untouched, count-row.selected);
            assert.ok(row.visits <= row.selected && row.total <= row.selected*2 && row.drags > 0, JSON.stringify(row));
            assert.equal(row.updates,0);
            assert.ok(row.boxes > 0 && row.changed);
            if (all && row.bulk && count >= 128) assert.ok(row.gpu && !row.visits && row.total === count);
        }
    }
    if (!baseline) {
        const checks = await run(async gpu => {
            const {vm,cubes,press,sample,frame,target,stats,tex,preview} = uvMove;
            const last = cubes.at(-1);
            const settle = async () => { await Vue.nextTick(); await new Promise(r => setTimeout(r,18)); };
            const same = (a,b) => a.every((v,i)=>v===b[i]);
            const offset = () => last.uv_offset.slice();
            const idle = () => !Undo.current_save && !vm.dragging_uv;
            const startIndex = Undo.index;
            const result = {};
            sample();
            let mouse = press();
            mouse('mousemove',5,3);
            await frame();
            const live = sample();
            const uv = last.mesh.geometry.attributes.uv;
            const oldVersion = uv.version;
            let capture;
            Canvas.withoutGizmos(() => { capture = sample(); });
            const capturedVersion = uv.version;
            mouse('mouseup',5,3);
            await settle();
            const committed = sample();
            result.preview = same(live,committed) && same(offset(),[5,3]) && idle();
            Canvas.withoutGizmos(() => {
                result.screenshot = same(capture,sample()) && (gpu ? capturedVersion > oldVersion : capturedVersion === oldVersion);
            });
            Undo.undo();
            await settle();
            sample();
            if (gpu) {
                mouse = press();
                mouse('mousemove',2,1);
                await frame();
                const translated = sample();
                // A host refresh during a stationary drag must not apply
                // both the temporary offset and the refreshed attribute.
                const otherUV = cubes[0].mesh.geometry.attributes.uv;
                const previous = otherUV.version;
                last.preview_controller.updateUV(last);
                result.externalRefresh = same(translated,sample()) && otherUV.version > previous;
                mouse('mouseup',2,1);
                await settle();
                Undo.undo();
                await settle();
                sample();
            }
            mouse = press();
            mouse('mousemove',4,1);
            await frame();
            const beforeCancel = sample();
            mouse('mousemove',6,2);
            document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
            await frame();
            mouse('mouseup',6,2);
            await settle();
            result.cancel = idle() && Undo.index === startIndex && cubes.every(c=>same(c.uv_offset,[0,0])) &&
                !same(beforeCancel,sample()) && parseFloat(target().style.left) === 0;
            mouse = press();
            mouse('mousemove',2,3);
            await frame();
            const renderTarget = new THREE.WebGLRenderTarget(32,32);
            const renderer = preview.renderer;
            try {
                const prev = uv.version;
                renderer.setRenderTarget(renderTarget);
                renderer.render(Canvas.scene,preview.camera);
                result.offscreen = gpu ? uv.version > prev : uv.version === prev;
            } finally {
                renderer.setRenderTarget(null);
                renderTarget.dispose();
            }
            window.dispatchEvent(new Event('blur'));
            await settle();
            result.blur = idle() && same(offset(),[2,3]) && Undo.index === startIndex+1;
            Undo.undo();
            await settle();
            sample();
            mouse = press();
            mouse('mousemove',3,2);
            await frame();
            const beforeSplit = uv.version;
            Preview.split_screen.setMode('double_vertical');
            Blockbench.dispatchEvent('render_frame', {});
            result.split = (gpu ? uv.version > beforeSplit : uv.version === beforeSplit) && same(offset(),[3,2]);
            mouse('mouseup',3,2);
            Preview.split_screen.setMode('single');
            preview.fullscreen();
            preview.occupyTransformer();
            Blockbench.dispatchEvent('render_frame', {});
            Undo.undo();
            await settle();
            unselectAllElements();
            last.select();
            TickUpdates.Run();
            await settle();
            if (cubes.length === 2) {
                const other = cubes[0];
                other.uv_offset[0] = 8;
                other.preview_controller.updateUV(other);
                UVEditor.loadData();
                await settle();
                const old = uv.version, drags = stats().edits.uvDrags;
                mouse = press(vm.$refs.frame.querySelector('.cube_box_uv.unselected'));
                mouse('mousemove',1,2);
                await frame();
                mouse('mouseup',1,2);
                await settle();
                result.pickNeighbor = other.selected && !last.selected && same(other.uv_offset,[9,2]) &&
                    same(offset(),[0,0]) && uv.version === old && stats().edits.uvDrags === drags+1 &&
                    Math.abs(parseFloat(target().style.left)-parseFloat(vm.toPixels(9))) < .01;
                Undo.undo();
                await settle();
                result.neighborUndo = same(other.uv_offset,[8,0]);
                other.uv_offset[0] = 0;
                other.preview_controller.updateUV(other);
                last.select();
                TickUpdates.Run();
                await settle();
            }
            mouse = press();
            mouse('mousemove',.2,.1);
            mouse('mouseup',.2,.1);
            result.click = idle() && Undo.index === startIndex && same(offset(),[0,0]);
            mouse = press();
            mouse('mousemove',-12,-12);
            mouse('mousemove',29,34);
            await frame();
            result.clamped = offset();
            mouse('mousemove',2,3);
            mouse('mouseup',2,3);
            await settle();
            result.back = same(offset(),[2,3]) && idle();
            Undo.undo();
            await settle();
            const drags = stats().edits.uvDrags;
            let visits = 0;
            const observer = () => { visits++; };
            Cube.preview_controller.on('update_uv', observer);
            try {
                mouse = press();
                mouse('mousemove',1,2);
                mouse('mouseup',1,2);
            } finally { Cube.preview_controller.removeListener('update_uv', observer); }
            result.observer = visits === cubes.length && stats().edits.uvDrags === drags && same(offset(),[1,2]);
            Undo.undo();
            await settle();
            BarItems.move_texture_with_uv.value = true;
            vm.texture = tex;
            await Vue.nextTick();
            mouse = press();
            mouse('mouseup',0,0);
            BarItems.move_texture_with_uv.value = false;
            result.bitmap = idle() && stats().edits.uvDrags === drags;
            vm.display_uv = 'selected_elements';
            last.box_uv = false;
            for (const face of Object.values(last.faces)) face.uv = [1,1,3,3];
            last.preview_controller.updateUV(last);
            UVEditor.loadData();
            await settle();
            const face = vm.$refs.frame.querySelector('.cube_uv_face');
            const x = vm.inner_width/UVEditor.getResolution(0), y = vm.inner_height/UVEditor.getResolution(1);
            face.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0,buttons:1,clientX:20,clientY:20}));
            document.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,buttons:1,clientX:20+x,clientY:20+y}));
            document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:20+x,clientY:20+y}));
            await settle();
            result.face = Object.values(last.faces).some(f=>same(f.uv,[2,2,4,4])) &&
                stats().edits.uvDrags === drags+1 && idle();
            Undo.undo();
            await settle();
            result.faceUndo = Object.values(last.faces).every(f=>same(f.uv,[1,1,3,3]));
            last.box_uv = true;
            last.preview_controller.updateUV(last);
            UVEditor.loadData();
            await settle();
            mouse = press();
            mouse('mousemove',1,3);
            document.dispatchEvent(new PointerEvent('pointercancel',{pointerType:'mouse'}));
            await frame();
            result.pointerCancel = idle() && same(offset(),[0,0]);
            return result;
        }, !!rows[1].gpu);
        console.log('UV checks', JSON.stringify(checks));
        assert.deepEqual(checks.clamped,[12,14]);
        for (const [key,value] of Object.entries(checks)) assert.ok(value, key);
        const transition = await run(async () => {
            const {vm,cubes,press,frame,sample} = uvMove;
            const project = Project, last = cubes.at(-1), idx = Undo.index;
            const original = project.unselect;
            const mouse = press();
            mouse('mousemove',2,2);
            sample();
            const immediate = last.uv_offset[0] === 2 && vm.dragging_uv;
            Modes.options.animate.select();
            TickUpdates.Run();
            await Vue.nextTick();
            const mode = last.uv_offset[0] === 0 && !Undo.current_save && !vm.dragging_uv && project.unselect === original;
            Modes.options.edit.select();
            last.select();
            TickUpdates.Run();
            await Vue.nextTick();
            const again = press();
            again('mousemove',1,1);
            newProject(Formats.free);
            await frame();
            const clean = !Undo.current_save && !vm.dragging_uv && !project.undo.current_save &&
                project.unselect === original && last.uv_offset[0] === 0 && project.undo.index === idx;
            project.select();
            TickUpdates.Run();
            await Vue.nextTick();
            return {mode, immediate, clean, enabled:window.__mcmo_api.isEnabled()};
        });
        console.log('UV transition',JSON.stringify(transition));
        for (const [k,v] of Object.entries(transition)) assert.ok(v,k);
    }
    await evaluate('BarItems.mcmo_restore_model.click()');
    await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore UV drag');
    assert.ok(await evaluate('uvMove.vm.drag === uvMove.drag && uvMove.vm.dragFace === uvMove.face'));
}
