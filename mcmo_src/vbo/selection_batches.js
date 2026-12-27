    // Preserve the two independent r129 draw orders. Reusing a cube's world
    // vertices here changes depth rounding at the outline and at shared faces.
    const minSelectionBatch = 8;
    const outlineVertices = 16;
    const selectedAttributes = ['position', 'normal', 'uv', 'highlight'];

    function outlinePalette(shader) {
        shader.vertexShader = 'attribute float mcmoBone;\nuniform mat4 mcmoView[' + paletteSize + '];\n' +
            shader.vertexShader.replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex)
                .replace(/\bmodelViewMatrix\b/g, 'mcmoView[int(mcmoBone)]');
    }

    class SelectionDraw {
        constructor(source, shader, lines) {
            this.lines = lines;
            this.source = source;
            this.version = source.version;
            this.slots = [];
            this.view = new Float32Array(16 * paletteSize);
            this.world = new Float32Array(16 * paletteSize);
            const material = source.clone();
            const geometry = this.geometry = new THREE.BufferGeometry();
            const size = lines ? outlineVertices : VERTICES_PER_CUBE;
            const vertices = size * paletteSize;
            const ids = new Uint8Array(vertices);
            for (let i = 0; i < paletteSize; i++) ids.fill(i, i * size, (i + 1) * size);
            geometry.setAttribute('mcmoBone', new THREE.BufferAttribute(ids, 1));
            geometry.setAttribute('position', makeDynamicAttribute(new Float32Array(vertices * 3), 3));
            if (lines) {
                material.onBeforeCompile = program => {
                    outlinePalette(program);
                    program.uniforms.mcmoView = {value: this.view};
                };
                material.customProgramCacheKey = () => 'mcmo_outline_' + paletteSize;
                geometry.setIndex(makeDynamicAttribute(new Uint16Array(paletteSize * (size - 1) * 2), 1));
                this.mesh = new THREE.LineSegments(geometry, material);
            } else {
                material.vertexShader = shader;
                this.uniforms = source.uniforms;
                material.uniforms = Object.assign(Object.create(source.uniforms), {
                    mcmoView: {value: this.view}, mcmoWorld: {value: this.world}
                });
                geometry.setAttribute('normal', makeDynamicAttribute(new Float32Array(vertices * 3), 3));
                geometry.setAttribute('uv', makeDynamicAttribute(new Float32Array(vertices * 2), 2));
                geometry.setAttribute('highlight', makeDynamicAttribute(new Uint8Array(vertices), 1));
                geometry.setIndex(makeDynamicAttribute(new Uint16Array(INDICES_PER_CUBE * paletteSize), 1));
                this.mesh = new THREE.Mesh(geometry, material);
            }
            this.mesh.name = lines ? 'MCMO selection outlines' : 'MCMO selected cubes';
            this.mesh.userData.mcmo_vbo = true;
            this.mesh.userData.mcmo_selection = lines ? 'outline' : 'body';
            this.mesh.matrixAutoUpdate = this.mesh.frustumCulled = false;
            this.mesh.raycast = () => {};
        }

        sync(list, start, inverse, cameraChanged, temp, culler, limit = paletteSize) {
            const count = Math.min(limit, list.length - start);
            const geometry = this.geometry;
            const material = this.mesh.material;
            const source = this.source;
            if (this.lines) {
                material.color.copy(source.color);
                material.depthTest = source.depthTest;
                material.linewidth = source.linewidth;
                material.opacity = source.opacity;
            }
            // Each range is ordered relative to the ordinary opaque pages.
            // Selected bodies originally use the earlier, stock material.
            this.mesh.renderOrder = (this.lines ? 2 : this.source.transparent ? 0 : -0.25) + start / list.length * 0.125;
            let repack = this.slots.length !== count;
            let skipped = 0;
            for (let slot = 0; slot < count; slot++) {
                const entry = list[start + slot];
                const object = this.lines ? entry.line : entry.mesh;
                const input = object.geometry;
                const prev = this.slots[slot];
                const changed = prev !== entry;
                if (culler?.enabled) {
                    const key = this.lines ? 'lineBounds' : 'bodyBounds';
                    if (!entry[key] || entry.edited || entry.moved) {
                        const bounds = entry[key] ??= new THREE.Box3();
                        bounds.setFromArray(input.attributes.position.array).applyMatrix4(object.matrixWorld);
                    }
                    if (!culler.intersects(entry[key])) skipped |= 1 << slot;
                } else if (entry.edited || entry.moved) {
                    entry[this.lines ? 'lineBounds' : 'bodyBounds'] = null;
                }
                if (cameraChanged || changed || entry.moved) {
                    temp.multiplyMatrices(inverse, object.matrixWorld).toArray(this.view, slot * 16);
                    if (!this.lines && (changed || entry.moved)) object.matrixWorld.toArray(this.world, slot * 16);
                }
                if (changed || entry.edited) {
                    if (this.lines) {
                        writeAttribute(geometry.attributes.position, slot, input.attributes.position.array);
                    } else {
                        for (const name of selectedAttributes) {
                            writeAttribute(geometry.attributes[name], slot, input.attributes[name].array);
                        }
                        repack ||= changed || entry.indexChanged;
                    }
                    this.slots[slot] = entry;
                }
            }
            this.slots.length = count;
            if (repack || this.skipped !== skipped) {
                this.skipped = skipped;
                const output = geometry.index.array;
                let n = 0;
                for (let slot = 0; slot < count; slot++) {
                    if (skipped & (1 << slot)) continue;
                    if (this.lines) {
                        const base = slot * outlineVertices;
                        for (let i = 1; i < outlineVertices; i++) {
                            output[n++] = base + i - 1;
                            output[n++] = base + i;
                        }
                    } else {
                        const index = this.slots[slot].mesh.geometry.index;
                        for (let j = 0; j < index.count; j++) output[n++] = slot * VERTICES_PER_CUBE + index.array[j];
                    }
                }
                geometry.setDrawRange(0, n);
                this.mesh.visible = n > 0;
                if (n) markRange(geometry.index, 0, n);
            }
        }

        dispose() {
            this.geometry.dispose();
            this.mesh.material.dispose();
            this.slots.length = 0;
        }
    }

    function bodyOrder(a, b) {
        return a.z - b.z || a.mesh.id - b.mesh.id;
    }

    function outlineOrder(a, b) {
        return b.lineZ - a.lineZ || a.line.id - b.line.id;
    }

    // Keep the grid and ordinary surfaces in their pages. Where baking a
    // transform would change the depth test against an outline, use the
    // original vertices with the per-Cube matrix palette, grouped by material.
    class ModeSelection {
        constructor(cache, renderer) {
            this.cache = cache;
            this.entries = new Set();
            this.canTransform = renderer?.capabilities?.isWebGL2 && renderer.capabilities.maxVertexUniforms >= 320;
            this.bodies = new Map();
            this.lines = [];
            this.draws = [];
            this.screen = new THREE.Matrix4();
            this.inverse = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.temp = new THREE.Matrix4();
            this.point = new THREE.Vector3();
            this.submit = (renderer, scene, camera) => {
                const pivot = Canvas.pivot_marker, mesh = pivot?.parent;
                // updatePivotMarker runs after the selection notifications.
                if (pivot?.visible && mesh?.visible && cache.branches.get(mesh.parent)?.cached.has(mesh) &&
                    !cache.nativeCubes.has(mesh) && this.visible(mesh.parent)) {
                    pivot.updateMatrixWorld(true);
                    scene.children.push(pivot);
                }
                if (!this.entries.size) {
                    if (this.changed) {
                        this.dispose();
                        this.changed = false;
                    }
                    return;
                }
                let batched = false;
                if (!this.failed && (this.bodies.size || this.entries.size >= minSelectionBatch) && renderer.sortObjects &&
                    renderer.capabilities?.isWebGL2 && renderer.capabilities.maxVertexUniforms >= 160 &&
                    !renderer.xr?.isPresenting && !camera.isArrayCamera) {
                    try {
                        batched = this.batch(scene, camera);
                    } catch (error) {
                        this.failed = true;
                        console.warn('[MCMO] 已恢复原生轮廓绘制', error);
                    }
                }
                if (!batched) {
                    this.changed = true;
                    for (const record of this.entries) {
                        if (!this.visible(record.mesh)) continue;
                        // The body slot has already been masked. Reuse its
                        // exact native geometry on an incompatible pass,
                        // leaving the separately batched paint grid alone.
                        if (record.body) {
                            record.bodyView ??= Object.assign(Object.create(record.mesh), {children: []});
                            scene.children.push(record.bodyView);
                            cache.modeFallbacks++;
                        }
                        record.line.updateMatrixWorld(true);
                        scene.children.push(record.line);
                    }
                }
            };
        }

        visible(parent) {
            for (; parent && parent !== this.cache.scene; parent = parent.parent) {
                if (!parent.visible) return false;
            }
            return parent === this.cache.scene;
        }

        remove(record) {
            if (this.entries.delete(record)) this.changed = true;
            if (record.body && --record.body.count === 0) {
                for (const draw of record.body.draws) draw.dispose();
                this.bodies.delete(record.body.source);
            }
            record.body = null;
        }

        refresh() {
            const depth = Canvas.outlineMaterial?.depthTest;
            const otherDepth = this.cache.constantOutlines && Canvas.outlineUnselectedMaterial?.depthTest;
            // Splitting a cutout page changes the winner for coincident faces.
            // Keep partial selections in their original page. A single full
            // material can be submitted together in transparent depth order.
            const all = this.entries.size === this.cache.activeCount && this.cache.nativeCubes.size === 0 &&
                this.cache.textures.size === 1 && this.cache.paintOffsets > 0;
            if (this.depth === depth && this.otherDepth === otherDepth && this.all === all) return;
            this.depth = depth;
            this.otherDepth = otherDepth;
            this.all = all;
            // track can reinsert an entry. Snapshot only on setting changes
            // and transitions between full and partial cutout selections.
            for (const record of Array.from(this.entries)) this.track(record, record.selected, true);
        }

        exactBody(record) {
            const {mesh, page} = record;
            if (!this.canTransform || !mesh.outline.material.depthTest || mesh.layers.mask !== 1 ||
                mesh.renderOrder || (mesh.material.transparent ? !this.all : mesh.matrix.equals(page.mesh.matrix))) return;
            const source = mesh.material;
            let group = this.bodies.get(source);
            if (!group) {
                const shader = paletteShader(source, !!this.cache.textures.get(source)?.binary);
                if (!shader) return;
                group = {shader, source, count: 0, entries: [], draws: [], version: source.version,
                    vertex: source.vertexShader, fragment: source.fragmentShader, uniforms: source.uniforms};
                this.bodies.set(source, group);
            }
            return group;
        }

        track(record, selected, rewritten = false) {
            const line = record.active && record.mesh.outline?.visible ? record.mesh.outline : null;
            record.selected = !!selected;
            if (!line && !record.line) {
                record.line = null;
                return;
            }
            if (record.line === line && record.lineMaterial === line?.material && !rewritten) return;
            record.lineMaterial = line?.material;
            const body = line ? this.exactBody(record) || null : null;
            if (record.body !== body) {
                const wasMasked = !!record.body;
                this.remove(record);
                if (body) {
                    record.body = body;
                    body.count++;
                } else if (wasMasked && record.active) record.page.setActive(record.slot, record.mesh, true);
            }
            if (body) record.page.setActive(record.slot, record.mesh, false);
            if (line) this.entries.add(record);
            else this.entries.delete(record);
            record.line = line;
            this.changed = true;
        }

        canDrawLines(material) {
            return material?.visible && material.isLineBasicMaterial && material.transparent &&
                !material.vertexColors && !material.map && !material.stencilWrite && !material.clippingPlanes &&
                material.blending === THREE.NormalBlending &&
                material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
                material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey;
        }

        batch(scene, camera) {
            const material = Canvas.outlineMaterial;
            const other = this.cache.constantOutlines && Canvas.outlineUnselectedMaterial;
            if (!this.canDrawLines(material) || (other && !this.canDrawLines(other)) ||
                !(camera.layers.mask & 1) || !THREE.ShaderChunk.project_vertex.includes('modelViewMatrix')) return false;
            // Preserve the native order when another transparent helper
            // could be sorted in between these lines. The paint grid is opaque.
            for (const child of scene.children) {
                if (overlapsSelectionOrder(child, true)) return false;
            }
            const cameraChanged = !sameViewMatrix(this.inverse, camera.matrixWorldInverse) ||
                !this.projection.equals(camera.projectionMatrix);
            let moved = cameraChanged || this.changed;
            let edited = this.changed;
            if (this.changed) {
                this.lines = Array.from(this.entries);
                for (const group of this.bodies.values()) group.entries.length = 0;
                for (const entry of this.lines) entry.body?.entries.push(entry);
            }
            for (const entry of this.lines) {
                const {line, mesh} = entry;
                if (!this.visible(mesh) || !canBatchOutline(line, other && line.material === other ? other : material) ||
                    line.parent !== mesh) return false;
                if (entry.lineMaterial !== line.material) {
                    this.track(entry, entry.selected, true);
                    return false;
                }
                // The stock outline has an identity local transform. Its
                // parent's matrix is current even in the grouped draw path.
                if (line.position.lengthSq() || line.quaternion.x || line.quaternion.y || line.quaternion.z ||
                    line.quaternion.w !== 1 || line.scale.x !== 1 ||
                    line.scale.y !== 1 || line.scale.z !== 1 || !line.matrixAutoUpdate) return false;
                entry.moved = this.changed || !entry.lineWorld?.equals(mesh.matrixWorld);
                if (entry.moved) {
                    (entry.lineWorld ??= new THREE.Matrix4()).copy(mesh.matrixWorld);
                    line.matrixWorld.copy(mesh.matrixWorld);
                    moved = true;
                }
                const attr = line.geometry.attributes.position;
                entry.indexChanged = this.changed;
                entry.edited = this.changed || entry.lineAttr !== attr || entry.lineVersion !== attr.version ||
                    (entry.body && entry.bodyHighlight !== entry.highlight);
                if (entry.edited) {
                    entry.lineAttr = attr;
                    entry.lineVersion = attr.version;
                    entry.bodyHighlight = entry.highlight;
                    edited = true;
                }
            }
            if (moved) {
                this.screen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
                for (const e of this.lines) {
                    e.z = e.lineZ = this.point.setFromMatrixPosition(e.mesh.matrixWorld).applyMatrix4(this.screen).z;
                }
                this.lines.sort(outlineOrder);
                this.inverse.copy(camera.matrixWorldInverse);
                this.projection.copy(camera.projectionMatrix);
            }
            // Constant outlines use two widths, colors and depth states.
            // Split only adjacent runs after sorting, so a selected edge
            // cannot jump over a nearer unselected edge.
            let count = 0;
            for (let start = 0; start < this.lines.length;) {
                const source = this.lines[start].line.material;
                let end = Math.min(start + paletteSize, this.lines.length);
                if (other) {
                    let next = start + 1;
                    while (next < end && this.lines[next].line.material === source) next++;
                    end = next;
                }
                let draw = this.draws[count];
                if (draw?.source !== source || draw.version !== source.version) {
                    draw?.dispose();
                    draw = this.draws[count] = new SelectionDraw(source, null, true);
                }
                const copy = draw.mesh.material;
                if (source.depthWrite !== copy.depthWrite || !sameGroupMaterial(source, copy)) return false;
                if (moved || edited || !draw.slots.length) {
                    draw.sync(this.lines, start, this.inverse, cameraChanged, this.temp, null, end - start);
                } else {
                    copy.color.copy(source.color);
                    copy.depthTest = source.depthTest;
                    copy.linewidth = source.linewidth;
                    copy.opacity = source.opacity;
                }
                start = end;
                count++;
            }
            while (this.draws.length > count) this.draws.pop().dispose();
            let bodyCount = 0;
            for (const group of this.bodies.values()) {
                const {draws, source, entries, shader} = group;
                if (group.version !== source.version || group.vertex !== source.vertexShader ||
                    group.fragment !== source.fragmentShader || group.uniforms !== source.uniforms) {
                    this.cache.rebuild = true;
                    return false;
                }
                if (!source.visible) return false;
                if (moved) entries.sort(source.transparent ? outlineOrder : bodyOrder);
                const n = Math.ceil(entries.length / paletteSize);
                while (draws.length > n) draws.pop().dispose();
                while (draws.length < n) draws.push(new SelectionDraw(source, shader, false));
                if (!sameGroupMaterial(source, draws[0].mesh.material)) return false;
                if (moved || edited) for (let i = 0; i < n; i++) {
                    draws[i].sync(entries, i * paletteSize, this.inverse, cameraChanged, this.temp);
                }
                bodyCount += n;
            }
            for (const group of this.bodies.values()) for (const draw of group.draws) scene.children.push(draw.mesh);
            for (const draw of this.draws) scene.children.push(draw.mesh);
            this.cache.selectionDraws = count + bodyCount;
            this.changed = false;
            return true;
        }

        clearDraws() {
            for (const draw of this.draws) draw.dispose();
            this.draws.length = 0;
        }

        dispose() {
            this.clearDraws();
            for (const group of this.bodies.values()) for (const draw of group.draws) draw.dispose();
            this.bodies.clear();
            this.lines.length = 0;
            this.entries.clear();
        }
    }

    function canBatchOutline(line, material, allowHidden = false) {
        const stock = THREE.Object3D.prototype;
        const attr = line?.geometry?.attributes.position;
        return (line?.visible || (allowHidden && line?.visible === false)) && line.isLine && !line.isLineSegments && !line.isLineLoop &&
            (line.material === material || (allowHidden && !line.visible && line.material === Canvas.outlineUnselectedMaterial)) &&
            line.renderOrder === 2 && line.layers.mask === 1 &&
            line.onBeforeRender === stock.onBeforeRender && line.onAfterRender === stock.onAfterRender &&
            !line.children.length && !line.geometry.index && line.geometry.drawRange.start === 0 &&
            line.geometry.drawRange.count >= outlineVertices && attr?.count === outlineVertices &&
            attr.itemSize === 3 && attr.array instanceof Float32Array && attr.array.length === outlineVertices * 3 &&
            !attr.isInterleavedBufferAttribute && !attr.normalized;
    }

    function overlapsSelectionOrder(object, transparentOnly = false) {
        if (!object.visible) return false;
        if (object.material && object.renderOrder >= 2 && object.renderOrder < 2.125 &&
            (!transparentOnly || object.material.transparent || Array.isArray(object.material))) return true;
        for (const child of object.children) if (overlapsSelectionOrder(child, transparentOnly)) return true;
        return false;
    }

    function unchangedPose(object, pose) {
        return object.matrixAutoUpdate && !object.matrixWorldNeedsUpdate &&
            object.updateMatrix === THREE.Object3D.prototype.updateMatrix &&
            object.updateMatrixWorld === THREE.Object3D.prototype.updateMatrixWorld &&
            pose.position.equals(object.position) && pose.rotation.equals(object.quaternion) &&
            pose.scale.equals(object.scale) && pose.world.equals(object.matrixWorld);
    }

    function capturePose(object, pose) {
        if (!pose) return {position: object.position.clone(), rotation: object.quaternion.clone(),
            scale: object.scale.clone(), world: object.matrixWorld.clone()};
        pose.position.copy(object.position);
        pose.rotation.copy(object.quaternion);
        pose.scale.copy(object.scale);
        pose.world.copy(object.matrixWorld);
        return pose;
    }

    class SelectionBatches {
        constructor(cache) {
            this.cache = cache;
            this.view = Object.create(cache.root);
            this.view.children = [];
            this.view.updateMatrixWorld = () => {};
            this.entries = [];
            this.lines = [];
            this.ghosts = [];
            this.empty = new THREE.Object3D();
            this.draws = [];
            this.edges = [];
            this.inverse = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.screen = new THREE.Matrix4();
            this.temp = new THREE.Matrix4();
            this.point = new THREE.Vector3();
            this.submit = (renderer, scene, camera) => {
                // The original world matrices and camera have just been
                // updated. Keep the native render list intact on any fallback.
                try {
                    this.prepare(renderer, scene, camera);
                } catch (error) {
                    cache.selectionFailed = true;
                    console.warn('[MCMO] 已恢复原生选择绘制', error);
                }
            };
        }

        // Called only after the parent bones have been checked. A change to
        // either local transform, or an independently attached pivot, still
        // updates the real hierarchy for picking before we project its depth.
        updateTransforms() {
            for (const e of this.entries) {
                const {mesh, line} = e;
                if (mesh.children.length === 1 && mesh.children[0] === line && e.pose &&
                    unchangedPose(mesh, e.pose) && unchangedPose(line, e.linePose)) continue;
                mesh.updateMatrixWorld(true);
                e.pose = capturePose(mesh, e.pose);
                e.linePose = capturePose(line, e.linePose);
            }
        }

        prepare(renderer, scene, camera) {
            const cache = this.cache;
            const source = cache.nativeCubes.keys().next().value?.material;
            const outline = Canvas.outlineMaterial;
            const stock = THREE.Object3D.prototype;
            if (!source?.visible || !outline?.visible || !outline.isLineBasicMaterial ||
                !cache.canFlattenGroupPivot() ||
                !outline.transparent || outline.vertexColors || outline.map || outline.stencilWrite ||
                outline.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
                outline.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ||
                outline.blending !== THREE.NormalBlending || !(camera.layers.mask & 1) ||
                renderer.sortObjects !== true ||
                !THREE.ShaderChunk.project_vertex.includes('modelViewMatrix')) return;
            // Other transparent overlays at the same order must still be
            // able to interleave with individual outlines.
            const ghosts = Canvas.outlines;
            for (const child of scene.children) {
                if (child !== scene.children[cache.viewIndex] && child !== ghosts && overlapsSelectionOrder(child)) return;
            }
            const ghostIndex = ghosts?.visible && ghosts.children.length ? scene.children.indexOf(ghosts) : -1;
            const ghostCount = ghostIndex < 0 ? 0 : ghosts.children.length;
            let layout = this.revision !== cache.nativeCubeRevision || ghostCount !== this.ghosts.length;
            for (let i = 0; i < ghostCount; i++) {
                const line = ghosts.children[i];
                if (!line.name.endsWith('_ghost_outline') || !canBatchOutline(line, outline)) return;
                if (this.ghosts[i]?.line !== line) layout = true;
            }
            const cameraChanged = !sameViewMatrix(this.inverse, camera.matrixWorldInverse) ||
                !this.projection.equals(camera.projectionMatrix);
            const materialChanged = source !== this.source || source.version !== this.version ||
                this.uniforms !== source.uniforms || this.vertex !== source.vertexShader ||
                this.fragment !== source.fragmentShader || outline !== this.outline || outline.version !== this.outlineVersion;
            let shader = this.shader;
            if (materialChanged && !(shader = paletteShader(source))) return;
            const count = cache.nativeCubes.size;
            const entries = this.entries;
            if (layout) {
                this.revision = -1;
                entries.length = 0;
                for (const mesh of cache.nativeCubes.keys()) {
                    entries.push({mesh, line: mesh.outline, world: new THREE.Matrix4(), lineWorld: new THREE.Matrix4()});
                }
                this.ghosts = ghostCount ? ghosts.children.map(line => ({line, lineWorld: new THREE.Matrix4()})) : [];
                this.lines = entries.concat(this.ghosts);
            }
            let moved = layout || cameraChanged;
            let edited = layout || materialChanged || this.culling !== cache.culler?.enabled;
            for (const entry of entries) {
                const {mesh, line} = entry;
                const attr = line?.geometry?.attributes.position;
                if (!mesh.visible || mesh.material !== source || mesh.renderOrder !== 0 ||
                    mesh.onBeforeRender !== stock.onBeforeRender || mesh.onAfterRender !== stock.onAfterRender ||
                    mesh.layers.mask !== 1 || !mesh.children.includes(line) ||
                    (mesh.children.length > 1 && (mesh.children.length !== 2 || !mesh.children.includes(Canvas.pivot_marker))) ||
                    mesh.outline !== line || !canBatchOutline(line, outline)) return;
                const geometry = mesh.geometry, attributes = geometry.attributes;
                entry.moved = layout || !entry.world.equals(mesh.matrixWorld) || !entry.lineWorld.equals(line.matrixWorld);
                entry.indexChanged = entry.index !== geometry.index || entry.indexVersion !== geometry.index?.version;
                entry.edited = layout || entry.indexChanged || entry.geometry !== geometry || entry.attr !== attr ||
                    entry.outlineVersion !== attr.version || entry.position !== attributes.position?.version ||
                    entry.uv !== attributes.uv?.version || entry.normal !== attributes.normal?.version ||
                    entry.highlight !== attributes.highlight?.version;
                if (entry.edited && !cache.eligible(mesh)) return;
                moved ||= entry.moved;
                edited ||= entry.edited;
            }
            for (const entry of this.ghosts) {
                const attr = entry.line.geometry.attributes.position;
                entry.moved = layout || !entry.lineWorld.equals(entry.line.matrixWorld);
                entry.edited = layout || entry.attr !== attr || entry.outlineVersion !== attr.version;
                moved ||= entry.moved;
                edited ||= entry.edited;
            }
            if (materialChanged) {
                this.disposeDraws();
                this.source = source;
                this.version = source.version;
                this.vertex = source.vertexShader;
                this.fragment = source.fragmentShader;
                this.uniforms = source.uniforms;
                this.outline = outline;
                this.outlineVersion = outline.version;
                this.shader = shader;
            }
            const batches = Math.ceil(count / paletteSize);
            const edgeCount = Math.ceil(this.lines.length / paletteSize);
            while (this.draws.length > batches) this.draws.pop().dispose();
            while (this.edges.length > edgeCount) this.edges.pop().dispose();
            while (this.draws.length < batches) this.draws.push(new SelectionDraw(source, shader, false));
            while (this.edges.length < edgeCount) this.edges.push(new SelectionDraw(outline, null, true));
            const body = this.draws[0].mesh.material;
            const edges = this.edges[0].mesh.material;
            if (outline.depthWrite !== edges.depthWrite) return;
            if (!sameGroupMaterial(source, body) || !sameGroupMaterial(outline, edges)) return;
            if (moved || edited) {
                if (moved) {
                    this.screen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
                    for (const e of entries) {
                        e.z = this.point.setFromMatrixPosition(e.mesh.matrixWorld).applyMatrix4(this.screen).z;
                    }
                    for (const e of this.lines) {
                        e.lineZ = this.point.setFromMatrixPosition(e.line.matrixWorld).applyMatrix4(this.screen).z;
                    }
                    entries.sort(bodyOrder);
                    this.lines.sort(outlineOrder);
                }
                for (let i = 0; i < edgeCount; i++) {
                    this.draws[i]?.sync(entries, i * paletteSize, camera.matrixWorldInverse, cameraChanged, this.temp, cache.culler);
                    this.edges[i].sync(this.lines, i * paletteSize, camera.matrixWorldInverse, cameraChanged, this.temp, cache.culler);
                }
                this.culling = cache.culler?.enabled;
                for (const e of this.ghosts) {
                    e.lineWorld.copy(e.line.matrixWorld);
                    e.attr = e.line.geometry.attributes.position;
                    e.outlineVersion = e.attr.version;
                }
                for (const e of entries) {
                    if (e.moved) {
                        e.world.copy(e.mesh.matrixWorld);
                        e.lineWorld.copy(e.line.matrixWorld);
                    }
                    if (e.edited) {
                        const g = e.geometry = e.mesh.geometry;
                        e.index = g.index;
                        e.indexVersion = g.index.version;
                        e.attr = e.line.geometry.attributes.position;
                        e.outlineVersion = e.attr.version;
                        for (const name of selectedAttributes) e[name] = g.attributes[name].version;
                    }
                }
                if (cameraChanged || layout) {
                    this.inverse.copy(camera.matrixWorldInverse);
                    this.projection.copy(camera.projectionMatrix);
                }
                this.revision = cache.nativeCubeRevision;
            } else {
                for (const edge of this.edges) {
                    const mat = edge.mesh.material;
                    mat.color.copy(outline.color);
                    mat.linewidth = outline.linewidth;
                    mat.depthTest = outline.depthTest;
                    mat.opacity = outline.opacity;
                }
            }
            const list = this.view.children;
            list.length = 0;
            if (this.grouped) {
                for (const draw of this.grouped.draws) list.push(draw.mesh);
            } else {
                for (const page of cache.pages) list.push(page.mesh);
            }
            for (const draw of this.draws) list.push(draw.mesh);
            for (const draw of this.edges) list.push(draw.mesh);
            // Multiple cubes sharing one origin can retain a common pivot.
            // Its real parent has already updated its world transform.
            if (cache.groupPivot) list.push(cache.groupPivot);
            else if (cache.nativeCubes.has(Canvas.pivot_marker?.parent)) list.push(Canvas.pivot_marker);
            scene.children[cache.viewIndex] = this.view;
            if (ghostCount) scene.children[ghostIndex] = this.empty;
            cache.selectionCubes = count;
            cache.selectionDraws = this.draws.length + this.edges.length;
        }

        disposeDraws() {
            for (const draw of this.draws) draw.dispose();
            for (const draw of this.edges) draw.dispose();
            this.draws.length = this.edges.length = 0;
        }

        dispose() {
            this.disposeDraws();
            this.entries.length = this.lines.length = this.ghosts.length = this.view.children.length = 0;
        }
    }
