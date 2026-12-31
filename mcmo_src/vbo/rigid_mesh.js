    // A rigid batch owns compact geometry in one parent's local coordinates.
    // The original Cube meshes remain attached to the native scene for picking.
    class RigidMesh {
        constructor(parent, cubes) {
            const count = this.capacity = this.next = this.size = cubes.length;
            const vertices = count * VERTICES_PER_CUBE;
            const position = new Float32Array(vertices * 3);
            const normal = new Float32Array(vertices * 3);
            const uv = new Float32Array(vertices * 2);
            const highlight = new Uint8Array(vertices);
            const offsets = this.offsets = new Uint32Array(count + 1);
            const normalMatrix = new THREE.Matrix3(), vertex = new THREE.Vector3();
            let indexCapacity = 0;
            for (const {mesh} of cubes) {
                if (mesh.visible) indexCapacity += mesh.geometry.index.count;
            }
            const index = new Uint16Array(indexCapacity);
            let used = 0;
            for (let slot = 0; slot < count; slot++) {
                const {mesh} = cubes[slot];
                const source = mesh.geometry.attributes;
                const start = slot * VERTICES_PER_CUBE;
                normalMatrix.getNormalMatrix(mesh.matrix);
                for (let i = 0; i < VERTICES_PER_CUBE; i++) {
                    const offset = (start + i) * 3;
                    vertex.fromBufferAttribute(source.position, i).applyMatrix4(mesh.matrix).toArray(position, offset);
                    vertex.fromBufferAttribute(source.normal, i).applyNormalMatrix(normalMatrix).toArray(normal, offset);
                }
                uv.set(source.uv.array, start * 2);
                highlight.set(source.highlight.array, start);
                if (mesh.visible) {
                    const {array, count: length} = mesh.geometry.index;
                    for (let i = 0; i < length; i += 3) {
                        const a = array[i], b = array[i + 1], c = array[i + 2];
                        if (a === b || a === c || b === c) continue;
                        index[used++] = start + a;
                        index[used++] = start + b;
                        index[used++] = start + c;
                    }
                }
                offsets[slot + 1] = used;
            }

            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
            geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
            geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
            geometry.setAttribute('highlight', makeDynamicAttribute(highlight, 1));
            geometry.setIndex(new THREE.BufferAttribute(used === index.length ? index : index.slice(0, used), 1));
            geometry.setDrawRange(0, used);
            const first = cubes[0].mesh;
            const mesh = this.mesh = new THREE.Mesh(geometry, first.material);
            mesh.name = 'MCMO merged mesh';
            mesh.userData.mcmo_vbo = mesh.userData.mcmo_merged = true;
            mesh.matrixAutoUpdate = mesh.frustumCulled = false;
            mesh.renderOrder = first.renderOrder;
            mesh.layers.mask = first.layers.mask;
            mesh.visible = used > 0;
            mesh.raycast = () => {};
            mesh.parent = parent;
        }

        // Preserve the native transform rounding when several local pivots
        // fit in a single shader palette. Dense bones stay baked into one
        // rigid frame, independent of how many Cube origins they contain.
        bindFrames(cubes) {
            this.sources = cubes;
            const frames = new Map(), slots = new Uint8Array(cubes.length);
            for (let i = 0; i < cubes.length; i++) {
                const mesh = cubes[i].mesh;
                const key = mesh.matrix.elements.join(',');
                if (!frames.has(key)) {
                    if (frames.size === paletteSize) return;
                    frames.set(key, {slot: frames.size, mesh});
                }
                slots[i] = frames.get(key).slot;
            }
            this.frames = Array.from(frames.values(), frame => frame.mesh);
            this.frameSlots = slots;
        }

        writeSlot(name, slot, values) {
            if (!writeAttribute(this.mesh.geometry.attributes[name], slot, values)) return;
            if (name === 'position' && this.cache) this.cache.cullPagesChanged = true;
            if (!this.groupPart) return;
            const {draw, offset} = this.groupPart;
            const target = draw.geometry.attributes[name];
            const start = offset * target.itemSize + slot * values.length;
            target.array.set(values, start);
            markRange(target, start, values.length);
        }

        dispose() {
            this.mesh.parent = null;
            this.mesh.geometry.dispose();
        }
    }

    // Three sorts transparent objects by projected pivot, then object id.
    // Even binary alpha needs that order on coincident faces with different
    // UVs. Check the small bone bounds only on pose changes. Only cubes in
    // overlapping regions need separate render-list entries.
    class RigidCutoutOrder {
        constructor(pages) {
            this.items = Array.from(pages, page => {
                const geometry = page.mesh.geometry;
                geometry.computeBoundingBox();
                page.sortedSlots = new Set();
                return {page, local: geometry.boundingBox, world: new THREE.Box3(), next: new Set(),
                    matrix: new THREE.Matrix4(), revision: 0};
            });
            this.bodies = [];
        }

        // Reuse the hover BVH builder in bone space. Lazily descend into
        // overlapping branches instead of comparing every pair of Cubes.
        tree(item) {
            if (item.tree) return item.tree;
            const {page} = item;
            const positions = page.mesh.geometry.attributes.position.array;
            const leaves = [];
            for (let slot = 0; slot < page.size; slot++) {
                if (page.offsets[slot] === page.offsets[slot + 1]) continue;
                const box = new THREE.Box3().setFromArray(
                    positions.subarray(slot * cubePositionSize, (slot + 1) * cubePositionSize));
                leaves.push({slot, box, center: box.getCenter(new THREE.Vector3())});
            }
            return item.tree = buildCubeHoverTree(leaves);
        }

        bounds(item, node) {
            if (node.revision !== item.revision) {
                node.revision = item.revision;
                (node.world ??= new THREE.Box3()).copy(node.box).applyMatrix4(item.matrix).expandByScalar(.00001);
            }
            return node.world;
        }

        touches(item, node, box) {
            if (!this.bounds(item, node).intersectsBox(box)) return false;
            return !node.left || this.touches(item, node.left, box) || this.touches(item, node.right, box);
        }

        collect(item, node, other) {
            const box = this.bounds(item, node);
            if (!box.intersectsBox(other.world)) return;
            if (node.left) {
                this.collect(item, node.left, other);
                this.collect(item, node.right, other);
            } else if (!item.next.has(node.slot) && this.touches(other, this.tree(other), box)) {
                item.next.add(node.slot);
            }
        }

        refresh() {
            this.bodies.length = 0;
            for (const item of this.items) {
                item.next.clear();
                const matrix = item.page.mesh.parent.matrixWorld;
                if (!item.revision || !item.matrix.equals(matrix)) {
                    item.revision++;
                    item.matrix.copy(matrix);
                    item.world.copy(item.local).applyMatrix4(matrix).expandByScalar(.00001);
                }
            }
            this.items.sort((a, b) => a.world.min.x - b.world.min.x);
            for (let i = 0; i < this.items.length; i++) {
                const a = this.items[i];
                for (let j = i + 1; j < this.items.length; j++) {
                    const b = this.items[j];
                    if (b.world.min.x > a.world.max.x) break;
                    if (!a.page.mesh.geometry.index.count || !b.page.mesh.geometry.index.count ||
                        a.page.mesh.renderOrder !== b.page.mesh.renderOrder || !a.world.intersectsBox(b.world)) continue;
                    this.collect(a, this.tree(a), b);
                    this.collect(b, this.tree(b), a);
                }
            }
            for (const item of this.items) {
                const {page, next} = item;
                const old = page.sortedSlots;
                if (old.size !== next.size) page.groupPart.draw.indexDirty = true;
                for (const slot of next) {
                    if (!old.has(slot)) page.groupPart.draw.indexDirty = true;
                    // Keep native world matrices, id, material and geometry.
                    // Outlines and pivots are still submitted by RigidOutlines.
                    const views = item.views ??= [];
                    const body = views[slot] ??= Object.assign(Object.create(page.sources[slot].mesh), {children: []});
                    this.bodies.push(body);
                }
                page.sortedSlots = next;
                item.next = old;
            }
        }

        submit(grouped, scene) {
            if (this.dirty) {
                this.refresh();
                this.dirty = false;
                for (const draw of grouped.draws) if (draw.indexDirty) draw.pack();
            }
            for (const mesh of this.bodies) scene.children.push(mesh);
            return this.bodies.length;
        }
    }

    function unchangedRigidCube(cache, cube, record) {
        const mesh = cube.mesh;
        if (mesh !== record.mesh || mesh.parent !== record.branch.parent || mesh.visible !== record.active ||
            mesh.material !== record.page.mesh.material || mesh.layers.mask !== record.page.mesh.layers.mask ||
            mesh.renderOrder !== record.page.mesh.renderOrder || mesh.geometry !== record.geometry ||
            !cache.eligible(mesh) || cache.needsNative(cube, mesh)) return false;
        const {attributes, index} = mesh.geometry;
        const local = mesh.matrixAutoUpdate ?
            cache.auditMatrix.compose(mesh.position, mesh.quaternion, mesh.scale) : mesh.matrix;
        return record.matrix.equals(local) && record.index === index && record.indexVersion === index.version &&
            record.position === attributes.position.version && record.normal === attributes.normal.version &&
            record.uv === attributes.uv.version && record.highlight === attributes.highlight.version;
    }

    function rigidOutlineTransform(line) {
        const {position, quaternion, scale} = line;
        return line.matrixAutoUpdate && position.lengthSq() === 0 && quaternion.x === 0 &&
            quaternion.y === 0 && quaternion.z === 0 && quaternion.w === 1 &&
            scale.x === 1 && scale.y === 1 && scale.z === 1;
    }

    // A selection changes only the edge mesh of the affected bone. Use
    // exactly the same local space as its surface, including nonzero pivots.
    // Neither camera movement nor an animated pose repacks any vertices.
    class RigidOutlines {
        constructor(cache) {
            this.cache = cache;
            this.entries = new Set();
            this.dirty = new Set();
            this.lines = new Map();
            this.batches = new Map();
            this.submit = (renderer, scene) => {
                const pivot = Canvas.pivot_marker, mesh = pivot?.parent;
                if (pivot?.visible && mesh?.visible && cache.branches.get(mesh.parent)?.cached.has(mesh) &&
                    this.visible(mesh.parent)) {
                    pivot.updateMatrixWorld(true);
                    scene.children.push(pivot);
                }
                const grouped = cache.groupBatches;
                if (grouped?.cutouts && scene.children[cache.viewIndex] === grouped.view) {
                    cache.modeFallbacks = grouped.cutouts.submit(grouped, scene);
                }
                const material = Canvas.outlineMaterial;
                const palette = grouped && scene.children[cache.viewIndex] === grouped.view && material?.isLineBasicMaterial &&
                    material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile && !material.vertexColors &&
                    !material.map && !material.clippingPlanes && !material.stencilWrite ? grouped : null;
                if (palette !== this.palette || this.material !== material || this.version !== material?.version) {
                    this.resetDraws();
                    this.palette = palette;
                    this.material = material;
                    this.version = material?.version;
                    for (const record of this.entries) this.include(record);
                }
                this.rebuildLines();
                for (const [batch, line] of this.lines) {
                    if (this.palette) {
                        const copy = line.material;
                        copy.color.copy(material.color);
                        copy.depthTest = material.depthTest;
                        copy.depthWrite = material.depthWrite;
                        copy.linewidth = material.linewidth;
                        copy.opacity = material.opacity;
                        copy.visible = material.visible;
                    } else {
                        if (!this.visible(batch.parent)) continue;
                        line.matrixWorld.copy(batch.parent.matrixWorld);
                    }
                    scene.children.push(line);
                    cache.selectionDraws++;
                }
            };
        }

        visible(node) {
            for (; node && node !== this.cache.scene; node = node.parent) if (!node.visible) return false;
            return node === this.cache.scene;
        }

        track(record, selected) {
            const line = record.active && record.mesh.outline?.visible ? record.mesh.outline : null;
            const attr = line?.geometry.attributes.position;
            record.selected = !!selected;
            if (line === record.line && record.lineAttr === attr && record.lineVersion === attr?.version) return;
            this.cache.bulk?.updateOutline(record.cube);
            record.line = line;
            record.lineAttr = attr;
            record.lineVersion = attr?.version;
            if (!line && !this.entries.delete(record)) return;
            if (line) {
                this.entries.add(record);
                this.include(record);
            } else {
                this.batches.get(record.edgeBatch)?.delete(record);
                this.dirty.add(record.edgeBatch);
                record.edgeBatch = null;
            }
        }

        include(record) {
            const batch = record.edgeBatch = this.palette && record.page.groupPart?.draw || record.branch;
            if (!this.batches.has(batch)) this.batches.set(batch, new Set());
            this.batches.get(batch).add(record);
            this.dirty.add(batch);
        }

        dropLine(line) {
            line.geometry.dispose();
            if (line.userData.mcmo_palette) line.material.dispose();
        }

        rebuildLines() {
            for (const batch of this.dirty) {
                const previous = this.lines.get(batch);
                if (previous) {
                    this.dropLine(previous);
                    this.lines.delete(batch);
                }
                const records = this.batches.get(batch);
                const count = records.size;
                if (!count) {
                    this.batches.delete(batch);
                    continue;
                }
                const vertices = count * outlineVertices;
                const positions = new Float32Array(vertices * 3);
                const bones = this.palette && new Uint8Array(vertices);
                const indices = new (vertices <= 65535 ? Uint16Array : Uint32Array)(count * (outlineVertices - 1) * 2);
                const point = new THREE.Vector3();
                let offset = 0, index = 0;
                for (const record of records) {
                    const {page, slot} = record;
                    if (bones) bones.fill(page.groupPart.frameBase + (page.frameSlots?.[slot] || 0), offset, offset + outlineVertices);
                    for (let i = 0; i < outlineVertices; i++, offset++) {
                        point.fromBufferAttribute(record.lineAttr, i);
                        if (!bones || !page.frames) point.applyMatrix4(record.matrix);
                        point.toArray(positions, offset * 3);
                        if (i) {
                            indices[index++] = offset - 1;
                            indices[index++] = offset;
                        }
                    }
                }
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
                geometry.setIndex(new THREE.BufferAttribute(indices, 1));
                const line = new THREE.LineSegments(geometry, bones ? this.material.clone() : this.material);
                if (bones) {
                    // The surface and outline share a matrix palette. The
                    // culler can skip the body, so also refresh it here.
                    geometry.setAttribute('mcmoBone', new THREE.BufferAttribute(bones, 1));
                    line.userData.mcmo_palette = true;
                    line.material.onBeforeCompile = shader => {
                        outlinePalette(shader);
                        shader.uniforms.mcmoView = {value: batch.modelView};
                    };
                    line.material.customProgramCacheKey = () => 'mcmo_outline_' + paletteSize;
                    line.onBeforeRender = batch.mesh.onBeforeRender;
                }
                line.name = 'MCMO merged outlines';
                line.userData.mcmo_vbo = true;
                line.renderOrder = 2;
                line.matrixAutoUpdate = line.frustumCulled = false;
                line.raycast = () => {};
                this.lines.set(batch, line);
                this.cache.merged.outlineBuilds++;
            }
            this.dirty.clear();
        }

        resetDraws() {
            for (const line of this.lines.values()) this.dropLine(line);
            this.lines.clear();
            this.dirty.clear();
            this.batches.clear();
        }

        dispose() {
            this.resetDraws();
            this.entries.clear();
            this.palette = null;
        }
    }
