// GENERATED FILE - DO NOT EDIT DIRECTLY.
// Edit files in mcmo_src/ and run: node mcmo_build.mjs

// ---- 00_header.js ----
(function() {
    'use strict';

    /**
     * Multi Cube Mesh Optimizer v1.3.0
     *
     * 本版本重点：
     * 1. 固化大模型查看态代理渲染：Cube 合并、内部面剔除、原生 mesh 脱离场景树
     * 2. 整理正式版设置项：常用配置优先，诊断与实验项收拢到高级区域
     * 3. 加强编辑、撤销重做、可见性切换和 Blockbench 4.12 工具切换同步
     * 4. 保留 UV 面板性能模式，并允许用户一键恢复原生 UV 面板
     */

    const PLUGIN_ID = 'multi_cube_mesh_optimizer';
    const VERSION = '1.3.0';

    let actions = [];
    let listeners = [];
    let update_timer = null;
    let detach_guard_timer = null;
    let empty_geometry = null;
    let raycaster_patch = null;
    let animation_raycast_patch = null;
    let animation_navigation_pointer_down = false;
    let animation_navigation_pointer_down_x = 0;
    let animation_navigation_pointer_down_y = 0;
    let animation_navigation_pointer_down_button = -1;
    let animation_navigation_active = false;
    let animation_proxy_mode_timer = null;
    let animation_sync_patch = null;
    let animation_sync_raf = null;
    let animation_onion_skin_depth = 0;
    let animation_onion_skin_mesh_stash = null;
    let animation_onion_skin_selection_stash = null;
    let precision_tool_raycast_patch = null;
    let native_precision_navigation_raycast_patch = null;
    let cube_highlight_patch = null;
    let paint_mode_perf_patch = null;
    let paint_mode_raycast_patch = null;
    let canvas_hover_patch = null;
    let navigation_lod_timer = null;
    let navigation_lod_active = false;
    let navigation_blank_active = false;
    let navigation_pointer_down = false;
    let navigation_pointer_down_x = 0;
    let navigation_pointer_down_y = 0;
    let navigation_pointer_down_button = -1;
    let navigation_drag_active = false;
    let navigation_drag_end_time = 0;
    let navigation_post_drag_skip_until = 0;
    let navigation_click_suppress_until = 0;
    let navigation_active_preview = null;
    let navigation_perf_patch = null;
    let navigation_deferred_scene_scale_controls = null;
    let deferred_view_update_raf = null;
    let deferred_outliner_update_timer = null;
    let navigation_pixel_ratio_restore = [];
    let navigation_hidden_helpers = [];
    let navigation_hidden_dom_overlays = [];
    let navigation_hidden_panels = [];
    let navigation_hidden_outliner_nodes = [];
    let navigation_outliner_node_masks = [];
    let navigation_outliner_nodes_hidden = false;
    let navigation_outliner_nodes_restore_timer = null;
    let outliner_containment_style = null;
    let edit_drag_outliner_freeze_items = [];
    let edit_drag_outliner_freeze_masks = [];
    let edit_drag_outliner_frozen = false;
    let navigation_hidden_edit_cubes = [];
    let suppress_hover_mousemove_active = false;
    let navigation_selection_stash = null;
    let cached_preview_canvases = null;
    let cached_preview_canvas_set = null;
    let cached_preview_canvases_time = 0;
    let last_allowed_drag_move_time = 0;
    let drag_synthetic_timer = null;
    let drag_synthetic_raf = null;
    let drag_autofit_raf = null;
    let drag_autofit_interval = 40;
    let drag_autofit_candidate_index = 0;
    let drag_autofit_window_start = 0;
    let drag_autofit_frames = 0;
    let drag_autofit_dispatches = 0;
    let drag_autofit_best = null;
    let drag_autofit_samples = [];
    let drag_autofit_tested = false;
    let drag_match_last_frame = 0;
    let drag_match_frame_ema = 16.7;
    let drag_match_stable_count = 0;
    let drag_synthetic_last_event = null;
    let drag_synthetic_frame_skip = false;
    let async_pick_index = null;
    let async_pick_build_token = 0;
    let async_pick_active_build_token = 0;
    let async_pick_timer = null;
    let async_pick_rebuild_scheduled = false;
    let async_pick_rebuild_pending = false;
    let last_pointer_event = null;
    let last_async_pick = null;
    let dom_event_cleanups = [];
    let navigation_event_cleanups = [];
    let edit_event_cleanups = [];
    let async_pick_cleanups = [];
    let async_pick_click_handler_installed = false;
    let edit_drag_throttle_active = false;
    let edit_transform_active = false;
    let native_edit_transform_active = false;
    let native_edit_transform_moved = false;
    let native_edit_transform_down_x = 0;
    let native_edit_transform_down_y = 0;
    let edit_update_defer_patch = null;
    let smooth_edit_ui_patch = null;
    let smooth_edit_ui_flush_timer = null;
    let smooth_uv_suppress_until = 0;
    let mcmo_uv_panel_hover_active = false;
    let smooth_uv_hidden_nodes = [];
    let uv_selection_context_patch = null;
    let smooth_update_selection_patch = null;
    let smooth_tick_updates_patch = null;
    let deferred_update_selection_timer = null;
    let deferred_update_selection_options = null;
    let suppress_update_selection_highlights = false;
    let smooth_interface_patch = null;
    let cursor_tooltip_patch = null;
    let tool_tooltip_layout_patch = null;
    let static_outliner_patch = null;
    let static_outliner_dirty = false;
    let static_outliner_hover = false;
    let static_outliner_force_until = 0;
    let uv_all_elements_limit_patch = null;
    let uv_panel_limited_cache_key = '';
    let uv_panel_limited_cache = [];
    let uv_panel_static_canvas = null;
    let uv_panel_static_style = null;
    let uv_panel_static_draw_timer = null;
    let uv_panel_static_draw_force = false;
    let uv_panel_static_index_dirty = true;
    let uv_panel_static_index = [];
    let uv_panel_static_index_key = '';
    let uv_panel_static_index_version = 0;
    let uv_panel_static_last_draw_key = '';
    let uv_panel_static_reinstall_timer = null;
    let uv_panel_static_frame = null;
    let uv_panel_static_layout_timer = null;
    let uv_panel_static_layout_force = false;
    let uv_panel_static_layout_force_vue = false;
    let deferred_interface_timer = null;
    let deferred_interface_flags = null;
    let transform_gizmo_hover_patch = null;
    let transform_gizmo_drag_hover_mute_active = false;
    let transform_gizmo_drag_hover_mute_cleanups = [];
    let transform_gizmo_rect_cache_patch = null;
    let transform_gizmo_rect_cache = null;
    let transform_gizmo_area_select_guard_patch = null;
    let model_scaler_action_patch = null;
    let transform_gizmo_hover_suppress_until = 0;
    let navigation_left_model_down = false;
    let pending_edit_sync_timer = null;
    let pending_edit_sync_cubes = new Set();
    let pending_edit_sync_keep_pick_index = false;
    let last_edit_finalize_signature = '';
    let last_edit_finalize_time = 0;
    let stale_restored_cleanup_timer = null;
    let stale_restored_cleanup_last_time = 0;
    let async_pick_busy = false;
    let async_pick_last_time = 0;
    let async_pick_pending_selection = null;
    let async_pick_last_multiselect_signature = '';
    let async_pick_last_multiselect_time = 0;
    let async_pick_multiselect_down = null;
    let mcmo_hover_highlight = null;
    let mcmo_hover_highlight_cube = null;
    let mcmo_hover_highlight_raf = null;
    let mcmo_hover_highlight_sync_time = 0;
    let mcmo_hover_highlight_refresh_timer = null;
    let mcmo_hover_highlight_frame_skip = false;
    let mcmo_pivot_hover_active = false;
    let mcmo_vertex_snap_points = null;
    let mcmo_vertex_snap_entries = [];
    let mcmo_vertex_snap_build_key = '';
    let mcmo_last_precision_tool_active = false;
    let mcmo_last_precision_tool_id = '';
    let mcmo_vertex_snap_hover_index = -1;
    let mcmo_precision_tool_last_move_time = 0;
    let mcmo_native_precision_prepare_time = 0;
    let mcmo_native_precision_prepare_cube = null;
    let mcmo_native_precision_bypass_active = false;
    let mcmo_native_precision_was_optimized = false;
    let paint_mode_native_bypass_active = false;
    let paint_mode_native_grid_active = false;
    let display_mode_native_bypass_active = false;
    let display_mode_was_optimized = false;
    let mcmo_last_native_precision_tool_id = '';
    let mcmo_native_precision_reoptimizing = false;
    let mcmo_native_precision_exit_timer = null;
    let mcmo_native_precision_navigation_active = false;
    let mcmo_native_precision_navigation_hidden = [];
    let mcmo_native_precision_navigation_pointer = false;
    let mcmo_native_precision_navigation_button = -1;
    let mcmo_native_precision_navigation_x = 0;
    let mcmo_native_precision_navigation_y = 0;
    let mcmo_native_precision_navigation_last_event = 0;
    let mcmo_native_precision_navigation_click_suppress_until = 0;
    let mcmo_native_precision_navigation_last_buttons = 0;
    let mcmo_native_precision_navigation_wheel_timer = null;
    let mcmo_native_precision_runtime_suspended = false;
    let mcmo_native_precision_navigation_cleanups = [];
    let mcmo_native_precision_controls_cleanups = [];
    let mcmo_native_precision_camera_signature = '';
    let mcmo_native_precision_camera_change_time = 0;
    let mcmo_native_precision_camera_values = null;
    let mcmo_native_precision_runtime_dirty = false;
    let mcmo_native_precision_selection_refreshing = false;
    let mcmo_skip_next_finished_edit_chunk_sync = false;
    let mcmo_vertex_snap_dirty_cubes = new Set();
    let mcmo_tool_select_patch = null;
    let mcmo_cube_collection_signature = '';
    let mcmo_cube_collection_scan_time = 0;
    let mcmo_cube_collection_sync_timer = null;
    let mcmo_view_mode_patch = null;
    let mcmo_last_view_mode = '';
    let mcmo_visibility_sync_cubes = new Set();
    let mcmo_visibility_sync_force_full = false;
    let mcmo_visibility_sync_timer = null;
    let mcmo_visibility_cache = new WeakMap();
    let mcmo_visibility_cache_ready = false;
    let mcmo_visibility_scan_time = 0;
    let mcmo_floating_widget = null;
    let mcmo_floating_widget_resize_handler = null;
    let mcmo_panel_toggle_nodes = [];
    let mcmo_progress_timer = null;
    let mcmo_progress_raf = null;
    let mcmo_progress_pending = null;
    let mcmo_optimize_run_token = 0;
    let mcmo_optimizing = false;
    let mcmo_project_optimized = new Map();
    let mcmo_project_runtimes = new Map();
    let mcmo_active_project_key = '';
    let mcmo_closing_project_keys = new Set();
    let mcmo_select_project_timer = null;
    let mcmo_pick_index_rebuilding = false;
    let mcmo_undo_render_cache_by_save = new WeakMap();
    let mcmo_undo_render_cache_entries = [];
    let mcmo_undo_render_cache_bytes = 0;
    let mcmo_pending_undo_render_post_save = null;
    let mcmo_pending_undo_render_post_aspects = null;
    let mcmo_pending_undo_render_post_time = 0;
    let mcmo_edit_value_text = '';
    let mcmo_edit_value_until = 0;
    let mcmo_edit_value_raf = null;
    let mcmo_edit_value_sprite = null;
    let mcmo_edit_value_canvas = null;
    let mcmo_edit_value_texture = null;
    let mcmo_edit_value_material = null;
    let mcmo_edit_value_last_text = '';
    let hover_recovery_until = 0;
    let hover_rebuild_pending_until = 0;
    let last_hover_pick = {
        cube: null,
        x: 0,
        y: 0,
        time: 0
    };
    let last_async_pick_index = null;
    let async_pick_index_history = [];
    let last_async_pick_index_clear_timer = null;
    let undo_redo_suppress_until = 0;
    let async_pick_suppress_until = 0;
    let native_transform_click_suppress_until = 0;
    let native_transform_async_pick_suppress_active = false;
    let direct_pick_selection_suppress_until = 0;
    let mcmo_uv_selection_context_until = 0;
    let edit_drag_temp_hidden_cubes = new Set();
    let fast_move_active = false;
    let fast_move_start = null;
    let fast_move_items = [];
    let fast_move_proxies = [];
    let fast_move_last_delta = null;
    let fast_move_axis = null;
    let fast_move_screen_axis = null;
    let fast_transform_mode = 'move';
    let fast_transform_axis_raw = null;
    let fast_transform_last_value = 0;
    let fast_move_proxy_geometry = null;
    let fast_move_proxy_material = null;
    let fast_move_proxy_edge_geometry = null;
    let fast_move_proxy_edge_material = null;
    let fast_move_doc_cleanups = [];
    let native_transform_follow_cleanups = [];
    let fast_move_update_raf = null;
    let edit_drag_pivot_update_raf = null;
    let fast_move_last_event = null;
    let fast_move_last_update_time = 0;
    let fast_move_update_cost_ema = 2;
    let fast_move_auto_interval = 16;
    let fast_move_auto_last_frame = 0;
    const FAST_MOVE_PROXY_DETAIL_LIMIT = 128;
    // 选中预览优先保留完整外观。不要轻易退化成 Box；大多数编辑只选少量 Cube，
    // 即使一次选中几十/几百个，构建一个临时合并 Mesh 通常也比显示大量真实 Cube 更稳。
    const SELECTION_PREVIEW_LIMIT = 512;
    let selection_preview_mesh = null;
    let selection_preview_cubes = new Set();
    let mcmo_animation_selection_helper = null;
    let mcmo_animation_selection_target = null;
    let mcmo_animation_selection_signature = '';
    let mcmo_restored_cubes = new Set();
    let mcmo_selection_restore_active = false;
    let mcmo_last_selection_highlight_cubes = new Set();

    // Cube -> RenderState
    // RenderState: { mesh, material, visible, parent, index, hide_mode }
    const render_state_map = new WeakMap();

    const state = {
        enabled: false,
        chunks: new Map(),
        optimized_meshes: [],
        hidden_cubes: new Set(),
        last_build_time: 0,
        last_cube_count: 0,
        last_chunk_count: 0,
        edit_mode: false,
        restored_chunks: new Set(),
        settings: {
            hide_mode: 'empty_geometry', // 浏览性能优先：查看态默认清空原生几何；进入 edit_mode 后恢复真实 Cube 交给原生编辑
            chunk_mode: 'root',  // root | group；移动视角优先 root 减少 draw call，编辑阶段可切回 group
            build_mode: 'culled_faces', // simple | culled_faces，默认启用内部面剔除；可在设置或工具菜单切回 simple
            mask_restored_proxy_cubes: true, // 恢复原生 Cube 编辑时，仅在代理 BufferGeometry 中临时隐藏同一个 Cube，避免重叠渲染和同步重建
            animation_proxy_enabled: true,
            floating_controls_enabled: true,
            include_hidden_cubes: false,
            auto_rebuild_after_edit: false, // 大模型全量重建很容易造成交互卡死，默认改为手动重建
            rebuild_debounce: 500,
            edit_operation_mode: 'smooth', // smooth | compatible；流畅模式延后编辑后重建/UV 面板刷新，兼容模式保留同步原生行为
            defer_chunk_sync_after_edit_ms: 120,
            defer_pick_index_after_edit_ms: 300,
            defer_update_selection_after_pick_ms: 140,
            defer_interface_updates_during_smooth_edit_ms: 180,
            suppress_transform_gizmo_hover_selection: true,
            suspend_uv_panel_during_smooth_edit: false,
            freeze_uv_panel_selection_threshold: 5,
            uv_panel_selected_cube_limit: 5,
            precision_tool_raycast_optimization: true,
            frustum_culled: true,
            disable_proxy_raycast: true, // 鼠标在模型上晃动卡顿通常来自 merged mesh 的三角形 raycast，默认禁用代理 Mesh 拾取
            prewarm_after_optimize: false, // 测试后确认主要瓶颈不是首次 GPU 编译，默认关闭
            prewarm_frames: 1,
            defer_selection_ui_after_pick_ms: 120,
            defer_uv_panel_after_pick: true,
            navigation_lod: false, // 默认保留模型正常显示，优先通过冻结/隐藏 UI 层减轻导航分层成本
            navigation_blank: false, // 清理为隐藏调试能力，默认关闭
            navigation_lod_restore_delay: 180,
            defer_scene_scale_during_navigation: true, // 仅查看态生效：导航时合并 updateSceneScale，减少 helper/层树更新
            navigation_render_selected_only: true, // 仅查看态生效：导航时只渲染当前 Preview，减少合成负担
            hide_selection_helpers_during_navigation: true,
            hide_selected_cubes_during_navigation: true, // 导航时临时隐藏有合并代理覆盖的选中真实 Cube，松手恢复
            hide_restored_cubes_during_navigation: false,
            hide_orbit_gizmo_during_navigation: true,
            hide_preview_overlays_during_navigation: true,
            hide_outliner_during_navigation: true,
            hide_outliner_nodes_during_navigation: true,
            static_outliner_when_inactive: false,
            uv_panel_enabled_when_optimized: false,
            outliner_nodes_restore_delay_ms: 0,
            suspend_annotation_updates_during_navigation: true,
            suspend_orbit_gizmo_updates_during_navigation: true,
            navigation_reduce_pixel_ratio: false, // 默认不降低分辨率，避免旋转时模型变糊
            navigation_pixel_ratio_scale: 0.5,
            patch_raycaster_skip_hidden: true, // 仅在查看代理路径启用，减少隐藏原生 cube 的拾取成本
            suppress_highlight_errors: true,
            patch_cube_highlight: true,
            aggressive_suppress_cube_highlights: false,
            force_clear_hover_on_navigation: true,
            suppress_hover_mousemove: true,
            suppress_hover_pointermove: true,
            suppress_hover_pointerover: true,
            suppress_cube_highlights_when_optimized: true,
            throttle_drag_mousemove: true,
            drag_mousemove_interval: -6, // -6=绑定 Blockbench render_frame，每帧最多合成一次；>0=固定ms，0=不节流
            drag_match_multiplier: 1.35, // 间隔 = 当前帧周期 * 系数。1.2-1.6 之间调节手感/负载
            drag_match_min_interval: 16, // 自动匹配下限，避免过密事件
            drag_match_max_interval: 40, // 自动匹配上限，避免 50/66ms 这种明显不跟手间隔
            drag_match_step: 4, // 输出间隔量化步长(ms)，减少抖动
            drag_match_stable_frames: 10, // 连续多少帧后更新一次匹配值
            synthetic_drag_move: true,
            suppress_hover_mousemove_when_lod: false,
            detach_empty_geometry_meshes: true,
            edit_restore_depth: 0, // 0=当前组，1=父组，2=再向上一层
            auto_restore_group_on_select: true, // 选中隐藏 Cube 时只最小恢复选中 Cube；完整恢复组请用菜单命令
            auto_rebuild_restored_group_after_edit: false,
            auto_return_view_after_edit: false,
            async_pick_enabled: true,
            show_selection_prompt: false,
            async_pick_interval: 40,
            nearest_restore_enabled: true,
            edit_minimal_restore_on_pick: true, // 性能优先：点击编辑默认只恢复目标 Cube；需要邻近编辑时可关闭
            nearest_restore_count: 24,
            nearest_restore_max_scan: 96,
            pick_throttle_ms: 40,
            restore_previous_on_new_pick: true,
            auto_collapse_stale_restored_cubes: true,
            max_live_restored_cubes: 96,
            lightweight_hover_highlight: true,
            hover_highlight_every_two_frames: false,
            suppress_undo_redo_rebuild_ms: 700, // 撤销/重做后短时间内不做任何自动重建/恢复，避免堵塞连续 Ctrl+Z
            edit_drag_throttle: false,
            edit_drag_mousemove_interval: 40, // 编辑拖动同步间隔（ms）。建议 30-50ms
            defer_ui_updates_during_edit_drag: true, // 编辑拖动期间仅延后 Outliner/选择栏刷新，不延后 Canvas 渲染，因此拖动过程仍可见
            hide_hover_highlight_during_edit_drag: true,
            hide_unselected_restored_during_edit_drag: true, // 编辑拖动时临时隐藏未选中的已恢复 Cube，降低每帧真实 Cube 渲染/高亮成本
            suspend_async_pick_after_edit_drag_ms: 80, // 编辑拖动松手后只短暂避让同一事件尾巴，避免连续点选被吞
            hover_recovery_ms: 180, // 编辑完成/重建后短暂允许复用旧 hover 结果，避免同步重建期间完全失去反馈
            hover_reuse_move_threshold: 18, // 阻塞恢复窗口内，鼠标移动不大时复用上次 hover 的像素阈值
            hover_rebuild_grace_ms: 260, // 触发索引重建后的宽限窗口，期间允许使用旧索引/旧 hover
            pick_index_history_size: 3,
            pick_index_sync_refresh_limit: 96,
            pick_index_snapshot_selection_limit: 64,
            undo_render_cache_enabled: true,
            undo_render_cache_steps: 3,
            undo_render_cache_max_bytes: 268435456,
            undo_render_cache_max_snapshot_bytes: 134217728,
            hover_interval_busy: 40, // 宽限窗口内 hover 更新节流(ms)
            hover_sync_interval: 12, // 被拦截的 hover 事件必须同步画 box；RAF/setTimeout 在线程堵塞前不会执行
            fast_move_proxy_enabled: false, // 实验能力：仅用于研究代理变换，不属于默认编辑主路径
            fast_move_preview_interval: 20, // 快速移动代理更新间隔(ms)，简单直接限流
            fast_move_render_mode: 'selected', // 快速代理拖动中的渲染方式：selected=只渲染当前预览；all=渲染全部预览；none=不强制渲染
            fast_move_use_document_pointermove: false, // 默认不在 document 上监听 move，只监听 up/esc；可避免重复收到 canvas + document 两路 move
            fast_move_trigger: 'alt', // alt | always；alt=Alt+拖动，always=直接左键拖动预览区使用代理移动
            fast_move_axis_lock: 'auto', // auto | none | x | y | z；auto 会按鼠标拖动方向选择最接近的原生轴
            fast_move_snap: 0, // 0=自动读取 Blockbench 原生网格步长；>0=覆盖步长
            log_debug: false
        }
    };

// ---- 01_core_utils.js ----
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
        if (!['root', 'group', 'material'].includes(state.settings.chunk_mode)) state.settings.chunk_mode = 'root';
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

// ---- 02_ui_freeze.js ----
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

// ---- 03_precision_tools.js ----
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

// ---- 04_navigation.js ----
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

// ---- 05_async_pick.js ----
    function makeAsyncPickIndexItem(cube, THREE) {
        THREE = THREE || getTHREE();
        if (!THREE || !cube) return null;
        if (!state.settings.include_hidden_cubes && !isCubeEffectivelyVisible(cube)) return null;
        const mesh = cube && cube.mesh;
        const rs = render_state_map.get(cube);
        const originalGeometry = rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty) ? rs.geometry : null;
        const pickGeometry = originalGeometry || (mesh && mesh.geometry);
        if (!mesh || !pickGeometry) return null;
        return safe(() => {
            updateCubeMeshWorldMatrix(cube);
            const geo = pickGeometry;
            if (!geo.boundingBox) geo.computeBoundingBox();
            if (!geo.boundingBox) return null;
            const center = getCubeGeometricCenter(cube, mesh, geo);
            const size = new THREE.Vector3();
            geo.boundingBox.getSize(size);
            const scale = new THREE.Vector3();
            const matrixWorld = mesh.matrixWorld.clone();
            const inverseMatrixWorld = matrixWorld.clone().invert();
            mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
            const radius = Math.max(0.001, size.length() * 0.5 * Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z), 1));
            const bbox = geo.boundingBox.clone();
            safe(() => bbox.expandByScalar(0.03));
            const worldBBox = bbox.clone().applyMatrix4(matrixWorld);
            return {
                cube,
                center,
                radius,
                chunkId: getChunkId(cube),
                x: center.x,
                y: center.y,
                z: center.z,
                bbox,
                worldBBox,
                matrixWorld,
                inverseMatrixWorld
            };
        }, null);
    }

    function refreshAsyncPickIndexForCubes(cubes, options) {
        if (!state.enabled || !state.settings.async_pick_enabled) return false;
        const THREE = getTHREE();
        if (!THREE) return false;
        cubes = Array.from(new Set((cubes || []).filter(c => c && c.mesh)));
        if (!cubes.length) return false;
        if (cubes.length > getPickIndexSyncRefreshLimit()) {
            setHoverRecoveryWindow();
            if (options && options.rebuildWhenLarge) {
                scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 160, true);
            }
            return true;
        }
        const updateList = list => {
            if (!Array.isArray(list) || !list.length) return;
            const replace = new Map();
            cubes.forEach(cube => {
                const item = makeAsyncPickIndexItem(cube, THREE);
                replace.set(cube, item);
            });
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
        updateList(async_pick_index);
        updateList(last_async_pick_index);
        refreshAsyncPickIndexHistoryForCubes(cubes);
        setHoverRecoveryWindow(160);
        schedulePostBlockHoverRefresh(0);
        return true;
    }

    function buildAsyncPickIndexAsync(cubes) {
        if (!state.settings.async_pick_enabled) return;
        const THREE = getTHREE();
        if (!THREE) return;
        noteAsyncPickIndexMutating();
        if (async_pick_rebuild_scheduled) {
            async_pick_timer = cancelTimer(async_pick_timer);
            async_pick_rebuild_scheduled = false;
        }
        if (mcmo_pick_index_rebuilding) {
            async_pick_rebuild_pending = true;
            updateFloatingWidget();
            return;
        }
        mcmo_pick_index_rebuilding = true;
        updateFloatingWidget();
        const buildToken = ++async_pick_build_token;
        async_pick_active_build_token = buildToken;
        const buildProjectKey = getMCMOProjectKey();
        if (async_pick_index && async_pick_index.length) {
            rememberAsyncPickIndexSnapshot(async_pick_index);
        }
        const nextIndex = [];
        let i = 0;
        const list = (cubes || collectCubes()).slice();
        const isBuildStale = () => {
            return buildToken !== async_pick_build_token
                || buildProjectKey !== getMCMOProjectKey()
                || !state.enabled
                || !state.settings.async_pick_enabled
                || shouldUseAnimationProxyMode();
        };
        const abortAndReschedule = () => {
            const ownsBuild = async_pick_active_build_token === buildToken;
            if (!ownsBuild) {
                if (async_pick_active_build_token === 0) mcmo_pick_index_rebuilding = false;
                updateFloatingWidget();
                return;
            }
            async_pick_active_build_token = 0;
            mcmo_pick_index_rebuilding = false;
            async_pick_rebuild_pending = false;
            updateFloatingWidget();
            scheduleAsyncPickIndexRebuild(40, true);
        };
        const finishBuild = ok => {
            const ownsBuild = async_pick_active_build_token === buildToken;
            if (ownsBuild) async_pick_active_build_token = 0;
            if (ownsBuild || async_pick_active_build_token === 0) mcmo_pick_index_rebuilding = false;
            if (!ok) async_pick_rebuild_pending = false;
            updateFloatingWidget();
        };
        function step() {
            // 旧的异步构建任务可能在执行途中被 chunk 重建/重新选择路径废弃，
            // 这些路径会把 async_pick_index 置为 null 并重新 schedule 新构建。
            // 旧 idle callback 继续执行时如果不退出，会在 async_pick_index.push(...) 处报 null.push。
            if (isBuildStale()) {
                abortAndReschedule();
                return;
            }
            const navigationDelay = getNavigationWorkDeferDelay(120);
            if (navigationDelay) {
                if (typeof requestIdleCallback !== 'undefined') requestIdleCallback(step, { timeout: navigationDelay + 80 });
                else setTimeout(step, navigationDelay);
                return;
            }
            try {
                const end = Math.min(i + 128, list.length);
                for (; i < end; i++) {
                    const item = makeAsyncPickIndexItem(list[i], THREE);
                    if (item) nextIndex.push(item);
                }
                if (i < list.length) {
                    if (typeof requestIdleCallback !== 'undefined') requestIdleCallback(step, { timeout: 80 });
                    else setTimeout(step, 0);
                } else {
                    if (isBuildStale()) {
                        abortAndReschedule();
                        return;
                    }
                    async_pick_index = nextIndex;
                    finishBuild(true);
                    hover_rebuild_pending_until = 0;
                    schedulePostBlockHoverRefresh(0);
                    scheduleAsyncPickIndexHistoryClear(0);
                    log('async pick index built', async_pick_index.length);
                    if (async_pick_rebuild_pending) {
                        async_pick_rebuild_pending = false;
                        scheduleAsyncPickIndexRebuild(40, true);
                    }
                }
            } catch (err) {
                finishBuild(false);
                log('async pick index build failed', err && (err.message || err));
            }
        }
        step();
    }

    function getPickRayFromPointerEvent(event) {
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        if (!THREE || !camera || !event) return null;
        const target = event.target && event.target.getBoundingClientRect ? event.target : (getPreviewCanvases()[0] || null);
        const rect = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
        if (!rect || !rect.width || !rect.height) return null;
        const ndc = new THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
        camera.updateMatrixWorld && camera.updateMatrixWorld(true);
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, camera);
        return { ray: raycaster.ray, rect, ndc };
    }

    const _raycast_localRay = { origin: null, direction: null, applyMatrix4: null, intersectBox: null };
    const _raycast_hitTarget = null;
    let _raycast_tempVec = null;
    let _raycast_tempRay = null;

    function ensureRaycastTemps() {
        const THREE = getTHREE();
        if (!THREE) return false;
        if (!_raycast_tempVec) _raycast_tempVec = new THREE.Vector3();
        if (!_raycast_tempRay) _raycast_tempRay = new THREE.Ray();
        return true;
    }

    function rayIntersectIndexedCube(ray, item) {
        if (!ray || !item || !item.bbox || !item.inverseMatrixWorld) return null;
        if (!ensureRaycastTemps()) return null;
        const localRay = _raycast_tempRay;
        localRay.copy(ray);
        localRay.applyMatrix4(item.inverseMatrixWorld);
        const hitVec = _raycast_tempVec;
        let hit = localRay.intersectBox(item.bbox, hitVec);
        if (!hit) {
            if (item.bbox.containsPoint && item.bbox.containsPoint(localRay.origin)) {
                hit = hitVec.copy(localRay.origin);
            } else {
                return null;
            }
        }
        hit.applyMatrix4(item.matrixWorld);
        const distance = ray.origin.distanceTo(hit);
        return {
            item,
            point: hit.clone(),
            distance
        };
    }

    function computeItemScreenInfo(item, camera, rect, outCenter, outCorner) {
        const THREE = getTHREE();
        if (!THREE || !item || !item.center || !camera || !rect) return null;
        outCenter.copy(item.center).project(camera);
        if (outCenter.z < -1 || outCenter.z > 1) return null;
        const sx = (outCenter.x * 0.5 + 0.5) * rect.width;
        const sy = (-outCenter.y * 0.5 + 0.5) * rect.height;
        let screenRadius = 10;
        if (item.bbox && item.matrixWorld) {
            let maxD2 = 0;
            const min = item.bbox.min, max = item.bbox.max;
            const corners = [
                [min.x, min.y, min.z], [min.x, min.y, max.z], [min.x, max.y, min.z], [min.x, max.y, max.z],
                [max.x, min.y, min.z], [max.x, min.y, max.z], [max.x, max.y, min.z], [max.x, max.y, max.z]
            ];
            for (const c of corners) {
                outCorner.set(c[0], c[1], c[2]).applyMatrix4(item.matrixWorld).project(camera);
                if (outCorner.z < -1 || outCorner.z > 1) continue;
                const cx = (outCorner.x * 0.5 + 0.5) * rect.width;
                const cy = (-outCorner.y * 0.5 + 0.5) * rect.height;
                const dx = cx - sx, dy = cy - sy;
                maxD2 = Math.max(maxD2, dx * dx + dy * dy);
            }
            screenRadius = Math.sqrt(maxD2) || screenRadius;
        } else {
            outCorner.copy(item.center).add(new THREE.Vector3(item.radius || 1, 0, 0)).project(camera);
            const rsx = (outCorner.x * 0.5 + 0.5) * rect.width;
            screenRadius = Math.abs(rsx - sx) || screenRadius;
        }
        return { sx, sy, z: outCenter.z, screenRadius: Math.max(8, Math.min(96, screenRadius)) };
    }

    function pickCubeFromPointerEvent(event, allowScreenFallback, options) {
        allowScreenFallback = allowScreenFallback === true;
        options = options || {};
        const visualFallback = !!options.visualFallback;
        const now = nowMs();
        const recoveryActive = isHoverRecoveryActive();
        const activeIndex = async_pick_index && async_pick_index.length ? async_pick_index : null;
        const fallbackIndex = !activeIndex && (visualFallback || allowScreenFallback) && recoveryActive ? getVisualAsyncPickFallbackIndex() : null;
        if (!state.settings.async_pick_enabled || (!activeIndex && !fallbackIndex) || !event) {
            if (allowScreenFallback && recoveryActive && canReuseLastHover(event)) return last_hover_pick.cube || null;
            return null;
        }
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        if (!THREE || !camera) {
            if (allowScreenFallback && recoveryActive && canReuseLastHover(event)) return last_hover_pick.cube || null;
            return null;
        }
        const pick = getPickRayFromPointerEvent(event);
        if (!pick) {
            if (allowScreenFallback && recoveryActive && canReuseLastHover(event)) return last_hover_pick.cube || null;
            return null;
        }
        const index = activeIndex || fallbackIndex;

        let bestHit = null;
        for (const item of index) {
            if (!item || !item.cube) continue;
            const hit = rayIntersectIndexedCube(pick.ray, item);
            if (!hit) continue;
            if (!bestHit || hit.distance < bestHit.distance) bestHit = hit;
        }
        if (bestHit) {
            rememberHoverPick(bestHit.item.cube, event);
            return bestHit.item.cube;
        }
        if (!allowScreenFallback) {
            rememberHoverPick(null, event);
            return null;
        }

        const rect = pick.rect;
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        let best = null;
        let bestScore = Infinity;
        const p = new THREE.Vector3();
        const corner = new THREE.Vector3();
        for (const item of index) {
            if (!item || !item.cube) continue;
            const info = computeItemScreenInfo(item, camera, rect, p, corner);
            if (!info) continue;
            const dx = info.sx - x;
            const dy = info.sy - y;
            const d2 = dx * dx + dy * dy;
            const radius = Math.max(12, info.screenRadius * 1.15);
            if (d2 <= radius * radius) {
                const score = d2 / Math.max(1, radius * radius) + Math.max(0, info.z + 1) * 0.15;
                if (score < bestScore) {
                    bestScore = score;
                    best = item.cube;
                }
            }
        }
        if (best) {
            rememberHoverPick(best, event);
            return best;
        }
        if (allowScreenFallback && recoveryActive && canReuseLastHover(event) && now - Number(last_hover_pick.time || 0) <= Math.max(80, Number(state.settings.hover_rebuild_grace_ms) || 260)) {
            return last_hover_pick.cube || null;
        }
        rememberHoverPick(null, event);
        return null;
    }

    function getNearestCubesByIndex(centerCube, count, maxScan) {
        if (!centerCube || !async_pick_index || !async_pick_index.length) return [];
        const base = async_pick_index.find(item => item.cube === centerCube);
        if (!base) return [centerCube];
        const limit = Math.max(count || 0, Math.min(async_pick_index.length, maxScan || 96));
        const heap = [];
        function pushCandidate(item, d2) {
            if (!item || !item.cube) return;
            if (heap.length < limit) {
                heap.push({ cube: item.cube, d2 });
                heap.sort((a, b) => b.d2 - a.d2);
            } else if (d2 < heap[0].d2) {
                heap[0] = { cube: item.cube, d2 };
                heap.sort((a, b) => b.d2 - a.d2);
            }
        }
        for (const item of async_pick_index) {
            const dx = item.x - base.x;
            const dy = item.y - base.y;
            const dz = item.z - base.z;
            pushCandidate(item, dx * dx + dy * dy + dz * dz);
        }
        heap.sort((a, b) => a.d2 - b.d2);
        const out = [];
        const finalCount = Math.max(1, Number(count) || 1);
        for (const h of heap) {
            if (!out.includes(h.cube)) out.push(h.cube);
            if (out.length >= finalCount) break;
        }
        if (!out.includes(centerCube)) out.unshift(centerCube);
        return out.slice(0, finalCount);
    }

    function getCubesForDirectEdit(centerCube) {
        if (state.settings.edit_minimal_restore_on_pick) {
            return centerCube ? [centerCube] : [];
        }
        if (!state.settings.nearest_restore_enabled) {
            const group = getRestoreRootGroup(centerCube);
            return getGroupCubes(group, centerCube);
        }
        const count = Math.max(1, Number(state.settings.nearest_restore_count) || 24);
        const maxScan = Math.max(count, Number(state.settings.nearest_restore_max_scan) || 96);
        const nearest = getNearestCubesByIndex(centerCube, count, maxScan);
        // 最近恢复模式只恢复最近的真实 Cube，不展开到整组。
        // 展开整组会导致对应 Chunk 代理被隐藏，视觉上像模型大面积消失。
        const out = [];
        nearest.forEach(cube => { if (cube && !out.includes(cube)) out.push(cube); });
        if (!out.includes(centerCube)) out.unshift(centerCube);
        return out.slice(0, count);
    }

    function getDirectEditRestoreSet(centerCube, event) {
        if (!centerCube) return [];
        const restoreSet = getCubesForDirectEdit(centerCube).slice();
        const additive = hasNativeMultiSelectModifier(event);
        if (additive) {
            getSelectedCubes().forEach(cube => {
                if (cube && !restoreSet.includes(cube)) restoreSet.push(cube);
            });
        }
        return restoreSet;
    }

    function hasNativeMultiSelectModifier(event) {
        if (!event) return false;
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.ctrlOrCmd) return true;
        return !!safe(() => typeof Pressing !== 'undefined'
            && Pressing
            && Pressing.overrides
            && (Pressing.overrides.ctrl || Pressing.overrides.shift), false);
    }

    function prepareCubeForNativeMultiSelect(cube, event) {
        if (!cube) return false;
        enterEditMode(true, false);
        extendSmoothUVSuppressWindow(700);
        activateNativeShellForCubes(getDirectEditRestoreSet(cube, event), { collapsePrevious: false });
        direct_pick_selection_suppress_until = Math.max(direct_pick_selection_suppress_until || 0, nowMs() + Math.max(120, Number(state.settings.defer_selection_ui_after_pick_ms) || 120));
        return true;
    }

    function selectCubeForEditingMultiSelect(cube, event, alreadyPrepared) {
        if (!cube || !event) return false;
        const selectedBefore = getSelectedCubes().slice();
        if (!alreadyPrepared) prepareCubeForNativeMultiSelect(cube, event);
        const nativeEvent = {
            type: event.type,
            button: event.button,
            buttons: event.buttons,
            which: event.which || (Number(event.button || 0) === 0 ? 1 : event.which),
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey: !!event.ctrlKey,
            metaKey: !!event.metaKey,
            shiftKey: !!event.shiftKey,
            altKey: !!event.altKey,
            ctrlOrCmd: !!(event.ctrlOrCmd || event.ctrlKey || event.metaKey),
            target: event.target,
            currentTarget: event.currentTarget,
            __mcmo_deferred_pick: true
        };
        safe(() => {
            if (typeof cube.clickSelect === 'function') cube.clickSelect(nativeEvent, false);
            else if (typeof cube.select === 'function') cube.select(nativeEvent, false);
        });
        const selectedAfter = getSelectedCubes();
        const changed = selectedBefore.length !== selectedAfter.length
            || selectedBefore.some(c => !selectedAfter.includes(c));
        syncSelectedCubesNativeShellNow(selectedAfter);
        flushDeferredSelectionUpdateNow();
        syncNativePivotAndTransformerAfterSelection({ elements: selectedAfter });
        refreshSelectedUVPanelNow();
        scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
        setHoverRecoveryWindow();
        scheduleStaleRestoredCubeCleanup(180, 'multi_select');
        scheduleViewUpdate();
        return changed || selectedAfter.includes(cube);
    }

    function queueCubeEditingMultiSelect(cube, event) {
        if (!cube || !event) return false;
        const now = nowMs();
        const signature = [
            cube.uuid || cube.name || '',
            Math.round(Number(event.clientX || 0)),
            Math.round(Number(event.clientY || 0)),
            event.ctrlKey || event.metaKey || event.ctrlOrCmd ? 'ctrl' : '',
            event.shiftKey ? 'shift' : ''
        ].join('|');
        if (signature === async_pick_last_multiselect_signature && now - async_pick_last_multiselect_time < 120) {
            event.__mcmo_skip_area_select = true;
            return true;
        }
        async_pick_last_multiselect_signature = signature;
        async_pick_last_multiselect_time = now;
        event.__mcmo_skip_area_select = true;
        prepareCubeForNativeMultiSelect(cube, event);
        async_pick_multiselect_down = null;
        selectCubeForEditingMultiSelect(cube, event, true);
        return true;
    }

    function updatePendingMultiSelectGesture(event) {
        const req = async_pick_multiselect_down;
        if (!req || !event) return false;
        const type = String(event.type || '');
        if (type === 'pointermove' || type === 'mousemove') {
            const dx = Number(event.clientX || 0) - req.x;
            const dy = Number(event.clientY || 0) - req.y;
            if (dx * dx + dy * dy > 36) {
                req.canceled = true;
                async_pick_multiselect_down = null;
                return false;
            }
            return true;
        }
        if (type === 'pointerup' || type === 'mouseup' || type === 'click') {
            async_pick_multiselect_down = null;
            if (req.canceled) return false;
            selectCubeForEditingMultiSelect(req.cube, req.event, true);
            return true;
        }
        return false;
    }

    function activateNativeShellForCubes(cubes, options) {
        const keepRestore = (cubes || []).filter(Boolean);
        if (!keepRestore.length) return [];
        if (!options || options.collapsePrevious !== false) restorePreviouslyRestoredCubesExcept(keepRestore);
        keepRestore.forEach(restoreCube);
        return keepRestore;
    }

    function getRestoreSetForSelectedCubes(selectedCubes) {
        const restoreSet = [];
        (selectedCubes || []).forEach(cube => {
            getCubesForDirectEdit(cube).forEach(candidate => {
                if (candidate && !restoreSet.includes(candidate)) restoreSet.push(candidate);
            });
        });
        return restoreSet;
    }

    function getGroupRestoreSetForSelectedCubes(selectedCubes) {
        const restoreSet = [];
        (selectedCubes || []).forEach(cube => {
            const group = getRestoreRootGroup(cube);
            getGroupCubes(group, cube).forEach(candidate => {
                if (candidate && !restoreSet.includes(candidate)) restoreSet.push(candidate);
            });
        });
        return restoreSet;
    }

    function inferCubeFaceFromPointerEvent(cube, event) {
        if (!cube || !event) return null;
        const THREE = getTHREE();
        if (!THREE) return null;
        const pick = getPickRayFromPointerEvent(event);
        if (!pick || !pick.ray) return null;
        const index = (async_pick_index && async_pick_index.length ? async_pick_index : null);
        let item = index && index.find(it => it && it.cube === cube && it.bbox && it.inverseMatrixWorld);
        if (!item) {
            const mesh = cube.mesh;
            const rs = render_state_map.get(cube);
            const geo = (rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty)) ? rs.geometry : (mesh && mesh.geometry);
            if (!mesh || !geo) return null;
            safe(() => updateCubeMeshWorldMatrix(cube));
            if (!geo.boundingBox) safe(() => geo.computeBoundingBox());
            if (!geo.boundingBox) return null;
            const matrixWorld = mesh.matrixWorld.clone();
            item = {
                cube,
                bbox: geo.boundingBox.clone(),
                matrixWorld,
                inverseMatrixWorld: matrixWorld.clone().invert()
            };
        }
        const hit = rayIntersectIndexedCube(pick.ray, item);
        if (!hit || !hit.point || !item.bbox || !item.inverseMatrixWorld) return null;
        const local = hit.point.clone().applyMatrix4(item.inverseMatrixWorld);
        const min = item.bbox.min;
        const max = item.bbox.max;
        const distances = [
            { face: 'west',  d: Math.abs(local.x - min.x) },
            { face: 'east',  d: Math.abs(local.x - max.x) },
            { face: 'down',  d: Math.abs(local.y - min.y) },
            { face: 'up',    d: Math.abs(local.y - max.y) },
            { face: 'north', d: Math.abs(local.z - min.z) },
            { face: 'south', d: Math.abs(local.z - max.z) }
        ];
        distances.sort((a, b) => a.d - b.d);
        const face = distances[0] && distances[0].face;
        return face && cube.faces && cube.faces[face] ? face : null;
    }

    function selectCubeFaceForEditing(cube, event) {
        if (!cube || !cube.faces) return;
        const face = inferCubeFaceFromPointerEvent(cube, event) || 'north';
        if (!cube.faces[face]) return;
        safe(() => {
            if (typeof UVEditor !== 'undefined') {
                if (typeof UVEditor.getSelectedFaces === 'function') {
                    const selectedFaces = UVEditor.getSelectedFaces(cube, true);
                    if (selectedFaces) {
                        if (typeof selectedFaces.replace === 'function') selectedFaces.replace([face]);
                        else {
                            selectedFaces.length = 0;
                            selectedFaces.push(face);
                        }
                    }
                }
                UVEditor.face = face;
                refreshSelectedUVPanelNow();
            }
        });
    }

    function selectCubeForEditing(cube, event) {
        if (!cube) return false;
        const additive = !!(event && (event.ctrlKey || event.metaKey));
        const alreadySelected = additive && getSelectedCubes().includes(cube);
        const nativeEvent = event || {};
        safe(() => {
            if (typeof cube.clickSelect === 'function') {
                cube.clickSelect(nativeEvent, false);
            } else if (typeof cube.select === 'function') {
                cube.select(nativeEvent, false);
            }
        });
        let nowSelected = getSelectedCubes().includes(cube) || !!cube.selected;
        if (additive && alreadySelected && nowSelected) {
            // 代理点击路径下，原生 clickSelect 偶尔不会完成“已选 -> 取消”的 toggle。
            // 这里仅在 Ctrl/Cmd 点击已选 cube 仍保持选中时做兜底取消，尽量贴近 Blockbench 原生语义。
            safe(() => {
                if (typeof cube.unselect === 'function') cube.unselect(true);
                if (typeof Cube !== 'undefined' && Array.isArray(Cube.selected)) {
                    let i; while ((i = Cube.selected.indexOf(cube)) >= 0) Cube.selected.splice(i, 1);
                }
                if (typeof selected !== 'undefined' && Array.isArray(selected)) {
                    let i; while ((i = selected.indexOf(cube)) >= 0) selected.splice(i, 1);
                }
                if (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) {
                    let i; while ((i = Outliner.selected.indexOf(cube)) >= 0) Outliner.selected.splice(i, 1);
                }
            });
            nowSelected = false;
        }
        if (additive) {
            flushDeferredSelectionUpdateNow();
        } else {
            syncNativePivotAndTransformerAfterSelection({
                __mcmo_force_now: true,
                __mcmo_allow_highlights: true
            });
        }
        clearStaleSelectionHighlightResidue(getSelectedCubes());
        refreshSelectedUVPanelNow();
        scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
        return nowSelected;
    }

    function syncNativePivotAndTransformerAfterSelection(options) {
        safe(() => {
            if (smooth_update_selection_patch && smooth_update_selection_patch.original) {
                callOriginalUpdateSelection(Object.assign({
                    __mcmo_force_now: true,
                    __mcmo_allow_highlights: true
                }, options || {}));
            } else if (typeof updateSelection === 'function') {
                updateSelection(options || {});
            } else if (typeof window !== 'undefined' && typeof window.updateSelection === 'function') {
                window.updateSelection(options || {});
            } else if (typeof Canvas !== 'undefined' && Canvas.updateSelection) {
                Canvas.updateSelection(options || {});
            }
        });
        safe(() => typeof Preview !== 'undefined' && Preview.selected && typeof Preview.selected.occupyTransformer === 'function' && Preview.selected.occupyTransformer());
        safe(() => typeof Canvas !== 'undefined' && Canvas.updatePivotMarker && Canvas.updatePivotMarker());
        safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.updateSelection && Transformer.updateSelection());
        safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.update && Transformer.update(Transformer.rotation_ref || undefined));
        scheduleViewUpdate();
    }

    function syncSelectedCubesNativeShellNow(selected_cubes) {
        selected_cubes = (selected_cubes || getEffectiveSelectedCubesForMCMO()).filter(c => c && c.mesh);
        if (!selected_cubes.length) {
            returnDirectEditToViewAfterUnselect();
            return false;
        }
        const wasRestoringSelection = mcmo_selection_restore_active;
        mcmo_selection_restore_active = true;
        try {
            activateNativeShellForCubes(getRestoreSetForSelectedCubes(selected_cubes), { collapsePrevious: false });
            syncNativePivotAndTransformerAfterSelection({
                __mcmo_force_now: true,
                __mcmo_allow_highlights: true
            });
            clearStaleSelectionHighlightResidue(selected_cubes);
            refreshSelectedUVPanelNow();
            scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
            setHoverRecoveryWindow();
            scheduleViewUpdate();
        } finally {
            if (!wasRestoringSelection) setTimeout(() => { mcmo_selection_restore_active = false; }, 0);
        }
        return true;
    }

    function collapseStaleRestoredCubes(reason) {
        if (!state.enabled || !state.settings.auto_collapse_stale_restored_cubes) return 0;
        if (navigation_drag_active || fast_move_active || edit_transform_active || native_edit_transform_active) return 0;
        if (!mcmo_restored_cubes || !mcmo_restored_cubes.size) return 0;
        const selectedSet = new Set(getEffectiveSelectedCubesForMCMO());
        const maxLive = Math.max(1, Number(state.settings.max_live_restored_cubes) || 96);
        const restored = Array.from(mcmo_restored_cubes).filter(cube => cube && cube.mesh && !state.hidden_cubes.has(cube));
        if (restored.length <= maxLive) return 0;
        const keep = new Set(selectedSet);
        const collapsed = [];
        restored.forEach(cube => {
            if (keep.has(cube)) return;
            if (!hasVisibleChunkMeshForCube(cube) && !isChunkProxyRenderingCube(cube)) return;
            hideCube(cube);
            collapsed.push(cube);
        });
        if (!collapsed.length) return 0;
        collapsed.forEach(c => selection_preview_cubes.delete(c));
        scheduleDetachGuard(600);
        // Collapsing stale restored cubes only changes native cube visibility.
        // The cached pick geometry remains valid, so rebuilding here makes
        // rapid click selection feel delayed or swallowed.
        setHoverRecoveryWindow();
        scheduleViewUpdate();
        log('collapsed stale restored cubes', collapsed.length, reason || '');
        return collapsed.length;
    }

    function scheduleStaleRestoredCubeCleanup(delay, reason) {
        if (!state.enabled || !state.settings.auto_collapse_stale_restored_cubes) return;
        clearTimeout(stale_restored_cleanup_timer);
        stale_restored_cleanup_timer = setTimeout(() => {
            stale_restored_cleanup_timer = null;
            const now = nowMs();
            if (now - stale_restored_cleanup_last_time < 250) return;
            stale_restored_cleanup_last_time = now;
            collapseStaleRestoredCubes(reason);
        }, Math.max(0, Number(delay) || 0));
    }

    function isChunkProxyRenderingCube(cube) {
        if (!cube || !state.chunks || !state.chunks.size) return false;
        const chunk = state.chunks.get(getChunkId(cube));
        if (!chunk || !Array.isArray(chunk.meshes) || !chunk.meshes.length) return false;
        let sawRenderedSet = false;
        for (let i = 0; i < chunk.meshes.length; i++) {
            const mesh = chunk.meshes[i];
            if (!mesh || mesh.visible === false || !mesh.parent) continue;
            const rendered = mesh.userData && mesh.userData.mcmo_rendered_cubes;
            if (rendered && typeof rendered.has === 'function') {
                sawRenderedSet = true;
                if (rendered.has(cube)) return true;
            }
        }
        return !sawRenderedSet;
    }

    function restorePreviouslyRestoredCubesExcept(keep) {
        if (!state.settings.restore_previous_on_new_pick) return;
        const nextKeepSet = new Set(keep || []);
        const nextCollapsed = [];
        const nextIdsNeedRebuild = new Set();
        Array.from(mcmo_restored_cubes).forEach(cube => {
            if (!cube || nextKeepSet.has(cube)) return;
            if (state.hidden_cubes.has(cube)) {
                mcmo_restored_cubes.delete(cube);
                return;
            }
            const id = getChunkId(cube);
            if (!isChunkProxyRenderingCube(cube)) nextIdsNeedRebuild.add(id);
            hideCube(cube);
            nextCollapsed.push(cube);
        });
        if (nextCollapsed.length) {
            nextCollapsed.forEach(c => selection_preview_cubes.delete(c));
            if (nextIdsNeedRebuild.size) {
                const ids = Array.from(nextIdsNeedRebuild).filter(Boolean);
                ids.forEach(id => state.restored_chunks.delete(id));
                if (isSmoothEditOperationMode()) {
                    ids.forEach(id => state.restored_chunks.add(id));
                    scheduleEditChunkSync(nextCollapsed.filter(c => ids.includes(getChunkId(c))), state.settings.defer_chunk_sync_after_edit_ms, false, { keepPickIndex: true });
                } else {
                    rebuildChunksByIds(ids, true);
                }
            }
        }
        scheduleStaleRestoredCubeCleanup(240, 'restore_previous');
        return;
    }

    function restoreCubeDirectForEdit(cube, silent, event) {
        if (!cube) return;
        const now = nowMs();
        direct_pick_selection_suppress_until = now + Math.max(120, Number(state.settings.defer_selection_ui_after_pick_ms) || 120);
        enterEditMode(true, false);
        const keepRestore = activateNativeShellForCubes(getDirectEditRestoreSet(cube, event), { collapsePrevious: false });
        // 普通点击选中不再同步重建 chunk。root 合并代理本来仍完整显示，保留它可避免点击后
        // 立刻触发 BufferGeometry 重建/GPU 预绘制；真正编辑完成后再由 finished_edit 同步。
        
        const selectedAfter = selectCubeForEditing(cube, event);
        syncNativePivotAndTransformerAfterSelection({
            __mcmo_force_now: true,
            __mcmo_allow_highlights: true
        });
        refreshSelectedUVPanelNow();
        if (!selectedAfter) {
            // Ctrl 点击已选 Cube 是取消选中。前面为了让原生命中/轮廓可用临时恢复了它，
            // 这里立刻按当前剩余选择收回，避免取消后还裸露真实 cube。
            const remaining = getSelectedCubes();
            restorePreviouslyRestoredCubesExcept(remaining);
            syncSelectedCubesNativeShellNow(remaining);
            setHoverRecoveryWindow();
            scheduleViewUpdate();
            return;
        }
        // 选中 cube 的同时也选中点击到的面，保持和 Blockbench 原生视口选择一致，
        // 这样 UV/面属性面板不会停留在旧 face 或空 face 状态。
        setTimeout(() => {
            if (!state.enabled || navigation_drag_active) return;
            selectCubeFaceForEditing(cube, event);
        }, 0);
        // 选中后保持真实 Cube 可见，方便 Blockbench 原生选中轮廓/高亮显示。
        // 预览合并 Mesh 只在快速代理拖动过程中临时使用。
        setHoverRecoveryWindow();
        scheduleStaleRestoredCubeCleanup(220, 'direct_pick');
        scheduleViewUpdate();
        if (!silent && state.settings.show_selection_prompt) quick(`已恢复 ${keepRestore.length} 个 Cube，可直接编辑`);
    }

    function disposeLightweightHoverHighlight() {
        if (mcmo_hover_highlight && mcmo_hover_highlight.parent) mcmo_hover_highlight.parent.remove(mcmo_hover_highlight);
        safe(() => {
            if (mcmo_hover_highlight && mcmo_hover_highlight.children) {
                mcmo_hover_highlight.children.forEach(child => {
                    if (child.geometry && child.geometry.dispose) child.geometry.dispose();
                    if (child.material && child.material.dispose) child.material.dispose();
                });
            }
        });
        safe(() => mcmo_hover_highlight && mcmo_hover_highlight.geometry && mcmo_hover_highlight.geometry.dispose());
        safe(() => mcmo_hover_highlight && mcmo_hover_highlight.material && mcmo_hover_highlight.material.dispose());
        mcmo_hover_highlight = null;
        mcmo_hover_highlight_cube = null;
        if (mcmo_hover_highlight_raf) {
            try { cancelAnimationFrame(mcmo_hover_highlight_raf); } catch (e) {}
            try { clearTimeout(mcmo_hover_highlight_raf); } catch (e) {}
        }
        mcmo_hover_highlight_raf = null;
        if (mcmo_hover_highlight_refresh_timer) clearTimeout(mcmo_hover_highlight_refresh_timer);
        mcmo_hover_highlight_refresh_timer = null;
    }

    function ensureLightweightHoverHighlight() {
        if (!state.settings.lightweight_hover_highlight) return null;
        if (isPaintModeActive() || isDisplayModeActive()) return null;
        if (mcmo_hover_highlight) return mcmo_hover_highlight;
        const THREE = getTHREE();
        const scene = getPreviewScene();
        if (!THREE || !scene) return null;
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const mat = new THREE.MeshBasicMaterial({
            color: 0x33ff66,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            depthTest: false,
            wireframe: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        const edgeGeo = new THREE.EdgesGeometry(geo);
        const edgeMat = new THREE.LineBasicMaterial({ color: 0x00ff66 });
        const edges = new THREE.LineSegments(edgeGeo, edgeMat);
        edges.name = 'MCMO Lightweight Hover Highlight Edges';
        edges.raycast = function() {};
        edges.userData.mcmo_non_interactive = true;
        edges.userData.ignore_raycast = true;
        edges.renderOrder = 10000;
        mesh.add(edges);
        mesh.name = 'MCMO Lightweight Hover Highlight';
        mesh.raycast = function() {};
        mesh.userData.mcmo_non_interactive = true;
        mesh.userData.ignore_raycast = true;
        mesh.visible = false;
        mesh.renderOrder = 9999;
        scene.add(mesh);
        mcmo_hover_highlight = mesh;
        return mesh;
    }

    function updateLightweightHoverHighlight(cube) {
        const mesh = ensureLightweightHoverHighlight();
        if (!mesh) return;
        const THREE = getTHREE();
        if (!cube || !THREE) {
            mesh.visible = false;
            mcmo_hover_highlight_cube = null;
            return;
        }

        mcmo_hover_highlight_cube = cube;

        const rs = render_state_map.get(cube);
        const originalGeometry = rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty) ? rs.geometry : null;
        const displayGeometry = originalGeometry || (cube.mesh && cube.mesh.geometry);

        // 优先使用 RenderState 中保存的原始 geometry。
        // empty_geometry + detach 模式下 cube.mesh.geometry 可能已经被替换成 0 面空几何；
        // 如果继续用它生成 hover box，就会得到一个几乎不可见/位置错误的小点，看起来像“预选中没效果”。
        if (cube.mesh && displayGeometry && displayGeometry.attributes && displayGeometry.attributes.position) {
            safe(() => updateCubeMeshWorldMatrix(cube));
            const geometry = displayGeometry;
            safe(() => {
                if (!geometry.boundingBox && geometry.computeBoundingBox) geometry.computeBoundingBox();
            });
            if (geometry.boundingBox) {
                const localCenter = geometry.boundingBox.getCenter(new THREE.Vector3());
                const localSize = geometry.boundingBox.getSize(new THREE.Vector3());
                const worldCenter = localCenter.clone().applyMatrix4(cube.mesh.matrixWorld);
                const worldPos = new THREE.Vector3();
                const worldQuat = new THREE.Quaternion();
                const worldScale = new THREE.Vector3(1, 1, 1);
                cube.mesh.matrixWorld.decompose(worldPos, worldQuat, worldScale);

                mesh.position.copy(worldCenter);
                mesh.quaternion.copy(worldQuat);
                mesh.scale.set(
                    Math.max(0.001, Math.abs(localSize.x * worldScale.x)),
                    Math.max(0.001, Math.abs(localSize.y * worldScale.y)),
                    Math.max(0.001, Math.abs(localSize.z * worldScale.z))
                );
                mesh.visible = true;
                mesh.updateMatrixWorld && mesh.updateMatrixWorld(true);
                updateView();
                return;
            }
        }

        // 回退：无 mesh/原始 geometry 时只能用 from/to，无法表达旋转。
        if (!Array.isArray(cube.from) || !Array.isArray(cube.to)) {
            mesh.visible = false;
            mcmo_hover_highlight_cube = null;
            return;
        }
        const sx = Math.max(0.001, Math.abs(Number(cube.to[0]) - Number(cube.from[0])));
        const sy = Math.max(0.001, Math.abs(Number(cube.to[1]) - Number(cube.from[1])));
        const sz = Math.max(0.001, Math.abs(Number(cube.to[2]) - Number(cube.from[2])));
        mesh.position.set(
            (Number(cube.from[0]) + Number(cube.to[0])) / 2,
            (Number(cube.from[1]) + Number(cube.to[1])) / 2,
            (Number(cube.from[2]) + Number(cube.to[2])) / 2
        );
        mesh.quaternion.identity();
        mesh.scale.set(sx, sy, sz);
        mesh.visible = true;
        mesh.updateMatrixWorld && mesh.updateMatrixWorld(true);
        updateView();
    }

    function isTransformGizmoInteractionActive(event) {
        // 只在“确实悬停/拖动变换轴”时隐藏插件 hover box。
        // 之前把全局 Transformer 对象也按 name/type 判断，很多 Blockbench 版本里它会一直命中
        // "transform"，导致轻量预选中刚算出来就被立刻隐藏，看起来完全没有效果。
        return isTransformGizmoHoverStateActive(event);
    }

    function updateLightweightHoverHighlightNow(event, force) {
        if (!state.enabled || !state.settings.lightweight_hover_highlight || !state.settings.async_pick_enabled) return;
        if (isPaintModeActive() || isDisplayModeActive()) {
            disposeLightweightHoverHighlight();
            return;
        }
        if (isPrecisionRaycastToolActive()) return;
        const now = nowMs();
        if (now < undo_redo_suppress_until && !force) return;
        if (!event || Number(event.buttons || 0) !== 0) return;
        if (isTransformGizmoInteractionActive(event)) {
            updateLightweightHoverHighlight(null);
            return;
        }
        const interval = Math.max(0, Number(state.settings.hover_sync_interval) || 12);
        if (!force && interval && now - mcmo_hover_highlight_sync_time < interval) return;
        mcmo_hover_highlight_sync_time = now;
        last_pointer_event = event;

        // 关键：这里必须同步执行。之前走 RAF/setTimeout，若后续同步重建/Blockbench 逻辑堵住主线程，
        // 回调根本没有机会运行，因此用户会看到“堵塞期间没有 hover box”。
        // 当前监听在 capture 阶段且会 stopImmediatePropagation，先同步 pick + render，可以把 box 在堵塞前画出来。
        const cube = pickCubeFromPointerEvent(event, false, { visualFallback: true });
        if (cube !== mcmo_hover_highlight_cube) updateLightweightHoverHighlight(cube);
    }

    function scheduleLightweightHoverHighlight(event) {
        if (!state.enabled || !state.settings.lightweight_hover_highlight || !state.settings.async_pick_enabled) return;
        if (isPaintModeActive() || isDisplayModeActive()) {
            disposeLightweightHoverHighlight();
            return;
        }
        if (isPrecisionRaycastToolActive()) return;
        const now = nowMs();
        if (!event || Number(event.buttons || 0) !== 0) return;
        if (now < undo_redo_suppress_until) {
            if (isHoverRecoveryActive()) updateLightweightHoverHighlightNow(event, true);
            return;
        }
        // 恢复/重建宽限窗口内不要排队。直接同步画旧索引/旧 hover 结果，否则线程堵塞时定时器不会执行。
        if (isHoverRecoveryActive()) {
            updateLightweightHoverHighlightNow(event, true);
            return;
        }
        if (isTransformGizmoInteractionActive(event)) {
            updateLightweightHoverHighlight(null);
            return;
        }
        last_pointer_event = event;
        if (mcmo_hover_highlight_raf) return;
        const run = () => {
            mcmo_hover_highlight_raf = null;
            const cube = pickCubeFromPointerEvent(last_pointer_event, false, { visualFallback: true });
            if (cube !== mcmo_hover_highlight_cube) updateLightweightHoverHighlight(cube);
        };
        if (state.settings.hover_highlight_every_two_frames) {
            mcmo_hover_highlight_raf = requestAnimationFrame(() => requestAnimationFrame(run));
        } else {
            mcmo_hover_highlight_raf = requestAnimationFrame(run);
        }
    }

    function isPreviewCanvasEvent(event) {
        if (!event || !event.target) return false;
        if (state.enabled && state.edit_mode && isSmoothEditOperationMode()) {
            let node = event.target;
            for (let i = 0; node && i < 8; i++, node = node.parentNode) {
                if (cached_preview_canvas_set && cached_preview_canvas_set.has(node)) return true;
                if (node.tagName === 'CANVAS') return true;
                if (node.classList && (node.classList.contains('preview') || node.classList.contains('single_canvas_wrapper') || node.classList.contains('split_screen_wrapper'))) return true;
                if (node.id === 'preview') return true;
            }
        }
        // 关键热路径：每次 mousemove/pointermove 都会调用一次。
        // 之前 fall through 到 getPreviewCanvases() 里跑 document.querySelectorAll('canvas')，
        // 在 14000 cube 模型选中后实测占主线程 45% 以上。
        // 这里先用缓存的 Set O(1) 命中判断 event.target / currentTarget；
        // 由于事件 listener 只挂在 preview canvas 上，绝大多数事件能直接命中。
        if (!cached_preview_canvas_set) getPreviewCanvases();
        const set = cached_preview_canvas_set;
        if (set) {
            if (event.target && set.has(event.target)) return true;
            if (event.currentTarget && set.has(event.currentTarget)) return true;
        }
        // 兜底（只在缓存未命中时再走慢路径）：用缓存数组做 contains 判断，不再 querySelectorAll。
        const canvases = cached_preview_canvases || [];
        for (let i = 0; i < canvases.length; i++) {
            const c = canvases[i];
            if (c === event.target) return true;
            if (c && c.contains && c.contains(event.target)) return true;
        }
        return false;
    }

    function invalidatePreviewCanvasCache() {
        cached_preview_canvases = null;
        cached_preview_canvas_set = null;
        cached_preview_canvases_time = 0;
    }

    function shouldSuppressAsyncPickOverEvent(e) {
        if (!state.enabled) return false;
        if (state.edit_mode && !isCubeEditContextActive()) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (isPrecisionRaycastToolActive()) return false;
        if (e.__mcmo_synthetic || e.mcmo_synthetic) return false;
        if (e.type !== 'pointerover' && e.type !== 'mouseover') return false;
        if (!state.settings.suppress_hover_pointerover) return false;
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive()) return true;
        if (!isPreviewCanvasEvent(e)) return false;
        if ((e.ctrlKey || e.metaKey || e.shiftKey) && !navigation_drag_active) return false;
        return true;
    }

    function handleAsyncPickMoveEvent(e) {
        if (!isPreviewCanvasEvent(e)) return;
        if (!shouldUseAsyncPick()) return;
        if (isPrecisionRaycastToolActive()) return;
        if (e.__mcmo_synthetic || e.mcmo_synthetic) return;
        if (e.type !== 'pointermove' && e.type !== 'mousemove') return;
        last_pointer_event = e;
        syncPivotMarkerHoverFeedback(e);
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive() && Number(e.buttons || 0) === 0) {
            extendSmoothUVSuppressWindow(Math.max(250, Number(state.settings.defer_selection_ui_after_pick_ms) || 120));
            if (isTransformGizmoHoverStateActive(e)) {
                disposeLightweightHoverHighlight();
                return;
            }
        }
        if (state.settings.lightweight_hover_highlight) {
            if ((e.ctrlKey || e.metaKey || e.shiftKey) && Number(e.buttons || 0) === 0) {
                updateLightweightHoverHighlightNow(e, false);
                return;
            }
            scheduleLightweightHoverHighlight(e);
        }
    }

    function handleAsyncPickNativeTransformPointerDown(e) {
        if (!isPreviewCanvasEvent(e)) return;
        if (!state.enabled || !state.settings.async_pick_enabled || !isCubeEditContextActive()) return;
        if (e.__mcmo_synthetic || e.mcmo_synthetic) return;
        if (!state.settings.fast_move_proxy_enabled && !state.settings.edit_drag_throttle) return;
        if ((e.type !== 'pointerdown' && e.type !== 'mousedown') || Number(e.button || 0) !== 0) return;
        const now = nowMs();
        const mode = getActiveTransformToolMode();
        const overNativeTransform = isNativeTransformGizmoPointerDown(e, getPreviewFromEvent(e));
        if (overNativeTransform || (mode !== 'move' && e.altKey)) {
            edit_transform_active = true;
            native_edit_transform_active = true;
            native_transform_async_pick_suppress_active = true;
            native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + 2000);
            if (isSmoothEditOperationMode()) scheduleSmoothEditUIFlush(Math.max(200, Number(state.settings.defer_selection_ui_after_pick_ms) || 120));
        }
    }

    function scheduleEditChunkSync(cubes, delay, force, options) {
        if (!state.enabled) return;
        (cubes || []).forEach(cube => { if (cube) pending_edit_sync_cubes.add(cube); });
        if (options && options.keepPickIndex) pending_edit_sync_keep_pick_index = true;
        if (force || !isSmoothEditOperationMode()) {
            flushEditChunkSync('force');
            return;
        }
        clearTimeout(pending_edit_sync_timer);
        pending_edit_sync_timer = setTimeout(() => {
            pending_edit_sync_timer = null;
            if (navigation_drag_active || edit_transform_active || native_edit_transform_active) {
                scheduleEditChunkSync([], Math.max(80, Number(state.settings.defer_chunk_sync_after_edit_ms) || 120), false, pending_edit_sync_keep_pick_index ? { keepPickIndex: true } : null);
                return;
            }
            flushEditChunkSync('deferred');
        }, Math.max(0, Number(delay) || 0));
    }

    function flushEditChunkSync(reason) {
        clearTimeout(pending_edit_sync_timer);
        pending_edit_sync_timer = null;
        if (!state.enabled || navigation_drag_active) return;
        const cubes = Array.from(pending_edit_sync_cubes).filter(c => c && c.mesh);
        pending_edit_sync_cubes.clear();
        const keepPickIndex = pending_edit_sync_keep_pick_index;
        pending_edit_sync_keep_pick_index = false;
        if (!cubes.length) return;
        const prevEditMode = state.edit_mode;
        state.edit_mode = true;
        try {
            markChunksForCubes(cubes);
            rebuildDirtyChunkMeshesPreserveRestored(cubes, true, { keepPickIndex });
        } finally {
            state.edit_mode = prevEditMode;
        }
        if (!keepPickIndex) {
            if (!refreshAsyncPickIndexForCubes(cubes, { rebuildWhenLarge: true })) {
                scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
            }
        } else {
            refreshAsyncPickIndexForCubes(cubes);
        }
        setHoverRecoveryWindow();
    }

    function cancelEditChunkSync() {
        clearTimeout(pending_edit_sync_timer);
        pending_edit_sync_timer = null;
        pending_edit_sync_cubes.clear();
        pending_edit_sync_keep_pick_index = false;
    }

    function getCubeListSignature(cubes) {
        return (cubes || [])
            .filter(cube => cube && cube.mesh)
            .map(cube => cube.uuid || cube.name || cube.id || '')
            .filter(Boolean)
            .sort()
            .join('|');
    }

    function shouldSuppressAsyncPickForNavigation(e, now) {
        if (isPrecisionRaycastToolActive()) return false;
        const justEndedNavigationDrag = navigation_drag_active;
        if (!justEndedNavigationDrag) return false;
        if (e.type === 'pointerup' || e.type === 'mouseup') return false;
        return true;
    }

    function shouldSuppressAsyncPickForNativeTransform(e, now) {
        if (!state.settings.fast_move_proxy_enabled && !state.settings.edit_drag_throttle) return false;
        const suppressNativeTransformPick = native_transform_async_pick_suppress_active
            || edit_transform_active
            || native_edit_transform_active
            || isNativeTransformInteractionActive()
            || (!!e.altKey && getActiveTransformToolMode() !== 'move');
        if (!suppressNativeTransformPick) return false;
        if (edit_transform_active || native_edit_transform_active || isNativeTransformInteractionActive()) {
            native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + 220);
        }
        if (e.type === 'pointerup' || e.type === 'mouseup') return false;
        native_transform_async_pick_suppress_active = false;
        return true;
    }

    function finalizeNativeEditInteraction(now) {
        const suppressMs = Math.min(220, Math.max(120, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0));
        async_pick_suppress_until = now + suppressMs;
        direct_pick_selection_suppress_until = Math.max(direct_pick_selection_suppress_until || 0, now + suppressMs);
        native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + suppressMs);
        edit_transform_active = false;
        native_edit_transform_active = false;
        transform_gizmo_rect_cache = null;
        restoreOutlinerAfterEditDrag();
        if (deferred_update_selection_timer || deferred_update_selection_options) {
            scheduleDeferredUpdateSelection(deferred_update_selection_options || {}, Math.max(160, Number(state.settings.defer_update_selection_after_pick_ms) || 140));
        }
        restoreTempHiddenDuringEditDrag();
        flushDeferredEditUpdates();
        const changed = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
        if (changed.length) {
            last_edit_finalize_signature = getCubeListSignature(changed);
            last_edit_finalize_time = now;
        }
        if (changed.length) {
            scheduleEditChunkSync(changed, state.settings.defer_chunk_sync_after_edit_ms, !isSmoothEditOperationMode());
        }
        clearStaleSelectionHighlightResidue(changed);
        if (smooth_edit_ui_patch && smooth_edit_ui_patch.dirty) {
            smooth_edit_ui_patch.dirty = false;
            scheduleSmoothEditUIFlush(state.settings.defer_selection_ui_after_pick_ms);
        }
        setHoverRecoveryWindow();
        fast_move_axis = null;
        fast_move_screen_axis = null;
        uninstallFastMoveDocumentListeners();
        if (!refreshAsyncPickIndexForCubes(changed, { rebuildWhenLarge: true })) {
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }
    }

    function shouldSuppressAsyncPickForEditInteraction(e, now) {
        if (!state.settings.fast_move_proxy_enabled && !state.settings.edit_drag_throttle) return false;
        if (!(state.edit_mode && edit_transform_active)) return false;
        if (native_edit_transform_active && (e.type === 'pointerup' || e.type === 'mouseup')) {
            return false;
        }
        finalizeNativeEditInteraction(now);
        return true;
    }

    function isPointerNearCanvasPivotMarker(event) {
        return !!safe(() => {
            const THREE = getTHREE();
            if (!THREE || !event || typeof Canvas === 'undefined' || !Canvas.pivot_marker) return false;
            const marker = Canvas.pivot_marker;
            if (!marker.parent || marker.visible === false) return false;
            const preview = getPreviewFromEvent(event) || safe(() => Preview && Preview.selected, null);
            const camera = preview && preview.camera ? preview.camera : getPreviewCamera();
            const canvas = preview && preview.canvas && preview.canvas.getBoundingClientRect
                ? preview.canvas
                : event.target && event.target.getBoundingClientRect
                    ? event.target
                    : getPreviewCanvases()[0];
            if (!camera || !canvas || !canvas.getBoundingClientRect) return false;
            const rect = canvas.getBoundingClientRect();
            if (!rect || !rect.width || !rect.height) return false;

            marker.updateMatrixWorld && marker.updateMatrixWorld(true);
            camera.updateMatrixWorld && camera.updateMatrixWorld(true);
            const world = marker.getWorldPosition(new THREE.Vector3());
            const projected = world.clone().project(camera);
            if (projected.z < -1 || projected.z > 1) return false;

            const x = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
            const y = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;
            const dx = Number(event.clientX || 0) - x;
            const dy = Number(event.clientY || 0) - y;
            const originSize = safe(() => settings && settings.origin_size && Number(settings.origin_size.value), 1) || 1;
            const radius = Math.max(5, Math.min(10, originSize * 5));
            return dx * dx + dy * dy <= radius * radius;
        }, false);
    }

    function setPivotMarkerHoverFeedback(active) {
        safe(() => {
            const colors = typeof gizmo_colors !== 'undefined' ? gizmo_colors : null;
            const color = active
                ? safe(() => colors && colors.gizmo_hover, null)
                : safe(() => colors && colors.outline, null);
            if (!color) return;
            const marker = typeof Transformer !== 'undefined' && Transformer && Transformer.pivot_marker;
            const material = marker && marker.material;
            if (material && material.color && material.color.copy) {
                material.color.copy(color);
                material.needsUpdate = true;
            }
            const canvasMarker = typeof Canvas !== 'undefined' && Canvas && Canvas.pivot_marker;
            if (canvasMarker && canvasMarker.traverse) {
                canvasMarker.traverse(child => {
                    if (!child) return;
                    const geometry = child.geometry;
                    const attr = geometry && geometry.attributes && geometry.attributes.color;
                    if (attr && attr.array) {
                        child.userData = child.userData || {};
                        if (!child.userData.mcmo_pivot_original_colors) {
                            child.userData.mcmo_pivot_original_colors = Array.from(attr.array);
                        }
                        if (active) {
                            for (let i = 0; i < attr.array.length; i += 3) {
                                attr.array[i] = color.r;
                                attr.array[i + 1] = color.g;
                                attr.array[i + 2] = color.b;
                            }
                        } else if (child.userData.mcmo_pivot_original_colors) {
                            attr.array.set(child.userData.mcmo_pivot_original_colors);
                        }
                        attr.needsUpdate = true;
                    }
                    const mat = child.material;
                    if (mat && mat.color && mat.color.copy) {
                        child.userData = child.userData || {};
                        if (!child.userData.mcmo_pivot_original_material_color) {
                            child.userData.mcmo_pivot_original_material_color = mat.color.clone();
                        }
                        mat.color.copy(active ? color : child.userData.mcmo_pivot_original_material_color);
                        mat.needsUpdate = true;
                    }
                });
            }
        });
        mcmo_pivot_hover_active = active;
        scheduleViewUpdate();
    }

    function syncPivotMarkerHoverFeedback(event) {
        if (!state.enabled || !event || !isPreviewCanvasEvent(event)) {
            if (mcmo_pivot_hover_active) setPivotMarkerHoverFeedback(false);
            return;
        }
        const type = String(event.type || '');
        if (type === 'mouseup' || type === 'pointerup' || type === 'mouseleave' || type === 'pointerleave') {
            if (mcmo_pivot_hover_active) setPivotMarkerHoverFeedback(false);
            return;
        }
        if (type !== 'mousemove' && type !== 'pointermove' && type !== 'mouseover' && type !== 'pointerover') return;
        if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive()) {
            if (type === 'mouseover' || type === 'pointerover') return;
            if (Number(event.buttons || 0) !== 0 || isNativeTransformInteractionActive()) return;
        }
        const active = Number(event.buttons || 0) === 0 && isPointerNearCanvasPivotMarker(event);
        if (active !== mcmo_pivot_hover_active) setPivotMarkerHoverFeedback(active);
    }

    function shouldBypassAsyncPickForNativeEditHandle(event) {
        if (!event || event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (safe(() => Toolbox && Toolbox.selected && ['pivot_tool', 'cursor_tool', 'edit_cursor_tool', 'origin_tool'].includes(Toolbox.selected.id), false)) return true;
        if (safe(() => isPointerOnTransformGizmo(event, true), false)) return true;
        if (isPointerNearCanvasPivotMarker(event)) return true;
        return false;
    }

    function hideOpenMenuForProxyLeftPick(event) {
        if (event && event.button !== undefined && Number(event.button || 0) !== 0) return;
        safe(() => {
            const menu = typeof open_menu !== 'undefined' && open_menu;
            if (menu && typeof menu.hide === 'function') menu.hide();
        });
        safe(() => {
            if (typeof Menu !== 'undefined' && Menu && Menu.open && typeof Menu.open.hide === 'function') {
                Menu.open.hide();
            }
        });
    }

    function queuePendingAsyncPickSelection(cube, event) {
        if (!cube) return;
        async_pick_pending_selection = {
            cube,
            event: clonePointerEventForDeferredPick(event),
            time: nowMs()
        };
        if (typeof queueMicrotask === 'function') {
            queueMicrotask(() => {
                if (async_pick_pending_selection) consumePendingAsyncPickSelection(async_pick_pending_selection.event);
            });
        }
    }

    function consumePendingAsyncPickSelection(event) {
        const request = async_pick_pending_selection;
        async_pick_pending_selection = null;
        if (!request || !request.cube) return false;
        if (!event || event.type !== request.event.type) return false;
        if (Number(event.button || 0) !== Number(request.event.button || 0)) return false;
        if (nowMs() - Number(request.time || 0) > 250) return false;
        if (!state.enabled || !shouldUseAsyncPick()) return false;
        if (shouldBypassAsyncPickForNativeEditHandle(request.event)) return false;
        async_pick_busy = true;
        try { restoreCubeDirectForEdit(request.cube, false, request.event); }
        finally { async_pick_busy = false; }
        return true;
    }

    function cancelPendingAsyncPickSelection() {
        async_pick_pending_selection = null;
        async_pick_multiselect_down = null;
    }

    function clonePointerEventForDeferredPick(event) {
        if (!event) return {};
        return {
            type: event.type,
            button: event.button,
            buttons: event.buttons,
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            shiftKey: event.shiftKey,
            altKey: event.altKey,
            ctrlOrCmd: event.ctrlOrCmd,
            target: event.target,
            currentTarget: event.currentTarget,
            __mcmo_deferred_pick: true
        };
    }

    function handleAsyncPickSelectionEvent(e, phase) {
        if (!isPreviewCanvasEvent(e)) return false;
        if (!shouldUseAsyncPick()) return false;
        if (e.__mcmo_synthetic || e.mcmo_synthetic) return false;
        if (phase === 'capture' && async_pick_multiselect_down && updatePendingMultiSelectGesture(e)) return true;
        const isDownSelect = (e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0;
        if (!isDownSelect) return false;
        if (phase === 'bubble') return consumePendingAsyncPickSelection(e);
        if (phase !== 'capture') return false;
        const multiSelectModifier = hasNativeMultiSelectModifier(e);
        if (isDownSelect && isPreviewAreaSelectGesture(e) && !multiSelectModifier) return false;
        if (shouldBypassAsyncPickForNativeEditHandle(e)) {
            return false;
        }
        if (e.type === 'click' && e.__mcmo_ignore_click) return false;
        if (safe(() => Modes && Modes.paint && Toolbox && Toolbox.selected && Toolbox.selected.paintTool, false)) return false;
        const nativeToolId = getNativePrecisionToolId();
        if (nativeToolId === 'knife_tool' || nativeToolId === 'vertex_snap_tool') {
            return false;
        }
        if (e.altKey) return false;
        if (!isNativePrecisionToolSelected() && isKnifeToolActive()) {
            handleKnifeToolProxySelectionClick(e);
            return false;
        }
        if (!isNativePrecisionToolSelected() && isPrecisionRaycastToolActive()) return false;
        // 修饰键点击仍需要支持代理 -> 原生 shell 的选择桥接；
        // 否则隐藏在 merged proxy 里的 cube 无法参与 Ctrl/Cmd/Shift 多选。
        // 真正容易破坏 Blockbench 原生框选/拖选的是 pointerup/mouseup 路径，
        // 这一轮已经不再在 up 事件上做 async-pick，因此 click 上可以安全放行修饰键。

        const now = nowMs();
        if (shouldSuppressAsyncPickForNavigation(e, now)) return false;
        if (shouldSuppressAsyncPickForNativeTransform(e, now)) return false;
        if (shouldSuppressAsyncPickForEditInteraction(e, now)) return false;
        const useVisualFallback = now < undo_redo_suppress_until || isHoverRecoveryActive() || async_pick_rebuild_scheduled || mcmo_pick_index_rebuilding;

        if (async_pick_busy) {
            return false;
        }
        const cube = pickCubeFromPointerEvent(e || last_pointer_event, false, { visualFallback: useVisualFallback });
        if (!cube) return false;
        hideOpenMenuForProxyLeftPick(e);

        if (multiSelectModifier) {
            queueCubeEditingMultiSelect(cube, e);
            return true;
        }

        async_pick_last_time = now;
        queuePendingAsyncPickSelection(cube, e);
        return true;
    }

    function handleKnifeToolProxySelectionClick(event) {
        if (!isCubeEditContextActive()) return false;
        if (event && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.ctrlOrCmd)) return false;
        const hasContext = safe(() => typeof KnifeToolContext !== 'undefined' && KnifeToolContext && KnifeToolContext.current, false);
        if (hasContext) return false;
        const cube = pickCubeFromPointerEvent(event || last_pointer_event) || pickCubeForToolFallback(event || last_pointer_event);
        if (!cube) return false;
        hideOpenMenuForProxyLeftPick(event);
        enterEditMode(true, false);
        activateNativeShellForCubes(getDirectEditRestoreSet(cube, event), { collapsePrevious: false });
        const selectedAfter = selectCubeForEditing(cube, event);
        if (!selectedAfter) return false;
        extendSmoothUVSuppressWindow(500);
        scheduleViewUpdate();
        return true;
    }

    function pickCubeForToolFallback(event) {
        if (!event || typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return null;
        const THREE = getTHREE();
        const pick = getPickRayFromPointerEvent(event);
        if (!THREE || !pick) return null;
        let best = null;
        Cube.all.forEach(cube => safe(() => {
            if (!cube || !isCubeEffectivelyVisible(cube) || cube.locked) return;
            const mesh = cube.mesh;
            const rs = render_state_map.get(cube);
            const geometry = rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty) ? rs.geometry : mesh && mesh.geometry;
            if (!mesh || !geometry) return;
            updateCubeMeshWorldMatrix(cube);
            if (!geometry.boundingBox && geometry.computeBoundingBox) geometry.computeBoundingBox();
            if (!geometry.boundingBox) return;
            const item = {
                cube,
                bbox: geometry.boundingBox.clone(),
                matrixWorld: mesh.matrixWorld.clone(),
                inverseMatrixWorld: mesh.matrixWorld.clone().invert()
            };
            const hit = rayIntersectIndexedCube(pick.ray, item);
            if (hit && (!best || hit.distance < best.distance)) best = hit;
        }));
        return best && best.item && best.item.cube || null;
    }

    function pickCubeForAnimationProxy(event) {
        if (!event || typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return null;
        const THREE = getTHREE();
        const pick = getPickRayFromPointerEvent(event);
        if (!THREE || !pick) return null;
        let best = null;
        Cube.all.forEach(cube => safe(() => {
            if (!cube || !isCubeEffectivelyVisible(cube) || cube.locked) return;
            const mesh = cube.mesh;
            const rs = render_state_map.get(cube);
            const geometry = rs && rs.geometry && !(rs.geometry.userData && rs.geometry.userData.mcmo_empty) ? rs.geometry : mesh && mesh.geometry;
            if (!mesh || !geometry) return;
            updateCubeMeshWorldMatrix(cube);
            if (!geometry.boundingBox && geometry.computeBoundingBox) geometry.computeBoundingBox();
            if (!geometry.boundingBox) return;
            const item = {
                cube,
                bbox: geometry.boundingBox.clone(),
                matrixWorld: mesh.matrixWorld.clone(),
                inverseMatrixWorld: mesh.matrixWorld.clone().invert()
            };
            const hit = rayIntersectIndexedCube(pick.ray, item);
            if (hit && (!best || hit.distance < best.distance)) best = hit;
        }));
        return best && best.item && best.item.cube || null;
    }

    function getAnimationSelectTargetForCube(cube) {
        let node = cube && cube.parent;
        while (node) {
            if (node.constructor && node.constructor.animator && typeof node.select === 'function') return node;
            node = node.parent;
        }
        return null;
    }

    function makeAnimationRaycastData(event, cube, target) {
        return {
            type: 'element',
            event,
            intersects: [],
            face: null,
            element: cube,
            animation_target: target,
            mcmo_animation_proxy: true
        };
    }

    function raycastAnimationProxy(event) {
        if (!shouldUseAnimationProxyMode() || !isPreviewCanvasEvent(event)) return false;
        if (event && (event.__mcmo_synthetic || event.mcmo_synthetic)) return false;
        const type = event && event.type;
        const isClickEvent = ['pointerdown', 'mousedown', 'click', 'touchstart', 'touchend', 'contextmenu'].includes(type);
        const isToolFallbackEvent = type === 'mousemove' && safe(() => typeof Toolbox !== 'undefined' && Toolbox.selected && typeof Toolbox.selected.onCanvasMouseMove === 'function', false);
        if (!event || (!isClickEvent && !isToolFallbackEvent)) return false;
        const cube = pickCubeForAnimationProxy(event);
        const target = getAnimationSelectTargetForCube(cube);
        if (!cube || !target) return false;
        rememberHoverPick(cube, event);
        return makeAnimationRaycastData(event, cube, target);
    }

    function shouldBypassNativeAnimationRaycast(event) {
        if (!shouldUseAnimationProxyMode() || !event) return false;
        if (event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (isNativePrecisionToolSelected()) return false;
        if (isPointerOnTransformGizmo(event, false)) return false;
        const type = String(event.type || '');
        if (type === 'pointerdown' || type === 'mousedown' || type === 'click' || type === 'touchstart' || type === 'touchend' || type === 'contextmenu') {
            return true;
        }
        if (type === 'mousemove' || type === 'pointermove' || type === 'mouseover' || type === 'pointerover') {
            return Number(event.buttons || 0) !== 0;
        }
        return false;
    }

    function shouldSkipAnimationHighlightUpdate() {
        if (!shouldUseAnimationProxyMode() || isNativePrecisionToolSelected()) return false;
        const event = last_pointer_event;
        if (!event) return false;
        if (isPointerOnTransformGizmo(event, false)) return false;
        const type = String(event.type || '');
        if (type !== 'mousemove' && type !== 'pointermove' && type !== 'mouseover' && type !== 'pointerover') return false;
        return Number(event.buttons || 0) !== 0;
    }

    function shouldBypassNativeAnimationMousemove(event) {
        if (!shouldUseAnimationProxyMode() || !event) return false;
        if (event.__mcmo_synthetic || event.mcmo_synthetic) return false;
        if (isNativePrecisionToolSelected()) return false;
        const type = String(event.type || '');
        if (type !== 'mousemove' && type !== 'pointermove' && type !== 'mouseover' && type !== 'pointerover') return false;
        if (Number(event.buttons || 0) === 0) return false;
        if (isPointerOnTransformGizmo(event, false)) return false;
        return true;
    }

    function shouldSuspendAnimationNavigationWork() {
        return !!(shouldUseAnimationProxyMode() && animation_navigation_active && !isNativePrecisionToolSelected());
    }

    function flushAnimationNavigationDeferredWork() {
        if (!animation_raycast_patch) return;
        if (animation_raycast_patch.deferredControls) {
            animation_raycast_patch.deferredControls.forEach(item => safe(() => item.original.apply(item.controls, [])));
            animation_raycast_patch.deferredControls.clear();
        }
        if (animation_raycast_patch.deferredAnnotations) {
            animation_raycast_patch.deferredAnnotations.forEach(item => safe(() => item.original.apply(item.preview, [])));
            animation_raycast_patch.deferredAnnotations.clear();
        }
        if (animation_raycast_patch.deferredOrbitUpdates) {
            animation_raycast_patch.deferredOrbitUpdates.forEach(item => safe(() => item.original.apply(item.gizmo, [])));
            animation_raycast_patch.deferredOrbitUpdates.clear();
        }
    }

    function setAnimationNavigationActive(active) {
        if (animation_navigation_active === active) return;
        animation_navigation_active = active;
        if (!active) flushAnimationNavigationDeferredWork();
    }

    function resetAnimationNavigationState() {
        animation_navigation_pointer_down = false;
        animation_navigation_pointer_down_button = -1;
        setAnimationNavigationActive(false);
    }

    function handleAnimationNavigationEvent(event) {
        if (!event || event.__mcmo_synthetic || event.mcmo_synthetic) return;
        const type = String(event.type || '');
        if (type !== 'blur') last_pointer_event = event;
        if (!shouldUseAnimationProxyMode()) {
            resetAnimationNavigationState();
            return;
        }
        if (isNativePrecisionToolSelected()) {
            resetAnimationNavigationState();
            return;
        }
        if (type === 'blur' || type === 'pointerup' || type === 'mouseup' || type === 'click' || type === 'touchend' || type === 'touchcancel') {
            resetAnimationNavigationState();
            return;
        }
        if (type === 'pointerdown' || type === 'mousedown' || type === 'touchstart') {
            if (!isPreviewCanvasEvent(event)) return;
            animation_navigation_pointer_down = true;
            animation_navigation_pointer_down_x = Number(event.clientX || 0);
            animation_navigation_pointer_down_y = Number(event.clientY || 0);
            animation_navigation_pointer_down_button = Number(event.button || 0);
            if ((animation_navigation_pointer_down_button !== 0 || event.altKey) && !isPointerOnTransformGizmo(event, false)) {
                setAnimationNavigationActive(true);
            }
            return;
        }
        if ((type === 'pointermove' || type === 'mousemove') && (animation_navigation_pointer_down || animation_navigation_active)) {
            const buttons = Number(event.buttons || 0);
            if (buttons === 0) {
                resetAnimationNavigationState();
                return;
            }
            if (isPointerOnTransformGizmo(event, false)) {
                setAnimationNavigationActive(false);
                return;
            }
            if (!animation_navigation_active) {
                const dx = Number(event.clientX || 0) - animation_navigation_pointer_down_x;
                const dy = Number(event.clientY || 0) - animation_navigation_pointer_down_y;
                const movedEnough = (dx * dx + dy * dy) >= 64;
                const leftDown = animation_navigation_pointer_down_button === 0;
                if (!leftDown || event.altKey || movedEnough) {
                    setAnimationNavigationActive(true);
                }
            }
        }
    }

    function installAnimationRaycastPatch() {
        if (animation_raycast_patch) return;
        if (typeof Preview === 'undefined' || !Preview.prototype || typeof Preview.prototype.raycast !== 'function') return;
        const proto = Preview.prototype;
        const original = proto.raycast;
        const mousemoveOriginal = typeof proto.mousemove === 'function' ? proto.mousemove : null;
        const highlightOriginal = (typeof window !== 'undefined' && typeof window.updateCubeHighlights === 'function')
            ? window.updateCubeHighlights
            : null;
        const annotationItems = [];
        const orbitItems = [];
        const controlsItems = [];
        const cleanups = [];
        proto.raycast = function(event, options) {
            const currentEvent = event || last_pointer_event;
            if (currentEvent) last_pointer_event = currentEvent;
            if (!shouldUseAnimationProxyMode()) return original.apply(this, arguments);
            if (shouldBypassNativeAnimationRaycast(currentEvent)) {
                return raycastAnimationProxy(currentEvent) || false;
            }
            const nativeResult = original.apply(this, arguments);
            if (nativeResult) return nativeResult;
            return raycastAnimationProxy(currentEvent) || false;
        };
        if (mousemoveOriginal) {
            proto.mousemove = function(event) {
                if (event) last_pointer_event = event;
                if (shouldBypassNativeAnimationMousemove(event || last_pointer_event)) {
                    clearBlockbenchHoverState();
                    return;
                }
                return mousemoveOriginal.apply(this, arguments);
            };
        }
        if (highlightOriginal) {
            window.updateCubeHighlights = function() {
                if (shouldSkipAnimationHighlightUpdate()) return;
                return highlightOriginal.apply(this, arguments);
            };
        }
        safe(() => {
            if (typeof Preview !== 'undefined' && Preview.all) {
                Preview.all.forEach(preview => {
                    if (!preview) return;
                    if (typeof preview.updateAnnotations === 'function') {
                        const item = { preview, original: preview.updateAnnotations };
                        preview.updateAnnotations = function() {
                            if (shouldSuspendAnimationNavigationWork() && state.settings.suspend_annotation_updates_during_navigation) {
                                if (animation_raycast_patch && animation_raycast_patch.deferredAnnotations) {
                                    animation_raycast_patch.deferredAnnotations.add(item);
                                }
                                return;
                            }
                            return item.original.apply(this, arguments);
                        };
                        annotationItems.push(item);
                    }
                    if (preview.orbit_gizmo && typeof preview.orbit_gizmo.update === 'function') {
                        const item = { gizmo: preview.orbit_gizmo, original: preview.orbit_gizmo.update };
                        preview.orbit_gizmo.update = function() {
                            if (shouldSuspendAnimationNavigationWork() && state.settings.suspend_orbit_gizmo_updates_during_navigation) {
                                if (animation_raycast_patch && animation_raycast_patch.deferredOrbitUpdates) {
                                    animation_raycast_patch.deferredOrbitUpdates.add(item);
                                }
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
                            if (shouldSuspendAnimationNavigationWork() && state.settings.defer_scene_scale_during_navigation) {
                                if (animation_raycast_patch && animation_raycast_patch.deferredControls) {
                                    animation_raycast_patch.deferredControls.add(item);
                                }
                                return;
                            }
                            return item.original.apply(this, arguments);
                        };
                        controlsItems.push(item);
                    }
                });
            }
        });
        safe(() => {
            if (typeof document !== 'undefined') {
                ['pointerdown', 'mousedown', 'pointermove', 'mousemove', 'pointerup', 'mouseup', 'click', 'touchstart', 'touchend', 'touchcancel'].forEach(type => {
                    document.addEventListener(type, handleAnimationNavigationEvent, true);
                    cleanups.push(() => document.removeEventListener(type, handleAnimationNavigationEvent, true));
                });
            }
            if (typeof window !== 'undefined') {
                window.addEventListener('blur', handleAnimationNavigationEvent, true);
                cleanups.push(() => window.removeEventListener('blur', handleAnimationNavigationEvent, true));
            }
        });
        animation_raycast_patch = {
            proto,
            original,
            mousemoveOriginal,
            highlightOriginal,
            annotationItems,
            orbitItems,
            controlsItems,
            deferredAnnotations: new Set(),
            deferredOrbitUpdates: new Set(),
            deferredControls: new Set(),
            cleanups
        };
        log('animation raycast patch installed');
    }

    function uninstallAnimationRaycastPatch() {
        if (!animation_raycast_patch) return;
        resetAnimationNavigationState();
        animation_raycast_patch.cleanups.forEach(fn => safe(fn));
        animation_raycast_patch.annotationItems.forEach(item => safe(() => { item.preview.updateAnnotations = item.original; }));
        animation_raycast_patch.orbitItems.forEach(item => safe(() => { item.gizmo.update = item.original; }));
        animation_raycast_patch.controlsItems.forEach(item => safe(() => { item.controls.updateSceneScale = item.original; }));
        safe(() => { animation_raycast_patch.proto.raycast = animation_raycast_patch.original; });
        safe(() => {
            if (animation_raycast_patch.mousemoveOriginal) {
                animation_raycast_patch.proto.mousemove = animation_raycast_patch.mousemoveOriginal;
            }
        });
        safe(() => {
            if (typeof window !== 'undefined' && animation_raycast_patch.highlightOriginal) {
                window.updateCubeHighlights = animation_raycast_patch.highlightOriginal;
            }
        });
        animation_raycast_patch = null;
    }

    function installAsyncPickClickHandler() {
        if (typeof document === 'undefined') return;
        if (async_pick_click_handler_installed) return;
        const suppress = function(e) {
            if (!shouldSuppressAsyncPickOverEvent(e)) return false;
            clearBlockbenchHoverState();
            stopEvent(e);
            return true;
        };
        const handler = function(e) {
            if (suppress(e)) return;
            syncPivotMarkerHoverFeedback(e);
            if (isNativePrecisionToolSelected()) {
                return;
            }
            if ((e.type === 'mousemove' || e.type === 'pointermove') && handlePrecisionToolPointerMove(e)) return;
            if (e.type === 'click' && handlePrecisionToolClick(e)) {
                stopEvent(e);
                return;
            }
            handleAsyncPickNativeTransformPointerDown(e);
            handleAsyncPickMoveEvent(e);
            if (handleAsyncPickSelectionEvent(e, 'capture')) stopEvent(e);
        };
        const bubbleHandler = function(e) {
            if (!isPreviewCanvasEvent(e)) return;
            if (e.__mcmo_synthetic || e.mcmo_synthetic) return;
            if (handleAsyncPickSelectionEvent(e, 'bubble')) stopEvent(e);
        };
        // document 级捕获：Blockbench/jQuery 的 pointerover/updateCubeHighlights 可能挂在 document/父节点上，
        // 只在 canvas target 上拦截时已经太晚。这里在冒泡链最前面吞掉 preview 里的 over 事件。
        ['mouseover', 'pointerover'].forEach(type => {
            document.addEventListener(type, suppress, { capture: true, passive: false });
            dom_event_cleanups.push(() => document.removeEventListener(type, suppress, { capture: true, passive: false }));
            async_pick_cleanups.push(() => document.removeEventListener(type, suppress, { capture: true, passive: false }));
        });
        const targets = getPreviewCanvases().filter(Boolean);
        ['pointerdown', 'mousedown', 'pointermove', 'mousemove', 'pointerup', 'mouseup', 'click'].forEach(type => {
            targets.forEach(target => safe(() => {
                target.addEventListener(type, handler, { capture: true, passive: false });
                async_pick_cleanups.push(() => target.removeEventListener(type, handler, { capture: true, passive: false }));
                target.addEventListener(type, bubbleHandler, false);
                async_pick_cleanups.push(() => target.removeEventListener(type, bubbleHandler, false));
            }));
        });
        async_pick_click_handler_installed = true;
    }

    function uninstallAsyncPickClickHandler() {
        async_pick_cleanups.forEach(fn => safe(fn));
        async_pick_cleanups = [];
        cancelPendingAsyncPickSelection();
        async_pick_last_multiselect_signature = '';
        async_pick_last_multiselect_time = 0;
        async_pick_click_handler_installed = false;
        invalidatePreviewCanvasCache();
    }

    function getPreviewCanvases() {
        // 缓存：热路径会从 isPreviewCanvasEvent 大量调用此函数。
        // querySelectorAll('canvas') 在大模型选中状态下每次成本可观（profile: 占主线程 45%+）。
        // 缓存最长 2s，install/uninstall click handler、optimize/restore 时显式失效。
        const now = nowMs();
        if (cached_preview_canvases && (now - cached_preview_canvases_time) < 2000) {
            return cached_preview_canvases;
        }
        const result = [];
        safe(() => {
            if (typeof Preview !== 'undefined') {
                if (Preview.all) Preview.all.forEach(p => {
                    const c = p && (p.canvas || p.node || p.renderer && p.renderer.domElement);
                    if (c && c.addEventListener) result.push(c);
                });
                if (Preview.selected) {
                    const c = Preview.selected.canvas || Preview.selected.node || (Preview.selected.renderer && Preview.selected.renderer.domElement);
                    if (c && c.addEventListener) result.push(c);
                }
            }
            document.querySelectorAll('canvas').forEach(c => result.push(c));
        });
        cached_preview_canvases = Array.from(new Set(result));
        cached_preview_canvas_set = new Set(cached_preview_canvases);
        cached_preview_canvases_time = now;
        return cached_preview_canvases;
    }

    function installHoverMousemoveSuppressor() {
        if (suppress_hover_mousemove_active || typeof document === 'undefined') return;
        const hardHandler = function(e) {
            if (!state.enabled || !isCubeEditContextActive() || !isSmoothEditOperationMode()) return;
            if (e.__mcmo_synthetic || e.mcmo_synthetic) return;
            if (isNativePrecisionToolSelected()) return;
            const type = e.type;
            if (type !== 'mouseover' && type !== 'pointerover') return;
            stopEvent(e);
        };
        ['mouseover', 'pointerover'].forEach(type => {
            document.addEventListener(type, hardHandler, { capture: true, passive: false });
            dom_event_cleanups.push(() => document.removeEventListener(type, hardHandler, { capture: true, passive: false }));
        });
        const handler = function(e) {
            if (!isPreviewCanvasEvent(e)) return;
            const type = String(e && e.type || '');
            if (
                state.enabled
                && state.edit_mode
                && isSmoothEditOperationMode()
                && isCubeEditContextActive()
                && (type === 'mouseover' || type === 'pointerover')
            ) {
                if (mcmo_pivot_hover_active) setPivotMarkerHoverFeedback(false);
                stopEvent(e);
                return;
            }
            syncPivotMarkerHoverFeedback(e);
            if (state.edit_mode && !isCubeEditContextActive()) return;
            if (isNativePrecisionToolSelected()) {
                return;
            }
            if ((e.type === 'mousemove' || e.type === 'pointermove') && handlePrecisionToolPointerMove(e)) {
                stopEvent(e);
                return;
            }
            if (state.enabled && state.settings.async_pick_enabled && (e.type === 'mousemove' || e.type === 'pointermove')) {
                last_pointer_event = e;
                if (state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive() && Number(e.buttons || 0) === 0) {
                    extendSmoothUVSuppressWindow(Math.max(250, Number(state.settings.defer_selection_ui_after_pick_ms) || 120));
                }
            }
            if (!shouldSuppressHoverMouseMove(e)) return;
            // 先更新插件自己的轻量 Hover，再阻断 Blockbench 原生 hover/picking。
            // 否则 suppressor 使用 stopImmediatePropagation 后，后安装的 async-pick pointermove 监听收不到事件，
            // 表现为“优化完后必须先点一下才出现绿色 Box”。
            if (state.enabled && state.settings.async_pick_enabled && (e.type === 'mousemove' || e.type === 'pointermove') && Number(e.buttons || 0) === 0) {
                updateLightweightHoverHighlightNow(e, isHoverRecoveryActive());
            }
            if ((e.type === 'mousemove' || e.type === 'pointermove') && state.edit_mode && isSmoothEditOperationMode() && isCubeEditContextActive() && Number(e.buttons || 0) !== 0) {
                return;
            }
            // 捕获阶段阻断 Blockbench preview mousemove/pointermove 的 hover/picking。
            // 只拦截未按键移动，因此不会影响直接拖动视角。
            clearBlockbenchHoverState();
            if (Number(e.buttons || 0) !== 0 && state.settings.synthetic_drag_move && !e.__mcmo_synthetic && !e.mcmo_synthetic) {
                scheduleSyntheticDragMove(e);
            }
            stopEvent(e);
        };
        const targets = getPreviewCanvases().filter(Boolean);
        const documentOverGuard = e => {
            const type = e && e.type;
            if (type !== 'mouseover' && type !== 'pointerover') return;
            if (!state.enabled || !state.edit_mode || !isSmoothEditOperationMode() || !isCubeEditContextActive()) return;
            stopEvent(e);
        };
        ['mouseover', 'pointerover'].forEach(type => {
            safe(() => {
                document.addEventListener(type, documentOverGuard, { capture: true, passive: false });
                dom_event_cleanups.push(() => document.removeEventListener(type, documentOverGuard, { capture: true, passive: false }));
            });
        });
        ['mousemove', 'pointermove', 'mouseover', 'pointerover', 'mouseup', 'pointerup'].forEach(type => {
            targets.forEach(target => {
                safe(() => {
                    target.addEventListener(type, handler, { capture: true, passive: false });
                    dom_event_cleanups.push(() => target.removeEventListener(type, handler, { capture: true, passive: false }));
                });
            });
        });
        suppress_hover_mousemove_active = true;
        log('hover mousemove/pointermove suppressor installed on', targets.length, 'targets');
    }

    function uninstallHoverMousemoveSuppressor() {
        dom_event_cleanups.forEach(fn => safe(fn));
        dom_event_cleanups = [];
        suppress_hover_mousemove_active = false;
        setPivotMarkerHoverFeedback(false);
        invalidatePreviewCanvasCache();
    }

// ---- 06_edit_transform.js ----
    function getNativeMoveSnap(event) {
        const override = Number(state.settings.fast_move_snap) || 0;
        if (override > 0) return override;
        // Blockbench 原生移动/缩放使用 canvasGridSize(shift, ctrl)，比直接读某个 BarItem 更可靠。
        const nativeSnap = safe(() => typeof canvasGridSize === 'function'
            ? canvasGridSize(!!(event && (event.shiftKey || (typeof Pressing !== 'undefined' && Pressing.overrides && Pressing.overrides.shift))), !!(event && (event.ctrlKey || event.metaKey || (typeof Pressing !== 'undefined' && Pressing.overrides && Pressing.overrides.ctrl))))
            : 0, 0);
        if (isFinite(Number(nativeSnap)) && Number(nativeSnap) > 0) return Number(nativeSnap);
        const candidates = [
            () => typeof BarItems !== 'undefined' && BarItems.slider_snap && BarItems.slider_snap.get && BarItems.slider_snap.get(),
            () => typeof BarItems !== 'undefined' && BarItems.grid_size && BarItems.grid_size.get && BarItems.grid_size.get(),
            () => typeof Canvas !== 'undefined' && Canvas.grid_size,
            () => typeof Project !== 'undefined' && Project.grid_size,
            () => typeof settings !== 'undefined' && settings && settings.move_snap && settings.move_snap.value,
            () => typeof settings !== 'undefined' && settings && settings.grid_size && settings.grid_size.value
        ];
        for (const fn of candidates) {
            const v = Number(safe(fn, 0));
            if (isFinite(v) && v > 0) return v;
        }
        return 1;
    }

    function getCubeWorldCenter(cube) {
        const THREE = getTHREE();
        const center = new THREE.Vector3();
        if (cube && cube.mesh && cube.mesh.geometry) {
            updateCubeMeshWorldMatrix(cube);
            const geo = cube.mesh.geometry;
            if (!geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
            if (geo.boundingBox) return geo.boundingBox.getCenter(center).applyMatrix4(cube.mesh.matrixWorld);
            cube.mesh.matrixWorld.decompose(center, new THREE.Quaternion(), new THREE.Vector3());
            return center;
        }
        if (cube && Array.isArray(cube.from) && Array.isArray(cube.to)) {
            center.set((cube.from[0] + cube.to[0]) / 2, (cube.from[1] + cube.to[1]) / 2, (cube.from[2] + cube.to[2]) / 2);
        }
        return center;
    }

    function getFastMoveBaseCenter() {
        const THREE = getTHREE();
        const selectedCubes = getSelectedCubes().filter(c => c && c.mesh);
        if (!THREE || !selectedCubes.length) return new THREE.Vector3();
        const center = new THREE.Vector3();
        selectedCubes.forEach(cube => center.add(getCubeWorldCenter(cube)));
        return center.multiplyScalar(1 / selectedCubes.length);
    }

    function worldAxisVector(axis) {
        const THREE = getTHREE();
        if (!THREE) return null;
        if (axis === 'x') return new THREE.Vector3(1, 0, 0);
        if (axis === 'y') return new THREE.Vector3(0, 1, 0);
        if (axis === 'z') return new THREE.Vector3(0, 0, 1);
        return null;
    }

    function projectAxisToScreen(axis, center, event) {
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        const canvas = event && event.currentTarget;
        const vec = worldAxisVector(axis);
        if (!THREE || !camera || !canvas || !vec) return null;
        const rect = canvas.getBoundingClientRect();
        const p1 = center.clone().project(camera);
        const p2 = center.clone().add(vec).project(camera);
        const sx1 = (p1.x + 1) * 0.5 * rect.width;
        const sy1 = (-p1.y + 1) * 0.5 * rect.height;
        const sx2 = (p2.x + 1) * 0.5 * rect.width;
        const sy2 = (-p2.y + 1) * 0.5 * rect.height;
        const d = new THREE.Vector2(sx2 - sx1, sy2 - sy1);
        if (d.lengthSq() < 0.0001) return null;
        return d.normalize();
    }

    function getNativeGizmoAxis() {
        return safe(() => {
            if (typeof Transformer === 'undefined' || !Transformer) return null;
            const raw = Transformer.hoverAxis || Transformer.axis;
            if (!raw || typeof raw !== 'string') return null;
            return raw;
        }, null);
    }

    function normalizeSingleAxis(raw) {
        if (!raw || typeof raw !== 'string') return null;
        const s = raw.replace(/^N/i, '').toLowerCase();
        if (s === 'x' || s === 'y' || s === 'z') return s;
        return null;
    }

    function getActiveTransformToolMode() {
        return safe(() => {
            const toolbox = (typeof Toolbox !== 'undefined' && Toolbox && Toolbox.selected) ? Toolbox.selected : null;
            const values = [];
            if (toolbox) {
                if (toolbox.id === 'pivot_tool') return 'pivot';
                values.push(toolbox.id, toolbox.name, toolbox.tool, toolbox.transformerMode, toolbox.mode);
            }
            if (typeof BarItems !== 'undefined') {
                values.push(
                    BarItems.move_tool && BarItems.move_tool.value,
                    BarItems.resize_tool && BarItems.resize_tool.value,
                    BarItems.rotate_tool && BarItems.rotate_tool.value,
                    BarItems.transform_tool && BarItems.transform_tool.value,
                    BarItems.tool && BarItems.tool.value
                );
            }
            const v = values.filter(Boolean).join(' ').toLowerCase();

            if (v.includes('resize') || v.includes('scale') || v.includes('stretch')) return 'scale';
            if (v.includes('rotate')) return 'rotate';
            if (v.includes('pivot') || v.includes('origin')) return 'pivot';
            if (v.includes('move') || v.includes('translate')) return 'move';

            // 关键：无法确认当前工具是 move 时，不要默认当 move。
            // Blockbench 的 rotate/resize 依赖原生 pointerdown 时记录的 rotation_ref、resize handle、正负方向等状态；
            // 如果这里误判为 move，MCMO 会接管事件并走代理/合成路径，表现就是：
            // 旋转按绝对轴、resize 方向反、预览和最终结果不一致。
            // 因此未知工具一律视为 native，完全放回 Blockbench 原生路径。
            return 'native';
        }, 'native');
    }

    function getAxisIndex(axis) {
        axis = normalizeSingleAxis(axis) || axis;
        if (axis === 'x') return 0;
        if (axis === 'y') return 1;
        if (axis === 'z') return 2;
        return -1;
    }

    function chooseFastMoveAxis(event, center) {
        const configured = state.settings.fast_move_axis_lock || 'auto';
        if (configured === 'none') return null;
        if (configured === 'x' || configured === 'y' || configured === 'z') return configured;
        if (event.shiftKey) return null;
        const nativeAxis = normalizeSingleAxis(getNativeGizmoAxis());
        if (nativeAxis) return nativeAxis;
        // auto 不再在按下瞬间按“屏幕投影长度”猜轴；等鼠标真的移动几像素后，按拖动方向动态选最贴近的轴。
        return null;
    }

    function chooseFastMoveAxisFromDrag(event) {
        const THREE = getTHREE();
        if (!THREE || !event || !fast_move_start) return null;
        const configured = state.settings.fast_move_axis_lock || 'auto';
        if (configured === 'none' || event.shiftKey) return null;
        if (configured === 'x' || configured === 'y' || configured === 'z') return configured;
        const dx = Number(event.clientX) - Number(fast_move_start.eventX);
        const dy = Number(event.clientY) - Number(fast_move_start.eventY);
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 4) return null;
        const drag = new THREE.Vector2(dx / len, dy / len);
        let best = null;
        let bestScore = -Infinity;
        ['x', 'y', 'z'].forEach(axis => {
            const screenAxis = projectAxisToScreen(axis, fast_move_start.origin, fast_move_start.event || event);
            if (!screenAxis) return;
            const score = Math.abs(drag.dot(screenAxis));
            if (score > bestScore) {
                bestScore = score;
                best = axis;
                fast_move_screen_axis = screenAxis;
            }
        });
        return best;
    }

    function rayClosestParameterOnAxis(ray, axisOrigin, axisDir) {
        const THREE = getTHREE();
        if (!THREE || !ray || !axisOrigin || !axisDir) return 0;
        const d1 = ray.direction.clone().normalize();
        const d2 = axisDir.clone().normalize();
        const r = ray.origin.clone().sub(axisOrigin);
        const a = d1.dot(d1);
        const b = d1.dot(d2);
        const c = d2.dot(d2);
        const d = d1.dot(r);
        const e = d2.dot(r);
        const denom = a * c - b * b;
        if (Math.abs(denom) < 1e-6) return e / c;
        // r = ray.origin - axisOrigin。求轴参数 s 时：
        //   ray.origin + t*d1 ≈ axisOrigin + s*d2
        // 正确解是 s = (a*e - b*d) / (a*c - b*b)。
        // 旧版写成 (b*d - a*e)，符号相反，会导致快速移动沿所选轴反向移动。
        return (a * e - b * d) / denom;
    }

    function getFastMovePlane(event) {
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        if (!THREE || !camera || !event) return null;
        const selectedCubes = getSelectedCubes();
        let origin = getFastMoveBaseCenter();
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir.clone().normalize(), origin);
        const pick = getPickRayFromPointerEvent(event);
        if (!pick) return null;
        const point = new THREE.Vector3();
        if (!pick.ray.intersectPlane(plane, point)) return null;
        return { plane, point, origin };
    }

    function getFastMoveProxyResources() {
        const THREE = getTHREE();
        if (!THREE) return null;
        if (!fast_move_proxy_geometry) fast_move_proxy_geometry = new THREE.BoxGeometry(1, 1, 1);
        if (!fast_move_proxy_material) {
            // 保持材质极简：不关闭 depthTest、不启用 wireframe、不为每个 cube 新建 material。
            // 之前大量 MeshBasicMaterial({depthTest:false, transparent:true}) 在部分环境会诱发 WebGLProgram/LineBasicMaterial 编译风暴。
            fast_move_proxy_material = new THREE.MeshBasicMaterial({ color: 0x3399ff });
            fast_move_proxy_material.name = 'MCMO Fast Move Proxy Material';
        }
        if (!fast_move_proxy_edge_geometry) fast_move_proxy_edge_geometry = new THREE.EdgesGeometry(fast_move_proxy_geometry);
        if (!fast_move_proxy_edge_material) {
            fast_move_proxy_edge_material = new THREE.LineBasicMaterial({ color: 0xffffff });
            fast_move_proxy_edge_material.name = 'MCMO Fast Move Proxy Edge Material';
        }
        return {
            geometry: fast_move_proxy_geometry,
            material: fast_move_proxy_material,
            edgeGeometry: fast_move_proxy_edge_geometry,
            edgeMaterial: fast_move_proxy_edge_material
        };
    }

    function makeFastMoveProxyForBox(worldCenter, quat, size) {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        const res = getFastMoveProxyResources();
        if (!THREE || !scene || !res) return null;
        const proxy = new THREE.Mesh(res.geometry, res.material);
        proxy.name = 'MCMO Fast Move Proxy';
        proxy.position.copy(worldCenter);
        proxy.quaternion.copy(quat || new THREE.Quaternion());
        proxy.scale.set(Math.max(0.001, size.x), Math.max(0.001, size.y), Math.max(0.001, size.z));
        const edges = new THREE.LineSegments(res.edgeGeometry, res.edgeMaterial);
        edges.name = 'MCMO Fast Move Proxy Edges';
        edges.raycast = function() {};
        edges.userData.mcmo_non_interactive = true;
        edges.userData.ignore_raycast = true;
        edges.userData.no_raycast = true;
        proxy.add(edges);
        proxy.raycast = function() {};
        proxy.userData.mcmo_non_interactive = true;
        proxy.userData.ignore_raycast = true;
        proxy.userData.no_raycast = true;
        scene.add(proxy);
        return proxy;
    }

    function makeFastMoveAggregateProxy(cubes) {
        const THREE = getTHREE();
        if (!THREE || !cubes || !cubes.length) return null;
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
        return makeFastMoveProxyForBox(center, new THREE.Quaternion(), size);
    }

    function makeFastMoveProxyForCube(cube) {
        const THREE = getTHREE();
        if (!THREE || !cube || !cube.mesh || !cube.mesh.geometry) return null;
        updateCubeMeshWorldMatrix(cube);
        const geo = cube.mesh.geometry;
        if (!geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
        if (!geo.boundingBox) return null;
        const localCenter = geo.boundingBox.getCenter(new THREE.Vector3());
        const localSize = geo.boundingBox.getSize(new THREE.Vector3());
        const worldCenter = localCenter.clone().applyMatrix4(cube.mesh.matrixWorld);
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scale = new THREE.Vector3(1, 1, 1);
        cube.mesh.matrixWorld.decompose(pos, quat, scale);
        return makeFastMoveProxyForBox(worldCenter, quat, new THREE.Vector3(
            Math.max(0.001, Math.abs(localSize.x * scale.x)),
            Math.max(0.001, Math.abs(localSize.y * scale.y)),
            Math.max(0.001, Math.abs(localSize.z * scale.z))
        ));
    }

    function startFastMoveProxy(event) {
        const THREE = getTHREE();
        if (!THREE || fast_move_active) return false;
        const selectedCubes = getSelectedCubes().filter(c => c && c.mesh);
        if (!selectedCubes.length) return false;
        const planeInfo = getFastMovePlane(event);
        if (!planeInfo) return false;
        const mode = getActiveTransformToolMode();
        if (mode !== 'move') return false;
        fast_transform_mode = mode;
        fast_transform_axis_raw = getNativeGizmoAxis();
        fast_transform_last_value = 0;
        fast_move_active = true;
        edit_transform_active = true;
        fast_move_last_update_time = 0;
        fast_move_last_event = null;
        if (fast_move_update_raf) {
            fast_move_update_raf = cancelFrame(fast_move_update_raf);
        }
        fast_move_start = { eventX: event.clientX, eventY: event.clientY, event: event, plane: planeInfo.plane, point: planeInfo.point.clone(), origin: planeInfo.origin.clone(), axisStartT: 0 };
        fast_move_axis = chooseFastMoveAxis(event, fast_move_start.origin);
        if (fast_move_axis) {
            const axisDir = worldAxisVector(fast_move_axis);
            const pick = getPickRayFromPointerEvent(event);
            fast_move_start.axisStartT = pick ? rayClosestParameterOnAxis(pick.ray, fast_move_start.origin, axisDir) : 0;
            fast_move_screen_axis = projectAxisToScreen(fast_move_axis, fast_move_start.origin, event);
        }
        fast_move_last_delta = new THREE.Vector3();
        fast_move_items = [];
        fast_move_proxies = [];
        disposeLightweightHoverHighlight();
        // 快速代理拖动中才使用“完整外观”的临时合并 Mesh 作为预览载体；
        // 普通选中状态下保留真实 Cube，避免看不出哪个 Cube 被选中。
        const selectedVisibility = new Map();
        selectedCubes.forEach(cube => selectedVisibility.set(cube, cube.mesh ? cube.mesh.visible : true));
        // 快速代理拖动必须直接构建临时完整外观 Mesh，不能走普通 selection-preview 重建路径；
        // 普通路径包含选择态/隐藏态保护，某些情况下会直接返回，导致这里又退回蓝色 Box。
        disposeSelectionPreviewMesh();
        const previewMesh = buildSelectionPreviewMesh(selectedCubes);
        if (previewMesh) {
            selection_preview_mesh = previewMesh;
            selectedCubes.forEach(c => selection_preview_cubes.add(c));
            setSelectionPreviewVisible(true);
        }

        const useAggregateProxy = !selection_preview_mesh && selectedCubes.length > FAST_MOVE_PROXY_DETAIL_LIMIT;
        let aggregateProxy = useAggregateProxy ? makeFastMoveAggregateProxy(selectedCubes) : null;
        if (aggregateProxy) fast_move_proxies.push(aggregateProxy);

        selectedCubes.forEach(cube => {
            const item = {
                cube,
                from: Array.isArray(cube.from) ? cube.from.slice() : null,
                to: Array.isArray(cube.to) ? cube.to.slice() : null,
                origin: Array.isArray(cube.origin) ? cube.origin.slice() : null,
                rotation: Array.isArray(cube.rotation) ? cube.rotation.slice() : null,
                meshVisible: selectedVisibility.has(cube) ? selectedVisibility.get(cube) : (cube.mesh ? cube.mesh.visible : true)
            };
            if (aggregateProxy) {
                item.proxy = aggregateProxy;
            } else if (selection_preview_mesh) {
                // 已有完整外观 selection preview 时，不再创建蓝色 Box 代理；拖动时直接移动该预览 Mesh。
                item.proxy = null;
            } else {
                const proxy = makeFastMoveProxyForCube(cube);
                if (proxy) {
                    item.proxy = proxy;
                    fast_move_proxies.push(proxy);
                }
            }
            if (selection_preview_mesh || item.proxy) {
                if (cube.mesh) cube.mesh.visible = false;
            }
            fast_move_items.push(item);
        });
        installFastMoveDocumentListeners();
        updateFastMoveCursor();
        updateView();
        return true;
    }

    function getFastRotateWorldAxis(axis, item) {
        const THREE = getTHREE();
        if (!THREE) return null;
        axis = normalizeSingleAxis(axis) || axis || 'y';
        const local = worldAxisVector(axis);
        if (!local) return null;

        // Blockbench 的 rotate 工具不是绕全局固定 XYZ 转。
        // rotate gizmo 会按当前 rotation_ref / Transformer.rotation_ref 的世界旋转来解释 X/Y/Z，
        // 所以代理预览也必须把轴转换到当前局部/父级空间，而不是直接用 worldAxisVector。
        const q = new THREE.Quaternion();
        const ref = safe(() => (typeof Transformer !== 'undefined' && Transformer && Transformer.rotation_ref) || null, null);
        if (ref && ref.getWorldQuaternion) {
            safe(() => ref.updateMatrixWorld && ref.updateMatrixWorld(true));
            ref.getWorldQuaternion(q);
            return local.applyQuaternion(q).normalize();
        }
        if (item && item.cube && item.cube.mesh && item.cube.mesh.getWorldQuaternion) {
            updateCubeMeshWorldMatrix(item.cube);
            item.cube.mesh.getWorldQuaternion(q);
            return local.applyQuaternion(q).normalize();
        }
        return local.normalize();
    }

    function getFastRotatePreviewQuaternion(item, angleDeg) {
        const THREE = getTHREE();
        if (!THREE || !item || !item.proxy) return null;
        const raw = fast_transform_axis_raw || getNativeGizmoAxis() || 'Y';
        const axis = normalizeSingleAxis(raw) || 'y';
        const axisVec = getFastRotateWorldAxis(axis, item);
        if (!axisVec) return null;
        const base = item.proxy.userData.mcmo_base_quaternion || item.proxy.quaternion;
        // 世界/局部轴增量左乘更接近 three.js 对世界轴旋转的表现；轴本身已经由 rotation_ref 转成世界方向。
        return new THREE.Quaternion().setFromAxisAngle(axisVec, Math.degToRad(angleDeg || 0)).multiply(base);
    }

    function getFastTransformPreviewValueFromDelta(delta, event) {
        const THREE = getTHREE();
        if (!THREE || !delta) return 0;
        if (fast_transform_mode === 'rotate') {
            const dx = Number(event.clientX) - Number(fast_move_start.eventX);
            const dy = Number(event.clientY) - Number(fast_move_start.eventY);
            let angle = (dx - dy) * 0.5;
            const snap = safe(() => typeof getRotationInterval === 'function' ? getRotationInterval(event) : (event && event.ctrlKey ? 1 : 2.5), 2.5);
            if (snap > 0) angle = Math.round(angle / snap) * snap;
            return angle;
        }
        if (fast_transform_mode === 'scale') {
            const raw = String(fast_transform_axis_raw || getNativeGizmoAxis() || fast_move_axis || 'E').toUpperCase();
            let v;
            if (raw === 'E') {
                const dx = Number(event.clientX) - Number(fast_move_start.eventX);
                const dy = Number(event.clientY) - Number(fast_move_start.eventY);
                v = (dx - dy) * 0.03;
            } else {
                const axis = normalizeSingleAxis(raw) || fast_move_axis || 'x';
                v = delta[axis] || 0;
                if (raw[0] === 'N') v = -v;
            }
            const snap = getNativeMoveSnap(event);
            if (snap > 0) v = Math.round(v / snap) * snap;
            return v;
        }
        return delta.length ? delta.length() : 0;
    }

    function getFastPreviewTransformCenter() {
        const THREE = getTHREE();
        if (!THREE || !selection_preview_mesh) return null;
        if (selection_preview_mesh.geometry && selection_preview_mesh.geometry.boundingBox) {
            return selection_preview_mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(selection_preview_mesh.matrixWorld);
        }
        if (selection_preview_mesh.geometry && selection_preview_mesh.geometry.computeBoundingBox) {
            safe(() => selection_preview_mesh.geometry.computeBoundingBox());
            if (selection_preview_mesh.geometry.boundingBox) {
                return selection_preview_mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(selection_preview_mesh.matrixWorld);
            }
        }
        return selection_preview_mesh.getWorldPosition ? selection_preview_mesh.getWorldPosition(new THREE.Vector3()) : null;
    }

    function updateFastMoveCursor() {
        if (!fast_move_active || typeof Transformer === 'undefined' || !Transformer) return;
        const center = getFastPreviewTransformCenter();
        if (!center) return;
        safe(() => {
            Transformer.position.copy(center);
            Transformer.updateMatrixWorld && Transformer.updateMatrixWorld(true);
            // update() 会刷新 gizmo 缩放/朝向/高亮；传入 rotation_ref 可避免重新按隐藏的真实 cube 中心定位。
            Transformer.update && Transformer.update(Transformer.rotation_ref || undefined);
        });
        safe(() => {
            if (typeof Canvas !== 'undefined' && Canvas.pivot_marker && Canvas.pivot_marker.position) {
                Canvas.pivot_marker.position.copy(center);
                Canvas.pivot_marker.updateMatrixWorld && Canvas.pivot_marker.updateMatrixWorld(true);
            }
        });
    }

    function updateFastMoveProxy(event) {
        const THREE = getTHREE();
        if (!THREE || !fast_move_active || !fast_move_start) return;
        const pick = getPickRayFromPointerEvent(event);
        if (!pick) return;
        let delta;
        if (!fast_move_axis && (state.settings.fast_move_axis_lock || 'auto') === 'auto' && !event.shiftKey) {
            const chosen = chooseFastMoveAxisFromDrag(event);
            if (chosen) {
                fast_move_axis = chosen;
                const axisDir = worldAxisVector(fast_move_axis);
                fast_move_start.axisStartT = rayClosestParameterOnAxis(pick.ray, fast_move_start.origin, axisDir);
            }
        }
        if (fast_move_axis) {
            const axisDir = worldAxisVector(fast_move_axis);
            const t = rayClosestParameterOnAxis(pick.ray, fast_move_start.origin, axisDir);
            delta = axisDir.multiplyScalar(t - (fast_move_start.axisStartT || 0));
        } else {
            const point = new THREE.Vector3();
            if (!pick.ray.intersectPlane(fast_move_start.plane, point)) return;
            delta = point.sub(fast_move_start.point);
        }
        const snap = getNativeMoveSnap(event);
        if (snap > 0) {
            delta.set(
                Math.round(delta.x / snap) * snap,
                Math.round(delta.y / snap) * snap,
                Math.round(delta.z / snap) * snap
            );
        }
        fast_move_last_delta.copy(delta);
        fast_transform_last_value = getFastTransformPreviewValueFromDelta(delta, event);
        const updated = new Set();
        if (selection_preview_mesh && !updated.has(selection_preview_mesh)) {
            updated.add(selection_preview_mesh);
            if (!selection_preview_mesh.userData.mcmo_base_position) selection_preview_mesh.userData.mcmo_base_position = selection_preview_mesh.position.clone();
            if (!selection_preview_mesh.userData.mcmo_base_scale) selection_preview_mesh.userData.mcmo_base_scale = selection_preview_mesh.scale.clone();
            if (!selection_preview_mesh.userData.mcmo_base_quaternion) selection_preview_mesh.userData.mcmo_base_quaternion = selection_preview_mesh.quaternion.clone();
            selection_preview_mesh.position.copy(selection_preview_mesh.userData.mcmo_base_position);
            selection_preview_mesh.scale.copy(selection_preview_mesh.userData.mcmo_base_scale);
            selection_preview_mesh.quaternion.copy(selection_preview_mesh.userData.mcmo_base_quaternion);
            if (fast_transform_mode === 'scale') {
                const raw = String(fast_transform_axis_raw || getNativeGizmoAxis() || fast_move_axis || 'E').toUpperCase();
                const v = fast_transform_last_value || 0;
                if (raw === 'E') selection_preview_mesh.scale.multiplyScalar(Math.max(0.01, 1 + v * 0.1));
                else selection_preview_mesh.position.add(delta.clone().multiplyScalar(0.5));
            } else if (fast_transform_mode === 'rotate') {
                const raw = fast_transform_axis_raw || getNativeGizmoAxis() || 'Y';
                const axisVec = getFastRotateWorldAxis(normalizeSingleAxis(raw) || 'y', fast_move_items[0]);
                if (axisVec) selection_preview_mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(axisVec, Math.degToRad(fast_transform_last_value || 0)).multiply(selection_preview_mesh.userData.mcmo_base_quaternion));
            } else {
                selection_preview_mesh.position.add(delta);
            }
            selection_preview_mesh.updateMatrix && selection_preview_mesh.updateMatrix();
            selection_preview_mesh.updateMatrixWorld && selection_preview_mesh.updateMatrixWorld(true);
            updateFastMoveCursor();
        }
        fast_move_items.forEach(item => {
            if (item.proxy && !updated.has(item.proxy)) {
                updated.add(item.proxy);
                if (!item.proxy.userData.mcmo_base_position) item.proxy.userData.mcmo_base_position = item.proxy.position.clone();
                if (!item.proxy.userData.mcmo_base_scale) item.proxy.userData.mcmo_base_scale = item.proxy.scale.clone();
                if (!item.proxy.userData.mcmo_base_quaternion) item.proxy.userData.mcmo_base_quaternion = item.proxy.quaternion.clone();
                item.proxy.position.copy(item.proxy.userData.mcmo_base_position);
                item.proxy.scale.copy(item.proxy.userData.mcmo_base_scale);
                item.proxy.quaternion.copy(item.proxy.userData.mcmo_base_quaternion);
                if (fast_transform_mode === 'scale') {
                    const raw = String(fast_transform_axis_raw || getNativeGizmoAxis() || fast_move_axis || 'E').toUpperCase();
                    const v = fast_transform_last_value || 0;
                    if (raw === 'E') {
                        const factor = Math.max(0.01, 1 + v * 0.1);
                        item.proxy.scale.multiplyScalar(factor);
                    } else {
                        const axis = normalizeSingleAxis(raw) || fast_move_axis || 'x';
                        item.proxy.scale[axis] = Math.max(0.001, item.proxy.userData.mcmo_base_scale[axis] + Math.abs(v));
                        item.proxy.position.add(delta.clone().multiplyScalar(0.5));
                    }
                } else if (fast_transform_mode === 'rotate') {
                    const q = getFastRotatePreviewQuaternion(item, fast_transform_last_value || 0);
                    if (q) item.proxy.quaternion.copy(q);
                } else {
                    item.proxy.position.add(delta);
                }
            }
        });
        updateFastMoveCursor();
        updateFastMoveView();
    }

    function applyFastScaleValue(value) {
        const axisRaw = fast_transform_axis_raw || getNativeGizmoAxis() || 'E';
        const raw = String(axisRaw).toUpperCase();
        const axes = raw === 'E' ? [0, 1, 2]
            : raw.length === 2 && raw[0] !== 'N' ? [getAxisIndex(raw[0].toLowerCase()), getAxisIndex(raw[1].toLowerCase())]
            : [getAxisIndex(raw.toLowerCase())];
        const direction = raw[0] === 'N' ? -1 : 1;
        safe(() => typeof Undo !== 'undefined' && Undo.initEdit && Undo.initEdit({ elements: fast_move_items.map(i => i.cube) }));
        fast_move_items.forEach(item => {
            const cube = item.cube;
            if (!cube || !item.from || !item.to) return;
            cube.from = item.from.slice();
            cube.to = item.to.slice();
            cube.origin = item.origin ? item.origin.slice() : cube.origin;
            axes.forEach(axis => {
                if (axis < 0) return;
                if (typeof cube.resize === 'function') {
                    safe(() => cube.resize(value, axis, direction < 0, null, raw === 'E' || axes.length > 1), null);
                } else {
                    if (direction < 0) cube.from[axis] -= value;
                    else cube.to[axis] += value;
                }
            });
            safe(() => cube.mapAutoUV && cube.mapAutoUV());
            safe(() => cube.init && cube.init());
            safe(() => cube.preview_controller && cube.preview_controller.updateTransform && cube.preview_controller.updateTransform());
            safe(() => cube.preview_controller && cube.preview_controller.updateGeometry && cube.preview_controller.updateGeometry(cube));
            if (cube.mesh) cube.mesh.visible = item.meshVisible;
        });
        safe(() => typeof Canvas !== 'undefined' && Canvas.updateAll && Canvas.updateAll());
        safe(() => typeof Undo !== 'undefined' && Undo.finishEdit && Undo.finishEdit('MCMO fast resize'));
        markChunksForCubes(fast_move_items.map(i => i.cube).filter(Boolean));
        rebuildDirtyChunkMeshesPreserveRestored(fast_move_items.map(i => i.cube).filter(Boolean), true);
        setHoverRecoveryWindow();
    }

    function applyFastRotateValue(angleDeg) {
        const axis = normalizeSingleAxis(fast_transform_axis_raw || getNativeGizmoAxis()) || 'y';
        const axisIndex = getAxisIndex(axis);
        const cubes = fast_move_items.map(i => i.cube).filter(Boolean);
        if (axisIndex < 0 || !cubes.length) return;

        // 先恢复到拖动前状态，再交给 Blockbench 原生 rotateOnAxis。
        // 不能直接 cube.rotation[axis] += angle：Blockbench 的欧拉旋转会受 rotation_ref、local/global/parent space、已有旋转顺序影响。
        fast_move_items.forEach(item => {
            const cube = item.cube;
            if (!cube) return;
            if (item.from && Array.isArray(cube.from)) cube.from = item.from.slice();
            if (item.to && Array.isArray(cube.to)) cube.to = item.to.slice();
            if (item.origin && Array.isArray(cube.origin)) cube.origin = item.origin.slice();
            if (item.rotation && Array.isArray(cube.rotation)) cube.rotation = item.rotation.slice();
            if (cube.mesh) cube.mesh.visible = item.meshVisible;
            safe(() => cube.init && cube.init());
        });

        safe(() => typeof Undo !== 'undefined' && Undo.initEdit && Undo.initEdit({ elements: cubes }));
        if (typeof rotateOnAxis === 'function') {
            safe(() => rotateOnAxis(n => n + angleDeg, axisIndex));
            safe(() => typeof Canvas !== 'undefined' && Canvas.updatePositions && Canvas.updatePositions(true));
            safe(() => typeof Transformer !== 'undefined' && Transformer.updateSelection && Transformer.updateSelection());
            safe(() => typeof afterRotateOnAxis === 'function' && afterRotateOnAxis());
        } else {
            // 极少数环境没有导出 rotateOnAxis 时的保底逻辑
            fast_move_items.forEach(item => {
                const cube = item.cube;
                if (!cube || !Array.isArray(cube.rotation)) return;
                cube.rotation[axisIndex] = (item.rotation ? item.rotation[axisIndex] : 0) + angleDeg;
                cube.rotation_axis = axis;
                safe(() => cube.init && cube.init());
                safe(() => cube.preview_controller && cube.preview_controller.updateTransform && cube.preview_controller.updateTransform());
                safe(() => cube.preview_controller && cube.preview_controller.updateGeometry && cube.preview_controller.updateGeometry(cube));
            });
            safe(() => typeof Canvas !== 'undefined' && Canvas.updateAll && Canvas.updateAll());
        }
        safe(() => typeof Undo !== 'undefined' && Undo.finishEdit && Undo.finishEdit('MCMO fast rotate'));
        markChunksForCubes(cubes);
        rebuildDirtyChunkMeshesPreserveRestored(cubes, true);
        setHoverRecoveryWindow();
    }

    function applyFastMoveDelta(delta) {
        if (!delta || !fast_move_items.length) return;
        safe(() => typeof Undo !== 'undefined' && Undo.initEdit && Undo.initEdit({ elements: fast_move_items.map(i => i.cube) }));
        fast_move_items.forEach(item => {
            const cube = item.cube;
            if (!cube) return;
            if (item.from && Array.isArray(cube.from)) {
                cube.from[0] = item.from[0] + delta.x;
                cube.from[1] = item.from[1] + delta.y;
                cube.from[2] = item.from[2] + delta.z;
            }
            if (item.to && Array.isArray(cube.to)) {
                cube.to[0] = item.to[0] + delta.x;
                cube.to[1] = item.to[1] + delta.y;
                cube.to[2] = item.to[2] + delta.z;
            }
            if (item.origin && Array.isArray(cube.origin)) {
                cube.origin[0] = item.origin[0] + delta.x;
                cube.origin[1] = item.origin[1] + delta.y;
                cube.origin[2] = item.origin[2] + delta.z;
            }
            safe(() => cube.init && cube.init());
            safe(() => cube.preview_controller && cube.preview_controller.updateTransform && cube.preview_controller.updateTransform());
            if (cube.mesh) cube.mesh.visible = item.meshVisible;
        });
        safe(() => typeof Canvas !== 'undefined' && Canvas.updateAll && Canvas.updateAll());
        safe(() => typeof Undo !== 'undefined' && Undo.finishEdit && Undo.finishEdit('MCMO fast move'));
        markChunksForCubes(fast_move_items.map(i => i.cube).filter(Boolean));
        rebuildDirtyChunkMeshesPreserveRestored(fast_move_items.map(i => i.cube).filter(Boolean), true);
        setHoverRecoveryWindow();
    }

    function cleanupFastMoveProxyObjects() {
        uninstallFastMoveDocumentListeners();
        fast_move_update_raf = cancelFrame(fast_move_update_raf);
        fast_move_last_event = null;
        fast_move_proxies.forEach(proxy => safe(() => {
            if (proxy.parent) proxy.parent.remove(proxy);
        }));
        fast_move_proxies = [];
    }

    function scheduleFastMoveProxyUpdate(event) {
        if (!fast_move_active || !event) return;
        fast_move_last_event = event;
        if (fast_move_update_raf) return;
        fast_move_update_raf = requestAnimationFrame((ts) => {
            fast_move_update_raf = null;
            if (!fast_move_active || !fast_move_last_event) return;
            const fps = Math.max(30, Math.min(240, Number(state.settings.fast_move_preview_fps) || 75));
            const interval = 1000 / fps;
            if (ts - fast_move_last_update_time >= interval) {
                const e = fast_move_last_event;
                fast_move_last_event = null;
                fast_move_last_update_time = ts;
                updateFastMoveProxy(e);
            }
            if (fast_move_active && fast_move_last_event) scheduleFastMoveProxyUpdate(fast_move_last_event);
        });
    }

    function installFastMoveDocumentListeners() {
        uninstallFastMoveDocumentListeners();
        if (typeof document === 'undefined') return;
        const move = function(e) {
            if (!fast_move_active) return;
            scheduleFastMoveProxyUpdate(e);
            stopEvent(e);
        };
        const up = function(e) {
            if (!fast_move_active) return;
            finishFastMoveProxy(false);
            async_pick_suppress_until = nowMs() + Math.max(0, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0);
            stopEvent(e);
        };
        const cancel = function(e) {
            if (e && e.key === 'Escape') cancelFastMoveProxy();
        };
        if (state.settings.fast_move_use_document_pointermove) {
            document.addEventListener('mousemove', move, { capture: true, passive: false });
            document.addEventListener('pointermove', move, { capture: true, passive: false });
            fast_move_doc_cleanups.push(() => document.removeEventListener('mousemove', move, { capture: true, passive: false }));
            fast_move_doc_cleanups.push(() => document.removeEventListener('pointermove', move, { capture: true, passive: false }));
        }
        document.addEventListener('mouseup', up, { capture: true, passive: false });
        document.addEventListener('pointerup', up, { capture: true, passive: false });
        document.addEventListener('keydown', cancel, true);
        fast_move_doc_cleanups.push(() => document.removeEventListener('mouseup', up, { capture: true, passive: false }));
        fast_move_doc_cleanups.push(() => document.removeEventListener('pointerup', up, { capture: true, passive: false }));
        fast_move_doc_cleanups.push(() => document.removeEventListener('keydown', cancel, true));
    }

    function uninstallFastMoveDocumentListeners() {
        fast_move_doc_cleanups.forEach(fn => safe(fn));
        fast_move_doc_cleanups = [];
    }

    function finishFastMoveProxy(skipApply) {
        if (!fast_move_active) return;
        const delta = fast_move_last_delta ? fast_move_last_delta.clone() : null;
        const scalarValue = fast_transform_last_value || 0;
        const shouldApply = fast_transform_mode === 'move'
            ? (!skipApply && delta && delta.lengthSq && delta.lengthSq() > 0.000001)
            : (!skipApply && Math.abs(scalarValue) > 0.000001);
        cleanupFastMoveProxyObjects();
        fast_move_items.forEach(item => { if (item.cube && item.cube.mesh) item.cube.mesh.visible = item.meshVisible; });
        if (shouldApply) {
            if (fast_transform_mode === 'scale') applyFastScaleValue(scalarValue);
            else if (fast_transform_mode === 'rotate') applyFastRotateValue(scalarValue);
            else applyFastMoveDelta(delta);
        }
        const changedCubes = fast_move_items.map(item => item && item.cube).filter(Boolean);
        disposeSelectionPreviewMesh();
        fast_move_active = false;
        edit_transform_active = false;
        fast_move_start = null;
        fast_move_items = [];
        fast_move_last_delta = null;
        fast_move_axis = null;
        fast_move_screen_axis = null;
        fast_transform_mode = 'move';
        fast_transform_axis_raw = null;
        fast_transform_last_value = 0;
        if (!refreshAsyncPickIndexForCubes(changedCubes, { rebuildWhenLarge: true })) {
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }
        scheduleViewUpdate();
    }

    function cancelFastMoveProxy() {
        if (!fast_move_active) return;
        cleanupFastMoveProxyObjects();
        fast_move_items.forEach(item => { if (item.cube && item.cube.mesh) item.cube.mesh.visible = item.meshVisible; });
        disposeSelectionPreviewMesh();
        fast_move_active = false;
        edit_transform_active = false;
        fast_move_start = null;
        fast_move_items = [];
        fast_move_last_delta = null;
        fast_move_axis = null;
        fast_move_screen_axis = null;
        fast_transform_mode = 'move';
        fast_transform_axis_raw = null;
        fast_transform_last_value = 0;
        uninstallFastMoveDocumentListeners();
        scheduleViewUpdate();
    }

    function disposeFastMoveSharedResources() {
        cleanupFastMoveProxyObjects();
        safe(() => fast_move_proxy_geometry && fast_move_proxy_geometry.dispose && fast_move_proxy_geometry.dispose());
        safe(() => fast_move_proxy_material && fast_move_proxy_material.dispose && fast_move_proxy_material.dispose());
        safe(() => fast_move_proxy_edge_geometry && fast_move_proxy_edge_geometry.dispose && fast_move_proxy_edge_geometry.dispose());
        safe(() => fast_move_proxy_edge_material && fast_move_proxy_edge_material.dispose && fast_move_proxy_edge_material.dispose());
        fast_move_proxy_geometry = null;
        fast_move_proxy_material = null;
        fast_move_proxy_edge_geometry = null;
        fast_move_proxy_edge_material = null;
    }

    function handleNativeTransformClickSuppressEvent(e) {
        if (!isCubeEditContextActive()) return false;
        const mode = getActiveTransformToolMode();
        if ((e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0) {
            const overGizmo = isNativeTransformGizmoPointerDown(e, getPreviewFromEvent(e)) || !!getNativeGizmoAxis();
            if (overGizmo && mode !== 'move') {
                native_transform_click_suppress_until = nowMs() + 600;
                captureTransformGizmoRectCache(e);
                edit_transform_active = true;
                native_edit_transform_active = true;
                native_edit_transform_moved = false;
                native_edit_transform_down_x = Number(e.clientX || 0);
                native_edit_transform_down_y = Number(e.clientY || 0);
                freezeOutlinerDuringEditDrag();
                disposeLightweightHoverHighlight();
                ensureSmoothEditUIPatch();
                ensureSmoothEditVuePatch();
                if (smooth_edit_ui_patch) smooth_edit_ui_patch.dirty = true;
                extendSmoothUVSuppressWindow(1800);
                scheduleSmoothEditUIFlush(Math.max(300, Number(state.settings.defer_interface_updates_during_smooth_edit_ms) || 180));
            }
        }
        if ((e.type === 'pointermove' || e.type === 'mousemove') && Number(e.buttons || 0) !== 0 && native_edit_transform_active && mode !== 'move') {
            const dx = Number(e.clientX || 0) - native_edit_transform_down_x;
            const dy = Number(e.clientY || 0) - native_edit_transform_down_y;
            if ((dx * dx + dy * dy) >= 9) native_edit_transform_moved = true;
            edit_transform_active = true;
            native_edit_transform_active = true;
            ensureSmoothEditVuePatch();
            extendSmoothUVSuppressWindow(1800);
            scheduleEditDragPivotMarkerUpdate();
        }
        if ((e.type === 'pointerup' || e.type === 'mouseup') && native_edit_transform_active && mode !== 'move') {
            const now = nowMs();
            finalizeNativeEditInteraction(now);
            transform_gizmo_rect_cache = null;
            native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + 220);
            native_edit_transform_moved = false;
        }
        return false;
    }

    function handleExperimentalFastMoveEditEvent(e) {
        if (!isCubeEditContextActive() || !state.settings.fast_move_proxy_enabled) return false;
        const trigger = state.settings.fast_move_trigger || 'alt';
        const trigger_ok = trigger === 'always' || e.altKey;
        if ((e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0 && trigger_ok) {
            if (getActiveTransformToolMode() !== 'move') return false;
            const gizmoAxis = getNativeGizmoAxis();
            if (!gizmoAxis) return false;
            if (startFastMoveProxy(e)) {
                stopEvent(e);
                return true;
            }
        }
        if (fast_move_active && (e.type === 'mousemove' || e.type === 'pointermove')) {
            scheduleFastMoveProxyUpdate(e);
            stopEvent(e);
            return true;
        }
        if (fast_move_active && (e.type === 'pointerup' || e.type === 'mouseup' || e.type === 'click')) {
            finishFastMoveProxy(e.type === 'click');
            async_pick_suppress_until = nowMs() + Math.max(0, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0);
            stopEvent(e);
            return true;
        }
        return false;
    }

    function scheduleEditDragPivotMarkerUpdate() {
        if (edit_drag_pivot_update_raf) return;
        edit_drag_pivot_update_raf = requestAnimationFrame(() => {
            edit_drag_pivot_update_raf = null;
            if (!state.enabled || !isCubeEditContextActive()) return;
            if (!native_edit_transform_active && !edit_transform_active && !isNativeTransformInteractionActive()) return;
            const mode = getActiveTransformToolMode();
            getSelectedCubes().forEach(cube => safe(() => {
                if (!cube || !cube.mesh) return;
                if (cube.preview_controller && cube.preview_controller.updateTransform) cube.preview_controller.updateTransform(cube);
                if (mode === 'pivot' && cube.preview_controller && cube.preview_controller.updateGeometry) cube.preview_controller.updateGeometry(cube);
                updateCubeMeshWorldMatrix(cube);
            }));
            if (mode === 'rotate') {
                safe(() => {
                    if (typeof Canvas === 'undefined' || !Canvas.pivot_marker) return;
                    const marker = Canvas.pivot_marker;
                    if (marker.parent && marker.parent.updateMatrixWorld) marker.parent.updateMatrixWorld(true);
                    marker.updateMatrixWorld && marker.updateMatrixWorld(true);
                });
                safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.update && Transformer.update(Transformer.rotation_ref || undefined));
            } else {
                safe(() => typeof Canvas !== 'undefined' && Canvas.updatePivotMarker && Canvas.updatePivotMarker());
                safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.updateSelection && Transformer.updateSelection());
                safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.update && Transformer.update(Transformer.rotation_ref || undefined));
            }
            updateView();
        });
    }

    function installNativeTransformFollowListener() {
        if (native_transform_follow_cleanups.length || typeof document === 'undefined') return;
        const handleMove = function(e) {
            if (e) last_pointer_event = e;
            if (!state.enabled || !isCubeEditContextActive() || !isSmoothEditOperationMode()) return;
            if (e && (e.__mcmo_synthetic || e.mcmo_synthetic)) return;
            if (e && Number(e.buttons || 0) === 0) return;
            if (!isNativeTransformInteractionActive()) return;
            if (getActiveTransformToolMode() === 'rotate') {
                extendSmoothUVSuppressWindow(1800);
                scheduleEditDragPivotMarkerUpdate();
                return;
            }
            edit_transform_active = true;
            native_edit_transform_active = true;
            extendSmoothUVSuppressWindow(1800);
            scheduleEditDragPivotMarkerUpdate();
        };
        const handleUp = function(e) {
            if (e) last_pointer_event = e;
            if (!native_edit_transform_active && !edit_transform_active) return;
            if (e && (e.__mcmo_synthetic || e.mcmo_synthetic)) return;
            scheduleEditDragPivotMarkerUpdate();
            setTimeout(() => {
                if (!native_edit_transform_active && !edit_transform_active) return;
                finalizeNativeEditInteraction(nowMs());
            }, 0);
        };
        document.addEventListener('mousemove', handleMove, { capture: true, passive: true });
        document.addEventListener('pointermove', handleMove, { capture: true, passive: true });
        document.addEventListener('mouseup', handleUp, { capture: true, passive: true });
        document.addEventListener('pointerup', handleUp, { capture: true, passive: true });
        native_transform_follow_cleanups.push(() => document.removeEventListener('mousemove', handleMove, { capture: true, passive: true }));
        native_transform_follow_cleanups.push(() => document.removeEventListener('pointermove', handleMove, { capture: true, passive: true }));
        native_transform_follow_cleanups.push(() => document.removeEventListener('mouseup', handleUp, { capture: true, passive: true }));
        native_transform_follow_cleanups.push(() => document.removeEventListener('pointerup', handleUp, { capture: true, passive: true }));
    }

    function uninstallNativeTransformFollowListener() {
        native_transform_follow_cleanups.forEach(fn => safe(fn));
        native_transform_follow_cleanups = [];
    }

    function handleSmoothNativeEditTransformEvent(e) {
        if (!isCubeEditContextActive() || !isSmoothEditOperationMode()) return false;
        if (state.settings.fast_move_proxy_enabled || state.settings.edit_drag_throttle) return false;
        const now = nowMs();
        const leftPointerDown = (e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0;
        const hoverGizmo = !!getNativeGizmoAxis() || safe(() => {
            if (typeof Transformer === 'undefined' || !Transformer) return false;
            return !!(Transformer.hoverAxis || Transformer.hover_axis || Transformer.axis || Transformer.selectedAxis || Transformer.selected_axis);
        }, false);
        const overGizmo = leftPointerDown ? isNativeTransformGizmoPointerDown(e, getPreviewFromEvent(e)) : hoverGizmo;
        if (leftPointerDown) {
            if (overGizmo) {
                captureTransformGizmoRectCache(e);
                edit_transform_active = true;
                native_edit_transform_active = true;
                native_edit_transform_moved = false;
                native_edit_transform_down_x = Number(e.clientX || 0);
                native_edit_transform_down_y = Number(e.clientY || 0);
                freezeOutlinerDuringEditDrag();
                disposeLightweightHoverHighlight();
                ensureSmoothEditUIPatch();
                ensureSmoothEditVuePatch();
                if (smooth_edit_ui_patch) smooth_edit_ui_patch.dirty = true;
                extendSmoothUVSuppressWindow(1800);
                scheduleSmoothEditUIFlush(Math.max(300, Number(state.settings.defer_interface_updates_during_smooth_edit_ms) || 180));
            }
            return false;
        }
        if ((e.type === 'pointermove' || e.type === 'mousemove') && Number(e.buttons || 0) !== 0 && (native_edit_transform_active || isNativeTransformInteractionActive())) {
            const dx = Number(e.clientX || 0) - native_edit_transform_down_x;
            const dy = Number(e.clientY || 0) - native_edit_transform_down_y;
            if ((dx * dx + dy * dy) >= 9) native_edit_transform_moved = true;
            edit_transform_active = true;
            native_edit_transform_active = true;
            extendSmoothUVSuppressWindow(1800);
            scheduleEditDragPivotMarkerUpdate();
            return false;
        }
        if ((e.type === 'pointerup' || e.type === 'mouseup') && native_edit_transform_active) {
            finalizeNativeEditInteraction(now);
            transform_gizmo_rect_cache = null;
            native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + 220);
            native_edit_transform_moved = false;
            return false;
        }
        return false;
    }

    function finalizeLegacyEditDragThrottle(e) {
        edit_transform_active = false;
        native_edit_transform_active = false;
        async_pick_suppress_until = nowMs() + Math.min(220, Math.max(120, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0));
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        flushDeferredEditUpdates();
        const changed = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
        if (changed.length) {
            scheduleEditChunkSync(changed, state.settings.defer_chunk_sync_after_edit_ms, !isSmoothEditOperationMode());
        }
        if (!refreshAsyncPickIndexForCubes(changed, { rebuildWhenLarge: true })) {
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }
        stopEvent(e);
    }

    function handleLegacyEditDragThrottleEvent(e) {
        if (!isCubeEditContextActive() || !state.settings.edit_drag_throttle) return false;
        const buttons = Number(e.buttons || 0);
        if (e.type === 'pointerup' || e.type === 'mouseup' || buttons === 0) {
            if (edit_transform_active) {
                finalizeLegacyEditDragThrottle(e);
                return true;
            }
            return false;
        }
        if (e.type !== 'mousemove' && e.type !== 'pointermove') return false;
        if (buttons === 0) return false;
        if (getActiveTransformToolMode() !== 'move') return false;
        if (!edit_transform_active) {
            edit_transform_active = true;
            freezeOutlinerDuringEditDrag();
            tempHideUnselectedRestoredDuringEditDrag();
        }
        if (state.settings.hide_hover_highlight_during_edit_drag) disposeLightweightHoverHighlight();
        scheduleSyntheticDragMove(e, state.settings.edit_drag_mousemove_interval);
        stopEvent(e);
        return true;
    }

    function installEditDragThrottleListeners() {
        if (edit_drag_throttle_active || typeof document === 'undefined') return;
        const handler = function(e) {
            if (!isCubeEditContextActive()) return;
            if (!isPreviewCanvasEvent(e)) return;
            if (e.__mcmo_synthetic || e.mcmo_synthetic) return;
            if ((state.settings.fast_move_proxy_enabled || state.settings.edit_drag_throttle) && handleNativeTransformClickSuppressEvent(e)) return;
            if (handleExperimentalFastMoveEditEvent(e)) return;
            if (handleSmoothNativeEditTransformEvent(e)) return;
            handleLegacyEditDragThrottleEvent(e);
        };
        const targets = getPreviewCanvases().filter(Boolean);
        ['mousedown', 'pointerdown', 'mousemove', 'pointermove', 'mouseup', 'pointerup', 'click'].forEach(type => {
            targets.forEach(target => safe(() => {
                target.addEventListener(type, handler, { capture: true, passive: false });
                edit_event_cleanups.push(() => target.removeEventListener(type, handler, { capture: true, passive: false }));
            }));
        });
        edit_drag_throttle_active = true;
        installEditUpdateDeferPatch();
        log('edit drag throttle installed on', targets.length, 'targets');
    }

    function uninstallEditDragThrottleListeners() {
        edit_event_cleanups.forEach(fn => safe(fn));
        edit_event_cleanups = [];
        edit_drag_throttle_active = false;
        edit_transform_active = false;
        native_edit_transform_active = false;
        edit_drag_pivot_update_raf = cancelFrame(edit_drag_pivot_update_raf);
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        cancelFastMoveProxy();
        flushDeferredEditUpdates();
    }

    function tempHideUnselectedRestoredDuringEditDrag() {
        if (!state.settings.hide_unselected_restored_during_edit_drag) return;
        edit_drag_temp_hidden_cubes.clear();
        const selectedSet = new Set(getEffectiveSelectedCubesForMCMO());
        if (typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return;
        Cube.all.forEach(cube => {
            if (!cube || selectedSet.has(cube)) return;
            if (!state.hidden_cubes.has(cube) && render_state_map.has(cube) && cube.mesh) {
                safe(() => {
                    cube.mesh.visible = false;
                    if (cube.mesh.raycast) cube.mesh.raycast = function() {};
                    edit_drag_temp_hidden_cubes.add(cube);
                });
            }
        });
    }

    function restoreTempHiddenDuringEditDrag() {
        if (!edit_drag_temp_hidden_cubes || !edit_drag_temp_hidden_cubes.size) return;
        edit_drag_temp_hidden_cubes.forEach(cube => safe(() => {
            if (!cube || !cube.mesh) return;
            // 只恢复“仍然处于真实恢复状态”的 Cube。已经被 hideCube 收回的不要强行 visible=true，
            // 避免选择变化/取消选择/导航恢复交错时出现错误可见或错误隐藏。
            if (!state.hidden_cubes.has(cube) && render_state_map.has(cube)) cube.mesh.visible = true;
        }));
        edit_drag_temp_hidden_cubes.clear();
        scheduleViewUpdate();
    }

    function installEditUpdateDeferPatch() {
        if (edit_update_defer_patch) return;
        const patch = { items: [], dirty: false };
        function wrap(obj, key) {
            if (!obj || typeof obj[key] !== 'function') return;
            const original = obj[key];
            obj[key] = function() {
                if (state.enabled && isCubeEditContextActive() && edit_transform_active && state.settings.defer_ui_updates_during_edit_drag) {
                    patch.dirty = true;
                    return;
                }
                return original.apply(this, arguments);
            };
            patch.items.push({ obj, key, original });
        }
        safe(() => {
            if (typeof Outliner !== 'undefined') {
                wrap(Outliner, 'update');
                wrap(Outliner, 'updateSelection');
            }
            // 注意：不要 patch Canvas.updateAll/updateView/updateSelection。
            // 上一版延后 Canvas 刷新会导致“拖动时看不到过程，松手后才完成编辑”。
            // 这里仅延后大纲/选择面板类 UI 刷新，真实 cube mesh 仍由 Blockbench 正常实时更新。
        });
        edit_update_defer_patch = patch;
        log('edit update defer patch installed', patch.items.length);
    }

    function uninstallEditUpdateDeferPatch() {
        if (!edit_update_defer_patch) return;
        edit_update_defer_patch.items.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        edit_update_defer_patch = null;
    }

    function flushDeferredEditUpdates() {
        const patch = edit_update_defer_patch;
        if (!patch || !patch.dirty) return;
        patch.dirty = false;
        if (isSmoothEditOperationMode()) {
            scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
            scheduleViewUpdate();
        } else {
            safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
            updateView();
        }
    }

    function getModelScalerSelectedCubes() {
        return Array.from(new Set(safe(() => {
            const outlinerSelected = (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) ? Outliner.selected : [];
            return outlinerSelected.filter(obj => {
                if (!obj) return false;
                if (typeof Cube !== 'undefined' && obj instanceof Cube) return true;
                return obj.type === 'cube' || obj.constructor && obj.constructor.name === 'Cube';
            });
        }, [])));
    }

    function prepareModelScalerForMCMO() {
        if (!state.enabled || display_mode_native_bypass_active || isDisplayModeActive()) return [];
        const cubes = getModelScalerSelectedCubes();
        if (!cubes.length) return [];
        state.edit_mode = true;
        disposeSelectionPreviewMesh();
        restorePreviouslyRestoredCubesExcept(cubes);
        cubes.forEach(cube => {
            if (cube && state.hidden_cubes && state.hidden_cubes.has(cube)) restoreCube(cube);
        });
        syncSelectedCubesNativeShellNow(cubes);
        setHoverRecoveryWindow();
        return cubes;
    }

    function finishModelScalerForMCMO(cubes, didApply) {
        if (!state.enabled || !cubes || !cubes.length) return;
        const list = Array.from(new Set(cubes)).filter(cube => cube && cube.mesh);
        if (!list.length) return;
        state.edit_mode = true;
        edit_transform_active = false;
        native_edit_transform_active = false;
        native_edit_transform_moved = false;
        transform_gizmo_rect_cache = null;
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        list.forEach(clearCubeHighlightResidue);
        if (didApply) {
            scheduleEditChunkSync(list, state.settings.defer_chunk_sync_after_edit_ms, false, { keepPickIndex: true });
            refreshAsyncPickIndexForCubes(list);
            scheduleMCMOUVStaticLayoutRefresh(true, true);
        }
        setHoverRecoveryWindow();
        scheduleViewUpdate();
    }

    function installModelScalerCompatPatch() {
        if (model_scaler_action_patch) return;
        const scaleAction = safe(() => typeof BarItems !== 'undefined' && BarItems.scale, null);
        const dialog = safe(() => typeof ModelScaler !== 'undefined' && ModelScaler && ModelScaler.dialog, null);
        if (!scaleAction || typeof scaleAction.click !== 'function' || !dialog) return;
        const patch = {
            action: scaleAction,
            originalClick: scaleAction.click,
            dialog,
            originalConfirm: dialog.onConfirm,
            originalCancel: dialog.onCancel,
            cubes: []
        };
        scaleAction.click = function() {
            patch.cubes = prepareModelScalerForMCMO();
            const result = patch.originalClick.apply(this, arguments);
            if (!patch.cubes.length) {
                const selectedAfterNativeOpen = prepareModelScalerForMCMO();
                if (selectedAfterNativeOpen.length) patch.cubes = selectedAfterNativeOpen;
            }
            return result;
        };
        if (typeof dialog.onConfirm === 'function') {
            dialog.onConfirm = function() {
                const cubes = patch.cubes && patch.cubes.length ? patch.cubes.slice() : prepareModelScalerForMCMO();
                const result = patch.originalConfirm.apply(this, arguments);
                setTimeout(() => finishModelScalerForMCMO(cubes, true), 0);
                patch.cubes = [];
                return result;
            };
        }
        if (typeof dialog.onCancel === 'function') {
            dialog.onCancel = function() {
                const cubes = patch.cubes && patch.cubes.length ? patch.cubes.slice() : getModelScalerSelectedCubes();
                const result = patch.originalCancel.apply(this, arguments);
                setTimeout(() => finishModelScalerForMCMO(cubes, false), 0);
                patch.cubes = [];
                return result;
            };
        }
        model_scaler_action_patch = patch;
    }

    function uninstallModelScalerCompatPatch() {
        if (!model_scaler_action_patch) return;
        const patch = model_scaler_action_patch;
        safe(() => {
            if (patch.action && patch.originalClick) patch.action.click = patch.originalClick;
            if (patch.dialog && patch.originalConfirm) patch.dialog.onConfirm = patch.originalConfirm;
            if (patch.dialog && patch.originalCancel) patch.dialog.onCancel = patch.originalCancel;
        });
        model_scaler_action_patch = null;
    }

// ---- 07_mesh_runtime.js ----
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

// ---- 08_model_lifecycle.js ----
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

// ---- 09_ui_actions.js ----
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
            description: '合并 Cube 预览渲染，降低大模型视口卡顿',
            icon: 'view_in_ar',
            category: 'tools',
            click: () => runMCMOCommand('Optimize', () => optimizeModel(false))
        });
        const restore_action = registerAction('mcmo_restore_model', {
            name: '恢复 Cube 渲染',
            description: '删除优化代理 Mesh，恢复原生 Cube 渲染',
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

// ---- 10_plugin_register.js ----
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
        description: '面向大量 Cube 模型的视口性能优化插件。通过代理 Mesh、按需恢复、UV 面板性能模式和 4.12 兼容同步，降低查看、选择和编辑时的卡顿。',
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
