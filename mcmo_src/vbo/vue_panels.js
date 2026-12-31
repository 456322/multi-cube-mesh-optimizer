    // These optimizations only apply to the stock Vue 2 templates. Never
    // replace Vue.prototype, freeze model data, or suspend the render watcher.
    let panelCleanup = null;
    let outlinerSwitchHeld = false;
    const outlinerRowSchedulers = new Set();

    // Project selection can replace thousands of keyed rows in one Vue tick.
    // Keep newly mounted rows native while the first model frame is settling.
    // This changes only MCMO's row conversion timing and leaves Blockbench's
    // tree, hit testing, search and drag implementation intact.
    function setOutlinerSwitchHeld(held) {
        outlinerSwitchHeld = !!held;
        if (!outlinerSwitchHeld) {
            for (const schedule of outlinerRowSchedulers) safe(schedule);
        }
    }

    // Use Blockbench's own UV-to-pixel conversion, margins and native boxes.
    // Filter the template input only. Selection, undo and dragging still use
    // the complete model, including objects behind the topmost visible box.
    function uvViewBounds(vm) {
        const viewport = vm.$refs.viewport;
        if (!viewport || !(vm.width > 0 && vm.height > 0) ||
            !(vm.inner_width > vm.width || vm.inner_height > vm.height)) return null;
        const scale = parseFloat(vm.toPixels(1));
        if (!(scale > 0 && Number.isFinite(scale))) return null;
        const margin = vm.getFrameMargin();
        const left = viewport.scrollLeft, top = viewport.scrollTop;
        const pad = 96;
        return {
            left, top,
            x0: (left - margin[0] - pad) / scale,
            y0: (top - margin[1] - pad) / scale,
            x1: (left - margin[0] + vm.width + pad) / scale,
            y1: (top - margin[1] + vm.height + pad) / scale,
            width: vm.inner_width / scale, height: vm.inner_height / scale
        };
    }

    function uvOutside(bounds, x0, y0, x1, y1) {
        // Out-of-texture UVs may affect scroll extents. Keep those mounted.
        return bounds && x0 >= 0 && y0 >= 0 && x1 <= bounds.width && y1 <= bounds.height &&
            (x1 < bounds.x0 || y1 < bounds.y0 || x0 > bounds.x1 || y0 > bounds.y1);
    }

    // In the native "all elements" view unselected per-face rectangles are
    // pointer-events:none. A project change can otherwise allocate six Vue
    // nodes, styles and three listeners per Cube, all in the same tick.
    function createUVBackground(vm) {
        let canvas, ctx;
        function clear() {
            if (!canvas) return;
            canvas.remove();
            canvas.width = canvas.height = 0;
            canvas = ctx = null;
        }
        function paint(input, view, bounds) {
            const frame = vm.$refs.frame;
            const paintOverlay = vm.mode === 'paint' && vm.uv_overlay;
            const allElements = !paintOverlay && vm.display_uv === 'all_elements';
            if (input.length < 128 || !frame?.isConnected || (!paintOverlay && !allElements) ||
                (!paintOverlay && (!input.every(c => c?.constructor === Cube && !c.box_uv) ||
                    !input.some(c => !view.includes(c))))) return;
            const scale = parseFloat(vm.toPixels(1));
            if (!(scale > 0 && Number.isFinite(scale) && vm.inner_width > 0 && vm.inner_height > 0)) return;
            // Only allocate the visible region plus the same scroll margin
            // as the normal face filter. Never allocate a zoom-sized bitmap.
            const x = bounds ? Math.max(-2, Math.floor(bounds.x0 * scale)) : -2;
            const y = bounds ? Math.max(-2, Math.floor(bounds.y0 * scale)) : -2;
            const right = bounds ? Math.min(vm.inner_width + 2, bounds.x1 * scale) : vm.inner_width + 2;
            const bottom = bounds ? Math.min(vm.inner_height + 2, bounds.y1 * scale) : vm.inner_height + 2;
            const w = Math.ceil(right - x), h = Math.ceil(bottom - y);
            if (!(w > 0 && h > 0)) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2048 / Math.max(w, h), Math.sqrt(1048576 / (w * h)));
            const width = Math.floor(w * dpr), height = Math.floor(h * dpr);
            if (!width || !height) return;
            if (!canvas) {
                canvas = document.createElement('canvas');
                canvas.className = 'mcmo-uv-background';
                Object.assign(canvas.style, {position: 'absolute', pointerEvents: 'none', zIndex: '1'});
                ctx = canvas.getContext('2d');
            }
            if (!ctx || ctx.isContextLost?.()) return;
            const css = getComputedStyle(frame);
            const fill = css.getPropertyValue('--color-uv-background').trim();
            const border = css.getPropertyValue('--color-text').trim();
            const line = parseFloat(css.getPropertyValue('--uv-line-width'));
            if (!fill || !border || !(line > 0)) return;
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            Object.assign(canvas.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'});
            ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -y * height / h);
            ctx.clearRect(x, y, w, h);
            ctx.fillStyle = fill;
            ctx.strokeStyle = border;
            ctx.lineWidth = line;
            // Consecutive identical UVs can cover an entire atlas. Composite
            // them once to avoid trading thousands of nodes for GPU overdraw.
            const rgba = ctx.fillStyle.match(/^rgba\((.+),\s*([\d.]+)\)$/);
            let left, top, rw, rh, repeats = 0, count = 0;
            function flush() {
                if (!repeats) return;
                if (rgba && repeats > 1) {
                    ctx.fillStyle = 'rgba(' + rgba[1] + ',' + (1 - (1 - Number(rgba[2])) ** repeats) + ')';
                }
                ctx.fillRect(left, top, rw, rh);
                if (rgba && repeats > 1) ctx.fillStyle = fill;
                ctx.strokeRect(left + line / 2, top + line / 2, rw - line, rh - line);
            }
            const native = [];
            for (const cube of input) {
                if (cube?.constructor !== Cube || cube.box_uv || view.includes(cube)) {
                    native.push(cube);
                    continue;
                }
                let standardPaintFaces = true;
                if (paintOverlay) {
                    for (const key in cube.faces) {
                        const face = cube.faces[key];
                        if (face?.constructor !== CubeFace || face.getTexture !== CubeFace.prototype.getTexture ||
                            !Array.isArray(face.uv) || face.uv.length !== 4 || !face.uv.every(Number.isFinite)) {
                            standardPaintFaces = false;
                            break;
                        }
                    }
                }
                // Paint mode shows every mapped face only as a wireframe.
                // Keep selected faces in Vue so their extra selection outline
                // and any custom face behavior stay native.
                if (paintOverlay && (!standardPaintFaces ||
                    (typeof cube.getTypeBehavior === 'function' && !cube.getTypeBehavior('cube_faces')))) {
                    native.push(cube);
                    continue;
                }
                for (const key in cube.faces) {
                    const face = cube.faces[key];
                    if (!face || !view.visible(face) ||
                        !(face.getTexture() == vm.texture || vm.texture == 0) || face.texture === null) continue;
                    const [u, v, u2, v2] = face.uv;
                    const l = Math.min(u, u2) * scale - 1, t = Math.min(v, v2) * scale - 1;
                    const a = Math.abs(u2 - u) * scale + 2, b = Math.abs(v2 - v) * scale + 2;
                    // Preserve native scroll extents for out-of-atlas UVs.
                    if (!(l >= -1 && t >= -1 && l + a <= vm.inner_width + 1.001 && t + b <= vm.inner_height + 1.001)) return;
                    count++;
                    if (l === left && t === top && a === rw && b === rh) {
                        repeats++;
                    } else {
                        flush();
                        left = l; top = t; rw = Math.max(a, line * 2); rh = Math.max(b, line * 2);
                        repeats = 1;
                    }
                }
            }
            flush();
            if (!count) return;
            canvas.dataset.faces = String(count);
            if (canvas.parentNode !== frame) frame.appendChild(canvas);
            return native;
        }
        return {paint, clear};
    }

    function patchUVSelection(vm) {
        const options = vm?.$options;
        const template = options?.template;
        const loop = 'v-for="element in getDisplayedUVElements()"';
        if (typeof template !== 'string' || !template.includes(loop) || !template.includes('class="cube_box_uv uv_face"') ||
            'mcmoUV' in vm || Vue.compile(template).render !== options.render) return;
        const original = options.render;
        const replacement = template.replace(loop, 'v-for="element in mcmoUV.items()"')
            .replace('class="cube_box_uv uv_face"', 'class="cube_box_uv uv_face" :data-mcmo-box="element.uuid"')
            .replaceAll('mappable_elements.includes(element)', 'mcmoUV.includes(element)')
            .replace('v-if="(face.getTexture() == texture || texture == 0)', 'v-if="mcmoUV.visible(face) && (face.getTexture() == texture || texture == 0)')
            .replace(/(class="uv_fill" [^>]*?v-if="[^"]+" :style="\{)/g, '$1backgroundColor: mcmoUV.fill(element), ')
            .replace(/element\.size\(([012]), 'box_uv'\)/g, 'mcmoUV.size(element, $1)');
        if (replacement.split('mcmoUV.fill(element)').length !== 3) return;
        const compiled = Vue.compile(replacement);
        if (compiled.staticRenderFns.length !== options.staticRenderFns.length) return;

        const canStack = typeof CSS !== 'undefined' &&
            CSS.supports('color', 'rgb(from red r g b / calc(1 - pow(1 - alpha, 2)))');
        // Older templates still filter per-face UVs in Paint, even with
        // the overlay enabled. Let their native selection predicate run.
        const paintShowsAll = template.includes("|| mode == 'paint' || isFaceSelected(element, key)");
        let frame, bounds, awaitingFrame = false;
        const background = createUVBackground(vm);
        const view = {
            version: 0,
            clippedBoxes: false,
            includes(element) {
                if (!frame.selected) frame.selected = vm.mappable_element_set || new Set(vm.mappable_elements);
                return frame.selected.has(element);
            },
            visible(face) {
                if (!bounds || !face.uv) return true;
                const [x0, y0, x1, y1] = face.uv;
                return !uvOutside(bounds, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
            },
            items() {
                const input = vm.getDisplayedUVElements();
                const overlay = vm.mode === 'paint' && !!vm.uv_overlay;
                if (overlay && vm.display_uv === 'selected_faces' && !paintShowsAll) return input;
                // Vue updates the element ref and overlay CSS after render.
                // Wait for that patch before sampling geometry and theme
                // values. Avoid mounting a full set of temporary face nodes.
                const node = vm.$refs.frame;
                if (input.length >= 128 && (overlay || vm.display_uv === 'all_elements') &&
                    (!node || node.classList.contains('overlay_mode') !== overlay) && !awaitingFrame) {
                    awaitingFrame = true;
                    vm.$nextTick(() => {
                        if (vm.mcmoUV !== view || vm._isDestroyed) return;
                        if (vm.$refs.frame) vm.$forceUpdate();
                        else awaitingFrame = false;
                    });
                    return [];
                }
                awaitingFrame = false;
                const foreground = background.paint(input, view, bounds);
                if (foreground) {
                    frame.painted = true;
                    return foreground;
                }
                const output = [];
                const all = vm.display_uv === 'all_elements';
                let previous;
                for (const element of input) {
                    if (!(element instanceof Cube) || !element.box_uv || !element.uv_offset ||
                        element.size !== Cube.prototype.size) {
                        previous = null;
                        output.push(element);
                        continue;
                    }
                    const size = element.size(undefined, 'box_uv');
                    const [sx, sy, sz] = size;
                    const [x, y] = element.uv_offset;
                    if (sx >= 0 && sy >= 0 && sz >= 0 &&
                        uvOutside(bounds, x, y, x + 2 * (sx + sz), y + sy + sz)) {
                        if (!all || view.includes(element)) view.clippedBoxes = true;
                        continue;
                    }
                    const selected = !all || view.includes(element);
                    // Only consecutive boxes in the same stacking layer can
                    // share a fill. Preserve the last (native hit-test) target.
                    if (canStack && previous && previous.selected === selected && previous.x === x && previous.y === y &&
                        previous.size[0] === sx && previous.size[1] === sy && previous.size[2] === sz) {
                        if (previous.count > 1) frame.boxes.delete(output.pop());
                        previous.count++;
                    } else {
                        previous = {x, y, size, selected, first: element, count: 1};
                    }
                    output.push(element);
                    frame.boxes.set(element, previous);
                }
                return output;
            },
            size(element, axis) {
                const box = frame.boxes.get(element);
                return box ? box.size[axis] : element.size(axis, 'box_uv');
            },
            fill(element) {
                const stack = frame.boxes.get(element);
                if (!stack || stack.first !== element || stack.count <= 2) return;
                // Composite the lower fills using the current theme's alpha.
                // The top box draws its original borders and handles all input.
                return 'rgb(from var(--color-uv-background) r g b / calc(1 - pow(1 - alpha, ' + (stack.count - 1) + ')))';
            }
        };
        function render(h) {
            view.version++;
            view.clippedBoxes = false;
            const paintOverlay = vm.mode === 'paint' && vm.uv_overlay;
            if (vm.mcmoUV !== view || (vm.mode !== 'uv' && !paintOverlay) ||
                !state.settings.uv_panel_enabled_when_optimized) {
                bounds = null;
                background.clear();
                return original.call(this, h);
            }
            frame = {boxes: new Map(), selected: null};
            bounds = uvViewBounds(vm);
            try {
                return compiled.render.call(this, h);
            } finally {
                if (!frame.painted) background.clear();
                frame = null;
            }
        }
        function onScroll(event) {
            if (!bounds || event.target !== vm.$refs.viewport) return;
            if (Math.abs(event.target.scrollLeft - bounds.left) > 48 ||
                Math.abs(event.target.scrollTop - bounds.top) > 48) vm.$forceUpdate();
        }
        const root = vm.$el;
        root.addEventListener('scroll', onScroll, true);
        vm.mcmoUV = view;
        options.render = render;
        vm.$forceUpdate();
        return () => {
            background.clear();
            root.removeEventListener('scroll', onScroll, true);
            if (options.render === render) options.render = original;
            if (vm.mcmoUV === view) delete vm.mcmoUV;
            if (!vm._isDestroyed) vm.$forceUpdate();
        };
    }

    // Keep the original element, classes, tooltip, toggle attribute, key and
    // listeners. A functional icon has no child instance or render watcher.
    function createRowIcon(Icon) {
        const cache = new Map();
        let getIcon = Blockbench.getIconNode;
        return Vue.extend({
            functional: true,
            render(h, {data}) {
                const {icon, color} = data.attrs;
                if (typeof icon !== 'string' || icon.length > 128 ||
                    (color && typeof color !== 'string')) return h(Icon, data);
                if (getIcon !== Blockbench.getIconNode) {
                    getIcon = Blockbench.getIconNode;
                    cache.clear();
                }
                const key = icon + '\0' + (color || '');
                let shape = cache.get(key);
                if (!shape) {
                    const node = Blockbench.getIconNode(icon, color);
                    shape = {tag: node.tagName, classes: node.className, color: node.style.color,
                        src: node.getAttribute('src'), text: node.textContent};
                    if (cache.size >= 128) cache.clear();
                    cache.set(key, shape);
                }
                // Data and listeners belong to this VNode. Only immutable icon
                // descriptions are shared between rows.
                delete data.attrs.icon;
                delete data.attrs.color;
                if (shape.src != null) data.attrs.src = shape.src;
                data.staticClass = data.staticClass ? data.staticClass + ' ' + shape.classes : shape.classes;
                data.style = {color: shape.color};
                return h(shape.tag, data, shape.text);
            }
        });
    }

    function watchOutlineCamera(moved, setHeld) {
        const listeners = [];
        const controlsByPreview = new Map();
        const held = new Set();
        const observer = typeof MutationObserver === 'function' ? new MutationObserver(syncControls) : null;

        function watchParents() {
            if (!observer) return;
            observer.disconnect();
            // A plugin can delete a viewport without emitting resize_window.
            // Observe only the held canvas's parent chain while it is held.
            for (const {canvas} of held) {
                for (let parent = canvas.parentNode; parent; parent = parent.parentNode) {
                    observer.observe(parent, {childList: true});
                }
            }
        }
        function syncControls() {
            const wasHeld = held.size > 0;
            for (const [preview, entry] of controlsByPreview) {
                if (preview.canvas === entry.canvas && entry.canvas.isConnected &&
                    preview.controls === entry.controls && Preview.all.includes(preview)) continue;
                entry.dispose();
                controlsByPreview.delete(preview);
                held.delete(entry);
            }
            for (const preview of Preview.all) {
                const {canvas, controls} = preview;
                if (!canvas?.isConnected || preview.offscreen || controls?.domElement !== canvas ||
                    !controls.addEventListener || !controls.removeEventListener || controlsByPreview.has(preview)) continue;
                const entry = {canvas, controls};
                const start = () => {
                    if (!canvas.isConnected || held.has(entry)) return;
                    held.add(entry);
                    setHeld(true);
                    watchParents();
                };
                const end = () => {
                    if (!held.delete(entry)) return;
                    if (!held.size) setHeld(false);
                    watchParents();
                };
                controls.addEventListener('start', start);
                controls.addEventListener('end', end);
                // Through 5.1 only updateSceneScale emits the Blockbench
                // event. Direct controls.update() still emits change.
                const legacy = String(controls.updateSceneScale).includes('update_camera_position');
                if (legacy) controls.addEventListener('change', moved);
                entry.dispose = () => {
                    controls.removeEventListener('start', start);
                    controls.removeEventListener('end', end);
                    if (legacy) controls.removeEventListener('change', moved);
                };
                controlsByPreview.set(preview, entry);
            }
            if (wasHeld && !held.size) setHeld(false);
            watchParents();
        }
        function release(event) {
            if (!held.size || (event.type === 'visibilitychange' && !document.hidden) ||
                (event.type === 'pointerup' && event.pointerType === 'touch') ||
                (event.type === 'touchend' && event.touches?.length) ||
                (event.type === 'mouseup' && event.buttons)) return;
            held.clear();
            watchParents();
            setHeld(false);
        }
        listen(Blockbench, 'update_camera_position', moved, listeners);
        listen(Blockbench, 'resize_window', syncControls, listeners);
        window.addEventListener('blur', release);
        const releaseEvents = ['mouseup', 'pointerup', 'pointercancel', 'touchend', 'touchcancel', 'visibilitychange'];
        for (const type of releaseEvents) document.addEventListener(type, release, true);
        syncControls();
        return () => {
            window.removeEventListener('blur', release);
            for (const type of releaseEvents) document.removeEventListener(type, release, true);
            for (const cleanup of listeners) safe(cleanup);
            for (const {dispose} of controlsByPreview.values()) safe(dispose);
            controlsByPreview.clear();
            held.clear();
            observer?.disconnect();
        };
    }

    function patchCubeRows(panel) {
        const Tree = Vue.component('vue-tree-item');
        const Icon = Vue.component('dynamic-icon');
        const template = Tree?.options.template;
        if (!panel || !Icon || typeof template !== 'string' || !template.includes('class="outliner_object"') ||
            !template.includes('<dynamic-icon') || Tree.options.components['dynamic-icon'] !== Icon) return;
        const iconRenderer = String(Icon.options.render);
        if (!['getIconNode', 'textContent', '$listeners'].every(token => iconRenderer.includes(token))) return;
        const native = Vue.compile(template);
        const dynamicClasses = template.includes(':class="getOutlinerNodeClasses(node)"');
        const classMethod = Tree.options.methods.getOutlinerNodeClasses;
        if (dynamicClasses && !String(classMethod).includes('get_outliner_node_classes')) return;
        const optimized = dynamicClasses
            ? template.replace(':class="getOutlinerNodeClasses(node)"', ':class="{selected: mcmoRowSelected}"')
            : template.replace('selected: node.selected }"', 'selected: mcmoRowSelected }"');
        if (optimized === template) return;
        const fast = Vue.compile(optimized);
        if (fast.staticRenderFns.length !== native.staticRenderFns.length) return;
        const InlineIcon = createRowIcon(Icon);
        // An unrelated status-bar or viewport repaint otherwise visits the
        // stacked descendants of every expanded branch. Isolate the scroll
        // container once without clipping, resizing or hiding any row.
        const list = panel.$el?.querySelector('ul#cubes_list');
        const isolate = list && !list.style.isolation;
        if (isolate) list.style.isolation = 'isolate';
        const rows = new Map();
        const pending = panel.$children.slice();
        let stopCamera;
        let cameraHeld = false;
        let frame = null;
        let timer = null;
        let quietAfter = 0;
        let batchSize = 24;
        let disposed = false;
        function customClasses(vm) {
            return dynamicClasses && (Blockbench.events?.get_outliner_node_classes?.length ||
                rows.get(vm)?.classGetter !== vm.getOutlinerNodeClasses);
        }
        function render(h) {
            if (disposed || !rows.has(this) || customClasses(this) || !(this.node instanceof Cube)) {
                return native.render.call(this, h);
            }
            return fast.render.call(this, h);
        }
        function attach(vm) {
            if (vm._isDestroyed || vm.constructor !== Tree || vm.options !== panel.options ||
                !(vm.node instanceof Cube) || vm.node.children || rows.has(vm) ||
                vm.$options.render !== native.render || 'mcmoRowSelected' in vm) return;

            const options = vm.$options;
            // Vue binds declared methods on each instance. Leave a directly
            // replaced row method or a custom component registration alone.
            if (options.components['dynamic-icon'] !== Icon || (dynamicClasses &&
                (options.methods.getOutlinerNodeClasses !== classMethod ||
                 vm.getOutlinerNodeClasses?.name !== 'bound ' + classMethod.name))) return;
            const components = Object.create(options.components);
            components['dynamic-icon'] = InlineIcon;
            const previous = Object.getOwnPropertyDescriptor(options, 'components');
            options.components = components;
            options.render = render;
            vm.mcmoRowSelected = !!vm.node.selected;
            // Selection alone only changes the class on the existing div.
            // Vue still owns input, model binding, toggles and every event.
            const unwatch = vm.$watch(() => !!vm.node.selected, selected => {
                vm.mcmoRowSelected = selected;
                if (customClasses(vm) || options.render !== render) {
                    vm.$forceUpdate();
                } else if (vm.$el?.firstElementChild) {
                    const row = vm.$el.firstElementChild;
                    row.classList.toggle('selected', selected);
                    // Vue 2 caches the last class string written by its patcher.
                    // The next full render must reconcile even after a rapid
                    // deselect + disable or a subsequent third-party hook.
                    row._prevClass = undefined;
                }
            });
            function forget() { rows.delete(vm); }
            vm.$once('hook:beforeDestroy', forget);
            const cleanup = () => {
                vm.$off('hook:beforeDestroy', forget);
                unwatch();
                if (options.render === render) options.render = native.render;
                if (options.components === components) {
                    if (previous) Object.defineProperty(options, 'components', previous);
                    else delete options.components;
                }
                delete vm.mcmoRowSelected;
                if (!vm._isDestroyed) vm.$forceUpdate();
            };
            rows.set(vm, {cleanup, classGetter: vm.getOutlinerNodeClasses});
            if (vm._isMounted) vm.$forceUpdate();
        }

        // Newly opened groups and newly created Cubes take the short path on
        // first mount. Convert already mounted rows in bounded batches.
        function beforeMount() {
            if (disposed) return;
            if (outlinerSwitchHeld) {
                pending.push(this);
                return;
            }
            attach(this);
        }
        const hooks = Tree.options.beforeMount;
        const installed = (hooks || []).concat(beforeMount);
        Tree.options.beforeMount = installed;
        function cameraMoved(event) {
            const preview = event?.preview ?? event?.target?.preview;
            if (preview?.canvas?.isConnected && !preview.offscreen) quietAfter = performance.now() + 100;
        }
        function cancelBatch() {
            frame = cancelFrame(frame);
            timer = cancelTimer(timer);
        }
        function setCameraHeld(held) {
            cameraHeld = held;
            if (held) cancelBatch();
            else {
                quietAfter = performance.now() + 100;
                scheduleBatch();
            }
        }
        function scheduleBatch() {
            if (disposed || cameraHeld || frame !== null || timer !== null) return;
            const remaining = quietAfter - performance.now();
            if (remaining > 0) {
                timer = setTimeout(updateBatch, Math.ceil(remaining));
                return;
            }
            // A background Electron window can suspend animation frames.
            frame = requestAnimationFrame(updateBatch);
            timer = setTimeout(updateBatch, 50);
        }
        const wakeAfterSwitch = () => {
            quietAfter = performance.now() + 100;
            scheduleBatch();
        };
        outlinerRowSchedulers.add(wakeAfterSwitch);
        function updateBatch() {
            if (disposed) return;
            cancelBatch();
            if (cameraHeld || outlinerSwitchHeld) return;
            // Lines in the queue are still native and can respond to clicks.
            // Defer only MCMO's conversion while the user moves a camera.
            if (performance.now() < quietAfter) {
                scheduleBatch();
                return;
            }
            const start = performance.now();
            let budget = batchSize;
            while (pending.length && budget-- > 0) {
                const vm = pending.pop();
                if (vm._isDestroyed || vm.constructor !== Tree) continue;
                if (vm.node?.children) {
                    for (const child of vm.$children) if (child.constructor === Tree) pending.push(child);
                }
                attach(vm);
            }
            if (!pending.length) {
                stopCamera?.();
                stopCamera = null;
                return;
            }
            // Include the Vue patch queued by $forceUpdate in the cost of
            // the batch. Timing only attach() misses most of the work.
            Vue.nextTick(() => {
                if (disposed) return;
                const elapsed = performance.now() - start;
                if (elapsed > 2) batchSize = Math.max(8, Math.floor(batchSize / 2));
                else if (elapsed < 1) batchSize = Math.min(48, batchSize + 8);
                scheduleBatch();
            });
        }
        if (pending.length) {
            stopCamera = watchOutlineCamera(cameraMoved, setCameraHeld);
            scheduleBatch();
        }
        return () => {
            disposed = true;
            outlinerRowSchedulers.delete(wakeAfterSwitch);
            cancelBatch();
            stopCamera?.();
            stopCamera = null;
            pending.length = 0;
            if (isolate && list.style.isolation === 'isolate' && !list.style.getPropertyPriority('isolation')) {
                list.style.removeProperty('isolation');
            }
            if (Tree.options.beforeMount === installed && installed[installed.length - 1] === beforeMount &&
                installed.length === (hooks?.length || 0) + 1 && (!hooks || hooks.every((fn, i) => installed[i] === fn))) {
                if (hooks) Tree.options.beforeMount = hooks;
                else delete Tree.options.beforeMount;
            } else if (Tree.options.beforeMount?.includes(beforeMount)) {
                Tree.options.beforeMount = Tree.options.beforeMount.filter(fn => fn !== beforeMount);
            }
            for (const {cleanup} of rows.values()) cleanup();
            rows.clear();
        };
    }

    function syncVuePanels() {
        if (panelCleanup) {
            if (state.enabled && state.settings.vue_panels) return;
            panelCleanup();
            panelCleanup = null;
        }
        if (!state.enabled || !state.settings.vue_panels || typeof Vue === 'undefined' ||
            !Vue.version.startsWith('2.') || !Vue.compile) return;
        const cleanups = [safe(() => patchCubeRows(Outliner.vue)), safe(() => patchUVSelection(UVEditor.vue))];
        panelCleanup = () => { for (const cleanup of cleanups) if (cleanup) safe(cleanup); };
    }
