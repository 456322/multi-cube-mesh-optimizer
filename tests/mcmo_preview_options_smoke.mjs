import assert from 'node:assert/strict';

export async function runPreviewOptionsSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    try {
        await run(() => {
            const t = window.mcmoPreviewOptionsTest = {
                previousProject: Project, previousPreview: Preview.selected,
                settings: ['pixel_grid', 'constant_outlines', 'grids', 'ground_plane', 'shading',
                    'preview_checkerboard', 'origin_size'].filter(key => settings[key])
                    .map(key => [key, settings[key].value]),
                gizmos: Canvas.show_gizmos, markers: Canvas.show_element_markers,
                previousScene: typeof PreviewScene !== 'undefined' ? PreviewScene.active : null,
                background: document.body.style.getPropertyValue('--custom-preview-background'),
                backgroundValue: StateMemory.get?.('viewport_background_color')
            };
            newProject(Formats.free);
            t.project = Project;
            t.previousScene?.unselect();
            const preview = t.preview = new Preview({id: 'mcmo_preview_options_smoke', antialias: false});
            preview.fullscreen();
            preview.occupyTransformer();
            preview.setProjectionMode(false);
            preview.controls.target.set(0, 15, 0);
            preview.camera.position.set(33, 38, 83);
            preview.controls.update();
            const renderer = t.renderer = preview.renderer;
            t.original = renderer.render;
            t.css = preview.css_renderer?.render;
            const gl = renderer.getContext();
            const set = (key, value) => settings[key]?.set(value);
            for (const key of ['pixel_grid', 'constant_outlines', 'grids', 'ground_plane']) set(key, false);
            set('shading', true);
            set('origin_size', 4);
            if (typeof t.gizmos === 'boolean') Canvas.show_gizmos = true;
            if (typeof t.markers === 'boolean') Canvas.show_element_markers = true;
            BarItems.move_tool.select();
            t.view = mode => {
                if (!BarItems.view_mode.options[mode]) return false;
                BarItems.view_mode.set(mode);
                BarItems.view_mode.onChange();
                TickUpdates.Run();
                return Project.view_mode === mode;
            };
            t.dialog = typeof ViewOptionsDialog !== 'undefined' ? ViewOptionsDialog : null;
            t.configure = options => {
                if (t.dialog) {
                    t.dialog.show();
                    try { t.dialog.setFormValues(options); } finally { t.dialog.hide(); }
                } else {
                    for (const [key, value] of Object.entries(options)) set(key, value);
                }
                TickUpdates.Run();
            };

            const texture = new Texture({name: 'mcmo-preview-options.png'}).add(false);
            texture.width = texture.height = 16;
            texture.ctx.fillStyle = '#2367bb';
            texture.ctx.fillRect(0, 0, 16, 16);
            texture.ctx.fillStyle = '#ed9841';
            texture.ctx.fillRect(8, 0, 8, 16);
            texture.getMaterial().uniforms.map.value.needsUpdate = true;
            const bone = new Group({name: 'Preview options', origin: [0, 0, 0]}).init();
            const cubes = t.cubes = [];
            for (let i = 0; i < 144; i++) {
                const from = [(i % 12) * 3.5 - 20, 3 + (i / 12 | 0) * 2.5, (i % 4) * .5];
                const cube = new Cube({from, to: from.map(n => n + 1.75), origin: [0, 0, 0],
                    box_uv: false, autouv: 0, color: i % 3}).addTo(bone).init();
                for (const face of Object.values(cube.faces)) {
                    face.texture = texture.uuid;
                    face.uv = [0, 0, 8, 8];
                }
                cubes.push(cube);
            }
            t.view('textured');
            Canvas.updateAll();
            TickUpdates.Run();
            const tree = cubes.map(c => [c.mesh, c.mesh.outline]);
            t.intact = () => cubes.every((c, i) => {
                const [mesh, outline] = tree[i];
                return c.mesh === mesh && mesh.parent === bone.mesh && mesh.outline === outline &&
                    outline.parent === mesh && mesh.visible === c.visibility && !mesh.userData.mcmo_vbo;
            });
            t.cases = [];
            let previous;
            const pixels = () => {
                const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                if (w !== 384 || h !== 256) throw new Error('Unexpected preview options viewport size');
                const data = new Uint32Array(w * h);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
                return data;
            };
            const difference = (a, b) => a.reduce((n, p, i) => n + Number(p !== b[i]), 0);
            t.compare = (name, requireBuffers = true) => {
                const camera = preview.camera;
                if (gl.drawingBufferWidth !== 384 || gl.drawingBufferHeight !== 256) {
                    renderer.setPixelRatio(1);
                    renderer.setSize(384, 256, false);
                }
                if (camera.isPerspectiveCamera) {
                    camera.aspect = 1.5;
                    camera.updateProjectionMatrix();
                }
                renderer.render(Canvas.scene, camera);
                const {usingBuffers, cachedCubes, activeCubes, edits} = window.__mcmo_api.getStats();
                const {calls} = renderer.info.render;
                const optimized = pixels();
                // Take the optimized reading before the native draw can
                // refresh any world matrices the cached view should update.
                t.original.call(renderer, Canvas.scene, camera);
                t.cases.push({name, view: Project.view_mode, requireBuffers, usingBuffers, cachedCubes, activeCubes, calls,
                    nativeCalls: renderer.info.render.calls, builds: edits?.builds, different: difference(optimized, pixels()),
                    changed: previous ? difference(optimized, previous) : 0,
                    visible: optimized.some(p => p !== optimized[0])});
                previous = optimized;
            };
        });
        await evaluate('BarItems.mcmo_optimize_model.click()');
        await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'preview options optimization');
        const result = await run(() => {
            const t = mcmoPreviewOptionsTest, {preview, cubes, compare, configure, view} = t;
            const cube = cubes[125];
            const flags = {};
            const modern = Number(Blockbench.version.split('.')[0]) >= 5;
            for (const mode of ['textured', 'solid', 'colored_solid', 'normal', 'uv', 'wireframe']) {
                if (view(mode)) compare(mode, mode !== 'wireframe' || modern);
            }
            cube.select();
            TickUpdates.Run();
            compare('wireframe selection', modern);
            cube.to[1] += 1;
            cube.preview_controller.updateGeometry(cube);
            compare('wireframe geometry edit', modern);
            cube.visibility = false;
            cube.preview_controller.updateVisibility(cube);
            compare('wireframe cube hidden', modern);
            cube.visibility = true;
            cube.preview_controller.updateVisibility(cube);
            cube.to[1] -= 1;
            cube.preview_controller.updateGeometry(cube);
            unselectAllElements();
            TickUpdates.Run();
            view('textured');
            compare('back to textured');
            cube.faces.south.uv = [8, 0, 16, 8];
            cube.preview_controller.updateUV(cube);
            compare('texture UV edit');

            view('solid');
            compare('solid options baseline');
            configure({pixel_grid: true});
            flags.pixelGrid = settings.pixel_grid.value &&
                cube.mesh.grid_box?.parent === cube.mesh && cube.mesh.grid_box.geometry.attributes.position.count > 0;
            compare('pixel grid enabled', modern);
            configure({pixel_grid: false});
            flags.pixelGridRemoved = cube.mesh.grid_box?.parent !== cube.mesh;
            compare('pixel grid disabled');
            if (settings.constant_outlines) {
                settings.constant_outlines.set(true);
                TickUpdates.Run();
                flags.constantOutline = cubes.every(c => c.mesh.outline.visible);
                compare('constant outlines enabled');
                cube.select();
                TickUpdates.Run();
                flags.outlineMaterials = cube.mesh.outline.material === Canvas.outlineMaterial &&
                    cubes[0].mesh.outline.material === Canvas.outlineUnselectedMaterial;
                compare('constant outlines selection');
                configure({pixel_grid: true});
                compare('constant outlines and pixel grid');
                Canvas.withoutGizmos(() => compare('clean screenshot', false));
                flags.screenshotCaptured = t.cases.at(-1).name === 'clean screenshot';
                compare('finish screenshot');
                settings.constant_outlines.set(false);
                configure({pixel_grid: false});
            }
            cube.select();
            TickUpdates.Run();
            if (t.dialog && typeof Canvas.show_gizmos === 'boolean') {
                compare('gizmo visible');
                configure({show_gizmos: false});
                flags.gizmoHidden = !Canvas.show_gizmos && !Transformer.visible && !Canvas.pivot_marker.parent;
                compare('gizmo hidden');
                configure({show_gizmos: true});
                flags.gizmoRestored = Canvas.show_gizmos && Transformer.visible;
                compare('gizmo restored');
            }
            unselectAllElements();
            TickUpdates.Run();
            configure({grids: true});
            compare('world grid enabled');
            configure({ground_plane: true});
            flags.floorVisible = Canvas.ground_plane.visible;
            compare('ground enabled');
            configure({grids: false, ground_plane: false, shading: false});
            flags.shadingDisabled = Canvas.monochromaticSolidMaterial.uniforms.SHADE.value === false;
            compare('shading disabled');
            configure({shading: true});
            compare('shading restored');

            if (t.dialog) {
                configure({background: 'checkerboard'});
                flags.checkerboard = settings.preview_checkerboard.value;
                compare('checkerboard background');
                configure({background: 'custom_color', custom_background_color: '#24324a'});
                flags.customBackground = !settings.preview_checkerboard.value &&
                    document.body.style.getPropertyValue('--custom-preview-background') === '#24324a';
                compare('custom background color');
                configure({background: 'solid'});
            }
            if (t.dialog && typeof PreviewScene !== 'undefined') {
                const scene = t.scene = new PreviewScene('mcmo_preview_options_fixture', {
                    name: 'MCMO preview option smoke', light_color: {r: 0.65, g: 0.8, b: 1}, light_side: 2,
                    fog: {type: 'linear', color: 0x43566a, near: 5, far: 130}
                });
                view('textured');
                compare('before preview scene');
                configure({preview_scene: scene.id});
                flags.sceneEnabled = PreviewScene.active === scene && Canvas.scene.fog === scene.fog;
                compare('preview scene enabled');
                configure({preview_scene: 'none'});
                flags.sceneDisabled = !PreviewScene.active && !Canvas.scene.fog;
                compare('preview scene disabled');
                view('solid');
            }
            if (t.dialog && typeof Locator !== 'undefined' && typeof Canvas.show_element_markers === 'boolean') {
                const marker = new Locator({name: 'Preview marker', position: [0, 36, 8]}).init();
                updateSelection();
                compare('element marker visible');
                configure({show_element_markers: false});
                flags.markerHidden = !marker.mesh.sprite.visible;
                compare('element marker hidden');
                configure({show_element_markers: true});
                flags.markerRestored = marker.mesh.sprite.visible;
                compare('element marker restored');
            }
            preview.setProjectionMode(true);
            Object.assign(preview.camera, {left: -36, right: 36, bottom: -24, top: 24, zoom: 1});
            preview.camera.updateProjectionMatrix();
            compare('orthographic preview');
            const gl = t.renderer.getContext();
            return {cases: t.cases, flags, intact: t.intact(), antialias: gl.getContextAttributes().antialias,
                error: gl.getError(), modern};
        });
        assert.ok(result.intact, 'Preview option toggles altered the original Cube tree');
        assert.equal(result.antialias, false, 'Pixel comparisons require a non-MSAA preview');
        assert.equal(result.error, 0, 'Preview option toggles left a WebGL error');
        for (const [option, value] of Object.entries(result.flags)) assert.equal(value, true, option);
        assert.ok(result.cases.some(row => row.name === 'textured' && row.calls * 4 < row.nativeCalls));
        for (const row of result.cases) {
            const detail = JSON.stringify(row);
            assert.equal(row.different, 0, detail);
            assert.ok(row.visible, detail);
            if (row.requireBuffers) assert.ok(row.usingBuffers && row.cachedCubes === 144 && row.activeCubes > 0, detail);
        }
        const cases = Object.fromEntries(result.cases.map(row => [row.name, row]));
        if (result.modern) {
            for (const mode of ['textured', 'solid', 'colored_solid', 'normal', 'uv', 'wireframe']) {
                assert.equal(cases[mode]?.view, mode, 'Missing Cube view-mode comparison for ' + mode);
            }
        }
        for (const name of ['wireframe geometry edit', 'wireframe cube hidden', 'texture UV edit',
            'pixel grid enabled', 'pixel grid disabled', 'constant outlines enabled', 'constant outlines selection',
            'gizmo hidden', 'gizmo restored', 'ground enabled', 'shading disabled', 'shading restored',
            'orthographic preview']) {
            if (cases[name]) assert.ok(cases[name].changed > 0, 'Expected viewport change after ' + name);
        }
        await evaluate('BarItems.mcmo_restore_model.click()');
        await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore preview options');
        const restored = await run(() => {
            const {renderer, original, css, preview, intact} = mcmoPreviewOptionsTest;
            return renderer.render === original && preview.css_renderer?.render === css && intact() &&
                window.__mcmo_api.getStats().bufferPages === 0;
        });
        assert.ok(restored, 'Preview options test left render hooks or buffers');
        return {...result, restored};
    } finally {
        await run(async () => {
            const t = window.mcmoPreviewOptionsTest;
            if (!t) return;
            if (t.project === Project && window.__mcmo_api?.isEnabled()) BarItems.mcmo_restore_model.click();
            if (typeof PreviewScene !== 'undefined' && t.scene && PreviewScene.active === t.scene) t.scene.unselect();
            t.scene?.delete();
            for (const [key, value] of t.settings) settings[key].set(value);
            if (typeof t.gizmos === 'boolean') Canvas.show_gizmos = t.gizmos;
            if (typeof t.markers === 'boolean') Canvas.show_element_markers = t.markers;
            if (t.background) document.body.style.setProperty('--custom-preview-background', t.background);
            else document.body.style.removeProperty('--custom-preview-background');
            if (t.dialog) StateMemory.set('viewport_background_color', t.backgroundValue || '');
            t.previousPreview?.fullscreen();
            t.previousPreview?.occupyTransformer();
            t.preview?.delete();
            await t.project?.close(true);
            t.previousProject?.select?.();
            await t.previousScene?.select();
            delete window.mcmoPreviewOptionsTest;
        });
    }
}
