    // Controller events and explicit invalidations remain in the normal dirty
    // sets, both for GPU commits and synchronous numeric transformations.
    const bulkGroupEdits = new WeakMap();

    function localCubeShape(cube, lo, hi) {
        // Match the host's inflate/stretch and Float32 rounding, including the
        // 0.001 face it gives a zero-thickness axis. A very large translation
        // can change the local coordinates through cancellation.
        for (let i = 0; i < 3; i++) {
            const half = (cube.to[i] - cube.from[i]) / 2;
            const mid = cube.from[i] + half;
            const extent = (half + cube.inflate) * cube.stretch[i];
            lo[i] = mid - extent - cube.origin[i];
            hi[i] = mid + extent - cube.origin[i];
            if (hi[i] === lo[i]) hi[i] += 0.001;
        }
    }

    function sameCubeShape(cube, mesh, lo, hi) {
        localCubeShape(cube, lo, hi);
        const p = mesh.geometry.attributes.position.array;
        return p[0] === Math.fround(hi[0]) && p[1] === Math.fround(hi[1]) && p[2] === Math.fround(hi[2]) &&
            p[12] === Math.fround(lo[0]) && p[7] === Math.fround(lo[1]) && p[5] === Math.fround(lo[2]);
    }

    function stockBulkGeometry(controller) {
        const source = bulkFunctionSource(controller.updateGeometry);
        const grid = controller.updatePixelGrid;
        const vertices = source.match(/\[([\w$]+)\[2\],\1\[3\],\1\[6\],\1\[7\],/);
        return vertices && source.includes('[' + bulkEdgePoints.map(i => vertices[1] + '[' + i + ']').join(',') + ']') &&
            ['.setShape(', '.computeBoundingBox()', '.computeBoundingSphere()', '.outline.geometry.setFromPoints(',
                'this.updatePixelGrid(', 'this.dispatchEvent("update_geometry"'].every(k => source.includes(k)) &&
            bulkFunctionSource(pixelGridSources.get(grid) || grid).includes('settings.pixel_grid.value') &&
            settings.pixel_grid?.value === false;
    }

    function reuseBulkOutlines(s, save, controller, apply, stats) {
        if (!stockBulkGeometry(controller) || s.cache.bulk !== s.bulk || s.cache.rebuild) return apply();
        const geometry = controller.updateGeometry;
        const lo = [0,0,0], hi = [0,0,0];
        // Keep native sizing, UV offsets and geometry notifications. Reuse
        // the line buffer instead of constructing 8 typed arrays and 16 vectors.
        function updateGeometry(cube) {
            const mesh = cube.mesh, g = mesh?.geometry, attr = mesh?.outline?.geometry?.attributes.position;
            const e = s.bulk.lookup.get(cube);
            const editing = s.command ? Undo.current_save?.elements?.[cube.uuid] : Undo.current_save === save;
            if (this !== controller || !editing || !e || mesh !== e.mesh ||
                e.record.geometry !== g || !cube.stretch || mesh.grid_box?.parent === mesh || settings.pixel_grid.value ||
                g.setShape !== THREE.BufferGeometry.prototype.setShape || g.attributes.position?.count !== 24 ||
                !attr || attr !== e.lineAttr || attr.itemSize !== 3 || attr.count !== bulkEdgePoints.length ||
                !(attr.array instanceof Float32Array) || attr.isInterleavedBufferAttribute) {
                return geometry.apply(this, arguments);
            }
            localCubeShape(cube, lo, hi);
            g.setShape(lo, hi);
            g.computeBoundingBox();
            g.computeBoundingSphere();
            const points = g.attributes.position.array, line = attr.array;
            for (let i = 0; i < bulkEdgePoints.length; i++) {
                const n = 3 * bulkEdgePoints[i], j = 3 * i;
                line[j] = points[n];
                line[j+1] = points[n+1];
                line[j+2] = points[n+2];
            }
            attr.needsUpdate = true;
            stats.reusedOutlines++;
            this.dispatchEvent('update_geometry', {element: cube});
        }
        return withBulkMethod(controller, 'updateGeometry', updateGeometry, apply);
    }

    // Use native slider math for typed expressions, ordinary changes and
    // the final commit of a deferred size drag. Recognize only our own
    // outer drag wrappers when checking whether a handler is still stock.
    function installTransformActions(cleanups, stats, editCache) {
        const controller = Cube.preview_controller;
        const delegates = new WeakMap();
        const geometry = controller.updateGeometry, pixelGrid = controller.updatePixelGrid;
        const project = activeProject;
        stats.liveTransforms = 0;
        let busy = false;
        function wrap(item, key) {
            const original = item[key];
            if (!Object.getOwnPropertyDescriptor(item, key)?.writable) return;
            function run() {
                const apply = () => original.apply(this, arguments);
                if (busy || (item[key] !== run && delegates.get(item[key]) !== run) ||
                    BarItems[item.id] !== item || Project !== project ||
                    !state.enabled || !state.settings.bulk_transform || !Modes.edit || Project.EditSession ||
                    Transformer.dragging || BarItems.mirror_modeling?.value || Project.selected_elements.length < bulkSelectionThreshold) {
                    return apply();
                }
                const cache = editCache();
                if (!cache || cache.modeSelection || !Project.selected_elements.every(c => c.selected &&
                    !c.locked && cache.records.get(c)?.mesh === c.mesh && c.preview_controller === controller)) return apply();
                busy = true;
                try {
                    if (key === 'onBefore' || key === 'onAfter') return withBulkUndoFaces(apply, stats);
                    const command = key === 'onClick';
                    const execute = command ? () => withBulkUndoFaces(apply, stats) : apply;
                    const bulk = cache.bulk, save = Undo.current_save;
                    const listeners = controller.events?.update_geometry;
                    if (!bulk || !cache.bulkActive || bulk.invalid || (command ? !!save : !save?.elements) ||
                        controller.updateGeometry !== geometry || controller.updatePixelGrid !== pixelGrid ||
                        listeners?.length !== 1 || listeners[0] !== markCubeDirty ||
                        item.events?.changed?.length) return execute();
                    if (!command) stats.liveTransforms++;
                    return reuseBulkOutlines({cache, bulk, command}, save, controller, execute, stats);
                } finally {
                    busy = false;
                }
            }
            item[key] = run;
            cleanups.push(() => { if (item[key] === run) item[key] = original; });
        }
        for (const [id, item] of Object.entries(BarItems)) {
            if (item?.id !== id) continue;
            if (/^slider_(?:inflate|(?:pos|size|stretch|rotation|origin)_[xyz])$/.test(id) &&
                bulkFunctionSource(item.onBefore).includes('Undo.initEdit(') &&
                bulkFunctionSource(item.onAfter).includes('Undo.finishEdit(') &&
                bulkFunctionSource(item.change).includes('.dispatchEvent("changed"')) {
                for (const key of ['onBefore', 'change', 'onAfter']) wrap(item, key);
            } else if (/^(?:rotate_[xyz]_c?cw|flip_(?:in_place_)?[xyz]|center_(?:[xyz]|lateral))$/.test(id)) {
                // Bundled builds shorten the module-local command names.
                const source = bulkFunctionSource(item.onClick);
                const axis = 'xyz'.indexOf(id.split('_')[1]);
                const steps = id.endsWith('_ccw') ? 3 : 1;
                const turn = /^click\(\)\{[\w$]+\(([012]),([13])\);?\}$/.exec(source);
                const flip = /^click\(\)\{[\w$]+\(([012])\);?\}$/.exec(source);
                if ((id.startsWith('rotate_') && turn && +turn[1] === axis && +turn[2] === steps) ||
                    (id.startsWith('flip_') && flip && +flip[1] === 'xyz'.indexOf(id.at(-1))) ||
                    (id.startsWith('center_') && source.includes('Undo.initEdit(') &&
                        source.includes('Undo.finishEdit("Center selection'))) wrap(item, 'onClick');
            }
        }
        return delegates;
    }

    function moveWholeRig(s, save, controller, apply, stats) {
        const transform = controller.updateTransform, geometry = controller.updateGeometry;
        const {cache, bulk} = s;
        const elements = save.aspects?.elements;
        if (cache.bulk !== bulk || cache.rebuild || !elements || elements.length !== s.before.length ||
            !Format.bone_rig || !s.groups.length || !save.elements || !bulk.grouped ||
            !stockBulkGeometry(controller) || !String(transform).includes('updateTransform.call(') ||
            elements.some((cube, i) => cube !== s.before[i] || !save.elements[cube.uuid])) return apply();

        // The native move updates group and Cube origins together. Most child
        // meshes keep their exact old local transform and geometry. Let the
        // host update the bones, including their children's world matrices.
        const lo = [0,0,0], hi = [0,0,0];
        let reused = 0, visited = 0, last;
        function updateTransform(cube) {
            last = null;
            const e = bulk.lookup.get(cube);
            if (e && this === controller && Undo.current_save === save && cube.parent instanceof Group &&
                cube.parent.selected && cube.parent.mesh === e.mesh.parent && cube.mesh === e.mesh &&
                !cache.dirty.has(cube) && e.record.geometry === e.mesh.geometry && cube.stretch &&
                !cube.rescale && !e.mesh.grid_box && cube.parent.getTypeBehavior('use_absolute_position') &&
                cube.preview_controller === controller && e.record.matrix.equals(e.mesh.matrix)) {
                const {position, rotation, scale} = e.mesh;
                const origin = cube.origin, parent = cube.parent.origin;
                if (scale.x === 1 && scale.y === 1 && scale.z === 1 && rotation.order === Format.euler_order &&
                    position.x === origin[0] - parent[0] && position.y === origin[1] - parent[1] &&
                    position.z === origin[2] - parent[2] &&
                    rotation.x === Math.degToRad(cube.rotation[0]) && rotation.y === Math.degToRad(cube.rotation[1]) &&
                    rotation.z === Math.degToRad(cube.rotation[2]) && sameCubeShape(cube, e.mesh, lo, hi)) {
                    last = cube;
                    return;
                }
            }
            return transform.apply(this, arguments);
        }
        function updateGeometry(cube) {
            if (cube === s.before[visited] && this === controller) visited++;
            if (cube === last && this === controller) {
                last = null;
                reused++;
                return;
            }
            return geometry.apply(this, arguments);
        }
        const result = withBulkMethod(controller, 'updateTransform', updateTransform, () =>
            withBulkMethod(controller, 'updateGeometry', updateGeometry, apply));
        if (reused && visited === s.before.length) {
            // The remaining Cubes, if any, went through their controllers.
            // Retain their notifications instead of dirtying all slots again.
            bulkGroupEdits.set(save.aspects, {elements, before: s.before});
            stats.bulkGroupMoves++;
            stats.reusedShapes += reused;
        }
        return result;
    }

    // finishEdit may run plugin callbacks before the stock final updateSelection.
    // Verify the selection again there, not just at the beginning of mouseup.
    function canRefreshBulk(s, save, guards) {
        if (!Project || Project !== s.cache.project || !state.enabled || Undo.current_save ||
            Undo.history[Undo.index - 1]?.before !== save || s.cache.bulk !== s.bulk ||
            s.cache.rebuild || s.cache.removed.size || s.cache.root !== Project.model_3d ||
            s.tool !== Toolbox.selected || !Modes.edit || Modes.paint || s.bulk.invalid ||
            s.selected !== Project.selected_elements || s.before.length !== s.selected.length ||
            Project.elements.length !== s.before.length || s.groups.length !== Group.multi_selected.length ||
            settings.constant_outlines?.value || !guards() ||
            s.groups.some((g, i) => g !== Group.multi_selected[i] || g.locked || !g.selected)) return false;
        const highlight = Settings.get('highlight_cubes') ? 1 : 0;
        for (let i = 0; i < s.before.length; i++) {
            const c = s.before[i], entry = s.bulk.lookup.get(c);
            if (!entry || c !== s.selected[i] || !c.selected || c.locked || OutlinerNode.uuids[c.uuid] !== c ||
                !s.bulk.lookup.has(Project.elements[i]) || c.preview_controller !== Cube.preview_controller ||
                !entry.mesh.visible || entry.mesh.material !== entry.source || entry.mesh.geometry !== entry.record.geometry ||
                c.mesh !== entry.mesh || !entry.mesh.outline?.visible || entry.mesh.outline.material !== Canvas.outlineMaterial ||
                entry.mesh.geometry.attributes.highlight?.array[0] !== highlight) return false;
        }
        return true;
    }

    function refreshBulkGizmo(s, run = () => Transformer.updateSelection()) {
        const original = Cube.prototype.getWorldCenter;
        const source = bulkFunctionSource(original);
        if (s.tool === BarItems.rotate_tool || !source.startsWith('getWorldCenter(){') ||
            !['.getWorldQuaternion(', '.applyQuaternion(', 'THREE.fastWorldPosition(', 'this.size(0)',
                'this.size(1)', 'this.size(2)'].every(k => source.includes(k))) return run();
        // Stock getWorldCenter updates the complete ancestor chain twice per
        // Cube. Each parent only needs one world update during this scan.
        const parents = new Set();
        const rotation = new THREE.Quaternion(), offset = new THREE.Vector3(), scale = new THREE.Vector3();
        const proto = THREE.Object3D.prototype;
        function center() {
            const mesh = this.mesh;
            if (arguments.length || s.cache.records.get(this)?.mesh !== mesh || !mesh?.parent ||
                mesh.getWorldQuaternion !== proto.getWorldQuaternion || mesh.localToWorld !== proto.localToWorld ||
                mesh.updateWorldMatrix !== proto.updateWorldMatrix || mesh.parent.updateWorldMatrix !== proto.updateWorldMatrix) {
                return original.apply(this, arguments);
            }
            const pos = new THREE.Vector3(this.from[0] + this.size(0)/2, this.from[1] + this.size(1)/2,
                this.from[2] + this.size(2)/2);
            pos.sub(offset.fromArray(this.origin)).multiply(mesh.scale);
            mesh.updateWorldMatrix(!parents.has(mesh.parent), false);
            parents.add(mesh.parent);
            mesh.matrixWorld.decompose(offset, rotation, scale);
            return pos.applyQuaternion(rotation).add(offset);
        }
        return withBulkMethod(Cube.prototype, 'getWorldCenter', center, run);
    }

    function finishBulkEdit(s, save, selection, guards, finishEdit, stats) {
        if (window.updateSelection !== selection) return finishEdit();
        function refresh() {
            if (arguments.length || Undo.current_save || window.updateSelection !== refresh) {
                return selection.apply(this, arguments);
            }
            // Restore the public API before notifying the UI or other plugins.
            window.updateSelection = selection;
            if (!canRefreshBulk(s, save, guards)) return selection.apply(this, arguments);
            stats.bulkRefreshes++;
            delete TickUpdates.selection;
            // An unchanged selection already has the correct face membership,
            // highlights and status counters. UV data can still change.
            if ((s.tool === BarItems.resize_tool ||
                (s.tool === BarItems.move_tool && s.before.some(c => !c.box_uv && c.autouv === 2))) &&
                Condition(Panels.uv.condition)) UVEditor.loadData();
            updateNslideValues();
            Format.cube_size_limiter?.updateBoxMarker?.();
            Canvas.updatePivotMarker();
            refreshBulkGizmo(s);
            for (const preview of Preview.all) preview.updateAnnotations?.();
            BARS.updateConditions();
            MenuBar.update();
            Blockbench.dispatchEvent('update_selection');
        }
        const run = () => withBulkMethod(window, 'updateSelection', refresh, finishEdit);
        return bulkSelectionSync ? bulkSelectionSync(run) : run();
    }
