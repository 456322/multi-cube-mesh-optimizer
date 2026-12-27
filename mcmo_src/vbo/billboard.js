    function getExistingCubeEdits(event) {
        if (!event || event.remote) return null;
        let entry = event.entry;
        if (!entry && event.aspects && typeof Undo !== 'undefined') {
            // finished_edit passes the aspects after writing the history entry.
            const latest = Undo?.history?.[Undo.index - 1];
            if (latest?.post?.aspects === event.aspects) entry = latest;
        }
        if (entry?.type === 'selection') return [];
        if (entry?.type !== 'edit' || typeof OutlinerNode === 'undefined') return null;
        const {before, post} = entry;
        function isLocal(save) {
            if (!save?.elements || !save.aspects || save.outliner || save.groups?.length) return false;
            return Object.keys(save.aspects).every(key =>
                key === 'elements' || key === 'groups' || key === 'selection' || key === 'keep_saved' ||
                (key === 'outliner' && !save.aspects.outliner));
        }
        if (!isLocal(before) || !isLocal(post)) return null;
        const ids = Object.keys(before.elements);
        if (!ids.length || ids.length !== Object.keys(post.elements).length) return null;
        const changes = [];
        for (const id of ids) {
            const a = before.elements[id];
            const b = post.elements[id];
            const element = OutlinerNode.uuids[id];
            if (a?.type !== 'cube' || b?.type !== 'cube' || element?.constructor !== Cube) return null;
            changes.push({element, before: a, after: b});
        }
        return changes;
    }

    function installBillboardGuard(cleanups, stats) {
        if (typeof Billboard !== 'function' || typeof Cube !== 'function') return;
        const type = Billboard;
        const project = activeProject;
        const controller = type.preview_controller;
        const event = 'update_camera_position';
        const callbacks = Blockbench.events?.[event];
        if (!project || !controller || !Array.isArray(callbacks)) return;
        const updateFacingCamera = controller.updateFacingCamera;
        if (typeof updateFacingCamera !== 'function') return;

        const source = (fn) => typeof fn === 'function' ? Function.prototype.toString.call(fn) : '';
        const compact = (fn) => source(fn).replace(/\s+/g, '');
        const descriptor = Object.getOwnPropertyDescriptor(type, 'all');
        const getAll = source(descriptor?.get);
        // Both types get their lists from OutlinerElement.registerType.
        if (!getAll.includes('Project.elements') || !getAll.includes('instanceof') ||
            getAll !== source(Object.getOwnPropertyDescriptor(Cube, 'all')?.get)) return;

        // The bundled renderer renames Billboard. Recover its local identifier
        // from the controller's own event dispatch, then match the entire
        // orientation callback so other camera listeners keep their behavior.
        const receiver = /[;,{}]([\w$]+)\.preview_controller\.dispatchEvent\(['"]update_faces['"],\{element(?::[\w$]+)?\}\);?\}$/
            .exec(compact(controller.updateFaces))?.[1];
        if (!receiver) return;
        const callbackPattern = /^(?:function[\w$]*\([\w$]*\)|(?:[\w$]+|\([\w$]*\))=>)\{([\w$]+)\.all\.forEach\(\(?([\w$]+)\)?=>\{([\w$]+)\.preview_controller\.updateFacingCamera\(([\w$]+)\);?\}\);?\}$/;
        const matches = callbacks.filter(callback => {
            const match = callbackPattern.exec(compact(callback));
            return match && match[1] === receiver && match[3] === receiver && match[2] === match[4];
        });
        if (matches.length !== 1) return;
        const original = matches[0];
        const index = callbacks.indexOf(original);
        if (!Object.getOwnPropertyDescriptor(callbacks, index)?.writable) return;

        let enabled = true;
        let cached;
        const invalidate = () => { cached = null; };

        function isCurrent(next, now) {
            if (!cached || cached.elements !== next || cached.count !== next.length ||
                now - cached.checkedAt >= 200) return false;
            // Also catch direct removals/reordering of the cached members.
            // A new member inserted into a different slot needs the poll.
            for (let i = 0; i < cached.list.length; i++) {
                if (next[cached.indices[i]] !== cached.list[i]) return false;
            }
            return true;
        }

        function snapshot(next, now) {
            // Use the stock getter so its type checks and order are preserved.
            const list = descriptor.get.call(type);
            stats.billboardScans++;
            if (!Array.isArray(list)) return null;
            const indices = [];
            let index = 0;
            for (const billboard of list) {
                while (index < next.length && next[index] !== billboard) index++;
                if (index === next.length) return null;
                indices.push(index++);
            }
            return {elements: next, count: next.length, list, indices, checkedAt: now};
        }

        function guarded() {
            if (enabled && state.enabled && Project === project && activeProject === project &&
                Billboard === type && type.preview_controller === controller &&
                controller.updateFacingCamera === updateFacingCamera &&
                type[Symbol.hasInstance] === Function.prototype[Symbol.hasInstance] &&
                (!descriptor.configurable || Object.getOwnPropertyDescriptor(type, 'all')?.get === descriptor.get)) {
                const next = project.elements;
                if (Array.isArray(next)) {
                    const now = performance.now();
                    if (!isCurrent(next, now)) cached = snapshot(next, now);
                    if (cached) {
                        const {list} = cached;
                        if (list.length === 0) stats.billboardSkips++;
                        // Iterate a single snapshot even if an update emits an
                        // event that invalidates the cached membership.
                        for (const billboard of list) type.preview_controller.updateFacingCamera(billboard);
                        stats.billboardUpdates += list.length;
                        return;
                    }
                }
            }
            invalidate();
            return original.apply(this, arguments);
        }

        callbacks[index] = guarded;
        stats.billboardGuarded = true;
        stats.billboardSkips ??= 0;
        stats.billboardScans ??= 0;
        stats.billboardUpdates ??= 0;
        cleanups.push(() => {
            enabled = false;
            stats.billboardGuarded = false;
            invalidate();
            const restore = (list) => {
                const position = Array.isArray(list) ? list.indexOf(guarded) : -1;
                if (position !== -1 && Object.getOwnPropertyDescriptor(list, position)?.writable) {
                    list[position] = original;
                }
            };
            restore(callbacks);
            if (Blockbench.events?.[event] !== callbacks) restore(Blockbench.events?.[event]);
        });
        listen(controller, 'setup remove', invalidate, cleanups);
        listen(Blockbench, 'select_project unselect_project update_outliner add_billboard', invalidate, cleanups);
        listen(Blockbench, 'finished_edit undo redo', event => {
            if (cached && !getExistingCubeEdits(event)) invalidate();
        }, cleanups);
    }
