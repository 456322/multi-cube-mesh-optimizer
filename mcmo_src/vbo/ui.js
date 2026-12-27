    let actions = [];
    let mcmo_floating_widget = null;
    let mcmo_command_epoch = 0;
    let mcmo_command_timer = null;
    let mcmo_command_raf = null;
    let mcmo_progress_timer = null;
    let mcmo_progress_raf = null;
    let mcmo_progress_pending = null;

    function registerAction(id, options) {
        const action = new Action(id, options);
        actions.push(action);
        return action;
    }

    function cancelMCMOCommand() {
        mcmo_command_epoch++;
        mcmo_command_timer = cancelTimer(mcmo_command_timer);
        mcmo_command_raf = cancelFrame(mcmo_command_raf);
    }

    function afterMCMOProgressPaint(fn) {
        cancelMCMOCommand();
        const epoch = mcmo_command_epoch;
        const projectKey = getMCMOProjectKey();
        const run = () => {
            if (epoch !== mcmo_command_epoch) return;
            cancelMCMOCommand();
            if (projectKey === getMCMOProjectKey()) safe(fn);
        };
        // Hidden or occluded windows can suspend animation frames entirely.
        mcmo_command_timer = setTimeout(run, 100);
        if (typeof requestAnimationFrame === 'function') {
            mcmo_command_raf = requestAnimationFrame(() => {
                if (epoch !== mcmo_command_epoch) return;
                mcmo_command_raf = null;
                mcmo_command_timer = cancelTimer(mcmo_command_timer);
                mcmo_command_timer = setTimeout(run, 0);
            });
        }
    }

    function runMCMOCommand(label, fn) {
        setMCMOProgress(label, 0.05, true);
        afterMCMOProgressPaint(fn);
    }

    function formatCompactCount(value) {
        const count = Math.max(0, Number(value) || 0);
        if (count >= 1000000) return (count / 1000000).toFixed(count >= 10000000 ? 0 : 1).replace(/\.0$/, '') + 'm';
        if (count >= 1000) return (count / 1000).toFixed(count >= 10000 ? 1 : 1).replace(/\.0$/, '') + 'k';
        return String(count);
    }

    function positionFloatingWidget() {
        if (!mcmo_floating_widget || typeof document === 'undefined') return;
        const status_bar = document.getElementById && document.getElementById('status_bar');
        const fps_node = document.querySelector && document.querySelector('#mcmo_fps_counter, .fps_counter_display');
        if (status_bar && fps_node && fps_node.parentNode === status_bar) {
            if (mcmo_floating_widget.parentNode !== status_bar || mcmo_floating_widget.nextSibling !== fps_node) {
                status_bar.insertBefore(mcmo_floating_widget, fps_node);
            }
            return;
        }
        if (status_bar && mcmo_floating_widget.parentNode !== status_bar) status_bar.appendChild(mcmo_floating_widget);
    }

    function createFloatingWidget() {
        if (!state.settings.floating_controls_enabled || typeof document === 'undefined' || mcmo_floating_widget) return;
        const node = document.createElement('div');
        node.id = 'mcmo_floating_widget';
        node.className = 'f_right';
        node.style.cssText = [
            'display:flex',
            'align-items:center',
            'height:100%',
            'gap:4px',
            'padding:0 0 0 4px!important',
            'width:auto',
            'min-width:0',
            'max-width:none',
            'box-sizing:border-box',
            'border-left:1px solid rgba(24,26,31,.95)',
            'background:transparent',
            'box-shadow:none',
            'font:12px var(--font-ui, sans-serif)',
            'color:var(--color-text, #f2f5fb)',
            'user-select:none',
            'pointer-events:auto'
        ].join(';');
        node.innerHTML = [
            '<button data-mcmo="opt" title="优化多 Cube 模型与动画" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">auto_fix_high</i></button>',
            '<button data-mcmo="reb" title="重建 VBO 缓存" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">refresh</i></button>',
            '<button data-mcmo="res" title="恢复原生渲染与面板" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">undo</i></button>',
            '<button data-mcmo="uv" title="切换 UV 面板性能模式" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">ac_unit</i></button>',
            '<div data-mcmo-readout style="position:relative;width:auto;min-width:0;max-width:78px;flex:0 1 auto;height:100%;padding:0;display:flex;align-items:center;box-sizing:border-box;overflow:hidden">',
            '<span data-mcmo-dot style="width:5px;height:5px;border-radius:50%;background:#7b8494;margin-right:6px;flex:0 0 auto"></span>',
            '<span data-mcmo-status style="min-width:0;max-width:62px;line-height:22px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:monospace;color:var(--color-text,#f2f5fb)">空闲</span>',
            '<div data-mcmo-progress-track style="position:absolute;left:0;right:0;bottom:2px;height:2px;opacity:0;background:rgba(255,255,255,.10);border-radius:2px;overflow:hidden"><div data-mcmo-bar style="width:0%;height:100%;background:#4aa3ff;transition:width .16s ease"></div></div>',
            '</div>'
        ].join('');
        const widget_buttons = node.querySelectorAll ? node.querySelectorAll('button') : [];
        Array.prototype.forEach.call(widget_buttons, button => {
            button.addEventListener('mouseenter', () => {
                button.style.background = 'rgba(255,255,255,.16)';
                button.style.color = '#fff';
            });
            button.addEventListener('mouseleave', () => {
                button.style.background = 'transparent';
                button.style.color = 'inherit';
                updateFloatingWidget();
            });
        });
        node.addEventListener('click', event => {
            const button = event.target && event.target.closest && event.target.closest('[data-mcmo]');
            if (!button) return;
            const action = button.getAttribute('data-mcmo');
            if (action === 'opt') runMCMOCommand('优化中', () => optimizeModel(false));
            if (action === 'reb') runMCMOCommand('重建中', () => rebuildOptimized(false));
            if (action === 'res') runMCMOCommand('恢复中', () => restoreModel(false));
            if (action === 'uv') toggleUVPanel();
        });
        const status_bar = document.getElementById && document.getElementById('status_bar');
        const fps_node = document.querySelector && document.querySelector('#mcmo_fps_counter, .fps_counter_display');
        if (status_bar && fps_node && fps_node.parentNode === status_bar) {
            status_bar.insertBefore(node, fps_node);
        } else if (status_bar) {
            status_bar.appendChild(node);
        } else {
            document.body.appendChild(node);
        }
        mcmo_floating_widget = node;
        updateFloatingWidget();
    }

    function updateFloatingWidget() {
        if (!mcmo_floating_widget) return;
        const status = mcmo_floating_widget.querySelector('[data-mcmo-status]');
        const readout = mcmo_floating_widget.querySelector('[data-mcmo-readout]');
        const dot = mcmo_floating_widget.querySelector('[data-mcmo-dot]');
        const uvButton = mcmo_floating_widget.querySelector('[data-mcmo="uv"]');
        if (uvButton) {
            const enabled = state.settings.uv_panel_enabled_when_optimized === true;
            const limited = !enabled;
            uvButton.title = limited ? 'UV 面板：性能模式' : 'UV 面板：已启用，完全显示';
            uvButton.setAttribute('aria-pressed', limited ? 'true' : 'false');
            uvButton.style.background = limited ? 'rgba(74,163,255,.18)' : 'transparent';
            uvButton.style.color = limited ? '#fff' : 'inherit';
            uvButton.style.boxShadow = limited ? 'inset 0 0 0 1px rgba(91,180,255,.28)' : 'none';
        }
        if (!status) return;
        if (state.enabled) {
            const cubes = state.last_cube_count || 0;
            const chunks = state.last_chunk_count || 0;
            const timeline = removeTimelinePatch && Modes.animate;
            status.textContent = state.usingBuffers ? `${formatCompactCount(cubes)} 块` : timeline ? '时间轴' : '原生';
            if (readout) readout.title = (timeline ? '已启用时间轴优化，' : '') + (state.usingBuffers
                ? `${cubes} 个方块，${chunks} 个 VBO 批次` : '当前视图使用原生渲染');
            if (dot) {
                dot.style.background = timeline || state.usingBuffers ? '#3fbf7f' : '#d6a357';
                dot.style.boxShadow = '0 0 4px rgba(63,191,127,.45)';
            }
        } else {
            status.textContent = '空闲';
            if (readout) readout.title = 'MCMO 空闲';
            if (dot) {
                dot.style.background = '#7b8494';
                dot.style.boxShadow = 'none';
            }
        }
        positionFloatingWidget();
    }

    function applyMCMOProgress(label, value, active) {
        if (!mcmo_floating_widget) return;
        const status = mcmo_floating_widget.querySelector('[data-mcmo-status]');
        const bar = mcmo_floating_widget.querySelector('[data-mcmo-bar]');
        const track = mcmo_floating_widget.querySelector('[data-mcmo-progress-track]');
        if (status && label) status.textContent = label;
        if (bar) {
            const pct = Math.max(0, Math.min(100, Math.round((Number(value) || 0) * 100)));
            bar.style.width = pct + '%';
            bar.style.background = active ? '#4aa3ff' : '#6fcf97';
        }
        if (track) track.style.opacity = active ? '1' : '0';
        positionFloatingWidget();
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
    }

    function flushMCMOProgress() {
        mcmo_progress_raf = null;
        const pending = mcmo_progress_pending;
        mcmo_progress_pending = null;
        if (!pending) return;
        applyMCMOProgress(pending.label, pending.value, pending.active);
    }

    function setMCMOProgress(label, value, active) {
        mcmo_progress_pending = { label, value, active };
        if (mcmo_progress_raf) return;
        if (typeof requestAnimationFrame === 'function') {
            mcmo_progress_raf = requestAnimationFrame(flushMCMOProgress);
        } else {
            mcmo_progress_raf = setTimeout(flushMCMOProgress, 16);
        }
    }

    function finishMCMOProgress(label, success) {
        if (!mcmo_floating_widget) return;
        if (mcmo_progress_raf) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(mcmo_progress_raf);
            else clearTimeout(mcmo_progress_raf);
            mcmo_progress_raf = null;
        }
        mcmo_progress_pending = null;
        const bar = mcmo_floating_widget.querySelector('[data-mcmo-bar]');
        const status = mcmo_floating_widget.querySelector('[data-mcmo-status]');
        const track = mcmo_floating_widget.querySelector('[data-mcmo-progress-track]');
        if (status && label) status.textContent = label;
        if (bar) {
            bar.style.width = '100%';
            bar.style.background = success ? '#6fcf97' : '#d98f4a';
        }
        if (track) track.style.opacity = '1';
        positionFloatingWidget();
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
        mcmo_progress_timer = setTimeout(() => {
            mcmo_progress_timer = null;
            if (bar) bar.style.width = '0%';
            if (track) track.style.opacity = '0';
            updateFloatingWidget();
        }, 1800);
    }

    function registerUI() {
        const optimize_action = registerAction('mcmo_optimize_model', {
            name: '优化多 Cube 模型与动画',
            description: '缓存 Cube 顶点和索引，优化大纲、UV 面板和时间轴关键帧',
            icon: 'view_in_ar',
            category: 'tools',
            click: () => runMCMOCommand('优化中', () => optimizeModel(false))
        });
        const restore_action = registerAction('mcmo_restore_model', {
            name: '恢复原生渲染与面板',
            description: '关闭当前项目的面板优化并释放 VBO 缓存',
            icon: 'visibility',
            category: 'tools',
            click: () => runMCMOCommand('恢复中', () => restoreModel(false))
        });
        const rebuild_action = registerAction('mcmo_rebuild_model', {
            name: '重建 VBO 缓存',
            icon: 'refresh',
            category: 'tools',
            click: () => runMCMOCommand('重建中', () => rebuildOptimized(false))
        });
        const settings_action = registerAction('mcmo_settings', {
            name: '多 Cube 优化器设置',
            icon: 'settings',
            category: 'tools',
            click: openSettingsDialog
        });

        if (typeof MenuBar !== 'undefined' && MenuBar.addAction) {
            safe(() => MenuBar.addAction(optimize_action, 'tools'));
            safe(() => MenuBar.addAction(restore_action, 'tools'));
            safe(() => MenuBar.addAction(rebuild_action, 'tools'));
            safe(() => MenuBar.addAction(settings_action, 'tools'));
        }
        createFloatingWidget();
    }

    function unregisterUI() {
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
        cancelMCMOCommand();
        if (mcmo_progress_raf) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(mcmo_progress_raf);
            else clearTimeout(mcmo_progress_raf);
        }
        mcmo_progress_raf = null;
        mcmo_progress_pending = null;
        if (mcmo_floating_widget && mcmo_floating_widget.parentNode) mcmo_floating_widget.parentNode.removeChild(mcmo_floating_widget);
        mcmo_floating_widget = null;
        actions.forEach(action => safe(() => action.delete && action.delete()));
        actions = [];
    }
