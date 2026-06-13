    function setOptimizedMeshesLOD(active) {
        if (navigation_lod_active === active) return;
        navigation_lod_active = active;
        state.optimized_meshes.forEach(mesh => {
            if (!mesh) return;
            if (active && !mesh.userData.mcmo_box) createLODBoxForMesh(mesh);
            mesh.userData.mcmo_full_visible = !active;
            mesh.visible = !active;
            if (mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = active && !state.settings.navigation_blank;
        });
        updateView();
    }

    function setNavigationBlank(active) {
        // 比 LOD 更激进：导航期间连 LOD 盒也不显示，最大限度降低渲染成本。
        // 重要：必须避免在每个 mousemove 都强制 render，否则插件自身会把主线程堵住。
        if (navigation_blank_active === active) return;
        navigation_blank_active = active;
        state.optimized_meshes.forEach(mesh => {
            if (!mesh) return;
            mesh.visible = !active;
            if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
        });
        updateView();
    }

    function createLODBoxForMesh(mesh) {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!state.settings.navigation_lod) return;
        if (!THREE || !scene || !mesh || !mesh.geometry || mesh.userData.mcmo_box) return;
        mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox;
        if (!bb || bb.isEmpty && bb.isEmpty()) return;
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        bb.getSize(size);
        bb.getCenter(center);
        const geo = new THREE.BoxGeometry(Math.max(size.x, 0.001), Math.max(size.y, 0.001), Math.max(size.z, 0.001));
        const mat = new THREE.MeshBasicMaterial({
            color: 0x4aa3ff,
            transparent: true,
            opacity: 0.12,
            depthWrite: false,
            wireframe: true
        });
        const box = new THREE.Mesh(geo, mat);
        box.name = 'MCMO Navigation LOD Box';
        box.position.copy(center);
        box.matrixAutoUpdate = false;
        box.updateMatrix();
        box.visible = false;
        box.raycast = function() {};
        box.userData.mcmo_non_interactive = true;
        box.userData.ignore_raycast = true;
        box.updateMatrixWorld = function() {
            return;
        };
        if (mesh.parent && mesh.parent !== scene) mesh.parent.add(box);
        else scene.add(box);
        mesh.userData.mcmo_box = box;
    }

    function triggerNavigationLOD() {
        if (!state.enabled || !state.settings.navigation_lod) return;
        if (state.settings.navigation_blank) {
            setNavigationBlank(true);
            navigation_lod_active = true;
        } else {
            setOptimizedMeshesLOD(true);
        }
        clearBlockbenchHoverState();
        clearTimeout(navigation_lod_timer);
        navigation_lod_timer = setTimeout(() => {
            navigation_lod_active = false;
            setNavigationBlank(false);
            if (!state.settings.navigation_blank) setOptimizedMeshesLOD(false);
        }, Math.max(50, Number(state.settings.navigation_lod_restore_delay) || 180));
    }

    function shouldSuppressHoverMouseMove(event) {
        if (!state.enabled || !state.settings.suppress_hover_mousemove) return false;
        if (!event) return false;
        if (event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (isNativePrecisionToolSelected() && !mcmo_native_precision_navigation_active) return false;
        if (isPrecisionRaycastToolActive()) return false;
        else disposeMCMOVertexSnapPoints();
        if (state.edit_mode && !isCubeEditContextActive()) return false;
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive()) {
            if (isNativeTransformInteractionActive()) {
                if (event.type === 'pointerover' || event.type === 'mouseover') return true;
                return false;
            }
            if (event.type === 'pointerup' || event.type === 'mouseup') return false;
            if (event.type === 'pointerover' || event.type === 'mouseover') return true;
            if ((event.type === 'mousemove' || event.type === 'pointermove') && Number(event.buttons || 0) === 0) return true;
        }
        if (event.type === 'pointermove' && !state.settings.suppress_hover_pointermove) return false;
        if ((event.type === 'pointerover' || event.type === 'mouseover') && !state.settings.suppress_hover_pointerover) return false;
        // Ctrl/Shift 多选需要 Blockbench 原生 hover/highlight 命中状态；不要在按住修饰键准备多选时吞 hover。
        if ((event.ctrlKey || event.metaKey || event.shiftKey) && !navigation_drag_active) return false;
        // pointerover/mouseover 是 profile 的主瓶颈：它会触发 Blockbench 原生 updateCubeHighlights/raycast。
        // 只在普通查看/导航路径吞掉；修饰键多选路径上面已经放行。
        if (event.type === 'pointerover' || event.type === 'mouseover') return true;
        // 编辑模式下也必须保留导航拖动优化。只有非导航、非变换时才放行普通 hover/move。
        if (state.edit_mode && !edit_transform_active && (event.type === 'mousemove' || event.type === 'pointermove') && !navigation_drag_active) return false;
        if (event.type !== 'mousemove' && event.type !== 'pointermove' && event.type !== 'mouseover' && event.type !== 'pointerover') return false;
        const buttons = Number(event.buttons || 0);
        if (buttons !== 0) {
            if (state.settings.suppress_hover_mousemove_when_lod && navigation_lod_active) return true;
            if (state.settings.synthetic_drag_move) return true;
            if (!state.settings.throttle_drag_mousemove) return false;
            const now = nowMs();
            const interval = Math.max(0, getEffectiveDragInterval());
            if (now - last_allowed_drag_move_time >= interval) {
                last_allowed_drag_move_time = now;
                return false;
            }
            return true;
        }
        return true;
    }

    function cloneMoveEventForDispatch(e) {
        const init = {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: window,
            detail: e.detail || 0,
            screenX: e.screenX || 0,
            screenY: e.screenY || 0,
            clientX: e.clientX || 0,
            clientY: e.clientY || 0,
            ctrlKey: !!e.ctrlKey,
            shiftKey: !!e.shiftKey,
            altKey: !!e.altKey,
            metaKey: !!e.metaKey,
            button: typeof e.button === 'number' ? e.button : 0,
            buttons: typeof e.buttons === 'number' ? e.buttons : 1,
            relatedTarget: null
        };
        let ev;
        try {
            if (e.type === 'pointermove' && typeof PointerEvent !== 'undefined') {
                ev = new PointerEvent('pointermove', Object.assign({}, init, {
                    pointerId: e.pointerId || 1,
                    width: e.width || 1,
                    height: e.height || 1,
                    pressure: e.pressure || 0.5,
                    tangentialPressure: e.tangentialPressure || 0,
                    tiltX: e.tiltX || 0,
                    tiltY: e.tiltY || 0,
                    twist: e.twist || 0,
                    pointerType: e.pointerType || 'mouse',
                    isPrimary: e.isPrimary !== false
                }));
            } else {
                ev = new MouseEvent('mousemove', init);
            }
            Object.defineProperty(ev, '__mcmo_synthetic', { value: true });
            ev.mcmo_synthetic = true;
        } catch (err) {
            ev = null;
        }
        return ev;
    }

    function getDragAutofitCandidates() {
        const raw = String(state.settings.drag_autofit_candidates || '16,20,25,33,40,50,66');
        const arr = raw.split(/[ ,;|]+/).map(v => Number(v)).filter(v => isFinite(v) && v >= 8 && v <= 160);
        return arr.length ? Array.from(new Set(arr)).sort((a, b) => a - b) : [16, 20, 25, 33, 40, 50, 66];
    }

    function resetDragAutofit() {
        if (drag_autofit_raf) cancelAnimationFrame(drag_autofit_raf);
        drag_autofit_raf = null;
        drag_autofit_interval = Math.max(8, Number(state.settings.drag_mousemove_interval) > 0 ? Number(state.settings.drag_mousemove_interval) : 40);
        drag_autofit_candidate_index = 0;
        drag_autofit_window_start = 0;
        drag_autofit_frames = 0;
        drag_autofit_dispatches = 0;
        drag_autofit_best = null;
        drag_autofit_samples = [];
        drag_autofit_tested = false;
        drag_match_last_frame = 0;
        drag_match_frame_ema = 16.7;
        drag_match_stable_count = 0;
    }

    function beginDragAutofitIfNeeded() {
        if (Number(state.settings.drag_mousemove_interval) !== -4) return;
        if (drag_autofit_tested || drag_autofit_window_start) return;
        drag_autofit_candidate_index = 0;
        drag_autofit_best = null;
        drag_autofit_samples = [];
        drag_autofit_frames = 0;
        drag_autofit_dispatches = 0;
        drag_autofit_window_start = nowMs();
        drag_autofit_interval = getDragAutofitCandidates()[0];
    }

    function scoreDragAutofitCandidate(fps, moveHz, interval) {
        const minFps = Math.max(20, Number(state.settings.drag_autofit_min_fps) || 55);
        const weight = Math.max(0, Math.min(1, Number(state.settings.drag_autofit_weight) || 0.45));
        const comfortMax = Math.max(16, Number(state.settings.drag_autofit_comfort_max_interval) || 40);
        const fpsScore = Math.min(1.25, fps / minFps);
        const moveScore = Math.min(1.4, moveHz / 45); // 45Hz 左右已经足够顺
        let score = fpsScore * weight + moveScore * (1 - weight);
        if (fps < minFps) score -= (minFps - fps) / minFps * 1.1;
        if (interval > comfortMax) score -= (interval - comfortMax) * 0.025; // 强惩罚 50/66ms 这类不跟手间隔
        score -= Math.max(0, interval - 25) * 0.004;
        return score;
    }

    function selectDragAutofitInterval(samples) {
        samples = (samples || []).filter(s => s && isFinite(s.fps) && isFinite(s.moveHz));
        if (!samples.length) return { interval: 40, reason: 'fallback' };
        samples.sort((a, b) => a.interval - b.interval);
        const maxFps = Math.max(...samples.map(s => s.fps));
        const minFps = Math.max(20, Number(state.settings.drag_autofit_min_fps) || 55);
        const tolerance = Math.max(0.75, Math.min(1, Number(state.settings.drag_autofit_fps_tolerance) || 0.90));
        const comfortMax = Math.max(16, Number(state.settings.drag_autofit_comfort_max_interval) || 40);
        const fpsNeed = Math.min(minFps, maxFps * tolerance);

        // 核心策略：不是选最高 FPS，而是选“FPS 已经接近最优时的最小间隔”。
        // 例如 66ms 有 70FPS，但 33/40ms 也有 63FPS+，就选 33/40，避免交互变钝。
        let comfortable = samples.filter(s => s.interval <= comfortMax && s.fps >= fpsNeed);
        if (comfortable.length) return Object.assign({ reason: 'comfortable_min_interval', maxFps, fpsNeed }, comfortable[0]);

        let anyOk = samples.filter(s => s.fps >= fpsNeed);
        if (anyOk.length) return Object.assign({ reason: 'min_interval_near_best_fps', maxFps, fpsNeed }, anyOk[0]);

        // 如果没有候选达到阈值，再用评分兜底，但评分已强烈惩罚大间隔。
        let best = null;
        samples.forEach(s => {
            const score = scoreDragAutofitCandidate(s.fps, s.moveHz, s.interval);
            if (!best || score > best.score) best = Object.assign({ score, reason: 'score_fallback', maxFps, fpsNeed }, s);
        });
        return best || { interval: 40, reason: 'fallback' };
    }

    function tickDragAutofit(ts) {
        drag_autofit_raf = null;
        if (!drag_synthetic_last_event || !state.enabled || Number(state.settings.drag_mousemove_interval) !== -4 || drag_autofit_tested) return;
        drag_autofit_frames++;
        const windowMs = Math.max(160, Math.min(1200, Number(state.settings.drag_autofit_window_ms) || 420));
        if (!drag_autofit_window_start) drag_autofit_window_start = ts;
        if (ts - drag_autofit_window_start >= windowMs) {
            const elapsed = Math.max(1, ts - drag_autofit_window_start);
            const fps = drag_autofit_frames * 1000 / elapsed;
            const moveHz = drag_autofit_dispatches * 1000 / elapsed;
            const interval = drag_autofit_interval;
            const sample = { interval, fps, moveHz };
            sample.score = scoreDragAutofitCandidate(fps, moveHz, interval);
            drag_autofit_samples.push(sample);
            if (!drag_autofit_best || sample.score > drag_autofit_best.score) drag_autofit_best = sample;

            const candidates = getDragAutofitCandidates();
            drag_autofit_candidate_index++;
            if (drag_autofit_candidate_index >= candidates.length) {
                const selected = selectDragAutofitInterval(drag_autofit_samples);
                drag_autofit_interval = selected && selected.interval ? selected.interval : 40;
                drag_autofit_best = selected;
                drag_autofit_tested = true;
                drag_autofit_window_start = 0;
                log('drag autofit selected', drag_autofit_interval, selected, drag_autofit_samples);
                quick(`MCMO 已匹配视角拖动间隔：${drag_autofit_interval}ms`, 1800);
                return;
            }
            drag_autofit_interval = candidates[drag_autofit_candidate_index];
            drag_autofit_window_start = ts;
            drag_autofit_frames = 0;
            drag_autofit_dispatches = 0;
            last_allowed_drag_move_time = 0;
        }
        drag_autofit_raf = requestAnimationFrame(tickDragAutofit);
    }

    function updateFrameMatchedDragInterval() {
        const now = nowMs();
        if (drag_match_last_frame) {
            const dt = Math.max(8, Math.min(80, now - drag_match_last_frame));
            drag_match_frame_ema = drag_match_frame_ema * 0.88 + dt * 0.12;
            drag_match_stable_count++;
        }
        drag_match_last_frame = now;
        const stableFrames = Math.max(1, Number(state.settings.drag_match_stable_frames) || 10);
        if (drag_match_stable_count < stableFrames) return drag_autofit_interval || 32;
        drag_match_stable_count = 0;

        const mul = Math.max(0.8, Math.min(3, Number(state.settings.drag_match_multiplier) || 1.35));
        const minI = Math.max(4, Number(state.settings.drag_match_min_interval) || 16);
        const maxI = Math.max(minI, Number(state.settings.drag_match_max_interval) || 40);
        const step = Math.max(1, Number(state.settings.drag_match_step) || 4);
        let interval = drag_match_frame_ema * mul;
        interval = Math.max(minI, Math.min(maxI, interval));
        interval = Math.round(interval / step) * step;
        drag_autofit_interval = interval;
        return interval;
    }

    function getEffectiveDragInterval(intervalOverride) {
        const raw = intervalOverride !== undefined ? Number(intervalOverride) : Number(state.settings.drag_mousemove_interval);
        if (raw === -6) {
            return -6;
        }
        if (raw === -5) {
            return updateFrameMatchedDragInterval();
        }
        if (raw === -4) {
            // 旧实验模式保留但不再作为默认。候选采样受拖动路径/窗口波动影响较大，稳定性不如 -5。
            beginDragAutofitIfNeeded();
            if (!drag_autofit_raf && !drag_autofit_tested) drag_autofit_raf = requestAnimationFrame(tickDragAutofit);
            return Math.min(Number(state.settings.drag_match_max_interval) || 40, drag_autofit_interval || 40);
        }
        return raw;
    }

    function dispatchSyntheticDragMoveNow() {
        drag_synthetic_timer = null;
        drag_synthetic_raf = null;
        const item = drag_synthetic_last_event;
        drag_synthetic_last_event = null;
        if (!item || !state.enabled) return;
        const ev = cloneMoveEventForDispatch(item.event);
        if (!ev) return;
        if (item.precisionNavigation) {
            try { Object.defineProperty(ev, '__mcmo_precision_navigation', { value: true }); } catch (err) { ev.__mcmo_precision_navigation = true; }
            ev.mcmo_precision_navigation = true;
        }
        last_allowed_drag_move_time = nowMs();
        if (Number(state.settings.drag_mousemove_interval) === -4) drag_autofit_dispatches++;
        safe(() => item.target.dispatchEvent(ev));
    }

    function scheduleSyntheticDragMove(e, intervalOverride) {
        if (!state.settings.synthetic_drag_move) return;
        const target = e.target;
        if (!target || !target.dispatchEvent) return;
        drag_synthetic_last_event = { event: e, target, precisionNavigation: !!mcmo_native_precision_navigation_active };
        const interval = getEffectiveDragInterval(intervalOverride);
        if (drag_synthetic_timer || drag_synthetic_raf) return;

        const dispatch = dispatchSyntheticDragMoveNow;

        if (interval === -6) {
            // 关键：不要用 setTimeout/独立 RAF 去和 Blockbench 主循环抢调度。
            // Blockbench 的 animate() 已经按 settings.fps_limit 控制渲染，并在每帧末尾 dispatch render_frame。
            // 这里把合成 mousemove 排到 render_frame 之后：每个已完成渲染帧最多消耗一个最新鼠标事件，
            // 天然匹配 Blockbench 实际渲染节奏，也不会在两帧之间堆积多个 camera update。
            drag_synthetic_raf = { mcmo_render_frame_wait: true };
            return;
        }

        if (interval > 0) {
            drag_synthetic_timer = setTimeout(dispatch, interval);
        } else if (interval === -2) {
            drag_synthetic_raf = requestAnimationFrame(() => {
                drag_synthetic_raf = requestAnimationFrame(dispatch);
            });
        } else {
            drag_synthetic_raf = requestAnimationFrame(dispatch);
        }
    }

    function updateCubeMeshWorldMatrix(cube) {
        const mesh = cube && cube.mesh;
        if (!mesh) return null;
        // 正常挂在 scene graph 上时，直接让 three 更新。
        if (mesh.parent) {
            safe(() => mesh.updateMatrixWorld && mesh.updateMatrixWorld(true));
            return mesh.matrixWorld;
        }
        // MCMO 会把原 cube.mesh detach。detach 后 mesh.updateMatrixWorld(true)
        // 只能得到自身局部矩阵，父组旋转/位移会丢失，导致某些带组变换的 Cube 完全点不中。
        // render_state_map 里保存了 detach 前的 immediate parent，可用 parent.matrixWorld * mesh.matrix 重建真实世界矩阵。
        const rs = render_state_map.get(cube);
        if (rs && rs.parent && rs.parent.updateMatrixWorld && mesh.matrix && mesh.matrixWorld) {
            safe(() => rs.parent.updateMatrixWorld(true));
            safe(() => mesh.updateMatrix && mesh.updateMatrix());
            safe(() => mesh.matrixWorld.multiplyMatrices(rs.parent.matrixWorld, mesh.matrix));
            return mesh.matrixWorld;
        }
        safe(() => mesh.updateMatrixWorld && mesh.updateMatrixWorld(true));
        return mesh.matrixWorld;
    }

    function getCubeGeometricCenter(cube, mesh, geometry) {
        const THREE = getTHREE();
        const center = new THREE.Vector3();
        // 优先用实际 mesh geometry 的几何中心 + matrixWorld，保证旋转/父级变换后中心仍准确。
        if (geometry && geometry.boundingBox) {
            geometry.boundingBox.getCenter(center);
            if (mesh && mesh.matrixWorld) center.applyMatrix4(mesh.matrixWorld);
            return center;
        }
        if (cube && Array.isArray(cube.from) && Array.isArray(cube.to)) {
            center.set(
                (Number(cube.from[0]) + Number(cube.to[0])) / 2,
                (Number(cube.from[1]) + Number(cube.to[1])) / 2,
                (Number(cube.from[2]) + Number(cube.to[2])) / 2
            );
            return center;
        }
        if (mesh && mesh.getWorldPosition) return mesh.getWorldPosition(center);
        return center;
    }

    function installNavigationPerfPatch() {
        if (navigation_perf_patch) return;
        const patch = { previewItems: [], controlsItems: [], annotationItems: [], orbitItems: [], uiItems: [], mousemoveItems: [], raycastItems: [], cleanups: [] };

        // 1) Blockbench animate() 默认会 render 所有已连接 Preview。
        // 大模型拖动时，多 Preview/分屏会把同一场景重复渲染多次。导航期间只让当前 Preview 真正 render。
        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.all) {
                Preview.all.forEach(preview => {
                    if (!preview || typeof preview.render !== 'function') return;
                    const original = preview.render;
                    preview.render = function() {
                        const activePreview = getNavigationActivePreview();
                        if (state.enabled && navigation_drag_active && state.settings.navigation_render_selected_only && activePreview && this !== activePreview) {
                            return;
                        }
                        return original.apply(this, arguments);
                    };
                    patch.previewItems.push({ preview, original });
                });
            }
        });

        // 1.25) 复杂模型下，Preview.mousemove/raycast 本身就会触发高成本 raycast + updateCubeHighlights。
        // 导航期间直接短路它们；即使当前因选中 Cube 处于 edit_mode，只要不是正在变换，也应走轻量路径。
        safe(() => {
            if (typeof Preview === 'undefined' || !Preview.prototype) return;
            if (typeof Preview.prototype.mousemove === 'function') {
                const original = Preview.prototype.mousemove;
                Preview.prototype.mousemove = function(event) {
                    if (event && (event.__mcmo_precision_navigation || event.mcmo_precision_navigation)) return;
                    if (shouldSuppressPreviewInteractionDuringNavigation(event)) return;
                    return original.apply(this, arguments);
                };
                patch.mousemoveItems.push({ obj: Preview.prototype, key: 'mousemove', original });
            }
            if (typeof Preview.prototype.raycast === 'function') {
                const original = Preview.prototype.raycast;
                Preview.prototype.raycast = function(event, options) {
                    if (event && (event.__mcmo_precision_navigation || event.mcmo_precision_navigation)) return false;
                    const precisionResult = raycastPrecisionTool(event, options);
                    if (precisionResult !== undefined) return precisionResult;
                    if (shouldSuppressPreviewInteractionDuringNavigation(event)) return false;
                    return original.apply(this, arguments);
                };
                patch.raycastItems.push({ obj: Preview.prototype, key: 'raycast', original });
            }
        });

        // 1.75) 查看态导航期间，让大纲/集合面板保持静态，不参与实时 UI 刷新。
        safe(() => {
            if (typeof Outliner !== 'undefined') {
                ['update', 'updateSelection'].forEach(key => {
                    if (typeof Outliner[key] !== 'function') return;
                    const original = Outliner[key];
                    Outliner[key] = function() {
                        if (state.enabled && navigation_drag_active && state.settings.hide_outliner_during_navigation) {
                            return;
                        }
                        return original.apply(this, arguments);
                    };
                    patch.uiItems.push({ obj: Outliner, key, original });
                });
            }
        });

        // 1.5) 相机旋转时 Preview.updateAnnotations 和 OrbitGizmo.update 都会产生大量 DOM/样式更新。
        // 这些更新对拖动手感不是必须的；导航期间短路，松手后恢复即可。
        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.all) {
                Preview.all.forEach(preview => {
                    if (!preview) return;
                    if (typeof preview.updateAnnotations === 'function') {
                        const original = preview.updateAnnotations;
                        preview.updateAnnotations = function() {
                            if (state.enabled && navigation_drag_active && state.settings.suspend_annotation_updates_during_navigation) {
                                return;
                            }
                            return original.apply(this, arguments);
                        };
                        patch.annotationItems.push({ preview, original });
                    }
                    if (preview.orbit_gizmo && typeof preview.orbit_gizmo.update === 'function') {
                        const original = preview.orbit_gizmo.update;
                        preview.orbit_gizmo.update = function() {
                            if (state.enabled && navigation_drag_active && state.settings.suspend_orbit_gizmo_updates_during_navigation) {
                                return;
                            }
                            return original.apply(this, arguments);
                        };
                        patch.orbitItems.push({ gizmo: preview.orbit_gizmo, original });
                    }
                });
            }
        });

        // 2) OrbitControls.handleMouseMove* 每个 move 都会调用 updateSceneScale()。
        // 源码里 updateSceneScale = ReferenceImage.active.forEach + Transformer.update + dispatch update_camera_position。
        // 这些和相机状态有关，但不必每个 mousemove 都执行；导航拖动时延后到 render_frame 合并一次。
        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.all) {
                Preview.all.forEach(preview => {
                    const controls = preview && preview.controls;
                    if (!controls || typeof controls.updateSceneScale !== 'function') return;
                    const original = controls.updateSceneScale;
                    controls.updateSceneScale = function() {
                        if (state.enabled && navigation_drag_active && state.settings.defer_scene_scale_during_navigation) {
                            navigation_deferred_scene_scale_controls = this;
                            return;
                        }
                        return original.apply(this, arguments);
                    };
                    patch.controlsItems.push({ controls, original });
                });
            }
        });

        // 不再 wrap Canvas/Outliner/Transformer/Blockbench/Project/Cube.prototype 等更新方法。
        // 之前的方案虽然能在拖动时跳过这些函数，但 Blockbench 内部还是会按选中状态走 selection helper / Outline /
        // Transformer 同步链路；那才是“选中后拖视角变慢”的真正成本。
        // 现在改为在拖动开始时把 Blockbench 当成无选中状态（隐藏 helper + 临时清空选中），松手再恢复，
        // 让拖动视角直接走和未选中一致的渲染路径。
        const canvas = document.getElementById('preview');
        if (canvas) {
            const pointerUpHandler = () => {
                navigation_pointer_down = false;
                setNavigationDragActive(false);
            };
            window.addEventListener('pointerup', pointerUpHandler);
            patch.cleanups.push(() => window.removeEventListener('pointerup', pointerUpHandler));

            const controls = safe(() => Canvas.controls, null);
            if (controls) {
                // 之前监听 controls.start/change 试图“尽早进入加速路径”，但条件写法本身就是 no-op；
                // 而且 controls 在某些 Blockbench 版本会把代码触发的相机/Transformer 更新也派发为 change，
                // 这条路径反而是"点击 cube 后视角进入拖动状态"嫌疑最大的来源。
                // 真正的导航判定完全交给 installNavigationLODListeners 里的按键 + 位移阈值，这里只保留 end 兜底。
                const controlsEndHandler = () => {
                    setNavigationDragActive(false);
                };
                controls.addEventListener('end', controlsEndHandler);
                patch.cleanups.push(() => controls.removeEventListener('end', controlsEndHandler));
            }
        }

        navigation_perf_patch = patch;
    }

    function shouldSuppressPreviewInteractionDuringNavigation(event) {
        // 导航期间 mousemove/raycast 只会驱动 hover、cube highlight、brush helper 等选择语义。
        // 选中 cube 后会进入 edit_mode，但只要不是正在做变换，移动视角仍应走同一条轻量路径。
        if (!state.enabled || fast_move_active) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (isPrecisionRaycastToolActive()) {
            if (event && (event.type === 'mousemove' || event.type === 'pointermove')) extendSmoothUVSuppressWindow(250);
            return false;
        }
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive() && (edit_transform_active || native_edit_transform_active)) {
            const type = event && event.type;
            if (type === 'pointerdown' || type === 'mousedown' || type === 'pointerup' || type === 'mouseup' || type === 'click') return false;
            if (type === 'mousemove' || type === 'pointermove' || type === 'mouseover' || type === 'pointerover') return true;
        }
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive() && isNativeTransformInteractionActive()) return false;
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive() && event && (event.type === 'mousemove' || event.type === 'pointermove') && Number(event.buttons || 0) === 0) return true;
        if (event && (event.type === 'pointerover' || event.type === 'mouseover')) return true;
        if (state.settings.aggressive_suppress_cube_highlights) return true;
        return !!navigation_drag_active;
    }

    function getPreviewFromEvent(event) {
        if (!event || typeof Preview === 'undefined' || !Array.isArray(Preview.all)) return null;
        const target = event.target;
        if (!target) return null;
        let found = null;
        Preview.all.forEach(preview => {
            if (found || !preview) return;
            if (preview.canvas === target) { found = preview; return; }
            if (preview.canvas && preview.canvas.contains && preview.canvas.contains(target)) { found = preview; return; }
            if (preview.node && preview.node.contains && preview.node.contains(target)) { found = preview; }
        });
        return found;
    }

    function getNavigationActivePreview() {
        if (navigation_active_preview && navigation_active_preview.canvas && navigation_active_preview.canvas.isConnected) return navigation_active_preview;
        const selectedPreview = safe(() => (typeof Preview !== 'undefined' && Preview.selected) || null, null);
        if (selectedPreview && selectedPreview.canvas && selectedPreview.canvas.isConnected) return selectedPreview;
        return null;
    }

    function uninstallNavigationPerfPatch() {
        if (!navigation_perf_patch) return;
        navigation_perf_patch.previewItems.forEach(item => safe(() => { item.preview.render = item.original; }));
        navigation_perf_patch.mousemoveItems.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        navigation_perf_patch.raycastItems.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        navigation_perf_patch.annotationItems.forEach(item => safe(() => { item.preview.updateAnnotations = item.original; }));
        navigation_perf_patch.orbitItems.forEach(item => safe(() => { item.gizmo.update = item.original; }));
        navigation_perf_patch.uiItems.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        navigation_perf_patch.cleanups.forEach(fn => safe(fn));
        navigation_perf_patch.controlsItems.forEach(item => safe(() => {
            if (item.key) {
                item.controls[item.key] = item.original;
            } else {
                item.controls.updateSceneScale = item.original;
            }
        }));
        navigation_perf_patch = null;
        navigation_deferred_scene_scale_controls = null;
        restoreNavigationSelectionHelpers();
        forceRestoreNavigationOutlinerNodes();
    }

    function hideNavigationSelectionHelpers() {
        if (state.edit_mode && isNativeTransformInteractionActive()) return;
        if (state.settings.hide_selection_helpers_during_navigation && !navigation_hidden_helpers.length) {
            const hidden = new Set();
            const hide = obj => safe(() => {
                if (!obj || typeof obj.visible !== 'boolean') return;
                if (hidden.has(obj)) return;
                hidden.add(obj);
                const parent = obj.parent || null;
                const index = parent && parent.children ? parent.children.indexOf(obj) : -1;
                navigation_hidden_helpers.push({ obj, visible: obj.visible, parent, index });
                obj.visible = false;
                // visible=false 仍会让 three.js 在 render 前遍历矩阵树；导航期间直接摘出 scene graph。
                if (parent && parent.remove) parent.remove(obj);
            });
            const hideArray = arr => safe(() => {
                if (Array.isArray(arr)) arr.forEach(hide);
            });

            if (!state.edit_mode) {
                safe(() => { if (typeof Transformer !== 'undefined') hide(Transformer); });
                safe(() => { if (typeof SplineGizmos !== 'undefined') hide(SplineGizmos); });
            }
            safe(() => { if (typeof Canvas !== 'undefined') {
                hide(Canvas.outlines);
                if (!state.edit_mode) hide(Canvas.pivot_marker);
                hide(Canvas.hover_helper_line);
                hide(Canvas.hover_helper_vertex);
                hide(Canvas.brush_outline);
                hideArray(Canvas.face_points);
                hideArray(Canvas.lights);
                if (Canvas.materials && Canvas.materials.mesh) hide(Canvas.materials.mesh);
            }});
            if (!state.edit_mode) {
                // 选中 Cube/Mesh 自带 outline / grid_box / vertex_points 也是选中后导航掉帧的常见来源。
                safe(() => {
                    if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                        Outliner.selected.forEach(el => {
                            const mesh = el && el.mesh;
                            if (!mesh) return;
                            hide(mesh.outline);
                            hide(mesh.grid_box);
                            hide(mesh.vertex_points);
                            hide(mesh.vertex_handles);
                            hide(mesh.rot_origin);
                        });
                    }
                });
            }
        }
        hideRestoredCubesDuringNavigation();
        hideNavigationPreviewOverlays();
        hideNavigationOutlinerNodes();
        hideNavigationPanels();
    }

    function hideNavigationOutlinerNodes() {
        if (!state.settings.hide_outliner_nodes_during_navigation || navigation_outliner_nodes_hidden) return;
        if (typeof document === 'undefined') return;
        safe(() => {
            safe(() => document.documentElement.classList.remove('mcmo_navigation_hide_outliner_nodes'));
            const nodes = [];
            const addNode = node => {
                if (node && node.style && !nodes.includes(node)) nodes.push(node);
            };
            if (typeof Panels !== 'undefined' && Panels && Panels.outliner && Panels.outliner.node) addNode(Panels.outliner.node);
            [
                '#panel_outliner',
                '#outliner_panel',
                '#outliner',
                '[data-panel="outliner"]',
                '.panel#outliner',
                '.panel.outliner',
                '.outliner_panel'
            ].forEach(selector => document.querySelectorAll(selector).forEach(addNode));
            nodes.forEach(node => {
                const rect = node.getBoundingClientRect && node.getBoundingClientRect();
                if (!rect || rect.width <= 0 || rect.height <= 0) return;
                const mask = document.createElement('div');
                mask.className = 'mcmo_outliner_navigation_mask';
                mask.style.position = 'fixed';
                mask.style.left = `${Math.round(rect.left)}px`;
                mask.style.top = `${Math.round(rect.top)}px`;
                mask.style.width = `${Math.ceil(rect.width)}px`;
                mask.style.height = `${Math.ceil(rect.height)}px`;
                mask.style.zIndex = '2147483647';
                mask.style.pointerEvents = 'auto';
                mask.style.background = 'var(--color-back, var(--color-ui, #1e1e1e))';
                mask.style.contain = 'strict';
                mask.style.willChange = 'transform';
                document.body.appendChild(mask);
                navigation_outliner_node_masks.push(mask);
            });
            navigation_outliner_nodes_hidden = true;
        });
    }

    function restoreNavigationOutlinerNodes() {
        if (!navigation_outliner_nodes_hidden || typeof document === 'undefined') return;
        clearTimeout(navigation_outliner_nodes_restore_timer);
        const restore = () => {
            navigation_outliner_nodes_restore_timer = null;
            if (navigation_drag_active) return;
            safe(() => document.documentElement.classList.remove('mcmo_navigation_hide_outliner_nodes'));
            navigation_outliner_node_masks.forEach(mask => safe(() => mask && mask.remove && mask.remove()));
            navigation_outliner_node_masks = [];
            navigation_hidden_outliner_nodes = [];
            navigation_outliner_nodes_hidden = false;
        };
        const delay = Math.max(0, Number(state.settings.outliner_nodes_restore_delay_ms) || 0);
        if (delay) navigation_outliner_nodes_restore_timer = setTimeout(restore, delay);
        else restore();
    }

    function forceRestoreNavigationOutlinerNodes() {
        clearTimeout(navigation_outliner_nodes_restore_timer);
        navigation_outliner_nodes_restore_timer = null;
        navigation_outliner_nodes_hidden = false;
        if (typeof document !== 'undefined') safe(() => document.documentElement.classList.remove('mcmo_navigation_hide_outliner_nodes'));
        navigation_outliner_node_masks.forEach(mask => safe(() => mask && mask.remove && mask.remove()));
        navigation_outliner_node_masks = [];
        navigation_hidden_outliner_nodes = [];
    }

    function getEditDragOutlinerFreezeNodes() {
        const nodes = [];
        const addNode = node => {
            if (node && node.style && !nodes.includes(node)) nodes.push(node);
        };
        safe(() => {
            if (typeof Panels !== 'undefined' && Panels) {
                if (Panels.outliner && Panels.outliner.node) addNode(Panels.outliner.node);
                if (Panels.collections && Panels.collections.node) addNode(Panels.collections.node);
            }
            if (typeof document !== 'undefined') {
                [
                    '#panel_outliner',
                    '#outliner_panel',
                    '#outliner',
                    '#collections',
                    '[data-panel="outliner"]',
                    '[data-panel="collections"]',
                    '.panel#outliner',
                    '.panel.outliner',
                    '#collections_panel',
                    '.panel.collections',
                    '.outliner_panel',
                    '.collections_panel'
                ].forEach(selector => document.querySelectorAll(selector).forEach(addNode));
            }
        });
        return nodes;
    }

    function freezeOutlinerDuringEditDrag() {
        if (edit_drag_outliner_frozen || typeof document === 'undefined') return;
        if (!state.settings.hide_outliner_during_navigation && !state.settings.hide_outliner_nodes_during_navigation) return;
        const nodes = getEditDragOutlinerFreezeNodes();
        nodes.forEach(node => safe(() => {
            const rect = node.getBoundingClientRect && node.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) return;
            edit_drag_outliner_freeze_items.push({
                node,
                contentVisibility: node.style.contentVisibility,
                contain: node.style.contain,
                containIntrinsicSize: node.style.containIntrinsicSize,
                pointerEvents: node.style.pointerEvents,
                overflow: node.style.overflow
            });
            node.style.containIntrinsicSize = `${Math.ceil(rect.width)}px ${Math.ceil(rect.height)}px`;
            node.style.contentVisibility = 'hidden';
            node.style.contain = 'strict';
            node.style.overflow = 'hidden';
            node.style.pointerEvents = 'none';

        }));
        edit_drag_outliner_frozen = edit_drag_outliner_freeze_items.length > 0 || edit_drag_outliner_freeze_masks.length > 0;
    }

    function restoreOutlinerAfterEditDrag() {
        if (!edit_drag_outliner_frozen && !edit_drag_outliner_freeze_items.length && !edit_drag_outliner_freeze_masks.length) return;
        edit_drag_outliner_freeze_items.forEach(item => safe(() => {
            if (!item || !item.node || !item.node.style) return;
            item.node.style.contentVisibility = item.contentVisibility;
            item.node.style.contain = item.contain;
            item.node.style.containIntrinsicSize = item.containIntrinsicSize;
            item.node.style.pointerEvents = item.pointerEvents;
            item.node.style.overflow = item.overflow;
        }));
        edit_drag_outliner_freeze_items = [];
        edit_drag_outliner_freeze_masks.forEach(mask => safe(() => mask && mask.remove && mask.remove()));
        edit_drag_outliner_freeze_masks = [];
        edit_drag_outliner_frozen = false;
    }

    function ensureNavigationOutlinerNodeStyle() {
        if (typeof document === 'undefined') return;
        const existing = document.getElementById('mcmo_navigation_outliner_node_style');
        if (existing) {
            outliner_containment_style = existing;
            return;
        }
        const style = document.createElement('style');
        style.id = 'mcmo_navigation_outliner_node_style';
        style.textContent = `
            html.mcmo_navigation_hide_outliner_nodes #panel_outliner,
            html.mcmo_navigation_hide_outliner_nodes #outliner_panel,
            html.mcmo_navigation_hide_outliner_nodes #outliner,
            html.mcmo_navigation_hide_outliner_nodes [data-panel="outliner"],
            html.mcmo_navigation_hide_outliner_nodes .panel#outliner,
            html.mcmo_navigation_hide_outliner_nodes .panel.outliner,
            html.mcmo_navigation_hide_outliner_nodes .outliner_panel {
                content-visibility: hidden !important;
                contain: strict !important;
                pointer-events: none !important;
            }
            #cubes_list,
            #collections_list,
            #panel_outliner #cubes_list,
            #panel_collections .collections_list {
                content-visibility: auto;
                contain: layout paint style;
                contain-intrinsic-size: 280px 900px;
            }
            #cubes_list > .outliner_node,
            #cubes_list .outliner_node,
            .collection {
                contain: layout paint style;
                content-visibility: auto;
                contain-intrinsic-size: 24px 24px;
            }
            #cubes_list .outliner_object,
            #cubes_list .outliner_object > *,
            .collection,
            .collection > * {
                backface-visibility: hidden;
            }
        `;
        outliner_containment_style = style;
        document.head.appendChild(style);
    }

    function removeNavigationOutlinerNodeStyle() {
        safe(() => {
            if (outliner_containment_style && outliner_containment_style.parentNode) outliner_containment_style.parentNode.removeChild(outliner_containment_style);
            const existing = typeof document !== 'undefined' && document.getElementById('mcmo_navigation_outliner_node_style');
            if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        });
        outliner_containment_style = null;
    }

    function hideNavigationPreviewOverlays() {
        if (navigation_hidden_dom_overlays.length) return;
        safe(() => {
            if (typeof Preview === 'undefined' || !Array.isArray(Preview.all)) return;
            Preview.all.forEach(preview => {
                if (!preview) return;
                const hideDom = (node) => {
                    if (!node || !node.style) return;
                    navigation_hidden_dom_overlays.push({ node, visibility: node.style.visibility, display: node.style.display });
                    node.style.visibility = 'hidden';
                };
                if (state.settings.hide_orbit_gizmo_during_navigation && preview.orbit_gizmo && preview.orbit_gizmo.node) {
                    hideDom(preview.orbit_gizmo.node);
                }
                if (state.settings.hide_preview_overlays_during_navigation) {
                    if (preview.label) hideDom(preview.label);
                    if (preview.node && preview.node.querySelector) {
                        const menu = preview.node.querySelector('.preview_menu');
                        if (menu) hideDom(menu);
                    }
                }
            });
        });
    }

    function hideNavigationPanels() {
        if (!state.settings.hide_outliner_during_navigation || navigation_hidden_panels.length) return;
        if (state.settings.hide_outliner_nodes_during_navigation) return;
        safe(() => {
            const candidates = [];
            const addNode = node => {
                if (!node || !node.style) return;
                candidates.push(node);
            };
            if (typeof Panels !== 'undefined' && Panels) {
                if (Panels.outliner && Panels.outliner.node) addNode(Panels.outliner.node);
                if (Panels.collections && Panels.collections.node) addNode(Panels.collections.node);
            }
            if (typeof document !== 'undefined') {
                [
                    '#panel_outliner',
                    '#outliner_panel',
                    '#outliner',
                    '#collections',
                    '[data-panel="outliner"]',
                    '[data-panel="collections"]',
                    '.panel#outliner',
                    '.panel.outliner',
                    '#collections_panel',
                    '.panel.collections',
                    '.outliner_panel',
                    '.collections_panel'
                ].forEach(selector => {
                    document.querySelectorAll(selector).forEach(addNode);
                });
            }
            Array.from(new Set(candidates)).forEach(node => {
                if (!node || !node.style) return;
                const width = Math.max(1, node.offsetWidth || node.clientWidth || 1);
                const height = Math.max(1, node.offsetHeight || node.clientHeight || 1);
                navigation_hidden_panels.push({
                    node,
                    contentVisibility: node.style.contentVisibility,
                    contain: node.style.contain,
                    containIntrinsicSize: node.style.containIntrinsicSize,
                    visibility: node.style.visibility,
                    display: node.style.display,
                    pointerEvents: node.style.pointerEvents,
                    overflow: node.style.overflow
                });
                node.style.containIntrinsicSize = `${width}px ${height}px`;
                node.style.contentVisibility = 'hidden';
                node.style.contain = 'strict';
                node.style.visibility = 'hidden';
                node.style.overflow = 'hidden';
                node.style.pointerEvents = 'none';
            });
        });
    }

    function restoreNavigationPanels() {
        if (!navigation_hidden_panels.length) return;
        navigation_hidden_panels.forEach(item => safe(() => {
            if (!item || !item.node || !item.node.style) return;
            item.node.style.contentVisibility = item.contentVisibility;
            item.node.style.contain = item.contain;
            item.node.style.containIntrinsicSize = item.containIntrinsicSize;
            item.node.style.visibility = item.visibility;
            item.node.style.display = item.display;
            item.node.style.pointerEvents = item.pointerEvents;
            item.node.style.overflow = item.overflow;
        }));
        navigation_hidden_panels = [];
    }

    function hasVisibleChunkMeshForCube(cube) {
        if (!cube) return false;
        let found = false;
        state.optimized_meshes.forEach(mesh => {
            if (found || !mesh || mesh.visible === false || !mesh.parent) return;
            if (mesh.userData && mesh.userData.mcmo_rendered_cubes && mesh.userData.mcmo_rendered_cubes.has(cube)) {
                found = true;
            }
        });
        return found;
    }

    function restoreObjectToParent(obj, parent, index) {
        if (!obj || !parent || obj.parent === parent) return;
        parent.add(obj);
        if (parent.children && index >= 0) {
            const current = parent.children.indexOf(obj);
            if (current >= 0 && current !== index) {
                parent.children.splice(current, 1);
                parent.children.splice(Math.min(index, parent.children.length), 0, obj);
            }
        }
    }

    function hideRestoredCubesDuringNavigation() {
        if (state.edit_mode) return;
        if ((!state.settings.hide_restored_cubes_during_navigation && !state.settings.hide_selected_cubes_during_navigation) || navigation_hidden_edit_cubes.length) return;

        // 拖视角时不会编辑内容。普通选中只恢复少量真实 Cube，合并 chunk mesh 仍完整覆盖模型；
        // 临时隐藏这些真实 Cube 可以让选中态导航接近未选中态，避免原生选中 mesh/outline 参与每帧渲染。
        safe(() => {
            const candidates = state.settings.hide_restored_cubes_during_navigation
                ? (typeof Cube !== 'undefined' && Array.isArray(Cube.all) ? Cube.all : [])
                : getSelectedCubes();
            candidates.forEach(cube => {
                if (!cube || !cube.mesh) return;
                if (cube.mesh.visible === false) return;
                if (!state.settings.hide_restored_cubes_during_navigation && !hasVisibleChunkMeshForCube(cube)) return;
                const parent = cube.mesh.parent || null;
                const index = parent && parent.children ? parent.children.indexOf(cube.mesh) : -1;
                navigation_hidden_edit_cubes.push({ cube, mesh: cube.mesh, visible: cube.mesh.visible, parent, index });
                cube.mesh.visible = false;
                if (parent && parent.remove) parent.remove(cube.mesh);
            });
        });
        // 同时隐藏选中预览 mesh，因为快速代理拖动结束才用它，普通导航不需要。
        safe(() => {
            if (selection_preview_mesh) {
                const parent = selection_preview_mesh.parent || null;
                const index = parent && parent.children ? parent.children.indexOf(selection_preview_mesh) : -1;
                navigation_hidden_edit_cubes.push({ cube: null, mesh: selection_preview_mesh, visible: selection_preview_mesh.visible, parent, index });
                selection_preview_mesh.visible = false;
                if (parent && parent.remove) parent.remove(selection_preview_mesh);
            }
        });
    }

    function restoreRestoredCubesAfterNavigation() {
        if (!navigation_hidden_edit_cubes.length) return;
        navigation_hidden_edit_cubes.forEach(item => safe(() => {
            if (!item || !item.mesh) return;
            // selection_preview_mesh 之类没有 cube 的项直接恢复 visible。
            if (!item.cube) {
                restoreObjectToParent(item.mesh, item.parent, item.index);
                item.mesh.visible = item.visible;
                return;
            }
            // 已被插件 hide 的真实 Cube（empty_geometry/detach 路径）不要强行 visible=true，
            // 否则会出现“整模型一堆裸 cube 闪现”。
            if (state.hidden_cubes.has(item.cube)) return;
            restoreObjectToParent(item.mesh, item.parent, item.index);
            item.mesh.visible = item.visible;
        }));
        navigation_hidden_edit_cubes = [];
    }

    function restoreNavigationSelectionHelpers() {
        restoreRestoredCubesAfterNavigation();
        if (navigation_hidden_helpers.length) {
            navigation_hidden_helpers.forEach(item => safe(() => {
                if (!item || !item.obj) return;
                restoreObjectToParent(item.obj, item.parent, item.index);
                item.obj.visible = item.visible;
            }));
            navigation_hidden_helpers = [];
        }
        if (navigation_hidden_dom_overlays.length) {
            navigation_hidden_dom_overlays.forEach(item => safe(() => {
                if (!item || !item.node || !item.node.style) return;
                item.node.style.visibility = item.visibility;
                item.node.style.display = item.display;
            }));
            navigation_hidden_dom_overlays = [];
        }
        restoreNavigationPanels();
        restoreNavigationOutlinerNodes();
    }

    function applyNavigationPixelRatioReduction() {
        if (!state.settings.navigation_reduce_pixel_ratio || navigation_pixel_ratio_restore.length) return;
        const scale = Math.max(0.25, Math.min(1, Number(state.settings.navigation_pixel_ratio_scale) || 0.5));
        safe(() => {
            if (typeof Preview === 'undefined' || !Array.isArray(Preview.all)) return;
            Preview.all.forEach(preview => {
                const renderer = preview && preview.renderer;
                if (!renderer || typeof renderer.setPixelRatio !== 'function' || typeof renderer.setSize !== 'function') return;
                const currentPixelRatio = Number(renderer.getPixelRatio ? renderer.getPixelRatio() : 0) || Number(window.devicePixelRatio) || 1;
                const baseWidth = Math.max(1, Number(preview && preview.width) || Number(preview && preview.canvas && preview.canvas.width) || 1);
                const baseHeight = Math.max(1, Number(preview && preview.height) || Number(preview && preview.canvas && preview.canvas.height) || 1);
                navigation_pixel_ratio_restore.push({
                    renderer,
                    pixelRatio: currentPixelRatio,
                    preview,
                    width: baseWidth,
                    height: baseHeight
                });
                renderer.setPixelRatio(1);
                renderer.setSize(
                    Math.max(1, Math.round(baseWidth * scale)),
                    Math.max(1, Math.round(baseHeight * scale)),
                    false
                );
            });
        });
    }

    function restoreNavigationPixelRatio() {
        if (!navigation_pixel_ratio_restore.length) return;
        navigation_pixel_ratio_restore.forEach(item => safe(() => {
            if (!item || !item.renderer || typeof item.renderer.setPixelRatio !== 'function' || typeof item.renderer.setSize !== 'function') return;
            item.renderer.setPixelRatio(item.pixelRatio || Number(window.devicePixelRatio) || 1);
            item.renderer.setSize(Math.max(1, item.width || 1), Math.max(1, item.height || 1), false);
        }));
        navigation_pixel_ratio_restore = [];
    }

    function setNavigationDragActive(active) {
        const wasActive = navigation_drag_active;
        if (navigation_drag_active === active) return;
        navigation_drag_active = active;
        if (wasActive && !active) {
            const now = nowMs();
            navigation_drag_end_time = now;
            navigation_post_drag_skip_until = Math.max(navigation_post_drag_skip_until || 0, now + 260);
            mcmo_cube_collection_scan_time = Math.max(mcmo_cube_collection_scan_time || 0, now);
            navigation_click_suppress_until = 0;
        }
        if (active) {
            collapseStaleRestoredCubes('navigation_start');
            applyNavigationPixelRatioReduction();
            enterNavigationPreviewSelectionState();
            hideNavigationSelectionHelpers();
        } else {
            navigation_pointer_down = false;
            navigation_pointer_down_button = -1;
            flushDeferredNavigationSceneScale();
            restoreNavigationPixelRatio();
            restoreNavigationSelectionHelpers();
            exitNavigationPreviewSelectionState();
            navigation_active_preview = null;
            if (pending_edit_sync_cubes.size) {
                scheduleEditChunkSync([], Math.max(80, Number(state.settings.defer_chunk_sync_after_edit_ms) || 120), false);
            }
            if (smooth_edit_ui_patch && smooth_edit_ui_patch.dirty) {
                smooth_edit_ui_patch.dirty = false;
                scheduleSmoothEditUIFlush(state.settings.defer_selection_ui_after_pick_ms);
            }
        }
    }

    function enterNavigationPreviewSelectionState() {
        // 拖动视角期间把 Blockbench 选中状态临时清空，让原生 animate / 选择辅助 / Transformer 走
        // “未选中”路径，避免每帧执行选中相关同步。松手后立即恢复，因此对编辑工作流无影响。
        if (state.edit_mode) return;
        if (navigation_selection_stash) return;
        const cubeSelected = safe(() => (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) ? Cube.selected.slice() : null, null);
        const globalSelected = safe(() => (typeof selected !== 'undefined' && Array.isArray(selected)) ? selected.slice() : null, null);
        const outlinerSelected = safe(() => (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) ? Outliner.selected.slice() : null, null);
        const hasAny = (cubeSelected && cubeSelected.length) || (globalSelected && globalSelected.length) || (outlinerSelected && outlinerSelected.length);
        if (!hasAny) return;
        navigation_selection_stash = { cubeSelected, globalSelected, outlinerSelected };
        safe(() => {
            if (cubeSelected) cubeSelected.forEach(c => { if (c) c.selected = false; });
            if (globalSelected) globalSelected.forEach(c => { if (c) c.selected = false; });
            if (outlinerSelected) outlinerSelected.forEach(c => { if (c) c.selected = false; });
        });
        safe(() => { if (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) Cube.selected.length = 0; });
        safe(() => { if (typeof selected !== 'undefined' && Array.isArray(selected)) selected.length = 0; });
        safe(() => { if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) Outliner.selected.length = 0; });
    }

    function exitNavigationPreviewSelectionState() {
        const stash = navigation_selection_stash;
        if (!stash) return;
        navigation_selection_stash = null;
        safe(() => {
            if (stash.cubeSelected) stash.cubeSelected.forEach(c => { if (c) c.selected = true; });
            if (stash.globalSelected) stash.globalSelected.forEach(c => { if (c) c.selected = true; });
            if (stash.outlinerSelected) stash.outlinerSelected.forEach(c => { if (c) c.selected = true; });
        });
        safe(() => {
            if (stash.cubeSelected && typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) {
                Cube.selected.length = 0;
                stash.cubeSelected.forEach(c => { if (c) Cube.selected.push(c); });
            }
        });
        safe(() => {
            if (stash.globalSelected && typeof selected !== 'undefined' && Array.isArray(selected)) {
                selected.length = 0;
                stash.globalSelected.forEach(c => { if (c) selected.push(c); });
            }
        });
        safe(() => {
            if (stash.outlinerSelected && typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                Outliner.selected.length = 0;
                stash.outlinerSelected.forEach(c => { if (c) Outliner.selected.push(c); });
            }
        });
    }

    function flushDeferredNavigationSceneScale() {
        const controls = navigation_deferred_scene_scale_controls;
        navigation_deferred_scene_scale_controls = null;
        if (!controls || !navigation_perf_patch) return;
        const item = navigation_perf_patch.controlsItems.find(i => i.controls === controls);
        if (item && item.original) safe(() => item.original.call(controls));
    }

    function installNavigationLODListeners() {
        uninstallNavigationLODListeners();
        if (typeof document === 'undefined') return;
        const handler = e => {
            if (!state.enabled) return;
            handleNativePrecisionNavigationEvent(e);
            const type = e.type;
            if (mcmo_native_precision_bypass_active && isNativePrecisionToolSelected()) return;
        if (type === 'click') navigation_click_suppress_until = 0;
        if (isNativePrecisionToolSelected()) return;
        if ((type === 'pointermove' || type === 'mousemove') && Number(e.buttons || 0) === 0) {
                if (navigation_pointer_down || navigation_drag_active) {
                    navigation_pointer_down = false;
                    navigation_pointer_down_button = -1;
                    navigation_left_model_down = false;
                    setNavigationDragActive(false);
                }
                return;
            }
            if (type === 'pointerdown' || type === 'mousedown') {
                if (isPreviewCanvasEvent(e)) {
                    navigation_active_preview = getPreviewFromEvent(e) || navigation_active_preview;
                    const leftButton = Number(e.button || 0) === 0;
                    const overGizmo = !!getNativeGizmoAxis() || (state.edit_mode && leftButton && isPointerOnTransformGizmo(e));
                    if (state.edit_mode && leftButton && !e.altKey && overGizmo) return;
                    if (leftButton && !e.altKey && shouldBypassAsyncPickForNativeEditHandle(e)) return;
                    if (leftButton && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
                    navigation_left_model_down = false;
                    if (leftButton && !e.altKey && !isPreviewAreaSelectGesture(e)) {
                        if (!shouldBypassAsyncPickForNativeEditHandle(e)) {
                            navigation_left_model_down = !!pickCubeFromPointerEvent(e, false);
                            if (navigation_left_model_down) {
                                navigation_pointer_down = true;
                                navigation_pointer_down_x = Number(e.clientX || 0);
                                navigation_pointer_down_y = Number(e.clientY || 0);
                                navigation_pointer_down_button = 0;
                                return;
                            }
                        }
                    }
                    if (!(leftButton && overGizmo)) {
                        // 只记录“可能开始导航”的按下状态，不要在 pointerdown 立刻进入导航态。
                        // 代理点击选择 cube 也是左键 pointerdown；如果这里直接 setNavigationDragActive(true)，
                        // 一次普通选择就会被当成拖视角，甚至在 pointerup/click 被其它捕获逻辑处理后卡住。
                        navigation_pointer_down = true;
                        navigation_pointer_down_x = Number(e.clientX || 0);
                        navigation_pointer_down_y = Number(e.clientY || 0);
                        navigation_pointer_down_button = Number(e.button || 0);
                        // 中键/右键/Alt+左键基本确定是导航，可以立即进入加速路径；
                        // 普通左键必须等 mousemove 超过阈值后再进入，避免点击选中被当成拖视角。
                        if (!leftButton || e.altKey) {
                            setNavigationDragActive(true);
                        }
                    }
                }
            }
            if ((type === 'pointermove' || type === 'mousemove') && navigation_pointer_down && isPreviewCanvasEvent(e)) {
                navigation_active_preview = getPreviewFromEvent(e) || navigation_active_preview;
                const buttons = Number(e.buttons || 0);
                // pointerup/mouseup 可能被 async-pick 或原生工具链吃掉；如果当前没有任何按键，
                // 必须强制退出导航候选/导航态，否则选中 cube 后单纯移动鼠标也会继续转视角。
                if (buttons === 0) {
                    navigation_pointer_down = false;
                    navigation_pointer_down_button = -1;
                    navigation_left_model_down = false;
                    setNavigationDragActive(false);
                    return;
                }
                if (!navigation_drag_active) {
                    const dx = Number(e.clientX || 0) - navigation_pointer_down_x;
                    const dy = Number(e.clientY || 0) - navigation_pointer_down_y;
                    // 用 8px 阈值（64）。4px 太敏感，普通点击常常会因为手抖触发 nav drag，
                    // 这是"点击 cube 后误进入移动视角状态"的关键诱因之一。
                    const movedEnough = (dx * dx + dy * dy) >= 64;
                    const leftDown = navigation_pointer_down_button === 0;
                    if (!leftDown || e.altKey || movedEnough) {
                        setNavigationDragActive(true);
                    }
                }
            }
            if (type === 'pointerup' || type === 'mouseup' || type === 'click') {
                // 不再在 mouseleave 上退出导航：鼠标扫过旁边 UI 面板时会频繁触发，
                // 导致导航期间大纲/覆层被过早恢复，产生额外的 UI 重建和分层抖动。
                // pointerup 路径在 Blockbench/某些插件链中可能被吃掉或延迟，
                // 加上 click 兜底可以确保"点击 cube 后"一定会退出导航态，与"点击空白能停止"一致。
                navigation_pointer_down = false;
                navigation_pointer_down_button = -1;
                navigation_left_model_down = false;
                setNavigationDragActive(false);
                navigation_active_preview = null;
            }
            if (!state.settings.navigation_lod) return;
            if (type === 'wheel' || type === 'pointerdown' || type === 'mousedown' || (navigation_pointer_down && (type === 'pointermove' || type === 'mousemove'))) {
                triggerNavigationLOD();
                clearBlockbenchHoverState();
            }
        };
        ['pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup','click','wheel'].forEach(type => {
            document.addEventListener(type, handler, true);
            navigation_event_cleanups.push(() => document.removeEventListener(type, handler, true));
        });
    }

    function uninstallNavigationLODListeners() {
        navigation_event_cleanups.forEach(fn => safe(fn));
        navigation_event_cleanups = [];
        clearTimeout(navigation_lod_timer);
        clearTimeout(drag_synthetic_timer);
        if (drag_synthetic_raf) {
            if (drag_synthetic_raf.mcmo_render_frame_wait) drag_synthetic_raf = null;
            else cancelAnimationFrame(drag_synthetic_raf);
        }
        if (drag_autofit_raf) cancelAnimationFrame(drag_autofit_raf);
        drag_synthetic_timer = null;
        drag_synthetic_raf = null;
        drag_autofit_raf = null;
        drag_autofit_window_start = 0;
        drag_autofit_frames = 0;
        drag_autofit_dispatches = 0;
        drag_match_last_frame = 0;
        drag_match_frame_ema = 16.7;
        drag_match_stable_count = 0;
        drag_synthetic_last_event = null;
        navigation_lod_active = false;
        navigation_blank_active = false;
        navigation_pointer_down = false;
        navigation_pointer_down_button = -1;
        setNavigationDragActive(false);
        forceRestoreNavigationOutlinerNodes();
    }
