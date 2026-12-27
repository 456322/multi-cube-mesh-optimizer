    // The native size slider keeps its pointer lock, step size, modifier keys
    // and numeric label. Only the additive change from NumSlider.slide is
    // deferred. Typed expressions and key steps keep their original handlers.
    function installSizeSliders(cleanups, stats, editCache, delegates) {
        const project = activeProject, format = Format, undo = Undo;
        const proto = typeof NumSlider === 'function' && NumSlider.prototype;
        const originalSlide = proto?.slide, originalUpdate = proto?.update;
        const slideSource = bulkFunctionSource(originalSlide);
        if (!['this.sliding_start_pos', 'this.sensitivity', 'this.pre=', 'this.getInterval(',
            'this.change(', 'this.update()', 'Blockbench.setStatusBarText('].every(key => slideSource.includes(key))) return;
        const controller = Cube.preview_controller, geometry = controller.updateGeometry;
        const {resize, mapAutoUV, size, getSize} = Cube.prototype;
        if (!['this.mapAutoUV(', 'this.preview_controller.updateGeometry(', 'TickUpdates.selection']
            .every(key => bulkFunctionSource(resize).includes(key))) return;

        let session, driving, canceled;
        stats.sizeSliderPreviews = stats.sizeSliderCommits = stats.sizeSliderCancels = 0;

        function allowed() {
            return state.enabled && state.settings.bulk_transform && activeProject === project &&
                Project === project && Format === format && Undo === undo && Modes.edit && !project.EditSession &&
                !Transformer.dragging && !format.integer_size &&
                !(format.cube_size_limiter && !settings.deactivate_size_limit.value) &&
                !BarItems.mirror_modeling?.value && !BarItems.proportional_editing?.value;
        }

        function compatibleCube(cube) {
            return Object.getPrototypeOf(cube) === Cube.prototype && cube.selected && !cube.locked &&
                cube.preview_controller === controller && cube.resize === resize && cube.mapAutoUV === mapAutoUV &&
                cube.size === size && cube.getSize === getSize && !cube.box_uv && !cube.autouv &&
                cube.temp_data.old_size === undefined && OutlinerNode.uuids[cube.uuid] === cube;
        }

        function candidate(item, axis, save) {
            if (!save || Undo.current_save !== save || !allowed() || !stockBulkGeometry(controller) ||
                controller.updateGeometry !== geometry ||
                controller.events?.update_geometry?.length !== 1 ||
                controller.events.update_geometry[0] !== markCubeDirty ||
                item.events?.changed?.length || item.events?.update?.length) return;
            const cache = editCache(), bulk = cache?.bulk;
            const binding = renderers.get(Preview.selected?.renderer);
            const selected = project.selected_elements, before = save.aspects?.elements;
            if (!bulk || !cache.bulkActive || bulk.invalid || bulk.sliderPreview || bulk.ghost.visible ||
                bulk.uniforms.mcmoOperation.value !== 0 || cache.previewChanged() || cache.dirty.size ||
                cache.selectionDirty.size || cache.nativeCubes.size !== selected.length ||
                !selected.length || selected.length !== cache.records.size ||
                selected.length !== before?.length || selected.length !== bulk.entries.length ||
                !binding || !canRenderBuffers(binding, Canvas.scene, binding.preview.camera)) return;
            const lo = [0, 0, 0], hi = [0, 0, 0];
            if (!before.every((cube, index) => {
                const entry = bulk.lookup.get(cube), saved = save.elements?.[cube.uuid];
                return cube === selected[index] && compatibleCube(cube) && entry?.mesh === cube.mesh &&
                    entry.visible && entry.outlined && saved && sameSizeState(cube, saved) &&
                    sameCubeShape(cube, entry.mesh, lo, hi);
            })) return;
            return {item, cache, bulk, selected, before, save, axis, delta: 0, base: item.get(),
                revision: cache.nativeCubeRevision, centered: !!settings.transform_cube_from_center?.value};
        }

        function sameSizeState(cube, saved) {
            return saved.inflate === cube.inflate && saved.stretch.equals(cube.stretch) &&
                saved.from.equals(cube.from) && saved.to.equals(cube.to) && saved.origin.equals(cube.origin);
        }

        function current(s) {
            return allowed() && undo.current_save === s.save && s.selected === project.selected_elements &&
                s.selected.length === s.before.length && s.selected[0] === s.before[0] &&
                s.centered === !!settings.transform_cube_from_center?.value;
        }

        function reset(s) {
            session = null;
            const {bulk} = s;
            bulk.sliderPreview = false;
            bulk.uniforms.mcmoOperation.value = 0;
            bulk.uniforms.mcmoFrom.value.set(0, 0, 0);
            bulk.uniforms.mcmoTo.value.set(0, 0, 0);
            previewScheduler?.wake();
        }

        function cancel(release = false) {
            const s = session;
            if (!s) return;
            reset(s);
            canceled = s.item;
            if (undo.current_save === s.save) undo.cancelEdit(false);
            stats.sizeSliderCancels++;
            if (Project === project) safe(() => s.item.update());
            if (release && s.item.sliding) {
                // Let the native stop callback remove its document handlers
                // and release pointer lock, including after touch cancellation.
                document.dispatchEvent(s.touch ? new Event('touchend', {bubbles: true}) :
                    new MouseEvent('mouseup', {bubbles: true, button: 0}));
            }
        }

        const restore = [];
        function method(item, key, replacement) {
            const own = Object.getOwnPropertyDescriptor(item, key);
            delegates.set(replacement, item[key]);
            Object.defineProperty(item, key, own ? {...own, value: replacement} :
                {value: replacement, configurable: true, writable: true});
            restore.push(() => {
                delegates.delete(replacement);
                if (item[key] !== replacement) return;
                if (own) Object.defineProperty(item, key, own);
                else delete item[key];
            });
        }

        for (const [axis, letter] of ['x', 'y', 'z'].entries()) {
            const item = BarItems['slider_size_' + letter];
            if (!item || item.slide !== originalSlide || item.update !== originalUpdate ||
                !['onBefore', 'onAfter', 'get', 'change'].every(key =>
                    typeof item[key] === 'function' && Object.getOwnPropertyDescriptor(item, key)?.writable) ||
                !bulkFunctionSource(item.get).includes('.getSize(')) continue;
            const {onBefore, change, get, onAfter} = item;
            if (Object.hasOwn(item, 'slide') ? !Object.getOwnPropertyDescriptor(item, 'slide').writable :
                !Object.isExtensible(item)) continue;
            let armed;

            function before() {
                if (this !== item) return onBefore.apply(this, arguments);
                if (session) cancel(true);
                canceled = null;
                const idle = Undo === undo && !undo.current_save;
                const result = onBefore.apply(this, arguments);
                // Do the one-time selection checks next to Undo.initEdit,
                // before NumSlider starts receiving pointer-lock movement.
                armed = idle ? safe(() => candidate(item, axis, undo.current_save)) : null;
                return result;
            }

            function slide() {
                if (this !== item || !item.sliding || item.slide !== slide) return originalSlide.apply(this, arguments);
                if (canceled === item) return;
                const s = session;
                if (s?.item === item && (!current(s) || s.cache.bulk !== s.bulk || s.cache.rebuild ||
                    s.cache.nativeCubeRevision !== s.revision || s.bulk.invalid || item.get !== value ||
                    item.change !== applyDelta || item.onAfter !== after || item.update !== originalUpdate ||
                    item.events?.changed?.length || item.events?.update?.length)) {
                    cancel(true);
                    return;
                }
                const previous = driving;
                driving = item;
                try { return originalSlide.apply(this, arguments); }
                finally { driving = previous; }
            }

            function value() {
                return this === item && session?.item === item ? session.base + session.delta : get.apply(this, arguments);
            }

            function applyDelta(modify, event) {
                if (this !== item || driving !== item || !item.sliding || item.get !== value ||
                    item.onAfter !== after || item.update !== originalUpdate) return change.apply(this, arguments);
                let s = session;
                if (!s && armed) {
                    s = armed;
                    armed = null;
                    if (current(s) && s.cache.bulk === s.bulk && s.cache.bulkActive && !s.cache.rebuild &&
                        !item.events?.changed?.length && !item.events?.update?.length &&
                        !s.bulk.invalid && s.cache.nativeCubeRevision === s.revision &&
                        !s.cache.dirty.size && !s.cache.selectionDirty.size && Number.isFinite(s.base)) {
                        session = s;
                        s.bulk.sliderPreview = true;
                        s.bulk.uniforms.mcmoFrom.value.set(0, 0, 0);
                        s.bulk.uniforms.mcmoTo.value.set(0, 0, 0);
                    } else s = null;
                }
                if (s?.item !== item) return change.apply(this, arguments);
                const delta = modify(s.delta);
                if (!Number.isFinite(Math.fround(delta))) {
                    cancel(true);
                    return;
                }
                s.delta = delta;
                s.touch = !!event?.touches;
                const uniforms = s.bulk.uniforms;
                const half = s.centered ? delta * 0.5 : 0;
                uniforms.mcmoFrom.value.setComponent(axis, -half);
                uniforms.mcmoTo.value.setComponent(axis, delta - half);
                uniforms.mcmoOperation.value = 7;
                stats.sizeSliderPreviews++;
                previewScheduler?.wake();
            }

            function after() {
                if (this !== item) return onAfter.apply(this, arguments);
                armed = null;
                if (canceled === item) {
                    canceled = null;
                    return;
                }
                const s = session;
                if (s?.item !== item) return onAfter.apply(this, arguments);
                if (!s.delta || !current(s) || !s.before.every((cube, index) => cube === s.selected[index] &&
                    compatibleCube(cube) && sameSizeState(cube, s.save.elements[cube.uuid]))) {
                    cancel();
                    canceled = null;
                    return;
                }
                reset(s);
                try {
                    change.call(item, n => n + s.delta);
                    const result = onAfter.apply(this, arguments);
                    stats.sizeSliderCommits++;
                    return result;
                } catch (error) {
                    if (undo.current_save === s.save) undo.cancelEdit(true);
                    throw error;
                } finally {
                    item.update();
                }
            }

            method(item, 'onBefore', before);
            method(item, 'onAfter', after);
            method(item, 'get', value);
            method(item, 'change', applyDelta);
            method(item, 'slide', slide);
        }

        if (!restore.length) return;
        function check() {
            if (session && (!session.item.sliding || !current(session) ||
                session.cache.nativeCubeRevision !== session.revision)) cancel(true);
        }
        function escape(event) {
            if (session && event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                cancel(true);
            }
        }
        const abort = () => cancel(true);
        const visibility = () => { if (document.hidden) abort(); };
        const pointerCancel = event => {
            if (session && (!event.pointerType || (event.pointerType === 'touch') === session.touch)) abort();
        };
        listen(Blockbench, 'update_selection render_frame', check, cleanups);
        listen(Blockbench, 'select_mode change_view_mode undo redo', abort, cleanups);
        for (const [target, event, listener] of [[document, 'keydown', escape], [document, 'pointercancel', pointerCancel],
            [document, 'touchcancel', abort], [document, 'visibilitychange', visibility], [window, 'blur', abort]]) {
            target.addEventListener(event, listener, true);
            cleanups.push(() => target.removeEventListener(event, listener, true));
        }
        // Undo the outer hooks before the existing transform action wrappers.
        cleanups.unshift(() => {
            try { cancel(true); }
            finally { for (const restoreMethod of restore.reverse()) restoreMethod(); }
        });
    }
