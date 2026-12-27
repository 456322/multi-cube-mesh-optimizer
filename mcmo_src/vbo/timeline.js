    let removeTimelinePatch = null;

    // The playhead and timestamp live on the timeline panel. Give the two
    // native keyframe strips their own render watchers so a playback tick
    // need not rebuild the diamonds, icons, events or collapsed-track dots.
    function patchTimeline(vm) {
        const options = vm?.$options;
        const template = options?.template;
        const body = vm?.$refs?.timeline_body;
        if (!body || typeof template !== 'string' || Vue.compile(template).render !== options.render ||
            typeof ResizeObserver !== 'function') return;

        const marker = '<div class="keyframe_section" v-if="!graph_editor_open">';
        const loop = 'v-for="keyframe in animator[channel]"';
        const strips = template.match(/<div class="keyframe_section" v-if="!graph_editor_open">(?:(?!<\/div>)[\s\S])*?<\/div>\s*(?:<\/template>\s*)?<\/div>/g);
        if (strips?.length !== 2 || !strips.every(s => s.includes(loop)) ||
            !strips[0].includes('in animator.channels') || !strips[1].includes('dragKeyframes(keyframe,')) return;
        const original = options.render;
        const components = options.components;
        if (components['mcmo-track'] || components['mcmo-summary']) return;
        const attrs = ':animator="animator" :size="size" :page="Math.floor(scroll_left / 256)"';
        const replacement = template
            .replace(strips[0], '<mcmo-summary v-if="!graph_editor_open" ' + attrs + '></mcmo-summary>')
            // Waveforms can start well before the viewport and finish inside it.
            // Keep the complete sound strip under its original render watcher.
            .replace(strips[1], '<mcmo-track v-if="!graph_editor_open && channel !== \'sound\'" :channel="channel" ' +
                attrs + '></mcmo-track>' + strips[1].replace('v-if=', 'v-else-if='));
        const compiled = Vue.compile(replacement);
        if (compiled.staticRenderFns.length !== options.staticRenderFns.length) return;

        const viewport = Vue.observable({width: body.clientWidth});
        function makeStrip(source) {
            const inner = source.replace(marker, '<div class="keyframe_section">')
                .replace(loop, 'v-for="keyframe in visibleKeys(channel)" :key="keyframe.uuid"');
            const strip = Vue.compile(inner);
            return Vue.extend({
                props: ['animator', 'channel', 'size', 'page'],
                render: strip.render,
                staticRenderFns: strip.staticRenderFns,
                computed: {
                    channels() { return vm.channels; },
                    waveforms() { return vm.waveforms; }
                },
                methods: {
                    getColor(index) { return vm.getColor(index); },
                    tl(key) { return vm.tl(key); },
                    getWaveformPoints(samples, size) { return vm.getWaveformPoints(samples, size); },
                    dragKeyframes(keyframe, event) { return vm.dragKeyframes(keyframe, event); },
                    visibleKeys(channel) {
                        const keys = this.animator[channel];
                        if (!keys?.length || !viewport.width || !(this.size > 0)) return keys;
                        // Work in 256px increments, with one extra page on each
                        // side. Retain selected keys for showInTimeline and drag.
                        const start = (this.page - 1) * 256 / this.size;
                        const end = ((this.page + 2) * 256 + viewport.width) / this.size;
                        return keys.filter(k => k.selected || (k.time >= start && k.time <= end));
                    }
                }
            });
        }
        const summary = makeStrip(strips[0]);
        const track = makeStrip(strips[1]);
        const observer = new ResizeObserver(() => { viewport.width = body.clientWidth; });
        observer.observe(body);
        function render(h) {
            if (components['mcmo-track'] !== track || components['mcmo-summary'] !== summary ||
                this.graph_editor_open) return original.call(this, h);
            return compiled.render.call(this, h);
        }
        components['mcmo-summary'] = summary;
        components['mcmo-track'] = track;
        options.render = render;
        vm.$forceUpdate();
        return () => {
            observer.disconnect();
            if (options.render === render) options.render = original;
            if (components['mcmo-track'] === track) delete components['mcmo-track'];
            if (components['mcmo-summary'] === summary) delete components['mcmo-summary'];
            if (!vm._isDestroyed) vm.$forceUpdate();
        };
    }

    function syncTimeline() {
        const wanted = state.enabled && state.settings.timeline_elements;
        if (!wanted && removeTimelinePatch) {
            removeTimelinePatch();
            removeTimelinePatch = null;
        }
        if (wanted && !removeTimelinePatch && typeof Vue !== 'undefined' &&
            Vue.version.startsWith('2.') && Vue.compile && typeof Timeline !== 'undefined') {
            removeTimelinePatch = safe(() => patchTimeline(Timeline.vue));
        }
    }
