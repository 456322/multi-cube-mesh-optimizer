    // Integer boxes inside their common bounds have a path-independent
    // translation. Fractional sizes, invalid or oversize layouts retain the
    // host's per-sample floor/clamp order, including negative offsets.
    function uniformUVBoxes(list) {
        const w = UVEditor.getUVWidth(), h = UVEditor.getUVHeight();
        if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h)) return false;
        for (const c of list) {
            if (c.size !== Cube.prototype.size) return false;
            const [u, v] = c.uv_offset, [x,y,z] = c.size(undefined, Format.box_uv_float_size !== true);
            if (!Number.isSafeInteger(u) || !Number.isSafeInteger(v) ||
                !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !Number.isSafeInteger(z) ||
                x < 0 || y < 0 || z < 0 || u < 0 || v < 0 || u + 2*(x+z) > w || v+y+z > h) return false;
        }
        return true;
    }

    function boxUVStream(list, selected) {
        if (renderers.size !== 1 || Project.view_mode !== 'textured' || settings.pixel_grid?.value ||
            Texture.all.length !== 1 || Project.elements.length !== list.length || selected.size !== list.length) return;
        const binding = renderers.get(Preview.selected?.renderer), cache = binding?.cache;
        const bulk = cache?.bulk, tex = Texture.all[0];
        if (!binding?.usingBuffers || !cache?.bulkActive || !bulk?.uvShift || bulk.invalid ||
            bulk.entries.length !== list.length || cache.workspace !== 'edit' || cache.rebuild ||
            cache.dirty.size || cache.selectionDirty.size || cache.removed.size || cache.paintGrid ||
            bulk.uniforms.mcmoOperation.value || bulk.ghost.visible || bulk.sliderPreview ||
            tex.frameCount > 1 || !bulk.materials.has(tex.getMaterial()) ||
            !list.every(c => bulk.lookup.has(c) && c.mesh.material === tex.getMaterial())) return;
        const w = Format.per_texture_uv_size ? tex.getUVWidth() : Project.texture_width;
        const h = Format.per_texture_uv_size ? tex.getUVHeight() : Project.texture_height;
        // Integral shifts on a power-of-two grid preserve the native 1/64
        // UV inset, even on mirrored or rotated faces.
        if (![w,h].every(n => Number.isInteger(n) && n > 0 && n <= 65536 && !(n & (n-1)))) return;
        return {binding, cache, bulk, tex, w, h};
    }

    // dragFace owns selection, its undo snapshots, the UV constraints and
    // the final commit. Only replace the stock mouse driver for Move UV.
    // The shared native drag() also handles resize, vertices and other tools.
    function installUVDrag(cleanups, stats) {
        const vm = UVEditor.vue, controller = Cube.preview_controller;
        const methods = vm?.$options?.methods;
        const own = vm && Object.getOwnPropertyDescriptor(vm, 'drag');
        const original = own?.value, face = vm?.dragFace;
        const project = activeProject, update = controller.updateUV, updateView = Canvas.updateView;
        const source = bulkFunctionSource(methods?.drag);
        const faceSource = bulkFunctionSource(methods?.dragFace);
        const stock = (code, ...tokens) => tokens.every(token => code.includes(token));
        stats.uvDrags = stats.uvMoves = stats.uvPreviews = stats.uvSlots = stats.uvBoxPreviews = stats.uvGPUPreviews = 0;
        if (!own?.writable || !original || !face || original.name !== 'bound ' + methods?.drag?.name ||
            face.name !== 'bound ' + methods?.dragFace?.name ||
            !stock(source, 'mousemove touchmove', 'mouseup touchend', 'Math.round(', '.scrollLeft', '.scrollTop',
                '.getResolution(', '.loadData()', 'Canvas.updateView({elements,element_aspects:{uv:', '.dragging_uv', 'Undo.cancelEdit()') ||
            !stock(faceSource, 'this.drag(', '.isBoxUV()', 'move_texture_with_uv', 'Move UV') ||
            !stock(bulkFunctionSource(update), 'uv_offset', 'attributes.uv', 'update_uv', 'updatePixelGrid(') ||
            !stock(bulkFunctionSource(updateView), 'element_aspects', '.updateUV(', 'update_view')) return;

        let active = true, gesture, timer;
        const stockListeners = () => controller.events?.update_uv?.length === 1 &&
            controller.events.update_uv[0] === markCubeUV &&
            !(Blockbench.events?.update_view || []).some(fn => fn !== bufferViewListener && fn !== previewScheduler?.wake);
        function targets(options) {
            const event = options?.event;
            if (!active || gesture || vm.drag !== drag || vm.dragFace !== face || vm !== UVEditor.vue ||
                vm.mode !== 'uv' || !state.enabled || !Modes.edit || !project || Project !== project ||
                !Object.isExtensible(project) || Object.hasOwn(project, 'unselect') || typeof project.unselect !== 'function' ||
                Project.EditSession || activeProject !== project || Transformer.dragging || Undo.current_save?.aspects?.uv_only !== true ||
                event?.type !== 'mousedown' || event.button !== 0 || event.which > 1 || !vm.$refs.viewport ||
                !vm.$refs.frame?.isConnected || options.onStart || options.uv_grid === false ||
                (options.snap !== 1 && (options.snap !== undefined || typeof canvasGridSize !== 'function')) ||
                (BarItems.move_texture_with_uv?.value && vm.texture) || Canvas.updateView !== updateView ||
                controller !== Cube.preview_controller || controller.updateUV !== update || !stockListeners() ||
                !stock(bulkFunctionSource(options.onDrag), '.uv_offset[0]=Math.floor(', '.uv_offset[1]=Math.floor(',
                    'Undo.initEdit(', '.getSelectedFaces(') ||
                !stock(bulkFunctionSource(options.onEnd), '.disableAutoUV()', 'Undo.finishEdit("Move UV")')) return;
            const list = Undo.current_save.aspects.elements;
            if (!Array.isArray(list) || !list.length || !list.every(c => c?.constructor === Cube &&
                c.preview_controller === controller && c.mesh && !c.locked && c.selected)) return;
            return list;
        }

        function drag(options) {
            const list = this === vm && targets(options);
            if (!list) return original.apply(this, arguments);
            const {event, onDrag, onAbort, onEnd, snap} = options;
            const viewport = vm.$refs.viewport, sx = viewport.scrollLeft, sy = viewport.scrollTop;
            const box = snap === 1 && list.every(c => c.box_uv);
            const selected = new Set(list);
            const batch = box && list.length >= 32 && uniformUVBoxes(list);
            let stream = batch && boxUVStream(list, selected);
            let queued, shifted = false;
            const undo = Undo;
            let save = undo.current_save, x = 0, y = 0, started = false, pending = false, raf = null;
            let boxes, version, closed = false;
            const off = [];
            const owned = () => Project === project && Undo === undo && save && undo.current_save === save;
            const listenTo = (node, name, callback, capture = false) => {
                node.addEventListener(name, callback, capture);
                off.push(() => node.removeEventListener(name, callback, capture));
            };

            function moveBoxes() {
                const view = vm.mcmoUV;
                if (!box || !view || view.clippedBoxes || !state.settings.uv_panel_enabled_when_optimized ||
                    vm.mode !== 'uv' || vm.$refs.viewport !== viewport || !vm.$refs.frame) return false;
                // Vue can merge identical boxes. Move only its current visible
                // representatives, without changing their stacking or events.
                if (version !== view.version || !boxes) {
                    version = view.version;
                    boxes = [];
                    for (const node of vm.$refs.frame.querySelectorAll('[data-mcmo-box]:not(.unselected)')) {
                        const cube = OutlinerNode.uuids[node.dataset.mcmoBox];
                        if (!selected.has(cube)) {
                            boxes = null;
                            return false;
                        }
                        boxes.push({node, cube});
                    }
                }
                if (!boxes.length) return false;
                for (const {node, cube} of boxes) {
                    if (!node.isConnected) return false;
                    node.style.left = vm.toPixels(cube.uv_offset[0]);
                    node.style.top = vm.toPixels(cube.uv_offset[1]);
                }
                UVEditor.displayTools();
                UVEditor.updateUVNavigator();
                stats.uvBoxPreviews++;
                return true;
            }

            function previewStream() {
                if (!stream) return false;
                const {binding, cache, bulk, tex, w, h} = stream;
                if (renderers.size !== 1 || binding.cache !== cache || !binding.usingBuffers || cache.rebuild ||
                    !cache.bulkActive || cache.bulk !== bulk || bulk.invalid || cache.dirty.size ||
                    cache.removed.size || cache.selectionDirty.size || bulk.uniforms.mcmoOperation.value ||
                    Project.view_mode !== 'textured' || Texture.all[0] !== tex || tex.frameCount > 1 ||
                    settings.pixel_grid?.value || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
                    (Format.per_texture_uv_size ? tex.getUVWidth() : Project.texture_width) !== w ||
                    (Format.per_texture_uv_size ? tex.getUVHeight() : Project.texture_height) !== h) return false;
                bulk.uvShift.set(x/w, -y/h);
                uvDragPreview = stream;
                shifted = true;
                stats.uvGPUPreviews++;
                return true;
            }

            function stopStream() {
                if (!stream) return;
                if (uvDragPreview === stream) uvDragPreview = null;
                stream.bulk.uvShift.set(0,0);
                stream = null;
                shifted = false;
            }

            function flush(final = false, native = false) {
                if (uvDragFrame === preview) uvDragFrame = null;
                raf = cancelFrame(raf);
                if (!owned()) return;
                if (queued) {
                    const {u,v,e} = queued;
                    queued = null;
                    if (u !== x || v !== y) apply(u,v,e);
                }
                if (pending || ((native || final) && shifted)) {
                    pending = false;
                    if (!moveBoxes() && !final) UVEditor.loadData();
                    const local = controller.updateUV === update && Canvas.updateView === updateView && stockListeners();
                    if (!final && !native && local && previewStream()) {
                        previewScheduler?.wake();
                        stats.uvPreviews++;
                        return;
                    }
                    stopStream();
                    const previous = uvDragWrite;
                    if (local) uvDragWrite = selected;
                    try {
                        Canvas.updateView({elements: local ? list : Project.elements, element_aspects: {uv: true}});
                    } finally {
                        uvDragWrite = previous;
                    }
                    previewScheduler?.wake();
                    stats.uvPreviews++;
                }
                if (final) UVEditor.loadData();
            }

            function move(e) {
                if (closed) return;
                if (!owned() || !Modes.edit || !active || vm !== UVEditor.vue ||
                    vm.$refs.viewport !== viewport || !viewport.isConnected) return cancel();
                const step = snap ?? UVEditor.grid / canvasGridSize(e.shiftKey || Pressing.overrides.shift,
                    e.ctrlOrCmd || Pressing.overrides.ctrl);
                const dx = vm.inner_width / UVEditor.getResolution(0) / step;
                const dy = vm.inner_height / UVEditor.getResolution(1) / step;
                if (!(dx > 0 && dy > 0 && Number.isFinite(step))) return;
                const u = Math.round((e.clientX - event.clientX + viewport.scrollLeft - sx) / dx) / step;
                const v = Math.round((e.clientY - event.clientY + viewport.scrollTop - sy) / dy) / step;
                if (u === (queued?.u ?? x) && v === (queued?.v ?? y)) return;
                // The first delta creates the native undo snapshot. Further
                // whole-box samples can use the last absolute position.
                if (batch && started) queued = {u,v,e};
                else apply(u,v,e);
                stats.uvMoves++;
                if (raf == null) {
                    uvDragFrame = preview;
                    raf = requestAnimationFrame(preview);
                }
            }

            function preview() {
                if (closed || uvDragFrame !== preview) return;
                if (!owned() || !active || !Modes.edit || vm !== UVEditor.vue || !viewport.isConnected) return cancel();
                flush();
            }

            function apply(u,v,e) {
                const applied = onDrag(u-x, v-y, e);
                if (!started) {
                    save = undo.current_save;
                    started = vm.dragging_uv = true;
                    invalidateInactiveModes();
                }
                x += applied[0];
                y += applied[1];
                pending = true;
            }

            function finish(commit) {
                if (closed) return;
                closed = true;
                gesture = null;
                if (uvDragFrame === preview) uvDragFrame = null;
                raf = cancelFrame(raf);
                for (const dispose of off) dispose();
                try {
                    if (!owned()) return;
                    if (!started || !commit) {
                        stopStream();
                        if (!started) onAbort?.();
                        undo.cancelEdit(started);
                        if (started) {
                            moveBoxes();
                            UVEditor.loadData();
                        }
                        return;
                    }
                    flush(true);
                    if (!owned()) return;
                    uvDragFinish = save.aspects;
                    try { onEnd(); }
                    finally { uvDragFinish = null; }
                } finally {
                    stopStream();
                    // Suppress the click generated by this drag, not the next
                    // gesture. A simple click must retain native selection.
                    if (commit && started && active) {
                        timer = setTimeout(() => { timer = null; vm.dragging_uv = false; }, 10);
                    } else vm.dragging_uv = false;
                }
            }
            const cancel = () => finish(false);
            // unselect_project is dispatched after Project and the active
            // Undo system have been cleared. Revert while the old tab still
            // owns them. The temporary method belongs only to this gesture.
            const unselect = project.unselect;
            function leave() {
                if (this === project) cancel();
                return unselect.apply(this, arguments);
            }
            Object.defineProperty(project, 'unselect', {value: leave, writable: true, configurable: true});
            off.push(() => { if (project.unselect === leave) delete project.unselect; });
            if (stream) stream.sync = () => {
                if (!owned()) return cancel();
                flush(false, true);
            };
            timer = cancelTimer(timer);
            gesture = {cancel};
            stats.uvDrags++;
            listenTo(document, 'mousemove', move);
            listenTo(document, 'mouseup', () => finish(true));
            listenTo(document, 'pointercancel', cancel, true);
            listenTo(document, 'keydown', e => { if (e.key === 'Escape') cancel(); }, true);
            listenTo(document, 'visibilitychange', () => { if (document.hidden) cancel(); });
            // 5.x dispatches mouseup on blur. Complete the last preview
            // explicitly on hosts that omit it, ignoring child input blur.
            listenTo(window, 'blur', e => { if (e.target === window) finish(true); });
        }
        Object.defineProperty(vm, 'drag', {...own, value: drag});
        listen(Blockbench, 'unselect_mode unselect_project', () => gesture?.cancel(), cleanups);
        cleanups.unshift(() => {
            active = false;
            try { gesture?.cancel(); }
            finally {
                if (timer != null) {
                    timer = cancelTimer(timer);
                    vm.dragging_uv = false;
                }
                if (vm.drag === drag) Object.defineProperty(vm, 'drag', own);
            }
        });
    }
