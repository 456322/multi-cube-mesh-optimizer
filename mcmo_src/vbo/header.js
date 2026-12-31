(function() {
    'use strict';

    const PLUGIN_ID = 'multi_cube_mesh_optimizer';
    const VERSION = '2.2';
    const enabledProjects = new WeakSet();
    const listeners = [];
    const bufferListeners = [];
    const state = {
        enabled: false,
        usingBuffers: false,
        last_cube_count: 0,
        last_chunk_count: 0,
        settings: {
            floating_controls_enabled: true,
            elapsed_fps: true,
            adaptive_render: false,
            group_batches: true,
            frustum_culling: true,
            bulk_transform: true,
            cube_hover: true,
            vue_panels: true,
            resize_preview: true,
            timeline_elements: true,
            uv_panel_enabled_when_optimized: true,
            uv_panel_selected_cube_limit: 5
        }
    };

    function safe(fn, fallback) {
        try {
            return fn();
        } catch (error) {
            console.warn('[MCMO]', error);
            return fallback;
        }
    }

    function quick(message) {
        Blockbench.showQuickMessage(message, 2400);
    }

    function cancelTimer(timer) {
        if (timer != null) clearTimeout(timer);
        return null;
    }

    function cancelFrame(frame) {
        if (frame != null) cancelAnimationFrame(frame);
        return null;
    }

    function getMCMOProjectKey() {
        return typeof Project !== 'undefined' ? Project : null;
    }

    function listen(target, event, callback, cleanups = listeners) {
        if (!target || typeof target.on !== 'function') return;
        const binding = target.on(event, callback);
        cleanups.push(() => {
            if (binding && typeof binding.delete === 'function') binding.delete();
            else target.removeListener(event, callback);
        });
    }
