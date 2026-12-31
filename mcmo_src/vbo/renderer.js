    // Each WebGL context owns its update ranges. Three r129 consumes a
    // BufferAttribute's single updateRange on the first renderer that sees it.
    const renderers = new Map();
    let activeProject = null;
    let hoverSession = null;
    let previewScheduler = null;
    let cameraStats = null;
    let editStats = null;
    let uvDragWrite = null, uvDragFinish = null, uvDragPreview = null, bufferViewListener = null;
    let uvDragFrame = null;
    let paintNativeTarget = null;

    function setPaintNativeTarget(element) {
        const next = state.enabled && Modes.paint && Project === activeProject &&
            element instanceof Cube && element.mesh ? element : null;
        if (next === paintNativeTarget) return;
        const previous = paintNativeTarget;
        paintNativeTarget = next;
        for (const {cache} of renderers.values()) {
            if (!cache || cache.project !== Project || cache.workspace !== 'paint' || cache.rebuild) continue;
            // A hit transition masks two index slots, not their vertex data.
            // Independent controller changes in dirty still take precedence.
            if (previous && cache.records.has(previous)) cache.selectionDirty.add(previous);
            if (next && cache.records.has(next)) cache.selectionDirty.add(next);
        }
        previewScheduler?.wake();
    }

    function installPaintLocalRestore() {
        if (typeof Painter !== 'object' || !Painter) return;
        const cleanup = [];
        let active = false;
        const compact = fn => typeof fn === 'function' ? Function.prototype.toString.call(fn).replace(/\s+/g, '') : '';

        function patchMethod(key, accepts, after) {
            const descriptor = Object.getOwnPropertyDescriptor(Painter, key);
            const original = descriptor?.value;
            if (!descriptor?.writable || typeof original !== 'function' || !accepts(compact(original))) return false;
            function wrapped() {
                let succeeded = false;
                try {
                    const result = active && key === 'movePaintToolCanvas' && hoverSession && !arguments[1]
                        ? hoverSession.paintStroke(arguments[0], () => original.apply(this, arguments))
                        : original.apply(this, arguments);
                    succeeded = true;
                    return result;
                } finally {
                    safe(() => after(succeeded));
                }
            }
            Object.defineProperty(Painter, key, {...descriptor, value: wrapped});
            cleanup.push(() => {
                if (Painter[key] === wrapped) Object.defineProperty(Painter, key, descriptor);
            });
            return true;
        }

        const started = patchMethod('startPaintToolCanvas', code =>
            code.includes('getCanvasToolPixelCoords(') && code.includes('startPaintTool('), succeeded => {
                const element = Painter.current?.element;
                active = succeeded && !Painter.paint_stroke_canceled && !!Undo.current_save &&
                    element instanceof Cube && !!element.faces?.[Painter.current.face];
                setPaintNativeTarget(active ? element : null);
            });
        const moved = patchMethod('movePaintToolCanvas', code =>
            code.includes('getCanvasToolPixelCoords(') && code.includes('movePaintTool('), succeeded => {
                if (!active) return;
                if (!succeeded || !Undo.current_save || Painter.paint_stroke_canceled) {
                    active = false;
                    setPaintNativeTarget(null);
                    return;
                }
                const element = Painter.current?.element;
                setPaintNativeTarget(element instanceof Cube && element.faces?.[Painter.current.face] ? element : null);
            });
        const stopped = patchMethod('stopPaintTool', code =>
            code.includes('Undo.finishEdit(') && code.includes('updateChangesAfterEdit('), () => {
                if (!active) return;
                active = false;
                setPaintNativeTarget(null);
            });

        if (!(started && moved && stopped)) {
            active = false;
            setPaintNativeTarget(null);
            while (cleanup.length) cleanup.pop()();
            return;
        }
        function cancelStroke() {
            if (!active) return;
            active = false;
            try {
                // Blockbench registers pointerup for paint strokes, but a
                // pointercancel or window blur may omit that native stop.
                // Finish through its own cleanup path before releasing the
                // local native Mesh route.
                safe(() => Painter.stopPaintToolCanvas());
            } finally {
                setPaintNativeTarget(null);
            }
        }
        function hidden() {
            if (document.hidden) cancelStroke();
        }
        document.addEventListener('pointercancel', cancelStroke, true);
        document.addEventListener('visibilitychange', hidden);
        window.addEventListener('blur', cancelStroke);
        bufferListeners.push(() => {
            cancelStroke();
            document.removeEventListener('pointercancel', cancelStroke, true);
            document.removeEventListener('visibilitychange', hidden);
            window.removeEventListener('blur', cancelStroke);
            setPaintNativeTarget(null);
            while (cleanup.length) cleanup.pop()();
        });
    }

    // At very high submission rates Chromium can collect many fast draws
    // and block a later WebGL call for several milliseconds. Only flush
    // during a measured burst at rest. Never wait on a fence or skip a draw.
    class StaticSubmissions {
        constructor() {
            this.inverse = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.flushes = 0;
        }

        submitted(renderer, camera, start) {
            const end = performance.now();
            if (this.camera !== camera || !sameViewMatrix(this.inverse, camera.matrixWorldInverse) ||
                !this.projection.equals(camera.projectionMatrix) || start - this.last > 16) {
                this.camera = camera;
                this.inverse.copy(camera.matrixWorldInverse);
                this.projection.copy(camera.projectionMatrix);
                this.until = 0;
                this.windowStart = end;
                this.fast = this.slow = 0;
            } else if (end >= this.until) {
                if (end - this.windowStart > 200) {
                    this.windowStart = end;
                    this.fast = this.slow = 0;
                }
                const ms = end - start;
                if (ms < 1) this.fast++;
                if (ms >= 3) this.slow++;
                if (this.slow >= 3 && this.fast >= 48) this.until = end + 1500;
            }
            if (end < this.until) {
                const gl = renderer.getContext();
                if (typeof gl?.flush === 'function') {
                    gl.flush();
                    this.flushes++;
                }
            }
            this.last = end;
        }
    }

    // At uncapped rates a fixed 16 checks per draw can poll the entire
    // model several times a second. Scale only the fallback scan. Retain
    // at least half the coverage per pass, including back-to-back draws.
    function auditLimit(owner, count) {
        if (count <= 16 || state.settings?.adaptive_render !== false) return 16;
        const now = performance.now();
        const elapsed = now - owner.lastAuditTime;
        owner.lastAuditTime = now;
        if (!(elapsed >= 0 && elapsed < 2)) return 16;
        return Math.max(8, Math.ceil(elapsed * 8));
    }

    function canRenderBuffers(binding, scene, camera) {
        const renderer = binding.renderer;
        const mode = Mode.selected?.id;
        return state.enabled && Project === activeProject && Project && Project.model_3d &&
            scene === Canvas.scene && camera === binding.preview.camera &&
            supportedModelPath(mode, scene, Project.model_3d) && scene.autoUpdate && !scene.overrideMaterial &&
            scene.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
            scene.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
            !renderer.getRenderTarget() && !renderer.shadowMap.enabled &&
            // withoutGizmos hides outlines, grids and marker nodes without
            // controller events. Render that transient pass from the real tree.
            typeof Transformer.was_visible === 'undefined';
    }

    function releaseBuffers(binding) {
        cancelScaleDraw(binding);
        clearInactiveModes(binding);
        if (binding.cache) binding.cache.dispose();
        binding.cache = null;
        binding.lastView = null;
    }

    function prepareRenderView(binding, scene, audit = true, scaleBulk = null) {
        let cache = binding.cache;
        if (!scaleBulk && cache && cache.workspace !== Mode.selected?.id) {
            rotateModeCache(binding, scene, Mode.selected?.id);
            cache = binding.cache;
        }
        const resuming = cache?.resuming;
        if (resuming) cache.resuming = false;
        if (!cache || cache.root !== Project.model_3d || cache.scene !== scene ||
            (resuming && !resumeModeCache(cache)) || !cache.prepare(audit && !resuming)) {
            // Slider input may only submit the current cache. Let the normal
            // preview handle changed layout and any required rebuild.
            if (scaleBulk) return;
            const merged = cache?.merged && cache.workspace === Mode.selected?.id && cache.project === Project
                ? {bodyBuilds: cache.merged.bodyBuilds, outlineBuilds: cache.merged.outlineBuilds} : null;
            // The old cache has already failed validation and cannot render
            // this view. Free it before allocating another full set of pages.
            if (cache) {
                releaseBuffers(binding);
                cache = null;
            }
            const next = new ModelBuffers(Project, scene, binding.renderer);
            if (next.merged && merged) Object.assign(next.merged, merged);
            try {
                next.build();
                if (!next.prepare()) throw new Error('Model changed during VBO build');
            } catch (error) {
                next.dispose();
                throw error;
            }
            binding.cache = cache = next;
        } else if (resuming && editStats) editStats.modeReuses++;
        // Resolve the draw list before checking for external translucency.
        // A textured selection can have thousands of native outline nodes
        // but only one body and one outline in the actual render list.
        let batches = cache.pages.size && cache.chooseBatches(binding.renderer, binding.preview.camera);
        if (cache.bulkActive) batches += cache.selectionDraws;
        const needsOrder = cache.orderedOnly && cache.batchedMaterials.has(cache.orderedOnly) && !cache.bulkActive;
        const conflict = needsOrder || (cache.transparentOrders.size && cache.hasOrderConflict(cache.view, binding.preview.camera));
        binding.fallback = !cache.pages.size ? 'no_compatible_pages' : needsOrder ? 'ordered_texture' :
            conflict ? 'transparent_object' : null;
        binding.usingBuffers = !binding.fallback;
        if (conflict) {
            cache.bulkActive = false;
            batches = cache.pages.size;
        }
        if (scaleBulk && (!cache.bulkActive || cache.bulk !== scaleBulk || !binding.usingBuffers)) return;
        if (binding.usingBuffers && (state.settings?.frustum_culling || cache.culler)) {
            const culler = cache.culler ??= new ViewFrustum(cache);
            culler.forward = cache.view.onBeforeRender;
            cache.view.onBeforeRender = culler.submit;
        }
        if (binding.preview === Preview.selected && (state.usingBuffers !== binding.usingBuffers ||
            state.last_cube_count !== cache.records.size || state.last_chunk_count !== batches)) {
            state.usingBuffers = binding.usingBuffers;
            state.last_cube_count = cache.records.size;
            state.last_chunk_count = batches;
            updateFloatingWidget();
        }
        return binding.usingBuffers ? cache.view : scene;
    }

    function installPreviewRenderer(preview) {
        const renderer = preview.renderer;
        if (!renderer || typeof renderer.render !== 'function' || renderers.has(renderer)) return;
        const original = renderer.render;
        const binding = {renderer, preview, original, cache: null, lastView: null};
        binding.render = function(scene, camera, ...args) {
            if (binding.disabled || binding.rendering) return original.apply(this, arguments);
            // The host's RAF is usually registered before the mouse event.
            // Consume the pending sample here to avoid a frame of UV lag.
            if (uvDragFrame && scene === Canvas.scene) uvDragFrame();
            // An external update can already contain the dragged UVs. End
            // the uniform shift before prepare() copies those slots.
            if (uvDragPreview && scene === Canvas.scene && uvDragPreview.cache.dirty.size) uvDragPreview.sync();
            let view = scene;
            binding.lastView = null;
            const scaleDraw = binding.scaleDraw;
            const scaleRevision = scaleDraw?.revision;
            const immediate = scaleDraw?.drawing;
            const schedule = binding.schedule;
            const scheduled = !immediate && schedule?.inside && Mode.selected?.id === 'edit' &&
                scene === Canvas.scene && camera === preview.camera;
            if (!immediate && hoverSession && scene === Canvas.scene && camera === preview.camera &&
                !renderer.getRenderTarget() && !scene.overrideMaterial) hoverSession.flushNavigation(preview);
            try {
                if (canRenderBuffers(binding, scene, camera)) {
                    if (scheduled && schedule.skip(camera)) return;
                    view = prepareRenderView(binding, scene, !immediate && (!scheduled || !schedule.audited),
                        immediate ? scaleDraw.bulk : null);
                    if (!view) return;
                } else if (immediate) {
                    return;
                } else if (binding.cache && scene === Canvas.scene && camera === preview.camera &&
                    !renderer.getRenderTarget() && !scene.overrideMaterial) {
                    // An unsupported pass may change data outside the edit controller.
                    if (typeof Transformer.was_visible === 'undefined') {
                        binding.cache.rebuild = true;
                    }
                    binding.usingBuffers = false;
                    binding.fallback = 'native_pass';
                    if (binding.preview === Preview.selected && state.usingBuffers) {
                        state.usingBuffers = false;
                        updateFloatingWidget();
                    }
                }
            } catch (error) {
                console.error('[MCMO] VBO 缓存创建失败，已恢复原生渲染', error);
                restoreModel(true);
                quick('VBO 缓存创建失败，已恢复原生渲染');
                if (immediate) return;
                view = scene;
            }
            // An offscreen pass, screenshot or temporary fallback cannot
            // see the editable batch's private UV uniform. Bring the source
            // attributes up to date before handing it to the host.
            if (uvDragPreview && scene === Canvas.scene && (view === scene ||
                !binding.cache?.bulkActive || binding.cache.bulk !== uvDragPreview.bulk)) uvDragPreview.sync();
            binding.rendering = true;
            try {
                const continuous = view !== scene && binding.cache.workspace === 'edit' && state.settings?.adaptive_render === false &&
                    preview === Preview.selected && renderers.size === 1 && !renderer.xr?.isPresenting &&
                    typeof renderer.getContext === 'function' && !Transformer.dragging && !Undo.current_save;
                const start = continuous ? performance.now() : 0;
                const result = original.call(this, view, camera, ...args);
                if (continuous && binding.cache?.view === view) {
                    (binding.cache.submissions ??= new StaticSubmissions()).submitted(renderer, camera, start);
                } else if (binding.cache?.submissions) {
                    binding.cache.submissions.camera = null;
                }
                if (view !== scene && !immediate) binding.lastView = view;
                if (!immediate && previewScheduler?.inTick) previewScheduler.drewTick = true;
                if (scheduled) schedule.submitted();
                else if (schedule) schedule.wake();
                if (scaleDraw && view !== scene && view === binding.cache?.view && binding.scaleDraw === scaleDraw &&
                    binding.cache?.bulkActive && binding.cache.bulk === scaleDraw.bulk && scaleDraw.bulk.sliderPreview) {
                    scaleDraw.submitted = scaleRevision;
                    if (immediate && editStats) editStats.scaleImmediateDraws++;
                }
                return result;
            } finally {
                if (binding.cache?.animatedFrame) binding.cache.animatedFrame = false;
                binding.rendering = false;
            }
        };
        renderer.render = binding.render;

        // Newer builds also walk model_3d in a separate CSS pass. Use the
        // matching view only for the pass that follows this WebGL render.
        const css = preview.css_renderer;
        if (css && typeof css.render === 'function') {
            const cssCamera = safe(() => attachEmptyCSSCamera(preview, css));
            binding.restoreCSSCamera = cssCamera?.dispose;
            binding.css = css;
            binding.cssOriginal = css.render;
            binding.cssRender = function(scene, camera, ...args) {
                if (binding.schedule?.skipCSS && scene === Canvas.scene && camera === preview.camera) return;
                const view = binding.lastView;
                binding.lastView = null;
                if (view && scene === Canvas.scene && camera === preview.camera && !binding.disabled) {
                    if (this === css && preview.css_renderer === css && css.render === binding.cssRender &&
                        args.length === 1 && args[0] === (preview === Preview.selected) &&
                        cssCamera?.skip(view, camera)) return;
                    return binding.cssOriginal.call(this, view, camera, ...args);
                }
                return binding.cssOriginal.apply(this, arguments);
            };
            css.render = binding.cssRender;
        }
        if (renderers.size) {
            uvDragPreview?.sync();
            invalidateInactiveModes();
        }
        renderers.set(renderer, binding);
        previewScheduler?.attach(binding);
        hoverSession?.attach(binding);
    }

    function uninstallPreviewRenderer(binding) {
        binding.disabled = true;
        binding.schedule?.dispose();
        binding.stopHover?.();
        binding.restoreCSSCamera?.();
        const {renderer, css} = binding;
        if (renderer.render === binding.render) renderer.render = binding.original;
        if (css && css.render === binding.cssRender) css.render = binding.cssOriginal;
        releaseBuffers(binding);
        renderers.delete(renderer);
    }

    function syncPreviews() {
        if (!state.enabled) return;
        const audit = !previewScheduler?.inTick || previewScheduler.audit;
        if (previewScheduler) previewScheduler.inTick = false;
        for (const preview of Preview.all) {
            if (preview.canvas && preview.canvas.isConnected) installPreviewRenderer(preview);
        }
        for (const binding of renderers.values()) {
            if (!Preview.all.includes(binding.preview) || binding.preview.renderer !== binding.renderer ||
                !binding.preview.canvas.isConnected) uninstallPreviewRenderer(binding);
            else binding.flushGizmo?.();
        }
        if (audit || hoverSession?.dirty.size) hoverSession?.prepare(true);
    }

    function getBufferStats() {
        const binding = renderers.get(Preview.selected?.renderer);
        const cache = binding && binding.cache;
        const selectionCubes = binding?.usingBuffers ? cache?.selectionCubes || 0 : 0;
        const bulkActive = !!(binding?.usingBuffers && cache?.bulkActive);
        const activeCubes = cache && binding.usingBuffers ? cache.activeCount + selectionCubes - cache.modeFallbacks : 0;
        const activeOutlines = binding?.usingBuffers && cache.modeSelection ?
            cache.modeSelection.entries.size - (cache.merged ? 0 : cache.modeFallbacks) : 0;
        return {
            cachedCubes: cache ? cache.records.size : 0,
            merged: binding?.usingBuffers && cache?.merged ? {
                ...cache.merged, meshes: bulkActive ? 1 : cache.drawCount, cubes: cache.activeCount - cache.modeFallbacks
            } : null,
            activeCubes,
            selectionCubes: selectionCubes + activeOutlines,
            selectionDraws: selectionCubes || activeOutlines ? cache.selectionDraws : 0,
            bulkActive,
            nativeLocators: cache?.locators?.size || 0,
            renderFallback: cache && !binding.usingBuffers ? binding.fallback : null,
            // Model/pivot changes and camera-only rows have separate lifetimes.
            bulkUploads: cache?.bulk?.uploads || 0,
            bulkViewUpdates: cache?.bulk?.viewRows.version || 0,
            staticFlushes: cache?.submissions?.flushes || 0,
            inactiveModes: binding?.inactive ? Array.from(binding.inactive.keys()) : [],
            culling: cache?.culler ? {...cache.culler.stats} : null,
            paintGrid: cache?.paintGrid ? {...cache.paintGrid.stats} : null,
            paintTarget: cache?.workspace === 'paint' && binding.usingBuffers &&
                cache.nativeCubes.has(paintNativeTarget?.mesh) ? paintNativeTarget.uuid : null,
            edits: editStats ? {...editStats} : null,
            nativeCubes: cache ? cache.cubeCount - activeCubes : 0,
            usingBuffers: !!(cache && binding.usingBuffers),
            batches: bulkActive && !selectionCubes ? cache.selectionDraws : (cache?.drawCount ?? cache?.pages.size ?? 0),
            bufferPages: cache?.pages.size || 0,
            views: renderers.size,
            vuePanels: typeof panelCleanup === 'function',
            scheduler: previewScheduler ? {...previewScheduler.stats, ...cameraStats} : null,
            camera: cameraStats ? {...cameraStats} : null,
            hover: hoverSession ? {...hoverSession.stats} : null
        };
    }

    function markBuffersStale() {
        hoverSession?.reset();
        for (const binding of renderers.values()) {
            clearInactiveModes(binding);
            if (binding.cache) binding.cache.rebuild = true;
        }
    }

    function markGridDirty({element}) {
        // Grid changes never alter the picking bounds. The incoming mode
        // validates the actual grid attachment when it resumes its pages.
        for (const {cache} of renderers.values()) {
            if (cache?.paintGrid && !cache.rebuild && cache.workspace === Mode.selected?.id) cache.dirty.add(element);
        }
    }

    function markCubeDirty({element}) {
        if (!element) return;
        hoverSession?.dirty.add(element);
        for (const binding of renderers.values()) {
            const {cache} = binding;
            if (binding.inactive?.size) clearInactiveModes(binding);
            if (!cache || cache.rebuild) continue;
            cache.removed.delete(element);
            cache.dirty.add(element);
        }
    }

    function markCubeUV(event) {
        const cube = event.element;
        if (!uvDragWrite?.has(cube)) return markCubeDirty(event);
        // In a stock UV drag only the UV attribute changes. The native Mesh
        // and the editable page (possibly masked by selection) both stay live.
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const r = cache.records.get(cube), mesh = cube.mesh;
            const uv = mesh?.geometry?.attributes.uv;
            if (!r || r.mesh !== mesh || cache.merged || cache.paintGrid || cache.workspace !== 'edit' ||
                mesh.geometry !== r.geometry || mesh.material !== r.page.mesh.material || uv !== r.uvAttr ||
                uv?.array?.length !== VERTICES_PER_CUBE * 2 || !(uv.array instanceof Float32Array)) {
                cache.dirty.add(cube);
                continue;
            }
            r.page.writeSlot('uv', r.slot, uv.array);
            const bulk = cache.bulk;
            const entry = bulk?.lookup.get(cube);
            if (entry) writeAttribute(bulk.body.geometry.attributes.uv, entry.slot, uv.array);
            r.uv = uv.version;
            if (editStats) editStats.uvSlots++;
        }
    }

    function markVisibility({element}) {
        if (!element) return;
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const record = cache.records.get(element);
            if (record && (record.mesh !== element.mesh || record.mesh.visible !== (record.active || record.native))) {
                cache.dirty.add(element);
            }
        }
    }

    function invalidateElements(elements) {
        if (!Array.isArray(elements)) return markBuffersStale();
        // Explicit invalidation also covers direct writes to attribute arrays
        // where no Three.js version counter changed.
        if (elements.some(element => element instanceof Cube && element.mesh)) {
            for (const {cache} of renderers.values()) if (cache?.merged) cache.rebuild = true;
        }
        for (const element of elements) {
            if (element instanceof Cube && element.mesh) markCubeDirty({element});
        }
    }

    function removeCachedCube({element}) {
        invalidateInactiveModes();
        if (hoverSession?.index || hoverSession?.modeIndex || hoverSession?.elements || hoverSession?.dirty.size) hoverSession.reset();
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            cache.dirty.delete(element);
            cache.selectionDirty.delete(element);
            cache.removed.add(element);
        }
    }

    // A stock delete records the entire outliner even if only a single
    // Cube disappeared. Reuse the page slots only when the native snapshot
    // and controller removals agree and no group changed.
    function reuseDeletedSlots(event, aspects) {
        if (event.message !== 'Delete outliner selection' || event.remote || !aspects?.outliner ||
            aspects.elements?.length !== 0 || aspects.groups?.length !== 0 || aspects.textures ||
            Project.EditSession || !Undo.index) return false;
        const entry = Undo.history[Undo.index - 1];
        if (entry?.action !== event.message || entry.before?.aspects !== aspects ||
            !Array.isArray(entry.before.groups) || entry.before.groups.length || !entry.before.elements ||
            !entry.post?.elements || Object.keys(entry.post.elements).length) return false;
        const count = Object.keys(entry.before.elements).length;
        if (!count) return false;
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            if (cache.merged || cache.project !== Project || cache.removed.size !== count ||
                cache.elementCount !== Project.elements.length + count) return false;
            for (const cube of cache.removed) {
                const record = cache.records.get(cube);
                if (!record || record.mesh.parent || !entry.before.elements[cube.uuid] ||
                    Project.nodes_3d[cube.uuid]) return false;
            }
        }
        return true;
    }

    function markHighlight({element}) {
        hoverSession?.observeHighlight(element);
        // BB emits this for every Cube on hover, even when the byte is unchanged.
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const record = cache.records.get(element);
            if (record) syncHighlight(cache, element, record);
        }
    }

    function syncHighlight(cache, element, record) {
        const attribute = record.mesh.geometry.attributes.highlight;
        if (attribute?.version === record.highlight) return;
        if (record.mesh.geometry !== record.geometry || !attribute || attribute.itemSize !== 1 ||
            attribute.array?.length !== VERTICES_PER_CUBE || !(attribute.array instanceof Uint8Array)) {
            cache.dirty.add(element);
            return;
        }
        // Hover is a byte change. Keep independent geometry edits dirty.
        if (record.active) record.page.writeSlot('highlight', record.slot, attribute.array);
        if (cache.bulk && (cache.bulk.textured ||
            (cache.bulk.revision === cache.nativeCubeRevision && !cache.selectionDirty.has(element)))) {
            const entry = cache.bulk.lookup.get(element);
            if (entry) writeAttribute(cache.bulk.body.geometry.attributes.highlight, entry.slot, attribute.array);
        }
        record.highlight = attribute.version;
        previewScheduler?.wake();
    }

    function markSelection({element}) {
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const record = cache.records.get(element);
            if (!record) continue;
            const mesh = record.mesh;
            const native = mesh.visible && cache.needsNative(element, mesh);
            if (native !== record.native) cache.selectionDirty.add(element);
            else if (cache.modeSelection) cache.modeSelection.track(record, element.selected);
        }
    }

    function replayEdit(event) {
        const entry = event?.entry;
        if (entry?.type === 'selection') return;
        const before = entry?.before, after = entry?.post;
        // Native bitmap undo refreshes faces and UVs through the controllers.
        // Keep the pages and let those notifications update the affected slots.
        if (bitmapOnlyEdit(before?.aspects) && bitmapOnlyEdit(after?.aspects)) return;
        // Blockbench updates the restored Mesh through its controller. Only
        // reuse existing slots when the same elements remain in the model.
        if (!before?.elements || !after?.elements || before.outliner || after.outliner ||
            before.groups?.length || after.groups?.length || before.textures || after.textures ||
            before.uv_mode || after.uv_mode) return markBuffersStale();
        const ids = Object.keys(before.elements);
        if (ids.length !== Object.keys(after.elements).length) return markBuffersStale();
        for (const id of ids) {
            const element = OutlinerNode.uuids[id];
            if (!after.elements[id] || !element) return markBuffersStale();
            if (element instanceof Cube) markCubeDirty({element});
        }
    }

    function registerBufferEvents() {
        const on = (target, event, callback) => listen(target, event, callback, bufferListeners);
        const controller = Cube.preview_controller;
        on(controller, 'setup update_geometry update_transform update_faces', markCubeDirty);
        on(controller, 'update_uv', markCubeUV);
        on(controller, 'update_painting_grid', markGridDirty);
        on(controller, 'update_visibility', markVisibility);
        on(controller, 'remove', removeCachedCube);
        if (Group.preview_controller) on(Group.preview_controller, 'update_transform', () => {
            hoverSession?.invalidateBounds();
            previewScheduler?.wake();
        });
        on(controller, 'update_highlight', markHighlight);
        on(controller, 'update_selection', markSelection);
        on(Blockbench, 'render_frame', syncPreviews);
        on(Blockbench, 'display_animation_frame', () => {
            for (const {cache} of renderers.values()) {
                if (cache?.workspace === 'animate' && !cache.rebuild) cache.animatedFrame = true;
            }
        });
        installPaintLocalRestore();
        on(Blockbench, 'undo redo', replayEdit);
        on(Blockbench, 'select_mode', switchWorkspace);
        on(Blockbench, 'change_view_mode', markBuffersStale);
        const visibilityChanged = event => {
            // The stock full-list refresh has already visited each controller.
            if (Array.isArray(event?.elements) && event.elements !== Project.elements) {
                for (const element of event.elements) markVisibility({element});
            }
        };
        on(Blockbench, 'update_visibility', visibilityChanged);
        bufferViewListener = event => {
            if (event?.element_aspects?.visibility) visibilityChanged(event);
        };
        on(Blockbench, 'update_view', bufferViewListener);
        bufferListeners.push(() => { bufferViewListener = null; });
        on(Blockbench, 'finished_edit', event => {
            const aspects = event.aspects || event.entry?.before?.aspects;
            // The same material remains bound throughout a stroke. Map.version
            // drives the alpha recheck, including transitions to soft edges.
            if (bitmapOnlyEdit(aspects)) return;
            // 4.12 dispatches only {aspects}; the exact save object and
            // synchronous onEnd scope identify this edit on both versions.
            if (uvDragFinish && aspects === uvDragFinish && (!event.message || event.message === 'Move UV') && aspects.uv_only &&
                !aspects.textures && !aspects.outliner && !event.remote) return;
            if (!aspects || aspects.outliner || aspects.elements?.length || aspects.textures) invalidateInactiveModes();
            if (reuseDeletedSlots(event, aspects)) return;
            // A normal move includes groups: [] and a bone transform only
            // changes the shared parent matrix. Neither changes page layout.
            if (!aspects || aspects.outliner || aspects.textures) {
                markBuffersStale();
            } else if (aspects.elements) {
                const moved = bulkGroupEdits.get(aspects);
                if (!moved || moved.elements !== aspects.elements || moved.before.length !== aspects.elements.length ||
                    moved.before.some((cube, i) => cube !== aspects.elements[i])) invalidateElements(aspects.elements);
            }
        });
        editStats = {builds: 0, updates: 0, boundsBuilds: 0, boundsUpdates: 0, scaleImmediateDraws: 0,
            modeReuses: 0, modeRefits: 0, gridRestores: 0};
        installEditEventGuards(bufferListeners, editStats);
    }
