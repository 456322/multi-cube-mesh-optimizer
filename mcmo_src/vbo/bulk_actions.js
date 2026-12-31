    const bulkSelectionThreshold = 128;
    let bulkSelectionSync;

    function selectionWorkspace() {
        const mode = Mode.selected?.id;
        return (mode === 'edit' || mode === 'paint' || mode === 'animate') && Modes[mode] ? mode : null;
    }

    const paintSelectionTools = new Set(['brush_tool', 'eraser', 'color_picker', 'fill_tool', 'copy_brush',
        'draw_shape_tool', 'gradient_tool', 'selection_tool', 'move_layer_tool', 'pan_tool']);

    function stockSelectionTool(mode, tool = Toolbox.selected) {
        if (!tool || tool.onCanvasMouseMove || tool.raycast_options) return false;
        if (mode !== 'paint') return hoverTools.has(tool.id) && !tool.brush;
        return paintSelectionTools.has(tool.id) && BarItems[tool.id] === tool &&
            !(tool.brush?.screen_space && BarItems.screen_space_brush_projection?.value);
    }

    function bulkFunctionSource(fn) {
        return typeof fn === 'function' ? Function.prototype.toString.call(fn)
            .replace(/'([^'\\]*)'|"([^"\\]*)"|\s+/g, (_, single, double) =>
                single !== undefined || double !== undefined ? '"' + (single ?? double) + '"' : '') : '';
    }

    function stockBulkMark(mark, base, name) {
        const plain = bulkFunctionSource(base);
        if (!new RegExp('^' + name + '\\([\\w$]*\\)\\{(?:return)?Project\\.selected_elements\\.safePush\\(this\\)[;,]' +
            'this\\.selected=(?:true|!0)[;,]TickUpdates\\.selection=(?:true|!0)(?:;returnthis|,this);?\\}$').test(plain)) return false;
        const source = bulkFunctionSource(mark);
        const head = /^(markAsSelected|selectLow)\(\.\.\.([\w$]+)\)\{let([\w$]+)=this\.selected;/.exec(source);
        if (!head || head[1] !== name) return false;
        const [, , args, was] = head;
        const call = 'super.' + name + '(...' + args + ')';
        const rest = source.slice(head[0].length);
        const min = rest.startsWith('if(' + call + ',');
        const guard = min ? 'if(' + call + ',!' + was + '&&' : call + ';if(!' + was + '&&';
        if (!rest.startsWith(guard)) return false;
        const faces = /^[\w$]+\.selected\[0\]\)\{let([\w$]+)=UVEditor\.selected_faces\.slice\(\)(?:,|;let)([\w$]+)=UVEditor\.getSelectedFaces\(this,(?:true|!0)\);/.exec(rest.slice(guard.length));
        if (!faces) return false;
        const [, other, own] = faces;
        const body = rest.slice(guard.length + faces[0].length);
        const condition = other + '?.length&&!' + own + '?.length';
        const before = min ? condition + '&&' : 'if(' + condition + '){';
        const prefix = before + own + '.replace(' + other;
        if (!body.startsWith(prefix)) return false;
        let end = body.slice(prefix.length);
        if (name === 'markAsSelected') {
            const filter = /^\.filter\(([\w$]+)=>this\.faces\[\1\]\)/.exec(end);
            if (!filter) return false;
            end = end.slice(filter[0].length);
        }
        return end === (min ? ')}returnthis}' : ');}}returnthis;}');
    }

    function withBulkMethod(object, key, value, run) {
        const own = Object.getOwnPropertyDescriptor(object, key);
        if (own ? !own.writable : !Object.isExtensible(object)) return run();
        Object.defineProperty(object, key, own ? {...own, value} : {value, writable: true, configurable: true});
        try {
            return run();
        } finally {
            if (object[key] === value) {
                if (own) Object.defineProperty(object, key, own);
                else delete object[key];
            }
        }
    }

    function installBulkActions(cleanups, stats) {
        if (typeof SharedActions === 'undefined' || typeof OutlinerElement === 'undefined') return;
        const project = activeProject;
        const cube = Cube.prototype;
        const base = OutlinerElement.prototype;
        const name = cube.markAsSelected ? 'markAsSelected' : 'selectLow';
        const mark = cube[name], baseMark = base[name], unselect = base.unselect;
        const clear = window.unselectAllElements;
        const getFaces = UVEditor.getSelectedFaces;
        const facesGetter = Object.getOwnPropertyDescriptor(UVEditor, 'selected_faces')?.get;
        const safePush = Array.prototype.safePush;
        const remove = Array.prototype.remove;
        const includes = Array.prototype.includes;
        const each = Array.prototype.forEach;
        const originalSelection = window.updateSelection;
        const raycast = Preview.prototype.raycast;
        const raySource = bulkFunctionSource(raycast);
        const stockRay = raySource.startsWith('raycast(') &&
            raySource.includes('this.raycaster.setFromCamera(') && raySource.includes('Outliner.elements.forEach(') &&
            /this\.raycaster\.intersectObjects\([\w$]+,(?:false|!1)\)/.test(raySource);
        // Older versions can recursively pick children outside a Cube's box.
        const rayFromCamera = THREE.Raycaster.prototype.setFromCamera;
        const rayIntersections = THREE.Raycaster.prototype.intersectObjects;
        const paintClicks = new Map(Array.from(paintSelectionTools, id => [BarItems[id], BarItems[id]?.onCanvasClick]));
        const tick = TickUpdates.Run;
        const pushSource = bulkFunctionSource(safePush);
        const markStock = stockBulkMark(mark, baseMark, name) && pushSource.includes('this.includes(') &&
            pushSource.includes('this.push(') && bulkFunctionSource(includes).includes('[nativecode]');
        const unselectSource = bulkFunctionSource(unselect), clearSource = bulkFunctionSource(clear);
        const clearStock = unselectSource.includes('Project.selected_elements.remove(this)') &&
            unselectSource.includes('UVEditor.selected_element_faces[this.uuid]') &&
            /Project\.selected_elements\.(?:slice\(\)\.forEach|forEachReverse)\(/.test(clearSource) &&
            clearSource.includes('Group.multi_selected.empty()') && clearSource.includes('.unselect()');
        let active = true;
        stats.bulkMark = stats.bulkRemove = stats.bulkSync = 0;
        cleanups.push(() => { active = false; });

        function arrays() {
            const mode = selectionWorkspace();
            if (!active || !state.enabled || !project || Project !== project || activeProject !== project ||
                !mode || project.EditSession) return null;
            const {selected_elements: selected, elements} = project;
            if (!Array.isArray(selected) || !Array.isArray(elements) || elements.length < bulkSelectionThreshold ||
                selected.length > elements.length || Outliner.selected !== selected || Outliner.elements !== elements) return null;
            return {selected, elements, mode};
        }

        function bulkClear() {
            const current = (!arguments.length || (arguments.length === 1 && Array.isArray(arguments[0]))) && arrays();
            if (!current || current.selected.length < bulkSelectionThreshold ||
                current.selected.remove !== remove || current.selected.__ob__?.dep?.subs?.some?.(w => w.sync) ||
                (typeof PreviewModel !== 'undefined' && PreviewModel.transform_model) || base.unselect !== unselect) {
                return clear.apply(this, arguments);
            }
            const {selected} = current;
            const before = new Set(selected);
            if (before.size !== selected.length || selected.some(c => !c || Object.getPrototypeOf(c) !== cube || c.unselect !== unselect)) {
                return clear.apply(this, arguments);
            }
            const pending = new Set();
            function defer(item) {
                if (this !== selected || arguments.length !== 1 || !before.has(item)) return remove.apply(this, arguments);
                pending.add(item);
            }
            try {
                return withBulkMethod(selected, 'remove', defer, () => clear.apply(this, arguments));
            } finally {
                if (pending.size && selected.length === before.size && selected.every(c => before.has(c))) {
                    // A normal click preserves [this], including its selected UV faces.
                    const kept = selected.filter(c => !pending.has(c));
                    if (kept.length < 1024) selected.splice(0, selected.length, ...kept);
                    else {
                        let n = 0;
                        for (const item of kept) selected[n++] = item;
                        selected.splice(n);
                    }
                    stats.bulkRemove++;
                } else {
                    for (const c of pending) remove.call(selected, c);
                }
            }
        }

        const selectionSource = bulkFunctionSource(originalSelection);
        const linearHost = selectionSource.includes('newSet(Project.selected_elements)');
        const stockScan = (linearHost || (selectionSource.includes('Project.selected_elements.includes(') &&
            selectionSource.includes('Project.elements.includes(Outliner.selected['))) &&
            selectionSource.includes('.preview_controller.updateSelection(') && selectionSource.includes('update_selection');
        const highlights = Canvas.updateCubeHighlights;
        const highlightSource = bulkFunctionSource(highlights);
        const stockHighlights = highlightSource.includes('Outliner.elements.forEach(') &&
            highlightSource.includes('.preview_controller.updateHighlight(');
        const modernOutline = stockCubeEdit(originalEditMethod(Cube.preview_controller.updateSelection),
            'updateSelection', 'update_selection', 1) === 'modern';
        stats.selectionScans = stats.selectionChanges = stats.clickQueries = stats.clickCandidates = stats.bulkReuses = 0;
        let depth = 0;

        // Scope membership and removal helpers to the stock selection call.
        // Ctrl+A, group selects, rectangle selection and duplicate share this
        // path, including native callbacks, UV face inheritance and history.
        function runSelection(run, allowedPush = safePush) {
            const current = !depth && arrays();
            if (!current) return run();
            const {selected, elements, mode} = current;
            const canMark = markStock && cube[name] === mark && base[name] === baseMark &&
                selected.safePush === allowedPush && selected.includes === includes &&
                !selected.__ob__?.dep?.subs?.some?.(w => w.sync) && UVEditor.getSelectedFaces === getFaces &&
                Object.getOwnPropertyDescriptor(UVEditor, 'selected_faces')?.get === facesGetter &&
                elements.every(c => c && Object.getPrototypeOf(c) === cube && c[name] === mark);
            let members, expectedLength = -1, elementCount = -1, busy = false;
            function markBulk() {
                if (busy || !active || Project !== project || selectionWorkspace() !== mode || project.selected_elements !== selected ||
                    !this || Object.getPrototypeOf(this) !== cube || selected.safePush !== allowedPush) {
                    members = null;
                    return mark.apply(this, arguments);
                }
                if (!members || expectedLength !== selected.length || elementCount !== elements.length) {
                    // Cube.duplicate appends its copy before marking it. A
                    // group can instead replace many slots without resizing.
                    if (members && selected.length === expectedLength + 1 && elements.length === elementCount + 1 &&
                        selected[expectedLength] === this) members.add(this);
                    else members = new Set(selected);
                    elementCount = elements.length;
                }
                busy = true;
                try {
                    const was = this.selected;
                    if (!members.has(this)) {
                        members.add(this);
                        selected.push(this);
                    }
                    expectedLength = selected.length;
                    this.selected = true;
                    TickUpdates.selection = true;
                    if (!was) {
                        const other = UVEditor.selected_faces.slice();
                        const own = UVEditor.getSelectedFaces(this, true);
                        if (other?.length && !own?.length) own.replace(name === 'markAsSelected' ?
                            other.filter(key => this.faces[key]) : other);
                    }
                    stats.bulkMark++;
                    return this;
                } finally {
                    busy = false;
                }
            }
            const markRun = () => canMark ? withBulkMethod(cube, name, markBulk, run) : run();
            const clearing = () => clearStock && window.unselectAllElements === clear ?
                withBulkMethod(window, 'unselectAllElements', bulkClear, markRun) : markRun();
            depth++;
            try { return synchronize(clearing); }
            finally { depth--; }
        }

        function wrap(object, key, tokens, mode) {
            const original = object?.[key];
            const own = Object.getOwnPropertyDescriptor(object || {}, key);
            const source = bulkFunctionSource(original);
            if (!source || !tokens.every(k => source.includes(k)) ||
                (own ? !own.writable : !Object.isExtensible(object))) return;
            function wrapped() {
                const run = () => original.apply(this, arguments);
                if (depth || !active || Project !== project || !selectionWorkspace()) return run();
                if (mode === 'workspace') {
                    // 5.x reconciles selection synchronously near the end of
                    // Mode.select(). Its initial context is the outgoing mode.
                    // Only accelerate the incoming mode's stock membership
                    // checks. Keep mode events, tool setup and callbacks native.
                    if (!cachedModes.has(this.id) || this !== Modes.options[this.id] ||
                        Project.selected_elements.length < bulkSelectionThreshold ||
                        Transformer.dragging || Undo.current_save) return run();
                    return synchronize(run, null, this.id);
                }
                if (mode === 'click') return synchronize(run, this);
                if (mode === 'element' && !(arguments[0]?.shiftKey || Pressing.overrides.shift)) {
                    // A single click only needs the fast clear of the previous
                    // selection. No scan of the whole model is needed here.
                    return clearStock && window.unselectAllElements === clear && arrays()?.selected.length >= bulkSelectionThreshold ?
                        withBulkMethod(window, 'unselectAllElements', bulkClear, run) : run();
                }
                return runSelection(run);
            }
            Object.defineProperty(object, key, own ? {...own, value: wrapped} :
                {value: wrapped, writable: true, configurable: true});
            cleanups.push(() => {
                if (object[key] !== wrapped) return;
                if (own) Object.defineProperty(object, key, own);
                else delete object[key];
            });
        }

        function synchronize(run, clicking, incoming) {
            const current = arrays();
            if (!current) return run();
            const {selected, elements} = current;
            const mode = incoming || current.mode;
            const reconcile = stockScan && window.updateSelection === originalSelection;
            function canPick(preview) {
                const tool = Toolbox.selected;
                return stockRay && preview?.raycast === raycast && mode !== 'animate' &&
                    preview.raycaster?.setFromCamera === rayFromCamera && preview.raycaster.intersectObjects === rayIntersections &&
                    stockSelectionTool(mode, tool) && (mode !== 'paint' || paintClicks.has(tool) && paintClicks.get(tool) === tool.onCanvasClick) &&
                    hoverSession && !hoverSession.failed && !Transformer.dragging && !Undo.current_save;
            }
            if (!reconcile && !canPick(clicking)) return run();
            if (selected.includes !== includes || elements.includes !== includes || elements.forEach !== each) return run();
            let pruned, index, phase = 0, lightCache, lights;
            function scan(callback) {
                if (this !== elements || phase === 2 || !active || Project !== project || selectionWorkspace() !== mode ||
                    (incoming && project.selected_elements !== selected) ||
                    project.elements !== elements) return each.apply(this, arguments);
                const source = bulkFunctionSource(callback);
                // 5.1 skips locked elements directly. Later versions also
                // check the active tool's click_locked_elements setting.
                if (phase === 0 && canPick(clicking) &&
                    (source.includes('click_locked_elements') || /\.locked===(?:true|!0)\|\|/.test(source)) &&
                    source.includes('.visibility') && source.includes('.vertex_points')) {
                    const preview = clicking;
                    clicking = null;
                    hoverSession.prepare();
                    if (hoverSession.compatible && hoverSession.elements === elements &&
                        hoverSession.index?.valid && !hoverSession.boundsStale) {
                        const candidates = hoverSession.index.query(preview.raycaster.ray);
                        stats.clickQueries++;
                        stats.clickCandidates = candidates.length;
                        return each.call(candidates, callback);
                    }
                }
                if (!reconcile || window.updateSelection !== originalSelection) return each.apply(this, arguments);
                if (phase === 0 && (source.includes('Project.selected_elements.includes(') ||
                    (linearHost && source.includes('.has(') && source.includes('.unselect()') &&
                        source.includes('.' + name + '(')))) {
                    const membership = new Set(selected);
                    if (project.selected_elements !== selected || project.elements !== elements) return each.apply(this, arguments);
                    let consistent = true;
                    for (const c of elements) {
                        if (!c || Object.getPrototypeOf(c) !== cube) return each.apply(this, arguments);
                        if (c.selected !== membership.has(c) || (c.locked && c.selected)) consistent = false;
                    }
                    phase = 1;
                    if (consistent) return;
                    // A changed flag (e.g. duplicate) must still run native
                    // reconciliation. Locked nodes can remove themselves.
                    if (linearHost || selected.some(c => c.locked)) return each.apply(this, arguments);
                    function containsSelected(item) {
                        if (this === selected && arguments.length === 1 && membership.size === selected.length) {
                            return membership.has(item);
                        }
                        return includes.apply(this, arguments);
                    }
                    return withBulkMethod(selected, 'includes', containsSelected, () => each.apply(this, arguments));
                }
                if (phase !== 1 || !source.includes('.preview_controller.updateSelection(') ||
                    project.elements !== elements || project.selected_elements !== selected) return each.apply(this, arguments);
                const cache = !incoming && selectionSyncGuards?.();
                if (cache && cache.records.size === elements.length) {
                    // The only listeners here belong to this cache. Collect
                    // the highlight delta in the same pass as the outlines.
                    stats.selectionScans++;
                    lightCache = cache;
                    lights = [];
                    const hideOutlines = mode === 'paint' && settings.outlines_in_paint_mode?.value === false;
                    for (const c of elements) {
                        const record = cache.records.get(c), mesh = record?.mesh, line = mesh?.outline;
                        if (!line || c.preview_controller !== Cube.preview_controller || c.mesh !== mesh ||
                            (line.material !== Canvas.outlineMaterial && line.material !== Canvas.outlineUnselectedMaterial)) {
                            callback(c);
                            lights.push(c);
                            continue;
                        }
                        const visible = !hideOutlines && c.selected;
                        const material = c.selected ? Canvas.outlineMaterial : Canvas.outlineUnselectedMaterial;
                        const changeMaterial = !hideOutlines && modernOutline && line.material !== material;
                        if (line.visible !== visible || changeMaterial) {
                            line.visible = visible;
                            if (changeMaterial) line.material = material;
                            if (mode !== 'edit') markSelection({element: c});
                        } else stats.skippedSelection++;
                        if (mode === 'edit' && (mesh.visible && c.selected) !== record.native) cache.selectionDirty.add(c);
                        const attr = mesh.geometry.attributes.highlight;
                        if (c.visibility && ((mode === 'edit' && c.selected) || hoverSession?.previous === c || attr?.array[0] ||
                            attr?.version !== record.highlight)) lights.push(c);
                    }
                } else each.apply(this, arguments);
                if (!linearHost && selected.length >= bulkSelectionThreshold) {
                    pruned = new Set(elements);
                    index = selected.length - 1;
                }
                phase = 2;
            }
            function contains(item) {
                if (pruned && this === elements && arguments.length === 1 && index >= 0 && selected[index] === item) {
                    index--;
                    return pruned.has(item);
                }
                pruned = null;
                return includes.apply(this, arguments);
            }
            function lit() {
                const cache = selectionSyncGuards?.();
                if (phase !== 2 || this !== Canvas || arguments.length || !cache ||
                    Project !== project || project.elements !== elements) return highlights.apply(this, arguments);
                const value = mode === 'edit' && Settings.get('highlight_cubes') ? 1 : 0;
                if (cache !== lightCache || !lights) return highlights.apply(this, arguments);
                stats.skippedHighlight += elements.length - lights.length;
                for (const c of lights) {
                    if (!c.visibility || !c.mesh?.geometry) continue;
                    const attr = c.mesh.geometry.attributes.highlight;
                    const target = c.selected ? value : 0;
                    const record = cache.records.get(c);
                    if (c.preview_controller !== Cube.preview_controller || !record || attr?.count !== VERTICES_PER_CUBE ||
                        !(attr.array instanceof Uint8Array) || attr.array.length !== VERTICES_PER_CUBE) {
                        c.preview_controller.updateHighlight?.(c, undefined, undefined);
                    } else if (attr.array[0] === target && record.highlight === attr.version && hoverSession?.previous !== c) {
                        stats.skippedHighlight++;
                    } else {
                        if (attr.array[0] !== target) {
                            attr.array.fill(target);
                            attr.needsUpdate = true;
                        }
                        markHighlight({element: c});
                    }
                }
            }
            const center = Transformer.updateSelection;
            function centerSelection() {
                const apply = () => center.apply(this, arguments);
                if (mode !== 'edit' || phase !== 2 || this !== Transformer || arguments.length || selected.length < bulkSelectionThreshold ||
                    !lightCache || selectionSyncGuards?.() !== lightCache || !String(center).includes('.center(')) return apply();
                return refreshBulkGizmo({tool: Toolbox.selected, cache: lightCache}, apply);
            }
            const uiRun = mode === 'edit' ? () => withBulkMethod(Transformer, 'updateSelection', centerSelection, run) : run;
            const highlightRun = () => stockHighlights && Canvas.updateCubeHighlights === highlights ?
                withBulkMethod(Canvas, 'updateCubeHighlights', lit, uiRun) : uiRun();
            try {
                return withBulkMethod(elements, 'forEach', scan, () => !reconcile ? run() : linearHost ? highlightRun() :
                    withBulkMethod(elements, 'includes', contains, highlightRun));
            } finally {
                if (phase) {
                    stats.bulkSync++;
                    if (incoming) stats.modeSelectionSync++;
                }
            }
        }

        function runBulkTick() {
            if (this !== TickUpdates || TickUpdates.Run !== runBulkTick || !TickUpdates.selection) return tick.apply(this, arguments);
            return synchronize(() => tick.apply(this, arguments));
        }
        if (stockScan && Object.getOwnPropertyDescriptor(TickUpdates, 'Run')?.writable) {
            TickUpdates.Run = runBulkTick;
            bulkSelectionSync = synchronize;
            cleanups.push(() => {
                if (TickUpdates.Run === runBulkTick) TickUpdates.Run = tick;
                if (bulkSelectionSync === synchronize) bulkSelectionSync = null;
            });
        }
        stats.modeSelectionSync = 0;
        if (stockScan && !linearHost && typeof Mode === 'function') {
            wrap(Mode.prototype, 'select', ['.unselect()', 'updateSelection()', 'select_mode'], 'workspace');
        }
        for (const id of ['select_all', 'unselect_all']) {
            const handler = SharedActions.actions?.[id]?.find(a => a.subject === 'outliner');
            wrap(handler, 'run', ['Undo.initSelection()', 'unselectAllElements()', 'Undo.finishSelection("Unselect all elements")']);
        }
        wrap(Group.prototype, 'select', ['unselectAllElements()', '.matchesSelection()', 'updateSelection()', '.' + name + '(']);
        wrap(Group.prototype, 'multiSelect', ['.multi_selected.safePush(this)', '.' + name + '(']);
        wrap(cube, 'select', ['unselectAllElements([this])', 'added_to_selection', '.' + name + '('], 'element');
        wrap(Preview.prototype, 'click', ['this.raycast(', 'canvas_select', 'updateSelection()'], 'click');
        if (typeof installAreaSelection === 'function') installAreaSelection(cleanups, stats, runSelection);
        if (typeof installDuplicateActions === 'function') installDuplicateActions(cleanups, stats, runSelection);
    }
