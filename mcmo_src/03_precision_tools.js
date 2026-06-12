    function isVertexSnapToolActive() {
        return !!safe(() => {
            if (!state.enabled || !state.settings.precision_tool_raycast_optimization || !isCubeEditContextActive()) return false;
            if (typeof Toolbox !== 'undefined' && Toolbox.selected && Toolbox.selected.id === 'vertex_snap_tool') return false;
            return typeof Vertexsnap !== 'undefined' && Vertexsnap && Array.isArray(Vertexsnap.elements_with_vertex_gizmos) && Vertexsnap.elements_with_vertex_gizmos.length > 0;
        }, false);
    }

    function isKnifeToolActive() {
        return !!safe(() => {
            if (!state.enabled || !state.settings.precision_tool_raycast_optimization || !isCubeEditContextActive()) return false;
            if (typeof Toolbox !== 'undefined' && Toolbox.selected && Toolbox.selected.id === 'knife_tool') return false;
            return typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current;
        }, false);
    }

    function isNativePrecisionToolSelected() {
        return !!safe(() => {
            if (!state.enabled) return false;
            if (typeof Toolbox === 'undefined' || !Toolbox.selected || !Toolbox.selected.id) return false;
            return Toolbox.selected.id === 'vertex_snap_tool' || Toolbox.selected.id === 'knife_tool';
        }, false);
    }

    function getNativePrecisionToolId() {
        return safe(() => typeof Toolbox !== 'undefined' && Toolbox.selected && Toolbox.selected.id || '', '');
    }

    function isNativePrecisionToolId(id) {
        return id === 'vertex_snap_tool' || id === 'knife_tool';
    }

    function flushDeferredSelectionUpdateNow(options) {
        clearTimeout(deferred_update_selection_timer);
        deferred_update_selection_timer = null;
        if (options) deferred_update_selection_options = Object.assign({}, deferred_update_selection_options || {}, options || {});
        const opts = deferred_update_selection_options || {};
        deferred_update_selection_options = null;
        if (smooth_update_selection_patch && smooth_update_selection_patch.original) {
            safe(() => callOriginalUpdateSelection(Object.assign({
                __mcmo_force_now: true,
                __mcmo_allow_highlights: true
            }, opts)));
        } else {
            safe(() => typeof window !== 'undefined' && typeof window.updateSelection === 'function' && window.updateSelection(opts));
            safe(() => typeof Canvas !== 'undefined' && Canvas.updateSelection && Canvas.updateSelection(opts));
        }
    }

    function refreshNativeVertexSnapSelection() {
        if (!isCubeEditContextActive() || !mcmo_native_precision_bypass_active || getNativePrecisionToolId() !== 'vertex_snap_tool') return;
        if (mcmo_native_precision_selection_refreshing) return;
        mcmo_native_precision_selection_refreshing = true;
        try {
            restoreSmoothUVPanelAfterSuppress();
            clearTimeout(deferred_update_selection_timer);
            deferred_update_selection_timer = null;
            deferred_update_selection_options = null;
            safe(() => {
                if (typeof Vertexsnap !== 'undefined' && Vertexsnap && typeof Vertexsnap.select === 'function') Vertexsnap.select();
            });
            scheduleViewUpdate();
        } finally {
            mcmo_native_precision_selection_refreshing = false;
        }
    }

    function exitNativePrecisionBypassNow() {
        clearTimeout(mcmo_native_precision_exit_timer);
        mcmo_native_precision_exit_timer = null;
        clearTimeout(mcmo_native_precision_navigation_wheel_timer);
        mcmo_native_precision_navigation_wheel_timer = null;
        const shouldRestoreOptimizedView = !!(state.enabled || mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized);
        setNativePrecisionNavigationProxy(false);
        forceRestoreNativePrecisionVisibleCubes();
        uninstallNativePrecisionNavigationListener();
        uninstallNativePrecisionControlsListener();
        uninstallNativePrecisionNavigationRaycastSuppressor();
        mcmo_native_precision_bypass_active = false;
        mcmo_last_native_precision_tool_id = '';
        mcmo_native_precision_camera_signature = '';
        mcmo_native_precision_camera_values = null;
        mcmo_native_precision_camera_change_time = 0;
        mcmo_native_precision_runtime_dirty = false;
        mcmo_native_precision_runtime_suspended = false;
        clearTimeout(deferred_update_selection_timer);
        deferred_update_selection_timer = null;
        deferred_update_selection_options = null;
        if (!shouldRestoreOptimizedView || isNativePrecisionToolId(getNativePrecisionToolId()) || mcmo_native_precision_reoptimizing) return;
        restoreOptimizedViewAfterNativePrecisionBypass();
    }

    function restoreOptimizedViewAfterNativePrecisionBypass() {
        const hasReusableRuntime = !!(state.optimized_meshes && state.optimized_meshes.length && state.chunks && state.chunks.size);
        if (!hasReusableRuntime) {
            mcmo_native_precision_reoptimizing = true;
            try {
                state.enabled = false;
                optimizeModel(true);
                mcmo_native_precision_was_optimized = false;
                syncRuntimeHooks();
            } finally {
                mcmo_native_precision_reoptimizing = false;
            }
            return;
        }
        const scene = getPreviewScene();
        state.optimized_meshes.forEach(mesh => safe(() => {
            if (!mesh) return;
            if (!mesh.parent && scene) scene.add(mesh);
            mesh.visible = true;
            if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
        }));
        const selectedSet = new Set(getEffectiveSelectedCubesForMCMO());
        const cubesToHide = [];
        if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
            Cube.all.forEach(cube => {
                if (!cube || !cube.mesh || selectedSet.has(cube)) return;
                cubesToHide.push(cube);
            });
        }
        cubesToHide.forEach(hideCube);
        state.enabled = true;
        state.edit_mode = selectedSet.size > 0;
        mcmo_native_precision_was_optimized = false;
        mcmo_native_precision_runtime_dirty = false;
        mcmo_native_precision_runtime_suspended = false;
        scheduleDetachGuard(800);
        cancelAsyncPickIndexRebuildQueue(true);
        async_pick_index = null;
        scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        flushVertexSnapDirtyCubesIntoOptimizedMesh();
        syncRuntimeHooks();
        scheduleViewUpdate();
        captureMCMORuntime(null);
    }

    function enterDisplayModeNativeBypass() {
        if (display_mode_native_bypass_active || !state.enabled) return;
        display_mode_native_bypass_active = true;
        display_mode_was_optimized = true;
        cancelUpdateTimer();
        cancelEditChunkSync();
        restoreSmoothUVPanelAfterSuppress();
        clearTimeout(deferred_update_selection_timer);
        deferred_update_selection_timer = null;
        deferred_update_selection_options = null;
        disposeSelectionPreviewMesh();
        disposeLightweightHoverHighlight();
        clearBlockbenchHoverState();
        uninstallPrecisionToolRaycastPatch();
        uninstallRaycasterPatch();
        uninstallCubeHighlightPatch();
        uninstallPaintModeRaycastPatch();
        uninstallPaintModePerfPatch();
        uninstallHoverMousemoveSuppressor();
        uninstallAsyncPickClickHandler();
        uninstallNavigationLODListeners();
        uninstallNavigationPerfPatch();
        uninstallAnimationRaycastPatch();
        uninstallEditDragThrottleListeners();
        uninstallSmoothEditUIPatch();
        uninstallSmoothUpdateSelectionPatch();
        uninstallSmoothTickUpdatesPatch();
        uninstallSmoothInterfacePatch();
        uninstallUVSelectionContextPatch();
        uninstallTransformGizmoAreaSelectGuardPatch();
        uninstallTransformGizmoDragHoverMutePatch();
        uninstallTransformGizmoRectCachePatch();
        uninstallTransformGizmoHoverPatch();
        uninstallHighlightErrorSuppressor();
        restoreAllCubes();
        disposeOptimizedMeshes();
        ensureDisplayModeNativeModelAttached();
        state.edit_mode = false;
        cancelAsyncPickIndexRebuildQueue(true);
        async_pick_index = null;
        last_async_pick_index = null;
        updateView();
    }

    function exitDisplayModeNativeBypass() {
        if (!display_mode_native_bypass_active) return;
        display_mode_native_bypass_active = false;
        disposeLightweightHoverHighlight();
        clearBlockbenchHoverState();
        if (!display_mode_was_optimized || isDisplayModeActive() || isPaintModeActive() || isNativePrecisionToolSelected() || mcmo_native_precision_reoptimizing) return;
        display_mode_was_optimized = false;
        mcmo_native_precision_reoptimizing = true;
        try {
            optimizeModel(true);
            syncRuntimeHooks();
        } finally {
            mcmo_native_precision_reoptimizing = false;
        }
    }

    function syncDisplayModeNativeBypass() {
        if (!state.enabled && !display_mode_native_bypass_active) {
            display_mode_was_optimized = false;
            return;
        }
        if (state.enabled && isDisplayModeActive()) {
            enterDisplayModeNativeBypass();
            ensureDisplayModeNativeModelAttached();
        } else if (display_mode_native_bypass_active) {
            exitDisplayModeNativeBypass();
        }
    }

    function ensureDisplayModeNativeModelAttached() {
        if (!isDisplayModeActive()) return false;
        return !!safe(() => {
            const modelRoot = typeof Project !== 'undefined' && Project && Project.model_3d;
            if (!modelRoot) return false;
            const displayBase = getDisplayBase();
            if (displayBase && modelRoot.parent !== displayBase) {
                displayBase.add(modelRoot);
                modelRoot.position.set(0, -8, 0);
            }
            if (typeof modelRoot.updateMatrix === 'function') modelRoot.updateMatrix();
            if (typeof modelRoot.updateMatrixWorld === 'function') modelRoot.updateMatrixWorld(true);
            if (displayBase && typeof displayBase.updateMatrixWorld === 'function') displayBase.updateMatrixWorld(true);
            return true;
        }, false);
    }

    function enterPaintModeNativeBypass() {
        if (paint_mode_native_bypass_active || !state.enabled) return;
        paint_mode_native_bypass_active = true;
        cancelUpdateTimer();
        cancelEditChunkSync();
        if (state.edit_mode || (mcmo_restored_cubes && mcmo_restored_cubes.size)) {
            optimizeModel(true);
        }
        restoreSmoothUVPanelAfterSuppress();
        clearTimeout(deferred_update_selection_timer);
        deferred_update_selection_timer = null;
        deferred_update_selection_options = null;
        disposeSelectionPreviewMesh();
        const needsNativePaintGrid = !!safe(() => typeof settings !== 'undefined' && settings && settings.painting_grid && settings.painting_grid.value, false);
        paint_mode_native_grid_active = needsNativePaintGrid;
        if (needsNativePaintGrid) {
            restoreAllCubes();
            disposeOptimizedMeshes();
            refreshPaintModePixelGrid();
        } else {
            state.optimized_meshes.forEach(mesh => safe(() => {
                mesh.visible = true;
                if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
            }));
        }
        state.edit_mode = false;
        uninstallPrecisionToolRaycastPatch();
        uninstallRaycasterPatch();
        uninstallCubeHighlightPatch();
        uninstallHoverMousemoveSuppressor();
        uninstallAsyncPickClickHandler();
        uninstallNavigationLODListeners();
        uninstallNavigationPerfPatch();
        uninstallAnimationRaycastPatch();
        uninstallEditDragThrottleListeners();
        uninstallSmoothEditUIPatch();
        uninstallSmoothUpdateSelectionPatch();
        uninstallSmoothTickUpdatesPatch();
        uninstallSmoothInterfacePatch();
        uninstallUVSelectionContextPatch();
        uninstallTransformGizmoAreaSelectGuardPatch();
        uninstallTransformGizmoDragHoverMutePatch();
        uninstallTransformGizmoRectCachePatch();
        uninstallTransformGizmoHoverPatch();
        uninstallHighlightErrorSuppressor();
        if (needsNativePaintGrid) {
            uninstallPaintModeRaycastPatch();
            uninstallPaintModePerfPatch();
        } else {
            installPaintModeRaycastPatch();
            installPaintModePerfPatch();
        }
        if (!needsNativePaintGrid && (!async_pick_index || !async_pick_index.length) && !async_pick_busy) {
            scheduleAsyncPickIndexRebuild(0, true);
        }
        disposeLightweightHoverHighlight();
        clearBlockbenchHoverState();
        scheduleViewUpdate();
    }

    function exitPaintModeNativeBypass() {
        if (!paint_mode_native_bypass_active) return;
        paint_mode_native_bypass_active = false;
        paint_mode_native_grid_active = false;
        uninstallPaintModeRaycastPatch();
        uninstallPaintModePerfPatch();
        clearBlockbenchHoverState();
        if (!state.enabled || isPaintModeActive() || isNativePrecisionToolSelected() || mcmo_native_precision_reoptimizing) return;
        mcmo_native_precision_reoptimizing = true;
        try {
            optimizeModel(true);
            syncRuntimeHooks();
        } finally {
            mcmo_native_precision_reoptimizing = false;
        }
    }

    function syncPaintModeNativeBypass() {
        if (!state.enabled) {
            paint_mode_native_bypass_active = false;
            paint_mode_native_grid_active = false;
            return;
        }
        if (isPaintModeActive()) {
            enterPaintModeNativeBypass();
            syncPaintModeGridBypassState();
        } else if (paint_mode_native_bypass_active) {
            exitPaintModeNativeBypass();
        }
    }

    function syncPaintModeGridBypassState() {
        if (!paint_mode_native_bypass_active || !state.enabled || !isPaintModeActive()) return;
        const needsNativePaintGrid = !!safe(() => typeof settings !== 'undefined' && settings && settings.painting_grid && settings.painting_grid.value, false);
        if (needsNativePaintGrid === paint_mode_native_grid_active) return;
        paint_mode_native_grid_active = needsNativePaintGrid;
        if (needsNativePaintGrid) {
            uninstallPaintModeRaycastPatch();
            uninstallPaintModePerfPatch();
            restoreAllCubes();
            disposeOptimizedMeshes();
            refreshPaintModePixelGrid();
            updateView();
        } else {
            mcmo_native_precision_reoptimizing = true;
            try {
                optimizeModel(true);
                installPaintModeRaycastPatch();
                installPaintModePerfPatch();
            } finally {
                mcmo_native_precision_reoptimizing = false;
            }
        }
    }

    function refreshPaintModePixelGrid() {
        safe(() => {
            if (!isPaintModeActive() || typeof Outliner === 'undefined' || !Array.isArray(Outliner.elements)) return;
            Outliner.elements.forEach(element => {
                if (element && element.preview_controller && typeof element.preview_controller.updatePixelGrid === 'function') {
                    element.preview_controller.updatePixelGrid(element);
                }
            });
        });
    }

    function syncNativePrecisionToolBypass() {
        const nativeToolId = (state.enabled || mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized) ? getNativePrecisionToolId() : '';
        const active = !!((state.enabled || mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized) && isNativePrecisionToolId(nativeToolId));
        if (!active && (mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized)) {
            clearTimeout(mcmo_native_precision_exit_timer);
            mcmo_native_precision_exit_timer = null;
            exitNativePrecisionBypassNow();
            return;
        }
        if (active && mcmo_native_precision_exit_timer) {
            clearTimeout(mcmo_native_precision_exit_timer);
            mcmo_native_precision_exit_timer = null;
        }
        if (active && !mcmo_native_precision_bypass_active) {
            mcmo_last_native_precision_tool_id = '';
        }
        if (!active && !mcmo_native_precision_bypass_active) {
            mcmo_last_native_precision_tool_id = nativeToolId;
            return;
        }
        const changed = active !== mcmo_native_precision_bypass_active || nativeToolId !== mcmo_last_native_precision_tool_id;
        if (!changed) return;
        mcmo_last_native_precision_tool_id = nativeToolId;
        if (active) {
            const wasOptimized = !!state.enabled;
            clearTimeout(mcmo_native_precision_exit_timer);
            mcmo_native_precision_exit_timer = null;
            cancelUpdateTimer();
            cancelEditChunkSync();
            restoreSmoothUVPanelAfterSuppress();
            mcmo_native_precision_bypass_active = true;
            mcmo_native_precision_was_optimized = mcmo_native_precision_was_optimized || wasOptimized;
            uninstallAsyncPickClickHandler();
            clearTimeout(deferred_update_selection_timer);
            deferred_update_selection_timer = null;
            deferred_update_selection_options = null;
            mcmo_native_precision_camera_signature = '';
            mcmo_native_precision_camera_values = null;
            mcmo_native_precision_camera_change_time = 0;
            mcmo_native_precision_runtime_dirty = true;
            disposeSelectionPreviewMesh();
            state.optimized_meshes.forEach(mesh => safe(() => {
                mesh.visible = false;
                if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
            }));
            restoreAllCubes();
            state.edit_mode = false;
            safe(() => {
                if (nativeToolId === 'vertex_snap_tool' && typeof Vertexsnap !== 'undefined' && Vertexsnap && typeof Vertexsnap.addVertices === 'function') {
                    getSelectedCubes().forEach(cube => Vertexsnap.addVertices(cube));
                }
            });
            uninstallPrecisionToolRaycastPatch();
            installNativePrecisionNavigationRaycastSuppressor();
            installNavigationPerfPatch();
            uninstallNavigationLODListeners();
            installNativePrecisionNavigationListener();
            installNativePrecisionControlsListener();
            suspendNativePrecisionRuntimeOnce();
            scheduleViewUpdate();
        } else if (state.enabled || mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized) {
            clearTimeout(mcmo_native_precision_exit_timer);
            mcmo_native_precision_exit_timer = setTimeout(() => {
                mcmo_native_precision_exit_timer = null;
                if (isNativePrecisionToolSelected()) return;
                exitNativePrecisionBypassNow();
            }, 40);
        }
    }

    function scheduleNativePrecisionToolSelectSync(previousNative) {
        const needsSync = !!(previousNative || mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized || isNativePrecisionToolId(getNativePrecisionToolId()));
        if (!needsSync) return;
        const run = () => {
            syncNativePrecisionToolBypass();
            ensureNativePrecisionBypassRuntime();
            if ((mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized) && !isNativePrecisionToolSelected()) {
                exitNativePrecisionBypassNow();
            }
        };
        setTimeout(run, 0);
        setTimeout(() => {
            if ((mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized) && !isNativePrecisionToolSelected()) run();
        }, 80);
    }

    function installToolSelectPatch() {
        if (mcmo_tool_select_patch) return;
        const proto = safe(() => typeof Tool !== 'undefined' && Tool && Tool.prototype, null);
        const patch = { proto: null, original: null, items: [], lifecycle: [] };
        const wrapSelect = original => function() {
            const previousNative = !!(mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized || isNativePrecisionToolId(getNativePrecisionToolId()));
            const result = original.apply(this, arguments);
            scheduleNativePrecisionToolSelectSync(previousNative);
            return result;
        };
        if (proto && typeof proto.select === 'function') {
            patch.proto = proto;
            patch.original = proto.select;
            proto.select = wrapSelect(proto.select);
        }
        const tools = new Set();
        safe(() => {
            if (typeof Tool !== 'undefined' && Tool && Array.isArray(Tool.all)) Tool.all.forEach(tool => tools.add(tool));
            if (typeof BarItems !== 'undefined' && BarItems) {
                Object.keys(BarItems).forEach(id => {
                    const tool = BarItems[id];
                    if (tool && typeof tool.select === 'function') tools.add(tool);
                });
            }
        });
        tools.forEach(tool => safe(() => {
            if (!tool || typeof tool.select !== 'function') return;
            if (patch.proto && tool.select === patch.proto.select) return;
            const originalSelect = tool.select;
            tool.select = wrapSelect(originalSelect);
            patch.items.push({ tool, originalSelect });
        }));
        ['vertex_snap_tool', 'knife_tool'].forEach(id => safe(() => {
            const tool = typeof BarItems !== 'undefined' && BarItems && BarItems[id];
            if (!tool) return;
            const originalUnselect = typeof tool.onUnselect === 'function' ? tool.onUnselect : null;
            tool.onUnselect = function() {
                const result = originalUnselect ? originalUnselect.apply(this, arguments) : undefined;
                scheduleNativePrecisionToolSelectSync(true);
                return result;
            };
            patch.lifecycle.push({ tool, key: 'onUnselect', original: originalUnselect });
        }));
        if (patch.proto || patch.items.length || patch.lifecycle.length) mcmo_tool_select_patch = patch;
    }

    function uninstallToolSelectPatch() {
        if (!mcmo_tool_select_patch) return;
        safe(() => {
            if (mcmo_tool_select_patch.proto && mcmo_tool_select_patch.original) {
                mcmo_tool_select_patch.proto.select = mcmo_tool_select_patch.original;
            }
        });
        (mcmo_tool_select_patch.items || []).forEach(item => safe(() => {
            if (item.tool) item.tool.select = item.originalSelect;
        }));
        (mcmo_tool_select_patch.lifecycle || []).forEach(item => safe(() => {
            if (!item.tool) return;
            if (item.original) item.tool[item.key] = item.original;
            else delete item.tool[item.key];
        }));
        mcmo_tool_select_patch = null;
    }

    function suspendNativePrecisionRuntimeOnce() {
        if (mcmo_native_precision_runtime_suspended) return;
        mcmo_native_precision_runtime_suspended = true;
        uninstallPrecisionToolRaycastPatch();
        uninstallRaycasterPatch();
        uninstallCubeHighlightPatch();
        uninstallHoverMousemoveSuppressor();
        uninstallAsyncPickClickHandler();
        disposeLightweightHoverHighlight();
        clearBlockbenchHoverState();
    }

    function installNativePrecisionNavigationListener() {
        if (mcmo_native_precision_navigation_cleanups.length || typeof document === 'undefined') return;
        const handler = event => {
            handleNativePrecisionNavigationEvent(event);
            if (event && (event.type === 'pointerup' || event.type === 'mouseup' || event.type === 'blur')) {
                mcmo_native_precision_navigation_pointer = false;
                mcmo_native_precision_navigation_button = -1;
                mcmo_native_precision_navigation_last_buttons = 0;
                setNativePrecisionNavigationProxy(false);
            }
            if (event && event.type === 'click' && nowMs() < mcmo_native_precision_navigation_click_suppress_until) {
                stopEvent(event);
                return;
            }
            if (mcmo_native_precision_navigation_active && event && !event.__mcmo_synthetic && !event.mcmo_synthetic && (event.type === 'mousemove' || event.type === 'pointermove')) {
                stopEvent(event);
            }
        };
        ['pointerdown', 'mousedown', 'pointermove', 'mousemove', 'pointerup', 'mouseup', 'click', 'wheel', 'blur'].forEach(type => {
            const target = type === 'blur' ? window : document;
            target.addEventListener(type, handler, { capture: true, passive: false });
            mcmo_native_precision_navigation_cleanups.push(() => target.removeEventListener(type, handler, { capture: true, passive: false }));
        });
    }

    function uninstallNativePrecisionNavigationListener() {
        mcmo_native_precision_navigation_cleanups.forEach(fn => safe(fn));
        mcmo_native_precision_navigation_cleanups = [];
        mcmo_native_precision_navigation_pointer = false;
        mcmo_native_precision_navigation_button = -1;
        clearTimeout(mcmo_native_precision_navigation_wheel_timer);
        mcmo_native_precision_navigation_wheel_timer = null;
        setNativePrecisionNavigationProxy(false);
    }

    function installNativePrecisionControlsListener() {
        if (mcmo_native_precision_controls_cleanups.length) return;
        safe(() => {
            if (typeof Preview === 'undefined' || !Array.isArray(Preview.all)) return;
            Preview.all.forEach(preview => {
                const controls = preview && preview.controls;
                if (!controls || typeof controls.addEventListener !== 'function') return;
                const start = () => {
                    if (!mcmo_native_precision_bypass_active || !isNativePrecisionToolSelected()) return;
                    navigation_active_preview = preview;
                    mcmo_native_precision_navigation_pointer = true;
                    mcmo_native_precision_navigation_last_event = nowMs();
                    setNativePrecisionNavigationProxy(true);
                };
                const change = () => {
                    if (!mcmo_native_precision_navigation_active) return;
                    mcmo_native_precision_navigation_last_event = nowMs();
                };
                const end = () => {
                    mcmo_native_precision_navigation_pointer = false;
                    mcmo_native_precision_navigation_button = -1;
                    setNativePrecisionNavigationProxy(false);
                };
                controls.addEventListener('start', start);
                controls.addEventListener('change', change);
                controls.addEventListener('end', end);
                mcmo_native_precision_controls_cleanups.push(() => {
                    controls.removeEventListener('start', start);
                    controls.removeEventListener('change', change);
                    controls.removeEventListener('end', end);
                });
            });
        });
    }

    function uninstallNativePrecisionControlsListener() {
        mcmo_native_precision_controls_cleanups.forEach(fn => safe(fn));
        mcmo_native_precision_controls_cleanups = [];
        setNativePrecisionNavigationProxy(false);
    }

    function getPreviewCameraSignature() {
        return safe(() => {
            const preview = (typeof Preview !== 'undefined' && (Preview.selected || (Array.isArray(Preview.all) && Preview.all[0]))) || null;
            const camera = preview && preview.camera;
            if (!camera) return '';
            const p = camera.position;
            const q = camera.quaternion;
            const z = camera.zoom || 1;
            return [p.x, p.y, p.z, q.x, q.y, q.z, q.w, z].map(v => Math.round(Number(v || 0) * 10000)).join(',');
        }, '');
    }

    function getPreviewCameraValues() {
        return safe(() => {
            const preview = (typeof Preview !== 'undefined' && (Preview.selected || (Array.isArray(Preview.all) && Preview.all[0]))) || null;
            const camera = preview && preview.camera;
            if (!camera) return null;
            const p = camera.position;
            const q = camera.quaternion;
            return [p.x, p.y, p.z, q.x, q.y, q.z, q.w, camera.zoom || 1];
        }, null);
    }

    function cameraValuesChanged(a, b) {
        if (!a || !b) return false;
        for (let i = 0; i < a.length; i++) {
            if (Math.abs(Number(a[i] || 0) - Number(b[i] || 0)) > 0.0001) return true;
        }
        return false;
    }

    function syncNativePrecisionCameraNavigation() {
        if (!mcmo_native_precision_bypass_active || !state.enabled || !isNativePrecisionToolSelected()) return;
        const now = nowMs();
        const values = getPreviewCameraValues();
        if (!values) return;
        if (!mcmo_native_precision_camera_values) {
            mcmo_native_precision_camera_values = values;
            return;
        }
        if (cameraValuesChanged(values, mcmo_native_precision_camera_values)) {
            mcmo_native_precision_camera_values = values;
            mcmo_native_precision_camera_change_time = now;
            navigation_active_preview = safe(() => typeof Preview !== 'undefined' && Preview.selected || null, null);
            setNativePrecisionNavigationProxy(true);
            return;
        }
        if (mcmo_native_precision_navigation_active && !mcmo_native_precision_navigation_wheel_timer && (!mcmo_native_precision_navigation_pointer || mcmo_native_precision_navigation_last_buttons === 0) && now - mcmo_native_precision_camera_change_time > 250) {
            setNativePrecisionNavigationProxy(false);
        }
    }

    function ensureNativePrecisionBypassRuntime() {
        if (!mcmo_native_precision_bypass_active || !state.enabled || !isNativePrecisionToolSelected()) return;
        if (mcmo_native_precision_exit_timer) {
            clearTimeout(mcmo_native_precision_exit_timer);
            mcmo_native_precision_exit_timer = null;
        }
        if (mcmo_native_precision_runtime_dirty && state.hidden_cubes && state.hidden_cubes.size) {
            restoreAllCubes();
            disposeSelectionPreviewMesh();
            mcmo_native_precision_runtime_dirty = true;
        }
        if (mcmo_native_precision_navigation_active) {
            const now = nowMs();
            if (!mcmo_native_precision_navigation_wheel_timer && (!mcmo_native_precision_navigation_pointer || now - mcmo_native_precision_navigation_last_event > 1500)) {
                mcmo_native_precision_navigation_pointer = false;
                mcmo_native_precision_navigation_button = -1;
                setNativePrecisionNavigationProxy(false);
            }
        }
        if (mcmo_native_precision_runtime_dirty && !mcmo_native_precision_navigation_active) {
            state.optimized_meshes.forEach(mesh => safe(() => {
                if (mesh.visible) mesh.visible = false;
                if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
            }));
            mcmo_native_precision_runtime_dirty = false;
        }
        suspendNativePrecisionRuntimeOnce();
    }

    function setNativePrecisionNavigationProxy(active) {
        if (mcmo_native_precision_navigation_active === active) return;
        mcmo_native_precision_navigation_active = active;
        mcmo_native_precision_navigation_last_event = nowMs();
        if (active) {
            navigation_drag_active = true;
            navigation_active_preview = getNavigationActivePreview() || safe(() => typeof Preview !== 'undefined' && Preview.selected || null, null);
            const proxyMeshes = state.optimized_meshes.filter(mesh => mesh && mesh.parent);
            if (!proxyMeshes.length) {
                mcmo_native_precision_navigation_active = false;
                return;
            }
            mcmo_native_precision_navigation_hidden = [];
            safe(() => {
                if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
                    Cube.all.forEach(cube => {
                        if (!cube || !cube.mesh || cube.mesh.visible === false) return;
                        mcmo_native_precision_navigation_hidden.push({ cube, visible: cube.mesh.visible });
                        cube.mesh.visible = false;
                    });
                }
            });
            proxyMeshes.forEach(mesh => safe(() => {
                mesh.visible = true;
                if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
            }));
        } else {
            navigation_drag_active = false;
            if (drag_synthetic_last_event && drag_synthetic_last_event.precisionNavigation) drag_synthetic_last_event = null;
            mcmo_native_precision_camera_values = getPreviewCameraValues();
            mcmo_native_precision_camera_change_time = 0;
            mcmo_native_precision_navigation_click_suppress_until = nowMs() + 350;
            mcmo_native_precision_navigation_hidden.forEach(item => safe(() => {
                if (item && item.cube && item.cube.mesh) {
                    item.cube.mesh.visible = item.visible;
                }
            }));
            mcmo_native_precision_navigation_hidden = [];
            forceRestoreNativePrecisionVisibleCubes();
            state.optimized_meshes.forEach(mesh => safe(() => {
                mesh.visible = false;
                if (mesh.userData && mesh.userData.mcmo_box) mesh.userData.mcmo_box.visible = false;
            }));
            flushDeferredNavigationSceneScale();
            navigation_active_preview = null;
        }
        scheduleViewUpdate();
    }

    function forceRestoreNativePrecisionVisibleCubes() {
        if (state.hidden_cubes && state.hidden_cubes.size) restoreAllCubes();
        safe(() => {
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
                Cube.all.forEach(cube => {
                    if (!cube || !cube.mesh) return;
                    if (!cube.mesh.parent) restoreCube(cube);
                    cube.mesh.visible = cube.visibility !== false;
                });
            }
        });
    }

    function handleNativePrecisionNavigationEvent(event) {
        if (!mcmo_native_precision_bypass_active || !isNativePrecisionToolSelected()) return;
        if (event.__mcmo_synthetic || event.mcmo_synthetic) return;
        const type = event.type;
        if (type === 'click' && nowMs() < mcmo_native_precision_navigation_click_suppress_until) {
            stopEvent(event);
            return;
        }
        if (type === 'wheel') {
            navigation_active_preview = getPreviewFromEvent(event) || safe(() => typeof Preview !== 'undefined' && Preview.selected || null, null);
            mcmo_native_precision_navigation_pointer = false;
            mcmo_native_precision_navigation_button = -1;
            mcmo_native_precision_navigation_last_buttons = 0;
            mcmo_native_precision_navigation_last_event = nowMs();
            setNativePrecisionNavigationProxy(true);
            triggerNavigationLOD();
            clearBlockbenchHoverState();
            clearTimeout(mcmo_native_precision_navigation_wheel_timer);
            mcmo_native_precision_navigation_wheel_timer = setTimeout(() => {
                mcmo_native_precision_navigation_wheel_timer = null;
                setNativePrecisionNavigationProxy(false);
            }, 180);
            return;
        }
        if (type === 'pointerdown' || type === 'mousedown') {
            const button = Number(event.button || 0);
            const maybeNavigation = button === 1 || button === 2 || (button === 0 && !!event.altKey);
            if (!maybeNavigation) return;
            navigation_active_preview = getPreviewFromEvent(event) || safe(() => typeof Preview !== 'undefined' && Preview.selected || null, null);
            mcmo_native_precision_navigation_pointer = true;
            mcmo_native_precision_navigation_button = button;
            mcmo_native_precision_navigation_last_buttons = Number(event.buttons || 0);
            mcmo_native_precision_navigation_x = Number(event.clientX || 0);
            mcmo_native_precision_navigation_y = Number(event.clientY || 0);
            setNativePrecisionNavigationProxy(true);
            return;
        }
        if ((type === 'pointermove' || type === 'mousemove') && mcmo_native_precision_navigation_pointer) {
            mcmo_native_precision_navigation_last_event = nowMs();
            const buttons = Number(event.buttons || 0);
            mcmo_native_precision_navigation_last_buttons = buttons;
            if (buttons === 0) {
                mcmo_native_precision_navigation_pointer = false;
                mcmo_native_precision_navigation_button = -1;
                setNativePrecisionNavigationProxy(false);
                return;
            }
            if (!mcmo_native_precision_navigation_active) {
                const dx = Number(event.clientX || 0) - mcmo_native_precision_navigation_x;
                const dy = Number(event.clientY || 0) - mcmo_native_precision_navigation_y;
                if ((dx * dx + dy * dy) >= 64 || mcmo_native_precision_navigation_button !== 0 || event.altKey) setNativePrecisionNavigationProxy(true);
            }
            if (mcmo_native_precision_navigation_active) {
                scheduleSyntheticDragMove(event, -6);
                stopEvent(event);
            }
            return;
        }
        if (type === 'pointerup' || type === 'mouseup' || type === 'click') {
            mcmo_native_precision_navigation_pointer = false;
            mcmo_native_precision_navigation_button = -1;
            mcmo_native_precision_navigation_last_buttons = 0;
            setNativePrecisionNavigationProxy(false);
        }
    }

    function isCubeElement(element) {
        return !!safe(() => typeof Cube !== 'undefined' && element instanceof Cube, false);
    }

    function isPrecisionRaycastToolActive() {
        return isVertexSnapToolActive() || isKnifeToolActive();
    }

    function getPrecisionToolId() {
        return safe(() => {
            if (!state.enabled || !state.settings.precision_tool_raycast_optimization || !isCubeEditContextActive()) return '';
            if (typeof Toolbox !== 'undefined' && Toolbox.selected && Toolbox.selected.id) {
                if (Toolbox.selected.id === 'vertex_snap_tool' || Toolbox.selected.id === 'knife_tool') return Toolbox.selected.id;
            }
            if (typeof Vertexsnap !== 'undefined' && Vertexsnap && Array.isArray(Vertexsnap.elements_with_vertex_gizmos) && Vertexsnap.elements_with_vertex_gizmos.length > 0) return 'vertex_snap_tool';
            if (typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current) return 'knife_tool';
            return '';
        }, '');
    }

    function syncPrecisionToolState() {
        if (!isCubeEditContextActive()) {
            if (mcmo_last_precision_tool_id || mcmo_last_precision_tool_active) disposeMCMOVertexSnapPoints();
            mcmo_last_precision_tool_id = '';
            mcmo_last_precision_tool_active = false;
            mcmo_precision_tool_last_move_time = 0;
            return;
        }
        if (isNativePrecisionToolSelected()) {
            mcmo_last_precision_tool_id = getNativePrecisionToolId();
            mcmo_last_precision_tool_active = true;
            return;
        }
        const toolId = getPrecisionToolId();
        const active = !!toolId;
        if ((!active && mcmo_last_precision_tool_active) || (mcmo_last_precision_tool_id === 'vertex_snap_tool' && toolId !== 'vertex_snap_tool')) {
            disposeMCMOVertexSnapPoints();
        }
        const nativeToolId = getNativePrecisionToolId();
        if (nativeToolId === 'vertex_snap_tool') {
            const selectedCubes = getSelectedCubes().filter(cube => cube && cube.mesh && state.hidden_cubes.has(cube));
            if (selectedCubes.length) {
                enterEditMode(true, false);
                activateNativeShellForCubes(selectedCubes, { collapsePrevious: false });
                safe(() => {
                    if (typeof Vertexsnap !== 'undefined' && Vertexsnap && typeof Vertexsnap.addVertices === 'function') {
                        selectedCubes.forEach(cube => Vertexsnap.addVertices(cube));
                    }
                });
                scheduleViewUpdate();
            }
        } else if (nativeToolId === 'knife_tool') {
            const selectedCubes = getSelectedCubes().filter(cube => cube && cube.mesh && state.hidden_cubes.has(cube));
            if (selectedCubes.length) {
                enterEditMode(true, false);
                activateNativeShellForCubes(selectedCubes, { collapsePrevious: false });
                scheduleViewUpdate();
            }
        }
        if (mcmo_last_precision_tool_id !== toolId) mcmo_precision_tool_last_move_time = 0;
        mcmo_last_precision_tool_id = toolId;
        mcmo_last_precision_tool_active = active;
    }

    function getPrecisionPreview(event) {
        return getPreviewFromEvent(event) || safe(() => (typeof Preview !== 'undefined' && Preview.selected) || null, null);
    }

    function setPaintEventPreviewSelected(event) {
        const preview = getPrecisionPreview(event);
        if (preview && typeof Preview !== 'undefined') {
            safe(() => { Preview.selected = preview; });
        }
        return preview;
    }

    function isPaintStrokeActive() {
        return !!safe(() => {
            if (typeof PointerTarget !== 'undefined' && PointerTarget && PointerTarget.types && PointerTarget.active === PointerTarget.types.paint) return true;
            return !!(typeof Painter !== 'undefined' && Painter && Painter.current && Painter.current.texture);
        }, false);
    }

    function setupPrecisionRaycaster(event) {
        const THREE = getTHREE();
        const preview = getPrecisionPreview(event);
        if (!THREE || !preview || !preview.camera || !event) return null;
        const canvas = preview.canvas || (event.currentTarget && event.currentTarget.getBoundingClientRect ? event.currentTarget : null);
        if (!canvas || !canvas.getBoundingClientRect) return null;
        const rect = canvas.getBoundingClientRect();
        const mouse = new THREE.Vector2(
            ((Number(event.clientX || 0) - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            -((Number(event.clientY || 0) - rect.top) / Math.max(1, rect.height)) * 2 + 1
        );
        const raycaster = preview.raycaster || new THREE.Raycaster();
        raycaster.setFromCamera(mouse, preview.camera);
        const scale = preview.calculateControlScale ? preview.calculateControlScale(raycaster.ray.origin) : 1;
        raycaster.params = raycaster.params || {};
        raycaster.params.Points = raycaster.params.Points || {};
        raycaster.params.Line = raycaster.params.Line || {};
        raycaster.params.Points.threshold = Math.max(Number(raycaster.params.Points.threshold) || 0, scale * 0.18);
        raycaster.params.Line.threshold = Math.max(Number(raycaster.params.Line.threshold) || 0, scale * 0.08);
        return { THREE, preview, raycaster };
    }

    function getPrecisionRaycastObjectsForVertexSnap() {
        const objects = [];
        safe(() => {
            disposeMCMOVertexSnapPoints();
            const elements = [];
            if (typeof Vertexsnap !== 'undefined' && Array.isArray(Vertexsnap.elements_with_vertex_gizmos)) {
                Vertexsnap.elements_with_vertex_gizmos.forEach(element => { if (element) elements.push(element); });
            }
            if (!elements.length && typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                Outliner.selected.forEach(element => { if (element) elements.push(element); });
            }
            if (!elements.length && typeof Group !== 'undefined' && Array.isArray(Group.multi_selected)) {
                Group.multi_selected.forEach(group => { if (group) elements.push(group); });
            }
            elements.forEach(element => {
                const points = element && element.mesh && element.mesh.vertex_points;
                if (points && points.visible !== false) objects.push(points);
            });
        });
        return objects;
    }

    function disposeMCMOVertexSnapPoints() {
        if (mcmo_vertex_snap_points) safe(() => {
            if (mcmo_vertex_snap_points.parent) mcmo_vertex_snap_points.parent.remove(mcmo_vertex_snap_points);
            if (mcmo_vertex_snap_points.geometry && mcmo_vertex_snap_points.geometry.dispose) mcmo_vertex_snap_points.geometry.dispose();
            if (mcmo_vertex_snap_points.material && mcmo_vertex_snap_points.material.dispose) mcmo_vertex_snap_points.material.dispose();
        });
        mcmo_vertex_snap_points = null;
        mcmo_vertex_snap_entries = [];
        mcmo_vertex_snap_build_key = '';
        mcmo_vertex_snap_hover_index = -1;
    }

    function updateMCMOVertexSnapHover(data) {
        const points = mcmo_vertex_snap_points;
        if (!points || !points.geometry || !points.geometry.attributes || !points.geometry.attributes.color) return;
        const nextIndex = data && data.type === 'vertex' && data.intersect && data.intersect.object === points ? Number(data.intersect.index) : -1;
        if (nextIndex === mcmo_vertex_snap_hover_index) return;
        const colors = points.geometry.attributes.color;
        const grid = safe(() => gizmo_colors && gizmo_colors.grid, null) || { r: 0.45, g: 0.45, b: 0.45 };
        const outline = safe(() => gizmo_colors && gizmo_colors.outline, null) || { r: 1, g: 0.85, b: 0.15 };
        const setColor = (index, color) => {
            if (index < 0 || index >= colors.count) return;
            colors.setXYZ(index, color.r, color.g, color.b);
        };
        setColor(mcmo_vertex_snap_hover_index, grid);
        setColor(nextIndex, outline);
        colors.needsUpdate = true;
        points.material.depthTest = nextIndex < 0;
        mcmo_vertex_snap_hover_index = nextIndex;
    }

    function ensureMCMOVertexSnapPoints() {
        if (!isVertexSnapToolActive()) {
            disposeMCMOVertexSnapPoints();
            return null;
        }
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!THREE || !scene) return null;
        const cubes = (typeof Cube !== 'undefined' && Array.isArray(Cube.all) ? Cube.all : []).filter(cube => cube && cube.mesh && cube.visibility !== false && !cube.locked);
        const key = `${cubes.length}:${state.last_build_time}:${state.hidden_cubes.size}:${state.edit_mode ? 1 : 0}`;
        if (mcmo_vertex_snap_points && mcmo_vertex_snap_build_key === key && mcmo_vertex_snap_points.parent) return mcmo_vertex_snap_points;
        disposeMCMOVertexSnapPoints();
        const positions = [];
        const colors = [];
        const entries = [];
        const color = safe(() => gizmo_colors && gizmo_colors.grid, null) || { r: 0.45, g: 0.45, b: 0.45 };
        cubes.forEach(cube => safe(() => {
            const rs = render_state_map.get(cube);
            const geometry = rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty) ? rs.geometry : cube.mesh.geometry;
            if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
            updateCubeMeshWorldMatrix(cube);
            const pos = geometry.attributes.position;
            const seen = new Set();
            for (let i = 0; i < pos.count; i++) {
                const local = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
                const key = `${Math.round(local.x * 10000)},${Math.round(local.y * 10000)},${Math.round(local.z * 10000)}`;
                if (seen.has(key)) continue;
                seen.add(key);
                const world = local.clone().applyMatrix4(cube.mesh.matrixWorld);
                const entryIndex = entries.length;
                positions.push(world.x, world.y, world.z);
                colors.push(color.r, color.g, color.b);
                entries.push({ element: cube, vertex: local.toArray(), vertex_index: entryIndex, local_vertex_index: seen.size - 1 });
            }
        }));
        if (!positions.length) return null;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const material = safe(() => new THREE.PointsMaterial().copy(Canvas.meshVertexMaterial), null)
            || new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true });
        material.vertexColors = true;
        material.depthTest = false;
        material.transparent = true;
        const points = new THREE.Points(geometry, material);
        points.name = 'MCMO Vertex Snap Points';
        points.renderOrder = 950;
        points.userData.mcmo_vertex_snap_points = true;
        points.userData.mcmo_non_interactive = false;
        scene.add(points);
        mcmo_vertex_snap_points = points;
        mcmo_vertex_snap_entries = entries;
        mcmo_vertex_snap_build_key = key;
        return points;
    }

    function getKnifeTargetElement(event) {
        return safe(() => {
            if (typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current) {
                return KnifeToolContext.current.mesh || KnifeToolContext.current.cube || null;
            }
            if (typeof Mesh !== 'undefined' && Array.isArray(Mesh.selected) && Mesh.selected[0]) return Mesh.selected[0];
            const selectedCubes = getSelectedCubes();
            if (selectedCubes[0]) return selectedCubes[0];
            const cube = pickCubeFromPointerEvent(event || last_pointer_event);
            if (cube) {
                enterEditMode(true, false);
                activateNativeShellForCubes(getDirectEditRestoreSet(cube, event || last_pointer_event), { collapsePrevious: false });
                return cube;
            }
            return null;
        }, null);
    }

    function getPrecisionRaycastObjectsForKnife(event, options) {
        const objects = [];
        const target = getKnifeTargetElement(event);
        if (!target || !target.mesh) return objects;
        if (target.mesh.geometry) objects.push(target.mesh);
        if (target.mesh.vertex_points && (target.mesh.vertex_points.visible || options && options.vertices)) objects.push(target.mesh.vertex_points);
        if (target.mesh.outline && (target.mesh.outline.visible || options && options.edges)) objects.push(target.mesh.outline);
        return objects;
    }

    function restoreCubeForPrecisionTool(cube, event, select) {
        if (!cube || !cube.mesh) return false;
        const wasHidden = state.hidden_cubes.has(cube) || !cube.mesh.parent;
        enterEditMode(true, false);
        activateNativeShellForCubes(getDirectEditRestoreSet(cube, event || last_pointer_event), { collapsePrevious: false });
        if (select) selectCubeForEditing(cube, event || last_pointer_event || {});
        extendSmoothUVSuppressWindow(700);
        scheduleViewUpdate();
        return wasHidden;
    }

    function ensureCubeReadyForPaintTool(data, event) {
        const currentEvent = event || data && data.event || last_pointer_event;
        const cube = data && data.element;
        if (!paint_mode_native_bypass_active || !state.enabled || !isPaintModeActive()) return false;
        if (!cube || !isCubeElement(cube) || !cube.mesh) return false;
        const needsRestore = state.hidden_cubes.has(cube) || !cube.mesh.parent || isChunkProxyRenderingCube(cube);
        safe(() => updateCubeMeshWorldMatrix(cube));
        return needsRestore;
    }

    function getCubeFaceUVPoint(cube, face, point) {
        if (!cube || !face || !point || !cube.faces || !cube.faces[face]) return null;
        const faceData = cube.faces[face];
        const uv = faceData.uv;
        if (!uv || uv.length < 4) return null;
        const from = cube.from || [0, 0, 0];
        const to = cube.to || [0, 0, 0];
        const origin = cube.origin || [0, 0, 0];
        const local = point.clone ? point.clone() : new THREE.Vector3();
        if (cube.mesh && typeof cube.mesh.worldToLocal === 'function') cube.mesh.worldToLocal(local);
        local.x += origin[0];
        local.y += origin[1];
        local.z += origin[2];
        let u = 0;
        let v = 0;
        switch (face) {
            case 'east':
                u = Math.getLerp(from[2], to[2], local.z);
                v = Math.getLerp(to[1], from[1], local.y);
                break;
            case 'west':
                u = Math.getLerp(to[2], from[2], local.z);
                v = Math.getLerp(to[1], from[1], local.y);
                break;
            case 'up':
                u = Math.getLerp(from[0], to[0], local.x);
                v = Math.getLerp(from[2], to[2], local.z);
                break;
            case 'down':
                u = Math.getLerp(from[0], to[0], local.x);
                v = Math.getLerp(to[2], from[2], local.z);
                break;
            case 'south':
                u = Math.getLerp(from[0], to[0], local.x);
                v = Math.getLerp(to[1], from[1], local.y);
                break;
            case 'north':
            default:
                u = Math.getLerp(to[0], from[0], local.x);
                v = Math.getLerp(to[1], from[1], local.y);
                break;
        }
        const minU = Math.min(uv[0], uv[2]);
        const maxU = Math.max(uv[0], uv[2]);
        const minV = Math.min(uv[1], uv[3]);
        const maxV = Math.max(uv[1], uv[3]);
        const uvPoint = {
            x: minU + (maxU - minU) * Math.clamp(u, 0, 1),
            y: minV + (maxV - minV) * Math.clamp(v, 0, 1)
        };
        if (faceData.rotation && faceData.rotation % 360 !== 0) {
            const rot = ((faceData.rotation % 360) + 360) % 360;
            const width = maxU - minU;
            const height = maxV - minV;
            const localU = uvPoint.x - minU;
            const localV = uvPoint.y - minV;
            if (rot === 90) {
                uvPoint.x = minU + height - localV;
                uvPoint.y = minV + localU;
            } else if (rot === 180) {
                uvPoint.x = minU + width - localU;
                uvPoint.y = minV + height - localV;
            } else if (rot === 270) {
                uvPoint.x = minU + localV;
                uvPoint.y = minV + width - localU;
            }
        }
        return uvPoint;
    }

    function getCubeFaceWorldCenterPoint(cube, face) {
        if (!cube || !face || !cube.faces || !cube.faces[face]) return null;
        const THREE = getTHREE();
        if (!THREE) return null;
        const from = cube.from || [0, 0, 0];
        const to = cube.to || [0, 0, 0];
        const origin = cube.origin || [0, 0, 0];
        const local = new THREE.Vector3(
            (from[0] + to[0]) / 2 - origin[0],
            (from[1] + to[1]) / 2 - origin[1],
            (from[2] + to[2]) / 2 - origin[2]
        );
        switch (face) {
            case 'east': local.x = to[0] - origin[0]; break;
            case 'west': local.x = from[0] - origin[0]; break;
            case 'up': local.y = to[1] - origin[1]; break;
            case 'down': local.y = from[1] - origin[1]; break;
            case 'south': local.z = to[2] - origin[2]; break;
            case 'north': local.z = from[2] - origin[2]; break;
        }
        if (cube.mesh && typeof cube.mesh.localToWorld === 'function') cube.mesh.localToWorld(local);
        return local;
    }

    function applyPaintRaycastUVFallback(data) {
        if (!data || !data.element || !data.face || !data.intersects || !data.intersects[0]) return data;
        const intersect = data.intersects[0];
        if (intersect.uv && typeof intersect.uv.x === 'number' && typeof intersect.uv.y === 'number') return data;
        if (!isCubeElement(data.element)) return data;
        const uvPoint = intersect.point
            ? getCubeFaceUVPoint(data.element, data.face, intersect.point)
            : (() => {
                const face = data.element.faces[data.face];
                if (!face || !face.uv || face.uv.length < 4) return null;
                return {
                    x: (Math.min(face.uv[0], face.uv[2]) + Math.max(face.uv[0], face.uv[2])) / 2,
                    y: (Math.min(face.uv[1], face.uv[3]) + Math.max(face.uv[1], face.uv[3])) / 2
                };
            })();
        if (!uvPoint) return data;
        if (!intersect.point) intersect.point = getCubeFaceWorldCenterPoint(data.element, data.face) || null;
        const texDims = safe(() => {
            const faceData = data.element.faces[data.face];
            const tex = faceData && typeof faceData.getTexture === 'function' ? faceData.getTexture() : null;
            let pw = typeof Project !== 'undefined' && Project.texture_width || 16;
            let ph = typeof Project !== 'undefined' && Project.texture_height || 16;
            if (tex && typeof Format !== 'undefined' && Format.per_texture_uv_size && typeof tex.getUVWidth === 'function') {
                pw = tex.getUVWidth() || pw;
                ph = tex.getUVHeight() || ph;
            }
            return { w: pw, h: ph };
        }, { w: 16, h: 16 });
        intersect.uv = { x: uvPoint.x / texDims.w, y: 1 - uvPoint.y / texDims.h };
        return data;
    }

    function getPaintFaceTexture(element, face) {
        const faceData = element && element.faces && element.faces[face];
        if (!faceData || typeof faceData.getTexture !== 'function') return null;
        return safe(() => {
            const texture = faceData.getTexture();
            if (typeof Painter !== 'undefined' && Painter && typeof Painter.getTextureToEdit === 'function') {
                return Painter.getTextureToEdit(texture);
            }
            return texture;
        }, null);
    }

    function hasPaintFaceTexture(element, face) {
        const texture = getPaintFaceTexture(element, face);
        return !!(texture && !(texture.error && texture.error !== 2));
    }

    function isCompletePaintRaycastData(data) {
        if (!data || !data.element || !data.face || !data.intersects || !data.intersects[0]) return false;
        if (!data.element.faces || !data.element.faces[data.face]) return false;
        if (!hasPaintFaceTexture(data.element, data.face)) return false;
        applyPaintRaycastUVFallback(data);
        const uv = data.intersects[0].uv;
        return !!(uv && typeof uv.x === 'number' && typeof uv.y === 'number');
    }

    function getNativePaintRaycastData(event, options) {
        if (!paint_mode_raycast_patch || !paint_mode_raycast_patch.original || !event) return false;
        const preview = getPrecisionPreview(event);
        if (!preview) return false;
        return safe(() => paint_mode_raycast_patch.original.call(
            preview,
            event,
            options !== undefined ? options : safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0)
        ), false);
    }

    function resolvePaintToolData(data, event, options) {
        const currentEvent = event || data && data.event || last_pointer_event;
        if (!currentEvent || !shouldUsePaintModeLightweightRaycast(currentEvent)) return data;
        let resolved = data;
        if (!resolved || !resolved.element) {
            const picked = raycastPaintMode(currentEvent, options);
            if (picked) resolved = picked;
        }
        if ((!resolved || !resolved.element) && currentEvent) {
            const fallbackCube = pickCubeFromPointerEvent(currentEvent) || pickCubeForToolFallback(currentEvent);
            if (fallbackCube) {
                const face = inferCubeFaceFromPointerEvent(fallbackCube, currentEvent) || 'north';
                if (hasPaintFaceTexture(fallbackCube, face)) {
                    resolved = Object.assign({}, resolved || {}, {
                        type: 'element',
                        event: currentEvent,
                        element: fallbackCube,
                        face,
                        mcmo_inferred_paint_face: true,
                        intersects: [{
                            object: fallbackCube.mesh || null,
                            point: getCubeFaceWorldCenterPoint(fallbackCube, face),
                            distance: 0
                        }]
                    });
                }
            }
        }
        if (resolved && resolved.element) {
            applyPaintRaycastUVFallback(resolved);
        }
        return resolved || data;
    }

    function ensureVertexSnapCubeReady(cube, event, select) {
        if (!isCubeElement(cube)) return;
        if (select) {
            restoreCubeForPrecisionTool(cube, event || last_pointer_event, true);
        } else {
            const keep = [cube];
            safe(() => {
                if (typeof Vertexsnap !== 'undefined' && Vertexsnap && Array.isArray(Vertexsnap.elements)) {
                    Vertexsnap.elements.forEach(element => { if (element && !keep.includes(element)) keep.push(element); });
                }
                getSelectedCubes().forEach(element => { if (element && !keep.includes(element)) keep.push(element); });
            });
            enterEditMode(true, false);
            activateNativeShellForCubes(keep, { collapsePrevious: false });
            extendSmoothUVSuppressWindow(700);
            scheduleViewUpdate();
        }
        safe(() => {
            if (typeof Vertexsnap !== 'undefined' && Vertexsnap && typeof Vertexsnap.addVertices === 'function') {
                Vertexsnap.addVertices(cube);
            }
        });
    }

    function refreshPrecisionEditedCubes(cubes) {
        const list = Array.from(new Set((cubes || []).filter(cube => cube && cube.mesh)));
        if (!list.length) return;
        list.forEach(cube => safe(() => {
            if (state.hidden_cubes.has(cube)) restoreCube(cube);
            if (cube.mesh) cube.mesh.visible = true;
        }));
        scheduleEditChunkSync(list, state.settings.defer_chunk_sync_after_edit_ms, false);
        scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        setHoverRecoveryWindow();
        scheduleViewUpdate();
    }

    function refreshVertexSnapEditedCubes(cubes) {
        const list = Array.from(new Set((cubes || []).filter(cube => cube && cube.mesh)));
        if (!list.length) return;
        list.forEach(cube => safe(() => {
            if (state.hidden_cubes.has(cube)) restoreCube(cube);
            if (cube.mesh) cube.mesh.visible = true;
            mcmo_vertex_snap_dirty_cubes.add(cube);
        }));
        scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        setHoverRecoveryWindow();
        scheduleViewUpdate();
    }

    function flushVertexSnapDirtyCubesIntoOptimizedMesh() {
        const list = Array.from(mcmo_vertex_snap_dirty_cubes || []).filter(cube => cube && cube.mesh);
        mcmo_vertex_snap_dirty_cubes.clear();
        if (!list.length || !state.enabled || !state.chunks || !state.chunks.size) return;
        const prevEditMode = state.edit_mode;
        state.edit_mode = true;
        try {
            markChunksForCubes(list);
            rebuildDirtyChunkMeshesPreserveRestored(list, true, { keepPickIndex: true });
        } finally {
            state.edit_mode = prevEditMode;
        }
        refreshAsyncPickIndexForCubes(list, { rebuildWhenLarge: true });
    }

    function getCubeFaceFromLocalPoint(cube, localPoint) {
        if (!cube || !localPoint) return undefined;
        const from = cube.from || [-8, -8, -8];
        const to = cube.to || [8, 8, 8];
        const origin = cube.origin || [0, 0, 0];
        const mins = [from[0] - origin[0], from[1] - origin[1], from[2] - origin[2]];
        const maxs = [to[0] - origin[0], to[1] - origin[1], to[2] - origin[2]];
        const values = [localPoint.x, localPoint.y, localPoint.z];
        const namesMin = ['west', 'down', 'north'];
        const namesMax = ['east', 'up', 'south'];
        let best = { dist: Infinity, face: undefined };
        for (let axis = 0; axis < 3; axis++) {
            const dMin = Math.abs(values[axis] - mins[axis]);
            if (dMin < best.dist) best = { dist: dMin, face: namesMin[axis] };
            const dMax = Math.abs(values[axis] - maxs[axis]);
            if (dMax < best.dist) best = { dist: dMax, face: namesMax[axis] };
        }
        return best.face;
    }

    function shouldUsePaintModeLightweightRaycast(event) {
        if (!paint_mode_native_bypass_active || !state.enabled || !isPaintModeActive()) return false;
        if (!event || event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (!getPrecisionPreview(event)) return false;
        if (!isPreviewCanvasEvent(event) && !isPaintStrokeActive()) return false;
        return true;
    }

    function isPaintModeIdleHoverEvent(event) {
        if (!paint_mode_native_bypass_active || !state.enabled || !isPaintModeActive()) return false;
        if (!event || event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (!isPreviewCanvasEvent(event)) return false;
        if (isPaintStrokeActive()) return false;
        const type = String(event.type || '');
        if (type !== 'mousemove' && type !== 'pointermove' && type !== 'mouseover' && type !== 'pointerover') return false;
        return Number(event.buttons || 0) === 0;
    }

    function getCubeGeometryForPaintMode(cube) {
        if (!cube || !cube.mesh) return null;
        const rs = render_state_map.get(cube);
        return (rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty))
            ? rs.geometry
            : cube.mesh.geometry;
    }

    function collectPaintModeCubeCandidates(ray, limit) {
        const maxCount = Math.max(1, Number(limit) || 1);
        const index = async_pick_index && async_pick_index.length ? async_pick_index : null;
        if (!ray || !index || !index.length) return [];
        if (!ensureRaycastTemps()) return [];
        const hits = [];
        let maxDist = Infinity;
        const tempVec = _raycast_tempVec;
        for (let i = 0, len = index.length; i < len; i++) {
            const item = index[i];
            if (!item || !item.cube || item.cube.visibility === false || item.cube.locked) continue;
            if (item.worldBBox && !ray.intersectsBox(item.worldBBox)) continue;
            const hit = rayIntersectIndexedCube(ray, item);
            if (!hit) continue;
            if (hits.length >= maxCount && hit.distance >= maxDist) continue;
            hits.push(hit);
            if (hits.length > maxCount) {
                hits.sort((a, b) => a.distance - b.distance);
                hits.length = maxCount;
                maxDist = hits[hits.length - 1].distance;
            } else {
                maxDist = Math.max(maxDist === Infinity ? -Infinity : maxDist, hit.distance);
            }
        }
        if (hits.length > 1) hits.sort((a, b) => a.distance - b.distance);
        if (hits.length > maxCount) hits.length = maxCount;
        return hits;
    }

    function buildPaintModeHitObject(sourceMesh, cube) {
        if (!sourceMesh) return null;
        if (cube) {
            sourceMesh.userData = sourceMesh.userData || {};
            sourceMesh.userData.mcmo_paint_cube = cube;
        }
        return sourceMesh;
    }

    function normalizePaintModeIntersect(intersect, object, cube, geometry) {
        if (!intersect || !object) return null;
        const normalized = Object.assign({}, intersect, { object });
        if (cube && geometry && Array.isArray(geometry.faces) && typeof normalized.faceIndex === 'number') {
            const face = geometry.faces[Math.floor(normalized.faceIndex / 2)];
            if (face && cube.faces && cube.faces[face]) {
                normalized.mcmo_face = face;
            }
        }
        if (cube && !normalized.mcmo_face && normalized.point && typeof object.worldToLocal === 'function') {
            const localPoint = normalized.point.clone();
            object.worldToLocal(localPoint);
            normalized.mcmo_face = getCubeFaceFromLocalPoint(cube, localPoint);
            normalized.mcmo_element = cube;
        }
        return normalized;
    }

    function collectPaintModeCubeIntersects(raycaster, event, limit) {
        const THREE = getTHREE();
        if (!THREE || !raycaster) return [];
        const candidates = collectPaintModeCubeCandidates(raycaster.ray, limit);
        if (!candidates.length) {
            const fallbackEvent = event || last_pointer_event;
            const fallbackCube = pickCubeForToolFallback(fallbackEvent) || pickCubeFromPointerEvent(fallbackEvent);
            if (!fallbackCube) return [];
            const fallbackGeometry = getCubeGeometryForPaintMode(fallbackCube);
            if (!fallbackGeometry || !fallbackCube.mesh) return [];
            updateCubeMeshWorldMatrix(fallbackCube);
            const matrixWorld = fallbackCube.mesh.matrixWorld.clone();
            const tempMesh = paint_mode_raycast_patch && paint_mode_raycast_patch.tempMesh
                ? paint_mode_raycast_patch.tempMesh
                : new THREE.Mesh();
            tempMesh.geometry = fallbackGeometry;
            tempMesh.material = fallbackCube.mesh.material;
            tempMesh.name = fallbackCube.mesh.name;
            tempMesh.renderOrder = fallbackCube.mesh.renderOrder || 0;
            tempMesh.isElement = true;
            tempMesh.visible = true;
            tempMesh.matrixAutoUpdate = false;
            tempMesh.matrix.copy(matrixWorld);
            tempMesh.matrixWorld.copy(matrixWorld);
            const fbSavedDR = fallbackGeometry.drawRange
                ? { start: fallbackGeometry.drawRange.start, count: fallbackGeometry.drawRange.count }
                : null;
            if (fbSavedDR && fbSavedDR.count === 0 && fallbackGeometry.setDrawRange) {
                const rs = render_state_map.get(fallbackCube);
                fallbackGeometry.setDrawRange(
                    rs && rs.drawRange ? rs.drawRange.start : 0,
                    rs && rs.drawRange ? rs.drawRange.count : Infinity
                );
            }
            const object = buildPaintModeHitObject(fallbackCube.mesh, fallbackCube);
            const result = raycaster.intersectObject(tempMesh, false).map(hit => normalizePaintModeIntersect(hit, object, fallbackCube, fallbackGeometry)).filter(Boolean);
            if (fbSavedDR && fallbackGeometry.setDrawRange) {
                fallbackGeometry.setDrawRange(fbSavedDR.start, fbSavedDR.count);
            }
            return result;
        }
        const tempMesh = paint_mode_raycast_patch && paint_mode_raycast_patch.tempMesh
            ? paint_mode_raycast_patch.tempMesh
            : new THREE.Mesh();
        const intersects = [];
        candidates.forEach(candidate => safe(() => {
            const cube = candidate && candidate.item && candidate.item.cube;
            if (!cube || !cube.mesh) return;
            const geometry = getCubeGeometryForPaintMode(cube);
            if (!geometry) return;
            updateCubeMeshWorldMatrix(cube);
            const matrixWorld = cube.mesh.matrixWorld.clone();
            tempMesh.geometry = geometry;
            tempMesh.material = cube.mesh.material;
            tempMesh.name = cube.mesh.name;
            tempMesh.renderOrder = cube.mesh.renderOrder || 0;
            tempMesh.isElement = true;
            tempMesh.visible = true;
            tempMesh.matrixAutoUpdate = false;
            tempMesh.matrix.copy(matrixWorld);
            tempMesh.matrixWorld.copy(matrixWorld);
            const savedDrawRange = geometry.drawRange
                ? { start: geometry.drawRange.start, count: geometry.drawRange.count }
                : null;
            if (savedDrawRange && savedDrawRange.count === 0 && geometry.setDrawRange) {
                const rs = render_state_map.get(cube);
                const originalCount = rs && rs.drawRange ? rs.drawRange.count : Infinity;
                const originalStart = rs && rs.drawRange ? rs.drawRange.start : 0;
                geometry.setDrawRange(originalStart, originalCount);
            }
            const object = buildPaintModeHitObject(cube.mesh, cube);
            const hits = raycaster.intersectObject(tempMesh, false);
            if (savedDrawRange && geometry.setDrawRange) {
                geometry.setDrawRange(savedDrawRange.start, savedDrawRange.count);
            }
            hits.forEach(hit => {
                const normalized = normalizePaintModeIntersect(hit, object, cube, geometry);
                if (normalized) intersects.push(normalized);
            });
        }));
        return intersects;
    }

    function collectPaintModeNativeElementObjects() {
        const objects = [];
        safe(() => {
            if (typeof Mesh !== 'undefined' && Array.isArray(Mesh.all)) {
                Mesh.all.forEach(element => {
                    const mesh = element && element.mesh;
                    if (!element || element.visibility === false || element.locked === true || !mesh || !mesh.geometry || mesh.visible === false) return;
                    objects.push(mesh);
                });
            }
            if (typeof SplineMesh !== 'undefined' && Array.isArray(SplineMesh.all)) {
                SplineMesh.all.forEach(element => {
                    const mesh = element && element.mesh;
                    if (!element || element.visibility === false || element.locked === true || !mesh || !mesh.geometry || mesh.visible === false) return;
                    objects.push(mesh);
                });
            }
        });
        return objects;
    }

    function sortPaintModeIntersects(intersects, preview) {
        if (!intersects || !intersects.length) return intersects;
        const depthOffset = preview && preview.calculateControlScale && intersects[0] && intersects[0].point
            ? preview.calculateControlScale(intersects[0].point)
            : 0;
        intersects.forEach(intersect => {
            if (intersect.object && intersect.object.isLine) intersect.distance -= depthOffset;
            else if (intersect.object && intersect.object.isPoints) intersect.distance -= depthOffset * 1.4;
        });
        intersects.sort((a, b) => {
            if ((a.object && a.object.renderOrder || 0) > 10 || (b.object && b.object.renderOrder || 0) > 10) {
                return ((b.object && b.object.renderOrder) || 0) - ((a.object && a.object.renderOrder) || 0);
            }
            return a.distance - b.distance;
        });
        return intersects;
    }

    function isPaintModeTransparentPassThroughActive() {
        return !!safe(() => typeof Modes !== 'undefined' && Modes.paint && typeof Toolbox !== 'undefined' && Toolbox.selected && (
            Toolbox.selected.id === 'color_picker'
            || (Painter.lock_alpha && Settings.get('paint_through_transparency'))
        ), false);
    }

    function makePaintModeRaycastData(event, intersects, preview) {
        if (!intersects || !intersects.length) return false;
        sortPaintModeIntersects(intersects, preview);
        while (intersects.length) {
            const intersect = intersects[0];
            const object = intersect && intersect.object;
            if (!object || !object.isElement) {
                intersects.shift();
                continue;
            }
            const element = safe(() => OutlinerNode.uuids[object.name], null);
            if (!element) {
                intersects.shift();
                continue;
            }
            let face = intersect.mcmo_face || getElementFaceFromIntersect(element, intersect);
            if (!face && isCubeElement(element) && intersect.point && object && typeof object.worldToLocal === 'function') {
                const localPoint = intersect.point.clone();
                object.worldToLocal(localPoint);
                face = getCubeFaceFromLocalPoint(element, localPoint);
            }
            if (!face) {
                intersects.shift();
                continue;
            }
            if (!hasPaintFaceTexture(element, face)) {
                intersects.shift();
                continue;
            }
            if (isPaintModeTransparentPassThroughActive()) {
                const texture = safe(() => element.faces && element.faces[face] && element.faces[face].getTexture && element.faces[face].getTexture(), null);
                if (texture && intersect.uv) {
                    const coords = safe(() => Painter.getCanvasToolPixelCoords(intersect.uv, texture), null);
                    if (coords && coords.length >= 2) {
                        const ctx = safe(() => Painter.getCanvas(texture).getContext('2d'), null);
                        const color = ctx ? safe(() => Painter.getPixelColor(ctx, coords[0], coords[1]), null) : null;
                        if (color && color.getAlpha && color.getAlpha() < 0.004) {
                            intersects.shift();
                            continue;
                        }
                    }
                }
            }
            return {
                type: 'element',
                event,
                intersects,
                face,
                element
            };
        }
        return false;
    }

    function raycastPaintMode(event, options) {
        if (!shouldUsePaintModeLightweightRaycast(event)) return undefined;
        if (event) last_pointer_event = event;
        const type = String(event && event.type || '');
        const isMoveEvent = type === 'mousemove' || type === 'pointermove' || type === 'mouseover' || type === 'pointerover';
        if (isMoveEvent && Number(event.buttons || 0) !== 0 && !isPaintStrokeActive()) {
            return false;
        }
        const setup = setupPrecisionRaycaster(event);
        if (!setup) return false;
        const intersects = collectPaintModeCubeIntersects(setup.raycaster, event, 8);
        const nativeObjects = collectPaintModeNativeElementObjects();
        if (nativeObjects.length) {
            const nativeHits = setup.raycaster.intersectObjects(nativeObjects, false);
            nativeHits.forEach(hit => intersects.push(hit));
        }
        return makePaintModeRaycastData(event, intersects, setup.preview);
    }

    function makeKnifeCubeRaycastData(event, cube) {
        if (!cube || !cube.mesh) return false;
        const THREE = getTHREE();
        const pick = getPickRayFromPointerEvent(event);
        if (!THREE || !pick) return false;
        const rs = render_state_map.get(cube);
        const geometry = rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty) ? rs.geometry : cube.mesh.geometry;
        updateCubeMeshWorldMatrix(cube);
        if (geometry && !geometry.boundingBox && geometry.computeBoundingBox) geometry.computeBoundingBox();
        if (geometry && geometry.boundingBox && geometry.boundingBox.clone) {
            const item = {
                cube,
                bbox: geometry.boundingBox.clone(),
                matrixWorld: cube.mesh.matrixWorld.clone(),
                inverseMatrixWorld: cube.mesh.matrixWorld.clone().invert()
            };
            const hit = rayIntersectIndexedCube(pick.ray, item);
            if (hit && hit.point) {
                const localPoint = hit.point.clone();
                cube.mesh.worldToLocal(localPoint);
                return { event, type: 'element', element: cube, intersects: [{ object: cube.mesh, point: hit.point, distance: hit.distance }], intersect: { object: cube.mesh, point: hit.point, distance: hit.distance }, face: getCubeFaceFromLocalPoint(cube, localPoint) };
            }
        }
        return false;
    }

    function getElementFaceFromIntersect(element, intersect) {
        if (!element || !intersect) return undefined;
        if (element.getTypeBehavior && element.getTypeBehavior('cube_faces')) {
            return safe(() => element.getTypeBehavior('select_faces') && intersect.object.geometry && intersect.object.geometry.faces
                ? intersect.object.geometry.faces[Math.floor(intersect.faceIndex / 2)]
                : Object.keys(element.faces || {})[0], undefined);
        }
        if ((typeof Mesh !== 'undefined' && element instanceof Mesh) || (typeof SplineMesh !== 'undefined' && element instanceof SplineMesh)) {
            let index = Number(intersect.faceIndex || 0);
            for (let key in element.faces) {
                const face = element.faces[key];
                const vertices = face && face.vertices;
                if (!vertices || vertices.length < 3) continue;
                if (index === 0 || (index === 1 && vertices.length === 4)) return key;
                index -= vertices.length === 3 ? 1 : 2;
            }
        }
        return undefined;
    }

    function makePrecisionRaycastDataFromIntersect(event, intersects) {
        if (!intersects || !intersects.length) return false;
        const depthPreview = getPrecisionPreview(event);
        const depthOffset = depthPreview && depthPreview.calculateControlScale && intersects[0] && intersects[0].point
            ? depthPreview.calculateControlScale(intersects[0].point)
            : 0;
        intersects.forEach(intersect => {
            if (intersect.object && intersect.object.isLine) intersect.distance -= depthOffset;
            else if (intersect.object && intersect.object.isPoints) intersect.distance -= depthOffset * 1.4;
        });
        if (isVertexSnapToolActive()) {
            intersects.sort((a, b) => {
                if (a.object.isPoints !== b.object.isPoints) return a.object.isPoints ? -100 : 100;
                return a.distance - b.distance;
            });
        } else {
            intersects.sort((a, b) => {
                if ((a.object.renderOrder || 0) > 10 || (b.object.renderOrder || 0) > 10) return (b.object.renderOrder || 0) - (a.object.renderOrder || 0);
                return a.distance - b.distance;
            });
        }
        const intersect = intersects[0];
        const object = intersect && intersect.object;
        if (!object) return false;
        if (object.isElement) {
            const element = safe(() => OutlinerNode.uuids[object.name], null);
            if (!element) return false;
            return { type: 'element', event, intersects, face: getElementFaceFromIntersect(element, intersect), element };
        }
        if (object.type === 'Points') {
            if (object.userData && object.userData.mcmo_vertex_snap_points) {
                const entry = mcmo_vertex_snap_entries[intersect.index];
                if (!entry || !entry.element) return false;
                return { event, type: 'vertex', element: entry.element, intersects, intersect, vertex: entry.vertex, vertex_index: entry.local_vertex_index };
            }
            const element = safe(() => OutlinerNode.uuids[object.element_uuid], null);
            if (!element) return false;
            const vertex = safe(() => (typeof Mesh !== 'undefined' && element instanceof Mesh) ? Object.keys(element.vertices)[intersect.index] : object.vertices[intersect.index], undefined);
            return { event, type: 'vertex', element, intersects, intersect, vertex, vertex_index: intersect.index };
        }
        if (object.type === 'LineSegments') {
            const element = safe(() => OutlinerNode.uuids[object.parent && object.parent.name], null);
            if (!element) return false;
            const vertices = safe(() => object.vertex_order ? object.vertex_order.slice(intersect.index, intersect.index + 2) : [], []);
            return { event, type: 'line', element, intersects, intersect, vertices };
        }
        return false;
    }

    function raycastKnifeTool(event, options) {
        const setup = setupPrecisionRaycaster(event);
        if (!setup) return false;
        const currentCube = safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current && KnifeToolContext.current.cube, null);
        if (!currentCube) {
            const pickedCube = pickCubeFromPointerEvent(event || last_pointer_event) || pickCubeForToolFallback(event || last_pointer_event);
            if (pickedCube) {
                restoreCubeForPrecisionTool(pickedCube, event || last_pointer_event, true);
                return makeKnifeCubeRaycastData(event || last_pointer_event, pickedCube) || false;
            }
        }
        const objects = getPrecisionRaycastObjectsForKnife(event, options || safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
        if (objects.length) {
            const intersects = setup.raycaster.intersectObjects(objects, false);
            const data = makePrecisionRaycastDataFromIntersect(event, intersects);
            if (data) return data;
        }
        const cube = currentCube || pickCubeFromPointerEvent(event || last_pointer_event) || pickCubeForToolFallback(event || last_pointer_event);
        return cube ? makeKnifeCubeRaycastData(event || last_pointer_event, cube) : false;
    }

    function raycastPrecisionTool(event, options) {
        if (!isPrecisionRaycastToolActive()) return undefined;
        const setup = setupPrecisionRaycaster(event);
        if (!setup) return false;
        const objects = isVertexSnapToolActive()
            ? getPrecisionRaycastObjectsForVertexSnap()
            : getPrecisionRaycastObjectsForKnife(event, options || safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
        if (!objects.length) return isKnifeToolActive() ? raycastKnifeTool(event, options) : undefined;
        const intersects = setup.raycaster.intersectObjects(objects, false);
        const data = makePrecisionRaycastDataFromIntersect(event, intersects);
        if (!data && isKnifeToolActive()) return raycastKnifeTool(event, options);
        return data;
    }

    function handlePrecisionToolPointerMove(event) {
        if (!isCubeEditContextActive() || !isPrecisionRaycastToolActive() || !event || Number(event.buttons || 0) !== 0) return false;
        const now = nowMs();
        if (now - mcmo_precision_tool_last_move_time < 16) return true;
        mcmo_precision_tool_last_move_time = now;
        extendSmoothUVSuppressWindow(250);
        let data = raycastPrecisionTool(event, safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
        if (data === undefined) return false;
        if (isVertexSnapToolActive()) {
            updateMCMOVertexSnapHover(data);
            safe(() => typeof Vertexsnap !== 'undefined' && Vertexsnap.hoverCanvas && Vertexsnap.hoverCanvas(event));
            return true;
        }
        if (isKnifeToolActive() && data && isCubeElement(data.element)) {
            restoreCubeForPrecisionTool(data.element, event, true);
            data = makeKnifeCubeRaycastData(event, data.element) || data;
        }
        safe(() => {
            if (typeof Toolbox !== 'undefined' && Toolbox.selected && typeof Toolbox.selected.onCanvasMouseMove === 'function') {
                Toolbox.selected.onCanvasMouseMove(data || false);
            }
        });
        return true;
    }

    function handlePrecisionToolClick(event) {
        if (!isCubeEditContextActive() || !isPrecisionRaycastToolActive() || !event || event.type !== 'click') return false;
        let data = raycastPrecisionTool(event, safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
        if (isVertexSnapToolActive()) {
            if (!data) return false;
            updateMCMOVertexSnapHover(data);
            const snapElementsBefore = safe(() => typeof Vertexsnap !== 'undefined' && Vertexsnap && Array.isArray(Vertexsnap.elements) ? Vertexsnap.elements.slice() : [], []);
            const stepBefore = safe(() => typeof Vertexsnap !== 'undefined' && !!Vertexsnap.step1, false);
            if (isCubeElement(data.element) && state.hidden_cubes.has(data.element)) return false;
            if (!stepBefore) mcmo_skip_next_finished_edit_chunk_sync = true;
            safe(() => typeof Vertexsnap !== 'undefined' && Vertexsnap.canvasClick && Vertexsnap.canvasClick(data));
            const snapElementsAfter = safe(() => typeof Vertexsnap !== 'undefined' && Vertexsnap && Array.isArray(Vertexsnap.elements) ? Vertexsnap.elements.slice() : [], []);
            if (!stepBefore) {
                if (safe(() => typeof Vertexsnap !== 'undefined' && Vertexsnap && Vertexsnap.step1 === true, false)) refreshVertexSnapEditedCubes(snapElementsBefore.concat(snapElementsAfter, [data.element]));
                else mcmo_skip_next_finished_edit_chunk_sync = false;
            }
            return true;
        }
        if (isKnifeToolActive()) {
            const activeCubeBefore = safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current && KnifeToolContext.current.cube, null);
            if (data && isCubeElement(data.element)) {
                restoreCubeForPrecisionTool(data.element, event, true);
                data = makeKnifeCubeRaycastData(event, data.element) || data;
            }
            if (!data) {
                if (handleKnifeToolProxySelectionClick(event)) {
                    const retry = raycastKnifeTool(event, safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
                    if (retry) safe(() => Toolbox.selected && typeof Toolbox.selected.onCanvasClick === 'function' && Toolbox.selected.onCanvasClick(retry));
                    return true;
                }
                return false;
            }
            const hadContext = safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && !!KnifeToolContext.current, false);
            safe(() => {
                if (typeof Toolbox !== 'undefined' && Toolbox.selected && typeof Toolbox.selected.onCanvasClick === 'function') {
                    Toolbox.selected.onCanvasClick(data);
                }
            });
            const activeCubeAfter = safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current && KnifeToolContext.current.cube, null);
            const hasContextAfter = safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && !!KnifeToolContext.current, false);
            if (hadContext && !hasContextAfter) {
                refreshPrecisionEditedCubes([activeCubeBefore, activeCubeAfter, data.element].concat(safe(() => typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected) ? Outliner.selected : [], [])));
            }
            return true;
        }
        return false;
    }

    function prepareNativePrecisionToolTarget(event) {
        if (!isCubeEditContextActive() || !isNativePrecisionToolSelected() || !event || !isPreviewCanvasEvent(event)) return false;
        if (event.type !== 'pointerdown' && event.type !== 'mousedown') return false;
        const toolId = getNativePrecisionToolId();
        if (toolId === 'vertex_snap_tool') return false;
        if (toolId === 'knife_tool' && safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && !!KnifeToolContext.current, false)) return false;
        const now = nowMs();
        const cube = pickCubeFromPointerEvent(event || last_pointer_event) || pickCubeForToolFallback(event || last_pointer_event);
        if (!cube || !cube.mesh) return false;
        const needsRestore = state.hidden_cubes.has(cube) || !cube.mesh.parent;
        const needsSelection = !getSelectedCubes().includes(cube) && !cube.selected;
        if (!needsRestore && !needsSelection && cube === mcmo_native_precision_prepare_cube) return false;
        if (!needsRestore && !needsSelection && now - mcmo_native_precision_prepare_time < 250) return false;
        mcmo_native_precision_prepare_time = now;
        mcmo_native_precision_prepare_cube = cube;
        restoreCubeForPrecisionTool(cube, event, true);
        safe(() => {
            if (typeof Toolbox !== 'undefined' && Toolbox.selected && Toolbox.selected.id === 'vertex_snap_tool' && typeof Vertexsnap !== 'undefined' && Vertexsnap && typeof Vertexsnap.addVertices === 'function') {
                Vertexsnap.addVertices(cube);
            }
        });
        try { Object.defineProperty(event, '__mcmo_precision_prepared', { value: true }); } catch (err) { event.__mcmo_precision_prepared = true; }
        return true;
    }

    function consumeNativePrecisionPrepareEvent(event) {
        if (!event) return;
        stopEvent(event);
    }

    function installPrecisionToolRaycastPatch() {
        if (precision_tool_raycast_patch) return;
        const patch = { canvasOriginal: null };
        safe(() => {
            if (typeof Canvas !== 'undefined' && Canvas && typeof Canvas.raycast === 'function') {
                patch.canvasOriginal = Canvas.raycast;
                Canvas.raycast = function(event, options) {
                    const result = raycastPrecisionTool(event, options);
                    if (result !== undefined) return result;
                    return patch.canvasOriginal.apply(this, arguments);
                };
            }
        });
        precision_tool_raycast_patch = patch;
    }

    function uninstallPrecisionToolRaycastPatch() {
        if (!precision_tool_raycast_patch) return;
        safe(() => { if (typeof Canvas !== 'undefined' && precision_tool_raycast_patch.canvasOriginal) Canvas.raycast = precision_tool_raycast_patch.canvasOriginal; });
        precision_tool_raycast_patch = null;
    }

    function installPaintModeRaycastPatch() {
        if (paint_mode_raycast_patch) return;
        const THREE = getTHREE();
        if (!THREE || typeof Preview === 'undefined' || !Preview.prototype || typeof Preview.prototype.raycast !== 'function') return;
        const proto = Preview.prototype;
        const original = proto.raycast;
        const painterStartOriginal = safe(() => typeof Painter !== 'undefined' && Painter && typeof Painter.startPaintToolCanvas === 'function' ? Painter.startPaintToolCanvas : null, null);
        const painterMoveOriginal = safe(() => typeof Painter !== 'undefined' && Painter && typeof Painter.movePaintToolCanvas === 'function' ? Painter.movePaintToolCanvas : null, null);
        const canvasRaycastOriginal = safe(() => typeof Canvas !== 'undefined' && Canvas && typeof Canvas.raycast === 'function' ? Canvas.raycast : null, null);
        const tempMesh = new THREE.Mesh();
        tempMesh.matrixAutoUpdate = false;
        proto.raycast = function(event, options) {
            if (isPaintModeIdleHoverEvent(event)) return false;
            if (!shouldUsePaintModeLightweightRaycast(event)) return original.apply(this, arguments);
            if (typeof Preview !== 'undefined') safe(() => { Preview.selected = this; });
            const type = String(event && event.type || '');
            if ((type === 'mousemove' || type === 'pointermove') && Number(event.buttons || 0) !== 0 && !isPaintStrokeActive()) {
                return false;
            }
            const result = raycastPaintMode(event, options);
            if (isCompletePaintRaycastData(result)) return result;
            if (result !== undefined && !safe(() => Toolbox.selected && Toolbox.selected.paintTool, false)) return result;
            return safe(() => original.apply(this, arguments), false);
        };
        if (canvasRaycastOriginal) {
            Canvas.raycast = function(event, options) {
                if (shouldUsePaintModeLightweightRaycast(event)) {
                    setPaintEventPreviewSelected(event);
                    const type = String(event && event.type || '');
                    const isPressEvent = type === 'pointerdown' || type === 'mousedown' || type === 'touchstart';
                    if (isPressEvent && safe(() => Toolbox.selected && Toolbox.selected.paintTool, false)) {
                        const nativeData = getNativePaintRaycastData(event, options);
                        if (isCompletePaintRaycastData(nativeData)) return nativeData;
                    }
                    const result = resolvePaintToolData(raycastPaintMode(event, options), event, options);
                    if (isCompletePaintRaycastData(result)) return result;
                    if (result !== undefined && !safe(() => Toolbox.selected && Toolbox.selected.paintTool, false)) return result;
                    return canvasRaycastOriginal.apply(this, arguments);
                }
                return canvasRaycastOriginal.apply(this, arguments);
            };
        }
        if (painterStartOriginal) {
            Painter.startPaintToolCanvas = function(data, e) {
                const event = e || data && data.event;
                data = resolvePaintToolData(data, event, safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
                if (shouldUsePaintModeLightweightRaycast(event) && !isCompletePaintRaycastData(data)) return;
                return painterStartOriginal.call(this, data, e);
            };
        }
        if (painterMoveOriginal) {
            Painter.movePaintToolCanvas = function(event, data) {
                data = resolvePaintToolData(data, event, safe(() => Toolbox.selected && Toolbox.selected.raycast_options, 0));
                if (shouldUsePaintModeLightweightRaycast(event) && !isCompletePaintRaycastData(data)) return;
                return painterMoveOriginal.call(this, event, data);
            };
        }
        paint_mode_raycast_patch = { proto, original, painterStartOriginal, painterMoveOriginal, canvasRaycastOriginal, tempMesh, cleanups: [] };
        log('paint mode raycast patch installed');
    }

    function uninstallPaintModeRaycastPatch() {
        if (!paint_mode_raycast_patch) return;
        safe(() => {
            if (paint_mode_raycast_patch.proto && paint_mode_raycast_patch.original) {
                paint_mode_raycast_patch.proto.raycast = paint_mode_raycast_patch.original;
            }
        });
        safe(() => {
            if (typeof Canvas !== 'undefined' && Canvas && paint_mode_raycast_patch.canvasRaycastOriginal) {
                Canvas.raycast = paint_mode_raycast_patch.canvasRaycastOriginal;
            }
        });
        safe(() => {
            if (typeof Painter !== 'undefined' && Painter && paint_mode_raycast_patch.painterStartOriginal) {
                Painter.startPaintToolCanvas = paint_mode_raycast_patch.painterStartOriginal;
            }
            if (typeof Painter !== 'undefined' && Painter && paint_mode_raycast_patch.painterMoveOriginal) {
                Painter.movePaintToolCanvas = paint_mode_raycast_patch.painterMoveOriginal;
            }
        });
        safe(() => {
            if (Array.isArray(paint_mode_raycast_patch.cleanups)) {
                paint_mode_raycast_patch.cleanups.forEach(fn => safe(fn));
            }
        });
        paint_mode_raycast_patch = null;
    }

    function installNativePrecisionNavigationRaycastSuppressor() {
        if (native_precision_navigation_raycast_patch) return;
        safe(() => {
            if (typeof Canvas !== 'undefined' && Canvas && typeof Canvas.raycast === 'function') {
                const original = Canvas.raycast;
                Canvas.raycast = function() {
                    if (mcmo_native_precision_navigation_active) return false;
                    return original.apply(this, arguments);
                };
                native_precision_navigation_raycast_patch = { original };
            }
        });
    }

    function uninstallNativePrecisionNavigationRaycastSuppressor() {
        if (!native_precision_navigation_raycast_patch) return;
        safe(() => { if (typeof Canvas !== 'undefined' && Canvas && native_precision_navigation_raycast_patch.original) Canvas.raycast = native_precision_navigation_raycast_patch.original; });
        native_precision_navigation_raycast_patch = null;
    }
