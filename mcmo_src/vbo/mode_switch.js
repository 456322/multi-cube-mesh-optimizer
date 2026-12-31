    // Only the main, single viewport can keep inactive draws. A page has
    // its own WebGL upload ranges, so it must never cross renderer contexts.
    // Budget conservatively for both CPU and GPU copies of pages, grouped
    // draws, outlines and per-Cube bookkeeping. Native meshes belong to BB.
    const modeReserve = 96 * 1024 * 1024;
    const cachedModes = new Set(['edit', 'paint', 'animate']);

    function clearInactiveModes(binding) {
        if (!binding.inactive?.size) return;
        for (const cache of binding.inactive.values()) cache.dispose();
        binding.inactive.clear();
    }

    function invalidateInactiveModes() {
        for (const binding of renderers.values()) clearInactiveModes(binding);
    }

    function modeCost(cache) {
        let slots = 0;
        for (const page of cache.pages) slots += page.capacity;
        return slots * 8192 + cache.branches.size * 2048 + (cache.paintGrid?.vertices || 0) * 24;
    }

    function rotateModeCache(binding, scene, mode) {
        const current = binding.cache;
        if (renderers.size !== 1 || binding.preview !== Preview.selected || Project.EditSession || current.rebuild ||
            !cachedModes.has(mode) || !cachedModes.has(current.workspace) || binding.scaleDraw ||
            current.root !== Project.model_3d || current.scene !== scene || current.project !== Project ||
            current.records.size < bulkSelectionThreshold || current.mode !== Project.view_mode) {
            clearInactiveModes(binding);
            return;
        }
        const inactive = binding.inactive ??= new Map();
        const next = inactive.get(mode);
        inactive.delete(mode);
        binding.lastView = null;
        binding.cache = next || null;
        const cost = modeCost(current);
        if (cost <= modeReserve && !current.dirty.size && !current.removed.size &&
            current.canBatchBranches && !current.groupFailed && !current.bulk?.invalid &&
            !current.scaleRequested && !current.bulk?.previewMatrix && !current.bulk?.sliderPreview &&
            current.records.size + (current.locators?.size || 0) === current.elementCount) {
            // At most two dormant entries. Evict the oldest before retaining
            // the outgoing one, including after a change in the grid budget.
            for (const [key, old] of inactive) {
                if (cost + modeCost(old) <= modeReserve) break;
                inactive.delete(key);
                old.dispose();
            }
            current.view.children.length = 0;
            current.animatedFrame = false;
            inactive.set(current.workspace, current);
        } else {
            current.dispose();
        }
        if (next) next.resuming = true;
    }

    // Inactive pages receive no controller notifications. Validate every
    // membership, source and local transform before the very first draw,
    // not the rotating sample used in an ordinary frame.
    function resumeModeCache(cache) {
        if (cache.rebuild || cache.previewChanged() || cache.project !== Project ||
            cache.elementCount !== Project.elements.length || cache.dirty.size || cache.removed.size) return false;
        for (const branch of cache.branches.values()) {
            if (branch.parent.parent !== branch.sourceParent) return false;
        }
        cache.selectionDirty.clear();
        for (const cube of Project.elements) {
            const r = cache.records.get(cube), mesh = cube.mesh;
            if (!r) {
                if (cache.locators?.get(mesh) !== cube || !stockLocator(cube, mesh) ||
                    !cache.branches.get(mesh.parent)?.native.has(mesh)) return false;
                continue;
            }
            if (mesh !== r.mesh || mesh.parent !== r.branch.parent || mesh.material !== r.page.mesh.material ||
                mesh.geometry !== r.geometry || mesh.renderOrder !== r.page.mesh.renderOrder ||
                mesh.layers.mask !== r.page.mesh.layers.mask || mesh.visible !== (r.active || r.native) ||
                !cache.eligible(mesh)) return false;
            const {attributes: a, index} = mesh.geometry;
            const matrix = mesh.matrixAutoUpdate ?
                cache.auditMatrix.compose(mesh.position, mesh.quaternion, mesh.scale) : mesh.matrix;
            if (!r.matrix.equals(matrix) || index !== r.index || index.version !== r.indexVersion ||
                a.position !== r.positionAttr || a.normal !== r.normalAttr || a.uv !== r.uvAttr ||
                a.position.version !== r.position || a.normal.version !== r.normal || a.uv.version !== r.uv ||
                a.highlight !== r.highlightAttr || (r.grid ? !cache.paintGrid.matches(r) :
                    mesh.grid_box?.parent === mesh)) return false;
            const native = mesh.visible && cache.needsNative(cube, mesh);
            if (native !== r.native) {
                if (cache.merged) return false;
                cache.selectionDirty.add(cube);
            } else if (cache.modeSelection) {
                cache.modeSelection.track(r, cube.selected);
            }
            if (r.highlight !== a.highlight.version) syncHighlight(cache, cube, r);
            cache.bulk?.audit(cube);
        }
        // Bone poses can change while a mode is inactive. Synchronize native
        // raycasting matrices even when the returning pose matches a snapshot.
        cache.scene.updateMatrixWorld(true);
        if (cache.groupBatches) cache.groupBatches.refresh = true;
        cache.cullPagesChanged = true;
        return !cache.bulk?.invalid;
    }

    function switchWorkspace({mode} = {}) {
        if (!mode || mode !== Mode.selected || !cachedModes.has(mode.id) ||
            Project !== activeProject || Project?.EditSession) return markBuffersStale();
        hoverSession?.switchWorkspace();
        for (const binding of renderers.values()) {
            const {cache} = binding;
            // resizeWindow may have rendered the new mode synchronously,
            // or the user switched twice before a frame was submitted.
            if (cache?.workspace === mode.id) {
                if (cache.canBatchBranches &&
                    cache.records.size + (cache.locators?.size || 0) === cache.elementCount) cache.resuming = true;
                else cache.rebuild = true;
            }
        }
        previewScheduler?.wake();
    }
