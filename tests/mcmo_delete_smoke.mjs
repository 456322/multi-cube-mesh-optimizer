import assert from 'node:assert/strict';

export async function runDeleteSmoke(evaluate, until) {
    if (!await evaluate('parseInt(Blockbench.version) >= 5')) return {skipped: 'legacy deletion'};
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    async function exercise(optimized) {
        try {
            await run(() => {
                const t = window.mcmoDeleteTest = {previous: Project, panel: Prop.active_panel,
                    undoSelections: settings.undo_selections.value, preview: Preview.selected};
                newProject(Formats.free);
                t.project = Project;
                settings.undo_selections.value = false;
                Prop.active_panel = 'preview';
                t.handler = SharedActions.actions.delete.find(a => a.subject === 'outliner');
                t.original = t.handler.run;
                t.draw = () => Preview.selected.renderer.render(Canvas.scene, Preview.selected.camera);
                for (let n = 0; n < 2; n++) {
                    const root = new Group({name: 'root_' + n}).init();
                    const parent = new Group({name: 'child_' + n}).addTo(root).init();
                    for (let i = 0; i < 768; i++) {
                        const id = n * 768 + i;
                        const from = [i % 32, (i / 32 | 0), n * 4];
                        new Cube({name: 'c_' + id, from, to: from.map(x => x + .5),
                            faces: {north: {uv: [0, 1, id % 16, 3]}}}).addTo(parent).init();
                    }
                }
                t.ids = new Map([...Project.elements, ...Group.all].map(node => [node.name, node.uuid]));
                Canvas.updateAll();
                TickUpdates.Run();
                t.draw();
            });
            if (optimized) {
                await evaluate('BarItems.mcmo_optimize_model.click()');
                await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'delete optimization');
            }
            const result = await run(async optimized => {
                const t = mcmoDeleteTest;
                const check = (ok, msg) => { if (!ok) throw Error(msg); };
                const stats = () => window.__mcmo_api.getStats();
                const rows = [];
                const snapshot = () => {
                    const tree = nodes => nodes.map(node => node instanceof Group ?
                        [node.name, tree(node.children)] : node.name);
                    const selected = new Set(Outliner.selected);
                    const elements = new Set(Project.elements);
                    const visit = nodes => {
                        for (const n of nodes) {
                            check(t.ids.get(n.name) === n.uuid && OutlinerNode.uuids[n.uuid] === n &&
                                n.mesh === Project.nodes_3d[n.uuid], 'invalid UUID or mesh for ' + n.name);
                            if (n instanceof Group) visit(n.children);
                            else {
                                check(elements.delete(n) && n.selected === selected.has(n) && n.mesh.parent === n.parent.mesh,
                                    'stale selection, list or parent for ' + n.name);
                                check(n.faces.north.uv[2] === Number(n.name.slice(2)) % 16, 'changed UV ' + n.name);
                            }
                        }
                    };
                    visit(Outliner.root);
                    check(!elements.size && selected.size === Outliner.selected.length, 'orphan or duplicate entry');
                    return [tree(Outliner.root), Project.elements.map(c => c.name), Outliner.selected.map(c => c.name),
                        Group.all.map(g => g.name), Group.multi_selected.map(g => g.name)];
                };
                const flush = async () => {
                    TickUpdates.Run();
                    await Vue.nextTick();
                    t.draw();
                    if (optimized) check(stats().cachedCubes === Project.elements.length, 'stale Cube cache');
                };
                for (const label of ['single', 'scattered', 'group', 'all', 'listener', 'watcher']) {
                    unselectAllElements();
                    if (label === 'group') Group.all.find(g => g.name === 'root_0').select();
                    else for (const c of Project.elements) {
                        const index = +c.name.slice(2);
                        if (label === 'all' || (label === 'single' ? index === 41 :
                            (label === 'listener' || label === 'watcher') ? index < 128 : index % 2 === 1)) c.markAsSelected();
                    }
                    updateSelection();
                    await flush();
                    const before = stats().edits?.builds, index = Undo.index;
                    const ids = Outliner.selected.map(c => c.uuid), refs = [Project.elements, Outliner.selected];
                    check(ids.length === ({single: 1, scattered: 768, group: 768, all: 1536, listener: 128, watcher: 128})[label],
                        'unexpected selection for ' + label);
                    const controller = Cube.preview_controller;
                    let notified = 0;
                    const listener = ({element}) => {
                        check(Project.elements.includes(element) && !Outliner.selected.includes(element) &&
                            Project.elements.length === 1536 - notified, 'callback saw stale list state');
                        notified++;
                    };
                    if (label === 'listener') controller.on('remove', listener);
                    const vm = label === 'watcher' && new Vue();
                    let watched;
                    if (vm) {
                        const cube = Outliner.selected[60];
                        vm.$watch(() => cube.selected, () => {
                            watched = [Outliner.selected.includes(cube), Project.elements.length];
                        }, {sync: true});
                    }
                    const start = performance.now();
                    try {
                        check(SharedActions.runSpecific('delete', 'outliner'), 'delete action did not run');
                    } finally {
                        if (label === 'listener') controller.removeListener('remove', listener);
                        if (vm) vm.$destroy();
                    }
                    const ms = +(performance.now() - start).toFixed(2);
                    if (label === 'listener') check(notified === 128, 'lost native remove events');
                    if (vm) check(watched && !watched[0] && watched[1] === 1536 - 60,
                        'sync observer saw stale arrays ' + JSON.stringify(watched));
                    check(Project.elements === refs[0] && Outliner.selected === refs[1] &&
                        !ids.some(id => OutlinerNode.uuids[id] || Project.nodes_3d[id]) &&
                        !Undo.current_save && Undo.index === index + 1, label + ' invalid delete transaction');
                    await flush();
                    const frameMs = +(performance.now() - start).toFixed(2);
                    const builds = optimized ? stats().edits.builds - before : null;
                    const removed = snapshot();
                    Undo.undo();
                    await flush();
                    check(Undo.index === index && Project.elements.length === 1536, label + ' failed to undo');
                    const restored = snapshot();
                    Undo.redo();
                    await flush();
                    check(Undo.index === index + 1, label + ' failed to redo');
                    const redone = snapshot();
                    rows.push({label, ms, frameMs, count: ids.length, builds, removed, restored, redone});
                    Undo.undo();
                    await flush();
                }
                return {rows, edits: stats().edits};
            }, optimized);
            if (optimized) {
                await evaluate('BarItems.mcmo_restore_model.click()');
                await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore delete action');
                assert.ok(await evaluate('mcmoDeleteTest.handler.run === mcmoDeleteTest.original'));
            }
            return result;
        } finally {
            await run(async () => {
                const t = window.mcmoDeleteTest;
                if (!t) return;
                if (t.project === Project && window.__mcmo_api.isEnabled()) BarItems.mcmo_restore_model.click();
                settings.undo_selections.value = t.undoSelections;
                await t.project?.close(true);
                t.previous?.select?.();
                Prop.active_panel = t.panel;
                delete window.mcmoDeleteTest;
            });
        }
    }
    const native = await exercise(false), fast = await exercise(true);
    const rows = fast.rows.map((r, i) => {
        const other = native.rows[i];
        for (const key of ['removed', 'restored', 'redone']) {
            assert.deepEqual(r[key], other[key], r.label + ' ' + key + ' diverged from native');
        }
        if (r.label !== 'group') assert.equal(r.builds, 0, 'unnecessary rebuild on ' + r.label);
        return {label: r.label, count: r.count, native: other.ms, optimized: r.ms, builds: r.builds,
            nativeFrame: other.frameMs, optimizedFrame: r.frameMs};
    });
    assert.equal(fast.edits.deleteActions, 3);
    assert.equal(fast.edits.deleteGroups, 2);
    assert.equal(fast.edits.deleteCubes, 3072);
    assert.ok(fast.edits.deleteCompactions > 0 && fast.edits.deleteDeferredRemovals >= 3072);
    return {rows, edits: fast.edits, restored: true};
}
