    function installViewModeCompatPatch() {
        if (mcmo_view_mode_patch) return;
        mcmo_last_view_mode = getCurrentViewMode();
        const viewMode = safe(() => typeof BarItems !== 'undefined' && BarItems.view_mode, null);
        if (!viewMode) return;
        const patch = { viewMode, originals: {} };
        ['onChange', 'change', 'set'].forEach(key => {
            if (typeof viewMode[key] !== 'function') return;
            patch.originals[key] = viewMode[key];
            viewMode[key] = function() {
                const result = patch.originals[key].apply(this, arguments);
                setTimeout(handleViewModeChangedCompat, 0);
                return result;
            };
        });
        mcmo_view_mode_patch = patch;
    }

    function uninstallViewModeCompatPatch() {
        if (!mcmo_view_mode_patch) return;
        const viewMode = mcmo_view_mode_patch.viewMode;
        Object.keys(mcmo_view_mode_patch.originals || {}).forEach(key => {
            safe(() => { viewMode[key] = mcmo_view_mode_patch.originals[key]; });
        });
        mcmo_view_mode_patch = null;
    }

    function registerEvents() {
        addListener('render_frame', handleRenderFrameForDragScheduler);
        addListener('render_frame', () => syncAnimationSelectionHelper(false));
        addListener('display_animation_frame', () => scheduleAnimationProxyVisualSync(true));
        addListener('display_default_pose', () => scheduleAnimationProxyVisualSync(true));
        addListener('init_edit', handleUndoRenderInitEdit);
        addListener('finished_edit', scheduleRebuild);
        addListener('finished_edit', handleUndoRenderFinishedEdit);
        // 编辑结束（包括原生 rotate/resize 松手）后强制同步 chunk mesh，否则合并 mesh 不变。
        addListener('finished_edit', handleFinishedEditChunkSync);
        addListener('update_selection', refreshNativeVertexSnapSelection);
        addListener('update_selection', handleSelectionHighlightResidueUpdate);
        addListener('update_selection', refreshOutlinerSelectionStateNow);
        addListener('update_selection', () => {
            if (shouldUseAnimationProxyMode()) scheduleAnimationProxyVisualSync(true);
        });
        addListener('undo', data => handleUndoRedo('undo', data));
        addListener('redo', data => handleUndoRedo('redo', data));
        addListener('change_texture', data => {
            clearUndoRenderCache('change_texture');
            scheduleRebuild(data);
        });
        addListener('update_texture', data => {
            clearUndoRenderCache('update_texture');
            scheduleRebuild(data);
        });
        addListener('update_visibility', handleVisibilityChanged);
        addListener('update_view', handleVisibilityChanged);
        addListener('change_view_mode', handleViewModeChangedCompat);
        addListener('update_selection', scheduleAutoRestoreSelectedGroup);
        addListener('save_editor_state', ({project}) => {
            captureMCMORuntime(project);
        });
        addListener('load_editor_state', ({project}) => {
            restoreMCMORuntime(project);
        });
        addListener('unselect_project', ({project}) => {
            const key = getMCMOProjectKey(project);
            if (key && mcmo_closing_project_keys.has(key)) {
                mcmo_closing_project_keys.delete(key);
                clearMCMORuntimeStateOnly();
                return;
            }
            if (key && key === mcmo_active_project_key) captureMCMORuntime(project, true);
            else captureActiveMCMORuntime(true);
            cancelMCMOProjectTimers();
            clearMCMORuntimeStateOnly();
            forceFlushStaticOutlinerForProjectSwitch();
        });
        addListener('select_project', ({project}) => {
            mcmo_select_project_timer = cancelTimer(mcmo_select_project_timer);
            if (mcmo_active_project_key && mcmo_active_project_key !== getMCMOProjectKey(project)) {
                captureActiveMCMORuntime(true);
            }
            restoreMCMORuntime(project);
            forceFlushStaticOutlinerForProjectSwitch();
            updateFloatingWidget();
        });
        addListener('close_project', ({project}) => {
            const key = getMCMOProjectKey(project);
            if (key) mcmo_closing_project_keys.add(key);
            forgetMCMORuntime(project);
            if (!project || key === mcmo_active_project_key) {
                clearMCMORuntimeStateOnly();
            }
        });
        const handleModeChange = () => {
            if (!state.enabled) return;
            if (isNativePrecisionToolSelected()) return;
            animation_proxy_mode_timer = cancelTimer(animation_proxy_mode_timer);
            animation_proxy_mode_timer = setTimeout(() => {
                animation_proxy_mode_timer = null;
                if (state.enabled && (isDisplayModeActive() || display_mode_native_bypass_active || isPaintModeActive() || paint_mode_native_bypass_active)) syncRuntimeHooks();
                else if (state.enabled) {
                    optimizeModel(true);
                    syncAnimationSelectionHelper(true);
                }
                else syncRuntimeHooks();
            }, 0);
        };
        const handleModeUnselect = (event) => {
            const modeId = safe(() => event && event.mode && event.mode.id, '');
            if (modeId === 'animate') clearAnimationGroupSelectionOnLeave();
            handleModeChange();
        };
        addListener('select_mode', handleModeChange);
        addListener('unselect_mode', handleModeUnselect);
        addListener('select_tool', handleModeChange);
        addListener('change_tool', handleModeChange);
        addListener('update_tool', handleModeChange);
        installViewModeCompatPatch();
        installModelScalerCompatPatch();
    }

    Plugin.register(PLUGIN_ID, {
        title: 'Multi Cube Mesh Optimizer',
        author: 'AI Assistant',
        description: '面向 Blockbench 大量 Cube 模型的视口性能优化插件。通过合并代理、按需恢复、UV 面板性能模式、动画代理和 4.12 兼容处理，降低查看、选择、编辑、隐藏显示和撤销重做时的卡顿。',
        icon: 'view_in_ar',
        version: VERSION,
        variant: 'both',
        min_version: '4.0.0',
        onload() {
            registerUI();
            registerEvents();
            quick('Multi Cube Mesh Optimizer v' + VERSION + ' 已加载');
        },
        onunload() {
            mcmo_select_project_timer = cancelTimer(mcmo_select_project_timer);
            restoreModel(true);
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
            uninstallHighlightErrorSuppressor();
            uninstallCubeHighlightPatch();
            uninstallRaycasterPatch();
            uninstallAnimationRaycastPatch();
            uninstallAnimationSyncPatch();
            uninstallPrecisionToolRaycastPatch();
            uninstallToolSelectPatch();
            uninstallViewModeCompatPatch();
            uninstallModelScalerCompatPatch();
            uninstallAsyncPickClickHandler();
            disposeLightweightHoverHighlight();
            disposeMCMOVertexSnapPoints();
            disposeFastMoveSharedResources();
            if (empty_geometry) empty_geometry.dispose();
            empty_geometry = null;
            removeListeners();
            unregisterUI();
            quick('Multi Cube Mesh Optimizer 已卸载');
        }
    });

})();
