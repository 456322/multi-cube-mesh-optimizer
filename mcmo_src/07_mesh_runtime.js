    function makeInvisibleMaterialArray(mesh) {
        const THREE = getTHREE();
        if (!THREE) return null;
        const old = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const count = Math.max(old.length, 1);
        const arr = [];
        for (let i = 0; i < count; i++) {
            const mat = new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0, depthWrite: false });
            mat.userData = mat.userData || {};
            mat.userData.mcmo_owned_material = true;
            arr.push(mat);
        }
        return Array.isArray(mesh.material) ? arr : arr[0];
    }

    function disposeMCMOOwnedMaterial(material) {
        const list = Array.isArray(material) ? material : [material];
        list.forEach(mat => safe(() => {
            if (mat && mat.userData && mat.userData.mcmo_owned_material && typeof mat.dispose === 'function') {
                mat.dispose();
            }
        }));
    }

    function clearCubeHighlightResidue(cube) {
        if (!cube || !cube.mesh) return;
        safe(() => {
            const geo = cube.mesh.geometry;
            const highlight = geo && geo.attributes && geo.attributes.highlight;
            if (highlight && highlight.array) {
                highlight.array.fill(0);
                highlight.needsUpdate = true;
            }
            if (cube.mesh.grid_box) {
                cube.mesh.remove(cube.mesh.grid_box);
                if (cube.mesh.grid_box.geometry) cube.mesh.grid_box.geometry.dispose();
                cube.mesh.grid_box = null;
            }
        });
    }

    function hideCube(cube) {
        if (!cube || !cube.mesh) return;
        unmaskCubeInProxy(cube);
        const mode = state.settings.hide_mode;
        const rs = ensureRenderState(cube, mode);
        if (!rs) return;
        clearCubeHighlightResidue(cube);

        if (mode === 'detach') {
            forceDetachCube(cube);
        } else if (mode === 'empty_geometry') {
            // 保留原 geometry attributes，避免 Blockbench updateHighlight 读取 attribute.array 时报错；
            // 同时把 drawRange 设为 0、禁用显示/raycast。如果开启 detach_empty_geometry_meshes，
            // 还会从 scene graph 移除，避免大量 invisible Object3D 在相机移动时被遍历。
            protectDetachedMesh(cube.mesh);
            if (cube.mesh.geometry && cube.mesh.geometry.setDrawRange) {
                cube.mesh.geometry.setDrawRange(0, 0);
            }
            cube.mesh.visible = false;
            if (state.settings.detach_empty_geometry_meshes) {
                forceDetachCube(cube);
            }
        } else if (mode === 'material') {
            disposeMCMOOwnedMaterial(cube.mesh.material);
            cube.mesh.material = makeInvisibleMaterialArray(cube.mesh);
            cube.mesh.visible = true;
        } else {
            cube.mesh.visible = false;
        }
        state.hidden_cubes.add(cube);
        mcmo_restored_cubes.delete(cube);
    }

    function hideCubes(cubes) {
        cubes.forEach(hideCube);
        updateView();
    }

    function restoreCube(cube, options) {
        if (!cube) return;
        const rs = render_state_map.get(cube);
        if (!rs) return;

        const mesh = cube.mesh || rs.mesh;
        if (mesh) {
            if (rs.raycast) mesh.raycast = rs.raycast;
            if (mesh.userData) {
                delete mesh.userData.mcmo_original_cube_detached;
                delete mesh.userData.ignore_raycast;
                delete mesh.userData.no_raycast;
            }
            if (rs.geometry && mesh.geometry !== rs.geometry) mesh.geometry = rs.geometry;
            if (rs.drawRange && mesh.geometry && mesh.geometry.setDrawRange) {
                mesh.geometry.setDrawRange(rs.drawRange.start, rs.drawRange.count);
            }
            disposeMCMOOwnedMaterial(mesh.material);
            mesh.material = rs.material;
            mesh.visible = !isCubeEffectivelyVisible(cube) ? false : rs.visible;
            if ((rs.hide_mode === 'detach' || rs.hide_mode === 'empty_geometry') && rs.parent && mesh.parent !== rs.parent) {
                // 尽量恢复到原 parent；index 精确插回意义不大，Blockbench 后续刷新会重排
                rs.parent.add(mesh);
            }
        }
        state.hidden_cubes.delete(cube);
        if (state.enabled) mcmo_restored_cubes.add(cube);
        render_state_map.delete(cube);
        if (!options || !options.skipProxyMask) maskCubeInProxy(cube);
    }

    function restoreAllCubes() {
        disposeSelectionPreviewMesh();
        clearAllProxyCubeMasks();
        const cubes = new Set(Array.from(state.hidden_cubes || []));
        safe(() => {
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
                Cube.all.forEach(cube => {
                    if (cube && cube.mesh && render_state_map.has(cube)) cubes.add(cube);
                });
            }
        });
        Array.from(cubes).forEach(cube => restoreCube(cube, { skipProxyMask: true }));
        state.hidden_cubes.clear();
        mcmo_restored_cubes.clear();
        updateView();
    }

    function disposeSelectionPreviewMesh() {
        if (selection_preview_mesh) {
            safe(() => {
                if (selection_preview_mesh.parent) selection_preview_mesh.parent.remove(selection_preview_mesh);
                if (selection_preview_mesh.geometry && selection_preview_mesh.geometry.dispose) selection_preview_mesh.geometry.dispose();
                disposeMCMOOwnedMaterial(selection_preview_mesh.material);
                if (selection_preview_mesh.userData && selection_preview_mesh.userData.mcmo_edge) {
                    const edge = selection_preview_mesh.userData.mcmo_edge;
                    if (edge.parent) edge.parent.remove(edge);
                    if (edge.geometry && edge.geometry.dispose) edge.geometry.dispose();
                    if (edge.material && edge.material.dispose) edge.material.dispose();
                }
                // material 引用来自 Blockbench/cube.mesh，不由插件释放
            });
        }
        selection_preview_mesh = null;
        selection_preview_cubes.clear();
    }

    function setSelectionPreviewVisible(visible) {
        if (selection_preview_mesh) selection_preview_mesh.visible = !!visible;
    }

    function isSelectionPreviewVisualLayerActive() {
        return !!(selection_preview_mesh && selection_preview_mesh.userData && selection_preview_mesh.userData.mcmo_selection_preview);
    }

    function disposeAnimationSelectionHelper() {
        if (!mcmo_animation_selection_helper) {
            mcmo_animation_selection_target = null;
            mcmo_animation_selection_signature = '';
            return;
        }
        safe(() => {
            const helper = mcmo_animation_selection_helper;
            [helper.lines, helper.fill, helper.box].forEach(obj => {
                if (!obj) return;
                if (obj.parent) obj.parent.remove(obj);
                if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
                if (obj.material && obj.material.userData && obj.material.userData.mcmo_owned_material && typeof obj.material.dispose === 'function') obj.material.dispose();
            });
        });
        mcmo_animation_selection_helper = null;
        mcmo_animation_selection_target = null;
        mcmo_animation_selection_signature = '';
    }

    function getAnimationSelectionTarget() {
        return safe(() => {
            if (!shouldUseAnimationProxyMode()) return null;
            if (typeof Group !== 'undefined' && Group.first_selected) return Group.first_selected;
            if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                return Outliner.selected.find(node => node && node.constructor && node.constructor.animator) || null;
            }
            return null;
        }, null);
    }

    function getAnimationTargetCubes(target) {
        if (!target) return [];
        if ((typeof Cube !== 'undefined' && target instanceof Cube) || target.type === 'cube') return [target];
        const cubes = [];
        const walk = children => {
            (children || []).forEach(child => {
                if (!child) return;
                if ((typeof Cube !== 'undefined' && child instanceof Cube) || child.type === 'cube') cubes.push(child);
                else if (child.children) walk(child.children);
            });
        };
        if (target.children) walk(target.children);
        return cubes;
    }

    function getAnimationSelectionSignature(target, cubes, includeCubeMatrices) {
        const mesh = target && target.mesh;
        const parts = [
            target && (target.uuid || target.name || target.type) || '',
            cubes.length
        ];
        const timelineTime = safe(() => typeof Timeline !== 'undefined' && Timeline ? Timeline.time : null, null);
        if (timelineTime !== null && timelineTime !== undefined) parts.push('t:' + qn(Number(timelineTime) || 0));
        const animationId = safe(() => typeof Animation !== 'undefined' && Animation.selected && (Animation.selected.uuid || Animation.selected.name), '');
        if (animationId) parts.push('a:' + animationId);
        if (mesh) {
            safe(() => mesh.updateMatrixWorld && mesh.updateMatrixWorld(true));
            const elements = mesh.matrixWorld && mesh.matrixWorld.elements;
            if (elements && elements.length) {
                parts.push(Array.from(elements).map(qn).join(','));
            } else {
                const p = mesh.position, r = mesh.rotation, s = mesh.scale;
                parts.push(
                    p && [p.x, p.y, p.z].map(qn).join(',') || '',
                    r && [r.x, r.y, r.z].map(qn).join(',') || '',
                    s && [s.x, s.y, s.z].map(qn).join(',') || ''
                );
            }
        }
        if (includeCubeMatrices) cubes.forEach(cube => safe(() => {
            const cubeMesh = cube && cube.mesh;
            if (!cubeMesh) return;
            const matrixWorld = updateCubeMeshWorldMatrix(cube);
            const elements = matrixWorld && matrixWorld.elements;
            parts.push(cube.uuid || cube.name || '');
            if (elements && elements.length) {
                parts.push(Array.from(elements).map(qn).join(','));
            } else {
                const p = cubeMesh.position, r = cubeMesh.rotation, s = cubeMesh.scale;
                parts.push(
                    p && [p.x, p.y, p.z].map(qn).join(',') || '',
                    r && [r.x, r.y, r.z].map(qn).join(',') || '',
                    s && [s.x, s.y, s.z].map(qn).join(',') || ''
                );
            }
        }));
        return parts.join('|');
    }

    function ensureAnimationSelectionHelper() {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!THREE || !scene) return null;
        if (mcmo_animation_selection_helper) return mcmo_animation_selection_helper;

        const geo = new THREE.BufferGeometry();
        const mat = new THREE.LineBasicMaterial({
            color: 0x4aa3ff,
            transparent: true,
            opacity: 0.72,
            linewidth: 1,
            depthWrite: false,
            depthTest: true
        });
        mat.userData = mat.userData || {};
        mat.userData.mcmo_owned_material = true;
        const lines = new THREE.LineSegments(geo, mat);
        lines.name = 'MCMO Animation Cube Selection Outline';
        lines.frustumCulled = false;
        lines.renderOrder = 999;
        lines.raycast = function() {};
        lines.userData.ignore_raycast = true;
        lines.userData.no_raycast = true;
        makeProxyMeshNonInteractive(lines);

        scene.add(lines);
        mcmo_animation_selection_helper = { lines };
        return mcmo_animation_selection_helper;
    }

    function appendAnimationCubeOutlineFromBox(box, matrixWorld, positions) {
        const THREE = getTHREE();
        if (!THREE || !box || !matrixWorld) return false;
        const min = box.min, max = box.max;
        const points = [
            new THREE.Vector3(min.x, min.y, min.z),
            new THREE.Vector3(max.x, min.y, min.z),
            new THREE.Vector3(max.x, max.y, min.z),
            new THREE.Vector3(min.x, max.y, min.z),
            new THREE.Vector3(min.x, min.y, max.z),
            new THREE.Vector3(max.x, min.y, max.z),
            new THREE.Vector3(max.x, max.y, max.z),
            new THREE.Vector3(min.x, max.y, max.z)
        ];
        points.forEach(point => point.applyMatrix4(matrixWorld));
        const edges = [
            [0, 1], [1, 2], [2, 3], [3, 0],
            [4, 5], [5, 6], [6, 7], [7, 4],
            [0, 4], [1, 5], [2, 6], [3, 7]
        ];
        edges.forEach(edge => {
            const a = points[edge[0]];
            const b = points[edge[1]];
            positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        });
        return true;
    }

    function syncAnimationSelectionHelper(force) {
        if (!shouldUseAnimationProxyMode()) {
            disposeAnimationSelectionHelper();
            return;
        }
        const THREE = getTHREE();
        if (!THREE) return;
        const target = getAnimationSelectionTarget();
        if (!target) {
            disposeAnimationSelectionHelper();
            return;
        }
        const cubes = getAnimationTargetCubes(target).filter(cube => cube && cube.mesh && cube.mesh.geometry && isCubeEffectivelyVisible(cube));
        if (!cubes.length) {
            disposeAnimationSelectionHelper();
            return;
        }
        const signature = getAnimationSelectionSignature(target, cubes, !!force);
        if (!force && mcmo_animation_selection_target === target && mcmo_animation_selection_signature === signature) return;

        const positions = [];
        let valid = false;
        cubes.forEach(cube => safe(() => {
            const mesh = cube.mesh;
            const geometry = mesh && mesh.geometry;
            if (!geometry) return;
            if (!geometry.boundingBox && geometry.computeBoundingBox) geometry.computeBoundingBox();
            if (!geometry.boundingBox) return;
            updateCubeMeshWorldMatrix(cube);
            if (appendAnimationCubeOutlineFromBox(geometry.boundingBox, mesh.matrixWorld, positions)) valid = true;
        }));
        if (!valid || !positions.length) {
            disposeAnimationSelectionHelper();
            return;
        }

        const helper = ensureAnimationSelectionHelper();
        if (!helper) return;
        const oldGeometry = helper.lines.geometry;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.computeBoundingSphere();
        helper.lines.geometry = geo;
        if (oldGeometry && oldGeometry.dispose) oldGeometry.dispose();
        helper.lines.visible = true;
        if (helper.lines.updateMatrixWorld) helper.lines.updateMatrixWorld(true);
        mcmo_animation_selection_target = target;
        mcmo_animation_selection_signature = signature;
    }

    function addAnimationOnionSkinTargetCubes(target, out) {
        if (!target || !out) return;
        getAnimationTargetCubes(target).forEach(cube => {
            if (cube && cube.mesh) out.add(cube);
        });
    }

    function getAnimationOnionSkinTargetCubes() {
        const result = new Set();
        safe(() => {
            if (typeof Group !== 'undefined' && Array.isArray(Group.multi_selected)) {
                Group.multi_selected.forEach(group => addAnimationOnionSkinTargetCubes(group, result));
            }
            if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                Outliner.selected.forEach(node => {
                    if (!node) return;
                    if (node.constructor && node.constructor.animator) addAnimationOnionSkinTargetCubes(node, result);
                    else if ((typeof Cube !== 'undefined' && node instanceof Cube) || node.type === 'cube') result.add(node);
                });
            }
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) {
                Cube.selected.forEach(cube => { if (cube && cube.mesh) result.add(cube); });
            }
            const selectedAnimator = typeof Timeline !== 'undefined' && Timeline && Timeline.selected_animator;
            if (selectedAnimator) {
                const node = (typeof selectedAnimator.getGroup === 'function' && selectedAnimator.getGroup())
                    || (typeof selectedAnimator.getElement === 'function' && selectedAnimator.getElement())
                    || selectedAnimator.group
                    || selectedAnimator.element
                    || null;
                addAnimationOnionSkinTargetCubes(node, result);
            }
            if (typeof Animation !== 'undefined' && Animation.selected && Animation.selected.animators) {
                Object.keys(Animation.selected.animators).forEach(key => {
                    const animator = Animation.selected.animators[key];
                    if (!animator || !animator.selected) return;
                    const node = (typeof animator.getGroup === 'function' && animator.getGroup())
                        || (typeof animator.getElement === 'function' && animator.getElement())
                        || animator.group
                        || animator.element
                        || null;
                    addAnimationOnionSkinTargetCubes(node, result);
                });
            }
        });
        if (result.size) {
            return Array.from(result).filter(cube => cube && cube.mesh && isCubeEffectivelyVisible(cube));
        }
        const target = getAnimationSelectionTarget();
        const cubes = target ? getAnimationTargetCubes(target) : [];
        if (cubes.length) return cubes.filter(cube => cube && cube.mesh && isCubeEffectivelyVisible(cube));
        return safe(() => {
            if (typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return [];
            return Cube.all.filter(cube => cube && cube.mesh && cube.selected && isCubeEffectivelyVisible(cube));
        }, []);
    }

    function isAnimationOnionSkinSelective() {
        return !!safe(() => {
            const item = typeof BarItems !== 'undefined' && BarItems.animation_onion_skin;
            const options = item && item.tool_config && item.tool_config.options;
            return options && options.selective;
        }, false);
    }

    function isAnimationOnionSkinEnabled() {
        return !!safe(() => {
            const item = typeof BarItems !== 'undefined' && BarItems.animation_onion_skin;
            return item && item.value;
        }, false);
    }

    function beginAnimationOnionSkinNativeOutlineSync() {
        if (!shouldUseAnimationProxyMode()) return false;
        if (!isAnimationOnionSkinEnabled()) return false;
        animation_onion_skin_depth++;
        if (animation_onion_skin_depth > 1) return true;

        const selective = isAnimationOnionSkinSelective();
        const targetCubes = new Set(getAnimationOnionSkinTargetCubes());
        animation_onion_skin_mesh_stash = [];
        animation_onion_skin_selection_stash = [];

        safe(() => {
            if (selective) {
                collectCubes().forEach(cube => {
                    if (!cube || !cube.mesh || !isCubeEffectivelyVisible(cube)) return;
                    animation_onion_skin_selection_stash.push({ cube, selected: !!cube.selected });
                    cube.selected = targetCubes.has(cube);
                });
            }

            const source = selective
                ? Array.from(targetCubes)
                : (state.hidden_cubes && state.hidden_cubes.size ? Array.from(state.hidden_cubes) : collectCubes());
            source.forEach(cube => {
                if (!cube || !cube.mesh || !isCubeEffectivelyVisible(cube)) return;
                const rs = render_state_map.get(cube);
                if (!rs || !rs.parent) return;
                const mesh = cube.mesh;
                animation_onion_skin_mesh_stash.push({
                    cube,
                    mesh,
                    parent: mesh.parent || null,
                    visible: mesh.visible,
                    geometry: mesh.geometry,
                    material: mesh.material,
                    raycast: mesh.raycast,
                    outlineVisible: mesh.outline ? mesh.outline.visible : undefined,
                    userData: mesh.userData ? {
                        mcmo_original_cube_detached: mesh.userData.mcmo_original_cube_detached,
                        ignore_raycast: mesh.userData.ignore_raycast,
                        no_raycast: mesh.userData.no_raycast
                    } : null
                });
                if (rs.geometry && mesh.geometry !== rs.geometry) mesh.geometry = rs.geometry;
                if (rs.drawRange && mesh.geometry && mesh.geometry.setDrawRange) {
                    mesh.geometry.setDrawRange(rs.drawRange.start, rs.drawRange.count);
                }
                if (mesh.material !== rs.material) mesh.material = rs.material;
                mesh.visible = true;
                if (mesh.userData) {
                    delete mesh.userData.mcmo_original_cube_detached;
                    delete mesh.userData.ignore_raycast;
                    delete mesh.userData.no_raycast;
                }
                if (mesh.parent !== rs.parent && rs.parent.add) rs.parent.add(mesh);
                updateCubeMeshWorldMatrix(cube);
                if (mesh.outline) {
                    mesh.outline.visible = true;
                    if (mesh.outline.updateMatrixWorld) mesh.outline.updateMatrixWorld(true);
                }
            });
        });
        return true;
    }

    function endAnimationOnionSkinNativeOutlineSync() {
        if (!animation_onion_skin_depth) return;
        animation_onion_skin_depth--;
        if (animation_onion_skin_depth > 0) return;

        const meshStash = animation_onion_skin_mesh_stash || [];
        const selectionStash = animation_onion_skin_selection_stash || [];
        animation_onion_skin_mesh_stash = null;
        animation_onion_skin_selection_stash = null;

        selectionStash.forEach(item => safe(() => {
            if (item && item.cube) item.cube.selected = item.selected;
        }));

        meshStash.forEach(item => safe(() => {
            if (!item || !item.cube || !item.mesh) return;
            const cube = item.cube;
            const mesh = item.mesh;
            const rs = render_state_map.get(cube);
            if (rs && rs.geometry && mesh.geometry !== rs.geometry) mesh.geometry = rs.geometry;
            if (rs && rs.drawRange && mesh.geometry && mesh.geometry.setDrawRange) {
                mesh.geometry.setDrawRange(rs.drawRange.start, rs.drawRange.count);
            }
            if (rs && mesh.material !== rs.material) mesh.material = rs.material;
            mesh.raycast = item.raycast;
            if (mesh.userData && item.userData) {
                ['mcmo_original_cube_detached', 'ignore_raycast', 'no_raycast'].forEach(key => {
                    if (item.userData[key] === undefined) delete mesh.userData[key];
                    else mesh.userData[key] = item.userData[key];
                });
            }
            if (mesh.outline && item.outlineVisible !== undefined) mesh.outline.visible = item.outlineVisible;
            const hidden = state.hidden_cubes && state.hidden_cubes.has(cube);
            const restored = mcmo_restored_cubes && mcmo_restored_cubes.has(cube);
            if (hidden && !restored) {
                hideCube(cube);
            } else {
                mesh.visible = item.visible;
                if (item.parent && mesh.parent !== item.parent && item.parent.add) item.parent.add(mesh);
            }
        }));
    }

    function scheduleAnimationProxyVisualSync(force) {
        if (!shouldUseAnimationProxyMode()) return;
        if (animation_onion_skin_depth) return;
        if (animation_sync_raf) {
            if (force) animation_sync_raf.mcmo_force = true;
            return;
        }
        const task = { mcmo_force: !!force };
        animation_sync_raf = task;
        task.id = requestAnimationFrame(() => {
            const run = animation_sync_raf;
            animation_sync_raf = null;
            if (!shouldUseAnimationProxyMode() || animation_onion_skin_depth) return;
            syncAnimationSelectionHelper(!!(run && run.mcmo_force));
            scheduleViewUpdate();
        });
    }

    function installAnimationSyncPatch() {
        if (animation_sync_patch) return;
        if (typeof Animator === 'undefined' || !Animator) return;
        const patch = {};
        if (typeof Animator.preview === 'function') {
            patch.previewOriginal = Animator.preview;
            Animator.preview = function() {
                const result = patch.previewOriginal.apply(this, arguments);
                scheduleAnimationProxyVisualSync(true);
                return result;
            };
        }
        if (typeof Animator.showDefaultPose === 'function') {
            patch.showDefaultPoseOriginal = Animator.showDefaultPose;
            Animator.showDefaultPose = function() {
                const result = patch.showDefaultPoseOriginal.apply(this, arguments);
                scheduleAnimationProxyVisualSync(false);
                return result;
            };
        }
        if (typeof Animator.updateOnionSkin === 'function') {
            patch.updateOnionSkinOriginal = Animator.updateOnionSkin;
            Animator.updateOnionSkin = function() {
                const useNativeOutlineSync = beginAnimationOnionSkinNativeOutlineSync();
                try {
                    return patch.updateOnionSkinOriginal.apply(this, arguments);
                } finally {
                    if (useNativeOutlineSync) endAnimationOnionSkinNativeOutlineSync();
                    scheduleAnimationProxyVisualSync(true);
                }
            };
        }
        if (!patch.previewOriginal && !patch.showDefaultPoseOriginal && !patch.updateOnionSkinOriginal) return;
        animation_sync_patch = patch;
    }

    function uninstallAnimationSyncPatch() {
        if (!animation_sync_patch) return;
        const patch = animation_sync_patch;
        if (animation_onion_skin_depth) {
            safe(() => {
                animation_onion_skin_depth = 1;
                endAnimationOnionSkinNativeOutlineSync();
            });
        }
        safe(() => {
            if (typeof Animator !== 'undefined' && Animator) {
                if (patch.previewOriginal) Animator.preview = patch.previewOriginal;
                if (patch.showDefaultPoseOriginal) Animator.showDefaultPose = patch.showDefaultPoseOriginal;
                if (patch.updateOnionSkinOriginal) Animator.updateOnionSkin = patch.updateOnionSkinOriginal;
            }
        });
        animation_sync_patch = null;
        if (animation_sync_raf) {
            cancelAnimationFrame(animation_sync_raf.id);
            animation_sync_raf = null;
        }
        animation_onion_skin_depth = 0;
        animation_onion_skin_mesh_stash = null;
        animation_onion_skin_selection_stash = null;
    }

    function getSelectionPreviewMaterialIndex(material, materials, materialIndexByKey) {
        const key = getMaterialKey(material);
        if (materialIndexByKey.has(key)) return materialIndexByKey.get(key);
        const idx = materials.length;
        materials.push(material);
        materialIndexByKey.set(key, idx);
        return idx;
    }

    function appendSelectionPreviewTriangle(source, ia, ib, ic, matrixWorld, normalMatrix, bucket) {
        appendVertex(source, ia, matrixWorld, normalMatrix, bucket);
        appendVertex(source, ib, matrixWorld, normalMatrix, bucket);
        appendVertex(source, ic, matrixWorld, normalMatrix, bucket);
    }

    function buildSelectionPreviewBoxMesh(cubes) {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!THREE || !scene || !cubes || !cubes.length) return null;
        const box = new THREE.Box3();
        let valid = false;
        cubes.forEach(cube => safe(() => {
            if (!cube || !cube.mesh || !cube.mesh.geometry) return;
            updateCubeMeshWorldMatrix(cube);
            const geo = cube.mesh.geometry;
            if (!geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
            if (!geo.boundingBox) return;
            box.union(geo.boundingBox.clone().applyMatrix4(cube.mesh.matrixWorld));
            valid = true;
        }));
        if (!valid || (box.isEmpty && box.isEmpty())) return null;
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const geo = new THREE.BoxGeometry(Math.max(0.001, size.x), Math.max(0.001, size.y), Math.max(0.001, size.z));
        const mat = new THREE.MeshBasicMaterial({ color: 0x33ff66, transparent: true, opacity: 0.22, depthWrite: false });
        mat.userData = mat.userData || {};
        mat.userData.mcmo_owned_material = true;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'MCMO Selection Preview Box';
        mesh.position.copy(center);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        makeProxyMeshNonInteractive(mesh);
        scene.add(mesh);
        return mesh;
    }

    function buildSelectionPreviewMesh(cubes) {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!THREE || !scene || !cubes || !cubes.length) return null;
        cubes = cubes.filter(c => c && c.mesh && c.mesh.geometry);
        if (!cubes.length) return null;
        // 超过上限时不再退化为 Box。Box 会让用户误以为选中 Cube 丢失了贴图/形状。
        // 直接返回 null，让调用方保留真实 Cube 可见，宁可稍慢也不显示错误外观。
        if (cubes.length > SELECTION_PREVIEW_LIMIT) return null;

        const materials = [];
        const materialIndexByKey = new Map();
        const buckets = [];
        const normalMatrix = new THREE.Matrix3();

        cubes.forEach(cube => safe(() => {
            const mesh = cube.mesh;
            const geometry = mesh && mesh.geometry;
            if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
            const materialSource = getDisplayMaterialForCube(cube) || getOriginalMaterial(cube) || mesh.material;
            const sourceMaterials = Array.isArray(materialSource) ? materialSource : [materialSource];
            if (!sourceMaterials.length || !sourceMaterials[0]) return;
            updateCubeMeshWorldMatrix(cube);
            normalMatrix.getNormalMatrix(mesh.matrixWorld);
            const index = geometry.index;
            const groups = geometry.groups && geometry.groups.length
                ? geometry.groups
                : [{ start: 0, count: index ? index.count : geometry.attributes.position.count, materialIndex: 0 }];

            groups.forEach(group => {
                const material = sourceMaterials[group.materialIndex || 0] || sourceMaterials[0];
                if (!material) return;
                const mi = getSelectionPreviewMaterialIndex(material, materials, materialIndexByKey);
                if (!buckets[mi]) buckets[mi] = { positions: [], normals: [], uvs: [], colors: [] };
                const bucket = buckets[mi];
                const start = group.start || 0;
                const count = group.count || 0;
                const end = start + count;
                for (let i = start; i + 2 < end; i += 3) {
                    const ia = index ? index.getX(i) : i;
                    const ib = index ? index.getX(i + 1) : i + 1;
                    const ic = index ? index.getX(i + 2) : i + 2;
                    appendSelectionPreviewTriangle(geometry, ia, ib, ic, mesh.matrixWorld, normalMatrix, bucket);
                }
            });
        }));

        const positions = [], normals = [], uvs = [], colors = [];
        const geo = new THREE.BufferGeometry();
        buckets.forEach((bucket, materialIndex) => {
            if (!bucket || !bucket.positions.length) return;
            const start = positions.length / 3;
            positions.push(...bucket.positions);
            if (bucket.normals.length === bucket.positions.length) normals.push(...bucket.normals);
            if (bucket.uvs.length === bucket.positions.length / 3 * 2) uvs.push(...bucket.uvs);
            if (bucket.colors.length === bucket.positions.length) colors.push(...bucket.colors);
            geo.addGroup(start, bucket.positions.length / 3, materialIndex);
        });
        if (!positions.length) {
            geo.dispose && geo.dispose();
            return null;
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        if (normals.length === positions.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        else geo.computeVertexNormals();
        if (uvs.length === positions.length / 3 * 2) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        if (colors.length === positions.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.computeBoundingBox();
        geo.computeBoundingSphere();

        const mesh = new THREE.Mesh(geo, materials.length === 1 ? materials[0] : materials);
        mesh.name = 'MCMO Selection Preview Mesh';
        mesh.frustumCulled = !!state.settings.frustum_culled;
        // selection preview 在当前架构里只承担“视觉连续层”，不是元素语义层。
        // 它可以在实验性 fast-move 路径下被临时移动，但默认不参与选择、编辑、拾取真值。
        mesh.matrixAutoUpdate = true;
        mesh.updateMatrix();
        makeProxyMeshNonInteractive(mesh);
        mesh.userData.mcmo_selection_preview = true;
        scene.add(mesh);
        return mesh;
    }

    function rebuildSelectionPreviewForCubes(cubes) {
        if (!state.enabled) return;
        const nextSet = new Set((cubes || []).filter(c => c && c.mesh));
        const previous = Array.from(selection_preview_cubes || []);
        disposeSelectionPreviewMesh();
        cubes = Array.from(nextSet);
        previous.forEach(cube => {
            if (!cube || nextSet.has(cube) || state.hidden_cubes.has(cube)) return;
            if (render_state_map.has(cube)) hideCube(cube);
        });
        if (!cubes.length) return;
        const mesh = buildSelectionPreviewMesh(cubes);
        if (!mesh) {
            // 构建失败或超过阈值时绝不能隐藏真实 Cube，否则会出现“选中的 Cube 不可见”。
            selection_preview_cubes.clear();
            cubes.forEach(cube => safe(() => {
                if (!cube || !cube.mesh || state.hidden_cubes.has(cube)) return;
                cube.mesh.visible = true;
            }));
            return;
        }
        cubes.forEach(c => selection_preview_cubes.add(c));
        selection_preview_mesh = mesh;
        cubes.forEach(cube => safe(() => { if (cube && cube.mesh) cube.mesh.visible = false; }));
    }

    function rebuildSelectionPreviewForCurrentSelection() {
        if (!state.enabled) return;
        if (!state.settings.fast_move_proxy_enabled) {
            // 兼容优先：默认不在普通选择路径上维护 selection preview。
            // 真实恢复的 Cube 直接交给 Blockbench 原生显示与编辑，避免再次引入“代理看起来像真值”的耦合。
            disposeSelectionPreviewMesh();
            return;
        }
        const cubes = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
        if (!cubes.length) {
            const previous = Array.from(selection_preview_cubes || []);
            disposeSelectionPreviewMesh();
            previous.forEach(cube => {
                if (!cube || state.hidden_cubes.has(cube)) return;
                if (render_state_map.has(cube)) hideCube(cube);
            });
            return;
        }
        rebuildSelectionPreviewForCubes(cubes);
        markChunksForCubes(cubes);
        rebuildDirtyChunkMeshesPreserveRestored(cubes, true, { keepPickIndex: true });
    }

    function disposeOptimizedMeshes() {
        disposeAnimationSelectionHelper();
        disposeSelectionPreviewMesh();
        clearAllProxyCubeMasks();
        disposeMCMOVertexSnapPoints();
        state.optimized_meshes.forEach(mesh => {
            safe(() => {
                if (mesh.parent) mesh.parent.remove(mesh);
                if (mesh.userData && mesh.userData.mcmo_box) {
                    const box = mesh.userData.mcmo_box;
                    if (box.parent) box.parent.remove(box);
                    if (box.geometry) box.geometry.dispose();
                    if (box.material) box.material.dispose();
                    delete mesh.userData.mcmo_box;
                }
                if (mesh.geometry) mesh.geometry.dispose();
                // material 是原 Blockbench 材质引用，不 dispose
            });
        });
        state.optimized_meshes = [];
        state.chunks.forEach(chunk => chunk.meshes = []);
        updateView();
    }

    function rememberProxyCubeRange(bucket, cube, startVertex, endVertex) {
        if (!bucket || !cube || endVertex <= startVertex) return;
        if (!bucket.cubeRanges) bucket.cubeRanges = new Map();
        if (!bucket.cubeRanges.has(cube)) bucket.cubeRanges.set(cube, []);
        bucket.cubeRanges.get(cube).push({ start: startVertex, end: endVertex });
    }

    function attachProxyCubeRanges(mesh, bucket) {
        if (!mesh || !bucket || !bucket.cubeRanges || !bucket.cubeRanges.size) return;
        mesh.userData.mcmo_cube_vertex_ranges = bucket.cubeRanges;
    }

    function getProxyMeshesForCube(cube) {
        if (!cube || !state.chunks || !state.chunks.size) return [];
        const chunk = state.chunks.get(getChunkId(cube));
        if (!chunk || !Array.isArray(chunk.meshes)) return [];
        return chunk.meshes.filter(mesh => {
            const ranges = mesh && mesh.userData && mesh.userData.mcmo_cube_vertex_ranges;
            return !!(ranges && ranges.has && ranges.has(cube));
        });
    }

    function maskCubeInProxy(cube) {
        if (!state.enabled || !state.settings.mask_restored_proxy_cubes || !cube) return false;
        let changed = false;
        getProxyMeshesForCube(cube).forEach(mesh => safe(() => {
            const geometry = mesh && mesh.geometry;
            const position = geometry && geometry.attributes && geometry.attributes.position;
            const ranges = mesh && mesh.userData && mesh.userData.mcmo_cube_vertex_ranges && mesh.userData.mcmo_cube_vertex_ranges.get(cube);
            if (!position || !position.array || !ranges || !ranges.length) return;
            if (!mesh.userData.mcmo_masked_cube_positions) mesh.userData.mcmo_masked_cube_positions = new Map();
            const masked = mesh.userData.mcmo_masked_cube_positions;
            if (masked.has(cube)) return;
            const saved = [];
            ranges.forEach(range => {
                const start = Math.max(0, range.start | 0);
                const end = Math.min(position.count, range.end | 0);
                if (end <= start) return;
                const offset = start * 3;
                const length = (end - start) * 3;
                const original = position.array.slice(offset, offset + length);
                saved.push({ start, end, original });
                const x = original.length >= 3 ? original[0] : 0;
                const y = original.length >= 3 ? original[1] : 0;
                const z = original.length >= 3 ? original[2] : 0;
                for (let i = offset; i < offset + length; i += 3) {
                    position.array[i] = x;
                    position.array[i + 1] = y;
                    position.array[i + 2] = z;
                }
            });
            if (!saved.length) return;
            masked.set(cube, saved);
            position.needsUpdate = true;
            changed = true;
        }));
        return changed;
    }

    function unmaskCubeInProxy(cube) {
        if (!cube) return false;
        let changed = false;
        getProxyMeshesForCube(cube).forEach(mesh => safe(() => {
            const geometry = mesh && mesh.geometry;
            const position = geometry && geometry.attributes && geometry.attributes.position;
            const masked = mesh && mesh.userData && mesh.userData.mcmo_masked_cube_positions;
            const saved = masked && masked.get && masked.get(cube);
            if (!position || !position.array || !saved) return;
            saved.forEach(range => {
                const start = Math.max(0, range.start | 0);
                const offset = start * 3;
                if (!range.original || offset >= position.array.length) return;
                position.array.set(range.original, offset);
            });
            masked.delete(cube);
            position.needsUpdate = true;
            changed = true;
        }));
        return changed;
    }

    function clearAllProxyCubeMasks() {
        (state.optimized_meshes || []).forEach(mesh => safe(() => {
            const geometry = mesh && mesh.geometry;
            const position = geometry && geometry.attributes && geometry.attributes.position;
            const masked = mesh && mesh.userData && mesh.userData.mcmo_masked_cube_positions;
            if (!position || !position.array || !masked || !masked.size) return;
            masked.forEach(saved => {
                (saved || []).forEach(range => {
                    const start = Math.max(0, range.start | 0);
                    const offset = start * 3;
                    if (!range.original || offset >= position.array.length) return;
                    position.array.set(range.original, offset);
                });
            });
            masked.clear();
            position.needsUpdate = true;
        }));
    }

    function appendVertex(source, vertexIndex, matrixWorld, normalMatrix, bucket) {
        const THREE = getTHREE();
        const pos = source.attributes.position;
        const normal = source.attributes.normal;
        const uv = source.attributes.uv;
        const color = source.attributes.color;

        const v = new THREE.Vector3(pos.getX(vertexIndex), pos.getY(vertexIndex), pos.getZ(vertexIndex));
        v.applyMatrix4(matrixWorld);
        bucket.positions.push(v.x, v.y, v.z);

        if (normal) {
            const n = new THREE.Vector3(normal.getX(vertexIndex), normal.getY(vertexIndex), normal.getZ(vertexIndex));
            n.applyMatrix3(normalMatrix).normalize();
            bucket.normals.push(n.x, n.y, n.z);
        }
        if (uv) bucket.uvs.push(uv.getX(vertexIndex), uv.getY(vertexIndex));
        // Blockbench may write transient selection/highlight colors into the live geometry.
        // Proxy meshes should not bake those UI colors as model data.
    }

    function appendGeometryGroup(geometry, group, matrixWorld, normalMatrix, bucket) {
        if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
        const index = geometry.index;
        const position = geometry.attributes.position;
        const start = group ? group.start : 0;
        const count = group ? group.count : (index ? index.count : position.count);
        const end = start + count;
        for (let i = start; i < end; i++) {
            appendVertex(geometry, index ? index.getX(i) : i, matrixWorld, normalMatrix, bucket);
        }
    }

    function prepareChunkBakeContext(chunk) {
        const THREE = getTHREE();
        if (!THREE) return null;
        if (isDisplayModeActive()) {
            const modelRoot = safe(() => typeof Project !== 'undefined' && Project.model_3d, null);
            if (modelRoot && modelRoot.matrixWorld) {
                safe(() => {
                    if (typeof modelRoot.updateWorldMatrix === 'function') modelRoot.updateWorldMatrix(true, false);
                    else if (typeof modelRoot.updateMatrixWorld === 'function') modelRoot.updateMatrixWorld(false);
                });
                return {
                    parent: modelRoot,
                    parentInverse: modelRoot.matrixWorld.clone().invert(),
                    tmpBakeMatrix: new THREE.Matrix4(),
                    tmpNormalMatrix: new THREE.Matrix3(),
                    display_mode: true
                };
            }
        }
        if (!chunk || !chunk.animation_proxy || !chunk.parent) return null;
        const parent = chunk.parent;
        safe(() => {
            if (typeof parent.updateWorldMatrix === 'function') {
                parent.updateWorldMatrix(true, false);
            } else if (typeof parent.updateMatrixWorld === 'function') {
                parent.updateMatrixWorld(false);
            }
        });
        return {
            parent,
            parentInverse: parent.matrixWorld.clone().invert(),
            tmpBakeMatrix: new THREE.Matrix4(),
            tmpNormalMatrix: new THREE.Matrix3()
        };
    }

    function getCubeBuildWorldMatrix(cube, mesh, bakeContext) {
        if (!mesh) return null;
        if (bakeContext && bakeContext.parent && mesh.matrix && mesh.matrixWorld) {
            const rs = render_state_map.get(cube);
            const parent = mesh.parent || (rs && rs.parent);
            if (parent === bakeContext.parent && bakeContext.parent.matrixWorld) {
                safe(() => mesh.updateMatrix && mesh.updateMatrix());
                mesh.matrixWorld.multiplyMatrices(bakeContext.parent.matrixWorld, mesh.matrix);
                return mesh.matrixWorld;
            }
        }
        return updateCubeMeshWorldMatrix(cube);
    }

    function getChunkBakeMatrix(chunk, cube, mesh, bakeContext) {
        const worldMatrix = getCubeBuildWorldMatrix(cube, mesh, bakeContext);
        if (bakeContext && bakeContext.parentInverse && worldMatrix) {
            return bakeContext.tmpBakeMatrix.copy(bakeContext.parentInverse).multiply(worldMatrix);
        }
        return worldMatrix || (mesh && mesh.matrixWorld);
    }

    function getChunkNormalMatrix(matrix, bakeContext) {
        const THREE = getTHREE();
        const normalMatrix = bakeContext && bakeContext.tmpNormalMatrix || new THREE.Matrix3();
        if (matrix) normalMatrix.getNormalMatrix(matrix);
        return normalMatrix;
    }

    function makeProxyMeshNonInteractive(mesh) {
        if (!mesh || !state.settings.disable_proxy_raycast) return;
        // Blockbench/Three 在鼠标移动时可能对场景 Mesh 做 raycast。
        // 对一个巨大的合并 BufferGeometry raycast 会遍历大量三角形，导致鼠标悬停时 FPS 掉到个位数。
        // 优化代理只负责显示，不负责选择，因此禁用 raycast。
        mesh.raycast = function() {};
        mesh.userData.ignore_raycast = true;
        mesh.userData.no_raycast = true;
        mesh.userData.mcmo_non_interactive = true;
    }

    function freezeStaticProxyMatrix(mesh) {
        if (!mesh || mesh.userData && mesh.userData.mcmo_animation_proxy) return;
        const originalUpdateMatrixWorld = mesh.updateMatrixWorld;
        mesh.matrixAutoUpdate = false;
        safe(() => mesh.updateMatrix && mesh.updateMatrix());
        safe(() => {
            if (mesh.parent && mesh.parent.matrixWorld && mesh.matrixWorld) {
                mesh.matrixWorld.multiplyMatrices(mesh.parent.matrixWorld, mesh.matrix);
            } else if (mesh.matrixWorld && mesh.matrix) {
                mesh.matrixWorld.copy(mesh.matrix);
            }
        });
        mesh.matrixWorldNeedsUpdate = false;
        mesh.updateMatrixWorld = function() {
            if (this.matrixWorldNeedsUpdate) {
                if (this.parent && this.parent.matrixWorld) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
                else this.matrixWorld.copy(this.matrix);
                this.matrixWorldNeedsUpdate = false;
            }
            const children = this.children || [];
            for (let i = 0; i < children.length; i++) {
                if (children[i] && typeof children[i].updateMatrixWorld === 'function') {
                    children[i].updateMatrixWorld(false);
                }
            }
        };
        mesh.userData.mcmo_original_updateMatrixWorld = originalUpdateMatrixWorld;
        mesh.userData.mcmo_static_matrix_world = true;
    }

    function qn(n) {
        return Math.round(n * 100000) / 100000;
        // 量化坐标，避免 1.0000000002 造成贴合面无法匹配
        return Math.round(n * 100000) / 100000;
    }

    function vertexKey(v) {
        return qn(v.x) + ',' + qn(v.y) + ',' + qn(v.z);
    }

    function trianglePointCompare(ax, ay, az, bx, by, bz) {
        if (ax !== bx) return ax - bx;
        if (ay !== by) return ay - by;
        return az - bz;
    }

    function triangleKey(a, b, c) {
        let ax = Math.round(a.x * 100000), ay = Math.round(a.y * 100000), az = Math.round(a.z * 100000);
        let bx = Math.round(b.x * 100000), by = Math.round(b.y * 100000), bz = Math.round(b.z * 100000);
        let cx = Math.round(c.x * 100000), cy = Math.round(c.y * 100000), cz = Math.round(c.z * 100000);
        let tx, ty, tz;
        if (trianglePointCompare(ax, ay, az, bx, by, bz) > 0) {
            tx = ax; ty = ay; tz = az; ax = bx; ay = by; az = bz; bx = tx; by = ty; bz = tz;
        }
        if (trianglePointCompare(bx, by, bz, cx, cy, cz) > 0) {
            tx = bx; ty = by; tz = bz; bx = cx; by = cy; bz = cz; cx = tx; cy = ty; cz = tz;
        }
        if (trianglePointCompare(ax, ay, az, bx, by, bz) > 0) {
            tx = ax; ty = ay; tz = az; ax = bx; ay = by; az = bz; bx = tx; by = ty; bz = tz;
        }
        return ax + ',' + ay + ',' + az + '|' + bx + ',' + by + ',' + bz + '|' + cx + ',' + cy + ',' + cz;
        // 内部贴合面的两个三角形顶点相同但绕序相反；排序后作为同一个 key
        return [vertexKey(a), vertexKey(b), vertexKey(c)].sort().join('|');
    }

    function readTransformedVertex(geometry, vertexIndex, matrixWorld, normalMatrix) {
        const THREE = getTHREE();
        const pos = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        const uv = geometry.attributes.uv;
        const v = new THREE.Vector3(pos.getX(vertexIndex), pos.getY(vertexIndex), pos.getZ(vertexIndex));
        v.applyMatrix4(matrixWorld);
        let n = null;
        if (normal) {
            n = new THREE.Vector3(normal.getX(vertexIndex), normal.getY(vertexIndex), normal.getZ(vertexIndex));
            n.applyMatrix3(normalMatrix).normalize();
        }
        return {
            p: v,
            n,
            uv: uv ? [uv.getX(vertexIndex), uv.getY(vertexIndex)] : null
        };
    }

    function getTriangleCullNormal(a, b, c) {
        const THREE = getTHREE();
        if (!THREE) return null;

        if (a.n && b.n && c.n) {
            const normal = new THREE.Vector3(
                a.n.x + b.n.x + c.n.x,
                a.n.y + b.n.y + c.n.y,
                a.n.z + b.n.z + c.n.z
            );
            if (normal.lengthSq() > 1e-10) return normal.normalize();
        }

        const ab = new THREE.Vector3().subVectors(b.p, a.p);
        const ac = new THREE.Vector3().subVectors(c.p, a.p);
        const normal = ab.cross(ac);
        return normal.lengthSq() > 1e-10 ? normal.normalize() : null;
    }

    function areTriangleNormalsOpposite(a, b) {
        return !!(a && b && a.dot(b) < -0.9);
    }

    function areTriangleNormalsSame(a, b) {
        if (!a || !b) return !a && !b;
        return a.dot(b) > 0.9;
    }

    function findCulledTriangleSet(triangles, triangle_groups) {
        const culled = new Set();
        triangle_groups.forEach(indices => {
            if (indices.length < 2) return;

            for (let i = 0; i < indices.length; i++) {
                const a = triangles[indices[i]];
                for (let j = i + 1; j < indices.length; j++) {
                    const b = triangles[indices[j]];
                    if (areTriangleNormalsOpposite(a.normal, b.normal)) {
                        indices.forEach(index => culled.add(index));
                        return;
                    }
                }
            }

            const kept = [];
            indices.forEach(index => {
                const tri = triangles[index];
                if (kept.some(kept_index => areTriangleNormalsSame(tri.normal, triangles[kept_index].normal))) {
                    culled.add(index);
                } else {
                    kept.push(index);
                }
            });
        });
        return culled;
    }

    function pushTriangleToBucket(bucket, tri) {
        const startVertex = bucket.positions.length / 3;
        for (let i = 0; i < 3; i++) {
            const v = tri.vertices[i];
            bucket.positions.push(v.p.x, v.p.y, v.p.z);
            if (v.n) bucket.normals.push(v.n.x, v.n.y, v.n.z);
            if (v.uv) bucket.uvs.push(v.uv[0], v.uv[1]);
        }
        rememberProxyCubeRange(bucket, tri.cube, startVertex, bucket.positions.length / 3);
    }

    function buildCulledMeshesForChunk(chunk) {
        const THREE = getTHREE();
        if (!THREE) throw new Error('THREE 不存在');

        const triangles = [];
        const triangle_groups = new Map();
        const bakeContext = prepareChunkBakeContext(chunk);
        chunk.cubes.forEach(cube => {
            const mesh = cube.mesh;
            if (!mesh || !mesh.geometry) return;
            const geometry = mesh.geometry;
            if (!geometry.attributes || !geometry.attributes.position) return;

            const materialSource = getDisplayMaterialForCube(cube) || getOriginalMaterial(cube);
            const materials = Array.isArray(materialSource) ? materialSource : [materialSource];
            if (!materials.length || !materials[0]) return;

            const bakeMatrix = getChunkBakeMatrix(chunk, cube, mesh, bakeContext);
            const normalMatrix = getChunkNormalMatrix(bakeMatrix, bakeContext);

            const index = geometry.index;
            const groups = geometry.groups && geometry.groups.length
                ? geometry.groups
                : [{ start: 0, count: index ? index.count : geometry.attributes.position.count, materialIndex: 0 }];

            groups.forEach(group => {
                const material = materials[group.materialIndex || 0] || materials[0];
                if (!material) return;
                const start = group.start || 0;
                const count = group.count || 0;
                const end = start + count;

                // 按三角形读取。正常 cube 面都是两个三角形。
                for (let i = start; i + 2 < end; i += 3) {
                    const ia = index ? index.getX(i) : i;
                    const ib = index ? index.getX(i + 1) : i + 1;
                    const ic = index ? index.getX(i + 2) : i + 2;
                    const a = readTransformedVertex(geometry, ia, bakeMatrix, normalMatrix);
                    const b = readTransformedVertex(geometry, ib, bakeMatrix, normalMatrix);
                    const c = readTransformedVertex(geometry, ic, bakeMatrix, normalMatrix);
                    const key = triangleKey(a.p, b.p, c.p);
                    const tri = { key, cube, material, vertices: [a, b, c], normal: getTriangleCullNormal(a, b, c) };
                    const tri_index = triangles.length;
                    triangles.push(tri);
                    if (!triangle_groups.has(key)) triangle_groups.set(key, []);
                    triangle_groups.get(key).push(tri_index);
                }
            });
        });

        const buckets = new Map();
        const culled_triangles = findCulledTriangleSet(triangles, triangle_groups);
        triangles.forEach((tri, index) => {
            if (culled_triangles.has(index)) {
                return;
            }
            const key = getMaterialKey(tri.material);
            if (!buckets.has(key)) {
                buckets.set(key, { material: tri.material, positions: [], normals: [], uvs: [] });
            }
            pushTriangleToBucket(buckets.get(key), tri);
        });
        chunk.culled_triangles = culled_triangles.size;

        const meshes = [];
        buckets.forEach(bucket => {
            if (!bucket.positions.length) return;
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
            if (bucket.normals.length === bucket.positions.length) {
                geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
            } else {
                geo.computeVertexNormals();
            }
            if (bucket.uvs.length === bucket.positions.length / 3 * 2) {
                geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
            }
            geo.computeBoundingBox();
            geo.computeBoundingSphere();
            const mesh = new THREE.Mesh(geo, bucket.material);
            mesh.name = 'MCMO Culled Chunk Mesh - ' + chunk.name;
            mesh.frustumCulled = !!state.settings.frustum_culled;
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            mesh.userData.mcmo_animation_proxy = !!(chunk && chunk.animation_proxy);
            makeProxyMeshNonInteractive(mesh);
            freezeStaticProxyMatrix(mesh);
            mesh.userData.mcmo_optimized = true;
            mesh.userData.mcmo_chunk_id = chunk.id;
            mesh.userData.mcmo_build_mode = 'culled_faces';
            mesh.userData.mcmo_rendered_cubes = new Set(chunk.cubes);
            attachProxyCubeRanges(mesh, bucket);
            meshes.push(mesh);
        });
        return meshes;
    }

    function buildMeshesForChunk(chunk) {
        if (state.settings.build_mode === 'culled_faces') {
            return buildCulledMeshesForChunk(chunk);
        }

        const THREE = getTHREE();
        if (!THREE) throw new Error('THREE 不存在');
        const buckets = new Map();
        const bakeContext = prepareChunkBakeContext(chunk);

        chunk.cubes.forEach(cube => {
            const mesh = cube.mesh;
            if (!mesh || !mesh.geometry) return;
            const geometry = mesh.geometry;
            const materialSource = getDisplayMaterialForCube(cube) || getOriginalMaterial(cube);
            const materials = Array.isArray(materialSource) ? materialSource : [materialSource];
            if (!materials.length || !materials[0]) return;

            const bakeMatrix = getChunkBakeMatrix(chunk, cube, mesh, bakeContext);
            const normalMatrix = getChunkNormalMatrix(bakeMatrix, bakeContext);

            const groups = geometry.groups && geometry.groups.length
                ? geometry.groups
                : [{ start: 0, count: geometry.index ? geometry.index.count : geometry.attributes.position.count, materialIndex: 0 }];

            groups.forEach(group => {
                const material = materials[group.materialIndex || 0] || materials[0];
                if (!material) return;
                const key = getMaterialKey(material);
                if (!buckets.has(key)) {
                    buckets.set(key, { material, positions: [], normals: [], uvs: [], colors: [], cubeRanges: new Map() });
                }
                const bucket = buckets.get(key);
                const startVertex = bucket.positions.length / 3;
                appendGeometryGroup(geometry, group, bakeMatrix, normalMatrix, bucket);
                rememberProxyCubeRange(bucket, cube, startVertex, bucket.positions.length / 3);
            });
        });

        const meshes = [];
        buckets.forEach(bucket => {
            if (!bucket.positions.length) return;
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
            if (bucket.normals.length === bucket.positions.length) {
                geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
            } else {
                geo.computeVertexNormals();
            }
            if (bucket.uvs.length === bucket.positions.length / 3 * 2) {
                geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
            }
            if (bucket.colors.length === bucket.positions.length) {
                geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colors, 3));
            }
            geo.computeBoundingBox();
            geo.computeBoundingSphere();

            const mesh = new THREE.Mesh(geo, bucket.material);
            mesh.name = 'MCMO Chunk Mesh - ' + chunk.name;
            mesh.frustumCulled = !!state.settings.frustum_culled;
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            mesh.userData.mcmo_animation_proxy = !!(chunk && chunk.animation_proxy);
            makeProxyMeshNonInteractive(mesh);
            freezeStaticProxyMatrix(mesh);
            mesh.userData.mcmo_optimized = true;
            mesh.userData.mcmo_chunk_id = chunk.id;
            mesh.userData.mcmo_rendered_cubes = new Set(chunk.cubes);
            attachProxyCubeRanges(mesh, bucket);
            meshes.push(mesh);
        });
        return meshes;
    }
