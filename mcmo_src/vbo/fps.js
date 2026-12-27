    // Measure completed draws once per loop. Keep a separate clock for
    // main-thread stalls so skipped preview passes never look like a freeze.
    class FrameRateMeter {
        constructor() {
            this.reset();
        }

        reset() {
            this.start = this.previous = this.lastTick = null;
            this.frames = this.longest = 0;
            this.period = 500;
            this.lastStall = null;
            this.sample = null;
        }

        frame(now, drawn = true) {
            if (this.lastTick !== null && now < this.lastTick) this.reset();
            const tickGap = this.lastTick === null ? 0 : now - this.lastTick;
            this.lastTick = now;
            if (tickGap >= 250) this.lastStall = {at: now, ms: tickGap};
            if (!drawn) return;
            if (this.previous === null) {
                this.start = this.previous = now;
                return;
            }
            const gap = now - this.previous;
            const stalled = this.lastStall && this.lastStall.at > this.previous;
            this.previous = now;
            this.frames++;
            if (gap > this.longest) this.longest = gap;
            const elapsed = now - this.start;
            if (!stalled && elapsed < this.period) return;

            // Include the entire foreground stall in the interrupted sample.
            // End it immediately so recovery starts from the first new frame.
            this.sample = {
                fps: this.frames * 1000 / elapsed,
                frames: this.frames,
                elapsedMs: elapsed,
                longestFrameMs: this.longest,
                recentStallMs: this.lastStall && now - this.lastStall.at < 3000 ? this.lastStall.ms : 0
            };
            this.start = now;
            this.frames = this.longest = 0;
            this.period = stalled ? 250 : 500;
            return this.sample;
        }
    }

    let frameRateDisplay = null;

    function createFrameRateDisplay() {
        const meter = new FrameRateMeter();
        const cleanup = [];
        const node = document.createElement('div');
        node.id = 'mcmo_fps_counter';
        node.className = 'f_right';
        node.style.cssText = 'min-width:8ch;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums';
        let native, display, label, context, readout, painted;
        let detail = '等待预览渲染';
        // Chromium invalidates [title] rules even if only the tooltip changed.
        // Publish the current sample when a user actually enters the counter.
        function showDetails() { node.title = detail; }
        node.addEventListener('pointerenter', showDetails);
        node.addEventListener('focus', showDetails);

        // Text replacement in the flex item can invalidate the work-screen
        // grid, including every expanded outliner row. Keep the counter's
        // box stable and update only its pixels while panels are optimized.
        function showRate(text) {
            if (!state.enabled || !state.settings.vue_panels || !node.isConnected) {
                if (node.firstChild === label || node.textContent !== text) node.textContent = text;
                return;
            }
            if (!label) {
                label = document.createElement('canvas');
                label.style.cssText = 'display:block;width:4.25em;height:1.5em;height:1lh;image-rendering:auto';
                label.setAttribute('role', 'img');
                // Keep textContent readable without replacing a canvas child
                // and dirtying the document's layout tree on every sample.
                const fallback = document.createElement('span');
                fallback.hidden = true;
                readout = document.createTextNode('');
                fallback.append(readout);
                label.append(fallback);
                context = label.getContext('2d');
                label.addEventListener('contextrestored', () => { painted = null; });
            }
            if (!context || context.isContextLost?.()) {
                painted = null;
                node.textContent = text;
                return;
            }
            if (label.parentNode !== node) node.replaceChildren(label);
            const css = getComputedStyle(node);
            const scale = window.devicePixelRatio;
            const width = Math.ceil(parseFloat(css.fontSize) * 4.25 * scale);
            const height = Math.ceil((parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.5) * scale);
            const font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
            const color = css.color;
            if (readout.data === text && painted?.font === font && painted.color === color &&
                painted.scale === scale && label.width === width && label.height === height) return;
            if (label.width !== width) label.width = width;
            if (label.height !== height) label.height = height;
            context.setTransform(scale, 0, 0, scale, 0, 0);
            context.clearRect(0, 0, width / scale, height / scale);
            context.font = font;
            context.textAlign = 'right';
            context.textBaseline = 'middle';
            context.fillStyle = color;
            context.fillText(text, width / scale, height / scale / 2, width / scale);
            painted = {font, color, scale};
            if (readout.data !== text) {
                readout.data = text;
                label.setAttribute('aria-label', text);
            }
        }

        function detach() {
            node.remove();
            if (native && native.style.display === 'none') native.style.display = display;
            native = null;
        }
        function mount() {
            if (node.isConnected && native?.isConnected) return;
            detach();
            const bar = document.getElementById('status_bar');
            if (!bar) return;
            // 4.12 uses an unlabelled div immediately before the sidebar toggle.
            const toggles = bar.querySelectorAll(':scope > .sidebar_toggle_button');
            const legacy = toggles[toggles.length - 1]?.previousElementSibling;
            native = bar.querySelector('.fps_counter_display') ||
                (legacy?.classList.contains('f_right') && /^(?:\d+\s*)?FPS$/.test(legacy.textContent.trim()) ? legacy : null);
            if (!native || native.parentNode !== bar) return;
            display = native.style.display;
            native.style.display = 'none';
            bar.insertBefore(node, native);
            positionFloatingWidget();
        }
        function reset() {
            meter.reset();
            node.textContent = '— FPS';
            node.style.color = '';
            detail = '等待预览渲染';
            showDetails();
        }
        function rendered() {
            if (document.hidden) return;
            const drawn = !previewScheduler?.skippedTick || previewScheduler.drewTick;
            const sample = meter.frame(performance.now(), drawn);
            if (!sample) return;
            mount();
            const {fps, frames, elapsedMs, longestFrameMs, recentStallMs} = sample;
            const rate = fps < 10 ? fps.toFixed(1) : Math.round(fps);
            node.style.color = recentStallMs ? 'var(--color-warning, #eead55)' : '';
            showRate(rate + ' FPS');
            detail = frames + ' 个帧间隔共 ' + elapsedMs.toFixed(1) + ' ms，最长 ' +
                longestFrameMs.toFixed(1) + ' ms' +
                (recentStallMs ? '\n最近一次长帧 ' + recentStallMs.toFixed(1) + ' ms' : '');
            if (!label?.isConnected || node.matches(':hover, :focus')) showDetails();
        }
        function focusChanged() {
            if (!settings.background_rendering?.value) reset();
        }
        reset();
        mount();
        listen(Blockbench, 'render_frame', rendered, cleanup);
        listen(Blockbench, 'select_project unselect_project', reset, cleanup);
        document.addEventListener('visibilitychange', reset);
        window.addEventListener('blur', focusChanged);
        window.addEventListener('focus', focusChanged);
        return {
            stats() { return meter.sample && {...meter.sample}; },
            dispose() {
                for (const dispose of cleanup) safe(dispose);
                node.removeEventListener('pointerenter', showDetails);
                node.removeEventListener('focus', showDetails);
                document.removeEventListener('visibilitychange', reset);
                window.removeEventListener('blur', focusChanged);
                window.removeEventListener('focus', focusChanged);
                detach();
            }
        };
    }

    function removeFrameRate() {
        frameRateDisplay?.dispose();
        frameRateDisplay = null;
    }

    function syncFrameRate() {
        if (!state.settings.elapsed_fps) return removeFrameRate();
        if (!frameRateDisplay && typeof document !== 'undefined') {
            frameRateDisplay = safe(createFrameRateDisplay);
        }
    }
