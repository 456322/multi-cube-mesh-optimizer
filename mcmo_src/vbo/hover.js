    // Keep clicks, tool callbacks and explicit Preview.raycast calls native.
    // The spatial index and hover target are shared by split views. The
    // document-level camera, rectangle and gizmo handlers still receive moves.
    const hoverTools = new Set(['move_tool', 'resize_tool', 'rotate_tool', 'pivot_tool', 'stretch_tool']);
    const hoverRefitThreshold = 512;

    function precisionHoverTool(tool = Toolbox.selected) {
        return (tool?.id === 'vertex_snap_tool' || tool?.id === 'knife_tool') && tool === BarItems[tool.id];
    }

    // Preview.mousemove tests for mesh helpers even after a successful
    // Cube pick. The stock hasAny scans the entire outliner on a miss.
    function stockPaintTypeCheck() {
        if (typeof OutlinerElement !== 'function') return;
        const method = OutlinerElement.hasAny;
        const source = bulkFunctionSource(method);
        if (/^(?:hasAny|function)\(\)\{returnOutliner\.elements\.length>0&&Outliner\.elements\.findIndex\(\(?([\w$]+)\)?=>\1instanceofthis\)!==-1;?\}$/.test(source)) return method;
    }

    function stockPrecisionHighlights(method) {
        const source = editMethodSource(method, 'updateCubeHighlights', 2);
        const head = source && /^Outliner\.elements\.forEach\((?:\(([\w$]+)\)|([\w$]+))=>/.exec(source.body);
        if (!head || !source.body.endsWith(')')) return false;
        const element = head[1] || head[2];
        const controller = element + '.preview_controller.updateHighlight';
        const test = element + '.visibility&&' + element + '.mesh.geometry&&' + controller;
        const call = controller + '(' + [element, ...source.args].join(',') + ')';
        const callback = source.body.slice(head[0].length, -1).replace(/;}/g, '}');
        return callback === '{if(' + test + '){' + call + '}}' ||
            callback === '{' + test + '&&' + call + '}' || callback === test + '&&' + call;
    }

    class CubeHoverSession {
        constructor() {
            this.controller = Cube.preview_controller;
            this.highlight = this.controller.updateHighlight;
            this.allHighlights = Canvas.updateCubeHighlights || window.updateCubeHighlights;
            this.paintTypeCheck = stockPaintTypeCheck();
            this.precisionHighlights = stockPrecisionHighlights(Canvas.updateCubeHighlights);
            this.dirty = new Set();
            this.previous = null;
            this.pendingNavigation = null;
            this.indexedPreviews = new WeakMap();
            this.cleanup = [];
            this.stats = {path: 'idle', reason: null, moves: 0, nativeMoves: 0, candidates: 0,
                queuedMoves: 0, navigationPicks: 0, gizmoUpdates: 0, precisionRays: 0, snapMarkerUpdates: 0,
                paintStrokeMoves: 0, paintStrokeCandidates: 0};
            if (editStats) editStats.boundsRefits ??= 0;
            listen(Blockbench, 'update_selection select_mode unselect_mode', () => this.discardNavigation(), this.cleanup);
            this.reset();
            this.attachVertexSnapHover();
        }

        discardNavigation(navigation = this.pendingNavigation) {
            if (this.pendingNavigation !== navigation || !navigation) return;
            this.pendingNavigation = null;
            navigation.pending = null;
        }

        reset() {
            this.discardNavigation();
            this.index = null;
            this.modeIndex = null;
            this.elements = null;
            this.compatible = false;
            this.boundsStale = false;
            this.animationReady = false;
            this.animationLocators = null;
            this.paintLights = null;
            this.precisionHighlightTool = null;
            this.audit = 0;
            this.dirty.clear();
        }

        switchWorkspace() {
            // Every leaf will be checked against the current order, mesh and
            // world pose before reuse. Never expose the old boxes to a pick.
            const previous = this.index || this.modeIndex;
            this.reset();
            if (previous?.valid && previous.elements === Project.elements &&
                previous.leaves.size >= bulkSelectionThreshold) this.modeIndex = previous;
        }

        // A moving bone invalidates the world boxes, but does not turn a
        // pure Cube project into a mixed model. Refresh after the drag.
        invalidateBounds() {
            if (this.index) this.boundsStale = true;
        }

        supported(cube, mesh = cube instanceof Cube && cube.mesh) {
            return cube instanceof Cube && mesh?.isElement && mesh.name === cube.uuid && cube.preview_controller === this.controller &&
                mesh.raycast === THREE.Mesh.prototype.raycast && mesh.geometry?.attributes.highlight &&
                (this.precision || !mesh.vertex_points?.visible);
        }

        prepare(frame = false) {
            if (this.failed || Project !== activeProject ||
                !(Modes.edit || Modes.animate || (Modes.paint && Project.elements.length >= bulkSelectionThreshold)) ||
                (frame && (Transformer.dragging || Undo.current_save))) return;
            try {
                this.refresh(frame);
            } catch (error) {
                this.failed = true;
                this.reset();
                console.warn('[MCMO] 悬停索引不可用，已恢复原生拾取', error);
            }
        }

        refresh(frame) {
            const elements = Project.elements;
            const precision = !!Modes.edit && precisionHoverTool();
            if (this.elements && this.precision !== precision && !this.compatible) this.reset();
            this.precision = precision;
            // A transform can dirty most leaves, or invalidate every world
            // box after a bone moves. Traverse the existing tree once when
            // the model and the full selection are unchanged.
            if (Modes.edit && !Transformer.dragging && !Undo.current_save && this.index?.valid &&
                this.elements === elements && elements.length >= hoverRefitThreshold &&
                Project.selected_elements.length === elements.length &&
                (this.boundsStale || (this.dirty.size >= hoverRefitThreshold && this.dirty.size * 2 >= elements.length))) {
                if (this.index.refit(elements, (cube, mesh) => cube.selected && this.supported(cube, mesh))) {
                    this.dirty.clear();
                    this.boundsStale = false;
                    if (editStats) editStats.boundsRefits++;
                } else {
                    this.reset();
                }
            }
            if (this.boundsStale && !Transformer.dragging) this.reset();
            if (this.index && !this.index.valid && this.dirty.size) this.reset();
            if (this.elements !== elements || this.count !== elements.length || this.animating !== !!Modes.animate ||
                this.painting !== !!Modes.paint) {
                this.elements = elements;
                this.count = elements.length;
                this.animating = !!Modes.animate;
                this.painting = !!Modes.paint;
                this.animationReady = false;
                this.animationLocators = null;
                this.dirty.clear();
                this.index = null;
                const lights = this.painting ? new Set() : null;
                this.paintLights = null;
                let native;
                const supported = elements.length && elements.every((element, order) => {
                    if ((Modes.edit || this.animating) && !precision && !(element instanceof Cube) && stockLocator(element)) {
                        (native ??= new Map()).set(element, {cube: element, order});
                        return true;
                    }
                    if (this.painting && !(element instanceof Cube) &&
                        (element instanceof Mesh || (typeof Locator === 'function' && element instanceof Locator) ||
                            (typeof SplineMesh === 'function' && element instanceof SplineMesh))) {
                        (native ??= new Map()).set(element, {cube: element, order});
                        lights.add(element);
                        return true;
                    }
                    if (!this.supported(element)) return false;
                    if (lights && element.mesh.geometry.attributes.highlight.array[0]) lights.add(element);
                    return true;
                });
                // Precision and selection helpers still require a pure Cube list.
                this.compatible = !!supported && !native;
                if (!supported || (native && elements.length - native.size < (this.painting ? bulkSelectionThreshold : 1))) return;
                // In Animate the stock Cube controller always clears highlights.
                // Ordinary moves have no consumer for a triangle hit.
                if (this.animating) {
                    this.animationReady = true;
                    this.animationLocators = native;
                    this.clearAnimation = true;
                    return;
                }
                if (Transformer.dragging) {
                    this.boundsStale = true;
                    return;
                }
                const old = this.modeIndex;
                this.modeIndex = null;
                if (old?.refit(elements, (cube, mesh) => this.supported(cube, mesh), native)) {
                    this.index = old;
                    if (editStats) editStats.modeRefits++;
                } else {
                    this.index = new CubeHoverIndex(elements, native);
                    if (editStats) editStats.boundsBuilds++;
                }
                // Optimization can be enabled while a native hover is lit.
                if (this.index.valid) {
                    this.paintLights = lights;
                    this.previous = lights ? null : elements.find(c => c instanceof Cube && !c.selected && c.mesh.geometry.attributes.highlight?.array[0]);
                }
            } else if (Transformer.dragging) {
                // Keep pending geometry changes for the first post-drag pick.
                return;
            } else if (this.dirty.size) {
                if (this.index?.valid) {
                    for (const cube of this.dirty) {
                        if (!this.supported(cube)) {
                            this.index.valid = false;
                            break;
                        }
                        this.index.update(cube);
                        if (this.paintLights) this.observeHighlight(cube);
                        if (editStats) editStats.boundsUpdates++;
                    }
                }
                this.dirty.clear();
            }
            // Late plugin overrides on a faraway Cube won't appear in ray
            // candidates. Check a bounded sample even for unbatched materials.
            if (frame && (this.animationReady || this.index?.valid)) {
                const limit = Math.min(this.count, auditLimit(this, this.count));
                for (let i = 0; i < limit; i++) {
                    const order = this.audit++ % this.count;
                    const cube = elements[order];
                    if (this.animationLocators?.get(cube)?.order === order && stockLocator(cube)) continue;
                    if (this.index?.native?.get(cube)?.order === order) continue;
                    if ((this.index && this.index.leaves.get(cube)?.order !== order) || !this.supported(cube)) {
                        this.reset();
                        break;
                    }
                }
            }
        }

        observeHighlight(element) {
            // Native selection changes and other tools can independently set
            // or clear hover, including between two moves on the same Cube.
            const lit = element.mesh?.geometry?.attributes?.highlight?.array[0];
            if (this.paintLights) {
                if (lit) this.paintLights.add(element);
                else this.paintLights.delete(element);
            }
            if (lit && !element.selected) this.previous = element;
            else if (this.previous === element) this.previous = null;
        }

        setHover(cube, preview) {
            const previous = this.previous;
            if (previous && previous !== cube && previous.mesh?.geometry?.attributes?.highlight?.array[0] &&
                !previous.selected) this.controller.updateHighlight(previous, null);
            if (cube && !cube.mesh.geometry.attributes.highlight.array[0]) this.controller.updateHighlight(cube, cube);
            this.previous = cube;
            this.owner = preview;
        }

        // Let the stock preview construct the ray and classify hits. Points
        // have a separate radius and can include a pivot outside the Cube.
        precisionPick(preview, event, run) {
            const stock = this.indexedPreviews.get(preview);
            const caster = preview?.raycaster;
            const intersect = caster?.intersectObjects;
            if (this.failed || !state.enabled || Project !== activeProject || !Modes.edit ||
                event?.type !== 'mousemove' || !precisionHoverTool() || !stock ||
                preview.raycast !== stock || Preview.prototype.raycast !== stock ||
                intersect !== THREE.Raycaster.prototype.intersectObjects ||
                Project.elements !== Outliner.elements || Project.elements.length < bulkSelectionThreshold ||
                Transformer.dragging || Undo.current_save) return run();
            this.prepare();
            const {index} = this;
            if (!this.compatible || this.elements !== Project.elements || !index?.valid || this.boundsStale) return run();
            const session = this, tool = Toolbox.selected, elements = this.elements;
            const each = Array.prototype.forEach;
            if (elements.forEach !== each) return run();
            function scan(callback) {
                if (this !== elements || session !== hoverSession || Project !== activeProject ||
                    Toolbox.selected !== tool || !index.valid) return each.apply(this, arguments);
                const code = bulkFunctionSource(callback);
                if (!code.includes('.visibility') || !code.includes('.locked') ||
                    !code.includes('.vertex_points')) return each.apply(this, arguments);
                const cubes = index.query(caster.ray);
                let extra;
                for (const cube of Project.selected_elements) {
                    const points = cube.mesh?.vertex_points;
                    if (!points) continue;
                    if (!index.leaves.has(cube)) return each.apply(this, arguments);
                    if ((extra ??= new Set(cubes)).has(cube)) continue;
                    // Match Three r129's own first test. Keep custom raycasts
                    // and unknown bounds on the original path.
                    if (points.raycast === THREE.Points.prototype.raycast && points.geometry?.boundingSphere &&
                        Number.isFinite(caster.params.Points?.threshold)) {
                        const sphere = session.pointBounds ??= new THREE.Sphere();
                        sphere.copy(points.geometry.boundingSphere).applyMatrix4(points.matrixWorld);
                        sphere.radius += caster.params.Points.threshold;
                        if (!caster.ray.intersectsSphere(sphere)) continue;
                    }
                    cubes.push(cube);
                }
                if (extra && cubes.length > extra.size) cubes.sort((a,b) => index.leaves.get(a).order - index.leaves.get(b).order);
                session.stats.path = tool.id;
                session.stats.candidates = cubes.length;
                session.stats.precisionRays++;
                return each.call(cubes, callback);
            }
            return withBulkMethod(preview, 'raycast', function(input) {
                if (this !== preview || input !== event) return stock.apply(this, arguments);
                const args = arguments;
                return withBulkMethod(elements, 'forEach', scan, () => stock.apply(preview, args));
            }, run);
        }

        precisionMove(preview, original, event, stockHighlight) {
            const run = () => this.precisionPick(preview, event, () => original.call(preview, event));
            const method = Canvas.updateCubeHighlights;
            const listeners = this.controller.events?.update_highlight;
            if (!stockHighlight || !this.precisionHighlights || !method || method !== this.allHighlights ||
                this.controller !== Cube.preview_controller || this.controller.updateHighlight !== this.highlight ||
                listeners?.length !== 1 || listeners[0] !== markHighlight ||
                Transformer.dragging || Undo.current_save) return run();
            const session = this, tool = Toolbox.selected, rays = this.stats.precisionRays;
            return withBulkMethod(Canvas, 'updateCubeHighlights', function(hovered, force) {
                const cube = hovered instanceof Cube ? hovered : null;
                if (this !== Canvas || force || !session.compatible || session.boundsStale ||
                    session.elements !== Project.elements || session.precisionHighlightTool !== tool ||
                    session.stats.precisionRays === rays) {
                    session.precisionHighlightTool = tool;
                    return method.apply(this, arguments);
                }
                session.setHover(cube, preview);
            }, run);
        }

        attachVertexSnapHover() {
            const snap = typeof Vertexsnap !== 'undefined' && Vertexsnap;
            if (!snap) return;
            const {hoverCanvas: original, clearVertexGizmos: clear, addVertices} = snap;
            const descriptor = Object.getOwnPropertyDescriptor(snap, 'hoverCanvas');
            const clearDescriptor = Object.getOwnPropertyDescriptor(snap, 'clearVertexGizmos');
            const hoverSource = bulkFunctionSource(original);
            const addSource = bulkFunctionSource(addVertices);
            if (!descriptor?.writable || !clearDescriptor?.writable ||
                !['.raycast(', '.elements_with_vertex_gizmos.forEach(', '.depthTest=', '.vertex_index', 'gizmo_colors.grid']
                    .every(key => hoverSource.includes(key)) ||
                !/\.addEventListener\("mousemove",[\w$]+\.hoverCanvas\)/.test(addSource) ||
                !/\.removeEventListener\("mousemove",[\w$]+\.hoverCanvas\)/.test(bulkFunctionSource(clear))) return;
            const eventTarget = () => addSource.includes('Interface.preview.addEventListener(')
                ? Interface.preview : document.getElementById('preview');
            const session = this;
            let previous, membership;
            function clearMarkerState() {
                previous = membership = null;
            }
            function resetMarkers() {
                clearMarkerState();
                return clear.apply(this, arguments);
            }
            function hover(event) {
                const {elements_with_vertex_gizmos: markers} = snap;
                if (session !== hoverSession || Project !== activeProject || !Modes.edit ||
                    Toolbox.selected !== BarItems.vertex_snap_tool || event?.type !== 'mousemove' ||
                    Canvas.raycast !== cast || markers?.forEach !== Array.prototype.forEach) {
                    clearMarkerState();
                    return original.apply(this, arguments);
                }
                const preview = Canvas.getHoveredPreview();
                const args = arguments;
                let data;
                let picked = false;
                function hit(input) {
                    if (input !== event || this !== Canvas) return cast.apply(this, arguments);
                    data = session.precisionPick(preview, event, () => cast.call(Canvas, event));
                    picked = true;
                    return data;
                }
                function recolor(callback) {
                    const code = bulkFunctionSource(callback);
                    if (!picked || this !== markers || !session.precision || !session.compatible || session.failed ||
                        !code.includes('.geometry.setAttribute("color"') || !code.includes('.vertex_index') ||
                        !code.includes('.depthTest=')) {
                        clearMarkerState();
                        return Array.prototype.forEach.apply(this, arguments);
                    }
                    const {grid, outline} = gizmo_colors;
                    const palette = [grid.r, grid.g, grid.b, outline.r, outline.g, outline.b].join('/');
                    if (!previous || previous.list !== markers || previous.count !== markers.length ||
                        previous.palette !== palette || snap.clearVertexGizmos !== resetMarkers || snap.addVertices !== addVertices) {
                        membership = new Set(markers);
                        session.stats.snapMarkerUpdates += markers.length;
                        Array.prototype.forEach.apply(this, arguments);
                    } else {
                        const element = data?.element, vertex = data?.type === 'vertex' ? data.vertex_index : null;
                        if (previous.element !== element || previous.vertex !== vertex ||
                            (element && (previous.points !== element.mesh?.vertex_points ||
                                previous.color !== element.mesh?.vertex_points?.geometry?.attributes.color))) {
                            if (previous.element !== element && membership.has(previous.element)) {
                                callback(previous.element);
                                session.stats.snapMarkerUpdates++;
                            }
                            if (membership.has(element)) {
                                callback(element);
                                session.stats.snapMarkerUpdates++;
                            }
                        }
                    }
                    const points = data?.element?.mesh?.vertex_points;
                    previous = {list: markers, count: markers.length, palette, element: data?.element,
                        vertex: data?.type === 'vertex' ? data.vertex_index : null, points, color: points?.geometry?.attributes.color};
                }
                return withBulkMethod(Canvas, 'raycast', hit, () =>
                    withBulkMethod(markers, 'forEach', recolor, () => original.apply(this, args)));
            }
            const cast = Canvas.raycast;
            if (!bulkFunctionSource(cast).includes('.getHoveredPreview()') || typeof Canvas.getHoveredPreview !== 'function') return;
            const target = eventTarget();
            snap.hoverCanvas = hover;
            snap.clearVertexGizmos = resetMarkers;
            if (target && snap.elements_with_vertex_gizmos.length && Toolbox.selected === BarItems.vertex_snap_tool) {
                target.removeEventListener('mousemove', original);
                target.addEventListener('mousemove', hover);
            }
            this.cleanup.push(() => {
                const current = eventTarget();
                target?.removeEventListener('mousemove', hover);
                if (current !== target) current?.removeEventListener('mousemove', hover);
                clearMarkerState();
                if (snap.clearVertexGizmos === resetMarkers) Object.defineProperty(snap, 'clearVertexGizmos', clearDescriptor);
                if (snap.hoverCanvas === hover) {
                    Object.defineProperty(snap, 'hoverCanvas', descriptor);
                    if (snap.elements_with_vertex_gizmos.length && Toolbox.selected === BarItems.vertex_snap_tool) {
                        current?.addEventListener('mousemove', original);
                    }
                }
            });
        }

        // Let the original mousemove calculate the ray, UVs, transparent
        // texel rejection, brush matrix and tool callbacks. Narrow the stock
        // candidate iteration for both this move and Painter's document-level
        // stroke move. Projected painting still uses the native offscreen pass.
        paintPick(preview, event, run, stockHighlight = false, stroke = false) {
            const elements = Project.elements, tool = Toolbox.selected;
            const each = Array.prototype.forEach;
            const moveEvent = ['mousemove', 'pointermove', 'touchmove'].includes(event?.type);
            if (this.failed || !state.enabled || !Modes.paint || Project !== activeProject || !moveEvent ||
                elements.length < bulkSelectionThreshold || elements.forEach !== each || Outliner.elements !== elements ||
                !paintSelectionTools.has(tool?.id) || BarItems[tool.id] !== tool || tool.raycast_options || tool.onCanvasMouseMove ||
                (stroke && (!tool.paintTool || (tool.brush?.screen_space && BarItems.screen_space_brush_projection?.value))) ||
                Transformer.dragging) return null;
            this.prepare();
            const index = this.index;
            if (this.elements !== elements || !index?.valid || this.boundsStale) return null;
            const session = this;
            let picked = false;
            function current() {
                return session === hoverSession && Modes.paint && Project === activeProject && Toolbox.selected === tool &&
                    session.index === index && index.valid && !session.boundsStale && Outliner.elements === elements &&
                    elements.length === session.count;
            }
            function scan(callback) {
                if (this !== elements || !current()) {
                    return each.apply(this, arguments);
                }
                const code = bulkFunctionSource(callback);
                if (!picked && code.includes('.visibility') && code.includes('.locked') && code.includes('.vertex_points')) {
                    const candidates = index.query(preview.raycaster.ray);
                    if (!index.valid) return each.apply(this, arguments);
                    picked = true;
                    session.stats.path = stroke ? 'paint_stroke' : 'paint';
                    session.stats.candidates = candidates.length;
                    if (stroke) {
                        session.stats.paintStrokeMoves++;
                        session.stats.paintStrokeCandidates = candidates.length;
                    }
                    return each.call(candidates, callback);
                }
                if (picked && stockHighlight && session.paintLights && !Modes.edit && code.includes('.preview_controller.updateHighlight(') &&
                    code.includes('.visibility') && code.includes('.mesh.geometry') &&
                    Cube.preview_controller === session.controller && session.controller.updateHighlight === session.highlight &&
                    (Canvas.updateCubeHighlights || window.updateCubeHighlights) === session.allHighlights) {
                    const listeners = session.controller.events?.update_highlight;
                    if (listeners?.length === 1 && listeners[0] === markHighlight) {
                        // Paint only clears Cube highlights. Their notifications
                        // remove them from the Set. Other element types stay native.
                        session.paintLights.forEach(callback);
                        return;
                    }
                }
                return each.apply(this, arguments);
            }
            const hasAny = this.paintTypeCheck;
            function checkType() {
                if (picked && current() && (this === Mesh || (typeof SplineMesh === 'function' && this === SplineMesh))) {
                    if (index.native) {
                        for (const element of index.native.keys()) if (element instanceof this) return true;
                    }
                    return false;
                }
                return hasAny.apply(this, arguments);
            }
            const move = !stroke && hasAny && OutlinerElement.hasAny === hasAny
                ? () => withBulkMethod(OutlinerElement, 'hasAny', checkType, run) : run;
            return {value: withBulkMethod(elements, 'forEach', scan, move), accelerated: picked};
        }

        // Keep the native Painter call and its data argument intact. Only
        // narrow its own raycast, after touch conversion and viewport choice.
        // In particular a miss remains false, including for other plugins.
        paintStroke(event, run) {
            // This only chooses where to install the scoped hook. If Canvas
            // picks a different split view it runs that view's stock raycast.
            const preview = event?.target?.preview || Preview.selected;
            const stock = this.indexedPreviews.get(preview);
            if (!stock || preview.raycast !== stock || Preview.prototype.raycast !== stock) return run();
            const session = this;
            let handled = false;
            function cast(input) {
                if (handled || this !== preview || session !== hoverSession || input !== event ||
                    arguments.length !== 1) return stock.apply(this, arguments);
                handled = true;
                const pick = session.paintPick(preview, event, () => stock.call(preview, event), false, true);
                return pick ? pick.value : stock.call(preview, event);
            }
            return withBulkMethod(preview, 'raycast', cast, run);
        }

        paintMove(preview, original, event, stockHighlight) {
            const pick = this.paintPick(preview, event, () => original.call(preview, event), stockHighlight);
            if (!pick?.accelerated) {
                this.stats.nativeMoves++;
                this.stats.reason = pick ? 'raycast' : 'paint_fallback';
            }
            return pick ? pick.value : original.call(preview, event);
        }

        attach(binding) {
            const {preview} = binding;
            const {canvas, controls} = preview;
            const original = preview.mousemove, raycast = preview.raycast;
            if (original !== Preview.prototype.mousemove || raycast !== Preview.prototype.raycast ||
                !['this.raycast(', 'highlight_cubes', 'onCanvasMouseMove', 'hover_helper_line'].every(t => String(original).includes(t)) ||
                !['Outliner.elements', 'setFromCamera', 'intersectObjects'].every(t => String(raycast).includes(t)) ||
                !['highlight_cubes', 'update_highlight', 'Transformer.dragging'].every(t => String(originalEditMethod(this.highlight)).includes(t)) ||
                !String(this.allHighlights).includes('updateHighlight')) return;
            const session = this;
            const source = String(raycast);
            const paintRay = source.includes('Outliner.elements.forEach(') && source.includes('this.raycaster.setFromCamera(');
            const paintHighlight = stockCubeEdit(originalEditMethod(this.highlight), 'updateHighlight', 'update_highlight', 3);
            if (paintRay && source.includes('.vertex_points') && source.includes('.intersectObjects(')) {
                this.indexedPreviews.set(preview, raycast);
            }
            const features = {
                classic: !source.includes('getBoundingClientRect'),
                orthoNear: source.includes('camOrtho.far'),
                clickLocked: source.includes('click_locked_elements')
            };
            const own = Object.prototype.hasOwnProperty.call(preview, 'mousemove');
            const matchesSource = () => preview.raycast === raycast && Preview.prototype.mousemove === original;
            const navigation = {
                preview, features, button: 0, pending: null,
                isCurrent: () => !binding.disabled && preview.mousemove === move && preview.controls === controls && matchesSource()
            };
            function move(event) {
                if (session !== hoverSession || binding.disabled || this !== preview) return original.apply(this, arguments);
                session.discardNavigation();
                const stats = session.stats;
                stats.moves++;
                stats.candidates = 0;
                stats.reason = null;
                if (matchesSource()) {
                    if (Modes.paint && paintRay && arguments.length === 1) {
                        stats.path = 'native';
                        return session.paintMove(preview, original, event, paintHighlight);
                    }
                    if (Modes.edit && precisionHoverTool() && arguments.length === 1) {
                        stats.path = 'native';
                        return session.precisionMove(preview, original, event, paintHighlight);
                    }
                    try {
                        const queue = navigation.button && event?.buttons === navigation.button &&
                            event.currentTarget === canvas && event.target === canvas &&
                            preview.mousemove === move && preview.controls === controls &&
                            controls.isEnabled() && (typeof PointerTarget === 'undefined' ||
                                PointerTarget.active === PointerTarget.types.navigate);
                        const fallback = session.handle(preview, event, features, queue ? navigation : null);
                        if (!fallback) return;
                        stats.reason = fallback;
                    } catch (error) {
                        session.failed = true;
                        stats.reason = 'error';
                        console.warn('[MCMO] 已恢复原生悬停', error);
                    }
                } else stats.reason = 'preview_override';
                stats.path = 'native';
                stats.nativeMoves++;
                return original.apply(this, arguments);
            }
            const leave = () => {
                this.discardNavigation(navigation);
                if (session.owner === preview && Project === activeProject) session.setHover(null, null);
            };
            const cleanup = [];
            const on = (target, type, fn, capture = false) => {
                target.addEventListener(type, fn, capture);
                cleanup.push(() => target.removeEventListener(type, fn, capture));
            };
            preview.mousemove = move;
            on(canvas, 'mouseleave', leave);
            if (controls?.domElement === canvas && typeof controls.isEnabled === 'function' &&
                controls.addEventListener && controls.removeEventListener) {
                let press = null;
                const buttonMask = [1, 4, 2];
                const invalidateRect = () => { navigation.rect = null; };
                on(window, 'resize', invalidateRect);
                on(window, 'scroll', invalidateRect, true);
                listen(Blockbench, 'resize_window update_interface', invalidateRect, cleanup);
                safe(() => attachOrbitWidget(binding, navigation, cleanup, this.stats));
                const end = () => {
                    press = null;
                    navigation.button = 0;
                    binding.finishGizmo?.();
                };
                // OrbitControls also emits start for touch input. Arm the
                // mouse queue only when start fires inside a canvas press.
                on(canvas, 'mousedown', event => {
                    end();
                    invalidateRect();
                    this.discardNavigation();
                    press = event;
                }, true);
                on(canvas, 'mousedown', () => { press = null; });
                on(controls, 'start', () => {
                    if (press?.currentTarget === canvas && !press.sourceCapabilities?.firesTouchEvents) {
                        navigation.button = buttonMask[press.button] || 0;
                    }
                    press = null;
                });
                on(controls, 'end', end);
                const release = event => {
                    if ((!event.pointerType || event.pointerType === 'mouse') &&
                        navigation.button === buttonMask[event.button]) end();
                };
                on(document, 'mouseup', release, true);
                on(document, 'pointerup', release, true);
                const cancel = () => {
                    end();
                    leave();
                };
                on(document, 'pointercancel', event => {
                    if (!event.pointerType || event.pointerType === 'mouse') cancel();
                }, true);
                on(window, 'blur', cancel);
            }
            binding.stopHover = () => {
                this.indexedPreviews.delete(preview);
                for (const detach of cleanup) detach();
                if (preview.mousemove === move) {
                    if (own) preview.mousemove = original;
                    else delete preview.mousemove;
                }
                binding.stopHover = null;
                leave();
            };
        }

        flushNavigation(preview) {
            const navigation = this.pendingNavigation;
            if (navigation?.preview !== preview) return;
            const event = navigation.pending;
            // A third-party listener can draw synchronously while this move
            // is still bubbling toward the native camera handler.
            if (!event || event.eventPhase !== 0) return;
            this.discardNavigation(navigation);
            if (!navigation.isCurrent() || !preview.canvas.isConnected || !Modes.edit ||
                navigation.tool !== Toolbox.selected || navigation.camera !== preview.camera ||
                Transformer.dragging || Undo.current_save || preview.selection?.sr_move_f ||
                !Settings.get('highlight_cubes')) return;
            try {
                const fallback = this.handle(preview, event, navigation.features, navigation, true);
                if (fallback) {
                    this.stats.path = 'idle';
                    this.stats.reason = fallback;
                }
            } catch (error) {
                this.failed = true;
                console.warn('[MCMO] 已恢复原生悬停', error);
            }
        }

        handle(preview, event, features, navigation = null, deferred = false) {
            const tool = Toolbox.selected;
            const listeners = this.controller.events?.update_highlight;
            if (this.failed) return 'error';
            if (!state.enabled || Project !== activeProject || !(Modes.edit || Modes.animate)) return 'mode';
            if (event?.type !== 'mousemove') return 'input';
            if (!hoverTools.has(tool?.id) || tool.onCanvasMouseMove || tool.brush || tool.raycast_options) return 'tool';
            if (Cube.preview_controller !== this.controller || this.controller.updateHighlight !== this.highlight ||
                (Canvas.updateCubeHighlights || window.updateCubeHighlights) !== this.allHighlights) return 'highlight_override';
            if (listeners?.length !== 1 || listeners[0] !== markHighlight) return 'highlight_listener';
            if (Group.multi_selected.some(g => g.mesh?.vertex_points) || Canvas.hover_helper_line?.parent ||
                Canvas.hover_helper_vertex?.parent || Painter.screen_space_brush_cursor) return 'helper';

            this.prepare();
            const locators = Modes.edit && !this.painting ? this.index?.native : null;
            if ((!this.compatible && !locators && !this.animationReady) || this.elements !== Outliner.elements) return 'unsupported_elements';
            if (!this.animationReady && !Transformer.dragging && !this.index?.valid) return 'invalid_index';
            const {canvas, mouse, camera, raycaster} = preview;
            let rect = navigation?.rect;
            if (!rect || navigation.width !== preview.width || navigation.height !== preview.height) {
                rect = features.classic ? $(canvas).offset() : canvas.getBoundingClientRect();
                if (navigation) {
                    navigation.rect = rect;
                    navigation.width = preview.width;
                    navigation.height = preview.height;
                }
            }
            mouse.x = (event.clientX - rect.left) / preview.width * 2 - 1;
            mouse.y = -(event.clientY - rect.top) / preview.height * 2 + 1;
            const highlight = Settings.get('highlight_cubes');
            if (!deferred && navigation && Modes.edit && !this.animationReady && highlight &&
                !Transformer.dragging && !Undo.current_save && !preview.selection?.sr_move_f) {
                navigation.pending = event;
                navigation.tool = tool;
                navigation.camera = camera;
                this.pendingNavigation = navigation;
                this.stats.path = 'nav_queued';
                this.stats.queuedMoves++;
                return;
            }
            // OrbitControls has processed every move by now, but the WebGL
            // renderer has yet to update the camera matrix used by Raycaster.
            if (deferred) camera.updateWorldMatrix(true, false);
            raycaster.setFromCamera(mouse, camera);
            if (features.orthoNear && preview.isOrtho) {
                raycaster.ray.origin.set(mouse.x, mouse.y, -1).unproject(camera);
                raycaster.far = preview.camOrtho.far - preview.camOrtho.near;
            }
            if (this.animationReady) {
                this.stats.path = 'animation';
                if (this.clearAnimation && highlight) {
                    this.clearAnimation = false;
                    for (const cube of this.elements) {
                        if (cube instanceof Cube && cube.visibility && cube.mesh.geometry.attributes.highlight.array[0]) {
                            this.controller.updateHighlight(cube, null);
                        }
                    }
                }
                return;
            }
            if (!highlight) {
                this.stats.path = 'highlight_off';
                return;
            }
            if (Transformer.dragging) {
                // The gizmo raycasts its own active plane at document level.
                // Native Cube highlighting ignores the hover target here.
                this.stats.path = 'transform';
                this.setHover(null, preview);
                return;
            }
            // Buttons can also mean orbit, pan or rectangle selection. These
            // still use the current camera ray, even with an open Undo edit.
            this.stats.path = 'bvh';
            if (deferred) this.stats.navigationPicks++;
            const objects = [];
            for (const cube of this.index.query(raycaster.ray)) {
                const mesh = cube.mesh;
                if (locators?.has(cube)) {
                    if (!stockLocator(cube, mesh)) return 'custom_locator';
                    // 4.12 adds the Sprite independently of the Cube filters.
                    // 5.x filters the owning node, not the marker itself.
                    if (features.classic || (cube.visibility !== false && mesh.visible &&
                        (!cube.locked || (features.clickLocked && tool.click_locked_elements)))) objects.push(mesh.sprite);
                    continue;
                }
                if (!this.supported(cube)) return 'custom_cube';
                if (features.classic ? (!cube.visibility || cube.locked) :
                    (cube.visibility === false || !mesh.visible || (cube.locked && !(features.clickLocked && tool.click_locked_elements)))) continue;
                objects.push(mesh);
            }
            if (!this.index.valid) return 'invalid_index';
            this.stats.candidates = objects.length;
            // Three still decides triangle hits, layers and distance. Preserve
            // Blockbench's overlay ordering and the original order for ties.
            const hits = raycaster.intersectObjects(objects, false);
            if (!features.classic && hits.some(hit => hit.object.renderOrder > 10)) {
                hits.sort((a, b) => a.object.renderOrder > 10 || b.object.renderOrder > 10
                    ? b.object.renderOrder - a.object.renderOrder : a.distance - b.distance);
            }
            const cube = hits.length ? OutlinerNode.uuids[hits[0].object.name] : null;
            if (hits.length && !(cube instanceof Cube) && !locators?.has(cube)) return 'custom_hit';
            if (cube && features.orthoNear) delete Painter.current.rejected_intersects;
            this.setHover(cube instanceof Cube ? cube : null, preview);
        }
    }

    function syncHover() {
        if (state.enabled && state.settings.cube_hover) {
            if (hoverSession) return;
            hoverSession = new CubeHoverSession();
            for (const binding of renderers.values()) hoverSession.attach(binding);
            hoverSession.prepare();
        } else if (hoverSession) {
            for (const binding of renderers.values()) binding.stopHover?.();
            for (const dispose of hoverSession.cleanup) safe(dispose);
            hoverSession.reset();
            hoverSession.previous = null;
            hoverSession = null;
        }
    }
