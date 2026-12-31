    // Avoid resizeWindow's full panel pass, drawing-buffer allocation and
    // outliner traversal while a stock divider is moving. Keep the layout
    // model untouched until release, including the per-mode sidebar widths.
    function installResizePreview(cleanups, stats) {
        if (typeof Interface !== 'object' || !Interface.Resizers ||
            typeof updateInterface !== 'function' || typeof PointerEvent === 'undefined') return;
        const screen = Interface.work_screen, preview = Interface.preview;
        if (!screen || !preview || typeof Blockbench.setCursorTooltip !== 'function') return;
        const handles = new Map();
        const sources = {
            left: ['left_bar_width', 'show_left_bar', 'snapToValues', '128'],
            right: ['right_bar_width', 'show_right_bar', 'snapToValues', '128'],
            top: ['getTopPanel', 'position_data.height', '150'],
            bottom: ['getBottomPanel', 'position_data.height', '150'],
            quad_view_x: ['quad_view_x', 'clientWidth', '95'],
            quad_view_y: ['quad_view_y', 'clientHeight', '95'],
            timeline_head: ['timeline_head', 'head_width', 'snapToValues']
        };
        stats.resizeMoves = stats.resizePreviews = stats.resizeCommits = 0;
        let drag;
        function finish(commit) {
            const d = drag;
            if (!d) return;
            drag = null;
            const {line, node} = d;
            cancelFrame(d.raf);
            for (const dispose of d.off) dispose();
            if (node.hasPointerCapture?.(d.pointer)) safe(() => node.releasePointerCapture(d.pointer));
            node.classList.remove('dragging');
            for (const restore of d.restore.reverse()) restore();
            safe(() => Blockbench.setCursorTooltip());
            if (!commit || !d.moved || !valid(d)) return;
            line.set(d.start, d.delta);
            updateInterface();
            line.update();
            stats.resizeCommits++;
            previewScheduler?.wake();
        }
        function valid(d) {
            return state.enabled && state.settings.resize_preview && Project === d.project &&
                Mode.selected === d.mode && Interface.Resizers[d.id] === d.line &&
                d.node.isConnected && d.line.set === d.setter && d.line.get === d.getter &&
                (!d.panel || d.panel === (d.id === 'top' ? Interface.getTopPanel() : Interface.getBottomPanel()));
        }
        function paint() {
            const d = drag;
            if (!d) return;
            d.raf = null;
            if (!valid(d)) return finish(false);
            const {id, start, delta, style} = d;
            if (!d.centered && id !== 'timeline_head') {
                // Keep the existing drawing buffers and projection intact. Clip
                // the old frame about its centre until the native resize runs.
                d.centered = true;
                for (const view of Preview.all) {
                    if (!preview.contains(view.canvas) || view.aspect_ratio || !view.width || !view.height) continue;
                    style(view.node, 'overflow', 'hidden');
                    for (const layer of [view.canvas, view.css_renderer?.domElement]) {
                        if (layer?.parentElement !== view.node) continue;
                        style(layer, 'position', 'absolute');
                        style(layer, 'left', 'calc(50% - ' + view.width / 2 + 'px)');
                        style(layer, 'top', 'calc(50% - ' + view.height / 2 + 'px)');
                    }
                }
            }
            let size = start + delta, shift = delta;
            if (d.sidebar) {
                const left = id === 'left';
                size = Math.clamp(start + (left ? delta : -delta), 128, window.innerWidth - 120 - d.other);
                size = size === 128 ? 0 : Math.snapToValues(size, [d.snap], left ? 16 : 12);
                shift = (size - start) * (left ? 1 : -1);
                style(screen, 'grid-template-columns', left ?
                    size + 'px auto ' + d.other + 'px' : d.other + 'px auto ' + size + 'px');
                if (d.bar) style(d.bar, 'overflow', 'hidden');
            } else if (d.panel) {
                const top = id === 'top';
                size = Math.min(d.available, Math.max(150, start + (top ? delta : -delta)));
                shift = (size - start) * (top ? 1 : -1);
                style(d.panelNode, 'height', size + 'px');
                style(preview, 'height', Math.max(0, d.available - size) + 'px');
            } else if (id === 'timeline_head') {
                size = Math.snapToValues(Math.clamp(size, 90, d.extent - 40), [d.snap], 12);
                shift = size - start;
            } else {
                size = Math.clamp(start + delta * 100 / d.extent, 5, 95);
                shift = (size - start) * d.extent / 100;
                style(preview, d.axis === 'clientX' ? '--split-x' : '--split-y', size + '%');
            }
            style(d.node, 'transform', (d.axis === 'clientX' ? 'translateX(' : 'translateY(') + shift + 'px)');
            Blockbench.setCursorTooltip(String(Math.round(size)));
            stats.resizePreviews++;
        }
        function start(event) {
            const h = handles.get(event.currentTarget);
            if (drag || !h || event.target !== h.node || event.defaultPrevented || event.button !== 0 ||
                event.isPrimary === false || Blockbench.isMobile || !state.enabled || !state.settings.resize_preview ||
                !Project || Project !== activeProject || Transformer.dragging || Undo.current_save || Dialog.open ||
                h.node.classList.contains('dragging') || h.node.classList.contains('disabled') ||
                !Condition(h.line.condition) || h.node.style.transform) return;
            const {line, node, id} = h;
            const axis = line.horizontal ? 'clientY' : 'clientX';
            const d = {...h, project: Project, mode: Mode.selected, axis, pointer: event.pointerId,
                origin: event[axis], start: line.get(), delta: 0, off: [], restore: [], raf: null};
            if (!valid(d) || !Number.isFinite(d.start)) return;
            if (id === 'left' || id === 'right') {
                d.sidebar = true;
                d.bar = id === 'left' ? Interface.left_bar : Interface.right_bar;
                d.other = id === 'left' ? Interface.right_bar_width : Interface.left_bar_width;
                d.snap = Interface.default_data[id + '_bar_width'];
            } else if (id === 'top' || id === 'bottom') {
                d.panel = id === 'top' ? Interface.getTopPanel() : Interface.getBottomPanel();
                // 4.12 puts the height on the panel itself. 5.x wraps tabs
                // in a shared container and applies it there.
                d.panelNode = d.panel?.container || d.panel?.node;
                if (!d.panelNode?.isConnected || d.panel.folded) return;
                d.available = preview.clientHeight + d.start;
            } else {
                d.extent = id === 'timeline_head' ? Panels.timeline.node.clientWidth :
                    line.horizontal ? preview.clientHeight : preview.clientWidth;
                if (!d.extent) return;
                d.snap = Interface.default_data.timeline_head;
            }
            // Only own styles that still have our last preview value. A
            // host resize or another plugin can replace them at any time.
            const changes = new Map();
            d.style = (element, key, value) => {
                let props = changes.get(element);
                if (!props) changes.set(element, props = new Map());
                const css = element.style;
                let item = props.get(key);
                if (!item) {
                    const old = css.getPropertyValue(key), priority = css.getPropertyPriority(key);
                    props.set(key, item = {});
                    d.restore.push(() => {
                        if (css.getPropertyValue(key) !== item.last) return;
                        if (old) css.setProperty(key, old, priority);
                        else css.removeProperty(key);
                    });
                }
                css.setProperty(key, value);
                item.last = css.getPropertyValue(key);
            };
            const on = (target, name, listener) => {
                target.addEventListener(name, listener, true);
                d.off.push(() => target.removeEventListener(name, listener, true));
            };
            const cancel = () => finish(false);
            const move = e => {
                if (e.pointerId !== d.pointer || drag !== d) return;
                const delta = e[axis] - d.origin;
                if (!Number.isFinite(delta) || delta === d.delta) return;
                d.delta = delta;
                d.moved = true;
                if (e.type === 'pointermove') stats.resizeMoves++;
                if (d.raf == null) d.raf = requestAnimationFrame(paint);
            };
            // Replace only the initiating stock handler. All actual move
            // and release events still reach the document and other plugins.
            event.stopImmediatePropagation();
            node.classList.add('dragging');
            drag = d;
            on(document, 'pointermove', move);
            on(document, 'pointerup', e => {
                if (e.pointerId !== d.pointer) return;
                move(e);
                finish(true);
            });
            on(document, 'pointercancel', e => { if (e.pointerId === d.pointer) cancel(); });
            on(node, 'lostpointercapture', e => { if (e.pointerId === d.pointer) cancel(); });
            on(window, 'blur', cancel);
            on(window, 'resize', cancel);
            on(document, 'visibilitychange', () => { if (document.hidden) cancel(); });
            on(document, 'keydown', e => { if (e.key === 'Escape') cancel(); });
            if (event.isTrusted) safe(() => node.setPointerCapture(d.pointer));
        }
        for (const [id, markers] of Object.entries(sources)) {
            const line = Interface.Resizers[id], node = line?.node;
            if (!node || node.id !== 'resizer_' + id || typeof line.get !== 'function' ||
                typeof line.update !== 'function' || typeof line.set !== 'function' ||
                !markers.every(key => bulkFunctionSource(line.set).includes(key))) continue;
            handles.set(node, {id, line, node, setter: line.set, getter: line.get});
            node.addEventListener('pointerdown', start, true);
        }
        listen(Blockbench, 'unselect_mode select_mode', () => finish(false), cleanups);
        cleanups.push(() => {
            finish(false);
            for (const node of handles.keys()) node.removeEventListener('pointerdown', start, true);
        });
    }
