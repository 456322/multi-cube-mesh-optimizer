    function stockDeleteRun(run) {
        // Match the 5.x action in both development and bundled builds.
        const source = bulkFunctionSource(run).replace(/[;,]/g, '').replace(/!0/g, 'true').replace(/!1/g, 'false');
        const start = /^run\(\)\{let([\w$]+)=[\w$]+\.selected\.slice\(\)(?:let)?([\w$]+)=Group\.all\.filter\(([\w$]+)=>\3\.selected\)(?:let)?([\w$]+)=\1\.slice\(\)(?:let)?([\w$]+)=\2\.slice\(\)(?:let|const)?([\w$]+)=([\w$]+)=>\{/.exec(source);
        if (!start) return false;
        const [, selected, selectedGroups, , elements, groups, visit, node] = start;
        const body = source.slice(start[0].length);
        const loop = /^if\(!?[\w$]+\.children\)(?:return)?for\(let([\w$]+)of[\w$]+\.children\)/.exec(body);
        if (!loop) return false;
        const child = loop[1];
        const forChildren = 'if(' + node + '.children)';
        const forChild = 'for(let' + child + 'of' + node + '.children)';
        const group = child + 'instanceofGroup';
        const addGroup = groups + '.safePush(' + child + ')';
        const addElement = elements + '.safePush(' + child + ')';
        const descend = visit + '(' + child + ')';
        const dev = 'if(!' + node + '.children)return' + forChild +
            '{if(' + group + '){' + addGroup + '}else{' + addElement + '}' + descend + '}}';
        const min = forChildren + forChild + group + '?' + addGroup + ':' + addElement + descend + '}';
        const tree = body.startsWith(min) ? min : body.startsWith(dev) ? dev : null;
        if (!tree) return false;
        const snapshot = selected + '.forEach(' + visit + ')' + selectedGroups + '.forEach(' + visit +
            ')Undo.initEdit({elements:' + elements + 'groups:' + groups + 'selection:trueoutliner:true})';
        const after = body.slice(tree.length);
        if (!after.startsWith(snapshot)) return false;
        const removeLoop = (text, array) => {
            const match = /^for\(let([\w$]+)\)/.exec(text);
            const suffix = 'of' + array;
            if (!match || !match[1].endsWith(suffix) || match[1].length === suffix.length) return '';
            const remove = match[1].slice(0, -suffix.length) + '.remove(false)';
            const action = text.startsWith(match[0] + '{') ? '{' + remove + '}' : remove;
            return text.startsWith(match[0] + action) ? match[0] + action : '';
        };
        const removals = after.slice(snapshot.length);
        const first = removeLoop(removals, selected);
        const second = removeLoop(removals.slice(first.length), selectedGroups);
        return !!first && !!second &&
            removals.slice(first.length + second.length) === elements + '.empty()' + groups +
            '.empty()TickUpdates.selection=trueUndo.finishEdit("Delete outliner selection")}';
    }

    function installDeleteActions(cleanups, stats) {
        if (typeof SharedActions === 'undefined' || typeof OutlinerElement === 'undefined' ||
            typeof OutlinerNode === 'undefined' || typeof Group === 'undefined') return;
        const project = activeProject;
        const node = OutlinerNode.prototype, element = OutlinerElement.prototype;
        const cube = Cube.prototype, group = Group.prototype, object = THREE.Object3D.prototype;
        const {remove, safePush, indexOf, splice} = Array.prototype;
        const {removeFromParent, getParentArray} = node;
        const cubeRemove = cube.remove, cubeUnselect = cube.unselect, groupRemove = group.remove, groupUnselect = group.unselect;
        const cubeController = Cube.preview_controller, groupController = Group.preview_controller;
        const controllerRemove = cubeController.remove, dispatch = cubeController.dispatchEvent;
        const sceneRemove = object.remove, geometryDispose = THREE.BufferGeometry.prototype.dispose;
        const init = Undo.initEdit, finish = Undo.finishEdit;
        const sourceHas = (fn, ...keys) => {
            const source = bulkFunctionSource(fn);
            return keys.every(key => source.includes(key));
        };
        if (cubeRemove !== element.remove || cubeUnselect !== element.unselect || groupController.remove !== controllerRemove ||
            typeof indexOf !== 'function' || !sourceHas(indexOf, '[nativecode]') || !sourceHas(splice, '[nativecode]') ||
            !sourceHas(remove, 'this.indexOf(', 'this.splice(') || !sourceHas(safePush, 'this.includes(', 'this.push(') ||
            !sourceHas(cubeRemove, 'super.remove()', 'this.unselect()', 'Project.elements.remove(this)') ||
            !sourceHas(cubeUnselect, 'Project.selected_elements.remove(this)', 'UVEditor.selected_element_faces[this.uuid]') ||
            !sourceHas(groupRemove, 'super.remove()', 'this.unselect()', 'this.children.length-1', 'Project.groups.remove(this)') ||
            !sourceHas(groupUnselect, '.multi_selected.remove(this)', 'this.selected=') ||
            !sourceHas(node.remove, 'this.preview_controller.remove(this)', 'this.removeFromParent()') ||
            !sourceHas(removeFromParent, 'this.getParentArray()?.remove(this)') ||
            !sourceHas(getParentArray, 'this.parent==="root"', 'Outliner.root', 'this.parent.children') ||
            !sourceHas(sceneRemove, '.children.indexOf(', '.children.splice(', '.dispatchEvent(') ||
            !sourceHas(geometryDispose, '.dispatchEvent({type:"dispose"') ||
            !sourceHas(controllerRemove, '.geometry.dispose()', 'deleteProject.nodes_3d[', '.dispatchEvent("remove"') ||
            !sourceHas(dispatch, 'this.events[') || !sourceHas(init, 'this.current_save', '"init_edit"') ||
            !sourceHas(finish, '"finished_edit"')) return;
        const nodeRemove = node.remove;
        const dispatcher = THREE.EventDispatcher.prototype.dispatchEvent;
        const disposerChecks = new WeakMap();
        let busy = false;
        stats.deleteActions = stats.deleteCubes = stats.deleteGroups = stats.deleteCompactions = 0;
        stats.deleteDeferredRemovals = stats.deleteTailRemovals = 0;

        function current() {
            return state.enabled && Project === project && activeProject === project && (Modes.edit || Modes.paint) &&
                !Project.EditSession && !Transformer.dragging && !BarItems.mirror_modeling?.value && !Animator.open &&
                !(typeof Painter !== 'undefined' && Painter.painting) &&
                !(typeof Vue !== 'undefined' && Vue.config?.async === false);
        }

        function stockMethods() {
            return node.remove === nodeRemove && node.removeFromParent === removeFromParent && node.getParentArray === getParentArray &&
                cube.remove === cubeRemove && cube.unselect === cubeUnselect &&
                group.remove === groupRemove && group.unselect === groupUnselect &&
                Cube.preview_controller === cubeController && Group.preview_controller === groupController &&
                cubeController.remove === controllerRemove && groupController.remove === controllerRemove &&
                cubeController.dispatchEvent === dispatch && groupController.dispatchEvent === dispatch &&
                Undo.initEdit === init && Undo.finishEdit === finish && Array.prototype.remove === remove &&
                Array.prototype.safePush === safePush && Array.prototype.indexOf === indexOf && Array.prototype.splice === splice;
        }

        function collect(list, selectedGroups) {
            const cubes = list.slice(), groups = selectedGroups.slice();
            const cubeSet = new Set(cubes), groupSet = new Set(groups), visited = new Set();
            if (cubeSet.size !== cubes.length || groupSet.size !== groups.length ||
                cubes.some(c => !c || Object.getPrototypeOf(c) !== cube || c.children)) return;
            function walk(parent) {
                if (!parent || Object.getPrototypeOf(parent) !== group || !Array.isArray(parent.children)) return false;
                if (visited.has(parent)) return true;
                visited.add(parent);
                for (const child of parent.children) {
                    if (!child || child.parent !== parent) return false;
                    const type = Object.getPrototypeOf(child);
                    if (type === group) {
                        if (!groupSet.has(child)) {
                            groupSet.add(child);
                            groups.push(child);
                        }
                        if (!walk(child)) return false;
                    } else if (type !== cube || child.children) return false;
                    else if (!cubeSet.has(child)) {
                        cubeSet.add(child);
                        cubes.push(child);
                    }
                }
                return true;
            }
            return groups.every(walk) ? {cubes, groups, cubeSet, groupSet} : null;
        }

        function ordinaryNode(item) {
            const isCube = Object.getPrototypeOf(item) === cube, mesh = item.mesh;
            if (item.remove !== (isCube ? cubeRemove : groupRemove) ||
                item.unselect !== (isCube ? cubeUnselect : groupUnselect) ||
                item.getParentArray !== getParentArray || item.removeFromParent !== removeFromParent ||
                item.preview_controller !== (isCube ? cubeController : groupController) ||
                OutlinerNode.uuids[item.uuid] !== item || Object.hasOwn(item, 'mesh') ||
                !mesh || mesh.dispatchEvent !== dispatcher || mesh._listeners?.removed?.length ||
                (mesh.parent && mesh.parent.remove !== sceneRemove)) return false;
            for (const geometry of [mesh.geometry, mesh.outline?.geometry]) {
                if (!geometry) continue;
                if (geometry.dispose !== geometryDispose || geometry.dispatchEvent !== dispatcher) return false;
                for (const listener of geometry._listeners?.dispose || []) {
                    if (!disposerChecks.has(listener)) disposerChecks.set(listener,
                        sourceHas(listener, '.removeEventListener("dispose"', '.releaseStatesOfGeometry(', '.memory.geometries--'));
                    if (!disposerChecks.get(listener)) return false;
                }
            }
            return true;
        }

        function hasAnimators(plan) {
            if (!Animator.animations.length) return false;
            const ids = new Set();
            for (const cube of plan.cubes) ids.add(cube.uuid);
            for (const group of plan.groups) ids.add(group.uuid);
            return Animator.animations.some(animation => Object.keys(animation.animators || {}).some(id => ids.has(id)));
        }

        function syncObserver(value) {
            return value?.__ob__?.dep?.subs?.some?.(watcher => watcher?.sync || watcher?.onTrigger);
        }

        // Vue 2 stores watchers of cube.selected on the property's own Dep.
        // A synchronous watcher would otherwise see a stale selected array
        // between unselect() and the final compaction. Inspect the getter's
        // dependencies without subscribing or leaving a watcher installed.
        function selectionObserved(item) {
            if (syncObserver(item)) return true;
            const property = Object.getOwnPropertyDescriptor(item, 'selected');
            if (property?.writable) return false;
            const Dep = item.__ob__?.dep?.constructor;
            if (!property?.get || !Dep || !Object.getOwnPropertyDescriptor(Dep, 'target')?.writable || Dep.target ||
                !String(property.get).includes('.depend(')) return true;
            const target = Dep.target;
            let checked = false, sync = false;
            try {
                Dep.target = {addDep(dep) {
                    checked = true;
                    if (!Array.isArray(dep.subs) || dep.subs.some(w => w?.sync || w?.onTrigger)) sync = true;
                }};
                property.get.call(item);
                return !checked || sync;
            } catch {
                return true;
            } finally {
                Dep.target = target;
            }
        }

        function deletionLists(plan) {
            const {elements, selected_elements, groups, selected_groups} = project;
            const candidates = new Map();
            for (const array of [elements, selected_elements, groups, selected_groups]) candidates.set(array, false);
            if (syncObserver(TickUpdates) || syncObserver(UVEditor.selected_element_faces)) return;
            for (const item of plan.cubes) {
                if (selectionObserved(item)) return;
                // A stock Group.remove walks its live children backwards.
                // It must see the children left by the initial Cube loop.
                candidates.set(item.getParentArray(), plan.groupSet.has(item.parent));
            }
            for (const item of plan.groups) {
                if (selectionObserved(item)) return;
                candidates.set(item.getParentArray(), plan.groupSet.has(item.parent));
            }
            for (const array of candidates.keys()) if (syncObserver(array)) return;
            return candidates;
        }

        function deferLists(plan, candidates, run) {
            const buckets = new Map();
            const altered = [];
            let enabled = true;
            function defer(item) {
                const bucket = buckets.get(this);
                if (enabled && bucket && arguments.length === 1 &&
                    (plan.cubeSet.has(item) || plan.groupSet.has(item))) {
                    if (bucket.active) {
                        bucket.pending.add(item);
                        return;
                    }
                    // Unique child entries are often removed from the end
                    // during native recursive group deletion.
                    if (this[this.length - 1] === item) {
                        this.splice(this.length - 1, 1);
                        stats.deleteTailRemovals++;
                        return;
                    }
                }
                if (enabled && bucket?.active) {
                    enabled = false;
                    for (const entry of altered) flush(entry);
                }
                return remove.apply(this, arguments);
            }
            function flush(bucket) {
                const {array, pending} = bucket;
                if (!pending.size) return;
                let keep = 0;
                const length = array.length;
                for (let from = 0; from < length; from++) {
                    const item = array[from];
                    if (!pending.has(item)) {
                        if (keep !== from) array[keep] = item;
                        keep++;
                    }
                }
                pending.clear();
                if (keep < length) {
                    // Keep the observed array. Its splice notifies Vue once.
                    array.splice(keep);
                    stats.deleteCompactions++;
                    stats.deleteDeferredRemovals += length - keep;
                }
            }
            function afterCubes() {
                for (const bucket of buckets.values()) {
                    if (!bucket.cubesOnly) continue;
                    bucket.active = false;
                    flush(bucket);
                }
            }
            try {
                for (const [array, cubesOnly] of candidates) {
                    if (!Array.isArray(array) || array.length < 16 || array.remove !== remove ||
                        array.indexOf !== indexOf || Object.hasOwn(array, 'remove') || !Object.isExtensible(array) ||
                        !Object.getOwnPropertyDescriptor(array, 'length').writable ||
                        (array.splice !== splice && !(array.__ob__?.value === array && sourceHas(array.splice, '.dep.notify('))) ||
                        new Set(array).size !== array.length) continue;
                    const bucket = {array, cubesOnly, pending: new Set(), active: true};
                    Object.defineProperty(array, 'remove', {value: defer, writable: true, configurable: true});
                    altered.push(bucket);
                    buckets.set(array, bucket);
                }
                return run(afterCubes);
            } finally {
                enabled = false;
                for (const {array} of altered) if (array.remove === defer) delete array.remove;
                for (const bucket of altered) flush(bucket);
            }
        }

        for (const action of SharedActions.actions?.delete || []) {
            const original = action.run;
            if (action.subject !== 'outliner' || !stockDeleteRun(original) ||
                !Object.getOwnPropertyDescriptor(action, 'run')?.writable) continue;
            function deleteSelection() {
                const native = () => original.apply(this, arguments);
                const {elements, selected_elements, groups, selected_groups} = project;
                if (this !== action || action.run !== deleteSelection || busy || !current() || Undo.current_save ||
                    !stockMethods() || Outliner.elements !== elements || Outliner.selected !== selected_elements ||
                    Group.all !== groups || Group.multi_selected !== selected_groups ||
                    (selected_elements.length < bulkSelectionThreshold && !selected_groups.length) ||
                    (cubeController.events?.remove || []).some(fn => fn !== removeCachedCube) ||
                    groupController.events?.remove?.length) return native();
                const list = selected_elements.slice(), selectedGroups = groups.filter(g => g.selected);
                const plan = collect(list, selectedGroups);
                if (!plan || plan.cubes.length + plan.groups.length < bulkSelectionThreshold ||
                    hasAnimators(plan) ||
                    !plan.cubes.every(ordinaryNode) || !plan.groups.every(ordinaryNode) || !deletionLists(plan)) return native();
                const removeNodes = (afterCubes = () => {}) => {
                    for (const item of list) item.remove(false);
                    afterCubes();
                    for (const item of selectedGroups) item.remove(false);
                };
                const cubeCount = elements.length, groupCount = groups.length;
                busy = true;
                try {
                    const aspects = {elements: plan.cubes, groups: plan.groups, selection: true, outliner: true};
                    const save = withBulkUndoFaces(() => Undo.initEdit(aspects), stats);
                    // init_edit listeners run against the untouched model and
                    // can modify the planned removal. Only batch the live plan.
                    const live = current() && stockMethods() && save === Undo.current_save &&
                        project.elements === elements && project.selected_elements === selected_elements &&
                        project.groups === groups && project.selected_groups === selected_groups &&
                        (cubeController.events?.remove || []).every(fn => fn === removeCachedCube) &&
                        !groupController.events?.remove?.length && collect(list, selectedGroups);
                    const lists = live && live.cubes.every(ordinaryNode) && live.groups.every(ordinaryNode) &&
                        !hasAnimators(live) && deletionLists(live);
                    if (lists) {
                        deferLists(live, lists, removeNodes);
                        stats.deleteActions++;
                        stats.deleteCubes += cubeCount - elements.length;
                        stats.deleteGroups += groupCount - groups.length;
                    } else removeNodes();
                    plan.cubes.empty();
                    plan.groups.empty();
                    TickUpdates.selection = true;
                    Undo.finishEdit('Delete outliner selection');
                } finally {
                    busy = false;
                }
            }
            action.run = deleteSelection;
            cleanups.push(() => { if (action.run === deleteSelection) action.run = original; });
        }
    }
