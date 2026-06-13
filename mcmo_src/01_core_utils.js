    function log() {
        if (state.settings.log_debug) console.log('[MCMO]', ...arguments);
    }

    function quick(message, time) {
        if (typeof Blockbench !== 'undefined' && Blockbench.showQuickMessage) {
            Blockbench.showQuickMessage(message, time || 2400);
        } else {
            console.log('[MCMO]', message);
        }
    }

    function safe(fn, fallback) {
        try { return fn(); } catch (err) { console.warn('[MCMO]', err); return fallback; }
    }

    function getTHREE() {
        return typeof THREE !== 'undefined' ? THREE : null;
    }

    function nowMs() {
        return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    }

    function normalizeDelay(delay) {
        return Math.max(0, Number(delay) || 0);
    }

    function getNavigationWorkDeferDelay(fallback) {
        const now = nowMs();
        if (navigation_drag_active) return Math.max(80, Number(fallback) || 120);
        const until = Number(navigation_post_drag_skip_until || 0);
        if (now < until) return Math.max(20, Math.min(260, until - now + 40));
        return 0;
    }

    function cancelTimer(timer) {
        if (timer) clearTimeout(timer);
        return null;
    }

    function cancelFrame(frame) {
        if (frame) cancelAnimationFrame(frame);
        return null;
    }

    function stopEvent(event) {
        if (!event) return;
        if (event.preventDefault) event.preventDefault();
        if (event.stopImmediatePropagation) event.stopImmediatePropagation();
        else if (event.stopPropagation) event.stopPropagation();
    }

    function addListener(event, callback) {
        if (typeof Blockbench !== 'undefined' && Blockbench.on) {
            safe(() => Blockbench.on(event, callback));
            listeners.push({ event, callback });
        }
    }

    function removeListeners() {
        if (typeof Blockbench !== 'undefined' && Blockbench.removeListener) {
            listeners.forEach(l => safe(() => Blockbench.removeListener(l.event, l.callback)));
        }
        listeners = [];
    }

    function isMeshEditingSelectionActive() {
        return !!safe(() => {
            const meshSelected = typeof Mesh !== 'undefined' && Array.isArray(Mesh.selected) && Mesh.selected.length > 0;
            const splineSelected = typeof SplineMesh !== 'undefined' && Array.isArray(SplineMesh.selected) && SplineMesh.selected.length > 0;
            return meshSelected || splineSelected;
        }, false);
    }

    function isCubeEditContextActive() {
        return !!(state.enabled && state.edit_mode && !isMeshEditingSelectionActive());
    }

    function isAnimationModeActive() {
        return !!safe(() => typeof Modes !== 'undefined' && (Modes.animate || Modes.id === 'animate'), false);
    }

    function isPaintModeActive() {
        return !!safe(() => typeof Modes !== 'undefined' && (Modes.paint || Modes.id === 'paint'), false);
    }

    function isDisplayModeActive() {
        return !!safe(() => typeof Modes !== 'undefined' && (Modes.display || Modes.id === 'display'), false);
    }

    function isVisibilityParentNode(node) {
        return !!(node && ((typeof Group !== 'undefined' && node instanceof Group) || node.type === 'group' || node.children));
    }

    function isCubeEffectivelyVisible(cube) {
        if (!cube || cube.visibility === false) return false;
        let parent = cube.parent;
        let guard = 0;
        while (parent && guard++ < 64) {
            if (parent.visibility === false) return false;
            if (!isVisibilityParentNode(parent)) break;
            parent = parent.parent;
        }
        return true;
    }

    function getDisplayBase() {
        if (!isDisplayModeActive()) return null;
        return safe(() => {
            if (typeof Project !== 'undefined' && Project.model_3d && Project.model_3d.parent) {
                const parent = Project.model_3d.parent;
                if (parent.name === 'display_base') return parent;
            }
            const scene = getPreviewScene();
            if (!scene) return null;
            let found = null;
            scene.traverse(child => {
                if (!found && child.name === 'display_base') found = child;
            });
            return found;
        }, null);
    }

    function shouldUsePaintModeNativeBypass() {
        return !!(state.enabled && isPaintModeActive());
    }

    function shouldUseAnimationProxyMode() {
        return !!(state.enabled && state.settings.animation_proxy_enabled && isAnimationModeActive());
    }

    function shouldBuildAnimationProxyMode() {
        return !!(state.settings.animation_proxy_enabled && isAnimationModeActive());
    }

    function shouldUseRaycasterPatch() {
        if (isPaintModeActive() || isDisplayModeActive()) return false;
        // Legacy compatibility patch: 只在查看代理路径下启用，避免编辑态继续改写全局拾取行为。
        if (shouldUseAnimationProxyMode()) return false;
        return !!(state.enabled && (!state.edit_mode || isCubeEditContextActive()) && (state.settings.aggressive_suppress_cube_highlights || state.settings.patch_raycaster_skip_hidden));
    }

    function shouldUseCubeHighlightPatch() {
        if (isPaintModeActive() || isDisplayModeActive()) return false;
        // Legacy compatibility patch: 编辑态优先让 Blockbench 原生高亮接管。
        if (shouldUseAnimationProxyMode()) return false;
        return !!(state.enabled && (!state.edit_mode || isCubeEditContextActive()) && (state.settings.aggressive_suppress_cube_highlights || shouldUseSmoothEditOperationPatch() || state.settings.patch_cube_highlight));
    }

    function shouldUseHighlightErrorSuppressor() {
        if (shouldUseAnimationProxyMode()) return false;
        return !!(state.enabled && (!state.edit_mode || isCubeEditContextActive()) && state.settings.suppress_highlight_errors);
    }

    function shouldUseNavigationPatches() {
        if (isPaintModeActive() || isDisplayModeActive()) return false;
        // Navigation patch 属于高风险 legacy 路径，只在纯代理浏览阶段启用。
        // 例外：大纲冻结只影响导航期 DOM，不改变编辑语义；选中 cube 进入 edit_mode 后也应继续生效。
        if (shouldUseAnimationProxyMode()) return false;
        if (!state.enabled || (state.edit_mode && !isCubeEditContextActive())) return false;
        if (state.settings.hide_outliner_during_navigation || state.settings.hide_outliner_nodes_during_navigation) return true;
        return !!(state.enabled && (state.settings.aggressive_suppress_cube_highlights || !state.edit_mode) && (
            state.settings.navigation_lod
            || state.settings.navigation_blank
            || state.settings.defer_scene_scale_during_navigation
            || state.settings.navigation_render_selected_only
            || state.settings.hide_selection_helpers_during_navigation
            || state.settings.hide_restored_cubes_during_navigation
            || state.settings.hide_outliner_nodes_during_navigation
        ));
    }

    function shouldUseNavigationEventListeners() {
        if (isPaintModeActive() || isDisplayModeActive()) return false;
        if (shouldUseAnimationProxyMode()) return false;
        if (!state.enabled || (state.edit_mode && !isCubeEditContextActive())) return false;
        if (state.settings.hide_outliner_during_navigation || state.settings.hide_outliner_nodes_during_navigation) return true;
        return !!(state.enabled && (state.settings.aggressive_suppress_cube_highlights || !state.edit_mode) && (
            state.settings.navigation_lod
            || state.settings.navigation_blank
            || state.settings.defer_scene_scale_during_navigation
            || state.settings.navigation_render_selected_only
            || state.settings.hide_selection_helpers_during_navigation
            || state.settings.hide_restored_cubes_during_navigation
            || state.settings.hide_outliner_nodes_during_navigation
        ));
    }

    function shouldUseHoverSuppression() {
        if (isPaintModeActive() || isDisplayModeActive()) return false;
        // Hover suppression 会直接改写 Blockbench 原生 hover/picking 链路。
        // 编辑态默认关闭，避免与 native shell 编辑冲突。
        if (shouldUseAnimationProxyMode()) return false;
        return !!(state.enabled && (!state.edit_mode || isCubeEditContextActive()) && (state.settings.aggressive_suppress_cube_highlights || shouldUseSmoothEditOperationPatch() || !state.edit_mode) && (
            state.settings.suppress_hover_mousemove
            || state.settings.suppress_hover_pointermove
            || state.settings.suppress_hover_pointerover
            || state.settings.throttle_drag_mousemove
            || state.settings.synthetic_drag_move
        ));
    }

    function shouldUseAsyncPick() {
        if (isPaintModeActive() || isDisplayModeActive()) return false;
        if (shouldUseAnimationProxyMode()) return false;
        return !!(state.enabled && state.settings.async_pick_enabled && (!state.edit_mode || isCubeEditContextActive()));
    }

    function shouldUsePaintModePerfPatch() {
        return !!(state.enabled && isPaintModeActive());
    }

    function shouldUseLegacyCompatibilityPatches() {
        return shouldUseRaycasterPatch()
            || shouldUseCubeHighlightPatch()
            || shouldUseHighlightErrorSuppressor()
            || shouldUseNavigationPatches()
            || shouldUseHoverSuppression();
    }

    function shouldUseExperimentalFastMove() {
        return !!(isCubeEditContextActive() && state.settings.fast_move_proxy_enabled);
    }

    function shouldUseEditDragThrottle() {
        return !!(isCubeEditContextActive() && state.settings.edit_drag_throttle);
    }

    function shouldUseNativeEditStateTracker() {
        return !!(isCubeEditContextActive() && isSmoothEditOperationMode());
    }

    function isEditingModifierActive(event) {
        return !!(event && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.ctrlOrCmd));
    }

    function isSmoothEditOperationMode() {
        return state.settings.edit_operation_mode !== 'compatible';
    }

    function shouldUseSmoothEditOperationPatch() {
        return !!(isCubeEditContextActive() && isSmoothEditOperationMode());
    }

    function isNativeTransformInteractionActive() {
        return !!(edit_transform_active || native_edit_transform_active || safe(() => {
            if (typeof PointerTarget !== 'undefined' && PointerTarget && PointerTarget.types && PointerTarget.active === PointerTarget.types.gizmo_transform) return true;
            if (typeof Transformer !== 'undefined' && Transformer) {
                return !!(Transformer.dragging || Transformer.was_clicked || Transformer.axis && (Transformer.hoverAxis || Transformer.selectedAxis || Transformer.selected_axis));
            }
            return false;
        }, false));
    }

    function isNativeTransformDragStateActive() {
        return !!(edit_transform_active || native_edit_transform_active || safe(() => {
            if (typeof PointerTarget !== 'undefined' && PointerTarget && PointerTarget.types && PointerTarget.active === PointerTarget.types.gizmo_transform) return true;
            if (typeof Transformer !== 'undefined' && Transformer) return !!Transformer.dragging;
            return false;
        }, false));
    }

    function isTransformGizmoHoverStateActive(event) {
        return !!safe(() => {
            if (typeof PointerTarget !== 'undefined' && PointerTarget && PointerTarget.types && PointerTarget.active === PointerTarget.types.gizmo_transform) return true;
            const transformer = (typeof Transformer !== 'undefined' && Transformer) ? Transformer : null;
            if (transformer) {
                if (transformer.dragging || transformer.was_clicked) return true;
                if (transformer.hoverAxis || transformer.hover_axis || transformer.selectedAxis || transformer.selected_axis) return true;
                if (event && Number(event.buttons || 0) !== 0 && transformer.axis) return true;
            }
            const hovered = [];
            if (typeof Canvas !== 'undefined') hovered.push(Canvas.hovered, Canvas.hovered_element, Canvas.hovered_object);
            if (typeof Preview !== 'undefined' && Preview.selected) hovered.push(Preview.selected.hovered);
            for (const obj of hovered) {
                if (!obj) continue;
                if (obj.dragging || obj.active || obj.hovered || obj.selected_axis || obj.selectedAxis || obj.hover_axis || obj.hoverAxis) return true;
                const name = String(obj.name || obj.type || obj.uuid || '').toLowerCase();
                if (name.includes('gizmo') || name.includes('transform') || name.includes('axis') || name.includes('arrow')) return true;
                const ud = obj.userData;
                if (ud) {
                    if (ud.gizmo || ud.transform || ud.axis || ud.is_gizmo || ud.isTransformControl) return true;
                    const udName = String(ud.name || ud.type || '').toLowerCase();
                    if (udName.includes('gizmo') || udName.includes('transform') || udName.includes('axis') || udName.includes('arrow')) return true;
                }
            }
            return false;
        }, false);
    }

    function isPointerOnTransformGizmo(event, directOnly) {
        return !!safe(() => {
            if (!event || typeof Transformer === 'undefined' || !Transformer) return false;
            if (!directOnly && isTransformGizmoHoverStateActive(event)) return true;
            const THREE = getTHREE();
            const camera = safe(() => Transformer.camera, null) || getPreviewCamera();
            if (!THREE || !camera) return false;
            let pickers = [];
            safe(() => {
                if (!Transformer.children || !Transformer.children.length) return;
                let gizmos = Transformer.children.filter(child => child && child.pickers && child.visible !== false);
                if (!gizmos.length) gizmos = Transformer.children.filter(child => child && child.pickers);
                gizmos.forEach(gizmo => {
                    if (gizmo.pickers && gizmo.pickers.children && gizmo.pickers.children.length) {
                        pickers.push(...gizmo.pickers.children);
                    }
                });
            });
            if (!pickers.length) {
                const mode = safe(() => Transformer.object && Transformer.object[Transformer.mode], null)
                    || safe(() => Transformer.children && Transformer.children.find(child => child && child.pickers), null);
                pickers = mode && mode.pickers && mode.pickers.children || [];
            }
            if (!pickers.length) return false;
            const canvas = (event.currentTarget && event.currentTarget.getBoundingClientRect) ? event.currentTarget
                : (event.target && event.target.getBoundingClientRect) ? event.target
                : (typeof Preview !== 'undefined' && Preview.selected && Preview.selected.canvas) ? Preview.selected.canvas
                : null;
            if (!canvas || !canvas.getBoundingClientRect) return false;
            const rect = canvas.getBoundingClientRect();
            if (!rect || !rect.width || !rect.height) return false;
            const pointer = new THREE.Vector2(
                ((Number(event.clientX || 0) - rect.left) / Math.max(1, rect.width)) * 2 - 1,
                -((Number(event.clientY || 0) - rect.top) / Math.max(1, rect.height)) * 2 + 1
            );
            const raycaster = new THREE.Raycaster();
            raycaster.setFromCamera(pointer, camera);
            const hits = raycaster.intersectObjects(pickers, true);
            return !!(hits && hits.length);
        }, false);
    }

    function applyCompatibilitySafeSettings() {
        // 平衡策略：浏览阶段允许性能补丁，编辑阶段仍由 shouldUse* helpers 自动旁路这些补丁。
        // 代理始终保持 non-interactive，避免 merged mesh 重新进入 Blockbench 原生拾取真值链路。
        state.settings.disable_proxy_raycast = true;
        if (!['visible', 'empty_geometry', 'material', 'detach'].includes(state.settings.hide_mode)) {
            state.settings.hide_mode = 'empty_geometry';
        }
        if (state.settings.hide_mode === 'empty_geometry') {
            state.settings.detach_empty_geometry_meshes = true;
        }
        if (state.settings.uv_panel_enabled_when_optimized === undefined && state.settings.limit_uv_all_elements_when_optimized === false) {
            state.settings.uv_panel_enabled_when_optimized = true;
        }
        state.settings.static_outliner_when_inactive = false;
        // 1.3 正式版不再暴露普通分 chunk 模式；旧配置里的 group/material 会统一回到稳定 root 路径。
        state.settings.chunk_mode = 'root';
        if (!['simple', 'culled_faces'].includes(state.settings.build_mode)) state.settings.build_mode = 'culled_faces';
        if (!['smooth', 'compatible'].includes(state.settings.edit_operation_mode)) state.settings.edit_operation_mode = 'smooth';
        state.settings.edit_restore_depth = Math.max(0, Math.min(4, Number(state.settings.edit_restore_depth) || 0));
        state.settings.uv_panel_selected_cube_limit = Math.max(1, Math.min(16, Number(state.settings.uv_panel_selected_cube_limit) || 5));
        state.settings.navigation_pixel_ratio_scale = Math.max(0.35, Math.min(1, Number(state.settings.navigation_pixel_ratio_scale) || 0.5));
        state.settings.undo_render_cache_steps = Math.max(0, Math.min(5, Number(state.settings.undo_render_cache_steps) || 3));
        state.settings.undo_render_cache_max_bytes = Math.max(67108864, Math.min(268435456, Number(state.settings.undo_render_cache_max_bytes) || 268435456));
        state.settings.undo_render_cache_max_snapshot_bytes = Math.max(33554432, Math.min(134217728, Number(state.settings.undo_render_cache_max_snapshot_bytes) || 134217728));
        // 默认优先保留模型正常显示，使用 UI 静态化而不是降画质/隐藏模型来优化导航。
        if (state.settings.navigation_blank) state.settings.navigation_lod = true;
    }

    function syncRuntimeHooks() {
        syncDisplayModeNativeBypass();
        syncPaintModeNativeBypass();
        installToolSelectPatch();
        syncNativePrecisionToolBypass();
        syncPrecisionToolState();
        const precisionRuntimeBypass = mcmo_native_precision_bypass_active && isNativePrecisionToolSelected();
        if (display_mode_native_bypass_active) return;
        if (paint_mode_native_bypass_active) return;
        const animationProxyRuntime = !precisionRuntimeBypass && shouldUseAnimationProxyMode();

        if (animationProxyRuntime) uninstallNavigationPerfPatch();
        else uninstallAnimationRaycastPatch();

        if (!precisionRuntimeBypass && shouldUseRaycasterPatch()) installRaycasterPatch();
        else uninstallRaycasterPatch();

        if (!precisionRuntimeBypass && shouldUseCubeHighlightPatch()) installCubeHighlightPatch();
        else uninstallCubeHighlightPatch();

        if (precisionRuntimeBypass || !shouldUsePaintModePerfPatch()) uninstallPaintModePerfPatch();

        if (shouldUseHighlightErrorSuppressor()) installHighlightErrorSuppressor();
        else uninstallHighlightErrorSuppressor();

        if (shouldUseNavigationPatches() || precisionRuntimeBypass) {
            installNavigationPerfPatch();
        } else {
            uninstallNavigationPerfPatch();
        }

        if (!precisionRuntimeBypass && shouldUseNavigationEventListeners()) installNavigationLODListeners();
        else uninstallNavigationLODListeners();

        if (state.enabled) ensureNavigationOutlinerNodeStyle();
        else removeNavigationOutlinerNodeStyle();

        if (!precisionRuntimeBypass && shouldUseHoverSuppression()) installHoverMousemoveSuppressor();
        else uninstallHoverMousemoveSuppressor();

        if (!precisionRuntimeBypass && shouldUseAsyncPick()) installAsyncPickClickHandler();
        else uninstallAsyncPickClickHandler();

        if (animationProxyRuntime) {
            installAnimationRaycastPatch();
            installAnimationSyncPatch();
        } else {
            uninstallAnimationRaycastPatch();
            uninstallAnimationSyncPatch();
        }

        if (state.enabled && state.settings.precision_tool_raycast_optimization && !isNativePrecisionToolSelected()) installPrecisionToolRaycastPatch();
        else uninstallPrecisionToolRaycastPatch();

        if (shouldUseExperimentalFastMove() || shouldUseEditDragThrottle() || shouldUseNativeEditStateTracker()) installEditDragThrottleListeners();
        else uninstallEditDragThrottleListeners();

        if (isCubeEditContextActive()) installSmoothEditUIPatch();
        else uninstallSmoothEditUIPatch();

        if (isCubeEditContextActive()) installSmoothUpdateSelectionPatch();
        else uninstallSmoothUpdateSelectionPatch();

        if (isCubeEditContextActive()) installSmoothTickUpdatesPatch();
        else uninstallSmoothTickUpdatesPatch();

        uninstallToolTooltipLayoutPatch();

        uninstallStaticOutlinerPatch();

        if (state.enabled && state.settings.uv_panel_enabled_when_optimized !== true) installUVAllElementsLimitPatch();
        else uninstallUVAllElementsLimitPatch();

        if (isCubeEditContextActive()) installSmoothInterfacePatch();
        else uninstallSmoothInterfacePatch();

        if (isCubeEditContextActive()) installUVSelectionContextPatch();
        else uninstallUVSelectionContextPatch();

        if (isCubeEditContextActive()) installTransformGizmoAreaSelectGuardPatch();
        else uninstallTransformGizmoAreaSelectGuardPatch();

        if (isCubeEditContextActive() && isSmoothEditOperationMode()) installTransformGizmoDragHoverMutePatch();
        else uninstallTransformGizmoDragHoverMutePatch();

        if (isCubeEditContextActive() && isSmoothEditOperationMode()) installTransformGizmoRectCachePatch();
        else uninstallTransformGizmoRectCachePatch();

        if (isCubeEditContextActive() && isSmoothEditOperationMode()) installNativeTransformFollowListener();
        else uninstallNativeTransformFollowListener();

        if (isCubeEditContextActive() && isSmoothEditOperationMode()) installCursorTooltipDragPatch();
        else uninstallCursorTooltipDragPatch();

        uninstallTransformGizmoHoverPatch();

        if (!precisionRuntimeBypass && shouldUsePaintModePerfPatch()) installPaintModePerfPatch();

        log('runtime hooks', {
            edit_mode: state.edit_mode,
            async_pick: shouldUseAsyncPick(),
            animation_proxy: shouldUseAnimationProxyMode(),
            legacy_patches: shouldUseLegacyCompatibilityPatches(),
            experimental_fast_move: shouldUseExperimentalFastMove(),
            legacy_edit_drag: shouldUseEditDragThrottle()
        });
    }

    function updateView() {
        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.all) {
                Preview.all.forEach(p => p.render && p.render());
            }
        });
    }

    function scheduleViewUpdate() {
        if (deferred_view_update_raf) return;
        deferred_view_update_raf = requestAnimationFrame(() => {
            deferred_view_update_raf = null;
            updateView();
        });
    }

    function refreshOutlinerSelectionStateNow() {
        const now = nowMs();
        static_outliner_force_until = Math.max(static_outliner_force_until || 0, now + 180);
        safe(() => {
            if (typeof Outliner === 'undefined' || !Outliner) return;
            syncOutlinerSelectionFlagsAndDom();
            if (typeof Outliner.updateSelection === 'function') Outliner.updateSelection();
            const vue = Outliner.vue;
            if (vue && typeof vue.$forceUpdate === 'function') vue.$forceUpdate();
            syncOutlinerSelectionFlagsAndDom();
        });
    }

    function syncOutlinerSelectionFlagsAndDom() {
        safe(() => {
            if (typeof Project === 'undefined' || !Project) return;
            const selectedElements = Array.isArray(Project.selected_elements) ? new Set(Project.selected_elements) : new Set();
            const selectedGroups = (typeof Group !== 'undefined' && Array.isArray(Group.multi_selected)) ? new Set(Group.multi_selected) : new Set();
            if (Array.isArray(Project.elements)) {
                Project.elements.forEach(element => {
                    if (element && element.selected !== selectedElements.has(element)) element.selected = selectedElements.has(element);
                });
            }
            if (typeof Group !== 'undefined' && Array.isArray(Group.all)) {
                Group.all.forEach(group => {
                    if (group && group.selected !== selectedGroups.has(group)) group.selected = selectedGroups.has(group);
                });
            }
            if (typeof document === 'undefined') return;
            const selectedUuids = new Set();
            selectedElements.forEach(element => { if (element && element.uuid) selectedUuids.add(element.uuid); });
            selectedGroups.forEach(group => { if (group && group.uuid) selectedUuids.add(group.uuid); });
            document.querySelectorAll('#cubes_list .outliner_node > .outliner_object.selected').forEach(row => {
                const node = row && row.parentElement;
                if (!node || !node.id || selectedUuids.has(node.id)) return;
                row.classList.remove('selected');
            });
            selectedUuids.forEach(uuid => {
                const node = document.getElementById(uuid);
                const row = node && node.querySelector && node.querySelector(':scope > .outliner_object');
                if (row && !row.classList.contains('selected')) row.classList.add('selected');
            });
        });
    }

    function scheduleOutlinerUpdate(delay) {
        const wait = Math.max(0, Number(delay) || 0);
        static_outliner_force_until = Math.max(static_outliner_force_until || 0, nowMs() + wait + 120);
        refreshOutlinerSelectionStateNow();
        clearTimeout(deferred_outliner_update_timer);
        deferred_outliner_update_timer = setTimeout(() => {
            deferred_outliner_update_timer = null;
            if (navigation_drag_active || edit_drag_outliner_frozen) {
                scheduleOutlinerUpdate(Math.max(80, Number(state.settings.defer_selection_ui_after_pick_ms) || 120));
                return;
            }
            refreshOutlinerSelectionStateNow();
            safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
            flushStaticOutliner();
        }, wait);
    }

    function scheduleUpdateTimer(callback, delay) {
        update_timer = cancelTimer(update_timer);
        update_timer = setTimeout(() => {
            update_timer = null;
            callback();
        }, normalizeDelay(delay));
    }

    function cancelUpdateTimer() {
        update_timer = cancelTimer(update_timer);
    }
