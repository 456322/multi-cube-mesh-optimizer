    function syncUVPanel() {
        if (state.enabled && !state.settings.uv_panel_enabled_when_optimized) {
            installUVAllElementsLimitPatch();
            markMCMOUVStaticIndexDirty();
        } else {
            uninstallUVAllElementsLimitPatch();
        }
        updateFloatingWidget();
    }

    function toggleUVPanel() {
        state.settings.uv_panel_enabled_when_optimized = !state.settings.uv_panel_enabled_when_optimized;
        syncUVPanel();
    }

    function openSettingsDialog() {
        const dialog = new Dialog({
            id: 'mcmo_settings',
            title: '多 Cube 优化器设置',
            form: {
                group_batches: {
                    type: 'checkbox', label: '合并同材质骨骼绘制', value: state.settings.group_batches,
                    description: '在 WebGL 2 视口合并同材质骨骼、贴图 Cube 和轮廓。单贴图模型支持按原生深度排序，复杂材质或排序冲突时保留原生绘制。'
                },
                frustum_culling: {
                    type: 'checkbox', label: '视锥剔除', value: state.settings.frustum_culling,
                    description: '跳过视口外的 Cube 批次。只影响绘制，保留选区、拾取和编辑数据。'
                },
                bulk_transform: {
                    type: 'checkbox', label: '预览枢轴和全选手柄变换', value: state.settings.bulk_transform,
                    description: '支持枢轴和全选手柄预览。缩放模型选中至少 128 个兼容 Cube 时可用 GPU 预览，点击应用后更新模型和盒式 UV。全选的大模型拖动尺寸滑块时只预览形状，松手写入。'
                },
                adaptive_render: {
                    type: 'checkbox', label: '按视角变化调度渲染', value: state.settings.adaptive_render,
                    description: '默认关闭。开启后，编辑模式静止时约每秒重绘 10 次。绘画、动画、显示调整和姿势模式持续绘制。'
                },
                elapsed_fps: {
                    type: 'checkbox', label: '按实际耗时统计 FPS', value: state.settings.elapsed_fps,
                    description: '按实际渲染帧间隔计时。遇到长帧时读数变色，悬停可查看时长。关闭后恢复原生计数器。'
                },
                cube_hover: {
                    type: 'checkbox', label: '优化 Cube 鼠标悬停', value: state.settings.cube_hover,
                    description: '为纯 Cube 模型的悬停、顶点捕捉和刀具移动缩小检测范围。保留原生点击、吸附和切割操作。'
                },
                vue_panels: {
                    type: 'checkbox', label: '优化 Cube 列表和原生 UV 面板', value: state.settings.vue_panels,
                    description: '精简列表图标，合并重叠的盒式 UV，缩放时只绘制视口附近的 UV。'
                },
                resize_preview: {
                    type: 'checkbox', label: '拖动分隔线时预览布局', value: state.settings.resize_preview,
                    description: '拖动时每帧预览一次尺寸，松手后再更新所有面板、视口和元素。'
                },
                timeline_elements: {
                    type: 'checkbox', label: '优化时间轴关键帧', value: state.settings.timeline_elements,
                    description: '仅显示视口附近和选中的关键帧。声音波形和曲线编辑器保留原生绘制。'
                },
                uv_panel_enabled_when_optimized: {
                    type: 'checkbox', label: '启用原生 UV 面板', value: state.settings.uv_panel_enabled_when_optimized,
                    description: '关闭后，所有元素视图使用静态 UV 图层。'
                },
                uv_panel_selected_cube_limit: {
                    type: 'number', label: 'UV 性能模式显示数量',
                    value: state.settings.uv_panel_selected_cube_limit, min: 1, max: 16, step: 1,
                    condition: form => !form.uv_panel_enabled_when_optimized
                }
            },
            onConfirm(form) {
                state.settings.group_batches = !!form.group_batches;
                state.settings.frustum_culling = !!form.frustum_culling;
                previewScheduler?.wake();
                state.settings.bulk_transform = !!form.bulk_transform;
                state.settings.adaptive_render = !!form.adaptive_render;
                state.settings.elapsed_fps = !!form.elapsed_fps;
                state.settings.cube_hover = !!form.cube_hover;
                state.settings.vue_panels = !!form.vue_panels;
                state.settings.resize_preview = !!form.resize_preview;
                state.settings.timeline_elements = !!form.timeline_elements;
                state.settings.uv_panel_enabled_when_optimized = !!form.uv_panel_enabled_when_optimized;
                state.settings.uv_panel_selected_cube_limit = Math.min(16, Math.max(1, Math.round(form.uv_panel_selected_cube_limit) || 5));
                syncFrameRate();
                syncPreviewScheduler();
                syncVuePanels();
                syncHover();
                syncTimeline();
                syncUVPanel();
                dialog.hide();
            }
        });
        dialog.show();
    }

    // Blockbench ends mouse gizmo drags on mouseup, which the browser may
    // omit after pointercancel. Never consume input or release a different pointer.
    let transformPress = null;
    function watchTransformCancellation() {
        function start(event) {
            if (!state.enabled || event.button !== 0 || event.pointerType === 'touch' ||
                typeof Transformer === 'undefined' || event.target !== Transformer.canvas ||
                Mode.selected?.id !== 'edit' || Undo.current_save || transformPress) return;
            transformPress = {id: event.pointerId, canvas: event.target};
        }
        function end(event) {
            if (!transformPress || (event.pointerId != null && transformPress.id !== event.pointerId)) return;
            const {canvas} = transformPress;
            transformPress = null;
            if (event.type === 'pointerup' || !state.enabled || canvas !== Transformer.canvas ||
                !(Transformer.dragging || Transformer.was_clicked) || typeof Transformer.cancelMovement !== 'function') return;
            // Native code ignores button -1 on a real pointercancel.
            const release = new MouseEvent('mouseup', {button: 0, clientX: event.clientX || 0, clientY: event.clientY || 0});
            safe(() => Transformer.cancelMovement(release, false));
        }
        function hidden(event) {
            if (document.hidden) end(event);
        }
        for (const [target, type, fn] of [
            [document, 'pointerdown', start], [document, 'pointerup', end],
            [document, 'pointercancel', end], [document, 'visibilitychange', hidden], [window, 'blur', end]
        ]) {
            target.addEventListener(type, fn, {capture: true, passive: true});
            bufferListeners.push(() => target.removeEventListener(type, fn, true));
        }
    }

    let projectTransition = null;
    let retainedProjectPanels = false;

    // Hold the Outliner root watcher through the first target frame. Native
    // ModelProject.select() still updates the active project synchronously,
    // while Vue applies the keyed tree only after the viewport is responsive.
    function deferOutlinerSwitch() {
        const vm = typeof Panels !== 'undefined' && Panels.outliner?.inside_vue;
        const watcher = vm?._watcher;
        const panel = vm?.$el;
        if (!vm || !watcher || !panel?.isConnected || typeof watcher.update !== 'function' ||
            typeof watcher.run !== 'function' || watcher.vm !== vm || watcher.lazy || watcher.sync) return null;
        const update = watcher.update, run = watcher.run;
        const updateDescriptor = Object.getOwnPropertyDescriptor(watcher, 'update');
        const runDescriptor = Object.getOwnPropertyDescriptor(watcher, 'run');
        if (updateDescriptor ? !updateDescriptor.writable : !Object.isExtensible(watcher)) return null;
        if (runDescriptor ? !runDescriptor.writable : !Object.isExtensible(watcher)) return null;
        let active = true, dirty = false, project = null, raf = null, timer = null, deadline = null, token;
        const inert = panel.inert;
        const ariaBusy = panel.getAttribute('aria-busy');
        const state = {
            loaded(value) {
                project = value;
                // A native target may not emit the optimized preview frame.
                // Keep input blocked only briefly there, while optimized
                // targets retain the longer first-frame safety window.
                if (!enabledProjects.has(value) && deadline != null) {
                    clearTimeout(deadline);
                    deadline = setTimeout(state.release, 100);
                }
            },
            release() {
                if (!active) return;
                active = false;
                token?.delete();
                if (raf != null) cancelAnimationFrame(raf);
                if (timer != null) clearTimeout(timer);
                if (deadline != null) clearTimeout(deadline);
                if (watcher.update === blockedUpdate) {
                    if (updateDescriptor) Object.defineProperty(watcher, 'update', updateDescriptor);
                    else delete watcher.update;
                }
                if (watcher.run === blockedRun) {
                    if (runDescriptor) Object.defineProperty(watcher, 'run', runDescriptor);
                    else delete watcher.run;
                }
                if (dirty && watcher.active && !vm._isDestroyed) update.call(watcher);
                Vue.nextTick(() => {
                    setOutlinerSwitchHeld(false);
                    panel.inert = inert;
                    if (ariaBusy == null) panel.removeAttribute('aria-busy');
                    else panel.setAttribute('aria-busy', ariaBusy);
                });
            }
        };
        function blockedUpdate() {
            if (this !== watcher || !active) return update.apply(this, arguments);
            dirty = true;
        }
        function blockedRun() {
            if (this !== watcher || !active) return run.apply(this, arguments);
            dirty = true;
        }
        Object.defineProperty(watcher, 'update', updateDescriptor
            ? {...updateDescriptor, value: blockedUpdate}
            : {value: blockedUpdate, writable: true, configurable: true});
        Object.defineProperty(watcher, 'run', runDescriptor
            ? {...runDescriptor, value: blockedRun}
            : {value: blockedRun, writable: true, configurable: true});
        panel.inert = true;
        panel.setAttribute('aria-busy', 'true');
        setOutlinerSwitchHeld(true);
        token = Blockbench.on('render_frame', () => {
            // select() may synchronously render the target before it returns.
            // Do not release until loaded() arms this transition after select.
            if (!project) return;
            if (Project !== project) return state.release();
            if (raf != null) return;
            raf = requestAnimationFrame(() => {
                raf = null;
                timer = setTimeout(() => { timer = null; state.release(); }, 0);
            });
        });
        deadline = setTimeout(state.release, 1500);
        return state;
    }

    function deactivateProject(keepPanels = false) {
        transformPress = null;
        cancelMCMOCommand();
        state.enabled = false;
        state.usingBuffers = false;
        syncPreviewScheduler();
        syncHover();
        cameraStats = null;
        editStats = null;
        activeProject = null;
        for (const dispose of bufferListeners.splice(0)) safe(dispose);
        for (const binding of renderers.values()) uninstallPreviewRenderer(binding);
        state.last_cube_count = state.last_chunk_count = 0;
        retainedProjectPanels = keepPanels;
        if (!keepPanels) {
            syncVuePanels();
            syncTimeline();
            syncUVPanel();
        }
    }

    // The panel components are shared by all project tabs. Retain their
    // patches only across one synchronous switch to another optimized tab,
    // before Vue can flush an intermediate native rendering of every row.
    function installProjectTransitions() {
        if (typeof ModelProject !== 'function') return;
        const proto = ModelProject.prototype;
        const own = Object.getOwnPropertyDescriptor(proto, 'select');
        const original = own?.value;
        if (!own?.writable || typeof original !== 'function') return;
        function select() {
            const activeOptimization = state.enabled && activeProject === getMCMOProjectKey();
            const retainedPanels = retainedProjectPanels && ModelProject.all.includes(this);
            if (!(this instanceof ModelProject) || projectTransition || this === getMCMOProjectKey() ||
                (!activeOptimization && !retainedPanels) ||
                this.locked || activeProject?.locked || this.EditSession || activeProject?.EditSession ||
                !ModelProject.all.includes(this)) return original.apply(this, arguments);
            const transition = projectTransition = {from: activeProject, to: this};
            const largeTree = (this.elements?.length || 0) >= 128 &&
                (this.outliner?.length || 0) > 0;
            const outliner = largeTree ? deferOutlinerSwitch() : null;
            let switched = false, optimized = false;
            try {
                const result = original.apply(this, arguments);
                switched = result !== false && getMCMOProjectKey() === this;
                optimized = switched && state.enabled && activeProject === this;
                if (switched) outliner?.loaded(this);
                else outliner?.release();
                return result;
            } catch (error) {
                outliner?.release();
                throw error;
            } finally {
                if (projectTransition === transition) projectTransition = null;
                if (retainedProjectPanels) {
                    if (optimized) retainedProjectPanels = false;
                    else if (!switched) deactivateProject();
                }
            }
        }
        Object.defineProperty(proto, 'select', {...own, value: select});
        listeners.push(() => {
            if (proto.select === select) Object.defineProperty(proto, 'select', own);
            projectTransition = null;
        });
    }

    function unselectProject({project} = {}) {
        // Vue panel patches are independent of the VBO cache. Keep them while
        // moving to an unoptimized tab too. Removing a patched row forces an
        // update for every expanded Cube, and installing it again on return
        // repeats the same tree-wide work. Restore the native panels only when
        // the user explicitly disables MCMO or the plugin is unloaded.
        const keepPanels = !!(projectTransition && projectTransition.from === project &&
            project === activeProject && ModelProject.all.includes(projectTransition.to));
        deactivateProject(keepPanels);
    }

    function optimizeModel(silent) {
        if (!getMCMOProjectKey() || !Project.model_3d ||
            !(Project.elements.length || Project.animations?.length || Modes.animate)) {
            finishMCMOProgress('无模型', false);
            if (!silent) quick('请先打开要优化的模型或动画');
            return;
        }
        enabledProjects.add(Project);
        activeProject = Project;
        if (!state.enabled) {
            registerBufferEvents();
            cameraStats = {billboardSkips: 0};
            safe(() => installBillboardGuard(bufferListeners, cameraStats));
            watchTransformCancellation();
            state.enabled = true;
            safe(() => installResizePreview(bufferListeners, editStats));
            safe(() => installUVDrag(bufferListeners, editStats));
            // ModelScaler is independent of the gizmo and selection hooks.
            // A plugin wrapping updateSelection should not disable the dialog.
            safe(() => installScaleDialog(bufferListeners, editStats));
            safe(() => installBulkActions(bufferListeners, editStats));
            safe(() => installDeleteActions(bufferListeners, editStats));
        }
        syncPreviewScheduler();
        markBuffersStale();
        syncPreviews();
        syncVuePanels();
        syncTimeline();
        syncUVPanel();
        const binding = renderers.get(Preview.selected?.renderer);
        if (binding && canRenderBuffers(binding, Canvas.scene, binding.preview.camera)) {
            try {
                prepareRenderView(binding, Canvas.scene);
            } catch (error) {
                console.error('[MCMO]', error);
                restoreModel(true);
                finishMCMOProgress('缓存失败', false);
                quick('VBO 缓存创建失败，已恢复原生渲染');
                return;
            }
        }
        syncHover();
        const stats = getBufferStats();
        const timeline = removeTimelinePatch && Modes.animate;
        finishMCMOProgress(stats.usingBuffers ? '已缓存' : timeline ? '时间轴' : '原生渲染', true);
        if (!silent) quick(stats.usingBuffers
            ? '已缓存 ' + stats.cachedCubes + ' 个 Cube，' + (stats.batches + stats.selectionDraws) + ' 个绘制批次'
            : timeline ? '已启用时间轴关键帧优化' : '已启用优化，当前视图使用原生渲染');
    }

    function rebuildOptimized(silent) {
        optimizeModel(silent);
    }

    function restoreModel(silent) {
        if (activeProject) enabledProjects.delete(activeProject);
        deactivateProject();
        finishMCMOProgress('已恢复', true);
        if (!silent) quick('已恢复原生面板并释放 VBO 缓存');
    }

    function selectProject({project}) {
        if (project === activeProject) return;
        const continuing = retainedProjectPanels && projectTransition?.to === project &&
            project === getMCMOProjectKey();
        if (!continuing && (state.enabled || activeProject || retainedProjectPanels)) deactivateProject();
        if (project === getMCMOProjectKey() && enabledProjects.has(project)) optimizeModel(true);
    }

    // Blockbench reuses the Plugin instance on a file reload. Keep only
    // project identities (weakly) and preferences, never an old GPU cache.
    const reloadState = Symbol.for('multi_cube_mesh_optimizer.reload');
    let loadedRevision;
    Plugin.register(PLUGIN_ID, {
        title: 'Multi Cube Mesh Optimizer',
        author: 'AI Assistant',
        description: '缓存 Cube 顶点和索引，优化变换手柄、批量删除、视口预览、大纲、UV 和时间轴关键帧。',
        icon: 'view_in_ar',
        version: VERSION,
        variant: 'both',
        min_version: '4.0.0',
        onload() {
            loadedRevision = this.cache_version;
            const resume = this[reloadState];
            delete this[reloadState];
            if (resume) {
                Object.assign(state.settings, resume.settings);
                for (const project of ModelProject.all) if (resume.projects.has(project)) enabledProjects.add(project);
            }
            registerUI();
            syncFrameRate();
            installProjectTransitions();
            installPixelGridReuse();
            listen(Blockbench, 'select_mode', updateFloatingWidget);
            listen(Blockbench, 'unselect_project', unselectProject);
            listen(Blockbench, 'select_project', selectProject);
            listen(Blockbench, 'close_project', ({project = Project} = {}) => {
                if (project === activeProject) deactivateProject();
                enabledProjects.delete(project);
            });
            window.__mcmo_api = {
                isEnabled() { return state.enabled; },
                isCubeHidden() { return false; },
                getCubeOriginalInfo(cube) {
                    const mesh = cube && cube.mesh;
                    return state.enabled && mesh ? {geometry: mesh.geometry, material: mesh.material} : null;
                },
                getStats() {
                    return {...getBufferStats(), frameRate: frameRateDisplay?.stats() ?? null};
                },
                invalidate: invalidateElements
            };
            if (resume && Project && enabledProjects.has(Project)) optimizeModel(true);
        },
        onunload() {
            if (this.cache_version > loadedRevision && !this.disabled) {
                this[reloadState] = {projects: enabledProjects, settings: {...state.settings}};
            }
            removeFrameRate();
            for (const dispose of listeners.splice(0)) safe(dispose);
            deactivateProject();
            unregisterUI();
            delete window.__mcmo_api;
        }
    });
})();
