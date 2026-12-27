import assert from 'node:assert/strict';

// Exercise Blink's native range drag and Blockbench's normal render loop.
export async function runBedrockScaleSmoke(evaluate, until, request) {
    if (!await evaluate('!!window.ModelScaler?.dialog && !!Formats.bedrock')) {
        return {skipped: 'legacy scale dialog'};
    }
    const run = (fn, arg) => evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg) + ')');
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const fractions = [.30, .40, .49, .44, .34, .22, .37, .29];

    async function drag() {
        const {left, top, width, height} = await run(async fractions => {
            // The stock dialog repositions itself from a timer on open.
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const t = mcmoBedrockScale;
            const range = t.dialog.object.querySelector('input[type="range"]#scale');
            t.check(range, 'Native scale range is missing');
            const {left, top, width, height} = range.getBoundingClientRect();
            for (const fraction of fractions) {
                const x = Math.round(left + width * fraction), y = Math.round(top + height / 2);
                t.check(document.elementFromPoint(x, y) === range, 'The scale slider is covered or clipped');
            }
            t.drag = {events: [], pending: null};
            const input = event => {
                if (!event.isTrusted) return;
                const sample = {ratio: range.valueAsNumber, at: performance.now()};
                t.drag.events.push(sample);
                t.drag.pending = sample;
            };
            range.addEventListener('input', input, true);
            t.stopInput = () => {
                range.removeEventListener('input', input, true);
                t.stopInput = null;
            };
            return {left, top, width, height};
        }, fractions);
        const y = Math.round(top + height / 2);
        let x = Math.round(left + width * fractions[0]);
        const pointer = (type, button, buttons) => request('Input.dispatchMouseEvent', {
            type, x, y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1
        });
        await pointer('mouseMoved', 'none', 0);
        try {
            await pointer('mousePressed', 'left', 1);
            for (const fraction of fractions.slice(1)) {
                await delay(8);
                x = Math.round(left + width * fraction);
                await pointer('mouseMoved', 'left', 1);
            }
            // The last input must reach a draw while the pointer is still held.
            await until(() => evaluate('mcmoBedrockScale.drag.events.at(-1)?.submitted !== undefined'),
                'WebGL to submit the last position of the Bedrock scale drag');
        } finally {
            await pointer('mouseReleased', 'left', 0);
        }
        return run(() => {
            const t = mcmoBedrockScale, {events} = t.drag;
            t.stopInput();
            t.drag = null;
            const drawn = events.filter(event => event.submitted !== undefined);
            const ms = drawn.map(event => event.submitted - event.at).sort((a, b) => a - b);
            const ratio = t.dialog.getFormResult().scale;
            t.check(events.length >= 5 && new Set(drawn.map(event => event.ratio)).size >= 3,
                'Expected multiple trusted scale inputs to reach separate WebGL draws: ' + JSON.stringify(events));
            t.check(events.at(-1).ratio === ratio && drawn.at(-1) === events.at(-1),
                'The final form value did not reach the viewport');
            const q = p => +ms[Math.ceil(ms.length * p) - 1].toFixed(2);
            return {ratio, inputs: events.length, submitted: drawn.length, batched: drawn.filter(e => e.batched).length,
                toSubmitMs: {median: q(.5), p95: q(.95), max: q(1)}};
        });
    }

    function open(mode) {
        return run(mode => {
            const t = mcmoBedrockScale;
            if (mode !== 'native') t.check(t.stats().bulkActive, 'Selected Bedrock model did not enter the bulk draw');
            t.refs = t.cubes.map(c => {
                const g = c.mesh.geometry;
                return [g, g.attributes.position.version, g.attributes.uv.version];
            });
            t.before = t.snapshot();
            t.index = Undo.index;
            t.historyLength = Undo.history.length;
            t.beforeStats = t.stats().edits;
            const start = performance.now();
            BarItems.scale.click();
            const openMs = +(performance.now() - start).toFixed(2);
            const openUpdates = t.updates();
            t.check(Dialog.open === t.dialog && Undo.index === t.index && Outliner.selected === t.selection,
                'The scale dialog did not open over the same selection');
            if (mode !== 'native') {
                t.check(t.dialog.object.querySelector('[data-mcmo-scale="gpu"]') && t.stats().edits.scaleMode === 'gpu',
                    'Missing GPU preview indicator: ' + t.stats().edits.scaleFallback);
                t.check(openUpdates === 0 && t.snapshot() === t.before,
                    'Opening the scale dialog changed Cube geometry or UVs: ' + openUpdates);
            }
            return {openMs, openUpdates};
        }, mode);
    }

    function close(mode) {
        return run(mode => {
            const t = mcmoBedrockScale;
            const optimized = mode !== 'native';
            const updates = t.updates(), during = t.stats();
            if (optimized) {
                t.check(updates === 0 && t.snapshot() === t.before && Undo.index === t.index &&
                    Outliner.selected === t.selection && during.bulkActive &&
                    during.edits.scalePreviews > t.beforeStats.scalePreviews,
                    'Bedrock drag changed model data or failed to preview: ' + JSON.stringify({updates, edits: during.edits}));
            } else {
                t.check(updates === t.cubes.length && t.snapshot() !== t.before,
                    'The native scale baseline did not update the Cubes');
            }
            const start = performance.now();
            if (mode === 'cancel') t.dialog.cancel();
            else t.dialog.confirm();
            const closeMs = +(performance.now() - start).toFixed(2);
            const closeUpdates = t.updates();
            t.check(Dialog.open !== t.dialog && !Undo.current_save,
                'Closing the scale dialog left an open transaction');
            if (mode === 'cancel') {
                t.check(closeUpdates === 0 && Undo.index === t.index && Undo.history.length === t.historyLength &&
                    t.snapshot() === t.before, 'Cancelling scale rewrote geometry or changed the model or Undo history');
            } else {
                t.check(Undo.index === t.index + 1 && Undo.history[t.index].action === 'Scale model',
                    'Confirming scale did not record exactly one edit');
                const after = t.snapshot();
                t.check(after !== t.before && t.cubes.every(c => c.box_uv && c.autouv === 0),
                    'Committed scale did not update the model with the native UV rules');
                if (optimized) t.check(after === t.native, 'Committed Bedrock geometry or UV differs from native scale');
                else t.native = after;
                Undo.undo();
                t.check(Undo.index === t.index && t.snapshot() === t.before, 'Undo failed to restore the Bedrock model');
                Undo.redo();
                t.check(Undo.index === t.index + 1 && t.snapshot() === after, 'Redo failed to restore applied scale');
                Undo.undo();
            }
            return {updates, closeMs, closeUpdates};
        }, mode);
    }

    try {
        const fixture = await run(() => {
            const previous = Project, previousPreview = Preview.selected;
            const preview = main_preview, {renderer} = preview, {capabilities} = renderer;
            if (!capabilities.isWebGL2 || capabilities.maxVertexUniforms < 320 ||
                !capabilities.maxVertexTextures || capabilities.maxTextureSize < 768) {
                return {skipped: 'required WebGL 2 limits unavailable'};
            }
            newProject(Formats.bedrock);
            const t = window.mcmoBedrockScale = {
                previous, previousPreview, project: Project, preview, renderer, dialog: ModelScaler.dialog,
                gizmos: Canvas.show_gizmos, fpsLimit: settings.fps_limit.value,
                settingsBefore: ['background_rendering', 'undo_selections', 'constant_outlines', 'pixel_grid']
                    .filter(key => settings[key]).map(key => [key, settings[key].value]),
                check(ok, message) { if (!ok) throw new Error(message); },
                stats: () => window.__mcmo_api.getStats()
            };
            for (const [key] of t.settingsBefore) settings[key].value = key === 'background_rendering';
            Canvas.show_gizmos = true;
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            preview.controls.target.set(0, 11, 0);
            preview.camera.position.set(31, 24, 64);
            preview.controls.update();
            BarItems.move_tool.select();
            t.cubes = [];
            t.groups = [];
            for (let rootIndex = 0; rootIndex < 3; rootIndex++) {
                const z = (rootIndex - 1) * 5;
                const root = new Group({name: 'Root ' + rootIndex, origin: [0, 8, z], isOpen: true}).init();
                t.groups.push(root);
                for (let branch = 0; branch < 12; branch++) {
                    const offset = (branch % 3 - 1) * 9, y = 2 + Math.floor(branch / 3) * 4.5;
                    const group = new Group({name: 'Layer ' + rootIndex + ' ' + branch, isOpen: true,
                        origin: [offset, y, z], rotation: [0, 0, branch % 2 ? 10 : -10]}).addTo(root).init();
                    t.groups.push(group);
                    for (let i = 0; i < 32; i++) {
                        const from = [offset + (i % 8 - 4), y + (i >> 3), z];
                        const to = from.map(v => v + .75), origin = from.map(v => v + .375);
                        t.cubes.push(new Cube({name: 'Scale_' + t.cubes.length, color: 0, from, to, origin,
                            rotation: [0, 0, i % 2 ? 7.5 : 0], autouv: 1, box_uv: true}).addTo(group).init());
                    }
                }
            }
            const cubeMeshes = new Set(t.cubes.map(c => c.mesh));
            t.snapshot = () => JSON.stringify([
                t.groups.map(group => [group.uuid, group.origin]),
                t.cubes.map(cube => {
                    t.check(cube.mesh === Project.nodes_3d[cube.uuid] && cubeMeshes.has(cube.mesh) &&
                        cube.mesh.parent === cube.parent.mesh, 'Scaling replaced a Cube or changed its parent');
                    return [cube.from, cube.to, cube.origin, cube.autouv, cube.uv_offset,
                        Object.values(cube.faces).map(f => f.uv)];
                })
            ]);
            t.updates = () => t.cubes.reduce((n, c, i) => {
                const g = c.mesh.geometry, [old, position, uv] = t.refs[i];
                return n + Number(g !== old || g.attributes.position.version !== position || g.attributes.uv.version !== uv);
            }, 0);
            t.frame = () => renderer.info.render.frame;
            const render = renderer.renderBufferDirect;
            const direct = renderer.renderBufferDirect = function(camera, scene, geometry, material, object) {
                const result = render.apply(this, arguments);
                const sample = t.drag?.pending;
                if (sample && camera === preview.camera && geometry.drawRange.count !== 0) {
                    const batched = object.userData.mcmo_selection === 'body';
                    if (batched || cubeMeshes.has(object)) {
                        sample.submitted = performance.now();
                        sample.batched = batched;
                        t.drag.pending = null;
                    }
                }
                return result;
            };
            t.restoreRender = () => {
                if (renderer.renderBufferDirect === direct) renderer.renderBufferDirect = render;
            };
            Canvas.updateAll();
            document.activeElement?.blur();
            setActivePanel('preview');
            t.selection = Outliner.selected;
            return {cubes: t.cubes.length, groups: t.groups.length, fpsLimit: t.fpsLimit};
        });
        if (fixture.skipped) return fixture;
        const waitForFrame = async () => {
            const frame = await evaluate('mcmoBedrockScale.frame()');
            await until(() => evaluate('mcmoBedrockScale.frame() > ' + frame), 'Bedrock viewport frame');
        };
        // Use the default select-all shortcut, including the platform's modifier.
        const modifiers = await evaluate('BarItems.select_all.keybind.meta ? 4 : 2');
        const key = {key: 'a', code: 'KeyA', modifiers, windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65};
        const selectAll = async () => {
            await evaluate("document.activeElement?.blur(); setActivePanel('preview')");
            await request('Input.dispatchKeyEvent', {...key, type: 'rawKeyDown'});
            await request('Input.dispatchKeyEvent', {...key, type: 'keyUp', modifiers: 0});
            await until(() => evaluate('Outliner.selected.length === ' + fixture.cubes + ' && !TickUpdates.selection'),
                'Ctrl+A to select all Bedrock Cubes');
        };
        await waitForFrame();
        await selectAll();
        const native = {...await open('native'), ...await drag(), ...await close('native')};
        assert.equal(native.batched, 0, 'Native timing baseline used a plugin batch');

        await evaluate('BarItems.unselect_all.click()');
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'enable Bedrock optimization');
        await selectAll();
        await until(() => evaluate('window.__mcmo_api.getStats().bulkActive'), 'batch optimized Ctrl+A selection');
        await waitForFrame();
        const cancel = {...await open('cancel'), ...await drag(), ...await close('cancel')};
        await waitForFrame();
        const apply = {...await open('apply'), ...await drag(), ...await close('apply')};
        assert.equal(cancel.batched, cancel.submitted, 'Cancel case did not render every input through the VBO');
        assert.equal(apply.batched, apply.submitted, 'Apply case did not render every input through the VBO');
        assert.equal(apply.ratio, native.ratio, 'Native and optimized pointer drags produced different final ratios');
        // Cancelling the unmodified host dialog leaves a dangling current_save
        // on 5.2.2. The next Ctrl+A scale must not stay in native mode.
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore before native cancellation');
        const pendingAfterCancel = await run(() => {
            BarItems.scale.click();
            ModelScaler.dialog.cancel();
            return !!Undo.current_save;
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled() && window.__mcmo_api.getStats().bulkActive'),
            're-enable after native cancellation');
        const reopened = {...await open('cancel'), ...await drag(), ...await close('cancel')};
        assert.equal(reopened.batched, reopened.submitted, 'A cancelled native scale blocked subsequent previews');
        assert.equal(await evaluate('Preview.selected.renderer.getContext().getError()'), 0,
            'Bedrock scale drag produced a WebGL error');
        return {...fixture, native, cancel, apply, pendingAfterCancel, reopened};
    } finally {
        await run(async () => {
            const t = window.mcmoBedrockScale;
            if (!t) return;
            t.stopInput?.();
            t.drag = null;
            t.restoreRender?.();
            if (Dialog.open === t.dialog) t.dialog.cancel();
            if (Project === t.project && Undo.current_save) Undo.cancelEdit(false);
            if (Project === t.project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            for (const [key, value] of t.settingsBefore) settings[key].value = value;
            Canvas.show_gizmos = t.gizmos;
            await t.project.close(true);
            t.previous?.select?.();
            t.previousPreview?.fullscreen();
            t.previousPreview?.occupyTransformer();
            delete window.mcmoBedrockScale;
        });
    }
}
