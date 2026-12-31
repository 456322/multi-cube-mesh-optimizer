    // A scaled Cube has two independent contributions: scaling its local
    // vertices, and translating its pivot through the selected bone chain.
    // The latter is linear in each axis delta and in pivot * delta. Build
    // those coefficients once, including the rotation of each parent.
    function buildScaleTexture(cache, bulk, scaleGroups) {
        const groups = new Set(scaleGroups);
        const frames = new Map();
        const root = cache.root, data = new Float32Array(64 * bulk.texture.image.height * scaleStride);
        root.updateMatrixWorld(true);
        function coefficients(node, basis) {
            const parent = Format.bone_rig && node.parent instanceof Group ? node.parent : null;
            const parentMesh = parent ? parent.mesh : root;
            if (node.mesh.parent !== parentMesh || (parent && !parent.getTypeBehavior('use_absolute_position'))) return;
            const inherited = parent && frames.get(parent);
            if (parent && groups.has(parent) && !inherited) return;
            const world = parentMesh.matrixWorld;
            const base = inherited?.basis.elements;
            for (let i = 0; i < 3; i++) {
                const distance = node.origin[i] - (inherited ? parent.origin[i] : 0);
                for (let j = i * 4; j < i * 4 + 3; j++) {
                    basis.elements[j] = world.elements[j] * distance + (base ? base[j] : 0);
                }
            }
            return inherited?.frame || world;
        }
        function boneFrame(group) {
            if (frames.has(group)) return true;
            if (!group.temp_data || (groups.has(group.parent) && !boneFrame(group.parent))) return false;
            const basis = new THREE.Matrix4();
            const frame = coefficients(group, basis);
            if (!frame) return false;
            frames.set(group, {frame, basis});
            return true;
        }
        for (const group of groups) if (!boneFrame(group)) return;
        const basis = new THREE.Matrix4();
        let marker, uniform = cache.records.size === cache.project.selected_elements.length &&
            (!Format.bone_rig || groups.size === Group.all.length);
        for (const {cube, slot, mesh} of bulk.entries) {
            const start = slot * scaleStride;
            mesh.matrixWorld.toArray(data, start);
            if (!cube.selected) {
                if (groups.has(cube.parent)) return;
                continue;
            }
            if (!cube.temp_data || cube.locked ||
                cube.preview_controller !== Cube.preview_controller || !cube.stretch) return;
            const frame = coefficients(cube, basis);
            if (!frame) return;
            // The final column of each matrix is unused. The next block
            // starts there so we can reuse the standard 12-texel stride.
            basis.toArray(data, start + 16);
            frame.toArray(data, start + 28);
            for (let i = 0; i < 3; i++) {
                const half = (cube.to[i] - cube.from[i]) * 0.5 + cube.inflate;
                data[start + 40 + i] = Number(!half || !cube.stretch[i]);
                if (!half || !cube.stretch[i]) uniform = false;
            }
            data[start + 43] = 1;
            if (bulk.pivot?.parent === mesh) marker = {frame, basis: basis.clone()};
        }
        if (!marker && bulk.pivot) marker = frames.get(Group.first_selected);
        const texture = new THREE.DataTexture(data, scaleWidth, bulk.texture.image.height, THREE.RGBAFormat, THREE.FloatType);
        texture.magFilter = texture.minFilter = THREE.NearestFilter;
        texture.needsUpdate = true;
        return {texture, marker, uniform};
    }

    function installScaleDialog(cleanups, stats) {
        if (typeof ModelScaler === 'undefined' || !ModelScaler.dialog || !ModelScaler.scaleElements) return;
        const scaler = ModelScaler, dialog = scaler.dialog;
        const open = scaler.openDialog, change = dialog.onFormChange, confirm = dialog.onConfirm;
        const cancel = dialog.onCancel, hide = dialog.hide;
        const openSource = bulkFunctionSource(open), scaleSource = bulkFunctionSource(scaler.scaleElements);
        const formCall = /^onFormChange\(\)\{([\w$]+)\(\);?\}$/.exec(bulkFunctionSource(change));
        // A foreign cancel handler can own cleanup even when the dialog's
        // model data stayed unchanged. Only elide the stock thin callback.
        if (!formCall || !/^onCancel\(\)\{[\w$]+\(\);?\}$/.test(bulkFunctionSource(cancel)) ||
            typeof scaler.getScaleGroups !== 'function' ||
            !['Undo.initEdit(', '.temp_data.before=', '.temp_data.old_origin=', '.dialog.show()', '.dialog.setFormValues(']
            .every(key => openSource.includes(key)) ||
            !['.temp_data.before', '.inflate', '.temp_data.old_origin', 'Canvas.updateView(']
                .every(key => scaleSource.includes(key)) ||
            !bulkFunctionSource(confirm).startsWith('onConfirm(){' + formCall[1] + '(') ||
            !Object.getOwnPropertyDescriptor(scaler, 'openDialog')?.writable ||
            !['onFormChange', 'onCancel', 'onConfirm'].every(k => Object.getOwnPropertyDescriptor(dialog, k)?.writable) ||
            !Object.isExtensible(dialog)) return;
        const ownHide = Object.getOwnPropertyDescriptor(dialog, 'hide');
        if (ownHide && !ownHide.writable) return;
        const originalScale = scaler.scaleElements;
        let session, nativeSave, opening = false, badge;
        stats.scalePreviews = stats.scaleCommits = stats.scaleCancels = 0;
        stats.scaleMode = 'idle';

        function status(mode, reason) {
            stats.scaleMode = mode;
            stats.scaleFallback = reason || '';
            badge?.remove();
            badge = null;
            if (mode === 'idle' || Dialog.open !== dialog) return;
            const title = dialog.object?.querySelector('.dialog_title');
            if (!title) return;
            badge = document.createElement('span');
            badge.dataset.mcmoScale = mode;
            badge.textContent = mode === 'gpu' ? 'MCMO · GPU 预览' : 'MCMO · 原生';
            badge.title = reason || '拖动只更新预览，应用后写入模型和 UV';
            badge.style.cssText = 'margin-left:12px;font-size:12px;font-weight:normal;color:var(--color-subtle_text)';
            title.append(badge);
        }

        function ready() {
            return state.enabled && state.settings.group_batches && state.settings.bulk_transform &&
                !Transformer.dragging && !Format.integer_size && !Project.EditSession &&
                !(Format.cube_size_limiter && !settings.deactivate_size_limit.value) &&
                !BarItems.mirror_modeling?.value && scaler.scaleElements === originalScale &&
                dialog.onFormChange === preview && dialog.onConfirm === finish && dialog.onCancel === abort &&
                dialog.hide === close && Project === activeProject && Modes.edit;
        }

        function canceledScale(save) {
            // BB 5.1/5.2's native cancel deletes the temporary scale data
            // but can leave Undo.current_save in place. Match that specific
            // shape. Opening the next scale still uses the host's initEdit,
            // never finish or revert another tool's pending transaction.
            const a = save?.aspects;
            return !Dialog.open && !!save?.elements && a?.elements === Project.selected_elements &&
                a.outliner === Format.bone_rig && Array.isArray(a.groups) && Object.keys(a).length === 3 &&
                a.groups.every(g => !g.temp_data?.old_origin) && a.elements.every(c => !c.temp_data?.before);
        }

        function prepare(binding, selected, groups) {
            if (!binding || renderers.size !== 1 || !canRenderBuffers(binding, Canvas.scene, binding.preview.camera)) return;
            // Ctrl+A can still have pending selection notifications or a stale
            // cache after a previous edit. Resolve those before choosing a path.
            if (!binding.cache || binding.cache.rebuild || binding.cache.previewChanged()) {
                prepareRenderView(binding, Canvas.scene, false);
            }
            const cache = binding.cache;
            if (!cache || cache.workspace !== 'edit' || (cache.modeSelection &&
                (selected.length !== cache.records.size || cache.mode === 'wireframe')) ||
                cache.records.size !== Project.elements.length || cache.removed.size ||
                (cache.orderedOnly && selected.length !== cache.records.size)) return;
            cache.scaleRequested = true;
            let prepared;
            try {
                prepareRenderView(binding, Canvas.scene, false);
                const bulk = cache.bulk;
                if (binding.cache !== cache || !binding.usingBuffers || !cache.bulkActive || !bulk ||
                    bulk.uniforms.mcmoOperation.value || bulk.sliderPreview || bulk.ghost.visible ||
                    selected.some(c => !c.selected || !bulk.lookup.has(c) || c.locked ||
                        Object.getPrototypeOf(c) !== Cube.prototype || OutlinerNode.uuids[c.uuid] !== c)) return;
                const packed = buildScaleTexture(cache, bulk, groups);
                if (!packed) return;
                return prepared = {cache, binding, bulk, selected, before: selected.slice(), groups: groups.slice(),
                    revision: cache.nativeCubeRevision,
                    ...packed, translation: new THREE.Matrix4(), delta: new THREE.Vector3(), tmp: new THREE.Vector3()};
            } finally {
                if (!prepared) releaseRequest(cache);
            }
        }

        function releaseRequest(cache) {
            cache.scaleRequested = false;
            if (cache.bulk?.partial || cache.modeSelection) cache.releaseBulk();
        }

        function reset() {
            const s = session;
            if (!s) return;
            session = null;
            const {bulk, cache} = s;
            cancelScaleDraw(s.binding, bulk);
            bulk.uniforms.mcmoMatrices.value = bulk.texture;
            bulk.uniforms.mcmoOperation.value = 0;
            bulk.sliderPreview = false;
            bulk.previewMatrix = null;
            s.texture.dispose();
            releaseRequest(cache);
            previewScheduler?.wake();
            return s;
        }

        function start() {
            const apply = () => open.apply(this, arguments);
            if (this !== scaler || opening || session || !Modes.edit ||
                Project.elements.length < bulkSelectionThreshold) return apply();
            const native = reason => {
                const result = withBulkUndoFaces(apply, stats);
                if (Dialog.open === dialog) {
                    nativeSave = Undo.current_save;
                    status('native', reason);
                }
                return result;
            };
            if (!ready() || (Undo.current_save && !canceledScale(Undo.current_save))) return native(Undo.current_save ? '已有编辑尚未结束' :
                '请检查合批、变换预览、镜像建模和模型尺寸限制');
            if (!Outliner.selected.length) {
                setActivePanel('preview');
                BarItems.select_all.click();
            }
            const selected = Project.selected_elements;
            if (selected !== Outliner.selected || selected.length < bulkSelectionThreshold) {
                return native('需要选中至少 128 个兼容 Cube');
            }
            const binding = renderers.get(Preview.selected?.renderer);
            const groups = scaler.getScaleGroups();
            const s = safe(() => prepare(binding, selected, groups));
            if (!s) return native('当前视口、选区或材质不支持合批预览');
            opening = true;
            session = s;
            try {
                // ModelScaler.openDialog applies scale=1 even on an unchanged
                // model. Keep its snapshots and real dialog, skipping that
                // full geometry, box-UV and selection update.
                withBulkUndoFaces(() => Undo.initEdit({elements: selected, outliner: Format.bone_rig, groups}), stats);
                s.save = Undo.current_save;
                for (const cube of s.before) {
                    cube.temp_data.before = {from: cube.from.slice(), to: cube.to.slice(), origin: cube.origin.slice()};
                }
                for (const group of s.groups) group.temp_data.old_origin = group.origin.slice();
                const v = Format.centered_grid ? 0 : 8;
                const origin = Group.first_selected?.origin || [v, 0, v];
                dialog.show();
                dialog.setFormValues({origin, scale: 1});
                // Restore any culled slots on the opening frame. The first
                // movement must not cause index repacking or a texture upload.
                s.bulk.sliderPreview = true;
                status('gpu');
            } catch (error) {
                if (session === s) abort.call(dialog);
                throw error;
            } finally {
                opening = false;
            }
        }

        function preview(result) {
            if (opening && this === dialog) return;
            const s = session;
            if (!s || this !== dialog) return change.apply(this, arguments);
            const {bulk, cache} = s;
            const {origin, scale, axis} = result || dialog.getFormResult();
            if (Project !== cache.project || Undo.current_save !== s.save || s.selected !== Project.selected_elements ||
                s.selected.length !== s.before.length || cache.nativeCubeRevision !== s.revision) {
                dialog.cancel();
                return;
            }
            if (!ready() || renderers.size !== 1 || renderers.get(Preview.selected?.renderer) !== s.binding ||
                s.binding.cache !== cache || !s.binding.usingBuffers || cache.rebuild || !cache.bulkActive ||
                bulk !== cache.bulk || bulk.invalid || (cache.orderedOnly &&
                    !(s.uniform && axis?.x && axis.y && axis.z && scale > 0)) ||
                !axis || !Number.isFinite(scale) || !Array.isArray(origin) || origin.length !== 3 || !origin.every(Number.isFinite)) {
                if (!sameSelection(s)) return dialog.cancel();
                reset();
                nativeSave = s.save;
                status('native', '视口或模型在预览过程中发生了变化');
                return change.apply(this, arguments);
            }
            const u = bulk.uniforms;
            const d = scale - 1;
            u.mcmoTo.value.set(axis.x ? d : 0, axis.y ? d : 0, axis.z ? d : 0);
            u.mcmoShift.value.fromArray(origin);
            // For a uniform full-model scale even the original view-space
            // vertex can be reused. Only the center and one ratio change.
            const uniform = s.uniform && axis.x && axis.y && axis.z && scale > 0;
            u.mcmoMatrices.value = uniform ? bulk.texture : s.texture;
            u.mcmoOperation.value = uniform ? 8 : 6;
            bulk.sliderPreview = true;
            if (s.marker) {
                const v = s.delta.copy(u.mcmoTo.value).applyMatrix4(s.marker.basis);
                const frame = s.marker.frame;
                s.tmp.copy(u.mcmoShift.value).multiply(u.mcmoTo.value).applyMatrix4(frame);
                v.sub(s.tmp).add(s.tmp.setFromMatrixPosition(frame));
                bulk.previewMatrix = s.translation.makeTranslation(v.x, v.y, v.z);
            }
            if (uniform) u.mcmoShift.value.applyMatrix4(cache.root.matrixWorld);
            stats.scalePreviews++;
            previewScheduler?.wake();
            requestScaleDraw(s.binding, bulk);
        }

        function sameSelection(s) {
            if (Project !== s.cache.project || s.selected !== Project.selected_elements ||
                s.selected.length !== s.before.length || s.before.some((cube, i) =>
                    cube !== s.selected[i] || !cube.temp_data?.before || OutlinerNode.uuids[cube.uuid] !== cube)) return false;
            const groups = scaler.getScaleGroups();
            return s.groups.length === groups.length && s.groups.every((g, i) => groups[i] === g && g.temp_data.old_origin);
        }

        function finish() {
            if (!session) return confirm.apply(this, arguments);
            if (Undo.current_save !== session.save || !sameSelection(session)) return abort.call(dialog);
            const s = reset();
            const apply = () => withBulkUndoFaces(() => confirm.apply(this, arguments), stats);
            const controller = Cube.preview_controller;
            const listeners = controller.events?.update_geometry;
            const result = listeners?.length === 1 && listeners[0] === markCubeDirty ?
                reuseBulkOutlines(s, s.save, controller, apply, stats) : apply();
            stats.scaleCommits++;
            return result;
        }

        function abort() {
            const s = reset();
            if (!s) {
                const result = cancel.apply(this, arguments);
                if (nativeSave && Undo.current_save === nativeSave) Undo.cancelEdit(false);
                return result;
            }
            if (!s.save || Undo.current_save !== s.save) return;
            // GPU preview never touched geometry, UVs or bone poses. Native
            // cancel would rebuild all of them just to restore the same data.
            for (const cube of s.before) delete cube.temp_data?.before;
            for (const group of s.groups) delete group.temp_data?.old_origin;
            Undo.cancelEdit(false);
            stats.scaleCancels++;
        }

        function close() {
            if (this === dialog && session) abort.call(dialog);
            if (this === dialog) {
                nativeSave = null;
                status('idle');
            }
            return hide.apply(this, arguments);
        }

        scaler.openDialog = start;
        dialog.onFormChange = preview;
        dialog.onConfirm = finish;
        dialog.onCancel = abort;
        dialog.hide = close;
        cleanups.unshift(() => {
            if (session && Project === session.cache.project && Dialog.open === dialog) safe(() => dialog.cancel());
            reset();
            status('idle');
            if (scaler.openDialog === start) scaler.openDialog = open;
            if (dialog.onFormChange === preview) dialog.onFormChange = change;
            if (dialog.onConfirm === finish) dialog.onConfirm = confirm;
            if (dialog.onCancel === abort) dialog.onCancel = cancel;
            if (dialog.hide === close) {
                if (ownHide) Object.defineProperty(dialog, 'hide', ownHide);
                else delete dialog.hide;
            }
        });
    }
