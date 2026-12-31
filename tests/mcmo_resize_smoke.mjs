import assert from 'node:assert/strict';

export async function runResizeSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    await run(async () => {
        newProject(Formats.free);
        new Cube({from: [0,0,0], to: [2,2,2]}).init();
        TickUpdates.Run();
        await Vue.nextTick();
        updateInterface();
        BarItems.mcmo_optimize_model.click();
    });
    await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'resize optimization');
    const result = await run(async () => {
        const edits = () => window.__mcmo_api.getStats().edits;
        const right = Interface.Resizers.right, node = right.node;
        const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
        const send = (type, x, pointerId = 41, line = right) => {
            const target = type === 'pointerdown' ? line.node : document;
            target.dispatchEvent(new PointerEvent(type, {bubbles: true, button: 0, pointerType: 'mouse',
                pointerId, isPrimary: true, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: x}));
        };
        await frame();
        const preview = Preview.all.find(p => p.canvas.isConnected);
        const renderer = preview.renderer, size = renderer.setSize;
        let resizes = 0, buffers = 0, moves = 0;
        const listener = Blockbench.on('resize_window', () => resizes++);
        const countMove = () => moves++;
        document.addEventListener('pointermove', countMove);
        renderer.setSize = function(...args) { buffers++; return size.apply(this, args); };
        const screen = Interface.work_screen;
        const start = right.get(), oldCss = screen.style.gridTemplateColumns;
        const state = () => ({resizes, buffers, moves, width: right.get(), stored: Interface.getModeData().right_bar_width,
            live: Interface.right_bar.getBoundingClientRect().width, transform: node.style.transform,
            previews: edits().resizePreviews, commits: edits().resizeCommits, seen: edits().resizeMoves,
            dragging: node.classList.contains('dragging')});
        try {
            send('pointerdown', 500);
            for (let i = 1; i <= 40; i++) send('pointermove', 500 - i);
            send('pointerup', 250, 42);
            await frame();
            const during = state();
            send('pointermove', 454);
            send('pointerup', 452);
            const end = state();
            const committed = screen.style.gridTemplateColumns;
            send('pointerdown', 500);
            send('pointermove', 320);
            await frame();
            send('pointercancel', 320);
            const cancel = state();
            const restored = committed === screen.style.gridTemplateColumns;
            send('pointerdown', 500);
            send('pointermove', 560);
            window.dispatchEvent(new Event('blur'));
            const blur = state();
            node.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
            const reset = state();
            const left = Interface.Resizers.left;
            send('pointerdown', 300, 41, left);
            send('pointermove', 351);
            await frame();
            const leftPreview = left.node.style.transform;
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
            const escape = !left.node.style.transform && !left.node.classList.contains('dragging');
            const exercise = async (id, delta) => {
                const line = Interface.Resizers[id];
                const before = line.get(), last = edits().resizeCommits, start = resizes;
                send('pointerdown', 500, 41, line);
                send('pointermove', 500 + delta);
                await frame();
                const preview = !!line.node.style.transform && before === line.get() && start === resizes;
                send('pointerup', 500 + delta);
                const after = line.get();
                const commit = edits().resizeCommits - last;
                return {id, before, after, preview, commit};
            };
            const other = [];
            other.push(await exercise('right', -55), await exercise('right', 50));
            const collapse = await exercise('right', 600);
            node.dispatchEvent(new MouseEvent('dblclick', {bubbles:true}));
            Preview.split_screen.setMode('double_vertical');
            other.push(await exercise('quad_view_x', 49));
            Preview.split_screen.setMode('single');
            Modes.options.animate.select();
            TickUpdates.Run();
            await Vue.nextTick();
            updateInterface();
            other.push(await exercise('timeline_head', 54));
            if (Interface.getBottomPanel() && !Interface.getBottomPanel().folded) other.push(await exercise('bottom', -33));
            Modes.options.edit.select();
            TickUpdates.Run();
            await Vue.nextTick();
            updateInterface();
            send('pointerdown', 500);
            send('pointermove', 450);
            await frame();
            const active = node.style.transform;
            BarItems.mcmo_restore_model.click();
            for (let i = 0; i < 8 && window.__mcmo_api.isEnabled(); i++) await frame();
            return {start, during, end, cancel, blur, restored, reset, leftPreview, escape, active, other, collapse,
                unloaded: !window.__mcmo_api.isEnabled() && !node.style.transform && !node.classList.contains('dragging') &&
                    screen.style.gridTemplateColumns === oldCss, defaultWidth: Interface.default_data.right_bar_width};
        } finally {
            renderer.setSize = size;
            listener.delete();
            document.removeEventListener('pointermove', countMove);
        }
    });
    console.log('Resize', JSON.stringify(result));
    const {start, during, end, cancel, blur, reset} = result;
    assert.ok(during.dragging && during.width === start && during.stored === start && during.transform &&
        during.live === start + 40 && during.previews === 1 && during.moves === 40 && during.seen === 40 &&
        !during.resizes && !during.buffers);
    assert.ok(end.width === start + 48 && end.stored === end.width && end.commits === 1 &&
        end.resizes === 1 && !end.dragging && !end.transform && end.buffers > 0);
    for (const row of [cancel, blur]) assert.ok(row.width === end.width && !row.dragging &&
        row.commits === 1 && !row.transform && row.resizes === end.resizes);
    assert.ok(result.restored && result.leftPreview && result.escape && result.active && result.unloaded);
    assert.equal(reset.width, result.defaultWidth);
    assert.equal(result.other[1].after, result.defaultWidth);
    assert.equal(result.collapse.after, 0);
    for (const row of result.other.concat(result.collapse)) {
        assert.ok(row.preview && row.before !== row.after && row.commit === 1, JSON.stringify(row));
    }
}
