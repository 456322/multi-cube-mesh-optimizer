    function stockDuplicateRun(run) {
        const source = bulkFunctionSource(run);
        if (!['Undo.initEdit(', 'outliner:', 'updateSelection()', 'Undo.finishEdit('].every(part => source.includes(part))) return;
        if (['"Duplicate group"', 'Group.multi_selected.empty()', '.duplicate()', '.multiSelect()']
            .every(part => source.includes(part))) return 'group';
        if (['"Duplicate elements"', '.selected.empty()', '.duplicate()', '.markAsSelected()']
            .every(part => source.includes(part))) return 'cube';
    }

    function installDuplicateActions(cleanups, stats, runSelection = run => run()) {
        if (typeof SharedActions === 'undefined' || typeof OutlinerNode === 'undefined' ||
            typeof OutlinerElement === 'undefined' || typeof Clipbench === 'undefined') return;
        const project = activeProject, cube = Cube.prototype, group = Group.prototype;
        const cubeInit = cube.init, cubeDuplicate = cube.duplicate, groupDuplicate = group.duplicate;
        const {safePush, indexOf} = Array.prototype;
        const {updatePositions, updateAllBones, updateView} = Canvas;
        const native = (fn, ...parts) => {
            const source = bulkFunctionSource(fn);
            return parts.every(part => source.includes(part));
        };
        const registration = native(cubeInit, 'super.init()') &&
            native(OutlinerElement.prototype.init, 'super.init()', 'Project.elements.safePush(this)', '.setup(this)') &&
            native(OutlinerNode.prototype.init, '.uuids[this.uuid]=this') &&
            native(safePush, 'this.includes(', 'this.push(');
        const indexed = native(indexOf, '[nativecode]') &&
            native(cubeDuplicate, '.sortInBefore(', 'Outliner.selected.indexOf(this)', 'Outliner.selected.push(', 'TickUpdates.selection');
        const grouped = native(groupDuplicate, 'getChildlessCopy(', '.duplicate().addTo(', 'Canvas.updatePositions()') &&
            native(updatePositions, 'updateNslideValues()', 'Outliner.selected.slice()', '.updateAllBones()', '.updateView(') &&
            native(updateAllBones, 'preview_controller.updateTransform(') &&
            native(updateView, '.preview_controller.updateVisibility(', 'dispatchEvent("update_view"');
        let busy = false, installed = true;
        stats.duplicateActions = stats.duplicateAdds = stats.duplicateLookups = stats.duplicateGroupRefreshes = 0;
        stats.duplicateSkippedRefreshes = 0;
        cleanups.push(() => { installed = false; });

        function current() {
            return installed && state.enabled && Project === project && activeProject === project &&
                Modes.edit && !Modes.paint && !Project.EditSession;
        }

        function usable() {
            if (busy || !current() || Undo.current_save || Transformer.dragging) return;
            const {elements, selected_elements: selected} = project;
            if (!Array.isArray(elements) || !Array.isArray(selected) || Outliner.selected !== selected ||
                Outliner.elements !== elements ||
                elements.some(c => !c || Object.getPrototypeOf(c) !== cube) ||
                selected.some(c => !c || Object.getPrototypeOf(c) !== cube) ||
                [elements, selected].some(a => a.__ob__?.dep?.subs?.some?.(watcher => watcher.sync))) return;
            return {elements, selected};
        }

        function stockCubeModelListeners() {
            const known = [markCubeDirty, markVisibility, removeCachedCube, markSelection, markHighlight];
            if (typeof markCubeUV === 'function') known.push(markCubeUV);
            if (typeof markGridDirty === 'function') known.push(markGridDirty);
            return Object.values(Cube.preview_controller.events || {}).every(list =>
                Array.isArray(list) && list.every(fn => known.includes(fn)));
        }

        // Cube.init normally scans the entire project before pushing a new
        // instance. A fresh UUID and this exact native init call establish
        // that this instance has yet to be registered.
        function register(elements, apply) {
            if (!registration || cube.init !== cubeInit || elements.safePush !== safePush) return apply();
            let adding;
            function init() {
                const previous = adding;
                if (current() && elements === project.elements && Object.getPrototypeOf(this) === cube &&
                    !Object.hasOwn(OutlinerNode.uuids, this.uuid)) adding = this;
                try { return cubeInit.apply(this, arguments); }
                finally { adding = previous; }
            }
            function add(item) {
                if (item !== adding || !adding || this !== elements || arguments.length !== 1 ||
                    !current() || project.elements !== elements || OutlinerNode.uuids[item.uuid] !== item) {
                    return safePush.apply(this, arguments);
                }
                adding = null;
                elements.push(item);
                stats.duplicateAdds++;
                return true;
            }
            return withBulkMethod(elements, 'safePush', add, () => withBulkMethod(cube, 'init', init, apply));
        }

        function selectionIndex(selected, apply) {
            if (!indexed || cube.duplicate !== cubeDuplicate || selected.indexOf !== indexOf || !stockCubeModelListeners() ||
                new Set(selected).size !== selected.length) return apply();
            let slots, length = -1, active;
            function find(item) {
                if (!active || item !== active.source || this !== selected || arguments.length !== 1 ||
                    !current() || selected !== project.selected_elements || selected.length !== length) {
                    return indexOf.apply(this, arguments);
                }
                const i = slots.get(item);
                if (i !== undefined && selected[i] !== item) {
                    slots = null;
                    return indexOf.apply(this, arguments);
                }
                stats.duplicateLookups++;
                return active.index = i ?? -1;
            }
            function duplicate() {
                if (active || !current() || selected !== project.selected_elements ||
                    Object.getPrototypeOf(this) !== cube) return cubeDuplicate.apply(this, arguments);
                if (!slots || selected.length !== length) {
                    slots = new Map();
                    for (let i = 0; i < selected.length; i++) {
                        if (!slots.has(selected[i])) slots.set(selected[i], i);
                    }
                    length = selected.length;
                }
                const entry = active = {source: this};
                let copy;
                try { copy = cubeDuplicate.apply(this, arguments); }
                finally { active = null; }
                const target = entry.index === -1 ? length : entry.index;
                if (!slots || target === undefined || selected[target] !== copy ||
                    selected.length !== length + Number(target === length)) slots = null;
                else {
                    if (target < length) slots.delete(this);
                    slots.set(copy, target);
                    length = selected.length;
                }
                return copy;
            }
            return withBulkMethod(selected, 'indexOf', find, () => withBulkMethod(cube, 'duplicate', duplicate, apply));
        }

        function batchGroups(elements, apply) {
            // Plugins that use the intermediate display updates keep their
            // original notifications. The cache and scheduler need only the
            // final native updates for the completed copy.
            if (!grouped || group.duplicate !== groupDuplicate || Canvas.updatePositions !== updatePositions ||
                Canvas.updateAllBones !== updateAllBones || Canvas.updateView !== updateView ||
                Project.getMultiFileRuleset?.() ||
                (Blockbench.events.update_view || []).some(fn => fn !== previewScheduler?.wake &&
                    !native(fn, 'element_aspects?.visibility', 'visibilityChanged(')) ||
                !stockCubeModelListeners() ||
                !Object.entries(Group.preview_controller.events || {}).every(([name, list]) => Array.isArray(list) &&
                    list.every(fn => name === 'update_transform' &&
                        native(fn, 'hoverSession?.invalidateBounds()', 'previewScheduler?.wake()')))) return apply();
            const groups = project.groups;
            if (!Array.isArray(groups) || Group.all !== groups ||
                groups.some(g => Object.getPrototypeOf(g) !== group || g.duplicate !== groupDuplicate) ||
                groups.__ob__?.dep?.subs?.some?.(watcher => watcher.sync)) return apply();
            let copying = false;
            function duplicate() {
                if (copying || !current() || project.elements !== elements || project.groups !== groups ||
                    Object.getPrototypeOf(this) !== group) return groupDuplicate.apply(this, arguments);
                let calls = 0;
                const firstGroup = groups.length, firstCube = elements.length;
                function defer() {
                    if (this !== Canvas || arguments.length || !current()) return updatePositions.apply(this, arguments);
                    calls++;
                }
                copying = true;
                let copy;
                try {
                    copy = withBulkMethod(Canvas, 'updatePositions', defer, () => groupDuplicate.apply(this, arguments));
                } finally {
                    copying = false;
                    if (calls && current()) {
                        if (!copy || project.groups !== groups || project.elements !== elements ||
                            groups[firstGroup] !== copy) {
                            updatePositions.call(Canvas);
                        } else {
                            // Place new bones in their final parents before
                            // updating their Cubes. Native init builds the
                            // meshes before the recursive copies are attached.
                            if (Format.bone_rig) updateAllBones.call(Canvas, groups.slice(firstGroup));
                            updateView.call(Canvas, {
                                elements: elements.slice(firstCube),
                                element_aspects: {transform: true, geometry: true}
                            });
                            TickUpdates.selection = true;
                            stats.duplicateGroupRefreshes++;
                            stats.duplicateSkippedRefreshes += calls - 1;
                        }
                    }
                }
                return copy;
            }
            return withBulkMethod(group, 'duplicate', duplicate, apply);
        }

        function markCopiedGroups({elements, selected}, apply) {
            if (selected.safePush !== safePush || !native(safePush, 'this.includes(', 'this.push(')) return apply();
            let members, count, length;
            // Group duplication replaces selected slots directly. The
            // member set must track the registrations of each new group as
            // well as changes to the selection array's length.
            function add(item) {
                if (this !== selected || arguments.length !== 1 || !current() ||
                    selected !== project.selected_elements || elements !== project.elements ||
                    Object.getPrototypeOf(item || {}) !== cube) return safePush.apply(this, arguments);
                if (!members || count !== elements.length || length !== selected.length) {
                    members = new Set(selected);
                    count = elements.length;
                    length = selected.length;
                }
                if (members.has(item)) return false;
                selected.push(item);
                members.add(item);
                length = selected.length;
                return true;
            }
            return withBulkMethod(selected, 'safePush', add, () => apply(add));
        }

        function run(data, kind, apply) {
            busy = true;
            try {
                const perform = () => register(data.elements, () => {
                    if (kind === 'paste') return apply();
                    return selectionIndex(data.selected, () => kind === 'group' ? batchGroups(data.elements, apply) : apply());
                });
                const select = push => runSelection(perform, push);
                const result = withBulkUndoFaces(() => kind === 'group' ? markCopiedGroups(data, select) : select(), stats);
                stats.duplicateActions++;
                return result;
            } finally {
                busy = false;
            }
        }

        for (const action of SharedActions.actions?.duplicate || []) {
            if (action.subject !== 'outliner' || !Object.getOwnPropertyDescriptor(action, 'run')?.writable) continue;
            const original = action.run, kind = stockDuplicateRun(original);
            if (!kind) continue;
            function duplicate() {
                const data = this === action && action.run === duplicate && usable();
                const apply = () => original.apply(this, arguments);
                if (!data || (kind === 'cube' ? data.selected.length : data.elements.length) < bulkSelectionThreshold) return apply();
                return run(data, kind, apply);
            }
            action.run = duplicate;
            cleanups.push(() => { if (action.run === duplicate) action.run = original; });
        }

        const paste = Clipbench.pasteOutliner;
        if (native(paste, 'Undo.initEdit(', 'Undo.finishEdit("Paste Elements"', 'Outliner.selected.length=0') &&
            Object.getOwnPropertyDescriptor(Clipbench, 'pasteOutliner')?.writable) {
            function pasteOutliner() {
                const data = this === Clipbench && Clipbench.pasteOutliner === pasteOutliner && usable();
                const apply = () => paste.apply(this, arguments);
                if (!data || (data.elements.length < bulkSelectionThreshold &&
                    !(Clipbench.elements?.length >= bulkSelectionThreshold) && !Clipbench.groups?.length)) return apply();
                return run(data, 'paste', apply);
            }
            Clipbench.pasteOutliner = pasteOutliner;
            cleanups.push(() => { if (Clipbench.pasteOutliner === pasteOutliner) Clipbench.pasteOutliner = paste; });
        }
    }
