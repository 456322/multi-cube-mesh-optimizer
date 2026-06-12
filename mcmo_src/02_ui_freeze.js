    function scheduleSmoothEditUIFlush(delay) {
        clearTimeout(smooth_edit_ui_flush_timer);
        smooth_edit_ui_flush_timer = setTimeout(() => {
            smooth_edit_ui_flush_timer = null;
            if (shouldSuspendSmoothEditUIUpdates()) {
                if (!shouldHideSmoothUVPanelNow()) restoreSmoothUVPanelAfterSuppress();
                scheduleSmoothEditUIFlush(Math.max(80, Number(state.settings.defer_selection_ui_after_pick_ms) || 120));
                return;
            }
            if (!state.enabled) return;
            restoreSmoothUVPanelAfterSuppress();
            const prevSuppressUntil = smooth_uv_suppress_until;
            smooth_uv_suppress_until = 0;
            smooth_uv_suppress_until = prevSuppressUntil && nowMs() < prevSuppressUntil ? prevSuppressUntil : 0;
            scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
            scheduleViewUpdate();
        }, Math.max(0, Number(delay) || 0));
    }

    function shouldSuspendSmoothEditUIUpdates() {
        if (isNativePrecisionToolSelected()) return false;
        const now = nowMs();
        const freezeManySelectedUV = !!(state.enabled
            && state.edit_mode
            && isMCMOUVPanelLimitedMode()
            && state.settings.freeze_uv_panel_selection_threshold > 0
            && getSelectedCubes().length > Number(state.settings.freeze_uv_panel_selection_threshold));
        const deferPickUV = !!(isMCMOUVPanelLimitedMode() && state.settings.defer_uv_panel_after_pick && now < direct_pick_selection_suppress_until && isUVAllElementsModeActive());
        const forceNativeTransformUV = shouldForceSuspendUVForNativeTransform();
        const interactiveActive = !!(navigation_drag_active
            || edit_transform_active
            || native_edit_transform_active
            || isNativeTransformInteractionActive()
            || now < smooth_uv_suppress_until);
        const deferInteractiveUV = !!(isMCMOUVPanelLimitedMode() && (state.settings.suspend_uv_panel_during_smooth_edit || forceNativeTransformUV) && interactiveActive);
        const result = !!(state.enabled
            && state.edit_mode
            && isSmoothEditOperationMode()
            && (freezeManySelectedUV || deferPickUV || deferInteractiveUV));
        if (!result) restoreSmoothUVPanelAfterSuppress();
        return result;
    }

    function isUVAllElementsModeActive() {
        return !!safe(() => typeof UVEditor !== 'undefined'
            && UVEditor
            && UVEditor.vue
            && (UVEditor.vue.display_uv === 'all_elements' || UVEditor.vue.mode === 'paint'), false);
    }

    function isMCMOUVPanelLimitedMode() {
        return !!(state.enabled && state.settings.uv_panel_enabled_when_optimized !== true);
    }

    function ensureUVSelectedElementsMode() {
        return !!safe(() => {
            const vue = getMCMOUVPanelVue();
            if (!shouldUseMCMOUVStaticCanvas(vue)) return false;
            uv_panel_limited_cache_key = '';
            markMCMOUVStaticVisualDirty();
            return true;
        }, false);
    }

    function shouldGateUVPanelElementsNow() {
        return shouldUseMCMOUVStaticCanvas(getMCMOUVPanelVue());
    }

    function getLimitedUVPanelElements() {
        return getMCMOUVPanelNativeElements(safe(() => typeof UVEditor !== 'undefined' && UVEditor && UVEditor.vue, null));
    }

    function refreshSelectedUVPanelNow() {
        if (!state.enabled || !isCubeEditContextActive() || !isMCMOUVPanelLimitedMode()) return false;
        return !!safe(() => {
            ensureUVSelectedElementsMode();
            refreshMCMOUVStaticPanel(true, true);
            return true;
        }, false);
    }

    function shouldHideSmoothUVPanelNow() {
        if (!state.enabled || !state.edit_mode || !isSmoothEditOperationMode()) return false;
        if (!isMCMOUVPanelLimitedMode()) return false;
        if (!state.settings.suspend_uv_panel_during_smooth_edit && !shouldForceSuspendUVForNativeTransform()) return false;
        if (isNativePrecisionToolSelected()) return false;
        return !!(navigation_drag_active
            || edit_transform_active
            || native_edit_transform_active
            || isNativeTransformInteractionActive());
    }

    function shouldForceSuspendUVForNativeTransform() {
        if (!state.enabled || !state.edit_mode || !isSmoothEditOperationMode()) return false;
        if (!isMCMOUVPanelLimitedMode()) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive()) return true;
        const mode = safe(() => getActiveTransformToolMode(), 'native');
        if (mode !== 'scale' && mode !== 'rotate') return false;
        return !!safe(() => typeof Transformer !== 'undefined' && Transformer && (Transformer.dragging || Transformer.was_clicked), false);
    }

    function extendSmoothUVSuppressWindow(duration) {
        if (!state.enabled || !state.edit_mode || !isSmoothEditOperationMode()) return;
        if (!isMCMOUVPanelLimitedMode()) return;
        const forceNativeTransformUV = shouldForceSuspendUVForNativeTransform();
        if (!state.settings.suspend_uv_panel_during_smooth_edit && !forceNativeTransformUV) return;
        const now = nowMs();
        smooth_uv_suppress_until = Math.max(smooth_uv_suppress_until || 0, now + Math.max(0, Number(duration) || 0));
        if (smooth_edit_ui_patch) smooth_edit_ui_patch.dirty = true;
        if (shouldHideSmoothUVPanelNow()) hideSmoothUVPanelDuringSuppress();
        else restoreSmoothUVPanelAfterSuppress();
    }

    function getSmoothUVPanelNodes() {
        const nodes = [];
        safe(() => {
            if (typeof Panels !== 'undefined' && Panels && Panels.uv && Panels.uv.node) nodes.push(Panels.uv.node);
            if (typeof UVEditor !== 'undefined' && UVEditor.panel && UVEditor.panel.node) nodes.push(UVEditor.panel.node);
            if (typeof document !== 'undefined') {
                ['#panel_uv', '#uv_panel', '[data-panel="uv"]', '.panel#uv', '.panel.uv'].forEach(selector => {
                    document.querySelectorAll(selector).forEach(node => nodes.push(node));
                });
            }
        });
        return Array.from(new Set(nodes)).filter(node => node && node.style);
    }

    function hideSmoothUVPanelDuringSuppress() {
        // 不再隐藏 UV 面板本身。之前用 content-visibility/visibility 冻结 UV 视图，
        // 在选择 cube 或工具切换时可能无法恢复，导致 UV 区域持续不可见。
        restoreSmoothUVPanelAfterSuppress();
    }

    function restoreSmoothUVPanelAfterSuppress() {
        if (!smooth_uv_hidden_nodes.length) return;
        smooth_uv_hidden_nodes.forEach(item => safe(() => {
            if (!item || !item.node || !item.node.style) return;
            item.node.style.contentVisibility = item.contentVisibility;
            item.node.style.contain = item.contain;
            item.node.style.containIntrinsicSize = item.containIntrinsicSize;
            item.node.style.visibility = item.visibility;
            item.node.style.pointerEvents = item.pointerEvents;
            item.node.style.overflow = item.overflow;
        }));
        smooth_uv_hidden_nodes = [];
    }

    function addSmoothEditUIPatchItem(obj, key, label) {
        const patch = smooth_edit_ui_patch;
        if (!patch || !obj || typeof obj[key] !== 'function') return;
        if (patch.items.some(item => item.obj === obj && item.key === key)) return;
        const original = obj[key];
        obj[key] = function() {
            if (shouldSuspendSmoothEditUIUpdates()) {
                patch.dirty = true;
                scheduleSmoothEditUIFlush(state.settings.defer_selection_ui_after_pick_ms);
                return this;
            }
            return original.apply(this, arguments);
        };
        patch.items.push({ obj, key, original, label });
    }

    function addSmoothEditUIVoidPatchItem(obj, key, label) {
        const patch = smooth_edit_ui_patch;
        if (!patch || !obj || typeof obj[key] !== 'function') return;
        if (patch.items.some(item => item.obj === obj && item.key === key)) return;
        const original = obj[key];
        obj[key] = function() {
            if (shouldSuspendSmoothEditUIUpdates()) {
                patch.dirty = true;
                scheduleSmoothEditUIFlush(state.settings.defer_selection_ui_after_pick_ms);
                return;
            }
            return original.apply(this, arguments);
        };
        patch.items.push({ obj, key, original, label });
    }

    function ensureSmoothEditVuePatch() {
        if (!smooth_edit_ui_patch) return;
        safe(() => {
            if (typeof UVEditor === 'undefined' || !UVEditor.vue) return;
            addSmoothEditUIPatchItem(UVEditor.vue, '$forceUpdate', 'UVEditor.vue.$forceUpdate');
            addSmoothEditUIPatchItem(UVEditor.vue, 'updateTexture', 'UVEditor.vue.updateTexture');
            addSmoothEditUIPatchItem(UVEditor.vue, '_render', 'UVEditor.vue._render');
            addSmoothEditUIPatchItem(UVEditor.vue, '_update', 'UVEditor.vue._update');
            const watchers = UVEditor.vue._computedWatchers || {};
            addSmoothEditUIVoidPatchItem(watchers.mappable_elements, 'run', 'UVEditor.vue._computedWatchers.mappable_elements.run');
            addSmoothEditUIVoidPatchItem(watchers.all_mappable_elements, 'run', 'UVEditor.vue._computedWatchers.all_mappable_elements.run');
        });
    }

    function shouldDeferUpdateSelectionNow() {
        if (!state.enabled || !isSmoothEditOperationMode()) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (navigation_drag_active) return true;
        if (edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive()) return true;
        const now = nowMs();
        if (state.edit_mode && isMCMOUVPanelLimitedMode() && state.settings.defer_uv_panel_after_pick && now < direct_pick_selection_suppress_until && isUVAllElementsModeActive()) return true;
        return now < transform_gizmo_hover_suppress_until;
    }

    function shouldDeferInterfaceUpdateNow() {
        if (!state.enabled || !isSmoothEditOperationMode()) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (navigation_drag_active || navigation_pointer_down || edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive()) return true;
        const now = nowMs();
        return now < direct_pick_selection_suppress_until;
    }

    function isTransformGizmoHoverOnlyChange(event) {
        if (!state.enabled || !isSmoothEditOperationMode() || !state.settings.suppress_transform_gizmo_hover_selection) return false;
        if (!event || event.type !== 'change') return false;
        return safe(() => {
            if (typeof Transformer === 'undefined' || !Transformer) return false;
            if (Transformer.dragging || native_edit_transform_active || edit_transform_active || fast_move_active) return false;
            return !!Transformer.hoverAxis && Transformer.axis === Transformer.hoverAxis;
        }, false);
    }

    function preparePreviewForNativeTransformGuard(preview, event) {
        safe(() => {
            if (!preview) return;
            if (typeof Preview !== 'undefined') Preview.selected = preview;
            if (typeof Transformer !== 'undefined' && Transformer) {
                Transformer.camera = preview.isOrtho ? preview.camOrtho : preview.camPers;
                Transformer.orbit_controls = preview.controls;
            }
        });
    }

    function isNativeTransformGizmoPointerDown(event, preview) {
        if (!event || (event.type !== 'pointerdown' && event.type !== 'mousedown')) return false;
        if (event.button !== undefined && Number(event.button || 0) !== 0) return false;
        if (event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        preparePreviewForNativeTransformGuard(preview, event);
        return isPointerOnTransformGizmo(event, true);
    }

    function shouldGuardNativeTransformPreviewClick(event, preview) {
        if (!state.enabled || !isCubeEditContextActive() || !isSmoothEditOperationMode()) return false;
        if (isNativePrecisionToolSelected()) return false;
        return isNativeTransformGizmoPointerDown(event, preview);
    }

    function shouldGuardNativeTransformStartSelRect(event, preview) {
        if (!state.enabled || !isCubeEditContextActive()) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (isNativeTransformDragStateActive()) return true;
        return isNativeTransformGizmoPointerDown(event, preview);
    }

    function isPreviewAreaSelectGesture(event) {
        return !!safe(() => Keybinds && Keybinds.extra && Keybinds.extra.preview_area_select && Keybinds.extra.preview_area_select.keybind && Keybinds.extra.preview_area_select.keybind.isTriggered(event), false);
    }

    function installTransformGizmoAreaSelectGuardPatch() {
        if (transform_gizmo_area_select_guard_patch || typeof Preview === 'undefined' || !Preview.prototype) return;
        if (typeof Preview.prototype.click !== 'function' || typeof Preview.prototype.startSelRect !== 'function') return;
        const clickOriginal = Preview.prototype.click;
        const startSelRectOriginal = Preview.prototype.startSelRect;
        Preview.prototype.click = function(event) {
            if (shouldGuardNativeTransformPreviewClick(event, this)) {
                return this;
            }
            return clickOriginal.apply(this, arguments);
        };
        Preview.prototype.startSelRect = function(event) {
            if (event && event.__mcmo_skip_area_select && !isPreviewAreaSelectGesture(event)) {
                return this;
            }
            if (shouldGuardNativeTransformStartSelRect(event, this)) {
                return this;
            }
            return startSelRectOriginal.apply(this, arguments);
        };
        transform_gizmo_area_select_guard_patch = { clickOriginal, startSelRectOriginal };
    }

    function uninstallTransformGizmoAreaSelectGuardPatch() {
        if (!transform_gizmo_area_select_guard_patch) return;
        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.prototype) {
                Preview.prototype.click = transform_gizmo_area_select_guard_patch.clickOriginal;
                Preview.prototype.startSelRect = transform_gizmo_area_select_guard_patch.startSelRectOriginal;
            }
        });
        transform_gizmo_area_select_guard_patch = null;
    }

    function installTransformGizmoHoverPatch() {
        if (transform_gizmo_hover_patch || typeof Transformer === 'undefined' || !Transformer || typeof Transformer.dispatchEvent !== 'function') return;
        const original = Transformer.dispatchEvent;
        Transformer.dispatchEvent = function(event) {
            if (isTransformGizmoHoverOnlyChange(event)) {
                transform_gizmo_hover_suppress_until = nowMs() + Math.max(80, Number(state.settings.defer_update_selection_after_pick_ms) || 140);
                scheduleDeferredInterfaceUpdate('updateConditions', null, state.settings.defer_interface_updates_during_smooth_edit_ms);
                return;
            }
            return original.apply(this, arguments);
        };
        transform_gizmo_hover_patch = { original };
    }

    function uninstallTransformGizmoHoverPatch() {
        if (!transform_gizmo_hover_patch) return;
        safe(() => { if (typeof Transformer !== 'undefined' && Transformer) Transformer.dispatchEvent = transform_gizmo_hover_patch.original; });
        transform_gizmo_hover_patch = null;
        transform_gizmo_hover_suppress_until = 0;
    }

    function shouldMuteTransformGizmoDragHoverEvent(event) {
        if (!state.enabled || !isCubeEditContextActive() || !isSmoothEditOperationMode()) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (!event || event.type !== 'mousemove') return false;
        if (event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (Number(event.buttons || 0) === 0) return false;
        return !!(edit_transform_active || native_edit_transform_active || safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.dragging, false));
    }

    function shouldUseCachedTransformGizmoRect() {
        return !!(state.enabled
            && isCubeEditContextActive()
            && isSmoothEditOperationMode()
            && !isNativePrecisionToolSelected()
            && (edit_transform_active || native_edit_transform_active || safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.dragging, false)));
    }

    function captureTransformGizmoRectCache(event) {
        if (!event || !isPreviewCanvasEvent(event) || typeof event.target.getBoundingClientRect !== 'function') return;
        transform_gizmo_rect_cache = safe(() => event.target.getBoundingClientRect(), null);
    }

    function muteTransformGizmoDragHoverEvent(event) {
        if (!shouldMuteTransformGizmoDragHoverEvent(event)) return;
        if (event.__mcmo_transform_hover_button_muted) return;
        const originalButton = event.button;
        try {
            Object.defineProperty(event, '__mcmo_transform_hover_button_muted', { value: true, configurable: true });
            Object.defineProperty(event, '__mcmo_transform_hover_button_original', { value: originalButton, configurable: true });
            Object.defineProperty(event, 'button', {
                configurable: true,
                get() { return 1; }
            });
        } catch (err) {}
    }

    function restoreTransformGizmoDragHoverEvent(event) {
        if (!event || !event.__mcmo_transform_hover_button_muted) return;
        const originalButton = event.__mcmo_transform_hover_button_original;
        try {
            Object.defineProperty(event, 'button', {
                configurable: true,
                get() { return originalButton; }
            });
        } catch (err) {}
    }

    function installTransformGizmoDragHoverMutePatch() {
        if (transform_gizmo_drag_hover_mute_active || typeof document === 'undefined') return;
        const capture = event => muteTransformGizmoDragHoverEvent(event);
        const bubble = event => restoreTransformGizmoDragHoverEvent(event);
        const targets = getPreviewCanvases().filter(Boolean);
        ['mousemove'].forEach(type => {
            targets.forEach(target => safe(() => {
                target.addEventListener(type, capture, { capture: true, passive: true });
                target.addEventListener(type, bubble, false);
                transform_gizmo_drag_hover_mute_cleanups.push(() => target.removeEventListener(type, capture, { capture: true, passive: true }));
                transform_gizmo_drag_hover_mute_cleanups.push(() => target.removeEventListener(type, bubble, false));
            }));
        });
        transform_gizmo_drag_hover_mute_active = true;
    }

    function uninstallTransformGizmoDragHoverMutePatch() {
        transform_gizmo_drag_hover_mute_cleanups.forEach(fn => safe(fn));
        transform_gizmo_drag_hover_mute_cleanups = [];
        transform_gizmo_drag_hover_mute_active = false;
    }

    function installTransformGizmoRectCachePatch() {
        if (transform_gizmo_rect_cache_patch || typeof Element === 'undefined' || !Element.prototype) return;
        const original = Element.prototype.getBoundingClientRect;
        if (typeof original !== 'function') return;
        Element.prototype.getBoundingClientRect = function() {
            if (transform_gizmo_rect_cache && shouldUseCachedTransformGizmoRect() && isPreviewCanvasEvent({ target: this })) {
                return transform_gizmo_rect_cache;
            }
            return original.apply(this, arguments);
        };
        transform_gizmo_rect_cache_patch = { original };
    }

    function uninstallTransformGizmoRectCachePatch() {
        if (!transform_gizmo_rect_cache_patch) return;
        safe(() => { if (typeof Element !== 'undefined' && Element.prototype) Element.prototype.getBoundingClientRect = transform_gizmo_rect_cache_patch.original; });
        transform_gizmo_rect_cache_patch = null;
        transform_gizmo_rect_cache = null;
    }

    function scheduleDeferredInterfaceUpdate(kind, args, delay) {
        if (!deferred_interface_flags) deferred_interface_flags = { updateInterface: false, resizeWindow: false, updateConditions: false, menuBarUpdate: false, args: null };
        if (kind) deferred_interface_flags[kind] = true;
        if (args) deferred_interface_flags.args = args;
        clearTimeout(deferred_interface_timer);
        deferred_interface_timer = setTimeout(() => {
            deferred_interface_timer = null;
            if (!smooth_interface_patch) return;
            if (!state.enabled || shouldDeferInterfaceUpdateNow()) {
                scheduleDeferredInterfaceUpdate(null, null, Math.max(120, Number(state.settings.defer_interface_updates_during_smooth_edit_ms) || 180));
                return;
            }
            const flags = deferred_interface_flags || {};
            deferred_interface_flags = null;
            safe(() => {
                if (flags.updateInterface && smooth_interface_patch.updateInterfaceOriginal) {
                    smooth_interface_patch.updateInterfaceOriginal.apply(window, flags.args || []);
                    return;
                }
                if (flags.updateConditions && smooth_interface_patch.barsUpdateConditionsOriginal) {
                    smooth_interface_patch.barsUpdateConditionsOriginal.apply(BARS, []);
                }
                if (flags.menuBarUpdate && smooth_interface_patch.menuBarUpdateOriginal) {
                    smooth_interface_patch.menuBarUpdateOriginal.apply(MenuBar, []);
                }
                if (flags.resizeWindow && smooth_interface_patch.resizeWindowOriginal) {
                    smooth_interface_patch.resizeWindowOriginal.apply(window, flags.args || []);
                }
            });
        }, Math.max(0, Number(delay) || 0));
    }

    function installSmoothInterfacePatch() {
        if (smooth_interface_patch || typeof window === 'undefined') return;
        const patch = {
            updateInterfaceOriginal: typeof window.updateInterface === 'function' ? window.updateInterface : null,
            resizeWindowOriginal: typeof window.resizeWindow === 'function' ? window.resizeWindow : null,
            barsUpdateConditionsOriginal: safe(() => typeof BARS !== 'undefined' && BARS.updateConditions, null),
            menuBarUpdateOriginal: safe(() => typeof MenuBar !== 'undefined' && MenuBar.update, null)
        };
        if (patch.updateInterfaceOriginal) {
            window.updateInterface = function() {
                if (shouldDeferInterfaceUpdateNow()) {
                    scheduleDeferredInterfaceUpdate('updateInterface', Array.from(arguments), state.settings.defer_interface_updates_during_smooth_edit_ms);
                    return;
                }
                return patch.updateInterfaceOriginal.apply(this, arguments);
            };
        }
        if (patch.resizeWindowOriginal) {
            window.resizeWindow = function() {
                if (shouldDeferInterfaceUpdateNow()) {
                    scheduleDeferredInterfaceUpdate('resizeWindow', Array.from(arguments), state.settings.defer_interface_updates_during_smooth_edit_ms);
                    return;
                }
                return patch.resizeWindowOriginal.apply(this, arguments);
            };
        }
        if (patch.barsUpdateConditionsOriginal) {
            safe(() => {
                BARS.updateConditions = function() {
                    if (shouldDeferInterfaceUpdateNow() || suppress_update_selection_highlights) {
                        scheduleDeferredInterfaceUpdate('updateConditions', null, state.settings.defer_interface_updates_during_smooth_edit_ms);
                        return;
                    }
                    return patch.barsUpdateConditionsOriginal.apply(this, arguments);
                };
            });
        }
        if (patch.menuBarUpdateOriginal) {
            safe(() => {
                MenuBar.update = function() {
                    if (shouldDeferInterfaceUpdateNow() || suppress_update_selection_highlights) {
                        scheduleDeferredInterfaceUpdate('menuBarUpdate', null, state.settings.defer_interface_updates_during_smooth_edit_ms);
                        return;
                    }
                    return patch.menuBarUpdateOriginal.apply(this, arguments);
                };
            });
        }
        smooth_interface_patch = patch;
    }

    function uninstallSmoothInterfacePatch() {
        if (!smooth_interface_patch) return;
        safe(() => { if (smooth_interface_patch.updateInterfaceOriginal) window.updateInterface = smooth_interface_patch.updateInterfaceOriginal; });
        safe(() => { if (smooth_interface_patch.resizeWindowOriginal) window.resizeWindow = smooth_interface_patch.resizeWindowOriginal; });
        safe(() => { if (typeof BARS !== 'undefined' && smooth_interface_patch.barsUpdateConditionsOriginal) BARS.updateConditions = smooth_interface_patch.barsUpdateConditionsOriginal; });
        safe(() => { if (typeof MenuBar !== 'undefined' && smooth_interface_patch.menuBarUpdateOriginal) MenuBar.update = smooth_interface_patch.menuBarUpdateOriginal; });
        smooth_interface_patch = null;
        clearTimeout(deferred_interface_timer);
        deferred_interface_timer = null;
        deferred_interface_flags = null;
    }

    function callOriginalUpdateSelection(options) {
        if (!smooth_update_selection_patch || !smooth_update_selection_patch.original) return;
        const forceNow = !!(options && options.__mcmo_force_now);
        const allowHighlights = !!(options && options.__mcmo_allow_highlights);
        if (!forceNow && shouldDeferUpdateSelectionNow()) {
            scheduleDeferredUpdateSelection(options || {}, Math.max(120, Number(state.settings.defer_update_selection_after_pick_ms) || 140));
            return;
        }
        const callOptions = Object.assign({}, options || {});
        const forceMuteUV = !!callOptions.__mcmo_mute_uv;
        delete callOptions.__mcmo_force_now;
        delete callOptions.__mcmo_mute_uv;
        delete callOptions.__mcmo_allow_highlights;
        suppress_update_selection_highlights = !allowHighlights;
        if (isMCMOUVPanelLimitedMode()) ensureUVSelectedElementsMode();
        const freezeManySelectedUV = !!(state.enabled
            && state.edit_mode
            && isMCMOUVPanelLimitedMode()
            && state.settings.freeze_uv_panel_selection_threshold > 0
            && getSelectedCubes().length > Number(state.settings.freeze_uv_panel_selection_threshold));
        const uvAllElementsActive = isUVAllElementsModeActive();
        const uvPanelLimited = shouldGateUVPanelElementsNow();
        const interactiveUVActive = !!(navigation_drag_active
            || edit_transform_active
            || native_edit_transform_active
            || isNativeTransformInteractionActive()
            || nowMs() < smooth_uv_suppress_until);
        const muteUV = !!(state.enabled
            && isSmoothEditOperationMode()
            && isMCMOUVPanelLimitedMode()
            && (uvPanelLimited || state.settings.defer_uv_panel_after_pick)
            && (uvPanelLimited || freezeManySelectedUV || uvAllElementsActive || interactiveUVActive)
            && (uvPanelLimited || forceMuteUV || freezeManySelectedUV)
            && typeof UVEditor !== 'undefined'
            && UVEditor);
        const mutedItems = [];
        const muteFunction = (obj, key, replacement) => {
            if (!muteUV || !obj || typeof obj[key] !== 'function') return;
            mutedItems.push({ obj, key, original: obj[key] });
            obj[key] = replacement || function() { return this; };
        };
        try {
            if (muteUV) {
                muteFunction(UVEditor, 'loadData');
                muteFunction(UVEditor, 'displayTools');
                muteFunction(UVEditor, 'updateUVNavigator');
                if (UVEditor.vue) {
                    muteFunction(UVEditor.vue, '$forceUpdate');
                    muteFunction(UVEditor.vue, 'updateTexture');
                    const watchers = UVEditor.vue._computedWatchers || {};
                    Object.keys(watchers).forEach(key => {
                        if (!/uv|mappable|displayed|face/i.test(key)) return;
                        muteFunction(watchers[key], 'run', function() {});
                    });
                }
            }
            const result = smooth_update_selection_patch.original.call(window, callOptions);
            scheduleViewUpdate();
            return result;
        } finally {
            mutedItems.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
            suppress_update_selection_highlights = false;
            if (state.enabled && isSmoothEditOperationMode() && !isNativePrecisionToolSelected()) {
                scheduleDeferredInterfaceUpdate('updateConditions', null, state.settings.defer_interface_updates_during_smooth_edit_ms);
            }
        }
    }

    function scheduleDeferredUpdateSelection(options, delay) {
        const nextOptions = Object.assign({}, deferred_update_selection_options || {}, options || {});
        deferred_update_selection_options = nextOptions;
        clearTimeout(deferred_update_selection_timer);
        deferred_update_selection_timer = setTimeout(() => {
            deferred_update_selection_timer = null;
            if (!smooth_update_selection_patch || !smooth_update_selection_patch.original) return;
            if (!state.enabled) {
                deferred_update_selection_options = null;
                return;
            }
            if (shouldDeferUpdateSelectionNow()) {
                scheduleDeferredUpdateSelection(deferred_update_selection_options, Math.max(80, Number(state.settings.defer_update_selection_after_pick_ms) || 140));
                return;
            }
            const opts = deferred_update_selection_options || {};
            deferred_update_selection_options = null;
            safe(() => callOriginalUpdateSelection(opts));
        }, Math.max(0, Number(delay) || 0));
    }

    function installSmoothUpdateSelectionPatch() {
        if (smooth_update_selection_patch || typeof window === 'undefined' || typeof window.updateSelection !== 'function') return;
        const original = window.updateSelection;
        const canvasOriginal = safe(() => typeof Canvas !== 'undefined' && Canvas.updateSelection, null);
        const highlightOriginal = typeof window.updateCubeHighlights === 'function' ? window.updateCubeHighlights : null;
        window.updateSelection = function(options) {
            if (shouldDeferUpdateSelectionNow()) {
                scheduleDeferredUpdateSelection(options, state.settings.defer_update_selection_after_pick_ms);
                return;
            }
            if (state.enabled && isSmoothEditOperationMode()) return callOriginalUpdateSelection(options);
            return original.apply(this, arguments);
        };
        if (canvasOriginal && typeof canvasOriginal === 'function') {
            safe(() => {
                Canvas.updateSelection = function(options) {
                    if (shouldDeferUpdateSelectionNow()) {
                        scheduleDeferredUpdateSelection(options, state.settings.defer_update_selection_after_pick_ms);
                        return;
                    }
                    if (state.enabled && isSmoothEditOperationMode()) return callOriginalUpdateSelection(options);
                    return canvasOriginal.apply(this, arguments);
                };
            });
        }
        if (highlightOriginal) {
            window.updateCubeHighlights = function() {
                if (state.enabled && isSmoothEditOperationMode() && (suppress_update_selection_highlights || shouldDeferUpdateSelectionNow())) {
                    return;
                }
                return highlightOriginal.apply(this, arguments);
            };
        }
        smooth_update_selection_patch = { original, canvasOriginal, highlightOriginal };
    }

    function uninstallSmoothUpdateSelectionPatch() {
        if (!smooth_update_selection_patch) return;
        safe(() => { if (typeof window !== 'undefined') window.updateSelection = smooth_update_selection_patch.original; });
        safe(() => { if (typeof Canvas !== 'undefined' && smooth_update_selection_patch.canvasOriginal) Canvas.updateSelection = smooth_update_selection_patch.canvasOriginal; });
        safe(() => { if (typeof window !== 'undefined' && smooth_update_selection_patch.highlightOriginal) window.updateCubeHighlights = smooth_update_selection_patch.highlightOriginal; });
        smooth_update_selection_patch = null;
        suppress_update_selection_highlights = false;
        clearTimeout(deferred_update_selection_timer);
        deferred_update_selection_timer = null;
        deferred_update_selection_options = null;
    }

    function installSmoothTickUpdatesPatch() {
        if (smooth_tick_updates_patch) return;
        if (typeof TickUpdates === 'undefined' || !TickUpdates || typeof TickUpdates.Run !== 'function') return;
        const original = TickUpdates.Run;
        TickUpdates.Run = function() {
            if (shouldDeferUpdateSelectionNow()) {
                const hadSelection = !!this.selection;
                const hadInterface = !!this.interface;
                if (hadSelection) {
                    delete this.selection;
                    scheduleDeferredUpdateSelection({}, state.settings.defer_update_selection_after_pick_ms);
                }
                if (hadInterface) {
                    delete this.interface;
                    scheduleDeferredInterfaceUpdate('updateInterface', null, state.settings.defer_interface_updates_during_smooth_edit_ms);
                }
            }
            return original.apply(this, arguments);
        };
        smooth_tick_updates_patch = { original };
    }

    function uninstallSmoothTickUpdatesPatch() {
        if (!smooth_tick_updates_patch) return;
        safe(() => {
            if (typeof TickUpdates !== 'undefined' && TickUpdates && smooth_tick_updates_patch.original) {
                TickUpdates.Run = smooth_tick_updates_patch.original;
            }
        });
        smooth_tick_updates_patch = null;
    }

    function shouldBypassToolTooltipLayoutNow(node) {
        return !!safe(() => {
            if (!state.enabled || !state.edit_mode || !isSmoothEditOperationMode()) return false;
            if (!node || !node.classList || !node.classList.contains('tooltip')) return false;
            const tool = node.closest && node.closest('.tool');
            if (!tool) return false;
            return tool.matches && tool.matches(':hover');
        }, false);
    }

    function installToolTooltipLayoutPatch() {
        if (tool_tooltip_layout_patch) return;
        if (typeof $ === 'undefined' || !$.fn || typeof $.fn.offset !== 'function' || typeof $.fn.width !== 'function') return;
        const originalOffset = $.fn.offset;
        const originalWidth = $.fn.width;
        $.fn.offset = function() {
            const node = this && this[0];
            if (arguments.length === 0 && shouldBypassToolTooltipLayoutNow(node)) {
                const cached = node.__mcmo_tooltip_offset;
                if (cached) return cached;
                const parent = node.parentElement;
                const left = parent && parent.offsetLeft ? parent.offsetLeft : 0;
                const top = parent && parent.offsetTop ? parent.offsetTop : 0;
                const next = { left, top };
                node.__mcmo_tooltip_offset = next;
                return next;
            }
            return originalOffset.apply(this, arguments);
        };
        $.fn.width = function() {
            const node = this && this[0];
            if (arguments.length === 0 && shouldBypassToolTooltipLayoutNow(node)) {
                return node.__mcmo_tooltip_width || 160;
            }
            return originalWidth.apply(this, arguments);
        };
        tool_tooltip_layout_patch = { originalOffset, originalWidth };
    }

    function uninstallToolTooltipLayoutPatch() {
        if (!tool_tooltip_layout_patch) return;
        safe(() => {
            if (typeof $ !== 'undefined' && $.fn) {
                $.fn.offset = tool_tooltip_layout_patch.originalOffset;
                $.fn.width = tool_tooltip_layout_patch.originalWidth;
            }
        });
        tool_tooltip_layout_patch = null;
    }

    function isOutlinerInteractionActive() {
        return !!safe(() => {
            if (static_outliner_hover) return true;
            if (typeof document === 'undefined') return false;
            if (document.querySelector('#panel_outliner:hover, #outliner:hover, #cubes_list:hover, .outliner_panel:hover')) return true;
            if (document.querySelector('#outliner_search_bar input:focus, .outliner_object input.renaming')) return true;
            if (typeof Blockbench !== 'undefined' && Blockbench.hasFlag && Blockbench.hasFlag('renaming')) return true;
            return false;
        }, false);
    }

    function shouldFreezeOutlinerVueNow() {
        if (!state.enabled || !state.edit_mode || !isSmoothEditOperationMode()) return false;
        if (!state.settings.static_outliner_when_inactive) return false;
        if (nowMs() < static_outliner_force_until) return false;
        if (navigation_drag_active || edit_drag_outliner_frozen) return true;
        return !isOutlinerInteractionActive();
    }

    function isOutlinerVueInstance(vm) {
        return !!safe(() => {
            if (!vm) return false;
            const outlinerVue = typeof Outliner !== 'undefined' && Outliner && Outliner.vue;
            if (vm === outlinerVue) return true;
            const el = vm.$el;
            if (!el || !el.closest) return false;
            return !!el.closest('#cubes_list, #panel_outliner, #outliner, .outliner_panel');
        }, false);
    }

    function flushStaticOutliner() {
        if (!static_outliner_patch || !static_outliner_dirty) return;
        static_outliner_dirty = false;
        safe(() => {
            const vue = typeof Outliner !== 'undefined' && Outliner && Outliner.vue;
            if (!vue) return;
            if (static_outliner_patch.forceUpdateOriginal) static_outliner_patch.forceUpdateOriginal.call(vue);
            else if (static_outliner_patch.protoForceUpdateOriginal) static_outliner_patch.protoForceUpdateOriginal.call(vue);
        });
    }

    function forceFlushStaticOutlinerForProjectSwitch() {
        static_outliner_dirty = false;
        static_outliner_hover = false;
        static_outliner_force_until = nowMs() + 600;
        safe(() => {
            const vue = typeof Outliner !== 'undefined' && Outliner && Outliner.vue;
            if (vue && typeof vue.$forceUpdate === 'function') vue.$forceUpdate();
            if (typeof Outliner !== 'undefined' && Outliner.update) Outliner.update();
            if (typeof Outliner !== 'undefined' && Outliner.updateSelection) Outliner.updateSelection();
        });
        setTimeout(() => {
            if (static_outliner_force_until && nowMs() >= static_outliner_force_until) {
                static_outliner_force_until = 0;
            }
        }, 650);
    }

    function installStaticOutlinerPatch() {
        if (static_outliner_patch) return;
        const vue = safe(() => typeof Outliner !== 'undefined' && Outliner && Outliner.vue, null);
        if (!vue) return;
        const proto = safe(() => typeof Vue !== 'undefined' && Vue && Vue.prototype, null);
        const patch = {
            proto,
            protoRenderOriginal: proto && typeof proto._render === 'function' ? proto._render : null,
            protoUpdateOriginal: proto && typeof proto._update === 'function' ? proto._update : null,
            protoForceUpdateOriginal: proto && typeof proto.$forceUpdate === 'function' ? proto.$forceUpdate : null,
            cleanups: []
        };
        if (patch.proto && patch.protoRenderOriginal) {
            patch.proto._render = function() {
                if (isOutlinerVueInstance(this) && shouldFreezeOutlinerVueNow()) {
                    static_outliner_dirty = true;
                    return this._vnode || patch.protoRenderOriginal.apply(this, arguments);
                }
                return patch.protoRenderOriginal.apply(this, arguments);
            };
        }
        if (patch.proto && patch.protoUpdateOriginal) {
            patch.proto._update = function() {
                if (isOutlinerVueInstance(this) && shouldFreezeOutlinerVueNow()) {
                    static_outliner_dirty = true;
                    return;
                }
                return patch.protoUpdateOriginal.apply(this, arguments);
            };
        }
        if (patch.proto && patch.protoForceUpdateOriginal) {
            patch.proto.$forceUpdate = function() {
                if (isOutlinerVueInstance(this) && shouldFreezeOutlinerVueNow()) {
                    static_outliner_dirty = true;
                    return;
                }
                return patch.protoForceUpdateOriginal.apply(this, arguments);
            };
        }
        safe(() => {
            const node = vue.$el || (typeof document !== 'undefined' && document.getElementById('cubes_list'));
            if (!node || !node.addEventListener) return;
            const enter = () => {
                static_outliner_hover = true;
                flushStaticOutliner();
            };
            const leave = () => {
                static_outliner_hover = false;
            };
            const down = () => {
                static_outliner_hover = true;
                flushStaticOutliner();
            };
            node.addEventListener('mouseenter', enter, true);
            node.addEventListener('mouseleave', leave, true);
            node.addEventListener('mousedown', down, true);
            node.addEventListener('pointerdown', down, true);
            patch.cleanups.push(() => node.removeEventListener('mouseenter', enter, true));
            patch.cleanups.push(() => node.removeEventListener('mouseleave', leave, true));
            patch.cleanups.push(() => node.removeEventListener('mousedown', down, true));
            patch.cleanups.push(() => node.removeEventListener('pointerdown', down, true));
        });
        static_outliner_patch = patch;
    }

    function uninstallStaticOutlinerPatch() {
        if (!static_outliner_patch) return;
        const patch = static_outliner_patch;
        safe(() => {
            if (patch.proto) {
                if (patch.protoRenderOriginal) patch.proto._render = patch.protoRenderOriginal;
                if (patch.protoUpdateOriginal) patch.proto._update = patch.protoUpdateOriginal;
                if (patch.protoForceUpdateOriginal) patch.proto.$forceUpdate = patch.protoForceUpdateOriginal;
            }
        });
        patch.cleanups.forEach(fn => safe(fn));
        static_outliner_patch = null;
        static_outliner_dirty = false;
        static_outliner_hover = false;
        safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
    }

    function disableUVAllElementsForOptimizedMode() {
        if (!state.enabled || state.settings.uv_panel_enabled_when_optimized === true) return false;
        return !!safe(() => {
            installUVAllElementsLimitPatch();
            refreshMCMOUVStaticPanelAfterOptimize();
            return true;
        }, false);
    }

    function refreshMCMOUVStaticPanelAfterOptimize() {
        if (!state.enabled || state.settings.uv_panel_enabled_when_optimized === true) return;
        markMCMOUVStaticIndexDirty();
        scheduleMCMOUVStaticLayoutRefresh(true, true);
    }

    function getMCMOUVPanelVue() {
        return safe(() => typeof UVEditor !== 'undefined' && UVEditor && UVEditor.vue, null);
    }

    function getMCMOUVPanelDisplayMode(vue) {
        return vue && (vue.display_uv || safe(() => settings && settings.display_uv && settings.display_uv.value, 'selected_elements'));
    }

    function isMCMOUVCubeElement(element) {
        return !!(element
            && element.faces
            && typeof element.getTypeBehavior === 'function'
            && element.getTypeBehavior('cube_faces'));
    }

    function shouldUseMCMOUVStaticCanvas(vue) {
        return !!(state.enabled
            && state.settings.uv_panel_enabled_when_optimized !== true
            && vue
            && vue.mode === 'uv'
            && getMCMOUVPanelDisplayMode(vue) === 'all_elements');
    }

    function getMCMOUVAllCubeElements(vue) {
        if (!vue || !Array.isArray(vue.all_mappable_elements)) return [];
        return vue.all_mappable_elements.filter(isMCMOUVCubeElement);
    }

    function getMCMOUVPanelNativeElements(vue) {
        if (!vue || !Array.isArray(vue.mappable_elements)) return null;
        if (!shouldUseMCMOUVStaticCanvas(vue)) return null;
        const limit = Math.max(0, Number(state.settings.uv_panel_selected_cube_limit) || 5);
        if (!limit) return [];
        const selected = [];
        const selectedSet = new Set(getSelectedCubes());
        for (const element of vue.mappable_elements) {
            if (!isMCMOUVCubeElement(element)) continue;
            if (!selectedSet.has(element)) continue;
            selected.push(element);
            if (selected.length >= limit) break;
        }
        const key = limit + '|' + selected.map(cube => cube && (cube.uuid || cube.name || '')).join('|');
        if (key === uv_panel_limited_cache_key) return uv_panel_limited_cache;
        uv_panel_limited_cache_key = key;
        uv_panel_limited_cache = selected;
        return selected;
    }

    function getMCMOUVFaceTexture(face) {
        return safe(() => face && typeof face.getTexture === 'function' && face.getTexture(), null);
    }

    function mcmoUVFaceMatchesTexture(vue, face) {
        if (!face || face.texture === null) return false;
        const texture = vue && vue.texture;
        if (!texture || texture === 0 || safe(() => Format && Format.single_texture, false)) return true;
        return getMCMOUVFaceTexture(face) === texture;
    }

    function getMCMOUVSelectedFaces(element, create) {
        return safe(() => typeof UVEditor !== 'undefined' && UVEditor && typeof UVEditor.getSelectedFaces === 'function' ? UVEditor.getSelectedFaces(element, create) : [], []) || [];
    }

    function getMCMOUVElementKey(element) {
        return element && (element.uuid || element.name || '') || '';
    }

    function getMCMOUVCubeFaceRect(face) {
        if (!face || !Array.isArray(face.uv) || face.uv.length < 4) return null;
        return {
            minX: Math.min(Number(face.uv[0]) || 0, Number(face.uv[2]) || 0),
            minY: Math.min(Number(face.uv[1]) || 0, Number(face.uv[3]) || 0),
            maxX: Math.max(Number(face.uv[0]) || 0, Number(face.uv[2]) || 0),
            maxY: Math.max(Number(face.uv[1]) || 0, Number(face.uv[3]) || 0)
        };
    }

    function getMCMOUVBoxRects(element) {
        if (!element || !Array.isArray(element.uv_offset) || typeof element.size !== 'function') return null;
        const x = Number(element.uv_offset[0]) || 0;
        const y = Number(element.uv_offset[1]) || 0;
        const sx = Number(element.size(0, 'box_uv')) || 0;
        const sy = Number(element.size(1, 'box_uv')) || 0;
        const sz = Number(element.size(2, 'box_uv')) || 0;
        const rects = [];
        if (sy > 0) rects.push({ minX: x, minY: y + sz, maxX: x + sz * 2 + sx * 2, maxY: y + sz + sy });
        if (sx > 0) rects.push({ minX: x + sz, minY: y, maxX: x + sz + sx * 2, maxY: y + sz });
        rects.push({
            minX: x + sz,
            minY: y + (sx > 0 ? 0 : sz),
            maxX: x + sz + sx,
            maxY: y + (sx > 0 ? sz : 0) + sy
        });
        if (sy > 0 && sx > 0) rects.push({ minX: x + sz * 2 + sx, minY: y + sz, maxX: x + sz * 2 + sx * 2, maxY: y + sz + sy });
        return rects.filter(rect => rect.maxX > rect.minX && rect.maxY > rect.minY);
    }

    function getMCMOUVEntryRects(entry) {
        if (!entry || !entry.element) return null;
        if (entry.type === 'box') return getMCMOUVBoxRects(entry.element);
        const face = entry.element.faces && entry.element.faces[entry.faceKey];
        const rect = mcmoUVFaceMatchesTexture(getMCMOUVPanelVue(), face) ? getMCMOUVCubeFaceRect(face) : null;
        return rect ? [rect] : null;
    }

    function rebuildMCMOUVStaticIndex(vue, force) {
        if (!shouldUseMCMOUVStaticCanvas(vue)) {
            uv_panel_static_index = [];
            uv_panel_static_index_key = '';
            uv_panel_static_index_dirty = true;
            return uv_panel_static_index;
        }
        if (!force && !uv_panel_static_index_dirty) return uv_panel_static_index;

        const next = [];
        getMCMOUVAllCubeElements(vue).forEach(element => {
            if (!element || element.locked) return;
            if (element.box_uv) {
                const rects = getMCMOUVBoxRects(element);
                if (rects && rects.length) next.push({ type: 'box', element, faceKey: null });
                return;
            }
            for (const faceKey in element.faces) {
                const face = element.faces[faceKey];
                if (!face || face.texture === null) continue;
                if (!getMCMOUVCubeFaceRect(face)) continue;
                next.push({ type: 'face', element, faceKey });
            }
        });

        uv_panel_static_index = next;
        uv_panel_static_index_key = String(++uv_panel_static_index_version);
        uv_panel_static_index_dirty = false;
        return uv_panel_static_index;
    }

    function scheduleMCMOUVStaticDraw(force) {
        uv_panel_static_draw_force = uv_panel_static_draw_force || !!force;
        if (uv_panel_static_draw_timer) return;
        uv_panel_static_draw_timer = setTimeout(() => {
            const runForce = uv_panel_static_draw_force;
            uv_panel_static_draw_timer = null;
            uv_panel_static_draw_force = false;
            drawMCMOUVStaticCanvas(runForce);
        }, 0);
    }

    function markMCMOUVStaticIndexDirty() {
        uv_panel_limited_cache_key = '';
        uv_panel_limited_cache = [];
        uv_panel_static_index_dirty = true;
        uv_panel_static_last_draw_key = '';
        scheduleMCMOUVStaticDraw(true);
    }

    function markMCMOUVStaticVisualDirty() {
        uv_panel_limited_cache_key = '';
        uv_panel_limited_cache = [];
        uv_panel_static_last_draw_key = '';
        scheduleMCMOUVStaticDraw(true);
    }

    function scheduleMCMOUVStaticLayoutRefresh(force, forceVue) {
        uv_panel_limited_cache_key = '';
        uv_panel_limited_cache = [];
        uv_panel_static_last_draw_key = '';
        uv_panel_static_layout_force = uv_panel_static_layout_force || !!force;
        uv_panel_static_layout_force_vue = uv_panel_static_layout_force_vue || !!forceVue;
        if (uv_panel_static_layout_timer) return;
        uv_panel_static_layout_timer = setTimeout(() => {
            uv_panel_static_layout_timer = null;
            const runForce = uv_panel_static_layout_force;
            const runForceVue = uv_panel_static_layout_force_vue;
            uv_panel_static_layout_force = false;
            uv_panel_static_layout_force_vue = false;
            const flush = () => {
                if (!uv_all_elements_limit_patch) return;
                updateMCMOUVFrameClass();
                const vue = getMCMOUVPanelVue();
                if (shouldUseMCMOUVStaticCanvas(vue)) ensureMCMOUVStaticCanvas(vue);
                refreshMCMOUVStaticPanel(runForce, runForceVue);
            };
            const afterVue = () => {
                if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
                else setTimeout(flush, 0);
            };
            if (safe(() => Vue && Vue.nextTick, null)) Vue.nextTick(afterVue);
            else afterVue();
        }, 0);
    }

    function mcmoUVToPixels(vue, value, axis, offset) {
        const resolution = Math.max(1, vue.uv_resolution && vue.uv_resolution[axis] || 16);
        const inner = Math.max(1, axis ? (vue.inner_height || vue.inner_width || 1) : (vue.inner_width || 1));
        return value / resolution * inner + (offset || 0);
    }

    function alignMCMOUVPixel(value, dpr) {
        return Math.round(value * dpr) / dpr;
    }

    function drawMCMOUVStaticRect(ctx, vue, rect, selected, nativeElement, dpr) {
        const x1 = alignMCMOUVPixel(mcmoUVToPixels(vue, rect.minX, 0, 0), dpr);
        const y1 = alignMCMOUVPixel(mcmoUVToPixels(vue, rect.minY, 1, 0), dpr);
        const x2 = alignMCMOUVPixel(mcmoUVToPixels(vue, rect.maxX, 0, 0), dpr);
        const y2 = alignMCMOUVPixel(mcmoUVToPixels(vue, rect.maxY, 1, 0), dpr);
        const w = Math.max(1, x2 - x1);
        const h = Math.max(1, y2 - y1);
        ctx.strokeStyle = selected
            ? 'rgb(76, 166, 255)'
            : (nativeElement ? 'rgb(130, 185, 235)' : 'rgb(190, 205, 220)');
        ctx.lineWidth = selected ? 1.5 : 1;
        ctx.strokeRect(x1 + 0.5, y1 + 0.5, w, h);
    }

    function getMCMOUVStaticDrawKey(vue) {
        const nativeElements = getMCMOUVPanelNativeElements(vue) || [];
        const selectedKey = nativeElements.map(getMCMOUVElementKey).join(',');
        const texture = vue && vue.texture;
        return [
            state.enabled ? 1 : 0,
            state.settings.uv_panel_enabled_when_optimized === true ? 1 : 0,
            vue && vue.mode,
            getMCMOUVPanelDisplayMode(vue),
            texture && (texture.uuid || texture.name || texture.id || texture),
            vue && vue.zoom,
            vue && vue.width,
            vue && vue.height,
            vue && vue.inner_width,
            vue && vue.inner_height,
            vue && vue.uv_resolution && vue.uv_resolution[0],
            vue && vue.uv_resolution && vue.uv_resolution[1],
            safe(() => window && window.devicePixelRatio, 1) || 1,
            uv_panel_static_index_key,
            selectedKey
        ].join('|');
    }

    function ensureMCMOUVStaticCanvas(vue) {
        if (!vue || !vue.$refs || !vue.$refs.frame || typeof document === 'undefined') return null;
        const frame = vue.$refs.frame;
        if (uv_panel_static_frame && uv_panel_static_frame !== frame && uv_panel_static_frame.classList) {
            uv_panel_static_frame.classList.remove('mcmo_uv_static_all_elements');
        }
        uv_panel_static_frame = frame;
        if (!uv_panel_static_canvas) {
            uv_panel_static_canvas = document.createElement('canvas');
            uv_panel_static_canvas.id = 'mcmo_uv_static_canvas';
            uv_panel_static_canvas.style.position = 'absolute';
            uv_panel_static_canvas.style.left = '0';
            uv_panel_static_canvas.style.top = '0';
            uv_panel_static_canvas.style.width = '100%';
            uv_panel_static_canvas.style.height = '100%';
            uv_panel_static_canvas.style.pointerEvents = 'none';
            uv_panel_static_canvas.style.zIndex = '1';
            uv_panel_static_canvas.style.opacity = '1';
        }
        const firstUVFace = safe(() => frame.querySelector('.uv_face'), null);
        if (uv_panel_static_canvas.parentNode !== frame) {
            frame.insertBefore(uv_panel_static_canvas, firstUVFace || null);
            uv_panel_static_last_draw_key = '';
        } else if (firstUVFace && firstUVFace.previousSibling !== uv_panel_static_canvas) {
            frame.insertBefore(uv_panel_static_canvas, firstUVFace);
        }
        return uv_panel_static_canvas;
    }

    function hideMCMOUVStaticCanvas() {
        if (uv_panel_static_canvas) uv_panel_static_canvas.style.display = 'none';
    }

    function removeMCMOUVFrameClass(vue) {
        const frame = vue && vue.$refs && vue.$refs.frame;
        if (frame && frame.classList) frame.classList.remove('mcmo_uv_static_all_elements');
        if (uv_panel_static_frame && uv_panel_static_frame !== frame && uv_panel_static_frame.classList) {
            uv_panel_static_frame.classList.remove('mcmo_uv_static_all_elements');
        }
    }

    function drawMCMOUVStaticCanvas(force) {
        const vue = getMCMOUVPanelVue();
        if (!shouldUseMCMOUVStaticCanvas(vue)) {
            hideMCMOUVStaticCanvas();
            uv_panel_static_last_draw_key = '';
            updateMCMOUVFrameClass();
            return;
        }

        updateMCMOUVFrameClass();
        const target = ensureMCMOUVStaticCanvas(vue);
        if (!target) {
            setTimeout(() => scheduleMCMOUVStaticDraw(force), 80);
            return;
        }
        const entries = rebuildMCMOUVStaticIndex(vue, false);
        const key = getMCMOUVStaticDrawKey(vue);
        if (!force
            && key === uv_panel_static_last_draw_key
            && target.parentNode === vue.$refs.frame
            && target.style.display !== 'none') {
            return;
        }
        const width = Math.max(1, Math.round(vue.inner_width || 1));
        const height = Math.max(1, Math.round(vue.inner_height || vue.inner_width || 1));
        const dpr = Math.max(1, safe(() => window.devicePixelRatio, 1) || 1);
        const pixelWidth = Math.max(1, Math.round(width * dpr));
        const pixelHeight = Math.max(1, Math.round(height * dpr));
        if (target.width !== pixelWidth) target.width = pixelWidth;
        if (target.height !== pixelHeight) target.height = pixelHeight;
        target.style.width = width + 'px';
        target.style.height = height + 'px';
        target.style.display = 'block';

        const nativeSet = new Set(getMCMOUVPanelNativeElements(vue) || []);
        const ctx = target.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        let count = 0;
        entries.forEach(entry => {
            if (nativeSet.has(entry.element)) return;
            const rects = getMCMOUVEntryRects(entry);
            if (!rects || !rects.length) return;
            const selectedFaces = entry.type === 'face' ? getMCMOUVSelectedFaces(entry.element) : [];
            const selected = !!entry.element.selected || !!(entry.faceKey && selectedFaces.includes(entry.faceKey));
            rects.forEach(rect => {
                drawMCMOUVStaticRect(ctx, vue, rect, selected, false, dpr);
                count++;
            });
        });
        target.dataset.mcmoUvFaces = String(count);
        uv_panel_static_last_draw_key = key;
        updateMCMOUVFrameClass();
    }

    function installMCMOUVStaticStyle() {
        if (uv_panel_static_style || typeof document === 'undefined') return;
        uv_panel_static_style = document.createElement('style');
        uv_panel_static_style.textContent = [
            '#mcmo_uv_static_canvas { image-rendering: pixelated; }',
            '#uv_frame.mcmo_uv_static_all_elements #mcmo_uv_static_canvas { z-index: 1; pointer-events: none; }',
            '#uv_frame.mcmo_uv_static_all_elements .uv_face.unselected,',
            '#uv_frame.mcmo_uv_static_all_elements .mesh_uv_face { display: none !important; }'
        ].join('\n');
        document.head.appendChild(uv_panel_static_style);
    }

    function wrapMCMOUVStaticLayoutMethod(patch, obj, key, force, forceVue) {
        if (!patch || !obj || typeof obj[key] !== 'function') return;
        const original = obj[key];
        const wrapper = function() {
            const result = original.apply(this, arguments);
            scheduleMCMOUVStaticLayoutRefresh(force, forceVue);
            return result;
        };
        obj[key] = wrapper;
        patch.cleanups.push(() => {
            if (obj[key] === wrapper) obj[key] = original;
        });
    }

    function installMCMOUVStaticFrameObserver(patch, vue) {
        if (!patch || !vue || typeof MutationObserver === 'undefined') return;
        const root = vue.$refs && (vue.$refs.viewport || vue.$el);
        if (!root) return;
        const observer = new MutationObserver(() => {
            scheduleMCMOUVStaticLayoutRefresh(true, false);
        });
        observer.observe(root, { childList: true });
        patch.cleanups.push(() => safe(() => observer.disconnect()));
    }

    function updateMCMOUVFrameClass() {
        const vue = getMCMOUVPanelVue();
        const frame = vue && vue.$refs && vue.$refs.frame;
        if (uv_panel_static_frame && uv_panel_static_frame !== frame && uv_panel_static_frame.classList) {
            uv_panel_static_frame.classList.remove('mcmo_uv_static_all_elements');
        }
        if (!frame) return;
        uv_panel_static_frame = frame;
        if (shouldUseMCMOUVStaticCanvas(vue)) frame.classList.add('mcmo_uv_static_all_elements');
        else frame.classList.remove('mcmo_uv_static_all_elements');
    }

    function refreshMCMOUVStaticPanel(force, forceVue) {
        updateMCMOUVFrameClass();
        scheduleMCMOUVStaticDraw(force);
        const vue = getMCMOUVPanelVue();
        if (forceVue && vue && typeof vue.$forceUpdate === 'function') safe(() => vue.$forceUpdate());
    }

    function pointHitsMCMOUVRect(u, v, rect, tolerance) {
        const tol = tolerance || 0;
        return u >= rect.minX - tol && u <= rect.maxX + tol && v >= rect.minY - tol && v <= rect.maxY + tol;
    }

    function scoreMCMOUVRectHit(u, v, rect, entry, order, tolerance) {
        if (!pointHitsMCMOUVRect(u, v, rect, tolerance)) return null;
        const width = Math.max(0.0001, rect.maxX - rect.minX);
        const height = Math.max(0.0001, rect.maxY - rect.minY);
        const area = width * height;
        const outsideX = u < rect.minX ? rect.minX - u : (u > rect.maxX ? u - rect.maxX : 0);
        const outsideY = v < rect.minY ? rect.minY - v : (v > rect.maxY ? v - rect.maxY : 0);
        const outsideDistance = Math.hypot(outsideX, outsideY);
        const edgeDistance = Math.min(
            Math.abs(u - rect.minX),
            Math.abs(u - rect.maxX),
            Math.abs(v - rect.minY),
            Math.abs(v - rect.maxY)
        );
        const cx = (rect.minX + rect.maxX) / 2;
        const cy = (rect.minY + rect.maxY) / 2;
        const centerDistance = Math.hypot((u - cx) / width, (v - cy) / height);
        const selectedPenalty = entry && entry.element && entry.element.selected ? -1000 : 0;
        return area * 1000 + outsideDistance * 10000 + edgeDistance * 10 + centerDistance + selectedPenalty - order * 0.0001;
    }

    function isMCMOUVAdditiveSelection(event) {
        return !!((event && (event.shiftKey || event.ctrlOrCmd || event.ctrlKey || event.metaKey))
            || safe(() => Pressing && (Pressing.overrides.shift || Pressing.overrides.ctrl), false));
    }

    function clearMCMOUVSelectionForDirectHit() {
        safe(() => {
            if (typeof UVEditor !== 'undefined' && UVEditor && UVEditor.isFaceUV && UVEditor.isFaceUV()) {
                UVEditor.getMappableElements().forEach(element => {
                    const selectedFaces = getMCMOUVSelectedFaces(element, true);
                    if (selectedFaces && selectedFaces.length) {
                        if (typeof selectedFaces.empty === 'function') selectedFaces.empty();
                        else selectedFaces.length = 0;
                    }
                });
            }
            if (typeof Project !== 'undefined' && Project && Array.isArray(Project.selected_elements)) {
                if (typeof Project.selected_elements.empty === 'function') Project.selected_elements.empty();
                else Project.selected_elements.length = 0;
            }
        });
    }

    function markMCMOUVElementSelected(element) {
        if (!element) return;
        safe(() => {
            if (typeof Project !== 'undefined' && Project && Array.isArray(Project.selected_elements)) {
                if (typeof Project.selected_elements.safePush === 'function') Project.selected_elements.safePush(element);
                else if (!Project.selected_elements.includes(element)) Project.selected_elements.push(element);
            }
        });
    }

    function findMCMOUVStaticIndexHit(vue, localOffset) {
        if (!shouldUseMCMOUVStaticCanvas(vue) || !localOffset) return null;
        const innerWidth = Math.max(1, vue.inner_width || 1);
        const innerHeight = Math.max(1, vue.inner_height || vue.inner_width || 1);
        const uvWidth = Math.max(1, vue.uv_resolution && vue.uv_resolution[0] || 16);
        const uvHeight = Math.max(1, vue.uv_resolution && vue.uv_resolution[1] || 16);
        const u = localOffset[0] / innerWidth * uvWidth;
        const v = localOffset[1] / innerHeight * uvHeight;
        const tolerance = Math.min(0.75, Math.max(uvWidth / innerWidth, uvHeight / innerHeight) * 3);
        const entries = rebuildMCMOUVStaticIndex(vue, false);
        let best = null;
        for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const rects = getMCMOUVEntryRects(entry);
            if (!rects) continue;
            for (const rect of rects) {
                const score = scoreMCMOUVRectHit(u, v, rect, entry, i, tolerance);
                if (score === null) continue;
                if (!best || score < best.score) best = { entry, score };
            }
        }
        return best && best.entry;
    }

    function selectMCMOUVStaticIndexHit(entry, event) {
        if (!entry || !entry.element) return false;
        if (!isMCMOUVAdditiveSelection(event)) clearMCMOUVSelectionForDirectHit();
        markMCMOUVElementSelected(entry.element);
        if (entry.type === 'face') {
            const selectedFaces = getMCMOUVSelectedFaces(entry.element, true);
            if (selectedFaces && !selectedFaces.includes(entry.faceKey)) selectedFaces.push(entry.faceKey);
        }
        safe(() => {
            if (typeof updateSelection === 'function') updateSelection();
            else if (typeof window !== 'undefined' && typeof window.updateSelection === 'function') window.updateSelection();
        });
        uv_panel_static_last_draw_key = '';
        refreshMCMOUVStaticPanel(true, true);
        return true;
    }

    function addMCMOUVStaticListener(event, callback) {
        if (!uv_all_elements_limit_patch || typeof Blockbench === 'undefined' || !Blockbench.on) return;
        safe(() => Blockbench.on(event, callback));
        uv_all_elements_limit_patch.listeners.push({ event, callback });
    }

    function removeMCMOUVStaticListeners(patch) {
        if (!patch || typeof Blockbench === 'undefined' || !Blockbench.removeListener) return;
        (patch.listeners || []).forEach(listener => safe(() => Blockbench.removeListener(listener.event, listener.callback)));
        patch.listeners = [];
    }

    function scheduleMCMOUVStaticReinstall(delay) {
        uv_panel_static_reinstall_timer = cancelTimer(uv_panel_static_reinstall_timer);
        uv_panel_static_reinstall_timer = setTimeout(() => {
            uv_panel_static_reinstall_timer = null;
            if (state.enabled && state.settings.uv_panel_enabled_when_optimized !== true) installUVAllElementsLimitPatch();
        }, Math.max(0, Number(delay) || 0));
    }

    function installUVAllElementsLimitPatch() {
        const vue = safe(() => typeof UVEditor !== 'undefined' && UVEditor && UVEditor.vue, null);
        if (uv_all_elements_limit_patch) {
            if (uv_all_elements_limit_patch.vue === vue) return;
            uninstallUVAllElementsLimitPatch(false);
        }
        if (!vue || typeof vue.getDisplayedUVElements !== 'function' || typeof UVEditor === 'undefined') {
            scheduleMCMOUVStaticReinstall(500);
            return;
        }
        const originalGetDisplayed = vue.getDisplayedUVElements;
        const originalReverseSelect = UVEditor.reverseSelect;
        const originalLoadData = UVEditor.loadData;
        const originalUpdateFaceSelection = UVEditor.updateFaceSelection;

        const getDisplayedWrapper = function() {
            if (shouldUseMCMOUVStaticCanvas(this)) {
                updateMCMOUVFrameClass();
                scheduleMCMOUVStaticDraw(false);
                return getMCMOUVPanelNativeElements(this) || [];
            }
            return originalGetDisplayed.apply(this, arguments);
        };
        const reverseSelectWrapper = function(event, localOffset) {
            const activeVue = getMCMOUVPanelVue();
            if (shouldUseMCMOUVStaticCanvas(activeVue)) {
                const hit = findMCMOUVStaticIndexHit(activeVue, localOffset);
                if (hit && selectMCMOUVStaticIndexHit(hit, event)) return [hit.element];
                return [];
            }
            return originalReverseSelect.apply(this, arguments);
        };
        const loadDataWrapper = function() {
            const result = originalLoadData.apply(this, arguments);
            scheduleMCMOUVStaticLayoutRefresh(true, false);
            return result;
        };
        const updateFaceSelectionWrapper = function() {
            const result = originalUpdateFaceSelection.apply(this, arguments);
            scheduleMCMOUVStaticLayoutRefresh(true, true);
            return result;
        };

        vue.getDisplayedUVElements = getDisplayedWrapper;
        if (typeof UVEditor.reverseSelect === 'function') UVEditor.reverseSelect = reverseSelectWrapper;
        if (typeof UVEditor.loadData === 'function') UVEditor.loadData = loadDataWrapper;
        if (typeof UVEditor.updateFaceSelection === 'function') UVEditor.updateFaceSelection = updateFaceSelectionWrapper;

        uv_all_elements_limit_patch = {
            vue,
            originalGetDisplayed,
            originalReverseSelect,
            originalLoadData,
            originalUpdateFaceSelection,
            getDisplayedWrapper,
            reverseSelectWrapper,
            loadDataWrapper,
            updateFaceSelectionWrapper,
            cleanups: [],
            unwatchers: [],
            listeners: []
        };
        wrapMCMOUVStaticLayoutMethod(uv_all_elements_limit_patch, UVEditor, 'setZoom', true, false);
        wrapMCMOUVStaticLayoutMethod(uv_all_elements_limit_patch, UVEditor, 'updateSize', true, false);
        wrapMCMOUVStaticLayoutMethod(uv_all_elements_limit_patch, UVEditor, 'updateUVNavigator', false, false);
        wrapMCMOUVStaticLayoutMethod(uv_all_elements_limit_patch, vue, 'updateSize', true, false);
        wrapMCMOUVStaticLayoutMethod(uv_all_elements_limit_patch, vue, 'updateTextureCanvas', true, false);
        wrapMCMOUVStaticLayoutMethod(uv_all_elements_limit_patch, vue, 'onScroll', false, false);
        installMCMOUVStaticFrameObserver(uv_all_elements_limit_patch, vue);
        if (typeof vue.$watch === 'function') {
            const watchRefresh = () => {
                scheduleMCMOUVStaticLayoutRefresh(true, true);
            };
            const watchVisual = () => scheduleMCMOUVStaticLayoutRefresh(true, false);
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('display_uv', watchRefresh));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('mode', watchRefresh));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('texture', watchRefresh));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('zoom', watchVisual));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('width', watchVisual));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('height', watchVisual));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('inner_width', watchVisual));
            uv_all_elements_limit_patch.unwatchers.push(vue.$watch('inner_height', watchVisual));
        }
        ['finished_edit', 'undo', 'redo', 'update_texture', 'change_texture', 'update_visibility', 'select_project', 'unselect_project', 'load_project', 'close_project']
            .forEach(event => addMCMOUVStaticListener(event, markMCMOUVStaticIndexDirty));
        addMCMOUVStaticListener('update_selection', () => {
            markMCMOUVStaticVisualDirty();
            scheduleMCMOUVStaticLayoutRefresh(true, true);
        });
        installMCMOUVStaticStyle();
        mcmo_uv_panel_hover_active = false;
        markMCMOUVStaticIndexDirty();
        refreshMCMOUVStaticPanel(true, true);
    }

    function uninstallUVAllElementsLimitPatch(refreshNative) {
        uv_panel_static_reinstall_timer = cancelTimer(uv_panel_static_reinstall_timer);
        if (!uv_all_elements_limit_patch) return;
        if (refreshNative === undefined) refreshNative = true;
        const patch = uv_all_elements_limit_patch;
        safe(() => {
            if (patch.vue && patch.vue.getDisplayedUVElements === patch.getDisplayedWrapper) {
                patch.vue.getDisplayedUVElements = patch.originalGetDisplayed;
            }
            if (typeof UVEditor !== 'undefined') {
                if (UVEditor.reverseSelect === patch.reverseSelectWrapper) UVEditor.reverseSelect = patch.originalReverseSelect;
                if (UVEditor.loadData === patch.loadDataWrapper) UVEditor.loadData = patch.originalLoadData;
                if (UVEditor.updateFaceSelection === patch.updateFaceSelectionWrapper) UVEditor.updateFaceSelection = patch.originalUpdateFaceSelection;
            }
            if (uv_selection_context_patch && uv_selection_context_patch.original === patch.updateFaceSelectionWrapper) {
                uv_selection_context_patch.original = patch.originalUpdateFaceSelection;
            }
        });
        (patch.unwatchers || []).forEach(unwatch => safe(() => unwatch && unwatch()));
        (patch.cleanups || []).forEach(fn => safe(fn));
        removeMCMOUVStaticListeners(patch);
        uv_all_elements_limit_patch = null;
        uv_panel_limited_cache_key = '';
        uv_panel_limited_cache = [];
        uv_panel_static_index = [];
        uv_panel_static_index_key = '';
        uv_panel_static_index_dirty = true;
        uv_panel_static_last_draw_key = '';
        uv_panel_static_draw_timer = cancelTimer(uv_panel_static_draw_timer);
        uv_panel_static_draw_force = false;
        uv_panel_static_layout_timer = cancelTimer(uv_panel_static_layout_timer);
        uv_panel_static_layout_force = false;
        uv_panel_static_layout_force_vue = false;
        mcmo_uv_panel_hover_active = false;
        removeMCMOUVFrameClass(patch.vue);
        if (uv_panel_static_canvas && uv_panel_static_canvas.parentNode) uv_panel_static_canvas.parentNode.removeChild(uv_panel_static_canvas);
        uv_panel_static_canvas = null;
        uv_panel_static_frame = null;
        if (uv_panel_static_style && uv_panel_static_style.parentNode) uv_panel_static_style.parentNode.removeChild(uv_panel_static_style);
        uv_panel_static_style = null;
        updateMCMOUVFrameClass();
        if (!refreshNative) return;
        safe(() => {
            if (typeof UVEditor !== 'undefined' && UVEditor) {
                if (typeof UVEditor.loadData === 'function') UVEditor.loadData();
                if (UVEditor.vue && typeof UVEditor.vue.$forceUpdate === 'function') UVEditor.vue.$forceUpdate();
            }
        });
    }

    function installSmoothEditUIPatch() {
        if (smooth_edit_ui_patch) return;
        const patch = { items: [], dirty: false };
        function wrap(obj, key, label) {
            if (!obj || typeof obj[key] !== 'function') return;
            const original = obj[key];
            obj[key] = function() {
                ensureSmoothEditVuePatch();
                if (shouldSuspendSmoothEditUIUpdates()) {
                    patch.dirty = true;
                    scheduleSmoothEditUIFlush(state.settings.defer_selection_ui_after_pick_ms);
                    return this;
                }
                return original.apply(this, arguments);
            };
            patch.items.push({ obj, key, original, label });
        }
        safe(() => {
            if (typeof UVEditor !== 'undefined') {
                wrap(UVEditor, 'loadData', 'UVEditor.loadData');
                wrap(UVEditor, 'displayTools', 'UVEditor.displayTools');
                wrap(UVEditor, 'updateUVNavigator', 'UVEditor.updateUVNavigator');
            }
        });
        safe(() => {
            if (typeof UVEditor !== 'undefined' && UVEditor.vue && typeof UVEditor.vue.$forceUpdate === 'function') {
                wrap(UVEditor.vue, '$forceUpdate', 'UVEditor.vue.$forceUpdate');
                wrap(UVEditor.vue, 'updateTexture', 'UVEditor.vue.updateTexture');
            }
        });
        smooth_edit_ui_patch = patch;
        ensureSmoothEditVuePatch();
    }

    function uninstallSmoothEditUIPatch() {
        if (!smooth_edit_ui_patch) return;
        smooth_edit_ui_patch.items.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        smooth_edit_ui_patch = null;
        clearTimeout(smooth_edit_ui_flush_timer);
        smooth_edit_ui_flush_timer = null;
        smooth_uv_suppress_until = 0;
        restoreSmoothUVPanelAfterSuppress();
    }

    function installUVSelectionContextPatch() {
        if (uv_selection_context_patch || typeof UVEditor === 'undefined' || !UVEditor || typeof UVEditor.updateFaceSelection !== 'function') return;
        const original = UVEditor.updateFaceSelection;
        const wrapper = function() {
            const currentOriginal = uv_selection_context_patch && uv_selection_context_patch.original || original;
            return currentOriginal.apply(this, arguments);
        };
        UVEditor.updateFaceSelection = wrapper;
        uv_selection_context_patch = { original, wrapper };
    }

    function uninstallUVSelectionContextPatch() {
        if (!uv_selection_context_patch) return;
        safe(() => {
            if (typeof UVEditor !== 'undefined' && UVEditor && uv_selection_context_patch.original) {
                if (UVEditor.updateFaceSelection === uv_selection_context_patch.wrapper) UVEditor.updateFaceSelection = uv_selection_context_patch.original;
            }
        });
        uv_selection_context_patch = null;
        mcmo_uv_selection_context_until = 0;
    }

    function installCursorTooltipDragPatch() {
        if (cursor_tooltip_patch || typeof Blockbench === 'undefined' || typeof Blockbench.setCursorTooltip !== 'function') return;
        const original = Blockbench.setCursorTooltip;
        Blockbench.setCursorTooltip = function(text) {
            if (state.enabled
                && isCubeEditContextActive()
                && isSmoothEditOperationMode()
                && (edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive() || safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.dragging, false))
                && text) {
                setMCMOEditValue(text, true);
                return;
            }
            if (!text) setMCMOEditValue('', false);
            return original.apply(this, arguments);
        };
        cursor_tooltip_patch = { original };
    }

    function uninstallCursorTooltipDragPatch() {
        if (!cursor_tooltip_patch) return;
        safe(() => { if (typeof Blockbench !== 'undefined' && cursor_tooltip_patch.original) Blockbench.setCursorTooltip = cursor_tooltip_patch.original; });
        cursor_tooltip_patch = null;
    }

    function updateFastMoveView() {
        const mode = state.settings.fast_move_render_mode || 'selected';
        if (mode === 'none') return;
        safe(() => {
            if (mode === 'selected' && typeof Preview !== 'undefined' && Preview.selected && Preview.selected.render) {
                Preview.selected.render();
                return;
            }
            updateView();
        });
    }

    function getPreviewRenderer() {
        if (typeof Preview !== 'undefined') {
            const candidates = [];
            if (Preview.selected) candidates.push(Preview.selected);
            if (Preview.all) Preview.all.forEach(p => candidates.push(p));
            for (const p of candidates) {
                const r = p && (p.renderer || p.webgl_renderer || p.canvas_renderer);
                if (r && r.compile) return r;
            }
        }
        if (typeof Canvas !== 'undefined') {
            const r = Canvas.renderer || Canvas.preview_renderer;
            if (r && r.compile) return r;
        }
        return null;
    }

    function getPreviewCamera() {
        if (typeof Preview !== 'undefined') {
            if (Preview.selected && Preview.selected.camera) return Preview.selected.camera;
            if (Preview.all) {
                const p = Preview.all.find(p => p && p.camera);
                if (p) return p.camera;
            }
        }
        if (typeof Canvas !== 'undefined' && Canvas.camera) return Canvas.camera;
        return null;
    }

    function stopPreviewControlMovement() {
        // Blockbench 的 Preview controls 不是标准 OrbitControls，但实测有 stopMovement()。
        // 代理点击选中 cube 后，controls.hasMoved 可能残留为 true，导致松开鼠标后仅移动鼠标也继续转视角；
        // 手动调用 stopMovement() 与用户在 Console 中验证的行为一致，不影响 Undo/编辑数据。
        safe(() => {
            const controls = (typeof Canvas !== 'undefined' && Canvas.controls)
                || (typeof Preview !== 'undefined' && Preview.selected && Preview.selected.controls)
                || null;
            if (controls && typeof controls.stopMovement === 'function') controls.stopMovement();
        });
    }

    function prewarmOptimizedMeshes() {
        if (!state.settings.prewarm_after_optimize) return;
        if (navigation_drag_active) {
            // 导航拖动期间不要重建，避免卡顿
            return;
        }
        const scene = getPreviewScene();
        const camera = getPreviewCamera();
        const renderer = getPreviewRenderer();
        safe(() => {
            if (renderer && scene && camera && renderer.compile) renderer.compile(scene, camera);
        });
        let frames = Math.max(1, Number(state.settings.prewarm_frames) || 4);
        function step() {
            updateView();
            frames--;
            if (frames > 0) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
    }

    function schedulePostBlockHoverRefresh(delay) {
        if (!state.enabled || !state.settings.lightweight_hover_highlight || !state.settings.async_pick_enabled) return;
        if (!last_pointer_event) return;
        if (nowMs() < (navigation_post_drag_skip_until || 0)) return;
        if (mcmo_hover_highlight_refresh_timer) clearTimeout(mcmo_hover_highlight_refresh_timer);
        mcmo_hover_highlight_refresh_timer = setTimeout(() => {
            mcmo_hover_highlight_refresh_timer = null;
            if (!state.enabled || !last_pointer_event) return;
            if (nowMs() < (navigation_post_drag_skip_until || 0)) return;
            // 这是“堵塞结束后不移动鼠标也要恢复 box”的兜底路径。
            // setTimeout 会被同步堵塞自然延后；堵塞一结束就用最后一次鼠标位置重算/重画 hover。
            updateLightweightHoverHighlightNow(last_pointer_event, true);
        }, Math.max(0, Number(delay) || 0));
    }

    function setHoverRecoveryWindow(duration) {
        const now = nowMs();
        const ms = Math.max(0, Number(duration !== undefined ? duration : state.settings.hover_recovery_ms) || 0);
        hover_recovery_until = Math.max(hover_recovery_until || 0, now + ms);
        schedulePostBlockHoverRefresh(0);
    }

    function setHoverRebuildGraceWindow(duration) {
        const now = nowMs();
        const ms = Math.max(0, Number(duration !== undefined ? duration : state.settings.hover_rebuild_grace_ms) || 0);
        hover_rebuild_pending_until = Math.max(hover_rebuild_pending_until || 0, now + ms);
        schedulePostBlockHoverRefresh(0);
    }

    function isHoverRecoveryActive() {
        const now = nowMs();
        return now < Math.max(hover_recovery_until || 0, hover_rebuild_pending_until || 0);
    }

    function getHoverMoveReuseThreshold() {
        return Math.max(4, Number(state.settings.hover_reuse_move_threshold) || 18);
    }

    function canReuseLastHover(event) {
        if (!event || !last_hover_pick || !last_hover_pick.cube) return false;
        const dx = Number(event.clientX || 0) - Number(last_hover_pick.x || 0);
        const dy = Number(event.clientY || 0) - Number(last_hover_pick.y || 0);
        const threshold = getHoverMoveReuseThreshold();
        return (dx * dx + dy * dy) <= threshold * threshold;
    }

    function rememberHoverPick(cube, event) {
        if (!event) return;
        last_hover_pick = {
            cube: cube || null,
            x: Number(event.clientX || 0),
            y: Number(event.clientY || 0),
            time: nowMs()
        };
    }

    function getAsyncPickIndexHistoryLimit() {
        return Math.max(0, Math.min(3, Number(state.settings.pick_index_history_size) || 3));
    }

    function getPickIndexSyncRefreshLimit() {
        return Math.max(1, Number(state.settings.pick_index_sync_refresh_limit) || 96);
    }

    function getPickIndexSnapshotSelectionLimit() {
        return Math.max(0, Number(state.settings.pick_index_snapshot_selection_limit) || 64);
    }

    function pruneAsyncPickIndexSnapshot(list) {
        if (!Array.isArray(list) || !list.length) return null;
        const allowHidden = !!state.settings.include_hidden_cubes;
        const cubeSet = safe(() => (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) ? new Set(Cube.all) : null, null);
        const filtered = list.filter(item => {
            const cube = item && item.cube;
            if (!cube || !cube.mesh) return false;
            if (cubeSet && !cubeSet.has(cube)) return false;
            if (!allowHidden && !isCubeEffectivelyVisible(cube)) return false;
            return true;
        });
        return filtered.length ? filtered : null;
    }

    function makeSelectionAwareAsyncPickIndexSnapshot(list) {
        const base = pruneAsyncPickIndexSnapshot(list);
        if (!base) return null;
        const selectedCubes = getSelectedCubes().filter(cube => cube && cube.mesh && (state.settings.include_hidden_cubes || isCubeEffectivelyVisible(cube)));
        if (!selectedCubes.length) return base;
        const limit = getPickIndexSnapshotSelectionLimit();
        if (limit && selectedCubes.length > limit) return base;
        const THREE = getTHREE();
        if (!THREE) return base;
        const out = base.slice();
        const refreshed = new Map();
        selectedCubes.forEach(cube => refreshed.set(cube, makeAsyncPickIndexItem(cube, THREE)));
        refreshed.forEach((item, cube) => {
            let replaced = false;
            for (let i = 0; i < out.length; i++) {
                if (out[i] && out[i].cube === cube) {
                    replaced = true;
                    if (item) out[i] = item;
                    else out.splice(i, 1);
                    break;
                }
            }
            if (item && !replaced) out.push(item);
        });
        return out.length ? out : null;
    }

    function scheduleAsyncPickIndexHistoryClear(delay) {
        last_async_pick_index_clear_timer = cancelTimer(last_async_pick_index_clear_timer);
        const suppress = Math.max(0, Number(state.settings.suppress_undo_redo_rebuild_ms) || 0);
        const grace = Math.max(0, Number(state.settings.hover_rebuild_grace_ms) || 0);
        const ms = Math.max(Number(delay) || 0, suppress + 1000, grace * 4, 3000);
        last_async_pick_index_clear_timer = setTimeout(() => {
            last_async_pick_index_clear_timer = null;
            last_async_pick_index = null;
            async_pick_index_history = [];
        }, ms);
    }

    function rememberAsyncPickIndexSnapshot(list, reason) {
        const limit = getAsyncPickIndexHistoryLimit();
        if (!limit) return null;
        const snapshot = makeSelectionAwareAsyncPickIndexSnapshot(list);
        if (!snapshot) return null;
        last_async_pick_index = snapshot;
        if (async_pick_index_history[0] !== snapshot) async_pick_index_history.unshift(snapshot);
        if (async_pick_index_history.length > limit) async_pick_index_history.length = limit;
        scheduleAsyncPickIndexHistoryClear(reason === 'undo_redo' ? Math.max(0, Number(state.settings.suppress_undo_redo_rebuild_ms) || 0) + 1600 : 0);
        return snapshot;
    }

    function getVisualAsyncPickFallbackIndex() {
        if (!isHoverRecoveryActive()) return null;
        if (last_async_pick_index && last_async_pick_index.length) return last_async_pick_index;
        for (let i = 0; i < async_pick_index_history.length; i++) {
            const list = async_pick_index_history[i];
            if (list && list.length) return list;
        }
        return null;
    }

    function refreshAsyncPickIndexHistoryForCubes(cubes) {
        if (!Array.isArray(cubes) || !cubes.length) return;
        cubes = Array.from(new Set(cubes.filter(cube => cube && cube.mesh)));
        if (!cubes.length) return;
        if (cubes.length > getPickIndexSyncRefreshLimit()) return;
        const THREE = getTHREE();
        if (!THREE) return;
        const replace = new Map();
        cubes.forEach(cube => {
            replace.set(cube, makeAsyncPickIndexItem(cube, THREE));
        });
        const updateList = list => {
            if (!Array.isArray(list) || !list.length) return;
            for (let i = list.length - 1; i >= 0; i--) {
                const item = list[i];
                if (!item || !replace.has(item.cube)) continue;
                const next = replace.get(item.cube);
                if (next) list[i] = next;
                else list.splice(i, 1);
            }
            replace.forEach((item, cube) => {
                if (item && !list.some(existing => existing && existing.cube === cube)) list.push(item);
            });
        };
        updateList(last_async_pick_index);
        async_pick_index_history.forEach(updateList);
    }

    function filterAsyncPickIndexesForCurrentVisibility() {
        const filterList = list => pruneAsyncPickIndexSnapshot(list);
        async_pick_index = filterList(async_pick_index);
        last_async_pick_index = filterList(last_async_pick_index);
        async_pick_index_history = (async_pick_index_history || []).map(filterList).filter(Boolean).slice(0, getAsyncPickIndexHistoryLimit());
    }

    function noteAsyncPickIndexMutating() {
        if (async_pick_index && async_pick_index.length) {
            rememberAsyncPickIndexSnapshot(async_pick_index);
        }
        setHoverRebuildGraceWindow();
    }

    function getRootSceneFromObject(obj) {
        let current = obj;
        while (current && current.parent) current = current.parent;
        return current && current.isScene ? current : null;
    }

    function getPreviewScene() {
        if (typeof Preview !== 'undefined') {
            if (Preview.selected && Preview.selected.scene) return Preview.selected.scene;
            if (Preview.scene) return Preview.scene;
        }
        if (typeof Canvas !== 'undefined' && Canvas.scene) return Canvas.scene;
        if (typeof Cube !== 'undefined' && Cube.all) {
            const cube = Cube.all.find(c => c && c.mesh);
            if (cube) return getRootSceneFromObject(cube.mesh);
        }
        return null;
    }

    function collectCubes() {
        if (typeof Cube === 'undefined' || !Cube.all) return [];
        return Cube.all.filter(cube => {
            if (!cube || !cube.mesh || !cube.mesh.geometry) return false;
            if (!state.settings.include_hidden_cubes && !isCubeEffectivelyVisible(cube)) return false;
            return true;
        });
    }

    function getCubeCollectionSignature() {
        return safe(() => {
            if (typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return '';
            const cubes = Cube.all;
            const len = cubes.length;
            if (len === 0) return '0';
            let hash = len;
            for (let i = 0; i < len; i++) {
                const c = cubes[i];
                const id = c && (c.uuid || c.name || '') || '';
                for (let j = 0, jl = id.length; j < jl; j++) {
                    hash = ((hash << 5) - hash + id.charCodeAt(j)) | 0;
                }
                if (!state.settings.include_hidden_cubes && c && !isCubeEffectivelyVisible(c)) {
                    hash = ((hash << 5) - hash) | 0;
                } else {
                    hash = (((hash << 5) - hash) + 1) | 0;
                }
            }
            return len + ':' + hash;
        }, '');
    }

    function getCubeVisibilityState(cube) {
        return isCubeEffectivelyVisible(cube);
    }

    function refreshVisibilityStateCache(cubes) {
        const list = Array.isArray(cubes)
            ? cubes
            : safe(() => (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) ? Cube.all : [], []);
        (list || []).forEach(cube => {
            if (cube && cube.mesh) mcmo_visibility_cache.set(cube, getCubeVisibilityState(cube));
        });
        mcmo_visibility_cache_ready = true;
    }

    function collectVisibilityStateChangedCubes() {
        const changed = [];
        const cubes = safe(() => (typeof Cube !== 'undefined' && Array.isArray(Cube.all)) ? Cube.all : [], []);
        if (!Array.isArray(cubes) || !cubes.length) {
            mcmo_visibility_cache_ready = true;
            return changed;
        }
        cubes.forEach(cube => {
            if (!cube || !cube.mesh) return;
            const visible = getCubeVisibilityState(cube);
            if (mcmo_visibility_cache_ready && mcmo_visibility_cache.get(cube) !== visible) changed.push(cube);
            mcmo_visibility_cache.set(cube, visible);
        });
        mcmo_visibility_cache_ready = true;
        return changed;
    }

    function shouldScanVisibilityEvent(data) {
        if (!mcmo_visibility_cache_ready) return true;
        if (data && (data.element || data.elements || data.groups)) return true;
        if (data && data.element_aspects && data.element_aspects.visibility) return true;
        const now = nowMs();
        if (now - mcmo_visibility_scan_time < 260) return false;
        mcmo_visibility_scan_time = now;
        return true;
    }

    function isVisibleCubeSuppressedOutsideProxyState(cube) {
        if (!cube || !isCubeEffectivelyVisible(cube) || !cube.mesh) return false;
        if (state.hidden_cubes && state.hidden_cubes.has(cube)) return false;
        if (mcmo_restored_cubes && mcmo_restored_cubes.has(cube)) return false;
        if (selection_preview_cubes && selection_preview_cubes.has(cube)) return false;
        const mesh = cube.mesh;
        const geometry = mesh.geometry;
        const drawRange = geometry && geometry.drawRange;
        const emptyGeometry = !!(geometry && geometry.userData && geometry.userData.mcmo_empty);
        const emptyDrawRange = !!(drawRange && Number(drawRange.count) === 0);
        return !!(render_state_map.has(cube) || !mesh.parent || mesh.visible === false || emptyGeometry || emptyDrawRange);
    }

    function getProxyRenderedCubesForChunk(chunk) {
        const rendered = new Set();
        let sawRenderedSet = false;
        (chunk && chunk.meshes || []).forEach(mesh => {
            const set = mesh && mesh.userData && mesh.userData.mcmo_rendered_cubes;
            if (!set || typeof set.forEach !== 'function') return;
            sawRenderedSet = true;
            set.forEach(cube => rendered.add(cube));
        });
        return { rendered, sawRenderedSet };
    }

    function auditVisibilityChunkState() {
        const result = { forceFull: false, ids: new Set(), missing: [], changed: [] };
        if (!state.enabled || !state.chunks || !state.chunks.size) return result;
        const visibleCubes = collectCubes();
        const selectedSet = new Set(getSelectedCubes());
        const optimizedSet = new Set();
        state.chunks.forEach(chunk => {
            if (!chunk || !Array.isArray(chunk.cubes)) return;
            let chunkDirty = false;
            chunk.cubes.forEach(cube => {
                optimizedSet.add(cube);
                if (!state.settings.include_hidden_cubes && cube && !isCubeEffectivelyVisible(cube)) {
                    chunkDirty = true;
                    result.changed.push(cube);
                } else if (!selectedSet.has(cube) && isVisibleCubeSuppressedOutsideProxyState(cube)) {
                    result.forceFull = true;
                    result.missing.push(cube);
                }
            });
            const renderedState = getProxyRenderedCubesForChunk(chunk);
            if (renderedState.sawRenderedSet || !chunk.meshes || !chunk.meshes.length) {
                chunk.cubes.forEach(cube => {
                    if (!cube) return;
                    const shouldRenderInProxy = !!(state.hidden_cubes && state.hidden_cubes.has(cube) && isCubeEffectivelyVisible(cube) && !(selection_preview_cubes && selection_preview_cubes.has(cube)));
                    if (shouldRenderInProxy && !renderedState.rendered.has(cube)) {
                        chunkDirty = true;
                        result.changed.push(cube);
                    } else if (!isCubeEffectivelyVisible(cube) && renderedState.rendered.has(cube)) {
                        chunkDirty = true;
                        result.changed.push(cube);
                    }
                });
            }
            if (chunkDirty && chunk.id) result.ids.add(chunk.id);
        });
        visibleCubes.forEach(cube => {
            if (!optimizedSet.has(cube)) {
                result.forceFull = true;
                result.missing.push(cube);
            }
        });
        if (state.last_cube_count && Math.abs(visibleCubes.length - optimizedSet.size) > Math.max(8, visibleCubes.length * 0.05)) {
            result.forceFull = true;
        }
        return result;
    }

    function scheduleCubeCollectionSync(reason, force) {
        if (!state.enabled || mcmo_native_precision_bypass_active) return;
        clearTimeout(mcmo_cube_collection_sync_timer);
        mcmo_cube_collection_sync_timer = setTimeout(() => {
            mcmo_cube_collection_sync_timer = null;
            if (!state.enabled || mcmo_native_precision_bypass_active) return;
            if (navigation_drag_active) {
                scheduleCubeCollectionSync(reason, force);
                return;
            }
            const signature = getCubeCollectionSignature();
            if (!force && signature === mcmo_cube_collection_signature) return;
            mcmo_cube_collection_signature = signature;
            optimizeModel(true);
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }, Math.max(120, Number(state.settings.rebuild_debounce) || 300));
    }

    function scheduleVisibilitySync(force, delay) {
        if (!state.enabled || mcmo_native_precision_bypass_active) return;
        mcmo_visibility_sync_timer = cancelTimer(mcmo_visibility_sync_timer);
        mcmo_visibility_sync_timer = setTimeout(() => {
            mcmo_visibility_sync_timer = null;
            if (!state.enabled || mcmo_native_precision_bypass_active) return;
            if (navigation_drag_active) {
                scheduleVisibilitySync(force, 80);
                return;
            }
            flushVisibilitySync(force);
        }, normalizeDelay(delay == null ? 80 : delay));
    }

    function cubeExistsInOptimizedChunks(cube) {
        if (!cube || !state.chunks || !state.chunks.size) return false;
        let found = false;
        state.chunks.forEach(chunk => {
            if (!found && chunk && Array.isArray(chunk.cubes) && chunk.cubes.includes(cube)) found = true;
        });
        return found;
    }

    function getChunkIdsForVisibilityCubes(cubes) {
        const ids = new Set();
        if (!Array.isArray(cubes) || !state.chunks || !state.chunks.size) return [];
        state.chunks.forEach(chunk => {
            if (!chunk || !Array.isArray(chunk.cubes)) return;
            if (chunk.cubes.some(cube => cubes.includes(cube))) ids.add(chunk.id);
        });
        return Array.from(ids).filter(Boolean);
    }

    function applyImmediateVisibilityProxyState(cubes) {
        if (!Array.isArray(cubes) || !cubes.length) return;
        let changed = false;
        cubes.forEach(cube => safe(() => {
            if (!cube || !cube.mesh) return;
            clearCubeHighlightResidue(cube);
            if (!isCubeEffectivelyVisible(cube)) {
                cube.mesh.visible = false;
                if (selection_preview_cubes) selection_preview_cubes.delete(cube);
                if (mcmo_restored_cubes) mcmo_restored_cubes.delete(cube);
                if (maskCubeInProxy(cube)) changed = true;
            } else if (state.hidden_cubes && state.hidden_cubes.has(cube)) {
                if (unmaskCubeInProxy(cube)) changed = true;
                cube.mesh.visible = false;
            } else {
                cube.mesh.visible = true;
            }
        }));
        if (changed) scheduleViewUpdate();
    }

    function queueVisibilitySyncCubes(cubes) {
        if (!Array.isArray(cubes) || !cubes.length) return;
        cubes.forEach(cube => {
            if (!cube || !cube.mesh) return;
            mcmo_visibility_sync_cubes.add(cube);
            if (isCubeEffectivelyVisible(cube) && !cubeExistsInOptimizedChunks(cube)) {
                mcmo_visibility_sync_force_full = true;
            }
        });
    }

    function flushVisibilitySync(force) {
        if (!state.enabled || shouldUseAnimationProxyMode()) return;
        const detectedChanged = collectVisibilityStateChangedCubes();
        detectedChanged.forEach(cube => {
            if (cube && cube.mesh) mcmo_visibility_sync_cubes.add(cube);
        });
        const audit = auditVisibilityChunkState();
        audit.changed.forEach(cube => {
            if (cube && cube.mesh) mcmo_visibility_sync_cubes.add(cube);
        });
        const cubes = Array.from(mcmo_visibility_sync_cubes || []).filter(cube => cube && cube.mesh);
        mcmo_visibility_sync_cubes.clear();
        const forceFull = mcmo_visibility_sync_force_full || audit.forceFull;
        mcmo_visibility_sync_force_full = false;
        if (!cubes.length && !forceFull && !force) return;
        const signature = getCubeCollectionSignature();
        if (!forceFull && !force && signature === mcmo_cube_collection_signature) return;
        if (forceFull) {
            mcmo_cube_collection_signature = signature;
            optimizeModel(true);
            scheduleAsyncPickIndexRebuild(180, true);
            return;
        }
        const ids = new Set(getChunkIdsForVisibilityCubes(cubes));
        audit.ids.forEach(id => ids.add(id));
        const idList = Array.from(ids).filter(Boolean);
        if (idList.length) {
            setMCMOProgress('Visibility', 0.1, true);
            rebuildChunksByIds(idList, true);
            finishMCMOProgress('Visible synced', true);
        } else {
            scheduleViewUpdate();
        }
        mcmo_cube_collection_signature = getCubeCollectionSignature();
        refreshVisibilityStateCache();
        mcmo_visibility_scan_time = nowMs();
        schedulePostBlockHoverRefresh(0);
    }

    function getVisibilityChangedCubes(data) {
        const result = [];
        const add = item => {
            if (item && item.mesh && !result.includes(item)) result.push(item);
        };
        const addElement = element => {
            if (!element) return;
            if (isCubeElement(element)) add(element);
            else if (element.children) getGroupCubes(element, null).forEach(add);
        };
        if (data && Array.isArray(data.elements)) data.elements.forEach(addElement);
        if (data && Array.isArray(data.groups)) data.groups.forEach(addElement);
        addElement(data && data.element);
        return result;
    }

    function cleanupVisibilityChangedCubes(cubes) {
        if (!Array.isArray(cubes) || !cubes.length) return;
        cubes.forEach(cube => {
            if (!cube || isCubeEffectivelyVisible(cube)) return;
            clearCubeHighlightResidue(cube);
            if (selection_preview_cubes) selection_preview_cubes.delete(cube);
            if (mcmo_restored_cubes) mcmo_restored_cubes.delete(cube);
        });
    }

    function handleVisibilityChanged(data) {
        if (!state.enabled) return;
        clearUndoRenderCache('visibility');
        if (shouldUseAnimationProxyMode()) return;
        if (isNativePrecisionToolSelected() || mcmo_native_precision_bypass_active || paint_mode_native_bypass_active || display_mode_native_bypass_active || isDisplayModeActive()) return;
        if (data && data.element_aspects && !data.element_aspects.visibility) return;
        const changedCubes = getVisibilityChangedCubes(data);
        const scannedVisibility = shouldScanVisibilityEvent(data);
        if (scannedVisibility) {
            collectVisibilityStateChangedCubes().forEach(cube => {
                if (cube && cube.mesh && !changedCubes.includes(cube)) changedCubes.push(cube);
            });
        }
        if (!changedCubes.length) {
            if (scannedVisibility) scheduleVisibilitySync(true);
            return;
        }
        rememberAsyncPickIndexSnapshot(async_pick_index);
        queueVisibilitySyncCubes(changedCubes);
        applyImmediateVisibilityProxyState(changedCubes);
        cleanupVisibilityChangedCubes(changedCubes);
        filterAsyncPickIndexesForCurrentVisibility();
        refreshAsyncPickIndexForCubes(getSelectedCubes().concat(changedCubes));
        disposeLightweightHoverHighlight();
        setHoverRecoveryWindow(300);
        scheduleVisibilitySync(true);
        schedulePostBlockHoverRefresh(0);
    }

    function scanCubeCollectionChanges(force) {
        if (!state.enabled || mcmo_native_precision_bypass_active || navigation_drag_active || paint_mode_native_bypass_active || display_mode_native_bypass_active || isDisplayModeActive()) return;
        if (!force && (fast_move_active || edit_transform_active || native_edit_transform_active || isNativeTransformDragStateActive())) return;
        const now = nowMs();
        if (!force && now < (navigation_post_drag_skip_until || 0)) return;
        if (!force && now - mcmo_cube_collection_scan_time < 500) return;
        mcmo_cube_collection_scan_time = now;
        const signature = getCubeCollectionSignature();
        if (!mcmo_cube_collection_signature) {
            mcmo_cube_collection_signature = signature;
            return;
        }
        if (signature !== mcmo_cube_collection_signature) {
            clearUndoRenderCache('cube_collection');
            scheduleCubeCollectionSync('scan');
        }
    }

    function getCubeGroup(cube) {
        let parent = cube && cube.parent;
        if (typeof Group !== 'undefined' && parent instanceof Group) return parent;
        if (parent && parent.type === 'group') return parent;
        if (parent && parent.children) return parent;
        return null;
    }

    function getCubeAnimationParentObject(cube) {
        if (!shouldBuildAnimationProxyMode() || !cube || !cube.mesh) return null;
        const rs = render_state_map.get(cube);
        return cube.mesh.parent || (rs && rs.parent) || null;
    }

    function getAnimationParentChunkKey(parent) {
        if (!parent) return 'root';
        return parent.uuid || parent.name || parent.id || String(parent.__mcmo_anim_parent_id || (parent.__mcmo_anim_parent_id = Math.random()));
    }

    function getAnimationParentChunkName(parent) {
        if (!parent) return 'Root';
        const node = safe(() => typeof OutlinerNode !== 'undefined' && OutlinerNode.uuids && OutlinerNode.uuids[parent.name], null);
        return node && (node.name || node.uuid) || parent.name || parent.uuid || 'Bone';
    }

    function getChunkId(cube) {
        if (shouldBuildAnimationProxyMode()) return 'anim:' + getAnimationParentChunkKey(getCubeAnimationParentObject(cube));
        if (state.settings.chunk_mode === 'root') return 'root';
        if (state.settings.chunk_mode === 'material') return 'material:' + getMaterialKey(getOriginalMaterial(cube));
        const group = getCubeGroup(cube);
        if (group) return group.uuid || group.name || 'group';
        return 'root';
    }

    function getChunkName(cube) {
        if (shouldBuildAnimationProxyMode()) return 'Anim ' + getAnimationParentChunkName(getCubeAnimationParentObject(cube));
        if (state.settings.chunk_mode === 'root') return 'Root';
        if (state.settings.chunk_mode === 'material') return 'Material';
        const group = getCubeGroup(cube);
        if (group) return group.name || group.uuid || 'Group';
        return 'Root';
    }

    function createChunks(cubes) {
        const chunks = new Map();
        cubes.forEach(cube => {
            const id = getChunkId(cube);
            if (!chunks.has(id)) {
                const parent = getCubeAnimationParentObject(cube);
                chunks.set(id, {
                    id,
                    name: getChunkName(cube),
                    parent,
                    animation_proxy: !!parent,
                    cubes: [],
                    meshes: [],
                    dirty: false
                });
            }
            chunks.get(id).cubes.push(cube);
        });
        return chunks;
    }

    function getOriginalMaterial(cube) {
        const rs = render_state_map.get(cube);
        if (rs && rs.material !== undefined) return rs.material;
        return cube && cube.mesh ? cube.mesh.material : null;
    }

    function isTemporarySelectionMaterial(material) {
        if (!material) return false;
        const name = String(material.name || '').toLowerCase();
        const uuid = String(material.uuid || '').toLowerCase();
        const type = String(material.type || '').toLowerCase();
        if (/select|selected|selection|highlight|hover|outline|wire|helper/.test(name + ' ' + uuid + ' ' + type)) return true;
        const ud = material.userData || {};
        if (ud.mcmo_owned_material || ud.mcmo_non_interactive) return true;
        if (material.depthTest === false && material.depthWrite === false && material.transparent && !material.map) return true;
        if (!material.map && material.color && material.opacity !== undefined && Number(material.opacity) < 1) return true;
        return false;
    }

    function sanitizeProxyMaterialSource(materialSource, fallback) {
        const list = Array.isArray(materialSource) ? materialSource : [materialSource];
        const fallbackList = Array.isArray(fallback) ? fallback : [fallback];
        const cleaned = list.map((mat, index) => {
            if (isTemporarySelectionMaterial(mat)) return fallbackList[index] || fallbackList[0] || null;
            return mat;
        });
        const valid = cleaned.some(Boolean) ? cleaned : fallbackList;
        return Array.isArray(materialSource) ? valid : (valid[0] || null);
    }

    function getCurrentViewMode() {
        return safe(() => {
            if (typeof Project !== 'undefined' && Project && Project.view_mode) return Project.view_mode;
            if (typeof BarItems !== 'undefined' && BarItems.view_mode && BarItems.view_mode.value) return BarItems.view_mode.value;
            return 'textured';
        }, 'textured') || 'textured';
    }

    function getEmptyMaterialForCube(cube) {
        return safe(() => {
            const color = cube && cube.color !== undefined ? cube.color : 0;
            if (typeof Canvas === 'undefined' || !Canvas) return null;
            if (typeof Canvas.getEmptyMaterial === 'function') return Canvas.getEmptyMaterial(color);
            if (Array.isArray(Canvas.emptyMaterials)) return Canvas.emptyMaterials[color] || Canvas.emptyMaterials[0] || null;
            return Canvas.emptyMaterials || null;
        }, null);
    }

    function getColoredSolidMaterialForCube(cube) {
        return safe(() => {
            const color = cube && cube.color !== undefined ? cube.color : 0;
            if (typeof Canvas === 'undefined' || !Canvas) return null;
            if (typeof Canvas.getSolidColorMaterial === 'function') return Canvas.getSolidColorMaterial(color);
            if (Array.isArray(Canvas.coloredSolidMaterials)) return Canvas.coloredSolidMaterials[color] || Canvas.coloredSolidMaterials[0] || null;
            return Canvas.monochromaticSolidMaterial || null;
        }, null);
    }

    function getDisplayMaterialForCube(cube) {
        const original = getOriginalMaterial(cube);
        const mode = getCurrentViewMode();
        const canvas = safe(() => Canvas, null);
        if (!canvas) return original;
        if (mode === 'solid') return canvas.monochromaticSolidMaterial || getEmptyMaterialForCube(cube) || original;
        if (mode === 'colored_solid') return getColoredSolidMaterialForCube(cube) || original;
        if (mode === 'wireframe') return canvas.wireframeMaterial || original;
        if (mode === 'normal') return canvas.normalHelperMaterial || original;
        if (mode === 'uv') return canvas.uvHelperMaterial || original;
        if (mode === 'material') return safe(() => typeof canvas.getLayeredMaterial === 'function' && canvas.getLayeredMaterial(), null) || original;
        if (!original) return getEmptyMaterialForCube(cube);
        return sanitizeProxyMaterialSource(original, getEmptyMaterialForCube(cube));
    }

    function getMaterialKey(material) {
        if (!material) return 'null';
        return [
            material.uuid || 'mat',
            material.map && material.map.uuid || 'nomap',
            material.transparent ? 'transparent' : 'opaque',
            material.opacity,
            material.side,
            material.alphaTest
        ].join('|');
    }

    function ensureRenderState(cube, hide_mode) {
        if (!cube || !cube.mesh) return null;
        let rs = render_state_map.get(cube);
        if (!rs || rs.mesh !== cube.mesh) {
            rs = {
                mesh: cube.mesh,
                material: cube.mesh.material,
                visible: cube.mesh.visible,
                parent: cube.mesh.parent || null,
                index: cube.mesh.parent ? cube.mesh.parent.children.indexOf(cube.mesh) : -1,
                hide_mode,
                raycast: cube.mesh.raycast,
                geometry: cube.mesh.geometry,
                drawRange: cube.mesh.geometry && cube.mesh.geometry.drawRange ? {
                    start: cube.mesh.geometry.drawRange.start,
                    count: cube.mesh.geometry.drawRange.count
                } : null
            };
            render_state_map.set(cube, rs);
        }
        return rs;
    }

    function getEmptyGeometry() {
        const THREE = getTHREE();
        if (!THREE) return null;
        if (!empty_geometry) {
            empty_geometry = new THREE.BufferGeometry();
            empty_geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
            empty_geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0], 3));
            empty_geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0], 2));
            empty_geometry.setDrawRange(0, 0);
            empty_geometry.computeBoundingSphere();
            empty_geometry.userData = empty_geometry.userData || {};
            empty_geometry.userData.mcmo_empty = true;
        }
        return empty_geometry;
    }

    function protectDetachedMesh(mesh) {
        if (!mesh) return;
        mesh.visible = false;
        mesh.raycast = function() {};
        mesh.userData.mcmo_original_cube_detached = true;
        mesh.userData.ignore_raycast = true;
        mesh.userData.no_raycast = true;
    }

    function forceDetachCube(cube) {
        if (!cube || !cube.mesh) return false;
        const rs = ensureRenderState(cube, 'detach');
        if (!rs) return false;
        protectDetachedMesh(cube.mesh);
        if (cube.mesh.parent) {
            rs.parent = cube.mesh.parent;
            rs.index = rs.parent.children.indexOf(cube.mesh);
            rs.parent.remove(cube.mesh);
            return true;
        }
        return false;
    }

    const DETACH_GUARD_IDLE_DELAY = 5000;
    const DETACH_GUARD_BUSY_DELAY = 1800;

    function shouldUseDetachGuard() {
        return !!(state.enabled
            && state.hidden_cubes
            && state.hidden_cubes.size
            && (state.settings.hide_mode === 'detach' || (state.settings.hide_mode === 'empty_geometry' && state.settings.detach_empty_geometry_meshes)));
    }

    function shouldDeferDetachGuard() {
        if (navigation_drag_active || edit_transform_active || native_edit_transform_active || fast_move_active) return true;
        if (state.edit_mode) return true;
        if (mcmo_native_precision_bypass_active) return true;
        if (typeof isNativePrecisionToolSelected === 'function' && isNativePrecisionToolSelected()) return true;
        return false;
    }

    function scheduleDetachGuard(delay) {
        stopDetachGuard();
        if (!shouldUseDetachGuard()) return;
        detach_guard_timer = setTimeout(() => {
            detach_guard_timer = null;
            enforceDetachCubes(false);
        }, normalizeDelay(delay == null ? DETACH_GUARD_IDLE_DELAY : delay));
    }

    function enforceDetachCubes(force) {
        if (!shouldUseDetachGuard()) {
            stopDetachGuard();
            return;
        }
        if (!force && shouldDeferDetachGuard()) {
            scheduleDetachGuard(DETACH_GUARD_BUSY_DELAY);
            return;
        }
        let detached = 0;
        state.hidden_cubes.forEach(cube => {
            if (cube && cube.mesh && cube.mesh.parent) {
                if (forceDetachCube(cube)) detached++;
            }
        });
        if (detached) log('detach guard removed reattached cube meshes:', detached);
        scheduleDetachGuard(DETACH_GUARD_IDLE_DELAY);
    }

    function startDetachGuard(delay) {
        scheduleDetachGuard(delay == null ? DETACH_GUARD_BUSY_DELAY : delay);
    }

    function stopDetachGuard() {
        detach_guard_timer = cancelTimer(detach_guard_timer);
    }

    function installCubeHighlightPatch() {
        if (!state.settings.patch_cube_highlight || cube_highlight_patch) return;
        if (typeof Cube === 'undefined' || !Cube.prototype) return;
        const proto = Cube.prototype;
        const original = proto.updateHighlight;
        if (typeof original !== 'function') return;
        proto.updateHighlight = function() {
            try {
                if (state.enabled && state.settings.aggressive_suppress_cube_highlights) {
                    return;
                }
                if (state.enabled && isSmoothEditOperationMode() && suppress_update_selection_highlights) {
                    return;
                }
                if (state.enabled && state.hidden_cubes && state.hidden_cubes.has(this)) {
                    return;
                }
                if (this && this.mesh && this.mesh.userData && (this.mesh.userData.mcmo_original_cube_detached || this.mesh.userData.no_raycast || this.mesh.userData.ignore_raycast)) {
                    return;
                }
            } catch (e) {}
            return original.apply(this, arguments);
        };
        cube_highlight_patch = { proto, original, preview_items: [] };

        // 选中元素后拖动视角仍会触发 Preview.updateCubeHighlights → raycast → updateHighlight 链路。
        // 只在导航拖动期间跳过它；普通 hover / Ctrl 多选仍需要原生高亮/命中状态参与选择，不要全局禁用。
        safe(() => {
            if (typeof Preview === 'undefined' || !Preview.prototype || typeof Preview.prototype.updateCubeHighlights !== 'function') return;
            const previewProto = Preview.prototype;
            const previewOriginal = previewProto.updateCubeHighlights;
            previewProto.updateCubeHighlights = function() {
                if (state.enabled && state.settings.aggressive_suppress_cube_highlights) {
                    return;
                }
                if (state.enabled && isSmoothEditOperationMode() && suppress_update_selection_highlights) {
                    return;
                }
                if (state.enabled && state.settings.suppress_cube_highlights_when_optimized && (navigation_drag_active || navigation_pointer_down)) {
                    return;
                }
                return previewOriginal.apply(this, arguments);
            };
            cube_highlight_patch.preview_items.push({ obj: previewProto, key: 'updateCubeHighlights', original: previewOriginal });
        });
        log('Cube.updateHighlight patch installed');
    }

    function uninstallCubeHighlightPatch() {
        if (!cube_highlight_patch) return;
        cube_highlight_patch.proto.updateHighlight = cube_highlight_patch.original;
        if (Array.isArray(cube_highlight_patch.preview_items)) {
            cube_highlight_patch.preview_items.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        }
        cube_highlight_patch = null;
    }

    function installPaintModePerfPatch() {
        if (paint_mode_perf_patch) return;
        const highlightOriginal = (typeof window !== 'undefined' && typeof window.updateCubeHighlights === 'function')
            ? window.updateCubeHighlights
            : null;
        const previewProto = (typeof Preview !== 'undefined' && Preview.prototype) ? Preview.prototype : null;
        const mousemoveOriginal = previewProto && typeof previewProto.mousemove === 'function'
            ? previewProto.mousemove
            : null;
        const cleanups = [];
        const annotationItems = [];
        const orbitItems = [];
        const controlsItems = [];
        const deferredAnnotations = new Set();
        const deferredOrbitUpdates = new Set();
        const deferredControls = new Set();

        const flushPaintModeNavigationDeferredWork = function() {
            deferredControls.forEach(item => safe(() => item.original.apply(item.controls, [])));
            deferredControls.clear();
            deferredAnnotations.forEach(item => safe(() => item.original.apply(item.preview, [])));
            deferredAnnotations.clear();
            deferredOrbitUpdates.forEach(item => safe(() => item.original.apply(item.gizmo, [])));
            deferredOrbitUpdates.clear();
        };
        const setPaintModeNavigationActive = function(active) {
            if (!paint_mode_perf_patch) return;
            if (paint_mode_perf_patch.navigationActive === active) return;
            paint_mode_perf_patch.navigationActive = active;
            if (!active) flushPaintModeNavigationDeferredWork();
        };
        const shouldDeferPaintModeNavigationWork = function() {
            return !!(paint_mode_perf_patch && paint_mode_perf_patch.navigationActive && shouldUsePaintModePerfPatch() && !isPaintStrokeActive());
        };

        if (highlightOriginal) {
            safe(() => highlightOriginal.call(window, null, true));
            window.updateCubeHighlights = function() {
                if (shouldUsePaintModePerfPatch()) return;
                return highlightOriginal.apply(this, arguments);
            };
        }

        if (previewProto && mousemoveOriginal) {
            previewProto.mousemove = function(event) {
                if (event) last_pointer_event = event;
                if (shouldUsePaintModePerfPatch() && !isPaintStrokeActive()) {
                    const type = String(event && event.type || '');
                    if ((type === 'mousemove' || type === 'pointermove') && Number(event.buttons || 0) !== 0) {
                        safe(() => {
                            if (typeof Canvas !== 'undefined' && Canvas && Canvas.brush_outline && Canvas.brush_outline.parent) {
                                Canvas.brush_outline.parent.remove(Canvas.brush_outline);
                            }
                        });
                        clearBlockbenchHoverState();
                        return;
                    }
                }
                if (shouldUsePaintModePerfPatch() && isPaintModeIdleHoverEvent(event)) {
                    const type = String(event.type || '');
                    if (type === 'mousemove' || type === 'pointermove' || type === 'mouseover' || type === 'pointerover') {
                        safe(() => {
                            if (typeof Canvas !== 'undefined' && Canvas && Canvas.brush_outline && Canvas.brush_outline.parent) {
                                Canvas.brush_outline.parent.remove(Canvas.brush_outline);
                            }
                        });
                        clearBlockbenchHoverState();
                        return;
                    }
                }
                return mousemoveOriginal.apply(this, arguments);
            };
        }

        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.all) {
                Preview.all.forEach(preview => {
                    if (!preview) return;
                    if (typeof preview.updateAnnotations === 'function') {
                        const item = { preview, original: preview.updateAnnotations };
                        preview.updateAnnotations = function() {
                            if (shouldDeferPaintModeNavigationWork()) {
                                deferredAnnotations.add(item);
                                return;
                            }
                            return item.original.apply(this, arguments);
                        };
                        annotationItems.push(item);
                    }
                    if (preview.orbit_gizmo && typeof preview.orbit_gizmo.update === 'function') {
                        const item = { gizmo: preview.orbit_gizmo, original: preview.orbit_gizmo.update };
                        preview.orbit_gizmo.update = function() {
                            if (shouldDeferPaintModeNavigationWork()) {
                                deferredOrbitUpdates.add(item);
                                return;
                            }
                            return item.original.apply(this, arguments);
                        };
                        orbitItems.push(item);
                    }
                    const controls = preview.controls;
                    if (controls && typeof controls.updateSceneScale === 'function') {
                        const item = { controls, original: controls.updateSceneScale };
                        controls.updateSceneScale = function() {
                            if (shouldDeferPaintModeNavigationWork()) {
                                deferredControls.add(item);
                                return;
                            }
                            return item.original.apply(this, arguments);
                        };
                        controlsItems.push(item);
                    }
                });
            }
        });

        const suppressOver = function(e) {
            if (!shouldUsePaintModePerfPatch()) return false;
            if (!state.settings.suppress_hover_pointerover) return false;
            if (!e || e.__mcmo_synthetic || e.mcmo_synthetic) return false;
            if (e.type !== 'pointerover' && e.type !== 'mouseover') return false;
            if (!isPreviewCanvasEvent(e)) return false;
            stopEvent(e);
            return true;
        };

        const handlePaintModeNavigationEvent = function(e) {
            if (!paint_mode_perf_patch) return;
            const type = String(e && e.type || '');
            if (type !== 'blur' && e) last_pointer_event = e;
            if (!shouldUsePaintModePerfPatch()) {
                setPaintModeNavigationActive(false);
                return;
            }
            if (type === 'blur' || type === 'pointerup' || type === 'mouseup' || type === 'touchend' || type === 'touchcancel') {
                setPaintModeNavigationActive(false);
                return;
            }
            if (!e || !isPreviewCanvasEvent(e)) return;
            if (isPaintStrokeActive()) {
                setPaintModeNavigationActive(false);
                return;
            }
            if ((type === 'pointermove' || type === 'mousemove') && Number(e.buttons || 0) !== 0) {
                setPaintModeNavigationActive(true);
                if (!e.__mcmo_synthetic && !e.mcmo_synthetic && state.settings.synthetic_drag_move) {
                    scheduleSyntheticDragMove(e, state.settings.drag_mousemove_interval);
                    stopEvent(e);
                }
                return;
            }
            if ((type === 'pointermove' || type === 'mousemove') && Number(e.buttons || 0) === 0) {
                setPaintModeNavigationActive(false);
            }
        };

        if (typeof document !== 'undefined') {
            ['pointerover', 'mouseover'].forEach(type => {
                document.addEventListener(type, suppressOver, { capture: true, passive: false });
                cleanups.push(() => document.removeEventListener(type, suppressOver, { capture: true, passive: false }));
            });
            ['pointermove', 'mousemove', 'pointerup', 'mouseup', 'touchend', 'touchcancel'].forEach(type => {
                document.addEventListener(type, handlePaintModeNavigationEvent, { capture: true, passive: false });
                cleanups.push(() => document.removeEventListener(type, handlePaintModeNavigationEvent, { capture: true, passive: false }));
            });
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('blur', handlePaintModeNavigationEvent, true);
            cleanups.push(() => window.removeEventListener('blur', handlePaintModeNavigationEvent, true));
        }

        disposeLightweightHoverHighlight();
        paint_mode_perf_patch = {
            highlightOriginal,
            cleanups,
            previewProto,
            mousemoveOriginal,
            annotationItems,
            orbitItems,
            controlsItems,
            navigationActive: false
        };
    }

    function uninstallPaintModePerfPatch() {
        if (!paint_mode_perf_patch) return;
        paint_mode_perf_patch.cleanups.forEach(fn => safe(fn));
        paint_mode_perf_patch.annotationItems.forEach(item => safe(() => { item.preview.updateAnnotations = item.original; }));
        paint_mode_perf_patch.orbitItems.forEach(item => safe(() => { item.gizmo.update = item.original; }));
        paint_mode_perf_patch.controlsItems.forEach(item => safe(() => { item.controls.updateSceneScale = item.original; }));
        safe(() => {
            if (paint_mode_perf_patch.previewProto && paint_mode_perf_patch.mousemoveOriginal) {
                paint_mode_perf_patch.previewProto.mousemove = paint_mode_perf_patch.mousemoveOriginal;
            }
        });
        safe(() => {
            if (typeof window !== 'undefined' && paint_mode_perf_patch.highlightOriginal) {
                window.updateCubeHighlights = paint_mode_perf_patch.highlightOriginal;
                paint_mode_perf_patch.highlightOriginal.call(window, null, true);
            }
        });
        disposeLightweightHoverHighlight();
        paint_mode_perf_patch = null;
    }

    function clearBlockbenchHoverState() {
        if (!state.settings.force_clear_hover_on_navigation) return;
        safe(() => {
            if (typeof Canvas !== 'undefined') {
                Canvas.hovered = undefined;
                Canvas.hovered_element = undefined;
                Canvas.hovered_face = undefined;
                Canvas.outline = undefined;
            }
            if (typeof Project !== 'undefined') {
                Project.hovered = undefined;
            }
        });
    }

    function installHighlightErrorSuppressor() {
        if (!state.settings.suppress_highlight_errors || typeof window === 'undefined') return;
        if (window.__mcmo_highlight_error_suppressor) return;
        const handler = function(event) {
            const msg = String(event && event.message || '');
            const stack = String(event && event.error && event.error.stack || '');
            if (msg.includes("Cannot read properties of undefined (reading 'array')") && stack.includes('updateHighlight')) {
                stopEvent(event);
                return true;
            }
        };
        window.addEventListener('error', handler, true);
        window.__mcmo_highlight_error_suppressor = handler;
    }

    function uninstallHighlightErrorSuppressor() {
        if (typeof window === 'undefined') return;
        const handler = window.__mcmo_highlight_error_suppressor;
        if (handler) {
            window.removeEventListener('error', handler, true);
            delete window.__mcmo_highlight_error_suppressor;
        }
    }

    function installRaycasterPatch() {
        if (!state.settings.patch_raycaster_skip_hidden || raycaster_patch) return;
        const THREE = getTHREE();
        if (!THREE || !THREE.Raycaster || !THREE.Raycaster.prototype) return;
        const proto = THREE.Raycaster.prototype;
        const originalIntersectObject = proto.intersectObject;
        const originalIntersectObjects = proto.intersectObjects;
        proto.intersectObject = function(object, recursive, intersects) {
            if (state.enabled && state.settings.aggressive_suppress_cube_highlights && !isNativePrecisionToolSelected() && !isPrecisionRaycastToolActive()) {
                return intersects || [];
            }
            if (object && object.userData && (object.userData.mcmo_non_interactive || object.userData.mcmo_original_cube_detached || object.userData.ignore_raycast || object.userData.no_raycast)) {
                return intersects || [];
            }
            return originalIntersectObject.call(this, object, recursive, intersects);
        };
        proto.intersectObjects = function(objects, recursive, intersects) {
            if (state.enabled && state.settings.aggressive_suppress_cube_highlights && !isNativePrecisionToolSelected() && !isPrecisionRaycastToolActive()) {
                return intersects || [];
            }
            if (Array.isArray(objects)) {
                objects = objects.filter(o => !(o && o.userData && (o.userData.mcmo_non_interactive || o.userData.mcmo_original_cube_detached || o.userData.ignore_raycast || o.userData.no_raycast)));
            }
            return originalIntersectObjects.call(this, objects, recursive, intersects);
        };
        raycaster_patch = { proto, originalIntersectObject, originalIntersectObjects };
        log('Raycaster patch installed');
    }

    function uninstallRaycasterPatch() {
        if (!raycaster_patch) return;
        raycaster_patch.proto.intersectObject = raycaster_patch.originalIntersectObject;
        raycaster_patch.proto.intersectObjects = raycaster_patch.originalIntersectObjects;
        raycaster_patch = null;
    }
