    // The edit module still picks the handle, intersects its working plane and
    // snaps every input. Only the visual result is transient. Model writes and
    // the two native Undo snapshots happen once, on a successful release.
    function installBulkTransform(cleanups, stats, module, nativeMove, editCache, resize, stableSelection) {
        const outlines = Canvas.outlineObjects;
        const start = module.onStart, end = module.onEnd, cancel = module.onCancel;
        const offset = module.calculateOffset, move = module.onMove;
        const selection = window.updateSelection;
        const positions = Canvas.updatePositions, view = Canvas.updateView, bones = Canvas.updateAllBones;
        const controller = Cube.preview_controller;
        const updateGeometry = controller.updateGeometry, updateTransform = controller.updateTransform;
        const stock = (fn, keys) => keys.every(key => String(fn).includes(key));
        if (!stock(outlines, ['.outline.clone()', '.geometry.clone()', '_ghost_outline', '.outlines.add(']) ||
            !stock(start, ['Undo.initEdit(', 'old_size', 'Group.multi_selected', 'oldCenter']) ||
            !stock(end, ['Undo.finishEdit(', 'keep_changes', 'afterRotateOnAxis', 'updateSelection()']) ||
            !stock(cancel, ['Undo.cancelEdit(']) || !stock(offset, ['canvasGridSize', 'rotate_tool', 'resize_tool']) ||
            !stock(nativeMove, ['.resize(', 'Mesh.hasSelected()', 'rotateOnAxis(', 'Transformer.updateSelection()', 'axis_number']) ||
            !stock(module.dispatchMove, ['.onStart(', '.onMove(', '.previous_value']) ||
            !Object.getOwnPropertyDescriptor(Canvas, 'outlineObjects')?.writable ||
            !['onStart', 'onEnd', 'onCancel'].every(key => Object.getOwnPropertyDescriptor(module, key)?.writable) ||
            typeof getEditTransformSpace !== 'function') return;

        const cubePivot = Cube.prototype.transferOrigin, groupPivot = Group.prototype.transferOrigin;
        const groupController = Group.preview_controller;
        const groupTransform = groupController.updateTransform;
        const updateGizmo = Transformer.update;
        const getSpace = getEditTransformSpace;
        const cubeSize = Cube.prototype.size, setShape = THREE.BufferGeometry.prototype.setShape;
        const stockStretch = !!BarItems.stretch_tool &&
            stock(start, ['stretch_tool', 'oldStretch']) &&
            stock(offset, ['stretch_tool', '.direction']) &&
            stock(nativeMove, ['stretch_tool', 'oldStretch', '.stretch[', 'Canvas.updatePositions()']);
        const isSizeTool = tool => tool === BarItems.resize_tool || (stockStretch && tool === BarItems.stretch_tool);
        const unitScale = ({scale}) => scale.x === 1 && scale.y === 1 && scale.z === 1;
        const stockPivot = stock(nativeMove, ['pivot_tool', 'rotation_object.origin.slice()', '.transferOrigin(',
            'Outliner.selected.slice()', 'group_aspects', 'Canvas.updateView(']) &&
            stock(cubePivot, ['this.moveVector(', 'this.origin.V3_set(', 'updateGeometry(']) &&
            stock(groupPivot, ['this.children.forEach(', 'this.origin.V3_set(', 'Canvas.updatePositions()']) &&
            stock(updateGizmo, ['getWorldPosition(', 'getScale()', 'Canvas.pivot_marker.getWorldPosition(']);

        let session, ignoreCancel, enabled = true;
        stats.bulkPreviews = stats.bulkCommits = stats.bulkCancels = 0;
        stats.bulkGroupMoves = stats.bulkRefreshes = stats.reusedShapes = stats.reusedOutlines = stats.bulkFaceCopies = 0;
        stats.pivotPreviews = stats.pivotCommits = stats.pivotRefreshesSkipped = 0;
        stats.stretchPreviews = stats.stretchCommits = 0;

        function stockControllers() {
            return controller === Cube.preview_controller && controller.updateTransform === updateTransform &&
                controller.updateGeometry === updateGeometry &&
                ['update_geometry', 'update_transform'].every(name => {
                    const list = controller.events?.[name];
                    return list?.length === 1 && list[0] === markCubeDirty;
                });
        }

        function eligible(tool) {
            return enabled && state.settings.bulk_transform &&
                (tool === BarItems.pivot_tool || state.settings.group_batches) && stockControllers() &&
                !(Format.cube_size_limiter && !settings.deactivate_size_limit.value) &&
                !(tool === BarItems.rotate_tool && Format.rotation_limit) &&
                !(tool === BarItems.resize_tool && (Format.integer_size || settings.negative_size.value)) &&
                !BarItems.mirror_modeling?.value && !BarItems.proportional_editing?.value &&
                !tool.onCanvasMouseMove && !Undo.current_save && !Project.EditSession &&
                module.onStart === begin && module.onEnd === finish && module.onCancel === abort &&
                module.onMove === move && module.calculateOffset === offset && TransformerModule.active === module &&
                window.updateSelection === selection && Canvas.outlineObjects === outline && getEditTransformSpace === getSpace;
        }

        function matches(s) {
            if (!Project || Project !== s.cache.project) return false;
            const selected = Project.selected_elements;
            // Only the validity of the edit matters here. A redraw, an API
            // invalidation or a pending selection sync cannot cancel mouseup.
            return enabled && Modes.edit && !Project.EditSession && !Undo.current_save &&
                s.tool === Toolbox.selected && Transformer.axis === s.axis &&
                selected === s.selected && s.before.length === selected.length &&
                s.groups.length === Group.multi_selected.length &&
                s.groups.every((g, i) => g === Group.multi_selected[i] && g.selected && !g.locked) &&
                s.before.every((c, i) => c === selected[i] && c.selected && !c.locked && OutlinerNode.uuids[c.uuid] === c &&
                    (s.tool !== BarItems.resize_tool || c.resize === resize)) &&
                (s.shaping || (getEditTransformSpace === getSpace && s.space === getSpace())) &&
                (!s.pivot || (s.pivot.object === Transformer.rotation_object &&
                    s.pivot.mesh === s.pivot.object.mesh && s.pivot.origin.equals(s.pivot.object.origin) &&
                    (s.groups.length ? s.groups.every(g => g.transferOrigin === groupPivot) :
                        s.before.every(c => c.transferOrigin === cubePivot))));
        }

        function pivotCandidate(s) {
            const {selected, groups, space, axis} = s;
            const object = Transformer.rotation_object, mesh = object?.mesh;
            const grouped = Format.bone_rig && groups.length;
            if (!stockPivot || Transformer.update !== updateGizmo || !mesh || !/^[XYZ]$/.test(axis) ||
                !Transformer.dragging || (!Format.rotate_cubes && !grouped) || !mesh.visible) return false;

            if (grouped) {
                if (!groups.includes(object) || groups.some(g => g.mesh?.parent !== mesh.parent ||
                    g.transferOrigin !== groupPivot) || Group.preview_controller !== groupController ||
                    groupController.updateTransform !== groupTransform ||
                    groupController.events?.update_transform?.length > 1) return false;
                // All children touched by the native transfer must already
                // be covered by its Undo snapshot.
                const members = new Set(selected);
                let valid = true;
                for (const group of groups) group.forEachChild(node => {
                    if (node.locked || (node instanceof Group ? !node.selected : !members.has(node))) valid = false;
                });
                if (!valid) return false;
            } else if (groups.length || !selected.includes(object) ||
                selected.some(c => c.transferOrigin !== cubePivot || (!c.box_uv && c.autouv))) {
                // Cube.transferOrigin can remap automatic UVs on each move.
                return false;
            }
            const gizmoSpace = Transformer.rotation_ref;
            if (space === 0 ? gizmoSpace :
                space === 2 ? gizmoSpace !== mesh :
                !(space instanceof Group) || space.mesh !== mesh.parent || gizmoSpace !== space.mesh) return false;

            // TransferOrigin compensates a rigid transform. Scaled rigs
            // and custom world-matrix updates need the full native preview.
            const proto = THREE.Object3D.prototype;
            const checked = new Set();
            for (const target of grouped ? groups : selected) {
                for (let node = target.mesh; node && !checked.has(node); node = node.parent) {
                    if (node.scale.x !== 1 || node.scale.y !== 1 || node.scale.z !== 1 ||
                        !node.matrixAutoUpdate || node.updateWorldMatrix !== proto.updateWorldMatrix ||
                        node.getWorldQuaternion !== proto.getWorldQuaternion) return false;
                    checked.add(node);
                }
            }
            const marker = Canvas.pivot_marker, markerParent = marker?.parent;
            if (markerParent && (markerParent !== mesh || !stockControlNode(marker) || !marker.matrixAutoUpdate)) return false;
            const rotation = mesh.getWorldQuaternion(new THREE.Quaternion());
            s.axisVector[axis.toLowerCase()] = 1;
            if (space === 2) s.axisVector.applyQuaternion(rotation);
            else if (space !== 0) s.axisVector.applyQuaternion(mesh.parent.getWorldQuaternion(new THREE.Quaternion()));
            s.pivot = {object, mesh, origin: object.origin.slice(), marker, markerParent,
                markerPosition: marker?.position.clone(), markerInverse: rotation.invert()};
            return true;
        }

        function shapeCandidate(selected, bulk) {
            if (!stockBulkGeometry(controller) || THREE.BufferGeometry.prototype.setShape !== setShape ||
                !stock(cubeSize, ['.to[', '.from[']) || !stock(setShape, ['.array.set(', '.needsUpdate'])) return false;
            const lo = [0,0,0], hi = [0,0,0];
            return selected.every(c => {
                const mesh = bulk.lookup.get(c)?.mesh;
                return mesh && mesh === c.mesh && c.size === cubeSize && c.stretch?.length === 3 &&
                    Number.isFinite(Math.fround(c.inflate)) &&
                    c.stretch.every(v => Number.isFinite(Math.fround(v))) &&
                    c.to.every((v, i) => Number.isFinite(Math.fround(v - c.from[i]))) &&
                    mesh.geometry.setShape === setShape && sameCubeShape(c, mesh, lo, hi);
            });
        }

        function movesOrigin(cube) {
            let parent = cube?.parent;
            while (parent instanceof Group && parent.rotation.allEqual(0)) parent = parent.parent;
            return parent === 'root';
        }

        function motionCandidate(s) {
            const {selected, groups, space, cache, bulk, tool} = s;
            const grouped = Format.bone_rig && groups.length;
            const moving = tool === BarItems.move_tool;
            if (!bulk.bones.every(({bone}) => unitScale(bone))) return false;
            if (grouped) {
                // Each root moves in its own local space. A single GPU shift
                // also matches the native Cube move when those axes agree.
                const roots = new Set(groups.map(g => g.mesh));
                if (groups.some(g => g.mesh.parent !== cache.root) ||
                    cache.root.children.some(child => child !== Canvas.pivot_marker && !roots.has(child)) ||
                    Group.all.some(g => g.locked || !g.selected) || (space !== 0 && space !== 2)) return false;
                if (moving && space === 2) {
                    const rotation = groups[0].mesh.quaternion;
                    if (groups.some(g => !g.mesh.quaternion.equals(rotation))) return false;
                    s.motionRotation = groups[0].mesh.getWorldQuaternion(new THREE.Quaternion());
                }
            } else {
                if (space instanceof Group) {
                    if (Transformer.rotation_ref !== space.mesh ||
                        selected.some(c => c.parent !== space || c.mesh.parent !== space.mesh)) return false;
                    s.motionRotation = space.mesh.getWorldQuaternion(new THREE.Quaternion());
                } else if (space === 2) {
                    const first = selected[0];
                    if (Transformer.rotation_ref !== first.mesh || selected.some(c =>
                        c.mesh.parent !== first.mesh.parent || !c.rotation.equals(first.rotation))) return false;
                    if (moving) s.motionRotation = first.mesh.getWorldQuaternion(new THREE.Quaternion());
                } else if (space !== 0) return false;
                if (moving && selected.some(c => !unitScale(c.mesh))) return false;
                if (!moving) {
                    if (!Format.rotate_cubes || selected.some(c => c.rescale)) return false;
                    // Outside a rig, the native rotation tool may assign a
                    // shared pivot to a Cube whose origin is still all zero.
                    const zero = selected[0].origin.allEqual(0);
                    if (!Format.bone_rig && selected.some(c => c.origin.allEqual(0) !== zero)) return false;
                }
            }
            s.moveMarker = moving && (grouped || space instanceof Group || (space === 0 &&
                (!bulk.pivot || movesOrigin(cache.nativeCubes.get(bulk.pivot.parent)))));
            return true;
        }

        function candidate(selected) {
            const tool = Toolbox.selected, pivot = tool === BarItems.pivot_tool;
            const shaping = isSizeTool(tool);
            // A pivot move refreshes the full outliner even with just one
            // Cube selected. Gate it by the model size instead of the selection.
            if (!enabled || !state.enabled || selected !== Project.selected_elements || !selected.length ||
                (pivot ? Project.elements.length < bulkSelectionThreshold : selected.length < bulkThreshold) ||
                !Transformer.was_clicked || !Transformer.axis || !transformPress ||
                transformPress.canvas !== Transformer.canvas || Canvas.outlines.children.length || module.has_changed) return;
            if ((!pivot && !shaping && tool !== BarItems.move_tool && tool !== BarItems.rotate_tool) ||
                !eligible(tool)) return;
            const cache = editCache(), bulk = cache?.bulk;
            if (!cache || cache.dirty.size || (pivot && cache.selectionDirty.size) ||
                (!pivot && (!bulk || !cache.bulkActive || bulk.invalid || cache.records.size !== selected.length)) ||
                !canRenderBuffers(renderers.get(Preview.selected.renderer), Canvas.scene, Preview.selected.camera)) return;
            if (tool === BarItems.resize_tool && (!resize || !bulk.resizeSafe)) return;
            if (shaping && !shapeCandidate(selected, bulk)) return;
            if (cache.orderedOnly && !pivot) return;
            // GPU previews retain the starting UVs. These operations can
            // regenerate a texture layout at every snapped position.
            if (bulk?.textured && !pivot && (selected.some(c => !c.mesh.visible || !c.mesh.outline?.visible) ||
                (tool === BarItems.resize_tool && selected.some(c => c.box_uv || c.autouv)) ||
                (tool === BarItems.move_tool && selected.some(c => c.autouv === 2)))) return;
            const groups = Group.multi_selected.slice();
            const space = shaping ? null : getSpace();
            const s = {cache, bulk: pivot && !cache.bulkActive ? null : bulk,
                selected, before: selected.slice(), groups, space, shaping, tool, axis: Transformer.axis,
                position: Transformer.position.clone(), axisVector: new THREE.Vector3(), matrix: new THREE.Matrix4(),
                rotation: new THREE.Matrix4(), shift: new THREE.Vector3(), temp: new THREE.Vector3()};
            if ((pivot ? pivotCandidate(s) : shaping || motionCandidate(s)) && matches(s)) return s;
        }

        function reset(s) {
            session = null;
            const {bulk} = s;
            if (s.pivot) {
                const {marker, markerParent, markerPosition} = s.pivot;
                if (markerParent && Canvas.pivot_marker === marker) marker.position.copy(markerPosition);
            } else {
                bulk.ghost.visible = false;
                bulk.previewMatrix = null;
                const u = bulk.uniforms;
                u.mcmoOperation.value = 0;
                u.mcmoRotation.value.identity();
                u.mcmoShift.value.set(0, 0, 0);
                u.mcmoFrom.value.set(0, 0, 0);
                u.mcmoTo.value.set(0, 0, 0);
            }
            if ((s.pivot || s.tool === BarItems.move_tool) && s.tool === Toolbox.selected && Project === s.cache.project) {
                Transformer.position.copy(s.position);
                Transformer.update();
            }
            previewScheduler?.wake();
        }

        function outline(selected) {
            if (session || this !== Canvas || arguments.length !== 1) return outlines.apply(this, arguments);
            const s = safe(() => candidate(selected));
            if (!s || s.pivot) return outlines.apply(this, arguments);
            session = s;
            s.bulk.ghost.visible = true;
            previewScheduler?.wake();
        }
        function begin(context) {
            if (this !== module) return start.apply(this, arguments);
            // The gizmo intentionally skips outlineObjects for pivot drags.
            // A snapped change reaching onStart confirms the native drag.
            if (!session && Toolbox.selected === BarItems.pivot_tool) {
                session = safe(() => candidate(Outliner.selected));
            }
            if (!session) return start.apply(this, arguments);
            session.first = context;
            session.initial = this.previous_value;
        }

        function preview(context) {
            const s = session;
            if (!s) return false;
            const {axis, value, direction, second_axis, event} = context;
            if (!s.first || s.tool !== Toolbox.selected || Transformer.axis !== s.axis || !Number.isFinite(value) ||
                Undo.current_save) {
                s.invalid = true;
                return true;
            }
            s.last = context;
            const {bulk, matrix} = s, u = bulk?.uniforms;
            const delta = value - s.initial;
            let distance = value;
            if (s.pivot) {
                const {marker, markerParent, markerPosition, markerInverse} = s.pivot;
                const shift = s.shift.copy(s.axisVector).multiplyScalar(delta);
                if (markerParent && marker.parent === markerParent) {
                    marker.position.copy(markerPosition).add(s.temp.copy(shift).applyQuaternion(markerInverse));
                }
                Transformer.position.copy(s.position).add(shift);
                Transformer.update();
                stats.pivotPreviews++;
            } else if (s.tool === BarItems.move_tool) {
                const shift = u.mcmoShift.value.set(0, 0, 0);
                shift[axis] = delta;
                if (s.motionRotation) shift.applyQuaternion(s.motionRotation);
                u.mcmoOperation.value = 1;
                if (s.moveMarker) bulk.previewMatrix = matrix.makeTranslation(shift.x, shift.y, shift.z);
                Transformer.position.copy(s.position).add(shift);
                Transformer.update();
            } else if (s.tool === BarItems.rotate_tool) {
                const normal = s.axisVector.set(0, 0, 0);
                if (axis === 'e') normal.copy(context.rotate_normal);
                else {
                    normal[axis] = 1;
                    if (s.motionRotation) normal.applyQuaternion(s.motionRotation);
                }
                const local = s.space === 2 && axis !== 'e';
                const radians = delta * Math.PI / 180;
                u.mcmoOperation.value = local ? 4 : 2;
                u.mcmoRotation.value.setFromMatrix4(s.rotation.makeRotationAxis(normal, radians));
                if (bulk.pivot?.parent) {
                    const parent = bulk.pivot.parent.matrixWorld;
                    if (local) normal.transformDirection(parent);
                    const origin = s.shift.setFromMatrixPosition(parent);
                    matrix.makeRotationAxis(normal, radians);
                    matrix.setPosition(s.temp.copy(origin).sub(origin.applyMatrix4(matrix)));
                    bulk.previewMatrix = matrix;
                }
                distance = delta;
            } else if (s.tool === BarItems.stretch_tool) {
                const amount = u.mcmoTo.value.set(0, 0, 0);
                if (axis === 'e') amount.setScalar(value);
                else {
                    amount[axis] = value;
                    if (second_axis) amount[second_axis] = value;
                }
                u.mcmoOperation.value = 5;
                stats.stretchPreviews++;
            } else {
                u.mcmoOperation.value = 3;
                const from = u.mcmoFrom.value.set(0, 0, 0), to = u.mcmoTo.value.set(0, 0, 0);
                s.both = !!((event.altKey || Pressing.overrides.alt) && BarItems.swap_tools.keybind.key != 18);
                if (axis === 'e') {
                    from.setScalar(-value);
                    to.setScalar(value);
                } else if (second_axis || s.both) {
                    const amount = second_axis ? value : value * direction;
                    from[axis] = -amount;
                    to[axis] = amount;
                    if (second_axis) { from[second_axis] = -amount; to[second_axis] = amount; }
                } else (direction === -1 ? from : to)[axis] = value;
                distance = value * direction;
            }
            stats.bulkPreviews++;
            Blockbench.setCursorTooltip(trimFloatNumber(distance));
            previewScheduler?.wake();
            return true;
        }

        // On 5.x the resize loop calls Mesh.hasSelected() for each selected
        // Cube, and reads window.event.altKey. Use the same Cube.resize API
        // once per affected axis with the modifier from the last snapped move.
        function resizeAll(s) {
            const {axis, axis_number, second_axis, second_axis_number, value, direction} = s.last;
            for (const cube of s.before) {
                if (axis === 'e') {
                    for (let i = 0; i < 3; i++) cube.resize(value, i, false, null, true);
                } else if (second_axis) {
                    cube.resize(value, axis_number, false, null, true);
                    cube.resize(value, second_axis_number, false, null, true);
                } else cube.resize(value, axis_number, direction === -1, null, s.both);
            }
        }

        function canRotateGroups(s) {
            // rotateOnAxis only writes the selected root bones here. Avoid the
            // second updatePositions pass regenerating every child geometry.
            return Format.bone_rig && s.groups.length && Canvas.updatePositions === positions &&
                stock(positions, ['Outliner.selected.slice()', '.updateAllBones()', '.updateView(', 'geometry:']) &&
                stockControllers() &&
                stock(updateGeometry, ['.setShape(', 'computeBoundingSphere()', 'update_geometry']) &&
                stock(updateTransform, ['updateTransform.call(', 'update_transform']);
        }

        function applyPivot(s, save, apply) {
            if (!stockControllers() || Canvas.updateView !== view || window.updateSelection !== selection ||
                Blockbench.events.update_view?.length > 1) return apply();
            // updateView requests the same selection refresh that onEnd
            // performs after saving. Preserve explicit plugin calls.
            const move = () => withBulkMethod(window, 'updateSelection', function(...args) {
                if (args.length) return selection.apply(this, args);
            }, apply);
            if (!s.groups.length || Canvas.updatePositions !== positions ||
                Canvas.updateAllBones !== bones || Group.preview_controller !== groupController ||
                groupController.updateTransform !== groupTransform ||
                !stock(positions, ['Outliner.selected.slice()', '.updateAllBones()', '.updateView(']) ||
                !stock(view, ['.updateTransform(', '.updateGeometry(', '.updateAllBones(', 'updateSelection()']) ||
                groupController.events?.update_transform?.length > 1) return move();

            // Group.transferOrigin updates the whole selection once per root.
            // The roots share a parent and read its existing rotation. The
            // pivot tool's final updateView already refreshes all affected
            // Cubes and group matrices using the committed origins.
            return withBulkMethod(Canvas, 'updatePositions', function() {
                if (this === Canvas && !arguments.length && Undo.current_save === save && Toolbox.selected === s.tool) {
                    stats.pivotRefreshesSkipped++;
                    return;
                }
                return positions.apply(this, arguments);
            }, move);
        }

        function commit(s, context) {
            const previous = module.previous_value;
            let save;
            try {
                module.previous_value = s.initial;
                withBulkUndoFaces(() => start.call(module, s.first), stats);
                save = Undo.current_save;
                if (!save) return;
                if (s.tool === BarItems.resize_tool) {
                    if (stockControllers()) reuseBulkOutlines(s, save, controller, () => resizeAll(s), stats);
                    else resizeAll(s);
                }
                else {
                    // The native end handler performs the final selection sync.
                    const apply = () => nativeMove.call(module, s.last);
                    if (s.pivot) {
                        applyPivot(s, save, apply);
                    } else if (s.tool === BarItems.stretch_tool && stockControllers()) {
                        reuseBulkOutlines(s, save, controller, apply, stats);
                    } else if (s.tool === BarItems.move_tool && window.updateSelection === selection && stockControllers()) {
                        // Only suppress the redundant no-argument refresh from
                        // this move. Preserve explicit refresh requests.
                        withBulkMethod(window, 'updateSelection', function(...args) {
                            if (args.length) return selection.apply(this, args);
                        }, () => moveWholeRig(s, save, controller, apply, stats));
                    } else if (canRotateGroups(s)) {
                        withBulkMethod(Canvas, 'updatePositions', function(leaveSelection) {
                            if (this === Canvas && leaveSelection === true && Undo.current_save === save && Toolbox.selected === s.tool) {
                                Canvas.updateAllBones();
                                return;
                            }
                            return positions.apply(this, arguments);
                        }, apply);
                    } else apply();
                }
                module.previous_value = previous;
                const finishEdit = () => withBulkUndoFaces(() => end.call(module, context), stats);
                if (s.bulk) finishBulkEdit(s, save, selection, () => stableSelection() && stockControllers() &&
                    editCache() === s.cache, finishEdit, stats);
                else finishEdit();
                stats.bulkCommits++;
                if (s.pivot) stats.pivotCommits++;
                if (s.tool === BarItems.stretch_tool) stats.stretchCommits++;
            } catch (error) {
                if (save && Undo.current_save === save) {
                    try { end.call(module, {...context, keep_changes: false}); }
                    finally { cancel.call(module, context); }
                }
                throw error;
            } finally {
                if (save?.aspects) bulkGroupEdits.delete(save.aspects);
                module.previous_value = previous;
                Blockbench.setCursorTooltip();
            }
        }

        function finish(context) {
            const s = session;
            if (!s || this !== module) return end.apply(this, arguments);
            let valid;
            try { valid = context.keep_changes && context.has_changed && s.last && !s.invalid && matches(s); }
            finally { reset(s); }
            if (!context.keep_changes) ignoreCancel = context.event;
            if (valid) return commit(s, context);
            if (context.has_changed) {
                stats.bulkCancels++;
                if (context.keep_changes && enabled) quick('选区或工具已变化，已取消变换预览');
            }
        }
        function abort(context) {
            if (session) { reset(session); return; }
            if (ignoreCancel && context.event === ignoreCancel) { ignoreCancel = null; return; }
            return cancel.apply(this, arguments);
        }

        // Tool and mode changes can detach a gizmo before its mouseup
        // handler dispatches onEnd. Never carry a preview into another drag.
        function discardDetached() {
            if (!session || (Transformer.dragging && Transformer.axis === session.axis &&
                TransformerModule.active === module && Toolbox.selected === session.tool)) return;
            reset(session);
            module.has_changed = false;
            stats.bulkCancels++;
        }
        listen(Blockbench, 'render_frame', discardDetached, cleanups);
        Canvas.outlineObjects = outline;
        module.onStart = begin;
        module.onEnd = finish;
        module.onCancel = abort;
        cleanups.unshift(() => {
            enabled = false;
            if (session) {
                if (Transformer.dragging && TransformerModule.active === module) {
                    safe(() => Transformer.cancelMovement(new MouseEvent('mouseup', {button: 0}), false));
                }
                if (session) reset(session);
            }
            if (Canvas.outlineObjects === outline) Canvas.outlineObjects = outlines;
            if (module.onStart === begin) module.onStart = start;
            if (module.onEnd === finish) module.onEnd = end;
            if (module.onCancel === abort) module.onCancel = cancel;
        });
        return preview;
    }
