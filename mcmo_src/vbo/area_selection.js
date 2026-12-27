    const areaEdges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];

    // Entries contain a visibility flag, 6 coordinates, a world matrix,
    // screen bounds and the 8 projected XY pairs. No quantization at edges.
    const areaStride = 43;
    function areaProjectionTable(drags, view, count, scratch) {
        const id = view.selection.sr_move_f || view.sr_move_f;
        if (typeof id !== 'function' || count > 65536) return;
        const {projectionMatrix, matrixWorldInverse} = view.camera;
        let saved = drags.get(id);
        if (!saved || saved.rows.length !== areaStride * count) {
            saved = {rows: new Float64Array(areaStride * count), projection: new THREE.Matrix4(), inverse: new THREE.Matrix4()};
            drags.set(id, saved);
        }
        if (saved.width !== view.width || saved.height !== view.height ||
            saved.w !== scratch.widthHalf || saved.h !== scratch.heightHalf ||
            !saved.projection.equals(projectionMatrix) || !saved.inverse.equals(matrixWorldInverse)) {
            saved.rows.fill(0);
            saved.width = view.width;
            saved.height = view.height;
            saved.w = scratch.widthHalf;
            saved.h = scratch.heightHalf;
            saved.projection.copy(projectionMatrix);
            saved.inverse.copy(matrixWorldInverse);
        }
        return saved.rows;
    }

    // Match the coordinates and edge tests used by the native Cube
    // controller. In particular, the host does not test projected depth.
    function areaOverlapsCube(cube, preview, start, end, scratch) {
        const {from, to, origin, stretch, inflate, mesh} = cube;
        const {lo, hi, vector, points, widthHalf, heightHalf, edge} = scratch;
        for (let i = 0; i < 3; i++) {
            if (typeof from[i] !== 'number' || typeof to[i] !== 'number' || typeof origin[i] !== 'number') return undefined;
            const half = (to[i] - from[i]) / 2;
            const mid = from[i] + half;
            const extent = (half + inflate) * stretch[i];
            // Array.V3_subtract treats NaN origins as zero.
            lo[i] = mid - extent - (origin[i] || 0);
            hi[i] = mid + extent - (origin[i] || 0);
        }
        const [left, top] = start, [right, bottom] = end;
        const {rows, offset} = scratch;
        scratch.offset += areaStride;
        if (rows && offset < rows.length) {
            const matrix = mesh.matrixWorld.elements;
            let known = !!rows[offset];
            for (let i = 0; known && i < 3; i++) {
                known = rows[offset+1+i] === lo[i] && rows[offset+4+i] === hi[i];
            }
            for (let i = 0; known && i < 16; i++) known = rows[offset+7+i] === matrix[i];
            if (known) {
                scratch.reused++;
                if (rows[offset] < 0 || rows[offset+25] < left || rows[offset+26] < top ||
                    rows[offset+23] > right || rows[offset+24] > bottom) return false;
                if (rows[offset+23] > left && rows[offset+24] > top &&
                    rows[offset+25] < right && rows[offset+26] < bottom) return true;
                for (let i = 0; i < 8; i++) {
                    points[i][0] = rows[offset+27+i*2];
                    points[i][1] = rows[offset+28+i*2];
                }
                return areaEdgesOverlap(points, start, end, edge);
            }
            rows[offset] = 0;
            rows.set(lo, offset+1);
            rows.set(hi, offset+4);
            rows.set(matrix, offset+7);
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        let onScreen = false, inside = false;
        for (let i = 0; i < 8; i++) {
            vector.set(i & 4 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], (i + 1) & 2 ? hi[2] : lo[2]);
            mesh.localToWorld(vector).project(preview.camera);
            const x = vector.x * widthHalf + widthHalf;
            const y = -(vector.y * heightHalf) + heightHalf;
            if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
            onScreen ||= x >= 0 && x <= preview.width && y >= 0 && y <= preview.height;
            inside ||= x > left && y > top && x < right && y < bottom;
            if (!rows && onScreen && inside) return true;
            const point = points[i];
            point[0] = x;
            point[1] = y;
            if (rows) {
                rows[offset+27+i*2] = x;
                rows[offset+28+i*2] = y;
            }
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
        if (rows) {
            rows[offset] = onScreen ? 1 : -1;
            rows[offset+23] = minX;
            rows[offset+24] = minY;
            rows[offset+25] = maxX;
            rows[offset+26] = maxY;
        }
        if (!onScreen || maxX < left || maxY < top || minX > right || minY > bottom) return false;
        return inside || areaEdgesOverlap(points, start, end, edge);
    }

    function areaEdgesOverlap(points, start, end, edge) {
        for (let i = 0; i < areaEdges.length; i += 2) {
            if (edge(points[areaEdges[i]], points[areaEdges[i+1]], start, end)) return true;
        }
        return false;
    }

    function installAreaSelection(cleanups, stats, runSelection = run => run()) {
        const project = activeProject, proto = Preview.prototype, cube = Cube.prototype;
        const move = proto.moveSelRect, controller = Cube.preview_controller;
        const overlap = controller?.viewportRectangleOverlap, mark = cube.markAsSelected;
        const baseMark = OutlinerElement.prototype.markAsSelected, unselect = cube.unselect;
        const clear = window.unselectAllElements;
        const size = cube.size, lookupUV = UVEditor.getSelectedFaces;
        const edge = window.lineIntersectsReactangle, inside = window.pointInRectangle;
        const localToWorld = THREE.Object3D.prototype.localToWorld;
        const {project: projectVector, applyMatrix4} = THREE.Vector3.prototype;
        const includes = Array.prototype.includes, splice = project?.selected_elements?.splice;
        const moveSource = bulkFunctionSource(move), overlapSource = bulkFunctionSource(overlap);
        if (!project || !Object.getOwnPropertyDescriptor(proto, 'moveSelRect')?.writable ||
            !Object.getOwnPropertyDescriptor(cube, 'markAsSelected')?.writable ||
            !Object.getOwnPropertyDescriptor(controller || {}, 'viewportRectangleOverlap')?.writable ||
            !Object.getOwnPropertyDescriptor(window, 'unselectAllElements')?.writable ||
            !stockBulkMark(mark, baseMark, 'markAsSelected') ||
            !['Project.selected_elements.remove(this)', 'UVEditor.selected_element_faces[this.uuid]',
                'TickUpdates.selection='].every(k => bulkFunctionSource(unselect).includes(k)) ||
            !['Project.selected_elements.slice().forEach(', 'Group.multi_selected.empty()', 'Project.mesh_selection']
                .every(k => bulkFunctionSource(clear).includes(k)) ||
            !moveSource.startsWith('moveSelRect(') ||
            !['unselectAllElements()', 'Outliner.elements.forEach(', '.old_selected.includes(',
                '.viewportRectangleOverlap(', '.markAsSelected()', 'TickUpdates.selection=', 'start_x', 'activated']
                .every(k => moveSource.includes(k)) ||
            !overlapSource.startsWith('viewportRectangleOverlap(') ||
            !['.from.slice()', '.to.slice()', '.V3_subtract(', '.localToWorld(', 'Reusable.vec2', 'lineIntersectsReactangle(']
                .every(k => overlapSource.includes(k)) ||
            (overlapSource.match(/lineIntersectsReactangle\(/g) || []).length !== 12 ||
            !/(?:return|:)[\w$]+\.to\[[\w$]+\]-[\w$]+\.from\[[\w$]+\]/.test(bulkFunctionSource(size)) ||
            !inside?.name || !bulkFunctionSource(edge).includes(inside.name + '(') ||
            !/>[\w$]+\[0\].*<[\w$]+\[0\].*>[\w$]+\[1\].*<[\w$]+\[1\]/.test(bulkFunctionSource(inside))) return;

        const cubeType = Cube.behavior, overrides = Cube.behavior_overrides;
        const lookupUVSource = bulkFunctionSource(lookupUV);
        const stockUV = lookupUVSource.includes('.selected_element_faces[') &&
            lookupUVSource.includes('getTypeBehavior("select_faces")');
        const scratch = {lo: [0, 0, 0], hi: [0, 0, 0], vector: new THREE.Vector3(),
            points: Array.from({length: 8}, () => [0, 0]), edge, widthHalf: 0, heightHalf: 0};
        let busy = false;
        stats.areaMoves = stats.areaUnchanged = stats.areaChanges = stats.areaReused = 0;
        const drags = new WeakMap();

        function replaceArea(current, next) {
            const faces = UVEditor.selected_element_faces;
            if (!stockUV || !faces || lookupUV !== UVEditor.getSelectedFaces ||
                cubeType !== Cube.behavior || cubeType?.select_faces !== 'enum' ||
                overrides !== Cube.behavior_overrides || overrides?.length ||
                OutlinerElement.types.cube !== Cube || Group.multi_selected.length ||
                Group.all.some(g => g.selected) || Object.keys(Project.mesh_selection).length ||
                current.splice !== splice || current.__ob__?.dep?.subs?.some?.(w => w.sync) ||
                next.length > 32768 || current.some(c => !c.selected || c.getSelectedFaces || faces[c.uuid]?.length) ||
                (next[0] && !next[0].selected && faces[next[0].uuid]?.length)) return -1;

            let changed = current.length !== next.length;
            for (let i = 0; i < next.length; i++) {
                // A native operation may have changed a flag before the
                // corresponding empty UV entry was created.
                if (next[i].getSelectedFaces || (next[i].selected && !faces[next[i].uuid])) return -1;
                if (next[i] !== current[i] || !next[i].selected) changed = true;
            }
            if (!changed) return 0;
            const before = new Set(current), after = new Set(next);
            for (const c of current) {
                if (after.has(c)) continue;
                c.selected = false;
                delete faces[c.uuid];
                stats.areaChanges++;
            }
            for (const c of next) {
                if (before.has(c)) continue;
                c.selected = true;
                // An existing UV entry on an unselected Cube is honored by
                // the native mark operation, so only create missing entries.
                if (!faces[c.uuid]) lookupUV.call(UVEditor, c, true);
                stats.areaChanges++;
            }
            current.splice(0, current.length, ...next);
            return 1;
        }

        function moveArea(event) {
            const view = this, area = view?.selection, old = area?.old_selected;
            const selection = () => move.apply(view, arguments);
            if (busy || !state.enabled || Project !== project || activeProject !== project || !Modes.edit || Modes.paint ||
                project.EditSession || Undo.current_save ||
                (typeof PreviewModel !== 'undefined' && PreviewModel.transform_model) ||
                !event || event.changedTouches || !area || !Array.isArray(old) || old.includes !== includes ||
                (!area.sr_move_f && !view.sr_move_f) || window.unselectAllElements !== clear ||
                controller !== Cube.preview_controller || controller.viewportRectangleOverlap !== overlap ||
                cube.markAsSelected !== mark || OutlinerElement.prototype.markAsSelected !== baseMark ||
                window.lineIntersectsReactangle !== edge || window.pointInRectangle !== inside ||
                THREE.Vector3.prototype.project !== projectVector || THREE.Vector3.prototype.applyMatrix4 !== applyMatrix4) return selection();

            const elements = Project.elements, selected = Project.selected_elements;
            if (elements.length < bulkSelectionThreshold || elements !== Outliner.elements || selected !== Outliner.selected ||
                selected.length > elements.length || old.some(c => !c || Object.getPrototypeOf(c) !== cube) ||
                selected.some(c => !c || Object.getPrototypeOf(c) !== cube || c.unselect !== unselect) ||
                elements.some(c => !c || Object.getPrototypeOf(c) !== cube || c.preview_controller !== controller ||
                    c.markAsSelected !== mark || c.size !== size || !c.stretch || c.mesh?.localToWorld !== localToWorld)) return selection();

            const hits = [], hadTick = Object.hasOwn(TickUpdates, 'selection'), pending = TickUpdates.selection;
            scratch.widthHalf = 0.5 * view.canvas.width / window.devicePixelRatio;
            scratch.heightHalf = 0.5 * view.canvas.height / window.devicePixelRatio;
            scratch.offset = scratch.reused = 0;
            scratch.rows = areaProjectionTable(drags, view, elements.length, scratch);
            let deferred = false;
            function deferClear() {
                if (arguments.length || deferred) return clear.apply(this, arguments);
                deferred = true;
            }
            function collect() {
                if (arguments.length || !deferred || Object.getPrototypeOf(this) !== cube) return mark.apply(this, arguments);
                hits.push(this);
                return this;
            }
            function fastOverlap(c, options) {
                if (this !== controller || options.preview !== view) return overlap.apply(this, arguments);
                return areaOverlapsCube(c, view, options.rect_start, options.rect_end, scratch) ?? overlap.apply(this, arguments);
            }
            function scan() {
                return withBulkMethod(cube, 'markAsSelected', collect, () =>
                    cube.markAsSelected !== collect ? selection() :
                        withBulkMethod(controller, 'viewportRectangleOverlap', fastOverlap, () =>
                            withBulkMethod(window, 'unselectAllElements', deferClear, selection)));
            }
            busy = true;
            try {
                const oldSet = old.length >= bulkSelectionThreshold && new Set(old);
                const result = oldSet ? withBulkMethod(old, 'includes', function(value) {
                    return this === old && arguments.length === 1 ? oldSet.has(value) : includes.apply(this, arguments);
                }, scan) : scan();
                if (deferred) {
                    stats.areaMoves++;
                    stats.areaReused += scratch.reused;
                    const replaced = replaceArea(selected, hits);
                    if (replaced < 0) {
                        runSelection(() => {
                            window.unselectAllElements();
                            for (const c of hits) c.markAsSelected();
                        });
                    } else if (replaced === 0) {
                        // Keep any selection refresh that was already queued.
                        stats.areaUnchanged++;
                        if (hadTick) TickUpdates.selection = pending;
                        else delete TickUpdates.selection;
                    }
                }
                return result;
            } finally {
                scratch.rows = null;
                busy = false;
            }
        }

        proto.moveSelRect = moveArea;
        cleanups.push(() => {
            if (proto.moveSelRect === moveArea) proto.moveSelRect = move;
        });
    }
