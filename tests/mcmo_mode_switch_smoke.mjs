import assert from 'node:assert/strict';

export async function runModeSwitchSmoke(evaluate, until, gecko) {
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const size = Number(process.env.MCMO_SWITCH_COUNT || 512);
    const turns = Number(process.env.MCMO_SWITCH_RUNS || 3);
    const meta = await run(async ({size, gecko}) => {
        newProject(gecko ? Formats.geckolib_model : Formats.free);
        if (settings.fps_limit) settings.fps_limit.value = 60;
        settings.painting_grid.value = true;
        settings.pixel_grid.value = false;
        const texture = new Texture({name: 'mode.png'}).add(false);
        texture.ctx.fillStyle = '#3794cb';
        texture.ctx.fillRect(0,0,16,16);
        texture.fromDataURL(texture.canvas.toDataURL());
        await texture.img.decode();
        texture.select();
        const cubes = [];
        let bone;
        for (let i = 0; i < size; i++) {
            const x = i % 32 - 16, y = Math.floor(i / 32);
            if (x === -16) bone = new Group({name: 'bone_' + y, origin: [0,y,0]}).init();
            const cube = new Cube({from: [x,y,0], to: [x+.95,y+.95,.95], origin: [0,y,0]}).addTo(bone).init();
            for (const face of Object.values(cube.faces)) {
                face.texture = texture.uuid;
                face.uv = [0,0,4,4];
            }
            cubes.push(cube);
        }
        if (gecko) new Locator({position: [0,2,2]}).addTo(bone).init();
        const preview = new Preview({id: 'mcmo_mode_switch', antialias: false});
        preview.fullscreen();
        preview.occupyTransformer();
        const native = preview.renderer.render;
        Canvas.updateAll();
        preview.controls.target.set(0,8,0);
        preview.camera.position.set(0,8,45);
        preview.controls.update();
        TickUpdates.Run();
        await Vue.nextTick();
        const events = [];
        Blockbench.on('unselect_mode', ({mode}) => events.push('-' + mode.id));
        Blockbench.on('select_mode', ({mode}) => events.push('+' + mode.id));
        const click = id => {
            const mode = Modes.options[id], el = Array.from(document.querySelectorAll('#mode_selector li'))
                .find(li => li.textContent.trim().endsWith(mode.name));
            if (!el) throw Error('Missing mode button ' + id);
            el.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0, buttons: 1}));
            if (Mode.selected !== mode || Project.mode !== id) throw Error('Mode switch failed ' + id);
        };
        window.modeTest = {cubes, texture, preview, native, events, click, original: Mode.prototype.select};
        return {size: cubes.length, version: Blockbench.version, format: Format.id};
    }, {size, gecko});
    console.log('Switch project', JSON.stringify(meta));
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled() && window.__mcmo_api.getStats().usingBuffers'), 'mode cache');
    const rows = await run(async turns => {
        const t = modeTest, {preview, cubes, events, click} = t;
        const rows = [], stats = () => window.__mcmo_api.getStats();
        const frame = () => {
            TickUpdates.Run();
            preview.render();
            Blockbench.dispatchEvent('render_frame', {});
        };
        frame();
        const sequence = ['paint','edit','animate','paint','animate','edit'];
        for (let n = 0; n <= turns; n++) for (const id of sequence) {
            const from = Mode.selected.id;
            const before = stats().edits;
            const sample = cubes[0].mesh.grid_box;
            events.length = 0;
            const start = performance.now();
            click(id);
            const after = performance.now();
            await Vue.nextTick();
            const vue = performance.now();
            // A hidden compositor can impose a full second of idle time.
            // Drive the first preview explicitly and time through submission.
            frame();
            const end = performance.now();
            const s = stats(), edits = s.edits;
            const grids = cubes.reduce((total, cube) => total + Number(cube.mesh.grid_box?.parent === cube.mesh), 0);
            rows.push({n, mode: from + '-' + id, click: after-start, vue: vue-after, frame: end-start, builds: edits.builds-before.builds,
                bounds: edits.boundsBuilds-before.boundsBuilds, updates: edits.updates-before.updates,
                grids, reused: sample && sample === cubes[0].mesh.grid_box, using: s.usingBuffers, active: s.activeCubes,
                events: events.join(), merged: !!s.merged, fallback: s.renderFallback, inactive: s.inactiveModes,
                restored: edits.gridRestores-before.gridRestores, refit: edits.modeRefits-before.modeRefits,
                resumed: edits.modeReuses-before.modeReuses});
            await new Promise(resolve => setTimeout(resolve, 18));
        }
        return rows;
    }, turns);
    console.log('Switch rows', JSON.stringify(rows));
    for (const mode of new Set(rows.map(r => r.mode))) {
        const set = rows.filter(r => r.mode === mode && r.n);
        const median = key => +set.map(r => r[key]).sort((a,b) => a-b)[set.length >> 1].toFixed(2);
        console.log('Median', mode, JSON.stringify({click: median('click'), vue: median('vue'), frame: median('frame'),
            builds: median('builds'), bounds: median('bounds')}));
    }
    for (const row of rows) {
        const [from,id] = row.mode.split('-');
        assert.equal(row.events, '-' + from + ',+' + id);
        assert.equal(row.grids, id === 'paint' ? meta.size : 0);
        const nativePaint = gecko && id === 'paint' && row.fallback === 'transparent_object';
        assert.ok(nativePaint || (row.using && row.active === meta.size && row.merged === (id === 'animate')), JSON.stringify(row));
        if (row.n && size >= 128 && size <= 1024 && !process.env.MCMO_SWITCH_PLUGIN) {
            assert.ok(row.inactive.length <= 2 && row.resumed === 1 && !row.builds && !row.bounds, JSON.stringify(row));
            if (id === 'paint') assert.ok(row.reused && row.restored === size, JSON.stringify(row));
        }
    }
    const checks = await run(async () => {
        const {cubes, preview, click, native, events} = modeTest;
        const {renderer, camera} = preview, gl = renderer.getContext();
        const stats = () => window.__mcmo_api.getStats();
        const pixels = () => {
            const bytes = new Uint8Array(384 * 256 * 4);
            gl.readPixels(0,0,384,256,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
            return new Uint32Array(bytes.buffer);
        };
        const rows = [];
        const draw = async name => {
            TickUpdates.Run();
            await Vue.nextTick();
            renderer.setPixelRatio(1);
            renderer.setSize(384,256,false);
            camera.aspect = 1.5;
            camera.updateProjectionMatrix();
            renderer.render(Canvas.scene, camera);
            const actual = pixels(), s = stats();
            native.call(renderer, Canvas.scene, camera);
            const expected = pixels();
            rows.push({name, diff: actual.reduce((n,v,i) => n + Number(v !== expected[i]), 0),
                selected: Project.selected_elements.length, using:s.usingBuffers, fallback:s.renderFallback,
                builds:s.edits.builds, error:gl.getError()});
        };
        const first = cubes[0], source = first.mesh;
        if (typeof SharedActions !== 'undefined' && SharedActions.runSpecific) SharedActions.runSpecific('select_all', 'outliner');
        else { for (const cube of cubes) cube.selectLow(); updateSelection(); }
        await draw('select');
        click('paint');
        await draw('paint selection');
        click('edit');
        await draw('edit selection');
        const selectedScans = stats().edits.modeSelectionSync;
        unselectAllElements();
        TickUpdates.Run();
        click('animate');
        const clip = new Animation({name: 'switch_test', length: 1}).add(true);
        clip.select();
        const bone = first.parent;
        const animator = clip.getBoneAnimator(bone).addToTimeline();
        for (const time of [0,1]) animator.addKeyframe({channel:'rotation',time,interpolation:'linear',
            data_points: [{x:0,y:time * 27,z:0}]});
        Timeline.setTime(.75);
        Animator.preview();
        await draw('animated pose');
        click('edit');
        await draw('default pose');
        events.length = 0;
        click('paint');
        click('animate');
        click('edit');
        const rapid = events.join();
        await draw('rapid return');
        const old = source.grid_box;
        if (first.box_uv) first.uv_offset[0] += 2;
        else first.faces.north.uv[2] += 2;
        first.preview_controller.updateUV(first);
        click('paint');
        await draw('edited UV');
        const changedGrid = source.grid_box && source.grid_box !== old && source.grid_box.parent === source;
        click('edit');
        await draw('updated edit');
        const prevGrid = source.grid_box;
        let observed = 0;
        const controller = Cube.preview_controller;
        const observer = ({element}) => { if (element === first) observed++; };
        controller.on('update_painting_grid', observer);
        try { click('paint'); }
        finally { controller.removeListener('update_painting_grid', observer); }
        await draw('custom listener');
        const notified = observed > 0 && prevGrid !== source.grid_box;
        click('edit');
        await draw('restored edit');
        return {rows, rapid, selectedScans, changedGrid: !!changedGrid, notified, mesh: first.mesh === source,
            arrays: !Object.hasOwn(Project.elements,'forEach') && !Object.hasOwn(Project.elements,'includes')};
    });
    console.log('Switch checks', JSON.stringify(checks));
    assert.ok(checks.mesh && checks.arrays && checks.changedGrid && checks.notified, JSON.stringify(checks));
    assert.equal(checks.rapid, '-edit,+paint,-paint,+animate,-animate,+edit');
    if (!gecko) assert.ok(checks.rows.slice(0,3).every(r => r.selected === size), JSON.stringify(checks));
    if (!gecko && size >= 128 && meta.version === '5.2.4' && !process.env.MCMO_SWITCH_PLUGIN) {
        assert.ok(checks.selectedScans >= 2, JSON.stringify(checks));
    }
    for (const row of checks.rows) {
        assert.ok(!row.error && !row.diff && (row.using || (gecko && row.fallback === 'transparent_object')), JSON.stringify(row));
    }
    await evaluate('BarItems.mcmo_restore_model.click()');
    await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore original mode hooks');
    assert.ok(await evaluate('Mode.prototype.select === modeTest.original && modeTest.preview.renderer.render === modeTest.native'));
}
