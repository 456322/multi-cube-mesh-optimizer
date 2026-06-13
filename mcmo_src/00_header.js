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
