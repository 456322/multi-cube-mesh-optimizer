    function registerAction(id, options) {
        const action = new Action(id, options);
        actions.push(action);
        return action;
    }

    function afterMCMOProgressPaint(fn) {
        const run = () => setTimeout(() => safe(fn), 0);
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => run());
        } else {
            setTimeout(() => safe(fn), 16);
        }
    }

    function runMCMOCommand(label, fn) {
        setMCMOProgress(label, 0.05, true);
        afterMCMOProgressPaint(fn);
    }

    function toggleMCMOPanelOptimization(key) {
        if (!state.settings || !(key in state.settings)) return;
        state.settings[key] = !state.settings[key];
        applyMCMOPanelOptimizationToggle(key);
        updateMCMOControlWidgets();
    }

    function applyMCMOPanelOptimizationToggle(key) {
        if (key === 'static_outliner_when_inactive') {
            state.settings.static_outliner_when_inactive = false;
            uninstallStaticOutlinerPatch();
            safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
            return;
        }
        if (key === 'uv_panel_enabled_when_optimized') {
            if (state.enabled && state.settings.uv_panel_enabled_when_optimized !== true) installUVAllElementsLimitPatch();
            else uninstallUVAllElementsLimitPatch();
            safe(() => {
                if (typeof UVEditor !== 'undefined' && UVEditor) {
                    if (state.settings.uv_panel_enabled_when_optimized === true && typeof UVEditor.loadData === 'function') UVEditor.loadData();
                    if (UVEditor.vue && typeof UVEditor.vue.$forceUpdate === 'function') UVEditor.vue.$forceUpdate();
                }
            });
            return;
        }
        syncRuntimeHooks();
    }

    function updateMCMOPanelToggles() {
        if (!mcmo_panel_toggle_nodes || !mcmo_panel_toggle_nodes.length) return;
        mcmo_panel_toggle_nodes.forEach(item => {
            if (!item || !item.node) return;
            const active = !!state.settings[item.key];
            item.node.classList.toggle('mcmo_panel_toggle_active', active);
            item.node.setAttribute('aria-pressed', active ? 'true' : 'false');
            item.node.style.background = active ? 'rgba(74,163,255,.14)' : 'transparent';
            item.node.style.color = active ? '#d9ecff' : 'rgba(255,255,255,.46)';
            item.node.style.opacity = active ? '1' : '.68';
            item.node.style.boxShadow = active ? 'inset 0 0 0 1px rgba(91,180,255,.28)' : 'none';
        });
    }

    function updateMCMOControlWidgets() {
        updateFloatingWidget();
        updateMCMOPanelToggles();
    }

    function getMCMOPanelToggleStyle() {
        return [
            'display:inline-flex',
            'align-items:center',
            'justify-content:center',
            'width:22px',
            'height:22px',
            'margin-left:4px',
            'border:0',
            'border-radius:4px',
            'background:transparent',
            'color:rgba(255,255,255,.46)',
            'font:400 16px "Material Icons"',
            'line-height:22px',
            'letter-spacing:0',
            'cursor:pointer',
            'box-sizing:border-box',
            'vertical-align:middle',
            'transition:background .12s ease, color .12s ease, opacity .12s ease, box-shadow .12s ease',
            'user-select:none'
        ].join(';');
    }

    function ensureMCMOPanelToggle(panelId, key, icon, title) {
        if (typeof document === 'undefined') return;
        if (mcmo_panel_toggle_nodes.some(item => item && item.panelId === panelId)) return;
        const handle = document.querySelector(`.panel_handle[panel_id="${panelId}"]`);
        if (!handle) return;
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'mcmo_panel_toggle';
        node.textContent = icon;
        node.title = title;
        node.setAttribute('aria-label', title);
        node.style.cssText = getMCMOPanelToggleStyle();
        node.addEventListener('mousedown', event => {
            event.preventDefault();
            event.stopPropagation();
        });
        node.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            toggleMCMOPanelOptimization(key);
        });
        node.addEventListener('mouseenter', () => {
            node.style.background = state.settings[key] ? 'rgba(74,163,255,.20)' : 'rgba(255,255,255,.07)';
            node.style.color = '#fff';
        });
        node.addEventListener('mouseleave', () => {
            updateMCMOPanelToggles();
        });
        handle.appendChild(node);
        mcmo_panel_toggle_nodes.push({ panelId, key, node });
        updateMCMOPanelToggles();
    }

    function ensureMCMOPanelToggles() {
    }

    function removeMCMOPanelToggles() {
        if (!mcmo_panel_toggle_nodes) return;
        mcmo_panel_toggle_nodes.forEach(item => {
            if (item && item.node && item.node.parentNode) item.node.parentNode.removeChild(item.node);
        });
        mcmo_panel_toggle_nodes = [];
    }

    function getFloatingWidgetAnchorRect() {
        return safe(() => {
            const canvas = (typeof Preview !== 'undefined' && Preview.selected && Preview.selected.canvas)
                || (typeof getPreviewCanvases === 'function' && getPreviewCanvases()[0])
                || null;
            if (canvas && canvas.getBoundingClientRect) return canvas.getBoundingClientRect();
            const wrapper = document.querySelector && (document.querySelector('.preview') || document.querySelector('#preview'));
            if (wrapper && wrapper.getBoundingClientRect) return wrapper.getBoundingClientRect();
            return null;
        }, null);
    }

    function getFPSCounterRect() {
        return safe(() => {
            const node = document.querySelector && document.querySelector('.fps_counter_display');
            if (!node || !node.getBoundingClientRect) return null;
            const rect = node.getBoundingClientRect();
            if (!rect.width || !rect.height) return null;
            return rect;
        }, null);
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
        const fps_node = document.querySelector && document.querySelector('.fps_counter_display');
        if (fps_node && fps_node.style) {
            fps_node.style.width = '66px';
            fps_node.style.minWidth = '66px';
            fps_node.style.maxWidth = '66px';
            fps_node.style.boxSizing = 'border-box';
            fps_node.style.textAlign = 'right';
            fps_node.style.paddingLeft = '2px';
            fps_node.style.paddingRight = '4px';
        }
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
            '<button data-mcmo="opt" title="优化多 Cube 模型" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">auto_fix_high</i></button>',
            '<button data-mcmo="reb" title="重建优化 Mesh" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">refresh</i></button>',
            '<button data-mcmo="res" title="恢复 Cube 渲染" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">undo</i></button>',
            '<button data-mcmo="uv" title="UV 面板：性能模式，只显示前 5 个选中 Cube" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">ac_unit</i></button>',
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
            if (action === 'opt') runMCMOCommand('Optimize', () => optimizeModel(false));
            if (action === 'reb') runMCMOCommand('重建中', () => rebuildOptimized(false));
            if (action === 'res') runMCMOCommand('恢复中', () => restoreModel(false));
            if (action === 'uv') toggleMCMOPanelOptimization('uv_panel_enabled_when_optimized');
        });
        const status_bar = document.getElementById && document.getElementById('status_bar');
        const fps_node = document.querySelector && document.querySelector('.fps_counter_display');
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
            uvButton.title = limited ? 'UV 面板：性能模式，只显示前 5 个选中 Cube' : 'UV 面板：已启用，完全显示';
            uvButton.setAttribute('aria-pressed', limited ? 'true' : 'false');
            uvButton.style.background = limited ? 'rgba(74,163,255,.18)' : 'transparent';
            uvButton.style.color = limited ? '#fff' : 'inherit';
            uvButton.style.boxShadow = limited ? 'inset 0 0 0 1px rgba(91,180,255,.28)' : 'none';
        }
        if (!status) return;
        if (mcmo_pick_index_rebuilding || async_pick_rebuild_scheduled) {
            status.textContent = '索引';
            if (readout) readout.title = '正在重建拾取索引';
            if (dot) {
                dot.style.background = '#d98f4a';
                dot.style.boxShadow = '0 0 5px rgba(217,143,74,.55)';
            }
            positionFloatingWidget();
            return;
        }
        if (state.enabled) {
            const cubes = state.last_cube_count || 0;
            const chunks = state.last_chunk_count || 0;
            status.textContent = `${formatCompactCount(cubes)} 块`;
            if (readout) readout.title = `${cubes} 个方块，${chunks} 个优化分块`;
            if (dot) {
                dot.style.background = '#3fbf7f';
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

    function setMCMOEditValue(text, active) {
        mcmo_edit_value_text = active && text ? String(text) : '';
        mcmo_edit_value_until = mcmo_edit_value_text ? nowMs() + 260 : 0;
        if (mcmo_edit_value_raf) return;
        mcmo_edit_value_raf = requestAnimationFrame(() => {
            mcmo_edit_value_raf = null;
            updateMCMOEditValueOverlay();
        });
    }

    function ensureMCMOEditValueOverlay() {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!THREE || !scene || typeof document === 'undefined') return null;
        if (mcmo_edit_value_sprite) {
            if (!mcmo_edit_value_sprite.parent) scene.add(mcmo_edit_value_sprite);
            return mcmo_edit_value_sprite;
        }
        const canvas = document.createElement('canvas');
        canvas.width = 192;
        canvas.height = 64;
        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        const material = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            sizeAttenuation: false
        });
        const sprite = new THREE.Sprite(material);
        sprite.name = 'MCMO Edit Value Sprite';
        sprite.renderOrder = 1000;
        sprite.visible = false;
        sprite.userData.mcmo_non_interactive = true;
        sprite.userData.ignore_raycast = true;
        sprite.userData.no_raycast = true;
        scene.add(sprite);
        mcmo_edit_value_canvas = canvas;
        mcmo_edit_value_texture = texture;
        mcmo_edit_value_material = material;
        mcmo_edit_value_sprite = sprite;
        return sprite;
    }

    function updateMCMOEditValueOverlay() {
        const sprite = ensureMCMOEditValueOverlay();
        if (!sprite) return;
        if (!mcmo_edit_value_text || nowMs() >= mcmo_edit_value_until) {
            sprite.visible = false;
            mcmo_edit_value_last_text = '';
            return;
        }
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        if (!THREE || !camera || !last_pointer_event) return;
        const event = last_pointer_event || {};
        const target = event.target && event.target.getBoundingClientRect ? event.target : (getPreviewCanvases()[0] || null);
        const rect = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
        if (!rect || !rect.width || !rect.height) return;
        if (mcmo_edit_value_last_text !== mcmo_edit_value_text && mcmo_edit_value_canvas) {
            const canvas = mcmo_edit_value_canvas;
            const ctx = canvas.getContext && canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.save();
                ctx.scale(2, 2);
                ctx.font = '13px sans-serif';
                const textWidth = Math.ceil(ctx.measureText(mcmo_edit_value_text).width);
                const boxWidth = Math.max(34, Math.min(72, textWidth + 16));
                const boxHeight = 22;
                const boxX = Math.round((96 - boxWidth) / 2);
                const boxY = 5;
                ctx.fillStyle = 'rgba(26,30,36,0.78)';
                ctx.strokeStyle = 'rgba(255,255,255,0.18)';
                ctx.lineWidth = 1;
                if (ctx.roundRect) {
                    ctx.beginPath();
                    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 4);
                    ctx.fill();
                    ctx.stroke();
                } else {
                    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
                    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);
                }
                ctx.fillStyle = '#f5f7fb';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(mcmo_edit_value_text, 48, boxY + boxHeight / 2 + 0.5);
                ctx.restore();
                if (mcmo_edit_value_texture) mcmo_edit_value_texture.needsUpdate = true;
            }
            mcmo_edit_value_last_text = mcmo_edit_value_text;
        }
        const px = Number(event.clientX || 0) + 38;
        const py = Number(event.clientY || 0) + 18;
        const ndc = new THREE.Vector3(
            ((px - rect.left) / rect.width) * 2 - 1,
            -((py - rect.top) / rect.height) * 2 + 1,
            0.08
        );
        ndc.unproject(camera);
        sprite.position.copy(ndc);
        sprite.scale.set(0.075, 0.025, 1);
        sprite.visible = true;
    }

    function disposeMCMOEditValueOverlay() {
        mcmo_edit_value_raf = cancelFrame(mcmo_edit_value_raf);
        mcmo_edit_value_text = '';
        mcmo_edit_value_until = 0;
        mcmo_edit_value_last_text = '';
        if (mcmo_edit_value_sprite && mcmo_edit_value_sprite.parent) mcmo_edit_value_sprite.parent.remove(mcmo_edit_value_sprite);
        safe(() => mcmo_edit_value_texture && mcmo_edit_value_texture.dispose && mcmo_edit_value_texture.dispose());
        safe(() => mcmo_edit_value_material && mcmo_edit_value_material.dispose && mcmo_edit_value_material.dispose());
        mcmo_edit_value_sprite = null;
        mcmo_edit_value_canvas = null;
        mcmo_edit_value_texture = null;
        mcmo_edit_value_material = null;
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
            name: '优化多 Cube 模型',
            description: '按 Group Chunk 合并 Cube 渲染',
            icon: 'view_in_ar',
            category: 'tools',
            click: () => runMCMOCommand('Optimize', () => optimizeModel(false))
        });
        const restore_action = registerAction('mcmo_restore_model', {
            name: '恢复 Cube 渲染',
            description: '删除优化 Mesh，恢复原 Cube Mesh',
            icon: 'visibility',
            category: 'tools',
            click: () => runMCMOCommand('恢复中', () => restoreModel(false))
        });
        const rebuild_action = registerAction('mcmo_rebuild_model', {
            name: '重建优化 Mesh',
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
        ensureMCMOPanelToggles();
        setTimeout(() => safe(ensureMCMOPanelToggles), 500);
    }

    function unregisterUI() {
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
        disposeMCMOEditValueOverlay();
        removeMCMOPanelToggles();
        if (mcmo_progress_raf) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(mcmo_progress_raf);
            else clearTimeout(mcmo_progress_raf);
        }
        mcmo_progress_raf = null;
        mcmo_progress_pending = null;
        if (mcmo_floating_widget_resize_handler && typeof window !== 'undefined' && window.removeEventListener) {
            window.removeEventListener('resize', mcmo_floating_widget_resize_handler);
        }
        mcmo_floating_widget_resize_handler = null;
        if (mcmo_floating_widget && mcmo_floating_widget.parentNode) mcmo_floating_widget.parentNode.removeChild(mcmo_floating_widget);
        mcmo_floating_widget = null;
        actions.forEach(action => safe(() => action.delete && action.delete()));
        actions = [];
    }
