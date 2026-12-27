    const editEventOriginals = new WeakMap();
    let selectionSyncGuards;

    function originalEditMethod(method) {
        return editEventOriginals.get(method) || method;
    }

    function editMethodSource(method, name, count) {
        if (typeof method !== 'function') return null;
        // Keep string contents intact while accepting development and minified
        // methods. Match the complete body before eliding any controller call.
        const source = Function.prototype.toString.call(method)
            .replace(/'([^'\\]*)'|"([^"\\]*)"|\s+/g, (_, single, double) =>
                single !== undefined || double !== undefined ? '"' + (single ?? double) + '"' : '');
        const match = /^([\w$]+)\(([\w$,]+)\)\{([\s\S]*)\}$/.exec(source);
        if (!match || match[1] !== name) return null;
        const args = match[2].split(',');
        if (args.length !== count || !args.every(arg => /^[a-zA-Z_$][\w$]*$/.test(arg))) return null;
        return {args, body: match[3].replace(/;$/, '')};
    }

    function stockCubeEdit(method, name, event, count) {
        const source = editMethodSource(method, name, count);
        if (!source) return null;
        const [element, hover, force] = source.args;
        const data = element === 'element' ? '{element}' : '{element:' + element + '}';
        const notification = 'this.dispatchEvent("' + event + '",' + data + ')';
        if (!source.body.endsWith(notification)) return null;
        const separator = source.body[source.body.length - notification.length - 1];
        if (separator !== ';' && separator !== ',' && separator !== '}') return null;
        const body = source.body.slice(0, -notification.length - (separator === '}' ? 0 : 1));
        if (name === 'updateVisibility') {
            return body === element + '.mesh.visible=' + element + '.visibility' ? 'stock' : null;
        }
        if (name === 'updateSelection') {
            const decl = /^let\{mesh(?::([\w$]+))?\}=/.exec(body);
            const mesh = decl?.[1] || 'mesh';
            const ready = decl?.[0] + element + ';';
            if (!decl || !body.startsWith(ready)) return null;
            const outline = mesh + '.outline';
            const paint = 'Modes.paint&&settings.outlines_in_paint_mode.value===';
            const constant = 'settings.constant_outlines.value&&!(' + element + 'instanceofTextureMesh)';
            const material = outline + '.material';
            const selected = element + '.selected';
            const recognized = material + '==Canvas.outlineMaterial||' + material + '==Canvas.outlineUnselectedMaterial';
            const setMaterial = material + '=' + selected + '?Canvas.outlineMaterial:Canvas.outlineUnselectedMaterial';
            const code = body.slice(ready.length);
            if (code === 'if(' + mesh + '&&' + outline + '){if(' + paint + 'false){' + outline +
                '.visible=false;}else{' + outline + '.visible=' + selected + ';}}' ||
                code === mesh + '&&' + outline + '&&(' + paint + '!1?' + outline + '.visible=!1:' + outline +
                '.visible=' + selected + ')') return 'legacy';
            if (code === 'if(' + mesh + '&&' + outline + '){if(' + paint + 'false){' + outline +
                '.visible=false;}else{' + outline + '.visible=' + selected + '||(' + constant + ');if(' + recognized + '){' +
                setMaterial + ';}}}' ||
                code === mesh + '&&' + outline + '&&(' + paint + '!1?' + outline + '.visible=!1:(' + outline +
                '.visible=' + selected + '||' + constant + ',(' + recognized + ')&&(' + setMaterial + ')))') return 'modern';
            return null;
        }
        if (name === 'updateHighlight') {
            const decl = /^(?:var|let|const)([\w$]+)=([\w$]+)\.mesh(;let|,)([\w$]+)=/.exec(body);
            if (!decl || decl[2] !== element) return null;
            const [, mesh, , , value] = decl;
            const attribute = mesh + '.geometry.attributes.highlight';
            const test = 'Settings.get("highlight_cubes")&&';
            const hovered = hover + '==' + element + '&&!Transformer.dragging';
            const selected = element + '.selected';
            const tail = '&&Modes.edit&&!' + force;
            const changed = attribute + '.array[0]!=' + value;
            const write = attribute + '.array.set(Array(' + attribute + '.count).fill(' + value + '))';
            const code = body.slice(decl[0].length);
            const minified = test + '(' + hovered + '||' + selected + ')' + tail + '?1:0';
            const minifiedWrite = changed + '&&(' + write + ',' + attribute + '.needsUpdate=!0)';
            if (code === '(' + test + '((' + hovered + ')||' + selected + ')' + tail +
                ')?1:0;if(' + changed + '){' + write + ';' + attribute + '.needsUpdate=true;}' ||
                code === minified + ';' + minifiedWrite || code === minified + ',' + minifiedWrite) return 'stock';
        }
        return null;
    }

    function stockEditDispatch(method) {
        const src = editMethodSource(method, 'dispatchEvent', 2);
        const prologue = /^(?:var|let)([\w$]+)=this\.events\[([\w$]+)\];if\(!\1\)return;/.exec(src?.body || '');
        if (!prologue || prologue[2] !== src.args[0]) return false;
        const list = prologue[1], data = src.args[1];
        const tail = src.body.slice(prologue[0].length);
        const indexed = /^for\(var([\w$]+)=0;\1</.exec(tail);
        if (indexed) {
            const i = indexed[1];
            return tail === 'for(var' + i + '=0;' + i + '<' + list + '.length;' + i + '++){' + list + '[' + i +
                '](' + data + ');}';
        }
        const forOf = /^let([\w$]+);for\(let([\w$]+)of/.exec(tail);
        if (!forOf) return false;
        const [, value, cb] = forOf;
        const start = 'let' + value + ';for(let' + cb + 'of' + list + ')';
        const call = value + '=' + cb + '(' + data + ')??' + value;
        return tail === start + '{' + call + ';}return' + value ||
            tail === start + call + ';return' + value;
    }

    function installEditEventGuards(cleanups, stats) {
        const controller = Cube.preview_controller;
        const dispatch = controller?.dispatchEvent;
        const project = activeProject;
        if (!controller || !project || typeof EventSystem === 'undefined' ||
            dispatch !== EventSystem.prototype.dispatchEvent || !stockEditDispatch(dispatch) ||
            Object.prototype.hasOwnProperty.call(controller, 'dispatchEvent')) return;
        const getSetting = Settings.get;
        const settingSource = editMethodSource(getSetting, 'get', 1);
        const stockGet = /^if\(([\w$]+)&&([\w$]+)\[\1\]\)(?:\{return\2\[\1\]\.value;\}|return\2\[\1\]\.value)$/
            .test(settingSource?.body || '');
        let active = true;
        stats.localDrags = stats.localVisibility = 0;

        function currentRecord(instance, wrapped, name, event, handler, element) {
            const mode = selectionWorkspace();
            if (!active || instance !== controller || Cube.preview_controller !== controller ||
                controller[name] !== wrapped || controller.dispatchEvent !== dispatch ||
                !mode || (name === 'updateVisibility' && mode !== 'edit')) return null;
            const listeners = controller.events?.[event];
            if (!Array.isArray(listeners) || listeners.length !== 1 || listeners[0] !== handler) return null;
            if (!stockSelectionTool(mode)) return null;
            // Leave independent render caches to their own notifications in
            // split views. Their last rendered state can differ between edits.
            const record = workspaceCache(mode)?.records.get(element);
            return record && record.mesh === element.mesh ? record : null;
        }

        const installed = Object.create(null);
        function install(name, event, count, handler, counter, unchanged) {
            stats[counter] ??= 0;
            const original = controller[name];
            const stock = stockCubeEdit(original, name, event, count);
            const own = Object.getOwnPropertyDescriptor(controller, name);
            if (!stock || !handler || (own ? !own.writable : !Object.isExtensible(controller))) return;
            function guarded(element, hover, force) {
                const method = own ? original : Object.getPrototypeOf(controller)?.[name];
                const record = method === original && currentRecord(this, guarded, name, event, handler, element);
                if (record && unchanged(record, element, record.mesh, stock, hover, force)) {
                    stats[counter]++;
                    return;
                }
                return method.apply(this, arguments);
            }
            editEventOriginals.set(guarded, original);
            installed[name] = () => controller[name] === guarded &&
                (own || Object.getPrototypeOf(controller)?.[name] === original);
            Object.defineProperty(controller, name, own ? {...own, value: guarded} :
                {value: guarded, writable: true, configurable: true});
            cleanups.push(() => {
                if (controller[name] !== guarded) return;
                if (own) Object.defineProperty(controller, name, own);
                else delete controller[name];
            });
        }
        cleanups.push(() => { active = false; });

        install('updateSelection', 'update_selection', 1, markSelection, 'skippedSelection',
            (record, element, mesh, stock) => {
                const outline = mesh.outline;
                const hidden = Modes.paint && settings.outlines_in_paint_mode?.value === false;
                if (!outline?.isLine || outline.parent !== mesh || outline.visible !== (!hidden && element.selected) ||
                    ('selected' in record && record.selected !== element.selected) ||
                    mesh.visible !== (record.active || record.native)) return false;
                if (Modes.edit && record.native !== !!(mesh.visible && (element.selected || outline.visible))) return false;
                if (hidden) return true;
                if (stock === 'legacy') return outline.material === Canvas.outlineMaterial;
                return settings.constant_outlines?.value === false &&
                    outline.material === (element.selected ? Canvas.outlineMaterial : Canvas.outlineUnselectedMaterial);
            });
        install('updateVisibility', 'update_visibility', 1,
            typeof markVisibility === 'function' ? markVisibility : markCubeDirty, 'skippedVisibility',
            (record, element, mesh) => mesh.visible === element.visibility &&
                mesh.visible === (record.active || record.native));
        install('updateHighlight', 'update_highlight', 3, markHighlight, 'skippedHighlight',
            (record, element, mesh, stock, hover, force) => {
                if (!stockGet || Settings.get !== getSetting || (hover != null && typeof hover !== 'object')) return false;
                const attribute = mesh.geometry?.attributes?.highlight;
                if (mesh.geometry !== record.geometry || !attribute || attribute.version !== record.highlight) return false;
                const value = Modes.edit && !force && (element.selected || (hover === element && !Transformer.dragging)) &&
                    getSetting.call(Settings, 'highlight_cubes') ? 1 : 0;
                if (attribute.array[0] !== value) return false;
                // The hover listener also tracks ownership of the old hover.
                // Keep that notification if selection changed the meaning of an
                // already lit vertex, even though the source attribute did not.
                return !hoverSession || (hoverSession.previous === element) === !!(value && !element.selected);
            });

        function compatible(event, fn, name) {
            const listeners = controller.events?.[event];
            return installed[name]?.() &&
                listeners?.length === 1 && listeners[0] === fn;
        }

        function workspaceCache(mode) {
            if (!active || !state.enabled || Project !== project || activeProject !== project ||
                Cube.preview_controller !== controller ||
                controller.dispatchEvent !== dispatch || Project.EditSession || renderers.size !== 1) return;
            const binding = renderers.get(Preview.selected?.renderer);
            const cache = binding?.cache;
            if (binding?.usingBuffers && cache && !cache.rebuild && !cache.removed.size &&
                cache.workspace === mode && cache.mode === project.view_mode &&
                cache.root === project.model_3d && cache.records.size === project.elements.length) return cache;
        }

        const editCache = () => selectionWorkspace() === 'edit' && workspaceCache('edit');
        const stableSelection = () => stockGet && Settings.get === getSetting &&
            compatible('update_selection', markSelection, 'updateSelection') &&
            compatible('update_highlight', markHighlight, 'updateHighlight');
        function selectionCache() {
            const mode = selectionWorkspace();
            const cache = mode && stableSelection() && !settings.constant_outlines?.value &&
                stockSelectionTool(mode) && workspaceCache(mode);
            // Edit-mode overlay batches track selected lines separately.
            // The fast edit scan assumes selection switches the body slot.
            if (mode !== 'edit' || !cache?.modeSelection) return cache;
        }
        selectionSyncGuards = selectionCache;
        cleanups.push(() => { if (selectionSyncGuards === selectionCache) selectionSyncGuards = null; });

        // Only while the built-in module applies an existing selection's
        // transform. Do not replace its movement, snapping or undo logic.
        const module = typeof TransformerModule !== 'undefined' && TransformerModule.modules?.edit;
        const originalMove = module?.onMove;
        const selection = window.updateSelection;
        const selectionSource = String(selection);
        const moveSource = String(originalMove);
        const resize = Cube.prototype.resize;
        const stockResize = ['mapAutoUV', 'updateGeometry', 'TickUpdates.selection'].every(k => String(resize).includes(k));
        if (module && typeof selection === 'function' && typeof updateNslideValues === 'function' &&
            Object.getOwnPropertyDescriptor(window, 'updateSelection')?.writable &&
            Object.getOwnPropertyDescriptor(module, 'onMove')?.writable &&
            ['Project.elements.forEach', 'updateSelection', 'update_selection', 'updatePivotMarker'].every(k => selectionSource.includes(k)) &&
            ['previous_value', 'move_tool', 'resize_tool', 'cube_size_limiter', 'updateSelection()', 'rotate_tool']
                .every(k => moveSource.includes(k))) {
            let previewBulk;
            const positions = Canvas.updatePositions;
            const stockStretch = BarItems.stretch_tool && moveSource.includes('oldStretch') &&
                moveSource.includes('Canvas.updatePositions()') && String(positions).includes('TickUpdates.selection') &&
                String(positions).includes('element_aspects') && String(positions).includes('updateNslideValues()');
            function localMove(context) {
                if (this === module && previewBulk?.(context)) return;
                const tool = Toolbox.selected;
                const stretch = stockStretch && tool === BarItems.stretch_tool && Canvas.updatePositions === positions &&
                    state.settings.bulk_transform && !BarItems.mirror_modeling?.value && !BarItems.proportional_editing?.value;
                const cache = this === module && module.onMove === localMove && Transformer.dragging &&
                    (stretch || tool === BarItems.move_tool || (tool === BarItems.resize_tool && stockResize)) && editCache();
                if (!cache) return originalMove.apply(this, arguments);
                const save = Undo.current_save;
                const selected = Project.selected_elements;
                if (window.updateSelection !== selection || TickUpdates.selection ||
                    !save?.elements || !selected.length || Group.first_selected || save.outliner ||
                    settings.constant_outlines?.value || !compatible('update_selection', markSelection, 'updateSelection') ||
                    !compatible('update_highlight', markHighlight, 'updateHighlight') || tool.onCanvasMouseMove ||
                    !selected.every(c => {
                        const record = cache.records.get(c);
                        // Pointer-down can change selection before the next draw.
                        return c.selected && !c.locked && save.elements[c.uuid] && record && record.mesh === c.mesh &&
                            (tool !== BarItems.resize_tool || c.resize === resize) &&
                            record.mesh.outline?.visible && (record.native || cache.dirty.has(c));
                    })) {
                    return originalMove.apply(this, arguments);
                }
                const before = selected.slice();
                function refresh() {
                    if (window.updateSelection === refresh) window.updateSelection = selection;
                    // Cube.resize queues a selection refresh after updating
                    // geometry, even when the actual selection is unchanged.
                    const resized = tool === BarItems.resize_tool && TickUpdates.selection === true;
                    if (arguments.length || editCache() !== cache || Toolbox.selected !== tool ||
                        (TickUpdates.selection && !resized) || Group.first_selected ||
                        selected !== Project.selected_elements || selected.length !== before.length ||
                        before.some((c, i) => c !== selected[i] || !c.selected || c.locked)) {
                        return selection.apply(this, arguments);
                    }
                    // The stock onEnd still reconciles the complete UI once.
                    // Keep numeric feedback, bounds, UVs and gizmos live.
                    stats.localDrags++;
                    if (resized) delete TickUpdates.selection;
                    if (!stretch) updateNslideValues();
                    Format.cube_size_limiter?.updateBoxMarker?.();
                    Canvas.updatePivotMarker();
                    Transformer.updateSelection();
                    if (tool === BarItems.resize_tool || selected.some(c => c.autouv === 2)) TickUpdates.UVEditor = true;
                    for (const preview of Preview.all) preview.updateAnnotations?.();
                }
                if (stretch) {
                    // A stretch updates only local geometry. The host already
                    // refreshes the numeric inputs in updatePositions. Avoid
                    // queuing a second, project-wide selection scan per tick.
                    return withBulkMethod(Canvas, 'updatePositions', function() {
                        if (this !== Canvas || arguments.length || Toolbox.selected !== tool ||
                            Undo.current_save !== save) return positions.apply(this, arguments);
                        const result = positions.call(this, true);
                        refresh();
                        return result;
                    }, () => originalMove.apply(this, arguments));
                }
                window.updateSelection = refresh;
                try {
                    return originalMove.apply(this, arguments);
                } finally {
                    if (window.updateSelection === refresh) window.updateSelection = selection;
                }
            }
            module.onMove = localMove;
            cleanups.push(() => { if (module.onMove === localMove) module.onMove = originalMove; });
            if (typeof installBulkTransform === 'function') {
                previewBulk = installBulkTransform(cleanups, stats, module, originalMove, editCache, stockResize && resize, stableSelection);
                const delegates = installTransformActions(cleanups, stats, editCache);
                installSizeSliders(cleanups, stats, editCache, delegates);
            }
        }

        // Undo restores the affected elements through updateAll, then asks
        // Canvas to repeat visibility on the entire project. Narrow only
        // matching in-place saves. Add/delete, hierarchy and remote changes
        // retain the native refresh.
        const undo = typeof Undo !== 'undefined' && Undo;
        const load = undo?.loadSave, visibility = Canvas.updateVisibility;
        if (!undo || !String(load).includes('.load(') ||
            !String(visibility).includes('Outliner.elements') || !String(visibility).includes('visibility:') ||
            !Object.getOwnPropertyDescriptor(Canvas, 'updateVisibility')?.writable ||
            !Object.isExtensible(undo)) return;
        const own = Object.getOwnPropertyDescriptor(undo, 'loadSave');
        if (own && !own.writable) return;
        function loadLocal(save, reference, mode) {
            const cache = this === undo && undo.loadSave === loadLocal && !mode && editCache();
            if (!cache || !save?.elements || !reference?.elements || !compatible('update_visibility', markVisibility, 'updateVisibility') ||
                Canvas.updateVisibility !== visibility || save.groups?.length || reference.groups?.length ||
                save.outliner || reference.outliner || save.textures || reference.textures || save.uv_mode || reference.uv_mode ||
                !String(save.load).includes('updateVisibility()')) return load.apply(this, arguments);
            const ids = Object.keys(save.elements);
            if (!ids.length || ids.length !== Object.keys(reference.elements).length) return load.apply(this, arguments);
            const elements = [];
            for (const id of ids) {
                const element = OutlinerNode.uuids[id];
                if (!reference.elements[id] || !cache.records.has(element)) return load.apply(this, arguments);
                elements.push(element);
            }
            function localVisibility() {
                if (Canvas.updateVisibility === localVisibility) Canvas.updateVisibility = visibility;
                if (arguments.length || editCache() !== cache || elements.some(c => cache.records.get(c)?.mesh !== c.mesh)) {
                    return visibility.apply(this, arguments);
                }
                stats.localVisibility++;
                Canvas.updateView({elements, element_aspects: {visibility: true}});
            }
            Canvas.updateVisibility = localVisibility;
            try {
                return load.apply(this, arguments);
            } finally {
                if (Canvas.updateVisibility === localVisibility) Canvas.updateVisibility = visibility;
            }
        }
        Object.defineProperty(undo, 'loadSave', own ? {...own, value: loadLocal} :
            {value: loadLocal, configurable: true, writable: true});
        cleanups.push(() => {
            if (undo.loadSave !== loadLocal) return;
            if (own) Object.defineProperty(undo, 'loadSave', own);
            else delete undo.loadSave;
        });
    }
