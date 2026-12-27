    let uv_all_elements_limit_patch = null;
    let uv_panel_limited_cache_key = '';
    let uv_panel_limited_cache = [];
    let uv_panel_static_canvas = null;
    let uv_panel_static_style = null;
    let uv_panel_static_draw_timer = null;
    let uv_panel_static_draw_force = false;
    let uv_panel_static_index_dirty = true;
    let uv_panel_static_index = new Map();
    let uv_panel_static_index_key = '';
    let uv_panel_static_index_version = 0;
    let uv_panel_static_last_draw_key = '';
    let uv_panel_static_reinstall_timer = null;
    let uv_panel_static_frame = null;
    let uv_panel_static_layout_timer = null;
    let uv_panel_static_layout_force = false;
    let uv_panel_static_layout_force_vue = false;

    function getSelectedCubes() {
        return Project.selected_elements.filter(element => element instanceof Cube);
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

    function getMCMOUVEntryRects(entry, vue) {
        if (!entry || !entry.element) return null;
        if (entry.type === 'box') return getMCMOUVBoxRects(entry.element);
        const face = entry.element.faces && entry.element.faces[entry.faceKey];
        const rect = mcmoUVFaceMatchesTexture(vue, face) ? getMCMOUVCubeFaceRect(face) : null;
        return rect ? [rect] : null;
    }

    function getMCMOUVStaticEntries(element) {
        if (element.locked) return [];
        if (element.box_uv) {
            const rects = getMCMOUVBoxRects(element);
            return rects?.length ? [{ type: 'box', element, faceKey: null }] : [];
        }
        const entries = [];
        for (const faceKey in element.faces) {
            const face = element.faces[faceKey];
            if (face && face.texture !== null && getMCMOUVCubeFaceRect(face)) {
                entries.push({ type: 'face', element, faceKey });
            }
        }
        return entries;
    }

    function rebuildMCMOUVStaticIndex(vue, force) {
        if (!shouldUseMCMOUVStaticCanvas(vue)) {
            uv_panel_static_index.clear();
            uv_panel_static_index_key = '';
            uv_panel_static_index_dirty = true;
            return uv_panel_static_index;
        }
        if (!force && !uv_panel_static_index_dirty) return uv_panel_static_index;

        uv_panel_static_index.clear();
        for (const element of getMCMOUVAllCubeElements(vue)) {
            uv_panel_static_index.set(element, getMCMOUVStaticEntries(element));
        }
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

    function affectsMCMOUVStaticEntries(before, after) {
        if (before.box_uv !== after.box_uv) return true;
        if (after.box_uv) {
            for (let i = 0; i < 2; i++) {
                if (before.uv_offset?.[i] !== after.uv_offset?.[i]) return true;
            }
            const floor = !Format.box_uv_float_size;
            for (let i = 0; i < 3; i++) {
                const a = before.to?.[i] - before.from?.[i];
                const b = after.to?.[i] - after.from?.[i];
                if (floor ? Math.floor(a + 1e-7) !== Math.floor(b + 1e-7) : a !== b) return true;
            }
        } else {
            if (!before.faces || !after.faces) return true;
            const keys = Object.keys(before.faces);
            if (keys.length !== Object.keys(after.faces).length) return true;
            for (const key of keys) {
                const a = before.faces[key];
                const b = after.faces[key];
                if (!a || !b || a.texture !== b.texture || a.uv?.length !== b.uv?.length) return true;
                for (let i = 0; i < 4; i++) {
                    if (a.uv?.[i] !== b.uv?.[i]) return true;
                }
            }
        }
        return false;
    }

    function updateMCMOUVStaticEdit(event) {
        const changes = getExistingCubeEdits(event);
        if (!changes || changes.some(({before, after}) => before.locked !== after.locked)) {
            markMCMOUVStaticIndexDirty();
            return;
        }
        if (uv_panel_static_index_dirty) return;
        let changed = false;
        for (const {element, before, after} of changes) {
            if (!uv_panel_static_index.has(element) ||
                (element.size === Cube.prototype.size && !affectsMCMOUVStaticEntries(before, after))) continue;
            // Setting an existing key preserves the original overlap order.
            uv_panel_static_index.set(element, getMCMOUVStaticEntries(element));
            changed = true;
        }
        if (changed) markMCMOUVStaticVisualDirty();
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
        for (const [element, elementEntries] of entries) {
            if (nativeSet.has(element)) continue;
            for (const entry of elementEntries) {
                const rects = getMCMOUVEntryRects(entry, vue);
                if (!rects?.length) continue;
                const selectedFaces = entry.type === 'face' ? getMCMOUVSelectedFaces(element) : [];
                const selected = !!element.selected || !!(entry.faceKey && selectedFaces.includes(entry.faceKey));
                for (const rect of rects) {
                    drawMCMOUVStaticRect(ctx, vue, rect, selected, false, dpr);
                    count++;
                }
            }
        }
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
                Project.selected_elements.slice().forEach(element => {
                    if (element && element.selected) element.selected = false;
                });
                if (typeof Project.selected_elements.empty === 'function') Project.selected_elements.empty();
                else Project.selected_elements.length = 0;
            }
        });
    }

    function markMCMOUVElementSelected(element) {
        if (!element) return;
        safe(() => {
            // The static canvas reads this flag directly. Keep it synchronous so
            // a deferred updateSelection cannot leave box-UV hits unhighlighted.
            element.selected = true;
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
        let order = 0;
        for (const elementEntries of entries.values()) {
            for (const entry of elementEntries) {
                const rects = getMCMOUVEntryRects(entry, vue);
                if (rects) for (const rect of rects) {
                    const score = scoreMCMOUVRectHit(u, v, rect, entry, order, tolerance);
                    if (score !== null && (!best || score < best.score)) best = { entry, score };
                }
                order++;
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
        // Selection state is drawn by the static canvas. Do not force the full
        // UVEditor Vue tree just to update a selection outline.
        markMCMOUVStaticVisualDirty();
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
            markMCMOUVStaticVisualDirty();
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
        ['update_texture', 'change_texture', 'update_visibility', 'update_outliner', 'select_project', 'unselect_project', 'load_project', 'close_project']
            .forEach(event => addMCMOUVStaticListener(event, markMCMOUVStaticIndexDirty));
        ['finished_edit', 'undo', 'redo'].forEach(event => addMCMOUVStaticListener(event, updateMCMOUVStaticEdit));
        addMCMOUVStaticListener('update_selection', () => {
            markMCMOUVStaticVisualDirty();
        });
        installMCMOUVStaticStyle();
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
        });
        (patch.unwatchers || []).forEach(unwatch => safe(() => unwatch && unwatch()));
        (patch.cleanups || []).forEach(fn => safe(fn));
        removeMCMOUVStaticListeners(patch);
        uv_all_elements_limit_patch = null;
        uv_panel_limited_cache_key = '';
        uv_panel_limited_cache = [];
        uv_panel_static_index.clear();
        uv_panel_static_index_key = '';
        uv_panel_static_index_dirty = true;
        uv_panel_static_last_draw_key = '';
        uv_panel_static_draw_timer = cancelTimer(uv_panel_static_draw_timer);
        uv_panel_static_draw_force = false;
        uv_panel_static_layout_timer = cancelTimer(uv_panel_static_layout_timer);
        uv_panel_static_layout_force = false;
        uv_panel_static_layout_force_vue = false;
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
