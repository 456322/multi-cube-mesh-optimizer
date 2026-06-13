    function attachChunkMesh(chunk, mesh, scene) {
        if (!mesh) return;
        if (chunk && chunk.animation_proxy && chunk.parent && typeof chunk.parent.add === 'function') {
            chunk.parent.add(mesh);
            mesh.position.set(0, 0, 0);
            mesh.rotation.set(0, 0, 0);
            mesh.scale.set(1, 1, 1);
            mesh.updateMatrix();
            mesh.updateMatrixWorld && mesh.updateMatrixWorld(true);
        } else if (isDisplayModeActive()) {
            const modelRoot = safe(() => typeof Project !== 'undefined' && Project.model_3d, null);
            if (modelRoot) {
                modelRoot.add(mesh);
                mesh.position.set(0, 0, 0);
                mesh.rotation.set(0, 0, 0);
                mesh.scale.set(1, 1, 1);
                mesh.updateMatrix();
                mesh.updateMatrixWorld && mesh.updateMatrixWorld(true);
            } else if (scene) {
                scene.add(mesh);
            }
        } else if (scene) {
            scene.add(mesh);
        }
    }

    function auditMCMORenderObjects(cubes) {
        const scene = getPreviewScene();
        const sourceCubes = cubes || collectCubes();
        let attachedOriginals = 0;
        let visibleOriginals = 0;
        let hiddenOriginalsAttached = 0;
        sourceCubes.forEach(cube => {
            const mesh = cube && cube.mesh;
            if (!mesh || !mesh.parent) return;
            attachedOriginals++;
            if (mesh.visible) visibleOriginals++;
            if (state.hidden_cubes && state.hidden_cubes.has(cube)) hiddenOriginalsAttached++;
        });

        let sceneRenderables = 0;
        let visibleRenderables = 0;
        let mcmoBoxes = 0;
        if (scene && typeof scene.traverse === 'function') {
            scene.traverse(obj => {
                if (!obj) return;
                if (obj.userData && obj.userData.mcmo_box) mcmoBoxes++;
                if (!obj.geometry || !obj.material) return;
                sceneRenderables++;
                if (obj.visible !== false) visibleRenderables++;
            });
        }

        const proxyMeshes = state.optimized_meshes ? state.optimized_meshes.length : 0;
        const audit = {
            cubes: sourceCubes.length,
            chunks: state.chunks ? state.chunks.size : 0,
            proxyMeshes,
            attachedOriginals,
            visibleOriginals,
            hiddenOriginalsAttached,
            sceneRenderables,
            visibleRenderables,
            lodBoxes: mcmoBoxes,
            chunkMode: state.settings.chunk_mode,
            buildMode: state.settings.build_mode,
            hideMode: state.settings.hide_mode,
            viewMode: getCurrentViewMode()
        };
        const highProxyMeshCount = proxyMeshes > Math.max(64, Math.max(1, audit.chunks) * 16);
        if (state.settings.log_debug || hiddenOriginalsAttached || highProxyMeshCount || (proxyMeshes && mcmoBoxes > proxyMeshes * 0.25)) {
            console.log('[MCMO] render audit', audit);
        }
        if (hiddenOriginalsAttached) {
            console.warn('[MCMO] hidden cube meshes are still attached to the scene', audit);
        }
        return audit;
    }

    function getMCMOProjectKey(project) {
        return safe(() => {
            project = project || (typeof Project !== 'undefined' && Project);
            if (!project) return '';
            return project.uuid || project.save_path || project.export_path || project.name || '';
        }, '');
    }

    function detachMCMORuntimeMeshes(runtime) {
        if (!runtime) return;
        const detach = obj => safe(() => {
            if (!obj || !obj.parent) return;
            obj.userData = obj.userData || {};
            obj.userData.mcmo_saved_parent = obj.parent;
            obj.parent.remove(obj);
        });
        (runtime.optimized_meshes || []).forEach(mesh => {
            if (!mesh) return;
            detach(mesh);
            if (mesh.userData && mesh.userData.mcmo_box) detach(mesh.userData.mcmo_box);
        });
        detach(runtime.selection_preview_mesh);
        if (runtime.mcmo_hover_highlight) detach(runtime.mcmo_hover_highlight);
        if (runtime.mcmo_vertex_snap_points) detach(runtime.mcmo_vertex_snap_points);
        if (runtime.mcmo_animation_selection_helper) {
            detach(runtime.mcmo_animation_selection_helper.lines);
            detach(runtime.mcmo_animation_selection_helper.fill);
            detach(runtime.mcmo_animation_selection_helper.box);
        }
    }

    function attachMCMORuntimeMeshes(runtime) {
        if (!runtime) return;
        const scene = getPreviewScene();
        const attach = obj => safe(() => {
            if (!obj || obj.parent) return;
            const parent = obj.userData && obj.userData.mcmo_saved_parent;
            if (parent && parent.add) parent.add(obj);
            else if (scene && scene.add) scene.add(obj);
            if (obj.userData) delete obj.userData.mcmo_saved_parent;
        });
        (runtime.optimized_meshes || []).forEach(mesh => {
            if (!mesh) return;
            attach(mesh);
            if (mesh.userData && mesh.userData.mcmo_box) attach(mesh.userData.mcmo_box);
        });
        attach(runtime.selection_preview_mesh);
        attach(runtime.mcmo_hover_highlight);
        attach(runtime.mcmo_vertex_snap_points);
        if (runtime.mcmo_animation_selection_helper) {
            attach(runtime.mcmo_animation_selection_helper.lines);
            attach(runtime.mcmo_animation_selection_helper.fill);
            attach(runtime.mcmo_animation_selection_helper.box);
        }
    }

    function cancelAsyncPickIndexRebuildQueue(invalidateBuild) {
        async_pick_timer = cancelTimer(async_pick_timer);
        async_pick_rebuild_scheduled = false;
        async_pick_rebuild_pending = false;
        mcmo_pick_index_rebuilding = false;
        async_pick_active_build_token = 0;
        if (invalidateBuild) async_pick_build_token++;
        updateFloatingWidget();
    }

    function cancelMCMOProjectTimers() {
        update_timer = cancelTimer(update_timer);
        cancelAsyncPickIndexRebuildQueue(true);
        deferred_outliner_update_timer = cancelTimer(deferred_outliner_update_timer);
        smooth_edit_ui_flush_timer = cancelTimer(smooth_edit_ui_flush_timer);
        animation_proxy_mode_timer = cancelTimer(animation_proxy_mode_timer);
        deferred_update_selection_timer = cancelTimer(deferred_update_selection_timer);
        deferred_update_selection_options = null;
        deferred_interface_timer = cancelTimer(deferred_interface_timer);
        deferred_interface_flags = null;
        mcmo_cube_collection_sync_timer = cancelTimer(mcmo_cube_collection_sync_timer);
        mcmo_visibility_sync_timer = cancelTimer(mcmo_visibility_sync_timer);
        mcmo_visibility_sync_cubes.clear();
        mcmo_visibility_sync_force_full = false;
        mcmo_visibility_cache = new WeakMap();
        mcmo_visibility_cache_ready = false;
        mcmo_visibility_scan_time = 0;
        stale_restored_cleanup_timer = cancelTimer(stale_restored_cleanup_timer);
        last_async_pick_index_clear_timer = cancelTimer(last_async_pick_index_clear_timer);
        pending_edit_sync_timer = cancelTimer(pending_edit_sync_timer);
        pending_edit_sync_cubes.clear();
        deferred_view_update_raf = cancelFrame(deferred_view_update_raf);
        drag_synthetic_timer = cancelTimer(drag_synthetic_timer);
        drag_synthetic_raf = cancelFrame(drag_synthetic_raf);
        drag_autofit_raf = cancelFrame(drag_autofit_raf);
        fast_move_update_raf = cancelFrame(fast_move_update_raf);
        edit_drag_pivot_update_raf = cancelFrame(edit_drag_pivot_update_raf);
        disposeMCMOEditValueOverlay();
        uninstallNativeTransformFollowListener();
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
        mcmo_progress_raf = cancelFrame(mcmo_progress_raf);
        updateFloatingWidget();
    }

    function rememberMCMOProjectOptimized(project, enabled) {
        const key = getMCMOProjectKey(project);
        if (!key) return;
        if (enabled) mcmo_project_optimized.set(key, true);
        else mcmo_project_optimized.delete(key);
    }

    function isMCMOProjectOptimized(project) {
        const key = getMCMOProjectKey(project);
        return !!(key && mcmo_project_optimized.get(key));
    }

    function clearMCMORuntimeStateOnly() {
        cancelMCMOProjectTimers();
        clearUndoRenderCache('runtime_clear');
        detachMCMORuntimeMeshes({
            optimized_meshes: state.optimized_meshes,
            selection_preview_mesh,
            mcmo_hover_highlight,
            mcmo_vertex_snap_points,
            mcmo_animation_selection_helper
        });
        state.enabled = false;
        state.chunks = new Map();
        state.optimized_meshes = [];
        state.hidden_cubes = new Set();
        state.restored_chunks = new Set();
        state.edit_mode = false;
        state.last_build_time = 0;
        state.last_cube_count = 0;
        state.last_chunk_count = 0;
        async_pick_index = null;
        last_async_pick_index = null;
        async_pick_index_history = [];
        last_async_pick = null;
        selection_preview_mesh = null;
        selection_preview_cubes = new Set();
        mcmo_animation_selection_helper = null;
        mcmo_animation_selection_target = null;
        mcmo_animation_selection_signature = '';
        mcmo_restored_cubes = new Set();
        mcmo_last_selection_highlight_cubes = new Set();
        edit_drag_temp_hidden_cubes = new Set();
        mcmo_hover_highlight = null;
        mcmo_hover_highlight_cube = null;
        mcmo_vertex_snap_points = null;
        mcmo_vertex_snap_entries = [];
        mcmo_vertex_snap_build_key = '';
        mcmo_vertex_snap_dirty_cubes = new Set();
        mcmo_skip_next_finished_edit_chunk_sync = false;
        mcmo_native_precision_bypass_active = false;
        mcmo_native_precision_was_optimized = false;
        paint_mode_native_bypass_active = false;
        paint_mode_native_grid_active = false;
        display_mode_native_bypass_active = false;
        display_mode_was_optimized = false;
        mcmo_native_precision_runtime_dirty = false;
        mcmo_native_precision_runtime_suspended = false;
        fast_move_active = false;
        fast_move_items = [];
        fast_move_proxies = [];
        fast_move_last_event = null;
        async_pick_busy = false;
        async_pick_pending_selection = null;
        last_pointer_event = null;
        mcmo_cube_collection_signature = '';
        mcmo_cube_collection_scan_time = 0;
        mcmo_visibility_sync_timer = cancelTimer(mcmo_visibility_sync_timer);
        mcmo_visibility_sync_cubes.clear();
        mcmo_visibility_sync_force_full = false;
        mcmo_visibility_cache = new WeakMap();
        mcmo_visibility_cache_ready = false;
        mcmo_visibility_scan_time = 0;
        mcmo_active_project_key = '';
        syncRuntimeHooks();
    }

    function captureMCMORuntime(project, detachMeshes) {
        const key = getMCMOProjectKey(project);
        if (!key) return;
        if (detachMeshes) {
            detachMCMORuntimeMeshes({
                optimized_meshes: state.optimized_meshes,
                selection_preview_mesh,
                mcmo_hover_highlight,
                mcmo_vertex_snap_points,
                mcmo_animation_selection_helper
            });
        }
        if (!state.enabled && !state.optimized_meshes.length && !state.hidden_cubes.size) {
            mcmo_project_runtimes.delete(key);
            return;
        }
        mcmo_project_runtimes.set(key, {
            enabled: state.enabled,
            chunks: state.chunks,
            optimized_meshes: state.optimized_meshes,
            hidden_cubes: state.hidden_cubes,
            restored_chunks: state.restored_chunks,
            edit_mode: state.edit_mode,
            display_mode_native_bypass_active,
            display_mode_was_optimized,
            selection_preview_mesh,
            selection_preview_cubes,
            mcmo_animation_selection_helper,
            mcmo_animation_selection_target,
            mcmo_animation_selection_signature,
            mcmo_restored_cubes,
            mcmo_last_selection_highlight_cubes,
            edit_drag_temp_hidden_cubes,
            mcmo_hover_highlight,
            mcmo_hover_highlight_cube,
            mcmo_vertex_snap_points,
            mcmo_vertex_snap_entries,
            mcmo_vertex_snap_build_key,
            mcmo_vertex_snap_dirty_cubes,
            last_build_time: state.last_build_time,
            last_cube_count: state.last_cube_count,
            last_chunk_count: state.last_chunk_count,
            cube_collection_signature: mcmo_cube_collection_signature,
            cube_collection_scan_time: mcmo_cube_collection_scan_time,
            visibility_cache: mcmo_visibility_cache,
            visibility_cache_ready: mcmo_visibility_cache_ready,
            visibility_scan_time: mcmo_visibility_scan_time,
            async_pick_index,
            last_async_pick_index,
            async_pick_index_history
        });
        mcmo_active_project_key = key;
    }

    function captureActiveMCMORuntime(detachMeshes) {
        const key = mcmo_active_project_key;
        if (!key) return false;
        if (detachMeshes) {
            detachMCMORuntimeMeshes({
                optimized_meshes: state.optimized_meshes,
                selection_preview_mesh,
                mcmo_hover_highlight,
                mcmo_vertex_snap_points,
                mcmo_animation_selection_helper
            });
        }
        if (!state.enabled && !state.optimized_meshes.length && !state.hidden_cubes.size) {
            mcmo_project_runtimes.delete(key);
            return false;
        }
        mcmo_project_runtimes.set(key, {
            enabled: state.enabled,
            chunks: state.chunks,
            optimized_meshes: state.optimized_meshes,
            hidden_cubes: state.hidden_cubes,
            restored_chunks: state.restored_chunks,
            edit_mode: state.edit_mode,
            display_mode_native_bypass_active,
            display_mode_was_optimized,
            selection_preview_mesh,
            selection_preview_cubes,
            mcmo_animation_selection_helper,
            mcmo_animation_selection_target,
            mcmo_animation_selection_signature,
            mcmo_restored_cubes,
            mcmo_last_selection_highlight_cubes,
            edit_drag_temp_hidden_cubes,
            mcmo_hover_highlight,
            mcmo_hover_highlight_cube,
            mcmo_vertex_snap_points,
            mcmo_vertex_snap_entries,
            mcmo_vertex_snap_build_key,
            mcmo_vertex_snap_dirty_cubes,
            last_build_time: state.last_build_time,
            last_cube_count: state.last_cube_count,
            last_chunk_count: state.last_chunk_count,
            cube_collection_signature: mcmo_cube_collection_signature,
            cube_collection_scan_time: mcmo_cube_collection_scan_time,
            visibility_cache: mcmo_visibility_cache,
            visibility_cache_ready: mcmo_visibility_cache_ready,
            visibility_scan_time: mcmo_visibility_scan_time,
            async_pick_index,
            last_async_pick_index,
            async_pick_index_history
        });
        return true;
    }

    function restoreMCMORuntime(project) {
        const key = getMCMOProjectKey(project);
        clearUndoRenderCache('restore_runtime');
        if (mcmo_active_project_key && mcmo_active_project_key !== key) {
            captureActiveMCMORuntime(true);
            const currentRuntime = mcmo_project_runtimes.get(mcmo_active_project_key);
            if (currentRuntime) detachMCMORuntimeMeshes(currentRuntime);
        }
        cancelMCMOProjectTimers();
        const runtime = key && mcmo_project_runtimes.get(key);
        if (!runtime) {
            clearMCMORuntimeStateOnly();
            mcmo_active_project_key = key || '';
            forceFlushStaticOutlinerForProjectSwitch();
            return false;
        }
        state.enabled = !!runtime.enabled;
        state.chunks = runtime.chunks || new Map();
        state.optimized_meshes = runtime.optimized_meshes || [];
        state.hidden_cubes = runtime.hidden_cubes || new Set();
        state.restored_chunks = runtime.restored_chunks || new Set();
        state.edit_mode = !!runtime.edit_mode;
        display_mode_native_bypass_active = !!runtime.display_mode_native_bypass_active;
        display_mode_was_optimized = !!runtime.display_mode_was_optimized;
        selection_preview_mesh = runtime.selection_preview_mesh || null;
        selection_preview_cubes = runtime.selection_preview_cubes || new Set();
        mcmo_animation_selection_helper = runtime.mcmo_animation_selection_helper || null;
        mcmo_animation_selection_target = runtime.mcmo_animation_selection_target || null;
        mcmo_animation_selection_signature = runtime.mcmo_animation_selection_signature || '';
        mcmo_restored_cubes = runtime.mcmo_restored_cubes || new Set();
        mcmo_last_selection_highlight_cubes = runtime.mcmo_last_selection_highlight_cubes || new Set();
        edit_drag_temp_hidden_cubes = runtime.edit_drag_temp_hidden_cubes || new Set();
        mcmo_hover_highlight = runtime.mcmo_hover_highlight || null;
        mcmo_hover_highlight_cube = runtime.mcmo_hover_highlight_cube || null;
        mcmo_vertex_snap_points = runtime.mcmo_vertex_snap_points || null;
        mcmo_vertex_snap_entries = runtime.mcmo_vertex_snap_entries || [];
        mcmo_vertex_snap_build_key = runtime.mcmo_vertex_snap_build_key || '';
        mcmo_vertex_snap_dirty_cubes = runtime.mcmo_vertex_snap_dirty_cubes || new Set();
        state.last_build_time = runtime.last_build_time || 0;
        state.last_cube_count = runtime.last_cube_count || 0;
        state.last_chunk_count = runtime.last_chunk_count || 0;
        mcmo_cube_collection_signature = runtime.cube_collection_signature || '';
        mcmo_cube_collection_scan_time = runtime.cube_collection_scan_time || 0;
        mcmo_visibility_cache = runtime.visibility_cache || new WeakMap();
        mcmo_visibility_cache_ready = !!runtime.visibility_cache_ready;
        mcmo_visibility_scan_time = runtime.visibility_scan_time || 0;
        async_pick_index = runtime.async_pick_index || null;
        last_async_pick_index = runtime.last_async_pick_index || null;
        async_pick_index_history = runtime.async_pick_index_history || [];
        attachMCMORuntimeMeshes(runtime);
        mcmo_active_project_key = key || '';
        syncRuntimeHooks();
        forceFlushStaticOutlinerForProjectSwitch();
        scheduleViewUpdate();
        return true;
    }

    function forgetMCMORuntime(project) {
        const key = getMCMOProjectKey(project);
        if (key) mcmo_project_runtimes.delete(key);
        if (!key || key === mcmo_active_project_key) clearUndoRenderCache('forget_runtime');
    }

    function optimizeModel(silent) {
        const token = ++mcmo_optimize_run_token;
        cancelAsyncPickIndexRebuildQueue(true);
        mcmo_optimizing = true;
        try {
            optimizeModelSync(silent, token);
        } catch (err) {
            console.error('[MCMO] optimize failed', err);
            finishMCMOProgress('Failed', false);
        } finally {
            if (token === mcmo_optimize_run_token) mcmo_optimizing = false;
        }
    }

    function optimizeModelSync(silent, token) {
        const started = performance.now();
        const preserveSelection = !!(state.enabled && !shouldUseAnimationProxyMode());
        const preservedSelectedCubes = preserveSelection
            ? getSelectedCubes().filter(cube => cube && cube.mesh)
            : [];
        const pendingPostSave = mcmo_pending_undo_render_post_save;
        const pendingPostAspects = mcmo_pending_undo_render_post_aspects;
        const pendingPostTime = mcmo_pending_undo_render_post_time;
        clearUndoRenderCache('optimize_model');
        if (pendingPostSave) {
            mcmo_pending_undo_render_post_save = pendingPostSave;
            mcmo_pending_undo_render_post_aspects = pendingPostAspects;
            mcmo_pending_undo_render_post_time = pendingPostTime;
        }
        setMCMOProgress('Preparing', 0.08, true);
        if (token !== mcmo_optimize_run_token) return;
        applyCompatibilitySafeSettings();
        mcmo_skip_next_finished_edit_chunk_sync = false;
        mcmo_vertex_snap_dirty_cubes.clear();
        if (isNativePrecisionToolSelected()) {
            if (state.enabled) restoreAllCubes();
            state.edit_mode = true;
            mcmo_last_native_precision_tool_id = '';
            syncNativePrecisionToolBypass();
            if (!silent) quick('刀具/顶点捕捉使用原生 Cube，离开工具后再重新优化');
            finishMCMOProgress('Native tool', false);
            return;
        }
        if (isDisplayModeActive()) {
            const wasEnabled = !!state.enabled;
            if (wasEnabled) {
                restoreAllCubes();
                disposeOptimizedMeshes();
            }
            display_mode_native_bypass_active = wasEnabled;
            display_mode_was_optimized = wasEnabled;
            state.enabled = wasEnabled;
            state.edit_mode = false;
            if (wasEnabled) syncRuntimeHooks();
            if (!silent) quick('MCMO display mode: native cubes active');
            finishMCMOProgress('Display mode', false);
            return;
        }
        disposeOptimizedMeshes();
        restoreAllCubes();

        const cubes = collectCubes();
        if (!cubes.length) {
            if (!silent) quick('没有可优化的 Cube');
            finishMCMOProgress('No cubes', false);
            return;
        }
        const scene = getPreviewScene();
        if (!scene) {
            quick('无法找到 three.js 预览 Scene');
            finishMCMOProgress('No preview', false);
            return;
        }

        setMCMOProgress('Building chunks', 0.25, true);
        if (token !== mcmo_optimize_run_token) return;
        const chunks = createChunks(cubes);
        let mesh_count = 0;
        let chunk_index = 0;
        const chunk_total = Math.max(1, chunks.size);
        const chunk_list = Array.from(chunks.values());
        for (const chunk of chunk_list) {
            if (token !== mcmo_optimize_run_token) return;
            const meshes = buildMeshesForChunk(chunk);
            chunk.meshes = meshes;
            meshes.forEach(mesh => {
                attachChunkMesh(chunk, mesh, scene);
                state.optimized_meshes.push(mesh);
                mesh_count++;
            });
            chunk_index++;
            setMCMOProgress(`Build ${chunk_index}/${chunk_total}`, 0.25 + 0.55 * (chunk_index / chunk_total), true);
        }

        setMCMOProgress('Hiding cubes', 0.88, true);
        if (token !== mcmo_optimize_run_token) return;
        state.chunks = chunks;
        state.restored_chunks.clear();
        disposeSelectionPreviewMesh();
        hideCubes(cubes);
        state.enabled = true;
        disableUVAllElementsForOptimizedMode();
        // 首次优化后可能仍保留旧选择。清掉旧选择，避免轻量 Hover Box 被“已有选中 Cube”逻辑隐藏。
        // 已优化状态下的重建/可见性同步必须保留当前选择，否则会表现为“重建索引把选中 Cube 取消掉”。
        if (!preserveSelection && !shouldUseAnimationProxyMode()) {
            safe(() => {
                if (typeof unselectAll === 'function') unselectAll();
                if (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) Cube.selected.length = 0;
                if (typeof selected !== 'undefined' && Array.isArray(selected)) selected.length = 0;
                if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) Outliner.selected.length = 0;
            });
        }
        state.edit_mode = !!preservedSelectedCubes.length;
        syncRuntimeHooks();
        if (preservedSelectedCubes.length) {
            restorePreservedCubeSelection(preservedSelectedCubes);
            syncSelectedCubesNativeShellNow(preservedSelectedCubes);
        }
        if (state.settings.async_pick_enabled && !shouldUseAnimationProxyMode()) buildAsyncPickIndexAsync(cubes);
        startDetachGuard(1200);
        state.last_cube_count = cubes.length;
        state.last_chunk_count = chunks.size;
        state.last_build_time = Math.round(performance.now() - started);
        mcmo_cube_collection_signature = getCubeCollectionSignature();
        mcmo_cube_collection_scan_time = nowMs();
        refreshVisibilityStateCache(cubes);
        prewarmOptimizedMeshes();
        refreshMCMOUVStaticPanelAfterOptimize();
        const render_audit = auditMCMORenderObjects(cubes);

        if (!silent) {
            quick(`已优化 ${cubes.length} 个 Cube，${chunks.size} 个 Chunk，${mesh_count} 个 Mesh，用时 ${state.last_build_time}ms，模式 ${state.settings.build_mode}，隐藏 ${state.settings.hide_mode}`);
        }
        rememberMCMOProjectOptimized(null, true);
        captureMCMORuntime(null);
        captureUndoRenderPostSnapshot('full_rebuild');
        finishMCMOProgress(`Done ${mesh_count} mesh`, true);
        log('optimize done', { cubes: cubes.length, chunks: chunks.size, meshes: mesh_count, time: state.last_build_time, build_mode: state.settings.build_mode, render: render_audit });
    }

    function restoreModel(silent) {
        mcmo_optimize_run_token++;
        mcmo_optimizing = false;
        clearUndoRenderCache('restore_model');
        rememberMCMOProjectOptimized(null, false);
        forgetMCMORuntime(null);
        setMCMOProgress('Restoring', 0.2, true);
        update_timer = cancelTimer(update_timer);
        cancelAsyncPickIndexRebuildQueue(true);
        deferred_outliner_update_timer = cancelTimer(deferred_outliner_update_timer);
        smooth_edit_ui_flush_timer = cancelTimer(smooth_edit_ui_flush_timer);
        animation_proxy_mode_timer = cancelTimer(animation_proxy_mode_timer);
        deferred_update_selection_timer = cancelTimer(deferred_update_selection_timer);
        deferred_update_selection_options = null;
        deferred_interface_timer = cancelTimer(deferred_interface_timer);
        deferred_interface_flags = null;
        mcmo_cube_collection_sync_timer = cancelTimer(mcmo_cube_collection_sync_timer);
        mcmo_visibility_sync_timer = cancelTimer(mcmo_visibility_sync_timer);
        mcmo_visibility_sync_cubes.clear();
        mcmo_visibility_sync_force_full = false;
        mcmo_visibility_cache = new WeakMap();
        mcmo_visibility_cache_ready = false;
        mcmo_visibility_scan_time = 0;
        stale_restored_cleanup_timer = cancelTimer(stale_restored_cleanup_timer);
        last_async_pick_index_clear_timer = cancelTimer(last_async_pick_index_clear_timer);
        stale_restored_cleanup_last_time = 0;
        mcmo_cube_collection_signature = '';
        mcmo_cube_collection_scan_time = 0;
        cancelEditChunkSync();
        deferred_view_update_raf = cancelFrame(deferred_view_update_raf);
        async_pick_busy = false;
        restoreOutlinerAfterEditDrag();
        setNativePrecisionNavigationProxy(false);
        uninstallNativePrecisionNavigationListener();
        uninstallNativePrecisionControlsListener();
        uninstallNativePrecisionNavigationRaycastSuppressor();
        mcmo_native_precision_bypass_active = false;
        mcmo_native_precision_was_optimized = false;
        paint_mode_native_bypass_active = false;
        paint_mode_native_grid_active = false;
        display_mode_native_bypass_active = false;
        display_mode_was_optimized = false;
        mcmo_last_native_precision_tool_id = '';
        mcmo_native_precision_reoptimizing = false;
        mcmo_native_precision_runtime_suspended = false;
        mcmo_native_precision_camera_signature = '';
        mcmo_native_precision_camera_values = null;
        mcmo_native_precision_camera_change_time = 0;
        mcmo_native_precision_runtime_dirty = false;
        mcmo_skip_next_finished_edit_chunk_sync = false;
        mcmo_vertex_snap_dirty_cubes.clear();
        mcmo_native_precision_exit_timer = cancelTimer(mcmo_native_precision_exit_timer);
        mcmo_native_precision_navigation_wheel_timer = cancelTimer(mcmo_native_precision_navigation_wheel_timer);
        mcmo_native_precision_selection_refreshing = false;
        stopDetachGuard();
        uninstallNavigationLODListeners();
        removeNavigationOutlinerNodeStyle();
        uninstallNavigationPerfPatch();
        uninstallHoverMousemoveSuppressor();
        uninstallEditDragThrottleListeners();
        uninstallNativeTransformFollowListener();
        uninstallEditUpdateDeferPatch();
        uninstallSmoothEditUIPatch();
        uninstallSmoothUpdateSelectionPatch();
        uninstallSmoothTickUpdatesPatch();
        uninstallToolTooltipLayoutPatch();
        uninstallStaticOutlinerPatch();
        uninstallUVAllElementsLimitPatch();
        uninstallSmoothInterfacePatch();
        uninstallCursorTooltipDragPatch();
        uninstallUVSelectionContextPatch();
        uninstallTransformGizmoAreaSelectGuardPatch();
        uninstallTransformGizmoDragHoverMutePatch();
        uninstallTransformGizmoRectCachePatch();
        uninstallTransformGizmoHoverPatch();
        uninstallAsyncPickClickHandler();
        uninstallPaintModeRaycastPatch();
        uninstallPaintModePerfPatch();
        setOptimizedMeshesLOD(false);
        uninstallHighlightErrorSuppressor();
        uninstallCubeHighlightPatch();
        uninstallRaycasterPatch();
        uninstallAnimationRaycastPatch();
        uninstallAnimationSyncPatch();
        disposeOptimizedMeshes();
        restoreAllCubes();
        state.chunks.clear();
        state.restored_chunks.clear();
        async_pick_index = null;
        last_async_pick_index = null;
        async_pick_index_history = [];
        last_async_pick = null;
        cancelAsyncPickIndexRebuildQueue(true);
        native_transform_async_pick_suppress_active = false;
        state.edit_mode = false;
        state.enabled = false;
        navigation_selection_stash = null;
        dom_event_cleanups.forEach(fn => safe(fn));
        dom_event_cleanups = [];
        navigation_event_cleanups.forEach(fn => safe(fn));
        navigation_event_cleanups = [];
        disposeLightweightHoverHighlight();
        disposeAnimationSelectionHelper();
        disposeSelectionPreviewMesh();
        if (!silent) quick('已恢复 Cube 渲染');
        finishMCMOProgress('Restored', true);
    }

    function rebuildOptimized(silent) {
        if (!state.enabled) restoreMCMORuntime(null);
        if (!state.enabled) return;
        setMCMOProgress('Rebuilding', 0.12, true);
        optimizeModel(silent);
    }

    function clearAnimationGroupSelectionOnLeave() {
        disposeAnimationSelectionHelper();
        safe(() => {
            const selectedGroups = (typeof Group !== 'undefined' && Array.isArray(Group.multi_selected))
                ? Group.multi_selected.slice()
                : [];
            const selectedDescendants = new Set();
            const collect = node => {
                if (!node || !node.children) return;
                node.children.forEach(child => {
                    if (!child) return;
                    selectedDescendants.add(child);
                    collect(child);
                });
            };
            selectedGroups.forEach(collect);
            if (typeof Project !== 'undefined' && Project && Array.isArray(Project.selected_elements) && selectedDescendants.size) {
                Project.selected_elements.slice().forEach(element => {
                    if (!selectedDescendants.has(element)) return;
                    if (element) element.selected = false;
                    if (typeof Project.selected_elements.remove === 'function') {
                        Project.selected_elements.remove(element);
                    } else {
                        const index = Project.selected_elements.indexOf(element);
                        if (index >= 0) Project.selected_elements.splice(index, 1);
                    }
                });
            }
            if (typeof Group !== 'undefined' && Array.isArray(Group.all)) {
                Group.all.forEach(group => {
                    if (group) group.selected = false;
                });
            }
            if (typeof Project !== 'undefined' && Project && Array.isArray(Project.selected_groups)) {
                Project.selected_groups.length = 0;
            } else if (typeof Group !== 'undefined' && Array.isArray(Group.multi_selected)) {
                Group.multi_selected.length = 0;
            }
            if (typeof Timeline !== 'undefined' && Timeline && Timeline.selected_animator) {
                Timeline.selected_animator.selected = false;
                Timeline.selected_animator = null;
            }
            if (typeof updateSelection === 'function') updateSelection();
            else if (typeof window !== 'undefined' && typeof window.updateSelection === 'function') window.updateSelection();
            else if (typeof Canvas !== 'undefined' && Canvas.updateSelection) Canvas.updateSelection();
            if (typeof Transformer !== 'undefined' && Transformer && Transformer.updateSelection) Transformer.updateSelection();
        });
        scheduleViewUpdate();
    }

    function scheduleAsyncPickIndexRebuild(delay, force) {
        if (!state.enabled || !state.settings.async_pick_enabled) return;
        if (shouldUseAnimationProxyMode()) return;
        const now = nowMs();
        if (!force && (isUVSelectionContextActive() || now < direct_pick_selection_suppress_until)) {
            return;
        }
        if (mcmo_pick_index_rebuilding) {
            async_pick_rebuild_pending = true;
            updateFloatingWidget();
            return;
        }
        async_pick_rebuild_scheduled = true;
        updateFloatingWidget();
        clearTimeout(async_pick_timer);
        async_pick_timer = setTimeout(() => {
            async_pick_timer = null;
            async_pick_rebuild_scheduled = false;
            if (!state.enabled || !state.settings.async_pick_enabled || shouldUseAnimationProxyMode()) {
                updateFloatingWidget();
                return;
            }
            const now = nowMs();
            if (now < undo_redo_suppress_until) {
                scheduleAsyncPickIndexRebuild(undo_redo_suppress_until - now + 50, force);
                return;
            }
            const navigationDelay = getNavigationWorkDeferDelay(120);
            if (navigationDelay) {
                scheduleAsyncPickIndexRebuild(navigationDelay, force);
                return;
            }
            if (isCubeEditContextActive() && async_pick_index && async_pick_index.length) {
                updateFloatingWidget();
                return;
            }
            buildAsyncPickIndexAsync(collectCubes());
        }, Math.max(0, Number(delay) || 0));
    }

    function handleRenderFrameForDragScheduler() {
        const animationProxyRuntime = shouldUseAnimationProxyMode();
        const precisionMaintenanceNeeded = mcmo_native_precision_bypass_active || mcmo_native_precision_was_optimized || paint_mode_native_bypass_active || display_mode_native_bypass_active || isDisplayModeActive() || isCubeEditContextActive() || isNativePrecisionToolSelected();
        if (!animationProxyRuntime) {
            scanCubeCollectionChanges(false);
        }
        if (!animationProxyRuntime || precisionMaintenanceNeeded) {
            syncDisplayModeNativeBypass();
            syncPaintModeNativeBypass();
            syncNativePrecisionToolBypass();
            ensureNativePrecisionBypassRuntime();
            syncNativePrecisionCameraNavigation();
            syncPrecisionToolState();
        }
        // 导航拖动中不要逐帧 flush updateSceneScale。
        // 有选中元素时 updateSceneScale 会触发 Transformer.update / pivot / 选择辅助刷新，
        // 这是“选中后仍比未选中拖视角慢”的核心差异之一；松手时 setNavigationDragActive(false) 会统一 flush 一次。
        if (!navigation_drag_active) flushDeferredNavigationSceneScale();
        // -6 模式把拖动事件排到 Blockbench render_frame 后消费，避免在 Preview.render() 调用栈内
        // 派发 mousemove 造成 render/change/update 的递归拥塞。下一帧会显示最新相机状态。
        if (!drag_synthetic_raf || !drag_synthetic_raf.mcmo_render_frame_wait) return;
        if (!drag_synthetic_last_event || !state.enabled) {
            drag_synthetic_raf = null;
            return;
        }
        dispatchSyntheticDragMoveNow();
    }

    function getUndoRenderCacheStepLimit() {
        return Math.max(0, Math.min(12, Number(state.settings.undo_render_cache_steps) || 0));
    }

    function getUndoRenderCacheMaxBytes() {
        return Math.max(0, Number(state.settings.undo_render_cache_max_bytes) || 0);
    }

    function getUndoRenderCacheMaxSnapshotBytes() {
        return Math.max(0, Number(state.settings.undo_render_cache_max_snapshot_bytes) || 0);
    }

    function getUndoRenderSettingsSignature() {
        return [
            state.settings.build_mode,
            state.settings.chunk_mode,
            state.settings.hide_mode,
            state.settings.include_hidden_cubes ? 1 : 0,
            state.settings.mask_restored_proxy_cubes ? 1 : 0,
            state.settings.frustum_culled ? 1 : 0,
            getCurrentViewMode()
        ].join('|');
    }

    function estimateGeometryBytes(geometry) {
        if (!geometry) return 0;
        let bytes = 0;
        safe(() => {
            const attrs = geometry.attributes || {};
            Object.keys(attrs).forEach(key => {
                const array = attrs[key] && attrs[key].array;
                if (array && array.byteLength) bytes += array.byteLength;
            });
            const index = geometry.index && geometry.index.array;
            if (index && index.byteLength) bytes += index.byteLength;
        });
        return bytes;
    }

    function disposeUndoRenderSnapshot(snapshot) {
        if (!snapshot) return;
        const activeMeshes = new Set(state.optimized_meshes || []);
        (snapshot.chunks || []).forEach(chunkSnap => {
            (chunkSnap.meshes || []).forEach(meshSnap => safe(() => {
                const mesh = meshSnap && meshSnap.mesh;
                if (mesh) {
                    if (activeMeshes.has(mesh)) {
                        if (mesh.userData) delete mesh.userData.mcmo_undo_cache_mesh;
                        return;
                    }
                    if (mesh.parent) mesh.parent.remove(mesh);
                    if (mesh.userData && mesh.userData.mcmo_box) {
                        const box = mesh.userData.mcmo_box;
                        if (box.parent) box.parent.remove(box);
                        if (box.geometry) box.geometry.dispose();
                        if (box.material) box.material.dispose();
                        delete mesh.userData.mcmo_box;
                    }
                    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') mesh.geometry.dispose();
                    meshSnap.geometry = null;
                    meshSnap.mesh = null;
                    return;
                }
                if (meshSnap && meshSnap.geometry && typeof meshSnap.geometry.dispose === 'function') {
                    meshSnap.geometry.dispose();
                }
            }));
        });
        snapshot.disposed = true;
    }

    function forgetUndoRenderSnapshot(save) {
        const snapshot = save && mcmo_undo_render_cache_by_save.get(save);
        if (!snapshot) return;
        mcmo_undo_render_cache_by_save.delete(save);
        mcmo_undo_render_cache_entries = mcmo_undo_render_cache_entries.filter(entry => entry && entry.snapshot !== snapshot);
        mcmo_undo_render_cache_bytes = Math.max(0, mcmo_undo_render_cache_bytes - (snapshot.bytes || 0));
        disposeUndoRenderSnapshot(snapshot);
    }

    function clearUndoRenderCache(reason) {
        if (mcmo_undo_render_cache_entries && mcmo_undo_render_cache_entries.length) {
            mcmo_undo_render_cache_entries.forEach(entry => disposeUndoRenderSnapshot(entry && entry.snapshot));
        }
        mcmo_undo_render_cache_by_save = new WeakMap();
        mcmo_undo_render_cache_entries = [];
        mcmo_undo_render_cache_bytes = 0;
        mcmo_pending_undo_render_post_save = null;
        mcmo_pending_undo_render_post_aspects = null;
        mcmo_pending_undo_render_post_time = 0;
        if (reason) log('undo render cache cleared', reason);
    }

    function pruneUndoRenderCache() {
        const stepLimit = getUndoRenderCacheStepLimit();
        const byteLimit = getUndoRenderCacheMaxBytes();
        while (mcmo_undo_render_cache_entries.length > stepLimit || (byteLimit && mcmo_undo_render_cache_bytes > byteLimit)) {
            const entry = mcmo_undo_render_cache_entries.shift();
            if (!entry) continue;
            mcmo_undo_render_cache_by_save.delete(entry.save);
            mcmo_undo_render_cache_bytes = Math.max(0, mcmo_undo_render_cache_bytes - ((entry.snapshot && entry.snapshot.bytes) || 0));
            disposeUndoRenderSnapshot(entry.snapshot);
        }
    }

    function isUndoRenderCacheContextAllowed() {
        if (!state.settings.undo_render_cache_enabled) return false;
        if (!state.enabled || !state.chunks || !state.chunks.size) return false;
        if (display_mode_native_bypass_active || paint_mode_native_bypass_active || mcmo_native_precision_bypass_active) return false;
        if (isDisplayModeActive() || isPaintModeActive() || shouldUseAnimationProxyMode() || isNativePrecisionToolSelected()) return false;
        return !!getPreviewScene();
    }

    function isUndoRenderCacheEligibleAspects(aspects) {
        if (!isUndoRenderCacheContextAllowed()) return false;
        if (!aspects) return false;
        if (aspects.outliner || aspects.groups || aspects.group || aspects.textures || aspects.texture || aspects.layers || aspects.animations || aspects.keyframes || aspects.display_slots) return false;
        if (aspects.element_aspects && aspects.element_aspects.visibility) return false;
        if (aspects.elements && aspects.elements.length) return true;
        if (aspects.cubes && aspects.cubes.length) return true;
        return false;
    }

    function getUndoRenderAffectedCubesFromAspects(aspects) {
        const source = aspects && (aspects.elements || aspects.cubes) || [];
        return Array.from(new Set((source || []).filter(item => {
            if (!item || !item.mesh) return false;
            if (typeof Cube !== 'undefined' && item instanceof Cube) return true;
            return item.type === 'cube' || item.constructor && item.constructor.name === 'Cube';
        })));
    }

    function cloneCubeRangeMap(mesh) {
        const ranges = mesh && mesh.userData && mesh.userData.mcmo_cube_vertex_ranges;
        const out = [];
        if (!ranges || !ranges.forEach) return out;
        ranges.forEach((list, cube) => {
            if (!cube) return;
            out.push({
                uuid: cube.uuid || '',
                ranges: (list || []).map(range => ({ start: range.start || 0, end: range.end || 0 }))
            });
        });
        return out;
    }

    function makeCubeUuidMap() {
        const map = new Map();
        safe(() => {
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
                Cube.all.forEach(cube => {
                    if (cube && cube.uuid) map.set(cube.uuid, cube);
                });
            }
        });
        return map;
    }

    function captureSmallPickPatch(snapshot, affectedCubes) {
        if (!snapshot) return false;
        const cubes = Array.from(new Set((affectedCubes || []).filter(cube => cube && cube.mesh)));
        if (!cubes.length || cubes.length > getPickIndexSyncRefreshLimit()) return false;
        const THREE = getTHREE();
        if (!THREE) return false;
        snapshot.pickPatchUuids = [];
        cubes.forEach(cube => {
            if (!cube || !cube.uuid) return;
            const item = makeAsyncPickIndexItem(cube, THREE);
            if (item) snapshot.pickPatchUuids.push(cube.uuid);
        });
        return !!snapshot.pickPatchUuids.length;
    }

    function applySmallPickPatch(snapshot) {
        if (!snapshot || !snapshot.pickPatchUuids || !snapshot.pickPatchUuids.length) return false;
        const cubeMap = makeCubeUuidMap();
        const cubes = snapshot.pickPatchUuids.map(uuid => cubeMap.get(uuid)).filter(cube => cube && cube.mesh);
        if (!cubes.length) return false;
        refreshAsyncPickIndexForCubes(cubes, { rebuildWhenLarge: false });
        refreshAsyncPickIndexHistoryForCubes(cubes);
        return true;
    }

    function captureUndoRenderSnapshot(save, reason, aspects) {
        if (!save || !isUndoRenderCacheEligibleAspects(aspects)) return null;
        const maxSnapshotBytes = getUndoRenderCacheMaxSnapshotBytes();
        if (!maxSnapshotBytes) return null;
        forgetUndoRenderSnapshot(save);
        const affectedCubes = getUndoRenderAffectedCubesFromAspects(aspects);
        const snapshot = {
            projectKey: getMCMOProjectKey(),
            settingsSignature: getUndoRenderSettingsSignature(),
            cubeCollectionSignature: getCubeCollectionSignature(),
            selectedUuids: getSelectedCubes().map(cube => cube && cube.uuid).filter(Boolean),
            restoredUuids: Array.from(mcmo_restored_cubes || []).map(cube => cube && cube.uuid).filter(Boolean),
            reason: reason || '',
            chunks: [],
            bytes: 0
        };
        const abortSnapshot = () => {
            disposeUndoRenderSnapshot(snapshot);
            return null;
        };
        try {
            state.chunks.forEach(chunk => {
                if (!chunk || !Array.isArray(chunk.meshes) || !chunk.meshes.length) return;
                const chunkSnap = {
                    id: chunk.id,
                    name: chunk.name,
                    animation_proxy: !!chunk.animation_proxy,
                    cubeUuids: (chunk.cubes || []).map(cube => cube && cube.uuid).filter(Boolean),
                    meshes: []
                };
                (chunk.meshes || []).forEach(mesh => safe(() => {
                    if (!mesh || !mesh.geometry) return;
                    const geometry = mesh.geometry.clone();
                    const bytes = estimateGeometryBytes(geometry);
                    snapshot.bytes += bytes;
                    if (snapshot.bytes > maxSnapshotBytes) {
                        geometry.dispose();
                        throw new Error('mcmo_undo_snapshot_too_large');
                    }
                    chunkSnap.meshes.push({
                        geometry,
                        material: mesh.material,
                        name: mesh.name,
                        frustumCulled: !!mesh.frustumCulled,
                        buildMode: mesh.userData && mesh.userData.mcmo_build_mode || state.settings.build_mode,
                        cubeRanges: cloneCubeRangeMap(mesh)
                    });
                }));
                if (chunkSnap.meshes.length) snapshot.chunks.push(chunkSnap);
            });
        } catch (err) {
            return abortSnapshot();
        }
        if (!snapshot.chunks.length || snapshot.bytes > maxSnapshotBytes) return abortSnapshot();
        captureSmallPickPatch(snapshot, affectedCubes);
        mcmo_undo_render_cache_by_save.set(save, snapshot);
        mcmo_undo_render_cache_entries.push({ save, snapshot });
        mcmo_undo_render_cache_bytes += snapshot.bytes;
        pruneUndoRenderCache();
        log('undo render snapshot captured', reason || '', snapshot.bytes);
        return snapshot;
    }

    function validateUndoRenderSnapshot(snapshot) {
        if (!snapshot || snapshot.disposed || !isUndoRenderCacheContextAllowed()) return false;
        if (snapshot.projectKey !== getMCMOProjectKey()) return false;
        if (snapshot.settingsSignature !== getUndoRenderSettingsSignature()) return false;
        if (snapshot.cubeCollectionSignature !== getCubeCollectionSignature()) return false;
        const cubeMap = makeCubeUuidMap();
        for (let i = 0; i < snapshot.chunks.length; i++) {
            const chunkSnap = snapshot.chunks[i];
            if (!chunkSnap || !chunkSnap.cubeUuids || !chunkSnap.cubeUuids.length) return false;
            for (let j = 0; j < chunkSnap.cubeUuids.length; j++) {
                if (!cubeMap.get(chunkSnap.cubeUuids[j])) return false;
            }
        }
        return true;
    }

    function getUndoSnapshotMesh(meshSnap, chunk, cubeMap) {
        const THREE = getTHREE();
        if (!THREE || !meshSnap || !meshSnap.geometry) return null;
        return safe(() => {
            const mesh = meshSnap.mesh || new THREE.Mesh(meshSnap.geometry, meshSnap.material);
            meshSnap.mesh = mesh;
            mesh.name = meshSnap.name || ('MCMO Undo Chunk Mesh - ' + (chunk && chunk.name || 'Chunk'));
            mesh.frustumCulled = !!meshSnap.frustumCulled;
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            if (mesh.userData && mesh.userData.mcmo_box) {
                const box = mesh.userData.mcmo_box;
                if (box.parent) box.parent.remove(box);
                if (box.geometry) box.geometry.dispose();
                if (box.material) box.material.dispose();
                delete mesh.userData.mcmo_box;
            }
            mesh.userData = mesh.userData || {};
            mesh.userData.mcmo_animation_proxy = !!(chunk && chunk.animation_proxy);
            mesh.userData.mcmo_optimized = true;
            mesh.userData.mcmo_undo_cache_mesh = true;
            mesh.userData.mcmo_chunk_id = chunk && chunk.id;
            mesh.userData.mcmo_build_mode = meshSnap.buildMode || state.settings.build_mode;
            mesh.userData.mcmo_rendered_cubes = new Set(chunk && chunk.cubes || []);
            const rangeMap = new Map();
            (meshSnap.cubeRanges || []).forEach(entry => {
                const cube = cubeMap.get(entry.uuid);
                if (cube) rangeMap.set(cube, (entry.ranges || []).map(range => ({ start: range.start || 0, end: range.end || 0 })));
            });
            if (rangeMap.size) mesh.userData.mcmo_cube_vertex_ranges = rangeMap;
            makeProxyMeshNonInteractive(mesh);
            freezeStaticProxyMatrix(mesh);
            return mesh;
        }, null);
    }

    function parkUndoCacheMesh(mesh) {
        if (!mesh || !mesh.userData || !mesh.userData.mcmo_undo_cache_mesh) return false;
        safe(() => {
            if (mesh.parent) mesh.parent.remove(mesh);
            if (mesh.userData.mcmo_box) {
                const box = mesh.userData.mcmo_box;
                if (box.parent) box.parent.remove(box);
                if (box.geometry) box.geometry.dispose();
                if (box.material) box.material.dispose();
                delete mesh.userData.mcmo_box;
            }
            mesh.visible = true;
        });
        return true;
    }

    function disposeCurrentOptimizedMeshesForUndoCache() {
        disposeAnimationSelectionHelper();
        disposeSelectionPreviewMesh();
        clearAllProxyCubeMasks();
        disposeMCMOVertexSnapPoints();
        (state.optimized_meshes || []).forEach(mesh => safe(() => {
            if (parkUndoCacheMesh(mesh)) return;
            if (mesh && mesh.parent) mesh.parent.remove(mesh);
            if (mesh && mesh.userData && mesh.userData.mcmo_box) {
                const box = mesh.userData.mcmo_box;
                if (box.parent) box.parent.remove(box);
                if (box.geometry) box.geometry.dispose();
                if (box.material) box.material.dispose();
                delete mesh.userData.mcmo_box;
            }
            if (mesh && mesh.geometry) mesh.geometry.dispose();
        }));
        state.optimized_meshes = [];
        if (state.chunks && state.chunks.forEach) state.chunks.forEach(chunk => { if (chunk) chunk.meshes = []; });
    }

    function applyUndoRenderSnapshot(save, direction) {
        const snapshot = save && mcmo_undo_render_cache_by_save.get(save);
        if (!validateUndoRenderSnapshot(snapshot)) return false;
        const scene = getPreviewScene();
        const cubeMap = makeCubeUuidMap();
        if (!scene || !cubeMap.size) return false;
        const nextChunks = new Map();
        const nextMeshes = [];
        snapshot.chunks.forEach(chunkSnap => {
            const cubes = (chunkSnap.cubeUuids || []).map(uuid => cubeMap.get(uuid)).filter(cube => cube && cube.mesh);
            if (!cubes.length) return;
            const chunk = {
                id: chunkSnap.id,
                name: chunkSnap.name,
                animation_proxy: !!chunkSnap.animation_proxy,
                parent: null,
                cubes,
                meshes: [],
                dirty: false
            };
            (chunkSnap.meshes || []).forEach(meshSnap => {
                const mesh = getUndoSnapshotMesh(meshSnap, chunk, cubeMap);
                if (!mesh) return;
                chunk.meshes.push(mesh);
                nextMeshes.push(mesh);
            });
            if (chunk.meshes.length) nextChunks.set(chunk.id, chunk);
        });
        if (!nextChunks.size || !nextMeshes.length) {
            nextMeshes.forEach(mesh => safe(() => { if (mesh.geometry) mesh.geometry.dispose(); }));
            return false;
        }
        disposeCurrentOptimizedMeshesForUndoCache();
        state.chunks = nextChunks;
        state.optimized_meshes = nextMeshes;
        state.restored_chunks.clear();
        nextChunks.forEach(chunk => {
            chunk.meshes.forEach(mesh => {
                attachChunkMesh(chunk, mesh, scene);
            });
            hideCubes(chunk.cubes);
            chunk.cubes.forEach(clearCubeHighlightResidue);
        });
        const selectedCubes = getSelectedCubes().filter(cube => cube && cube.mesh);
        mcmo_restored_cubes = new Set();
        if (selectedCubes.length) {
            state.edit_mode = true;
            restorePreservedCubeSelection(selectedCubes);
            syncSelectedCubesNativeShellNow(selectedCubes);
        } else {
            state.edit_mode = false;
        }
        mcmo_cube_collection_signature = snapshot.cubeCollectionSignature;
        mcmo_cube_collection_scan_time = nowMs();
        state.last_chunk_count = nextChunks.size;
        state.last_cube_count = collectCubes().length;
        syncRuntimeHooks();
        const patchedPickIndex = applySmallPickPatch(snapshot);
        if (async_pick_index && async_pick_index.length) {
            rememberAsyncPickIndexSnapshot(async_pick_index, 'undo_render_cache');
        }
        if (!patchedPickIndex) {
            cancelAsyncPickIndexRebuildQueue(true);
            async_pick_index = null;
            const delay = Math.max(120, Number(state.settings.suppress_undo_redo_rebuild_ms) || 0) + 160;
            scheduleAsyncPickIndexRebuild(delay + getNavigationWorkDeferDelay(120), true);
        }
        updateView();
        schedulePostBlockHoverRefresh(0);
        log('undo render snapshot applied', direction || '', snapshot.bytes);
        return true;
    }

    function handleUndoRenderInitEdit(data) {
        if (!data || !data.save) return;
        mcmo_pending_undo_render_post_save = null;
        mcmo_pending_undo_render_post_aspects = null;
        mcmo_pending_undo_render_post_time = 0;
        captureUndoRenderSnapshot(data.save, 'before', data.aspects);
    }

    function handleUndoRenderFinishedEdit(data) {
        if (!isUndoRenderCacheContextAllowed()) return;
        const entry = safe(() => Project && Project.undo && Project.undo.history && Project.undo.history[Project.undo.index - 1], null);
        if (!entry || entry.type !== 'edit' || !entry.post) return;
        const aspects = data && data.aspects || entry.post.aspects || entry.before && entry.before.aspects;
        if (!isUndoRenderCacheEligibleAspects(aspects)) return;
        mcmo_pending_undo_render_post_save = entry.post;
        mcmo_pending_undo_render_post_aspects = aspects;
        mcmo_pending_undo_render_post_time = nowMs();
    }

    function captureUndoRenderPostSnapshot(reason) {
        if (!isUndoRenderCacheContextAllowed()) return null;
        const save = mcmo_pending_undo_render_post_save;
        const aspects = mcmo_pending_undo_render_post_aspects;
        if (!save || !aspects) return null;
        if (nowMs() - (mcmo_pending_undo_render_post_time || 0) > 5000) {
            mcmo_pending_undo_render_post_save = null;
            mcmo_pending_undo_render_post_aspects = null;
            mcmo_pending_undo_render_post_time = 0;
            return null;
        }
        const snapshot = captureUndoRenderSnapshot(save, reason || 'post', aspects);
        mcmo_pending_undo_render_post_save = null;
        mcmo_pending_undo_render_post_aspects = null;
        mcmo_pending_undo_render_post_time = 0;
        return snapshot;
    }

    function handleUndoRedo(direction, data) {
        if (!state.enabled) return;
        const now = nowMs();
        const suppress = Math.max(0, Number(state.settings.suppress_undo_redo_rebuild_ms) || 0);
        undo_redo_suppress_until = now + suppress;

        // 连续 Ctrl+Z / Ctrl+Y 时绝对不能在每一步触发重建、自动恢复、选择刷新或 hover 拾取，
        // 否则 Undo 栈会表现为“卡住，只能撤一步”。这里只做取消排队任务和延迟刷新轻量索引。
        cancelUpdateTimer();
        rememberAsyncPickIndexSnapshot(async_pick_index, 'undo_redo');
        cancelAsyncPickIndexRebuildQueue(true);
        async_pick_busy = false;
        last_async_pick = null;
        refreshAsyncPickIndexHistoryForCubes(getSelectedCubes());
        setHoverRebuildGraceWindow(suppress + Math.max(300, Number(state.settings.hover_rebuild_grace_ms) || 260));
        disposeLightweightHoverHighlight();
        clearBlockbenchHoverState();

        const entry = data && data.entry;
        const targetSave = direction === 'redo' ? entry && entry.post : entry && entry.before;
        if (applyUndoRenderSnapshot(targetSave, direction)) return;

        // Undo/Redo 可能改变 cube from/to、rotation、group 关系。等用户停止连续撤销后再异步重建拾取索引。
        scheduleAsyncPickIndexRebuild(suppress + 80, true);

        // Undo/Redo 后必须立即同步合并 chunk mesh，否则用户看到的合并 mesh 仍是旧位置，
        // 表现为“撤销不实时变化，需要重新选中才更新”。这里通过 finished_edit 的同一条路径
        // 触发：先标记当前选中相关的 chunk dirty，再重建（不进入 edit_mode 也能跑，因为我们
        // 把 rebuildDirtyChunkMeshesPreserveRestored 的 edit_mode 守卫在此处临时绕过）。
        const runUndoVisualRebuild = () => safe(() => {
            const navigationDelay = getNavigationWorkDeferDelay(120);
            if (navigationDelay) {
                scheduleUpdateTimer(runUndoVisualRebuild, navigationDelay);
                return;
            }
            if (!state.enabled) return;
            state.restored_chunks.clear();
            state.edit_mode = false;
            // 直接全量按 chunk 重建：在大模型下也只需重建少量 chunk（root 模式下就是 1 个）。
            // 简单可靠，避免漏掉 Undo 涉及到的非选中 cube。
            rebuildOptimized(true);
        });
        scheduleUpdateTimer(runUndoVisualRebuild, suppress + 80);
    }

    function handleFinishedEditChunkSync() {
        if (!state.enabled || display_mode_native_bypass_active || isDisplayModeActive()) return;
        if (mcmo_skip_next_finished_edit_chunk_sync) {
            mcmo_skip_next_finished_edit_chunk_sync = false;
            return;
        }
        if (isNativePrecisionToolSelected()) return;
        if (!isCubeEditContextActive()) return;
        if (navigation_drag_active) return;
        const now = nowMs();
        if (now < undo_redo_suppress_until) return;
        clearStaleNativeEditTransformState();
        const transformActive = !!(edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive());
        if (!transformActive) {
            native_edit_transform_moved = false;
            setHoverRecoveryWindow();
            scheduleViewUpdate();
            return;
        }
        scanCubeCollectionChanges(false);
        const suppressMs = Math.min(220, Math.max(120, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0));
        async_pick_suppress_until = Math.max(async_pick_suppress_until || 0, now + suppressMs);
        direct_pick_selection_suppress_until = Math.max(direct_pick_selection_suppress_until || 0, now + suppressMs);
        const cubes = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
        if (!cubes.length) {
            returnDirectEditToViewAfterUnselect();
            return;
        }
        const signature = getCubeListSignature(cubes);
        if (signature && signature === last_edit_finalize_signature && now - Number(last_edit_finalize_time || 0) < 180) {
            setHoverRecoveryWindow();
            return;
        }
        restorePreviouslyRestoredCubesExcept(cubes);
        // 普通选中 + 原生 rotate/resize/move 后 Blockbench 派发 finished_edit。
        // 此时 chunk 仍是旧的合并 mesh；标记并重建受影响 chunk 的非选中部分。
        scheduleEditChunkSync(cubes, state.settings.defer_chunk_sync_after_edit_ms, !isSmoothEditOperationMode());
        if (!refreshAsyncPickIndexForCubes(cubes, { rebuildWhenLarge: true })) {
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }
        setHoverRecoveryWindow();
    }

    function scheduleRebuild() {
        if (!state.enabled || display_mode_native_bypass_active || isDisplayModeActive()) return;
        if (mcmo_skip_next_finished_edit_chunk_sync) return;
        if (isNativePrecisionToolSelected()) return;
        const now = nowMs();
        if (now < undo_redo_suppress_until) return;
        if (state.edit_mode && !isCubeEditContextActive()) return;
        if (state.edit_mode && state.restored_chunks.size) {
            if (state.settings.auto_rebuild_restored_group_after_edit) {
                scheduleUpdateTimer(() => {
                    rebuildRestoredChunks(true);
                    if (state.settings.auto_return_view_after_edit) exitEditMode(true);
                }, Math.max(20, Number(state.settings.rebuild_debounce) || 150));
            } else {
                // 默认不把真实 Cube 收回，但要同步合并代理，避免旧 mesh 残影/重复显示。
                if (isSmoothEditOperationMode()) {
                    const selectedCubes = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
                    if (selectedCubes.length) scheduleEditChunkSync(selectedCubes, state.settings.defer_chunk_sync_after_edit_ms, false, { keepPickIndex: true });
                    return;
                }
                scheduleUpdateTimer(() => {
                    rebuildDirtyChunkMeshesPreserveRestored(null, true);
                }, Math.max(20, Math.min(250, Number(state.settings.rebuild_debounce) || 120)));
            }
            return;
        }
        if (!state.settings.auto_rebuild_after_edit) return;
        scheduleUpdateTimer(() => rebuildOptimized(true), Math.max(20, Number(state.settings.rebuild_debounce) || 150));
    }

    function clearSelectionHelperResidue() {
        // 有些选择辅助对象在取消选择后仍会残留 visible/挂在场景里一小段时间，
        // 导致“取消选中后仍有点卡”。这里在选择变化后做一次轻量清理，只隐藏没有有效选择时的 helper。
        if (navigation_drag_active) return;
        safe(() => {
            const hasSelection = typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected) && Outliner.selected.length > 0;
            if (hasSelection || typeof Canvas === 'undefined') return;
            [Canvas.outlines, Canvas.hover_helper_line, Canvas.hover_helper_vertex, Canvas.brush_outline].forEach(obj => {
                if (obj && typeof obj.visible === 'boolean') obj.visible = false;
            });
            if (Canvas.outlines && Canvas.outlines.children) Canvas.outlines.children.length = 0;
        });
        safe(() => {
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
                Cube.all.forEach(cube => {
                    if (cube && !cube.selected) clearCubeHighlightResidue(cube);
                });
            }
        });
    }

    function clearStaleSelectionHighlightResidue(currentSelection) {
        if (!state.enabled) return;
        const selectedSet = new Set(currentSelection || getSelectedCubes());
        const candidates = new Set(mcmo_last_selection_highlight_cubes || []);
        if (mcmo_restored_cubes && mcmo_restored_cubes.forEach) mcmo_restored_cubes.forEach(cube => candidates.add(cube));
        selectedSet.forEach(cube => candidates.delete(cube));
        candidates.forEach(cube => {
            if (cube && cube.mesh) clearCubeHighlightResidue(cube);
        });
        mcmo_last_selection_highlight_cubes = selectedSet;
    }

    function handleSelectionHighlightResidueUpdate() {
        if (!state.enabled || navigation_drag_active) return;
        clearStaleSelectionHighlightResidue(getSelectedCubes());
    }

    function clearStaleNativeEditTransformState() {
        if (!isCubeEditContextActive()) return false;
        if (fast_move_active) return false;
        if (!edit_transform_active && !native_edit_transform_active) return false;
        if (safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.dragging, false)) return false;
        edit_transform_active = false;
        native_edit_transform_active = false;
        native_edit_transform_moved = false;
        transform_gizmo_rect_cache = null;
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        return true;
    }

    function returnDirectEditToViewAfterUnselect() {
        // 这不是用户取消选择，绝对不能触发“收回真实 Cube / 重建 chunk”，否则拖视角中途会同步重建导致更卡。
        if (navigation_drag_active) return;
        if (!state.enabled || !state.edit_mode || fast_move_active) return;
        if (!isCubeEditContextActive()) return;
        clearStaleNativeEditTransformState();
        const selected_cubes = getEffectiveSelectedCubesForMCMO();
        if (selected_cubes.length) return;
        Array.from(mcmo_restored_cubes || []).forEach(clearCubeHighlightResidue);
        restorePreviouslyRestoredCubesExcept([]);
        state.edit_mode = false;
        syncRuntimeHooks();
        disposeLightweightHoverHighlight();
        disposeSelectionPreviewMesh();
        clearBlockbenchHoverState();
        scheduleViewUpdate();
        return;
        // 取消选中后回到查看路径：把少量已恢复 Cube 重新隐藏，但不强制全量重建。
        // 对 root chunk 来说，合并代理本来仍在显示；只要收回真实 Cube，手感就应恢复到无选中状态。
        safe(() => {
            const collapsed = [];
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) {
                Cube.all.forEach(cube => {
                    if (cube && cube.mesh && !state.hidden_cubes.has(cube)) {
                        hideCube(cube);
                        collapsed.push(cube);
                    }
                });
            }
            // 取消所有选择时，必须先在 edit_mode=true 的状态下把刚收回的真实 cube 烘回 chunk mesh，
            // 再退出编辑模式；否则 rebuildDirtyChunkMeshesPreserveRestored 会因非编辑模式直接 return。
            if (collapsed.length) {
                if (isSmoothEditOperationMode() && !(state.restored_chunks && state.restored_chunks.size)) {
                    scheduleEditChunkSync(collapsed, state.settings.defer_chunk_sync_after_edit_ms, false, { keepPickIndex: true });
                } else {
                    markChunksForCubes(collapsed);
                    rebuildDirtyChunkMeshesPreserveRestored(collapsed, true, { keepPickIndex: true });
                }
            }
        });
        state.edit_mode = false;
        syncRuntimeHooks();
        disposeLightweightHoverHighlight();
        disposeSelectionPreviewMesh();
        clearBlockbenchHoverState();
        scheduleViewUpdate();
    }

    function scheduleAutoRestoreSelectedGroup() {
        if (shouldUseAnimationProxyMode()) return;
        if (mcmo_selection_restore_active) return;
        restoreSmoothUVPanelAfterSuppress();
        if (isNativePrecisionToolSelected()) return;
        noteUVSelectionContextIfAppropriate();
        if (state.edit_mode && !isCubeEditContextActive()) return;
        // 导航拖动期间插件会拦截更新等操作，让 Blockbench 完全走未选中预览路径。
        // 此时 update_selection 事件如果继续进入自动恢复/自动收回逻辑，
        // 进而触发 hideCube + rebuildDirtyChunkMeshesPreserveRestored，同步重建正是拖视角卡顿来源。
        if (navigation_drag_active) return;
        if (edit_transform_active || native_edit_transform_active) {
            if (!clearStaleNativeEditTransformState()) return;
        }
        if (isNativeTransformDragStateActive()) return;
        if (safe(() => typeof Pressing !== 'undefined' && Pressing && Pressing.overrides && Pressing.overrides.alt, false)) return;
        const now = nowMs();
        if (isUVSelectionContextActive()) {
            scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
            scheduleViewUpdate();
            return;
        }
        if (now < direct_pick_selection_suppress_until) {
            if (state.edit_mode) {
                scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
                scheduleViewUpdate();
            } else {
                const selected_cubes = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
                if (state.enabled && state.settings.auto_restore_group_on_select && selected_cubes.length) {
                    enterEditMode(true, false);
                    syncSelectedCubesNativeShellNow(selected_cubes);
                } else {
                    scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
                    scheduleViewUpdate();
                }
            }
            return;
        }
        clearSelectionHelperResidue();
        if (state.edit_mode && !isCubeEditContextActive()) return;
        if (state.edit_mode) {
            cancelUpdateTimer();
            if (!state.enabled || fast_move_active || edit_transform_active) return;
            const selected_cubes = getEffectiveSelectedCubesForMCMO();
            if (!syncSelectedCubesNativeShellNow(selected_cubes)) return;

            // 只有显式“恢复选中所在组”这类路径留下了 restored_chunks 时，才保持局部代理同步。
            // 普通点击/选择不设置 restored_chunks，因此不会触发大 chunk 重建。
            if (state.restored_chunks && state.restored_chunks.size) {
                scheduleUpdateTimer(() => {
                    if (!state.enabled || fast_move_active || edit_transform_active) return;
                if (state.restored_chunks && state.restored_chunks.size) {
                    markChunksForCubes(selected_cubes);
                    rebuildDirtyChunkMeshesPreserveRestored(selected_cubes, true, { keepPickIndex: true });
                }
                }, 60);
            }
            return;
        }
        if (!state.enabled || !state.settings.auto_restore_group_on_select) return;
        if (now < undo_redo_suppress_until) return;
        cancelUpdateTimer();
        const selected_cubes = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
        if (!selected_cubes.length) return;

        // 重要：普通选择不再自动恢复整个 Group。
        // 之前这里调用 restoreSelectedGroupForEdit(true)，会切到 group chunk 并把选中所在组的大量真实 Cube 全部恢复出来；
        // 对 4000+ cube 模型来说，一旦选中元素，视角拖动就又回到大量真实 Cube + 原生 helper 的慢路径，表现为“预览优化失效”。
        // 现在只恢复当前选中 Cube（或 nearest_restore_count 配置的少量邻近 Cube），保持 root chunk 合并代理继续承担绝大部分渲染。
        enterEditMode(true, false);
        if (!syncSelectedCubesNativeShellNow(selected_cubes)) return;
    }

    function getSelectedCubes() {
        const out = [];
        const add = obj => {
            if (obj && typeof Cube !== 'undefined' && obj instanceof Cube && !out.includes(obj)) out.push(obj);
            else if (obj && obj.type === 'cube' && !out.includes(obj)) out.push(obj);
        };
        safe(() => { if (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) Cube.selected.forEach(add); });
        safe(() => { if (typeof selected !== 'undefined' && Array.isArray(selected)) selected.forEach(add); });
        safe(() => { if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) Outliner.selected.forEach(add); });
        return out;
    }

    function restorePreservedCubeSelection(cubes) {
        const list = (cubes || []).filter(cube => cube && cube.mesh);
        if (!list.length) return;
        safe(() => {
            list.forEach(cube => { cube.selected = true; });
            if (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) {
                list.forEach(cube => { if (!Cube.selected.includes(cube)) Cube.selected.push(cube); });
            }
            if (typeof selected !== 'undefined' && Array.isArray(selected)) {
                list.forEach(cube => { if (!selected.includes(cube)) selected.push(cube); });
            }
            if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                list.forEach(cube => { if (!Outliner.selected.includes(cube)) Outliner.selected.push(cube); });
            }
        });
    }

    function noteUVSelectionContext(duration) {
        const now = nowMs();
        mcmo_uv_selection_context_until = Math.max(mcmo_uv_selection_context_until || 0, now + Math.max(0, Number(duration) || 700));
    }

    function noteUVSelectionContextIfAppropriate() {
        const isUVPanel = safe(() => typeof Prop !== 'undefined' && Prop && Prop.active_panel === 'uv', false);
        if (!isUVPanel) return;
        if (edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive()) return;
        if (safe(() => typeof Pressing !== 'undefined' && Pressing && Pressing.overrides && Pressing.overrides.alt, false)) return;
        noteUVSelectionContext(900);
    }

    function isUVSelectionContextActive() {
        const now = nowMs();
        return now < mcmo_uv_selection_context_until;
    }

    function getUVSelectedCubes() {
        return safe(() => {
            if (typeof UVEditor === 'undefined' || !UVEditor || typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return [];
            return Cube.all.filter(cube => {
                if (!cube || cube.locked || !isCubeEffectivelyVisible(cube) || !cube.faces) return false;
                const faces = UVEditor.getSelectedFaces && UVEditor.getSelectedFaces(cube, false);
                return Array.isArray(faces) && faces.length > 0;
            });
        }, []);
    }

    function getEffectiveSelectedCubesForMCMO() {
        if (!isUVSelectionContextActive()) return getSelectedCubes();
        const uvSelected = getUVSelectedCubes();
        return uvSelected.length ? uvSelected : [];
    }

    function getRestoreRootGroup(cube) {
        let group = getCubeGroup(cube);
        let depth = Math.max(0, Number(state.settings.edit_restore_depth) || 0);
        while (group && depth-- > 0) {
            const parent = group.parent;
            if (parent && ((typeof Group !== 'undefined' && parent instanceof Group) || parent.type === 'group' || parent.children)) group = parent;
            else break;
        }
        return group;
    }

    function getGroupCubes(group, fallback_cube) {
        if (!group || !group.children) return fallback_cube ? [fallback_cube] : [];
        const result = [];
        const walk = children => {
            (children || []).forEach(child => {
                if (!child) return;
                if ((typeof Cube !== 'undefined' && child instanceof Cube) || child.type === 'cube') result.push(child);
                else if (child.children) walk(child.children);
            });
        };
        walk(group.children);
        return result;
    }

    function markChunksForCubes(cubes) {
        const ids = new Set();
        state.chunks.forEach(chunk => {
            if (chunk.cubes.some(c => cubes.includes(c))) ids.add(chunk.id);
        });
        ids.forEach(id => state.restored_chunks.add(id));
        return ids;
    }

    function hideChunkMeshesForCubes(cubes) {
        const ids = new Set();
        state.chunks.forEach(chunk => {
            if (chunk.cubes.some(c => cubes.includes(c))) {
                ids.add(chunk.id);
                const keepVisibleForSelectionPreview = selection_preview_cubes && chunk.cubes.some(c => selection_preview_cubes.has(c));
                if (!keepVisibleForSelectionPreview) chunk.meshes.forEach(mesh => { if (mesh) mesh.visible = false; });
            }
        });
        ids.forEach(id => state.restored_chunks.add(id));
        return ids;
    }

    function getRenderableHiddenCubesForChunk(chunk) {
        if (!chunk || !Array.isArray(chunk.cubes)) return [];
        return chunk.cubes.filter(c => {
            if (!c || !isCubeEffectivelyVisible(c)) return false;
            return state.hidden_cubes.has(c) && !selection_preview_cubes.has(c);
        });
    }

    function rebuildChunkMeshesFromHiddenCubes(chunk, scene) {
        if (!chunk || !scene) return 0;
        removeMeshesFromChunk(chunk);
        const hiddenCubes = getRenderableHiddenCubesForChunk(chunk);
        if (!hiddenCubes.length) {
            chunk.meshes = [];
            return 0;
        }
        const tempChunk = Object.assign({}, chunk, {
            name: chunk.name,
            id: chunk.id,
            cubes: hiddenCubes,
            meshes: []
        });
        const selectionStash = [];
        hiddenCubes.forEach(cube => safe(() => {
            if (!cube) return;
            selectionStash.push({ cube, selected: cube.selected });
            cube.selected = false;
            const geo = cube.mesh && cube.mesh.geometry;
            const highlight = geo && geo.attributes && geo.attributes.highlight;
            if (highlight && highlight.array) {
                highlight.array.fill(0);
                highlight.needsUpdate = true;
            }
        }));
        const meshes = safe(() => buildMeshesForChunk(tempChunk), []) || [];
        selectionStash.forEach(item => safe(() => { item.cube.selected = item.selected; }));
        chunk.meshes = meshes;
        meshes.forEach(mesh => {
            attachChunkMesh(chunk, mesh, scene);
            state.optimized_meshes.push(mesh);
        });
        return meshes.length;
    }

    function enterEditMode(silent, forceGroupChunk) {
        if (!state.enabled) {
            if (forceGroupChunk) state.settings.chunk_mode = 'group';
            optimizeModel(true);
        }
        // 只有“按组恢复”才强制切到 group chunk。
        // 点击代理只恢复最近/单个 Cube 时继续保持 root chunk，否则选中一次就从 root 切到 group，
        // 即使取消选中也会一直是更多 Mesh 的渲染路径，导致手感和无选中时不一致。
        if (forceGroupChunk && state.settings.chunk_mode !== 'group') {
            state.settings.chunk_mode = 'group';
            optimizeModel(true);
        }
        state.edit_mode = true;
        syncRuntimeHooks();
        if (!silent) quick('MCMO 编辑模式：已恢复原生 Cube 编辑路径');
    }

    function exitEditMode(silent) {
        if (!state.enabled) return;
        const restoredBeforeExit = [];
        state.restored_chunks.forEach(id => {
            const chunk = state.chunks && state.chunks.get(id);
            if (chunk && Array.isArray(chunk.cubes)) {
                chunk.cubes.forEach(cube => {
                    if (cube && !restoredBeforeExit.includes(cube)) restoredBeforeExit.push(cube);
                });
            }
        });
        restoredBeforeExit.forEach(clearCubeHighlightResidue);
        flushEditChunkSync('exit_edit_mode');
        restoreSmoothUVPanelAfterSuppress();
        rebuildRestoredChunks(true);
        restoredBeforeExit.forEach(clearCubeHighlightResidue);
        setTimeout(() => restoredBeforeExit.forEach(clearCubeHighlightResidue), 0);
        requestAnimationFrame(() => restoredBeforeExit.forEach(clearCubeHighlightResidue));
        state.edit_mode = false;
        syncRuntimeHooks();
        if (!silent) quick('MCMO 查看模式：已恢复代理预览');
    }

    function restoreSelectedGroupForEdit(silent) {
        enterEditMode(true, true);
        const selected_cubes = getSelectedCubes();
        if (!selected_cubes.length) {
            if (!silent) quick('请先在大纲或场景中选择一个 Cube，再恢复所在组');
            return;
        }
        const all_restore = getGroupRestoreSetForSelectedCubes(selected_cubes);
        if (!all_restore.length) return;
        activateNativeShellForCubes(all_restore);
        hideChunkMeshesForCubes(all_restore);
        safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
        updateView();
        if (!silent) quick(`已恢复 ${all_restore.length} 个 Cube 供编辑；编辑完成后会自动重建并返回查看模式`);
    }

    function removeMeshesFromChunk(chunk) {
        if (!chunk || !chunk.meshes) return;
        chunk.meshes.forEach(mesh => safe(() => {
            const idx = state.optimized_meshes.indexOf(mesh);
            if (idx >= 0) state.optimized_meshes.splice(idx, 1);
            if (mesh.parent) mesh.parent.remove(mesh);
            if (mesh.userData && mesh.userData.mcmo_box) {
                const box = mesh.userData.mcmo_box;
                if (box.parent) box.parent.remove(box);
                if (box.geometry) box.geometry.dispose();
                if (box.material) box.material.dispose();
            }
            if (mesh.geometry) mesh.geometry.dispose();
        }));
        chunk.meshes = [];
    }

    function rebuildChunksByIds(ids, silent) {
        if (!state.enabled) return;
        if (navigation_drag_active) {
            // 导航拖动期间不要重建，避免卡顿
            return;
        }
        ids = (ids || []).filter(Boolean);
        if (!ids.length) return;
        const scene = getPreviewScene();
        if (!scene) return;
        setMCMOProgress('Sync chunks', 0.15, true);
        let mesh_count = 0;
        let index = 0;
        const total = Math.max(1, ids.length);
        ids.forEach(id => {
            const chunk = state.chunks.get(id);
            if (!chunk) return;
            mesh_count += rebuildChunkMeshesFromHiddenCubes(chunk, scene);
            index++;
            setMCMOProgress(`Sync ${index}/${total}`, 0.15 + 0.7 * (index / total), true);
        });
        scheduleDetachGuard(1200);
        updateView();
        schedulePostBlockHoverRefresh(0);
        cancelAsyncPickIndexRebuildQueue(true);
        async_pick_index = null;
        scheduleAsyncPickIndexRebuild(80, true);
        if (!silent) quick(`已重建 ${ids.length} 个 Chunk / ${mesh_count} 个 Mesh`);
    }

    function syncOptimizedViewMode(reason) {
        if (!state.enabled || !state.chunks || !state.chunks.size) return;
        if (navigation_drag_active) {
            setTimeout(() => syncOptimizedViewMode(reason), 120);
            return;
        }
        mcmo_last_view_mode = getCurrentViewMode();
        rebuildChunksByIds(Array.from(state.chunks.keys()), true);
        finishMCMOProgress('View synced', true);
        updateFloatingWidget();
        log('view mode synced', mcmo_last_view_mode, reason || '');
    }

    function handleViewModeChangedCompat() {
        const mode = getCurrentViewMode();
        if (mode === mcmo_last_view_mode) return;
        mcmo_last_view_mode = mode;
        if (!state.enabled) {
            updateFloatingWidget();
            return;
        }
        setMCMOProgress('View mode', 0.1, true);
        setTimeout(() => syncOptimizedViewMode('view_mode'), 0);
    }

    function rebuildRestoredChunks(silent) {
        if (!state.enabled || !state.restored_chunks.size) {
            if (!silent) quick('没有已恢复的组需要重建');
            return;
        }
        if (navigation_drag_active) {
            // 导航拖动期间不要重建，避免卡顿
            return;
        }
        disposeSelectionPreviewMesh();
        const scene = getPreviewScene();
        if (!scene) return;
        const ids = Array.from(state.restored_chunks);
        let cube_count = 0, mesh_count = 0;
        ids.forEach(id => {
            const chunk = state.chunks.get(id);
            if (!chunk) return;
            chunk.cubes.forEach(clearCubeHighlightResidue);
            removeMeshesFromChunk(chunk);
            const meshes = buildMeshesForChunk(chunk);
            chunk.meshes = meshes;
            meshes.forEach(mesh => {
                attachChunkMesh(chunk, mesh, scene);
                state.optimized_meshes.push(mesh);
                mesh_count++;
            });
            hideCubes(chunk.cubes);
            chunk.cubes.forEach(clearCubeHighlightResidue);
            cube_count += chunk.cubes.length;
        });
        state.restored_chunks.clear();
        scheduleDetachGuard(1200);
        updateView();
        schedulePostBlockHoverRefresh(0);
        rememberAsyncPickIndexSnapshot(async_pick_index);
        cancelAsyncPickIndexRebuildQueue(true);
        async_pick_index = null;
        scheduleAsyncPickIndexRebuild(80, true);
        if (!silent) quick(`已重建 ${ids.length} 个组 / ${cube_count} 个 Cube / ${mesh_count} 个 Mesh`);
    }

    function rebuildDirtyChunkMeshesPreserveRestored(cubes, silent, options) {
        // 编辑模式下，真实 Cube 会被恢复出来直接显示；对应 Chunk 代理如果不更新，
        // 就会继续显示旧位置的合并 mesh。这里只重建受影响 chunk 的“仍隐藏 Cube”部分，
        // 排除当前已恢复/正在编辑的真实 Cube，避免新 mesh 与真实 Cube 重叠。
        if (!state.enabled || !isCubeEditContextActive()) return;
        if (navigation_drag_active) {
            // 导航拖动期间不要重建，避免卡顿
            return;
        }
        const scene = getPreviewScene();
        if (!scene) return;
        const ids = new Set();
        if (cubes && cubes.length) {
            state.chunks.forEach(chunk => {
                if (chunk.cubes.some(c => cubes.includes(c))) ids.add(chunk.id);
            });
        } else {
            state.restored_chunks.forEach(id => ids.add(id));
        }
        if (!ids.size) return;
        let mesh_count = 0;
        const affectedPickCubes = [];
        ids.forEach(id => {
            const chunk = state.chunks.get(id);
            if (!chunk) return;
            mesh_count += rebuildChunkMeshesFromHiddenCubes(chunk, scene);
            state.restored_chunks.add(id);
            chunk.cubes.forEach(cube => { if (cube && !affectedPickCubes.includes(cube)) affectedPickCubes.push(cube); });
        });
        updateView();
        schedulePostBlockHoverRefresh(0);
        if (!options || !options.keepPickIndex) {
            if (!refreshAsyncPickIndexForCubes(cubes || affectedPickCubes, { rebuildWhenLarge: true })) {
                rememberAsyncPickIndexSnapshot(async_pick_index);
                cancelAsyncPickIndexRebuildQueue(true);
                async_pick_index = null;
                scheduleAsyncPickIndexRebuild(80, true);
            }
        } else {
            refreshAsyncPickIndexForCubes(cubes || affectedPickCubes);
        }
        captureUndoRenderPostSnapshot('dirty_chunk_sync');
        if (!silent) quick(`已同步 ${ids.size} 个 Chunk Mesh / ${mesh_count} 个 Mesh`);
    }

    function collapseAllGroups() {
        if (typeof Group === 'undefined' || !Group.all) {
            quick('当前格式没有 Group.all');
            return;
        }
        Group.all.forEach(group => {
            if ('isOpen' in group) group.isOpen = false;
            if ('open' in group) group.open = false;
            if ('opened' in group) group.opened = false;
        });
        safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
        quick('已尝试收起所有组');
    }

    function groupStats() {
        const cubes = collectCubes();
        const chunks = createChunks(cubes);
        const rows = [];
        chunks.forEach(chunk => {
            rows.push({ name: chunk.name, count: chunk.cubes.length, id: chunk.id });
        });
        rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
        return rows;
    }

    function openGroupManager() {
        const rows = groupStats();
        const html = rows.length
            ? `<div style="max-height:360px; overflow:auto;">
                <table style="width:100%; border-collapse:collapse;">
                    <thead><tr><th style="text-align:left;">组/Chunk</th><th style="text-align:right;">Cube 数</th></tr></thead>
                    <tbody>${rows.map(r => `<tr><td style="padding:4px 6px; border-top:1px solid var(--color-border);">${escapeHTML(r.name)}</td><td style="padding:4px 6px; text-align:right; border-top:1px solid var(--color-border);">${r.count}</td></tr>`).join('')}</tbody>
                </table>
              </div>`
            : '<p>没有可统计的 Cube。</p>';

        if (typeof Dialog === 'undefined') {
            quick(rows.map(r => `${r.name}: ${r.count}`).join(' | ') || '没有可统计的 Cube', 6000);
            return;
        }

        new Dialog({
            id: 'mcmo_group_manager',
            title: 'MCMO 组管理 / Chunk 统计',
            width: 520,
            lines: [
                `<p>当前采用按 Group 分 Chunk。这里替代不稳定的“大纲只显示组”CSS 方案。</p>`,
                html,
                `<p style="opacity:.75;">状态：${state.enabled ? '已优化' : '未优化'}；上次：${state.last_cube_count} Cube / ${state.last_chunk_count} Chunk / ${state.last_build_time}ms</p>`
            ],
            buttons: ['优化', '恢复', '收起所有组', '关闭'],
            onButton(button) {
                if (button === 0) optimizeModel(false);
                if (button === 1) restoreModel(false);
                if (button === 2) collapseAllGroups();
            }
        }).show();
    }

    function escapeHTML(str) {
        return String(str).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
    }

    function openSettingsDialog() {
        if (typeof Dialog === 'undefined') {
            quick('当前环境不支持设置对话框');
            return;
        }
        const toggle = (label, value, description) => ({
            label,
            type: 'checkbox',
            style: 'toggle_switch',
            value,
            description
        });
        const info = text => ({
            type: 'info',
            text,
            full_width: true
        });
        const number = (label, value, min, max, step, description, condition) => ({
            label,
            type: 'number',
            value,
            min,
            max,
            step,
            description,
            condition
        });
        new Dialog({
            id: 'mcmo_settings_dialog_v13',
            title: '多 Cube Mesh 优化器设置',
            form: {
                _basic_info: info('**推荐配置** 适合大多数 Cube 数量较多的模型。正式版默认优先保证查看与编辑稳定，必要时再打开高级项。'),
                build_mode: {
                    label: '合并方式',
                    type: 'select',
                    value: state.settings.build_mode,
                    description: '内部面剔除通常更快；普通合并保留更多原始面。',
                    options: {
                        simple: '普通合并',
                        culled_faces: '剔除内部面'
                    }
                },
                chunk_mode: {
                    label: '分块方式',
                    type: 'select',
                    value: state.settings.chunk_mode,
                    description: 'root 更适合查看大模型；group 更适合局部编辑。',
                    options: {
                        root: '查看优先',
                        group: '编辑优先'
                    }
                },
                animation_proxy_enabled: toggle('动画模式代理', state.settings.animation_proxy_enabled, '在动画模式下让优化代理跟随骨骼。'),
                include_hidden_cubes: toggle('合并隐藏 Cube', state.settings.include_hidden_cubes, '开启后隐藏的 Cube 也会进入优化代理。通常保持关闭。'),
                _edit_info: info('**编辑与选择** 这些选项决定点击代理 Cube 后如何恢复原生 Cube，以及编辑结束后是否主动重建代理。'),
                edit_operation_mode: {
                    label: '编辑操作模式',
                    type: 'select',
                    value: state.settings.edit_operation_mode,
                    description: '流畅模式减少编辑中的 UI 同步；兼容模式更接近 Blockbench 原生行为。',
                    options: {
                        smooth: '流畅优先',
                        compatible: '兼容优先'
                    }
                },
                edit_restore_depth: number('编辑恢复层级', state.settings.edit_restore_depth, 0, 4, 1, '0 只恢复目标 Cube；数值越大，编辑时恢复的父级越多，性能开销也越高。'),
                async_pick_enabled: toggle('点击代理恢复 Cube', state.settings.async_pick_enabled, '点击优化代理后恢复对应原生 Cube，便于继续编辑。'),
                auto_restore_group_on_select: toggle('选中时自动恢复', state.settings.auto_restore_group_on_select, '选中隐藏 Cube 后自动恢复最小可编辑范围。'),
                auto_rebuild_restored_group_after_edit: toggle('编辑后自动重建', state.settings.auto_rebuild_restored_group_after_edit, '编辑结束后自动重建已恢复的 Chunk。超大模型建议关闭。'),
                show_selection_prompt: toggle('显示选中提示', state.settings.show_selection_prompt, '选中代理 Cube 后显示“已恢复，可编辑”的提示。'),
                precision_tool_raycast_optimization: toggle('精确工具拾取优化', state.settings.precision_tool_raycast_optimization, '优化刀具、顶点捕捉等精确工具的拾取范围。'),
                _view_info: info('**视图与面板** 这些选项主要影响拖动视角、大纲刷新和 UV 面板显示。遇到 UV 或大纲卡顿时优先调整这里。'),
                uv_panel_enabled_when_optimized: toggle('启用原生 UV 面板', state.settings.uv_panel_enabled_when_optimized, '开启后 UV 面板完全按 Blockbench 原生逻辑显示；关闭时使用 MCMO 性能模式。'),
                uv_panel_selected_cube_limit: number('UV 性能模式显示数量', state.settings.uv_panel_selected_cube_limit, 1, 16, 1, 'UV 性能模式下最多显示多少个已选 Cube 的 UV。大量选择时建议保持 5。'),
                navigation_render_selected_only: toggle('导航只渲染当前预览', state.settings.navigation_render_selected_only, '旋转或平移视角时减少参与渲染的预览对象。'),
                hide_selection_helpers_during_navigation: toggle('导航隐藏选择辅助', state.settings.hide_selection_helpers_during_navigation, '移动视角时临时隐藏选框和辅助显示。'),
                hide_outliner_during_navigation: toggle('导航冻结大纲', state.settings.hide_outliner_during_navigation, '移动视角时暂停大纲和集合刷新。'),
                hide_preview_overlays_during_navigation: toggle('导航隐藏预览覆层', state.settings.hide_preview_overlays_during_navigation, '移动视角时隐藏 Orbit Gizmo 等预览层覆盖物。'),
                _advanced_info: info('**高级与诊断** 下面的选项通常不需要调整。只有在显卡压力、窗口拖动卡顿或需要分析用户问题时再打开。'),
                navigation_reduce_pixel_ratio: toggle('导航降低分辨率', state.settings.navigation_reduce_pixel_ratio, '移动视角时降低渲染分辨率，换取更高帧率。'),
                navigation_pixel_ratio_scale: number('导航分辨率倍率', state.settings.navigation_pixel_ratio_scale, 0.35, 1, 0.05, '开启“导航降低分辨率”后生效。数值越低越流畅，但画面越糊。', form => !!form.navigation_reduce_pixel_ratio),
                undo_render_cache_enabled: toggle('撤销重做视觉缓存', state.settings.undo_render_cache_enabled, '保留最近几步代理 Mesh 快照，降低撤销重做后重新合并的概率。'),
                undo_render_cache_steps: number('视觉缓存步数', state.settings.undo_render_cache_steps, 0, 5, 1, '缓存更多步骤会增加内存占用。正式版建议 3 步以内。', form => !!form.undo_render_cache_enabled),
                log_debug: toggle('输出诊断日志', state.settings.log_debug, '在控制台输出优化统计、渲染对象审计和调试信息。反馈性能问题时建议临时开启。')
            },
            onConfirm(form) {
                const prevUVPanelEnabled = state.settings.uv_panel_enabled_when_optimized;
                Object.keys(form || {}).forEach(key => {
                    if (key in state.settings) state.settings[key] = form[key];
                });
                resetDragAutofit();
                applyCompatibilitySafeSettings();
                if (prevUVPanelEnabled !== state.settings.uv_panel_enabled_when_optimized) applyMCMOPanelOptimizationToggle('uv_panel_enabled_when_optimized');
                updateMCMOControlWidgets();
                if (state.enabled) {
                    syncRuntimeHooks();
                    optimizeModel(false);
                }
            }
        }).show();
    }
