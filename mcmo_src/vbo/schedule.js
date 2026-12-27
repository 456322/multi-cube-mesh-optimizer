    const idleInterval = 100;
    const activeInterval = 1000 / 60;

    class ScalePreviewDraw {
        constructor(binding, bulk) {
            this.binding = binding;
            this.bulk = bulk;
            this.revision = this.submitted = 0;
            this.frame = null;
            this.nextFrame = () => {
                this.frame = null;
                this.enqueue();
            };
            this.run = () => {
                this.queued = false;
                if (this.revision === this.submitted) return;
                try {
                    if (!this.canDraw()) return;
                    // Limit extra WebGL submissions to one per display tick.
                    // The ordinary render can consume any pending update first.
                    this.frame = requestAnimationFrame(this.nextFrame);
                    this.drawing = true;
                    binding.renderer.render(Canvas.scene, binding.preview.camera);
                } catch (error) {
                    cancelScaleDraw(binding, bulk);
                    console.warn('[MCMO] 缩放预览已恢复常规绘制', error);
                } finally {
                    this.drawing = false;
                }
            };
        }

        canDraw() {
            const {binding, bulk} = this;
            const {cache, preview, renderer} = binding;
            return binding.scaleDraw === this && !binding.disabled && !binding.rendering &&
                renderers.size === 1 && renderers.get(renderer) === binding && renderer.render === binding.render &&
                Preview.selected === preview && preview.renderer === renderer && preview.canvas.isConnected && !preview.offscreen &&
                Mode.selected?.id === 'edit' && state.settings.bulk_transform && state.settings.group_batches &&
                Dialog.open === ModelScaler.dialog && Undo.current_save && !Transformer.dragging &&
                !document.hidden && (settings.background_rendering?.value || document.hasFocus()) &&
                !Prop.recording && !renderer.xr?.isPresenting && renderer.autoClear &&
                !(preview.isOrtho && Canvas.scene.background?.isCubeTexture) &&
                !preview.controls.autoRotate && !preview.controls.unlinked && !renderer.getContext().isContextLost() &&
                binding.usingBuffers && cache?.bulkActive && cache.bulk === bulk && cache.scaleRequested &&
                !cache.rebuild && !cache.previewChanged() && cache.records.size === Project.elements.length &&
                !cache.dirty.size && !cache.selectionDirty.size && !cache.removed.size &&
                bulk.sliderPreview && bulk.revision === cache.nativeCubeRevision && !bulk.invalid &&
                !bulk.upload && !bulk.refresh && !bulk.layout && !bulk.sizesChanged && !bulk.changed.size &&
                canRenderBuffers(binding, Canvas.scene, preview.camera);
        }

        enqueue() {
            if (this.queued || this.frame != null || this.revision === this.submitted) return;
            this.queued = true;
            queueMicrotask(this.run);
        }
    }

    function requestScaleDraw(binding, bulk) {
        if (!binding || !bulk?.sliderPreview) return;
        let draw = binding.scaleDraw;
        if (draw?.bulk !== bulk) {
            cancelScaleDraw(binding);
            binding.scaleDraw = draw = new ScalePreviewDraw(binding, bulk);
        }
        draw.revision++;
        draw.enqueue();
    }

    function cancelScaleDraw(binding, bulk) {
        const draw = binding?.scaleDraw;
        if (!draw || (bulk && draw.bulk !== bulk)) return;
        binding.scaleDraw = null;
        if (draw.frame != null) cancelAnimationFrame(draw.frame);
    }

    // Only the ordinary animation loop may reuse the previous canvas. The
    // native preview still updates OrbitControls before we decide at WebGL
    // submission time. Explicit draws, including screenshot passes, stay live.
    class PreviewSchedule {
        constructor(owner, binding) {
            this.owner = owner;
            this.binding = binding;
            this.position = new THREE.Vector3();
            this.rotation = new THREE.Quaternion();
            this.target = new THREE.Vector3();
            this.projection = new THREE.Matrix4();
            this.lastDraw = this.activeUntil = this.movingUntil = -Infinity;
            this.wake = () => { this.dirty = true; };
            this.cleanup = [];
            const {preview} = binding;
            const original = preview.render;
            const own = Object.prototype.hasOwnProperty.call(preview, 'render');
            const entry = this;
            function render() {
                if (!owner.inTick || entry.tick === owner.tick || this !== preview || binding.schedule !== entry ||
                    preview.render !== render || Preview.prototype.render !== original || arguments.length) {
                    return original.apply(this, arguments);
                }
                entry.tick = owner.tick;
                entry.inside = true;
                entry.mode = 'native';
                try {
                    return original.call(this);
                } finally {
                    entry.inside = entry.skipCSS = false;
                }
            }
            preview.render = render;
            this.cleanup.push(() => {
                if (preview.render !== render) return;
                if (own) preview.render = original;
                else delete preview.render;
            });
            for (const type of ['mousemove', 'mouseleave', 'wheel', 'webglcontextlost', 'webglcontextrestored']) {
                preview.canvas.addEventListener(type, this.wake, {passive: true});
                this.cleanup.push(() => preview.canvas.removeEventListener(type, this.wake));
            }
        }

        skip(camera) {
            const {owner, binding} = this;
            const {preview, renderer, cache} = binding;
            const {canvas, controls} = preview;
            this.audited = false;
            if (!cache || !binding.usingBuffers || cache.root !== Project.model_3d ||
                cache.scene !== Canvas.scene || cache.records.size !== Project.elements.length ||
                cache.rebuild || cache.mode !== Project.view_mode || cache.previewChanged?.() ||
                preview.offscreen || preview.renderer !== renderer || renderer.render !== binding.render ||
                (preview.css_renderer && preview.css_renderer.render !== binding.cssRender) ||
                !renderer.autoClear || (preview.isOrtho && Canvas.scene.background?.isCubeTexture) ||
                controls.autoRotate || controls.unlinked || Transformer.dragging || Undo.current_save ||
                !hoverTools.has(Toolbox.selected?.id) || typeof Transformer.was_visible !== 'undefined' ||
                (typeof TextureAnimator !== 'undefined' && TextureAnimator.isPlaying) ||
                (WinterskyScene.space?.parent && WinterskyScene.emitters?.length) ||
                (typeof Prop !== 'undefined' && Prop.recording) ||
                document.getElementById('gif_recording_frame')) {
                this.dirty = true;
                return false;
            }

            // Keep polling for unannounced mesh edits even while the canvas
            // rests. A controller notification always bypasses this cadence.
            if (owner.audit) cache.auditChanges();
            this.audited = true;
            const now = owner.now;
            const moved = this.camera !== camera || this.layers !== camera.layers.mask ||
                this.position.distanceToSquared(camera.position) > 1e-18 ||
                1 - Math.abs(this.rotation.dot(camera.quaternion)) > 1e-14 ||
                this.target.distanceToSquared(controls.target) > 1e-18 ||
                !this.projection.equals(camera.projectionMatrix);
            // ViewOptionsDialog can call Setting.set directly without an
            // update_settings event. Check the visible switches before idling.
            const options = +!!settings.grids?.value | (!!settings.ground_plane?.value << 1) |
                (!!settings.shading?.value << 2) | (!!Canvas.show_gizmos << 3) |
                (!!Canvas.show_element_markers << 4) | (!!settings.seethrough_outline?.value << 5);
            const changed = moved || this.dirty || this.revision !== owner.revision || this.options !== options ||
                cache.dirty.size || cache.selectionDirty.size || cache.removed.size || this.width !== canvas.width || this.height !== canvas.height ||
                this.selected !== Preview.selected || this.background !== Canvas.scene.background ||
                this.tool !== Toolbox.selected || this.axis !== Transformer.hoverAxis;
            if (changed) this.activeUntil = now + 120;
            // Chromium can drop its RAF rate after a single missed swap.
            // Keep submitting while orbiting, including gaps between inputs.
            if (moved) this.movingUntil = now + 80;
            const moving = now < this.movingUntil;
            const active = now < this.activeUntil;
            this.mode = moving ? 'moving' : active ? 'active' : 'idle';
            if (!moving && !changed && now - this.lastDraw < (active ? activeInterval : idleInterval)) {
                this.skipCSS = true;
                owner.skippedTick = true;
                owner.stats.skipped++;
                if (preview === Preview.selected) owner.stats.mode = this.mode;
                return true;
            }
            this.dirty = false;
            this.options = options;
            this.revision = owner.revision;
            this.camera = camera;
            this.position.copy(camera.position);
            this.rotation.copy(camera.quaternion);
            this.target.copy(controls.target);
            this.projection.copy(camera.projectionMatrix);
            this.layers = camera.layers.mask;
            this.width = canvas.width;
            this.height = canvas.height;
            this.selected = Preview.selected;
            this.background = Canvas.scene.background;
            this.tool = Toolbox.selected;
            this.axis = Transformer.hoverAxis;
            return false;
        }

        submitted() {
            this.lastDraw = this.owner.now;
            this.owner.stats.draws++;
            if (this.binding.preview === Preview.selected) this.owner.stats.mode = this.mode;
        }

        dispose() {
            this.binding.schedule = null;
            for (const fn of this.cleanup) safe(fn);
        }
    }

    class PreviewScheduler {
        constructor() {
            this.cleanup = [];
            this.stats = {mode: 'native', draws: 0, skipped: 0};
            this.revision = 0;
            this.tick = 0;
            this.nextAudit = 0;
            this.wake = () => { this.revision++; };
        }

        install() {
            const owner = this;
            // In BB 4.12–5.2 this is the final call in animate() immediately
            // before iterating the connected previews. TickUpdates.Run is
            // also used manually by plugins and must not arm frame skipping.
            const scene = WinterskyScene;
            const run = scene.updateFacingRotation;
            const own = Object.prototype.hasOwnProperty.call(scene, 'updateFacingRotation');
            function beforePreviews(camera) {
                const result = run.apply(this, arguments);
                if (owner !== previewScheduler || scene.updateFacingRotation !== beforePreviews ||
                    this !== scene || camera !== Preview.selected?.camera) return result;
                owner.inTick = true;
                owner.tick++;
                owner.skippedTick = owner.drewTick = false;
                owner.now = performance.now();
                owner.audit = owner.now >= owner.nextAudit;
                if (owner.audit) owner.nextAudit = owner.now + activeInterval;
                // Clear the counters after every render_frame listener has
                // run, even when a plugin interrupts the normal loop.
                queueMicrotask(owner.endTick);
                return result;
            }
            this.endTick = () => { this.inTick = this.skippedTick = this.drewTick = false; };
            scene.updateFacingRotation = beforePreviews;
            this.cleanup.push(() => {
                if (scene.updateFacingRotation !== beforePreviews) return;
                if (own) scene.updateFacingRotation = run;
                else delete scene.updateFacingRotation;
            });
            listen(Blockbench, 'update_view update_visibility update_selection update_settings update_scene_shading ' +
                'select_preview_scene unselect_preview_scene change_view_mode select_mode select_tool ' +
                'edit_texture update_texture_selection finished_edit cancel_edit undo redo', this.wake, this.cleanup);
            for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'keyup',
                'resize', 'focus', 'visibilitychange']) {
                window.addEventListener(type, this.wake, {capture: true, passive: true});
                this.cleanup.push(() => window.removeEventListener(type, this.wake, true));
            }
            for (const binding of renderers.values()) this.attach(binding);
        }

        attach(binding) {
            const {preview} = binding;
            if (binding.schedule || preview.offscreen || preview.render !== Preview.prototype.render ||
                !String(preview.render).includes('this.controls.update(') ||
                !String(preview.render).includes('this.renderer.render(')) return;
            binding.schedule = safe(() => new PreviewSchedule(this, binding));
        }

        dispose() {
            this.inTick = false;
            for (const binding of renderers.values()) binding.schedule?.dispose();
            for (const fn of this.cleanup) safe(fn);
        }
    }

    function syncPreviewScheduler() {
        if (!state.enabled || !state.settings.adaptive_render) {
            previewScheduler?.dispose();
            previewScheduler = null;
        } else if (!previewScheduler && typeof WinterskyScene !== 'undefined' &&
            typeof WinterskyScene.updateFacingRotation === 'function') {
            previewScheduler = new PreviewScheduler();
            try {
                previewScheduler.install();
            } catch (error) {
                previewScheduler.dispose();
                previewScheduler = null;
                console.warn('[MCMO] 已恢复持续绘制', error);
            }
        }
    }
