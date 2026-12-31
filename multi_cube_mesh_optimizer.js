// GENERATED FILE - DO NOT EDIT DIRECTLY.
// Edit files in mcmo_src/vbo/ and run: node mcmo_build.mjs

// ---- header.js ----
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

// ---- geometry.js ----
    const VERTICES_PER_CUBE = 24;
    const INDICES_PER_CUBE = 36;

    function affineTransform(matrix) {
        const e = matrix.elements;
        return e[3] === 0 && e[7] === 0 && e[11] === 0 && Math.abs(e[15] - 1) <= 1e-14;
    }

    // OrbitControls' spherical round trip can keep oscillating by a few
    // double-precision bits at rest. Compare against the last applied view,
    // not the previous frame. Do not change the camera or its picking ray.
    function sameViewMatrix(applied, current) {
        if (applied.equals(current)) return true;
        const a = applied.elements, b = current.elements;
        for (let i = 0; i < 16; i++) {
            const tolerance = i >= 12 && i < 15 ? 1e-12 : 1e-14;
            if (!(Math.abs(a[i] - b[i]) <= tolerance)) return false;
        }
        return true;
    }

    // r129 accepts one contiguous range, in array elements (not bytes).
    // Successive edits before a draw must retain the earlier dirty span.
    function markRange(attribute, offset, count) {
        const range = attribute.updateRange;
        if (range.count < 0) {
            range.offset = offset;
            range.count = count;
        } else {
            const end = Math.max(range.offset + range.count, offset + count);
            range.offset = Math.min(range.offset, offset);
            range.count = end - range.offset;
        }
        attribute.needsUpdate = true;
    }

    function writeAttribute(attribute, slot, values) {
        const offset = slot * values.length;
        for (let i = 0; i < values.length; i++) {
            if (attribute.array[offset + i] !== values[i]) {
                attribute.array.set(values, offset);
                markRange(attribute, offset, values.length);
                return true;
            }
        }
        return false;
    }

    function makeDynamicAttribute(array, size) {
        const attribute = new THREE.BufferAttribute(array, size);
        attribute.setUsage(THREE.DynamicDrawUsage);
        // Initial bufferData always uploads the whole array. Unlike sub-data
        // updates, that path does not reset updateRange itself in r129.
        attribute.onUpload(() => { attribute.updateRange.count = -1; });
        return attribute;
    }

    class CubeBufferPage {
        constructor(parent, material, renderOrder, layerMask, capacity) {
            this.capacity = capacity;
            this.size = 0;
            this.next = 0;
            this.free = [];
            const vertices = capacity * VERTICES_PER_CUBE;
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', makeDynamicAttribute(new Float32Array(vertices * 3), 3));
            geometry.setAttribute('normal', makeDynamicAttribute(new Float32Array(vertices * 3), 3));
            geometry.setAttribute('uv', makeDynamicAttribute(new Float32Array(vertices * 2), 2));
            geometry.setAttribute('highlight', makeDynamicAttribute(new Uint8Array(vertices), 1));
            geometry.setIndex(makeDynamicAttribute(new Uint16Array(capacity * INDICES_PER_CUBE), 1));
            this.mesh = new THREE.Mesh(geometry, material);
            this.mesh.name = 'MCMO VBO';
            this.mesh.userData.mcmo_vbo = true;
            this.mesh.renderOrder = renderOrder;
            this.mesh.layers.mask = layerMask;
            this.mesh.matrixAutoUpdate = false;
            this.mesh.frustumCulled = false;
            this.mesh.raycast = () => {};
            // Only establish the matrix reference. The native tree never owns this Mesh.
            this.mesh.parent = parent;
            this.positions = new Float32Array(VERTICES_PER_CUBE * 3);
            this.normals = new Float32Array(VERTICES_PER_CUBE * 3);
            this.indices = new Uint16Array(INDICES_PER_CUBE);
            this.normalMatrix = new THREE.Matrix3();
            this.vertex = new THREE.Vector3();
        }

        add(mesh) {
            const slot = this.free.length ? this.free.pop() : this.next++;
            this.size++;
            this.mesh.geometry.setDrawRange(0, this.next * INDICES_PER_CUBE);
            this.write(slot, mesh);
            return slot;
        }

        remove(slot) {
            this.setActive(slot, null, false);
            this.free.push(slot);
            this.size--;
        }

        // A grouped draw owns a separate GPU buffer. Mirror only the changed
        // slot here so a fallback draw consuming updateRange cannot lose it.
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

        write(slot, mesh) {
            const source = mesh.geometry.attributes;
            const vector = this.vertex;
            this.normalMatrix.getNormalMatrix(mesh.matrix);
            for (let i = 0; i < VERTICES_PER_CUBE; i++) {
                vector.fromBufferAttribute(source.position, i).applyMatrix4(mesh.matrix);
                if (this.paintOrigin) vector.sub(this.paintOrigin);
                vector.toArray(this.positions, i * 3);
                vector.fromBufferAttribute(source.normal, i).applyNormalMatrix(this.normalMatrix);
                vector.toArray(this.normals, i * 3);
            }
            this.writeSlot('position', slot, this.positions);
            this.writeSlot('normal', slot, this.normals);
            this.writeSlot('uv', slot, source.uv.array);
            this.writeSlot('highlight', slot, source.highlight.array);
            this.setActive(slot, mesh, true);
        }

        setActive(slot, mesh, active) {
            const base = slot * VERTICES_PER_CUBE;
            // A disabled slot contains degenerate triangles. Removing a face
            // or selecting a cube never moves the following cubes' vertices.
            this.indices.fill(base);
            if (active) {
                const source = mesh.geometry.index;
                for (let i = 0; i < source.count; i++) this.indices[i] = base + source.array[i];
            }
            if (writeAttribute(this.mesh.geometry.index, slot, this.indices) && this.groupPart) {
                this.groupPart.draw.indexDirty = true;
            }
        }

        dispose() {
            this.mesh.parent = null;
            this.mesh.geometry.dispose();
        }
    }

// ---- frustum.js ----
    // Visibility belongs to the renderer's private draw streams. Never change
    // Cube.visibility, the native Mesh/Line, or the raycaster's candidates.
    const cullBlockSize = 32;
    const cubePositionSize = VERTICES_PER_CUBE * 3;
    class ViewFrustum {
        constructor(cache) {
            this.cache = cache;
            this.stats = {enabled: false, tested: 0, skipped: 0, culledSlots: 0, passes: 0};
            this.frustum = new THREE.Frustum();
            this.screen = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.inverse = new THREE.Matrix4();
            this.box = new THREE.Box3();
            this.local = new THREE.Box3();
            this.point = new THREE.Vector3();
            this.submit = (renderer, scene, camera) => {
                // r129 calls this after updating both the camera and skeleton
                // and before traversing the view to construct the render list.
                const bulk = cache.bulkActive ? cache.bulk : null;
                const grouped = cache.groupBatches && scene.children[cache.viewIndex] === cache.groupBatches.view;
                const enabled = !!state.settings.frustum_culling && !renderer.xr?.isPresenting &&
                    !camera.isArrayCamera && !bulk?.ghost.visible && !bulk?.sliderPreview;
                const routeChanged = this.enabled !== enabled || this.bulk !== bulk || this.grouped !== grouped;
                const moved = enabled && this.updateCamera(camera);
                this.bulk = bulk;
                this.grouped = grouped;
                this.enabled = this.stats.enabled = enabled;
                if (bulk) {
                    if (routeChanged || moved || (enabled && (bulk.upload || bulk.sizesChanged || bulk.layout))) {
                        if (bulk.rigid) this.filterRigid(bulk);
                        else this.filterBulk(bulk);
                    }
                } else if (routeChanged || moved || (enabled && cache.cullPagesChanged)) {
                    this.filterPages(grouped);
                    cache.cullPagesChanged = false;
                }
                this.forward.call(scene, renderer, scene, camera);
            };
        }

        updateCamera(camera) {
            const {projectionMatrix, matrixWorldInverse} = camera;
            if (this.camera === camera && this.projection.equals(projectionMatrix) &&
                sameViewMatrix(this.inverse, matrixWorldInverse)) return false;
            this.camera = camera;
            this.projection.copy(projectionMatrix);
            this.inverse.copy(matrixWorldInverse);
            this.frustum.setFromProjectionMatrix(this.screen.multiplyMatrices(projectionMatrix, matrixWorldInverse));
            this.margin = 0.0001 + 0.000002 * this.point.setFromMatrixPosition(camera.matrixWorld).length();
            return true;
        }

        startPass() {
            this.stats.tested = this.stats.skipped = this.stats.culledSlots = 0;
            this.stats.passes++;
        }

        intersects(box) {
            if (!this.enabled) return true;
            const {min, max} = box;
            // Uniforms are Float32. Allow for cancellation with large camera
            // offsets and fail open for degenerate or non-finite bounds.
            const pad = this.margin + 0.000002 * Math.max(Math.abs(min.x), Math.abs(min.y), Math.abs(min.z),
                Math.abs(max.x), Math.abs(max.y), Math.abs(max.z));
            return !Number.isFinite(pad) || this.frustum.intersectsBox(this.box.copy(box).expandByScalar(pad));
        }

        filterPages(grouped) {
            this.startPass();
            for (const page of this.cache.pages) {
                const {geometry, parent} = page.mesh;
                const position = geometry.attributes.position;
                const blocks = page.cullBlocks ??= [];
                const dirty = page.cullVersion !== position.version;
                page.cullVersion = position.version;
                const world = page.paintOrigin ? page.mesh.matrixWorld : parent.matrixWorld;
                const moved = !page.cullWorld?.equals(world);
                if (moved) (page.cullWorld ??= new THREE.Matrix4()).copy(world);
                let first = page.next, end = 0;
                for (let slot = 0, i = 0; slot < page.next; slot += cullBlockSize, i++) {
                    const next = Math.min(slot + cullBlockSize, page.next);
                    const block = blocks[i] ??= {box: new THREE.Box3(), world: new THREE.Box3(), visible: true};
                    const resized = next !== block.end;
                    if (dirty || resized) {
                        block.end = next;
                        block.box.setFromArray(position.array.subarray(slot * cubePositionSize, next * cubePositionSize));
                    }
                    if (dirty || resized || moved) block.world.copy(block.box).applyMatrix4(world);
                    const visible = this.intersects(block.world);
                    if (visible !== block.visible) {
                        block.visible = visible;
                        if (page.groupPart) page.groupPart.draw.indexDirty = true;
                    }
                    if (visible) {
                        first = Math.min(first, slot);
                        end = next;
                    } else this.stats.skipped++;
                    this.stats.tested++;
                }
                if (grouped) {
                    for (let i = 0; i < blocks.length; i++) {
                        if (!blocks[i].visible) this.stats.culledSlots += blocks[i].end - i * cullBlockSize;
                    }
                } else {
                    // Keep the stable, partially writable source index. Trim
                    // offscreen prefixes/suffixes without moving any slots.
                    const count = Math.max(0, end - first);
                    const startIndex = count ? page.offsets?.[first] ?? first * INDICES_PER_CUBE : 0;
                    const indices = page.offsets ? page.offsets[end] - startIndex : count * INDICES_PER_CUBE;
                    geometry.setDrawRange(startIndex, indices);
                    page.mesh.visible = indices > 0;
                    this.stats.culledSlots += page.next - count;
                }
            }
            if (grouped) for (const draw of this.cache.groupBatches.draws) {
                if (draw.indexDirty) draw.pack();
                draw.mesh.visible = draw.geometry.drawRange.count > 0;
            }
        }

        // Group consecutive immutable slots by parent. Scrubbing changes
        // bone matrices, but never needs another walk over Cube vertices.
        filterRigid(bulk) {
            this.startPass();
            let blocks = bulk.cullBlocks;
            if (!blocks || bulk.sizesChanged) {
                bulk.cullBlocks = blocks = [];
                const body = bulk.body.geometry.attributes.position.array;
                const lines = bulk.edges.geometry.attributes.position.array;
                const lineSize = outlineVertices * 3;
                let block;
                for (const e of bulk.entries) {
                    const parent = e.record.branch.parent;
                    if (!block || block.parent !== parent || block.count === cullBlockSize) {
                        block = {parent, count: 0, box: new THREE.Box3(), world: new THREE.Box3(), visible: true};
                        blocks.push(block);
                    }
                    this.local.makeEmpty();
                    this.expand(this.local, body, e.slot * cubePositionSize, cubePositionSize);
                    this.expand(this.local, lines, e.slot * lineSize, lineSize);
                    // The ordered stream holds original mesh-local vertices.
                    // Bake the fixed Cube pivot into the bone-local box once.
                    block.box.union(this.local.applyMatrix4(e.record.matrix));
                    block.count++;
                    e.block = block;
                }
                bulk.visibilityChanged = true;
            }
            for (const block of blocks) {
                const world = block.parent.matrixWorld;
                if (!block.matrix?.equals(world)) {
                    (block.matrix ??= new THREE.Matrix4()).copy(world);
                    block.world.copy(block.box).applyMatrix4(world);
                }
                const visible = this.intersects(block.world);
                if (block.visible !== visible) {
                    block.visible = visible;
                    bulk.visibilityChanged = true;
                }
                this.stats.tested++;
                if (!visible) {
                    this.stats.skipped++;
                    this.stats.culledSlots += block.count;
                }
            }
        }

        // Positions of fully selected meshes are local to individual pivots.
        // Build world boxes in fixed slot order, independent of depth sorting.
        filterBulk(bulk) {
            this.startPass();
            const blocks = bulk.cullBlocks ??= [];
            // A GPU drag can bypass filtering for many draws. Refit the
            // bounds on return even if the uploads have already completed.
            const dirty = bulk.upload || bulk.sizesChanged || !blocks.length || !bulk.cullValid;
            bulk.cullValid = this.enabled;
            const body = bulk.body.geometry.attributes.position.array;
            const lines = bulk.edges.geometry.attributes.position.array;
            const lineSize = outlineVertices * 3;
            for (let slot = 0, i = 0; slot < bulk.entries.length; slot += cullBlockSize, i++) {
                const end = Math.min(slot + cullBlockSize, bulk.entries.length);
                const block = blocks[i] ??= {box: new THREE.Box3(), visible: true};
                if (dirty) {
                    block.box.makeEmpty();
                    for (let j = slot; j < end; j++) {
                        const e = bulk.entries[j];
                        e.block = block;
                        this.local.makeEmpty();
                        this.expand(this.local, body, j * cubePositionSize, cubePositionSize);
                        this.expand(this.local, lines, j * lineSize, lineSize);
                        block.box.union(this.local.applyMatrix4(e.mesh.matrixWorld));
                    }
                }
                const visible = this.intersects(block.box);
                if (block.visible !== visible) {
                    block.visible = visible;
                    // Visibility never changes the camera-space depth order
                    // or the matrix texture. Only repack visible index ranges.
                    bulk.visibilityChanged = true;
                }
                this.stats.tested++;
                if (!visible) {
                    this.stats.skipped++;
                    this.stats.culledSlots += end - slot;
                }
            }
        }

        expand(box, array, start, length) {
            for (let n = start; n < start + length; n += 3) box.expandByPoint(this.point.fromArray(array, n));
        }
    }

// ---- group_batches.js ----
    // Three r129 binds a separate VAO and model matrix per mesh. A WebGL
    // multi-draw cannot share those bindings. Give a set of compatible pages
    // one index buffer and address its original matrices by a vertex attribute.
    const paletteSize = 32;
    const paletteCubes = Math.floor(65535 / VERTICES_PER_CUBE);
    // Three does not bump material.version for every render-state change.
    // Check the live properties directly, including changes from plugins.
    function sameGroupMaterial(a, b) {
        return a.depthFunc === b.depthFunc && a.colorWrite === b.colorWrite && a.side === b.side &&
            a.polygonOffset === b.polygonOffset && a.polygonOffsetUnits === b.polygonOffsetUnits &&
            a.polygonOffsetFactor === b.polygonOffsetFactor && a.alphaTest === b.alphaTest &&
            a.alphaToCoverage === b.alphaToCoverage && a.toneMapped === b.toneMapped &&
            a.premultipliedAlpha === b.premultipliedAlpha && a.dithering === b.dithering && a.precision === b.precision &&
            a.stencilWrite === b.stencilWrite && a.stencilWriteMask === b.stencilWriteMask &&
            a.stencilFunc === b.stencilFunc && a.stencilRef === b.stencilRef && a.stencilFuncMask === b.stencilFuncMask &&
            a.stencilFail === b.stencilFail && a.stencilZFail === b.stencilZFail && a.stencilZPass === b.stencilZPass &&
            a.clipping === b.clipping && a.clippingPlanes === b.clippingPlanes && a.fog === b.fog &&
            a.lights === b.lights && a.glslVersion === b.glslVersion;
    }

    function paletteShader(material, cutout = false) {
        if (!material.isShaderMaterial || material.glslVersion || material.lights ||
            material.transparent !== cutout || (!cutout && (material.side !== THREE.DoubleSide || material.clipping)) ||
            material.clippingPlanes ||
            material.onBuild !== THREE.Material.prototype.onBuild || material.stencilWrite ||
            material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ||
            Object.keys(material.defines || {}).length ||
            !(cutout || Canvas.emptyMaterials.includes(material) || Canvas.coloredSolidMaterials?.includes(material) ||
                material === Canvas.monochromaticSolidMaterial)) return;
        const source = material.vertexShader;
        if (!/attribute\s+float\s+highlight\s*;/.test(source) ||
            !/modelViewMatrix\s*\*\s*vec4\s*\(\s*position\s*,/.test(source) ||
            !/model(?:View)?Matrix\s*\*\s*vec4\s*\(\s*normal\s*,/.test(source) ||
            /#|mcmo|normalMatrix|gl_InstanceID|gl_VertexID/.test(cutout ?
                source.replace(/#include\s+<(?:common|clipping_planes_pars_vertex|clipping_planes_vertex)>/g, '') : source)) return;
        return 'attribute float mcmoBone;\nuniform mat4 mcmoView[' + paletteSize + '];\n' +
            'uniform mat4 mcmoWorld[' + paletteSize + '];\n' + source
                .replace(/\bmodelViewMatrix\b/g, 'mcmoView[int(mcmoBone)]')
                .replace(/\bmodelMatrix\b/g, 'mcmoWorld[int(mcmoBone)]');
    }

    class GroupDraw {
        constructor(pages, shader, capacity) {
            const first = pages[0].mesh;
            const source = this.source = first.material;
            this.version = source.version;
            this.vertex = source.vertexShader;
            this.fragment = source.fragmentShader;
            this.world = new Float32Array(16 * paletteSize);
            this.modelView = new Float32Array(16 * paletteSize);
            const material = source.clone();
            material.vertexShader = shader;
            // r129 resolves uniforms by key on each upload. Inherit the
            // stock map so a replaced uniform wrapper is visible immediately.
            material.uniforms = Object.assign(Object.create(source.uniforms), {
                mcmoView: {value: this.modelView}, mcmoWorld: {value: this.world}
            });
            this.uniforms = source.uniforms;

            const geometry = this.geometry = new THREE.BufferGeometry();
            const vertices = capacity * VERTICES_PER_CUBE;
            const bones = new Uint8Array(vertices);
            geometry.setAttribute('mcmoBone', new THREE.BufferAttribute(bones, 1));
            geometry.setIndex(makeDynamicAttribute(new Uint16Array(capacity * INDICES_PER_CUBE), 1));
            const attributes = ['position', 'normal', 'uv', 'highlight'];
            for (const name of attributes) {
                const {array, itemSize} = first.geometry.attributes[name];
                geometry.setAttribute(name, makeDynamicAttribute(new array.constructor(vertices * itemSize), itemSize));
            }
            this.parts = [];
            this.frames = [];
            this.indexDirty = true;
            let offset = 0;
            for (const page of pages) {
                const {mesh} = page;
                const end = offset + page.capacity * VERTICES_PER_CUBE;
                const frameBase = this.frames.length;
                if (page.frames) this.frames.push(...page.frames);
                else this.frames.push(mesh.parent);
                bones.fill(frameBase, offset, end);
                this.parts.push({page, offset, frameBase, index: mesh.geometry.index, draw: this});
                for (const name of attributes) {
                    const src = mesh.geometry.attributes[name];
                    geometry.attributes[name].array.set(src.array, offset * src.itemSize);
                }
                if (page.frames) for (let j = 0; j < page.size; j++) {
                    const slot = offset + j * VERTICES_PER_CUBE;
                    const input = page.sources[j].mesh.geometry.attributes;
                    bones.fill(frameBase + page.frameSlots[j], slot, slot + VERTICES_PER_CUBE);
                    geometry.attributes.position.array.set(input.position.array, slot * 3);
                    geometry.attributes.normal.array.set(input.normal.array, slot * 3);
                }
                offset = end;
            }
            const mesh = this.mesh = new THREE.Mesh(geometry, material);
            mesh.name = 'MCMO grouped VBO';
            if (pages[0].offsets) {
                mesh.name = 'MCMO merged bones';
                mesh.userData.mcmo_merged = true;
                geometry.attributes.position.setUsage(THREE.StaticDrawUsage);
                geometry.attributes.normal.setUsage(THREE.StaticDrawUsage);
                geometry.attributes.uv.setUsage(THREE.StaticDrawUsage);
            }
            mesh.userData.mcmo_vbo = true;
            mesh.matrixAutoUpdate = mesh.frustumCulled = false;
            mesh.renderOrder = first.renderOrder;
            mesh.layers.mask = first.layers.mask;
            mesh.raycast = () => {};
            const tmp = new THREE.Matrix4();
            const lastInverse = new THREE.Matrix4();
            let lastCamera;
            this.worldDirty = true;
            mesh.onBeforeRender = (renderer, scene, camera) => {
                const inverse = camera.matrixWorldInverse;
                const worldDirty = this.worldDirty;
                // The pose is refreshed by updateMatrixWorld before this draw.
                // Three still submits the same draw and uploads its uniforms.
                if (!worldDirty && camera === lastCamera && sameViewMatrix(lastInverse, inverse)) return;
                for (let i = 0; i < this.frames.length; i++) {
                    const world = this.frames[i].matrixWorld;
                    if (worldDirty) world.toArray(this.world, i * 16);
                    tmp.multiplyMatrices(inverse, world).toArray(this.modelView, i * 16);
                }
                this.worldDirty = false;
                lastInverse.copy(inverse);
                lastCamera = camera;
            };
        }

        sync() {
            const {source, mesh} = this;
            if (source.version !== this.version || source.vertexShader !== this.vertex ||
                source.fragmentShader !== this.fragment || source.uniforms !== this.uniforms ||
                !source.visible || source.transparent !== mesh.material.transparent || source.onBuild !== mesh.material.onBuild ||
                source.customProgramCacheKey !== mesh.material.customProgramCacheKey) return false;
            if (!sameGroupMaterial(source, mesh.material)) return false;
            // Source slots are stable even when selected, hidden or missing
            // faces. Only repack the short index stream on topology changes.
            if (this.indexDirty) this.pack();
            return true;
        }

        pack() {
            const {geometry} = this;
            const out = geometry.index.array;
            let count = 0;
            for (const {index, offset, page} of this.parts) {
                const a = index.array;
                for (let slot = 0, i = 0; slot < page.next; slot += cullBlockSize, i++) {
                    if (page.cullBlocks?.[i]?.visible === false) continue;
                    const stop = Math.min(slot + cullBlockSize, page.next);
                    if (page.offsets) {
                        // Static meshes already omit hidden cubes and missing faces.
                        if (page.sortedSlots?.size) {
                            for (let s = slot; s < stop; s++) {
                                if (page.sortedSlots.has(s)) continue;
                                for (let j = page.offsets[s]; j < page.offsets[s + 1]; j++) out[count++] = offset + a[j];
                            }
                        } else {
                            for (let j = page.offsets[slot]; j < page.offsets[stop]; j++) out[count++] = offset + a[j];
                        }
                        continue;
                    }
                    const start = slot * INDICES_PER_CUBE, end = stop * INDICES_PER_CUBE;
                    for (let j = start; j < end; j += 3) {
                        if (a[j] === a[j + 1] || a[j] === a[j + 2] || a[j + 1] === a[j + 2]) continue;
                        out[count++] = offset + a[j];
                        out[count++] = offset + a[j + 1];
                        out[count++] = offset + a[j + 2];
                    }
                }
            }
            geometry.setDrawRange(0, count);
            if (count) markRange(geometry.index, 0, count);
            this.indexDirty = false;
            this.mesh.visible = count > 0;
        }

        dispose() {
            for (const part of this.parts) {
                if (part.page.groupPart === part) part.page.groupPart = null;
            }
            this.mesh.geometry.dispose();
            this.mesh.material.dispose();
        }
    }

    class GroupBatches {
        static create(cache) {
            const batches = new Map();
            for (const page of cache.pages) {
                const mesh = page.mesh;
                const key = batchKey(mesh);
                if (!batches.has(key)) {
                    const shader = paletteShader(mesh.material, !!(cache.merged && cache.textures.get(mesh.material)?.binary));
                    if (!shader) return null;
                    batches.set(key, {shader, pages: []});
                }
                batches.get(key).pages.push(page);
            }
            if (!cache.merged && batches.size * 2 > cache.pages.size) return null;
            return new GroupBatches(cache, batches);
        }

        constructor(cache, batches) {
            this.draws = [];
            this.view = Object.create(cache.root);
            this.view.children = [];
            for (const {shader, pages} of batches.values()) {
                for (let i = 0; i < pages.length;) {
                    const start = i;
                    let count = 0, frames = 0;
                    while (i < pages.length && frames + (pages[i].frames?.length || 1) <= paletteSize &&
                        count + pages[i].capacity <= paletteCubes) {
                        frames += pages[i].frames?.length || 1;
                        count += pages[i++].capacity;
                    }
                    const draw = new GroupDraw(pages.slice(start, i), shader, count);
                    this.draws.push(draw);
                    this.view.children.push(draw.mesh);
                }
            }
            // The camera never changes bone transforms. Keep a flat pose
            // snapshot and use the original branch traversal when it changes,
            // so native raycasting and the hover index see the new matrices.
            this.pose = Array.from(cache.branches.keys(), bone => ({
                bone, parent: bone.parent, position: bone.position.clone(), quaternion: bone.quaternion.clone(),
                scale: bone.scale.clone(), world: bone.matrixWorld.clone()
            }));
            const sceneWorld = cache.scene.matrixWorld.clone();
            this.refresh = true;
            this.view.updateMatrixWorld = () => {
                if (!this.refresh && sceneWorld.equals(cache.scene.matrixWorld)) {
                    // These original meshes keep their real parents. A static
                    // bone pose can still have a moving cube, outline or pivot.
                    if (cache.selection?.revision === cache.nativeCubeRevision) {
                        cache.selection.updateTransforms();
                        cache.groupPivot?.updateMatrixWorld(true);
                        return;
                    }
                    const children = this.view.children;
                    for (let i = this.draws.length; i < children.length; i++) children[i].updateMatrixWorld(true);
                    return;
                }
                cache.model.view.updateMatrixWorld(true);
                if (this.cutouts) this.cutouts.dirty = true;
                if (cache.controls?.pivotParent) cache.controls.pivot.mesh.matrixWorld.copy(Canvas.pivot_marker.matrixWorld);
                for (const draw of this.draws) draw.worldDirty = true;
                sceneWorld.copy(cache.scene.matrixWorld);
                for (const entry of this.pose) {
                    const {bone} = entry;
                    entry.position.copy(bone.position);
                    entry.quaternion.copy(bone.quaternion);
                    entry.scale.copy(bone.scale);
                    entry.world.copy(bone.matrixWorld);
                }
                this.refresh = false;
            };
            // Publish the links only after all draws have been constructed.
            for (const draw of this.draws) {
                for (const part of draw.parts) part.page.groupPart = part;
            }
            if (cache.merged && cache.transparentOrders.size && cache.pages.size > 1) {
                this.cutouts = new RigidCutoutOrder(cache.pages);
            }
        }

        prepare(cache) {
            if (!cache.canFlattenGroupPivot()) return false;
            for (const entry of this.pose) {
                const {bone} = entry;
                if (!bone.visible || bone.parent !== entry.parent || !bone.matrixAutoUpdate ||
                    bone.renderOrder !== 0 || bone.layers.mask !== 1 ||
                    bone.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld ||
                    bone.scale.x <= 0 || bone.scale.y <= 0 || bone.scale.z <= 0) return false;
                if (!this.refresh && (!entry.position.equals(bone.position) || !entry.quaternion.equals(bone.quaternion) ||
                    !entry.scale.equals(bone.scale) || !entry.world.equals(bone.matrixWorld))) this.refresh = true;
            }
            const stock = THREE.Object3D.prototype;
            for (const [mesh, cube] of cache.nativeCubes) {
                const record = cache.records.get(cube);
                if (!record?.native || cube.mesh !== mesh || mesh.parent !== record.branch.parent ||
                    mesh.material !== record.page.mesh.material || mesh.renderOrder !== record.page.mesh.renderOrder ||
                    mesh.layers.mask !== record.page.mesh.layers.mask ||
                    mesh.updateMatrixWorld !== stock.updateMatrixWorld ||
                    mesh.onBeforeRender !== stock.onBeforeRender || mesh.onAfterRender !== stock.onAfterRender) return false;
                for (const child of mesh.children) {
                    if (child === Canvas.pivot_marker) continue;
                    if (child !== mesh.outline || !child.isLine || child.children.length) return false;
                }
            }
            for (const draw of this.draws) if (!draw.sync()) return false;
            if (this.nativeCubeRevision !== cache.nativeCubeRevision || this.groupPivot !== cache.groupPivot) {
                const children = this.view.children;
                children.length = this.draws.length;
                // Their slots have already been removed from the grouped
                // index stream. Keep the original mesh, helpers and callbacks.
                for (const mesh of cache.nativeCubes.keys()) children.push(mesh);
                if (cache.groupPivot) children.push(cache.groupPivot);
                this.nativeCubeRevision = cache.nativeCubeRevision;
                this.groupPivot = cache.groupPivot;
            }
            return true;
        }

        dispose() {
            for (const draw of this.draws) draw.dispose();
            this.view.children.length = 0;
        }
    }

// ---- selection_batches.js ----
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

// ---- rigid_mesh.js ----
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

// ---- selection_controls.js ----
    function stockControlNode(object) {
        const proto = THREE.Object3D.prototype;
        return object?.layers?.mask === 1 && !object.isGroup && !object.isLOD &&
            object.updateMatrix === proto.updateMatrix && object.updateMatrixWorld === proto.updateMatrixWorld &&
            object.onBeforeRender === proto.onBeforeRender && object.onAfterRender === proto.onAfterRender;
    }

    function stockControlMaterial(material, type, overlay) {
        const proto = THREE.Material.prototype;
        return material?.type === type && material.visible && material.color?.isColor && material.opacity === 1 &&
            material.transparent === overlay && material.depthTest !== overlay && material.depthWrite !== overlay &&
            material.blending === THREE.NormalBlending && !material.alphaTest && !material.alphaMap && !material.map &&
            !material.lightMap && !material.aoMap && !material.specularMap && !material.envMap &&
            !material.stencilWrite && !material.wireframe && !material.premultipliedAlpha &&
            !material.clippingPlanes && material.vertexColors !== overlay &&
            material.onBeforeCompile === proto.onBeforeCompile && material.onBuild === proto.onBuild &&
            material.customProgramCacheKey === proto.customProgramCacheKey && !material.defines;
    }

    function stockControlPart(object, type, overlay) {
        const geometry = object?.geometry;
        const position = geometry?.attributes.position;
        const count = geometry?.index?.count ?? position?.count;
        return stockControlNode(object) && object.visible && !object.children.length &&
            !object.castShadow && !object.receiveShadow && !object.morphTargetInfluences &&
            !object.isInstancedMesh && !object.isSkinnedMesh &&
            position?.itemSize === 3 && position.array instanceof Float32Array && !position.normalized &&
            count > 0 && count <= 512 && geometry.drawRange.start === 0 && geometry.drawRange.count >= count &&
            stockControlMaterial(object.material, type, overlay);
    }

    // Each viewport owns its buffers and upload ranges. Native handle objects
    // stay attached to Transformer and are still used by its input code.
    class ControlDraw {
        constructor(sources, overlay) {
            this.overlay = overlay;
            const reference = sources[0];
            const material = overlay ? (reference.isMesh ? new THREE.MeshBasicMaterial() :
                new THREE.LineBasicMaterial()).copy(reference.material) : reference.material;
            const geometry = new THREE.BufferGeometry();
            let vertices = 0;
            this.parts = sources.map(object => {
                const {position, color} = object.geometry.attributes;
                const index = object.geometry.index;
                const part = {object, position, color, index, start: vertices, count: index?.count ?? position.count,
                    version: position.version, colorVersion: color?.version, indexVersion: index?.version,
                    material: object.material, materialVersion: object.material.version,
                    matrix: object.matrix.clone(), bounds: new THREE.Box3(), screen: new Float64Array(4)};
                vertices += part.count;
                return part;
            });
            const positions = new Float32Array(vertices * 3);
            const colors = makeDynamicAttribute(new Float32Array(vertices * 3), 3);
            const vector = new THREE.Vector3();
            for (const part of this.parts) {
                for (let i = 0; i < part.count; i++) {
                    const from = part.index?.getX(i) ?? i;
                    vector.fromBufferAttribute(part.position, from);
                    if (!overlay) vector.applyMatrix4(part.matrix);
                    vector.toArray(positions, (part.start + i) * 3);
                    if (overlay) part.bounds.expandByPoint(vector);
                    else colors.array.set(part.color.array.subarray(from * 3, from * 3 + 3), (part.start + i) * 3);
                }
            }
            if (overlay) {
                material.color.setRGB(1, 1, 1);
                material.vertexColors = true;
            }
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geometry.setAttribute('color', colors);
            this.mesh = reference.isMesh ? new THREE.Mesh(geometry, material) : new THREE.LineSegments(geometry, material);
            this.mesh.matrixAutoUpdate = this.mesh.frustumCulled = false;
            this.mesh.matrixWorldNeedsUpdate = false;
            this.mesh.renderOrder = reference.renderOrder;
            this.mesh.raycast = () => {};
            this.mesh.name = overlay ? (reference.isMesh ? 'MCMO move arrows' : 'MCMO move axes') : 'MCMO pivot axes';
            this.syncColors();
        }

        matches(sources) {
            return this.parts.length === sources.length && this.parts.every((part, i) => {
                const object = sources[i], {position, color} = object.geometry.attributes, index = object.geometry.index;
                return object === part.object && position === part.position && color === part.color && index === part.index &&
                    position.version === part.version && color?.version === part.colorVersion && index?.version === part.indexVersion &&
                    object.material === part.material && object.material.version === part.materialVersion &&
                    (this.overlay ? sameControlMaterial(object.material, this.mesh.material) :
                        object.matrix.equals(part.matrix));
            });
        }

        syncColors() {
            if (!this.overlay) return;
            const color = this.mesh.geometry.attributes.color;
            for (const part of this.parts) {
                const {r, g, b} = part.object.material.color;
                if (r === part.r && g === part.g && b === part.b) continue;
                part.r = r;
                part.g = g;
                part.b = b;
                const end = 3 * (part.start + part.count);
                for (let i = part.start * 3; i < end; i += 3) {
                    color.array[i] = r;
                    color.array[i + 1] = g;
                    color.array[i + 2] = b;
                }
                markRange(color, part.start * 3, part.count * 3);
            }
        }

        dispose() {
            this.mesh.geometry.dispose();
            if (this.overlay) this.mesh.material.dispose();
        }
    }

    function sameControlMaterial(a, b) {
        return a.depthFunc === b.depthFunc && a.colorWrite === b.colorWrite && a.side === b.side &&
            a.polygonOffset === b.polygonOffset && a.polygonOffsetUnits === b.polygonOffsetUnits &&
            a.polygonOffsetFactor === b.polygonOffsetFactor && a.alphaToCoverage === b.alphaToCoverage &&
            a.toneMapped === b.toneMapped && a.precision === b.precision && a.fog === b.fog &&
            a.dithering === b.dithering && a.linewidth === b.linewidth;
    }

    // Conservative test for a transparent axis line crossing another axis's
    // arrow. Reordering the arrows before the lines is safe outside those overlaps.
    function intersectsControlArrow(line, box, px, py) {
        let t0 = 0, t1 = 1;
        for (let i = 0; i < 2; i++) {
            const start = line[i], delta = line[i + 2] - start, pad = i ? py : px;
            const lo = box[i] - pad, hi = box[i + 2] + pad;
            if (delta === 0) {
                if (start < lo || start > hi) return false;
                continue;
            }
            const a = (lo - start) / delta, b = (hi - start) / delta;
            t0 = Math.max(t0, Math.min(a, b));
            t1 = Math.min(t1, Math.max(a, b));
            if (t0 > t1) return false;
        }
        return true;
    }

    class SelectionControls {
        constructor() {
            this.originalWorld = new THREE.Matrix4();
            this.modelView = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.mvp = new THREE.Matrix4();
            this.viewport = new THREE.Vector4();
            this.identity = new THREE.Matrix4();
            this.arrowParts = [];
            this.lineParts = [];
            this.handlesView = new THREE.Object3D();
            this.handlesView.updateMatrixWorld = force => this.updateHandles(force);
        }

        prepare(cache, grouped, view, camera, renderer) {
            this.pivotParent = null;
            if (!grouped || !camera || camera.parent || !renderer?.sortObjects || renderer.xr?.isPresenting ||
                typeof Transformer === 'undefined' || !THREE.TransformGizmoTranslate ||
                Toolbox.selected?.id !== 'move_tool' || Transformer.dragging) return;
            this.preparePivot(cache);
            const i = view.children.indexOf(Transformer);
            if (i < 0 || !Transformer.visible || !stockControlNode(Transformer) ||
                Transformer.children.length !== 4 || Transformer.parent !== cache.scene) return;
            const translate = Transformer.children[0];
            const {handles, pickers, planes} = translate;
            if (!(translate instanceof THREE.TransformGizmoTranslate) || !translate.visible ||
                !stockControlNode(translate) || !stockControlNode(handles) || !handles.visible ||
                translate.children.length !== 4 ||
                translate.children[0] !== handles || translate.children[1] !== pickers ||
                translate.children[2] !== planes || translate.children[3] !== Transformer.pivot_marker ||
                Transformer.pivot_marker.visible || Transformer.children[1].visible ||
                Transformer.children[2].visible || Transformer.children[3].visible ||
                handles.children.length !== 6 || !this.hiddenHelpers(pickers) || !this.hiddenHelpers(planes)) return;
            const arrows = this.arrowParts, lines = this.lineParts;
            for (let k = 0; k < 6; k++) {
                const part = handles.children[k], arrow = k % 2 === 1;
                if (arrow ? !part.isMesh : !part.isLine || part.isLineSegments) return;
                if (!stockControlPart(part, arrow ? 'MeshBasicMaterial' : 'LineBasicMaterial', true) ||
                    part.name !== 'XYZ'[k >> 1] || part.renderOrder !== 999 ||
                    part.geometry.attributes.color ||
                    (arrow ? part.geometry.index?.count !== 108 || part.geometry.attributes.position.count !== 51 :
                        part.geometry.attributes.position.count !== 2 || part.geometry.index || part.material.linewidth !== 1)) return;
                if (part.matrixAutoUpdate) {
                    const {position, quaternion, scale} = part;
                    if (position.x || position.y || position.z || quaternion.x || quaternion.y || quaternion.z ||
                        quaternion.w !== 1 || scale.x !== 1 || scale.y !== 1 || scale.z !== 1) return;
                } else if (!part.matrix.equals(this.identity)) return;
                (arrow ? arrows : lines)[k >> 1] = part;
            }
            if (this.otherOverlay(view, cache.root, Transformer)) return;
            arrows.sort((a, b) => a.id - b.id);
            lines.sort((a, b) => a.id - b.id);
            if (!arrows.every(arrow => sameControlMaterial(arrow.material, arrows[0].material)) ||
                !lines.every(line => sameControlMaterial(line.material, lines[0].material))) return;
            if (!this.arrows?.matches(arrows) || !this.lines?.matches(lines)) {
                this.arrows?.dispose();
                this.lines?.dispose();
                this.arrows = new ControlDraw(arrows, true);
                this.lines = new ControlDraw(lines, true);
                this.visibleDraws = [this.arrows.mesh, this.lines.mesh];
                this.screenOrder = undefined;
            }
            this.handles = handles;
            this.camera = camera;
            renderer.getViewport(this.viewport);
            const pixelRatio = renderer.getPixelRatio();
            this.px = 4 / (this.viewport.z * pixelRatio);
            this.py = 4 / (this.viewport.w * pixelRatio);
            view.children[i] = this.handlesView;
        }

        hiddenHelpers(group) {
            return stockControlNode(group) && group.children.every(child =>
                (!child.visible || child.material?.visible === false) && !child.children.length &&
                stockControlNode(child));
        }

        otherOverlay(view, root, controls) {
            // Drawables at the same order may be sorted between native axes.
            // Other orders cannot interleave with these compatible handles.
            const check = node => node.visible && (node.renderOrder === 999 && node.material ||
                node.children.some(check));
            return view.children.some(node => node !== controls && node !== this.handlesView &&
                Object.getPrototypeOf(node) !== root && node !== root && check(node));
        }

        updateHandles(force) {
            Transformer.updateMatrixWorld(force);
            const camera = this.camera, world = this.handles.matrixWorld;
            // The renderer updates an unattached camera after the scene. Use
            // the same matrix now so the guard sees the current view angle.
            if (camera.matrixAutoUpdate) camera.updateMatrix();
            if (this.screenOrder === undefined || !this.originalWorld.equals(world) ||
                !this.modelView.equals(camera.matrix) || !this.projection.equals(camera.projectionMatrix) ||
                this.lastPx !== this.px || this.lastPy !== this.py) {
                this.originalWorld.copy(world);
                this.modelView.copy(camera.matrix);
                this.projection.copy(camera.projectionMatrix);
                this.lastPx = this.px;
                this.lastPy = this.py;
                this.mvp.copy(camera.matrix).invert().multiply(world).premultiply(camera.projectionMatrix);
                this.screenOrder = this.checkProjectedOrder();
            }
            if (!this.screenOrder) {
                this.handlesView.children = Transformer.children;
                return;
            }
            this.arrows.syncColors();
            this.lines.syncColors();
            this.arrows.mesh.matrixWorld.copy(world);
            this.lines.mesh.matrixWorld.copy(world);
            this.handlesView.children = this.visibleDraws;
        }

        checkProjectedOrder() {
            const e = this.mvp.elements;
            const project = (x, y, z, out, k) => {
                const w = e[3] * x + e[7] * y + e[11] * z + e[15];
                if (!(w > 1e-6)) return false;
                out[k] = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w;
                out[k + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
                return Number.isFinite(out[k]) && Number.isFinite(out[k + 1]);
            };
            for (const part of this.arrows.parts) {
                const {min, max} = part.bounds, rect = part.screen;
                let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
                for (let i = 0; i < 8; i++) {
                    if (!project(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, rect, 0)) return false;
                    left = Math.min(left, rect[0]);
                    bottom = Math.min(bottom, rect[1]);
                    right = Math.max(right, rect[0]);
                    top = Math.max(top, rect[1]);
                }
                rect[0] = left;
                rect[1] = bottom;
                rect[2] = right;
                rect[3] = top;
            }
            for (const line of this.lines.parts) {
                const a = line.position.array;
                if (!project(a[0], a[1], a[2], line.screen, 0) || !project(a[3], a[4], a[5], line.screen, 2)) return false;
                for (const arrow of this.arrows.parts) {
                    if (line.object.id < arrow.object.id &&
                        intersectsControlArrow(line.screen, arrow.screen, this.px, this.py)) return false;
                }
            }
            return true;
        }

        preparePivot(cache) {
            const pivot = Canvas.pivot_marker, mesh = pivot?.parent;
            if (!mesh || !cache.nativeCubes.has(mesh) || Project.selected_elements.length !== 1 ||
                Project.selected_elements[0]?.mesh !== mesh ||
                !stockControlNode(pivot) || !pivot.visible || pivot.children.length !== 2) return;
            const [a, b] = pivot.children;
            for (const helper of pivot.children) {
                const color = helper.geometry?.attributes.color;
                if (!(helper instanceof THREE.AxesHelper) || !helper.isLineSegments || helper.renderOrder !== 0 ||
                    !stockControlPart(helper, 'LineBasicMaterial', false) || helper.geometry.index ||
                    helper.geometry.attributes.position.count !== 6 || color?.count !== 6 ||
                    color.itemSize !== 3 || !(color.array instanceof Float32Array) || color.normalized) return;
                if (helper.matrixAutoUpdate) helper.updateMatrix();
            }
            if (a.material.id + 1 !== b.material.id || !sameControlMaterial(a.material, b.material) ||
                !a.material.color.equals(b.material.color)) return;
            if (!this.pivot?.matches(pivot.children)) {
                this.pivot?.dispose();
                this.pivot = new ControlDraw(pivot.children, false);
            }
            this.pivotParent = mesh;
        }

        wrapCube(mesh) {
            if (mesh !== this.pivotParent) return mesh;
            if (this.wrappedMesh !== mesh) {
                this.wrappedMesh = mesh;
                this.cubeView = Object.create(mesh);
                this.cubeView.children = [];
                this.cubeView.updateMatrixWorld = force => {
                    mesh.updateMatrixWorld(force);
                    this.pivot.mesh.matrixWorld.copy(Canvas.pivot_marker.matrixWorld);
                };
            }
            const list = this.cubeView.children;
            list.length = mesh.children.length;
            for (let i = 0; i < list.length; i++) {
                const child = mesh.children[i];
                list[i] = child === Canvas.pivot_marker ? this.pivot.mesh : child;
            }
            return this.cubeView;
        }

        dispose() {
            this.arrows?.dispose();
            this.lines?.dispose();
            this.pivot?.dispose();
            this.arrows = this.lines = this.pivot = null;
            this.wrappedMesh = this.pivotParent = this.cubeView = null;
            this.handlesView.children = [];
            this.visibleDraws = this.handles = this.camera = null;
        }
    }

// ---- large_selection.js ----
    // Large selections keep stable vertex slots. Texture fetches in WebGL 2
    // remove the 32-object uniform palette limit. Only the two index streams
    // change order when the camera crosses a depth boundary.
    const bulkThreshold = 512;
    // Keep the scale dialog's temporary 12-texel layout independent of
    // persistent model data and the three camera-dependent matrix rows.
    const bulkStride = 32, scaleStride = 48, rigidStride = 16;
    const scaleWidth = 64 * scaleStride / 4;
    // The three low bits identify each native setShape vertex's `to` axes.
    // Coordinates alone cannot distinguish the sides of an inverted Cube.
    const bulkCubeCorners = [7,3,5,1,2,6,0,4,2,3,6,7,4,5,0,1,6,7,4,5,3,2,1,0];
    const bulkEdgePoints = [2,3,6,7,2,0,1,4,5,0,5,7,6,4,1,3];
    const bulkLineCorners = bulkEdgePoints.map(i => bulkCubeCorners[i]);
    const bulkHeader = [
        'attribute float mcmoSlot;',
        'attribute float mcmoCorner;',
        'uniform highp sampler2D mcmoMatrices;',
        'uniform highp sampler2D mcmoViewRows;',
        'uniform vec3 mcmoShift, mcmoFrom, mcmoTo;',
        'uniform mat3 mcmoRotation;',
        'uniform int mcmoOperation;',
        'vec4 mcRead(int i) {',
        '  int s = int(mcmoSlot);',
        '#ifdef MCMO_RIGID',
        '  return texelFetch(mcmoMatrices, ivec2((s % 64) * 4 + i, s / 64), 0);',
        '#else',
        '  return texelFetch(mcmoMatrices, ivec2((s % 64) * (mcmoOperation == 6 ? 12 : 8) + i, s / 64), 0);',
        '#endif',
        '}',
        'mat4 mcMat(int i) {return mat4(mcRead(i), mcRead(i+1), mcRead(i+2), mcRead(i+3));}',
        'vec3 mcTurn(vec4 q, vec3 p) { return p + 2.0*cross(q.xyz,cross(q.xyz,p)+q.w*p); }',
        'vec3 mcRotate(vec3 v) {',
        '  if (mcmoOperation == 4) {',
        '    vec4 q = mcRead(7);',
        '    v = mcTurn(q, mcmoRotation*mcTurn(vec4(-q.xyz,q.w),v));',
        '  } else if (mcmoOperation == 2) v = mcmoRotation*v;',
        '  return v;',
        '}',
        'vec4 mcScalePosition(vec3 p) {',
        // During a model-scale dialog a temporary matrix texture holds the
        // original world matrix and the three axis offsets of each pivot.
        '    mat4 world = mcMat(0);',
        '    vec4 flags = mcRead(10);',
        '    vec3 shift = vec3(0.0);',
        '    if (flags.w > 0.0) {',
        '      vec3 hi = mod(floor(mcmoCorner * vec3(1.0, 0.5, 0.25)), 2.0);',
        '      vec3 ratio = mcmoTo + 1.0;',
        '      vec3 zero = max(flags.xyz, vec3(equal(ratio, vec3(0.0))));',
        '      p = p*ratio + hi*(zero-flags.xyz*ratio)*0.001;',
        '      mat3 basis = mat3(mcRead(4).xyz,mcRead(5).xyz,mcRead(6).xyz);',
        '      mat3 parent = mat3(mcRead(7).xyz,mcRead(8).xyz,mcRead(9).xyz);',
        '      shift = basis*mcmoTo - parent*(mcmoShift*mcmoTo);',
        '    }',
        '    return viewMatrix * vec4((world*vec4(p,1.0)).xyz + shift,1.0);',
        '}',
        'vec4 mcLocalPosition(vec3 p) {',
        '  if (mcmoOperation == 3 || mcmoOperation == 5 || mcmoOperation == 7) {',
        '    vec3 hi = mod(floor(mcmoCorner * vec3(1.0, 0.5, 0.25)), 2.0);',
        '    vec4 shape = mcRead(4);',
        '    vec3 halfSize = shape.xyz*0.5 + shape.w;',
        '    vec3 stretch = mcRead(5).xyz;',
        '    vec3 extent = halfSize*stretch;',
        '    vec3 nextExtent = extent;',
        '    if (mcmoOperation != 5) {',
        '      vec3 loDelta = mcmoFrom, hiDelta = mcmoTo;',
        '      if (mcmoOperation == 3) {',
        '        loDelta = min(loDelta, shape.xyz);',
        '        hiDelta = max(hiDelta, -shape.xyz);',
        '        vec3 excess = max(loDelta-hiDelta-shape.xyz,vec3(0.0))*0.5;',
        '        loDelta -= excess; hiDelta += excess;',
        '      }',
        '      vec3 nextSize = shape.xyz+hiDelta-loDelta;',
        '      if (mcmoOperation == 3) nextSize = max(vec3(0.0),nextSize);',
        '      nextExtent = (nextSize*0.5+shape.w)*stretch;',
        '      p += mix(loDelta,hiDelta,hi) + (hiDelta-loDelta)*0.5*(stretch-1.0)*(hi*2.0-1.0);',
        '    } else {',
        '      nextExtent = halfSize*(stretch+mcmoTo);',
        '      p += halfSize*mcmoTo*(hi*2.0-1.0);',
        '    }',
        '    vec3 wasZero = vec3(equal(extent,vec3(0.0)));',
        '    vec3 zero = vec3(equal(nextExtent,vec3(0.0)));',
        '    p += hi*(zero-wasZero)*0.001;',
        '  }',
        // Explicit row dots match ANGLE's uniform matrix rounding at the
        // depth-test boundary shared between outlines and filled faces.
        '  int slot = int(mcmoSlot); vec4 v = vec4(p,1.0);',
        '  ivec2 at = ivec2((slot % 64) * 3, slot / 64);',
        '  vec4 outPos = vec4(dot(texelFetch(mcmoViewRows,at,0),v),',
        '      dot(texelFetch(mcmoViewRows,at+ivec2(1,0),0),v),',
        '      dot(texelFetch(mcmoViewRows,at+ivec2(2,0),0),v),1.0);',
        '  if (mcmoOperation == 1) outPos += viewMatrix*vec4(mcmoShift,0.0);',
        '  if (mcmoOperation == 8) outPos.xyz += (outPos.xyz-(viewMatrix*vec4(mcmoShift,1.0)).xyz)*mcmoTo.x;',
        '  if (mcmoOperation == 2 || mcmoOperation == 4) {',
        '    vec3 center = mcRead(6).xyz;',
        '    vec3 world = (mcMat(0)*v).xyz;',
        '    outPos = viewMatrix*vec4(center + mcRotate(world-center),1.0);',
        '  }',
        '  return outPos;',
        '}',
        'vec4 mcProject(vec3 p) {',
        '  return mcmoOperation == 6 ? mcScalePosition(p) : mcLocalPosition(p);',
        '}',
        ''
    ].join('\n');

    const rigidHeader = '#define MCMO_RIGID\n' + bulkHeader;

    function bulkShader(source, cutout = false, rigid = false) {
        if (!paletteShader(source, cutout)) return;
        const project = /modelViewMatrix\s*\*\s*vec4\s*\(\s*position\s*,\s*1(?:\.0*)?\s*\)/g;
        if (!project.test(source.vertexShader)) return;
        const shader = source.vertexShader.replace(project, 'mcProject(position)')
            .replace(/modelViewMatrix\s*\*\s*vec4\s*\(\s*normal\s*,\s*0(?:\.0*)?\s*\)/g,
                '(viewMatrix*vec4(mcRotate(mat3(mcMat(0))*normal),0.0))')
            .replace(/modelMatrix\s*\*\s*vec4\s*\(\s*normal\s*,\s*0(?:\.0*)?\s*\)/g,
                'vec4(mcRotate(mat3(mcMat(0))*normal),0.0)');
        if (!/model(?:View)?Matrix/.test(shader)) return (rigid ? rigidHeader : bulkHeader) + shader;
    }

    function makeBulkGeometry(count, corners, indices) {
        const geometry = new THREE.BufferGeometry();
        const size = corners.length;
        const slots = new Float32Array(count * size);
        // A byte per vertex avoids dynamic vector bit shifts in the vertex
        // shader, which can crash older Chromium GPU processes on Windows.
        const sides = new Uint8Array(slots.length);
        for (let i = 0; i < count; i++) {
            slots.fill(i, i * size, (i + 1) * size);
            sides.set(corners, i * size);
        }
        geometry.setAttribute('mcmoSlot', new THREE.BufferAttribute(slots, 1));
        geometry.setAttribute('mcmoCorner', new THREE.BufferAttribute(sides, 1));
        geometry.setAttribute('position', makeDynamicAttribute(new Float32Array(slots.length * 3), 3));
        geometry.setIndex(makeDynamicAttribute(new Uint32Array(count * indices), 1));
        return geometry;
    }

    function bulkLineMaterial(source, uniforms, rigid) {
        const material = source.clone();
        material.onBeforeCompile = shader => {
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = (rigid ? rigidHeader : bulkHeader) + shader.vertexShader.replace('#include <project_vertex>',
                'vec4 mvPosition = mcProject(transformed);\ngl_Position = projectionMatrix * mvPosition;');
        };
        material.customProgramCacheKey = () => rigid ? 'mcmo_rigid_line' : 'mcmo_bulk_line';
        return material;
    }

    function bulkUniforms(texture, viewRows) {
        return {mcmoMatrices: {value: texture}, mcmoViewRows: {value: viewRows}, mcmoOperation: {value: 0},
            mcmoShift: {value: new THREE.Vector3()}, mcmoRotation: {value: new THREE.Matrix3()},
            mcmoFrom: {value: new THREE.Vector3()}, mcmoTo: {value: new THREE.Vector3()}};
    }

    function compatibleBulkLine(mesh, line, allowHidden = false) {
        return mesh.children.includes(line) && (mesh.children.length === 1 ||
            (mesh.children.length === 2 && mesh.children.includes(Canvas.pivot_marker))) &&
            canBatchOutline(line, Canvas.outlineMaterial, allowHidden) && stockControlNode(line) &&
            line.matrixAutoUpdate && !line.position.lengthSq() && line.quaternion.w === 1 &&
            line.scale.x === 1 && line.scale.y === 1 && line.scale.z === 1;
    }

    class LargeSelection {
        static create(cache, partial = false) {
            // A single cutout material shares one transparent render list.
            // Keep unselected faces in that same list so edits and selection
            // never reverse the native order of coincident textured faces.
            const textured = cache.transparentOrders.size > 0;
            if (textured && cache.batchedMaterials.size !== 1) return;
            const sources = new Map();
            for (const page of cache.pages) {
                const material = page.mesh.material;
                if (sources.has(material)) continue;
                const shader = bulkShader(material, textured && (cache.textures.get(material)?.binary === true ||
                    cache.orderedOnly === material), !!cache.merged);
                if (!shader) return;
                sources.set(material, shader);
            }
            const entries = [];
            for (const [cube, record] of cache.records) {
                const mesh = cube.mesh;
                if ((!textured && !partial && (!cube.selected || !mesh.visible)) || mesh.renderOrder || mesh.layers.mask !== 1 ||
                    !compatibleBulkLine(mesh, mesh.outline, textured || partial) || !stockControlNode(mesh) ||
                    !mesh.matrixAutoUpdate || !sources.has(mesh.material)) return;
                if (record?.mesh !== mesh || mesh.parent !== record.branch.parent) return;
                entries.push({mesh, cube, record, slot: entries.length, source: mesh.material});
            }
            const result = new LargeSelection(cache, entries, sources);
            result.partial = partial && !textured;
            return result;
        }

        constructor(cache, entries, sources) {
            this.cache = cache;
            this.textured = cache.transparentOrders.size > 0;
            this.entries = entries;
            this.revision = cache.nativeCubeRevision;
            this.order = entries.slice();
            this.lineOrder = [];
            this.lookup = new Map(entries.map(e => [e.cube, e]));
            this.changed = new Set();
            this.bones = Array.from(cache.branches.keys(), bone => ({bone, parent: bone.parent}));
            this.refresh = true;
            this.sceneWorld = new THREE.Matrix4();
            this.inverse = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.temp = new THREE.Matrix4();
            this.orientation = new THREE.Quaternion();
            this.point = new THREE.Vector3();
            this.view = Object.create(cache.root);
            this.view.children = [];
            this.view.updateMatrixWorld = () => this.updateWorld();
            this.submit = (renderer, scene, camera) => {
                this.project(camera);
                if (this.textured && cache.locators) this.splitAtLocators(camera);
            };
            const count = entries.length;
            const height = Math.ceil(count / 64);
            // A rigid pose has no editable dimensions or per-Cube tool pivot.
            // Upload only the four matrix texels needed for shading.
            this.rigid = !!cache.merged;
            this.stride = this.rigid ? rigidStride : bulkStride;
            this.data = new Float32Array(64 * height * this.stride);
            this.texture = new THREE.DataTexture(this.data, 64 * this.stride / 4, height, THREE.RGBAFormat, THREE.FloatType);
            this.texture.magFilter = this.texture.minFilter = THREE.NearestFilter;
            this.rows = new Float32Array(64 * height * 12);
            this.viewRows = new THREE.DataTexture(this.rows, 64 * 3, height, THREE.RGBAFormat, THREE.FloatType);
            this.viewRows.magFilter = this.viewRows.minFilter = THREE.NearestFilter;
            this.uniforms = bulkUniforms(this.texture, this.viewRows);
            this.materials = new Map();
            const materials = [];
            for (const [source, shader] of sources) {
                const material = source.clone();
                material.vertexShader = shader;
                material.uniforms = Object.assign(Object.create(source.uniforms), this.uniforms);
                // Only the editable single-texture stream has a uniform UV
                // translation. Other views and native materials are untouched.
                if (this.textured && !this.rigid && sources.size === 1 &&
                    /\bvUv\s*=\s*uv\s*;/.test(shader) && !shader.includes('mcmoUVShift')) {
                    this.uvShift = new THREE.Vector2();
                    material.uniforms.mcmoUVShift = {value: this.uvShift};
                    material.vertexShader = 'uniform vec2 mcmoUVShift;\n' +
                        shader.replace(/\bvUv\s*=\s*uv\s*;/, 'vUv = uv + mcmoUVShift;');
                }
                this.materials.set(source, {source, material, slot: materials.length, version: source.version,
                    vertex: source.vertexShader, fragment: source.fragmentShader, uniforms: source.uniforms});
                materials.push(material);
            }
            const body = makeBulkGeometry(count, bulkCubeCorners, INDICES_PER_CUBE);
            const size = VERTICES_PER_CUBE * count;
            body.setAttribute('normal', makeDynamicAttribute(new Float32Array(size * 3), 3));
            body.setAttribute('uv', makeDynamicAttribute(new Float32Array(size * 2), 2));
            body.setAttribute('highlight', makeDynamicAttribute(new Uint8Array(size), 1));
            this.body = new THREE.Mesh(body, materials);
            this.body.renderOrder = this.textured ? 0 : -0.25;
            this.outline = Canvas.outlineMaterial;
            this.outlineVersion = this.outline.version;
            const lines = makeBulkGeometry(count, bulkLineCorners, (outlineVertices - 1) * 2);
            this.edges = new THREE.LineSegments(lines, bulkLineMaterial(this.outline, this.uniforms, this.rigid));
            this.ghost = new THREE.LineSegments(lines, bulkLineMaterial(this.outline, bulkUniforms(this.texture, this.viewRows), this.rigid));
            for (const draw of [this.body, this.edges, this.ghost]) {
                draw.matrixAutoUpdate = draw.frustumCulled = false;
                draw.userData.mcmo_vbo = true;
                draw.userData.mcmo_selection = draw === this.body ? 'body' : 'outline';
                draw.name = 'MCMO bulk ' + draw.userData.mcmo_selection;
                draw.raycast = () => {};
            }
            this.edges.renderOrder = this.ghost.renderOrder = 2;
            this.ghost.visible = false;
            this.unsafeSizes = 0;
            this.layout = true;
            for (const entry of entries) this.write(entry, true);
        }

        get resizeSafe() { return this.unsafeSizes === 0; }

        write(e, initial = false) {
            const {cube, mesh, slot} = e;
            const g = mesh.geometry;
            const attributes = this.body.geometry.attributes;
            const attr = mesh.outline.geometry.attributes.position;
            if (e.visible !== mesh.visible) this.layout = true;
            e.visible = mesh.visible;
            if (e.outlined !== mesh.outline.visible) this.edgesDirty = true;
            e.outlined = mesh.outline.visible;
            if (initial) {
                // The first bufferData uploads every slot. No comparisons or
                // partial update ranges are needed until the first edit.
                for (const name of selectedAttributes) {
                    const a = g.attributes[name].array;
                    attributes[name].array.set(a, slot * a.length);
                }
                this.edges.geometry.attributes.position.array.set(attr.array, slot * attr.array.length);
            } else {
                for (const name of selectedAttributes) {
                    if (writeAttribute(attributes[name], slot, g.attributes[name].array) && name === 'position') {
                        this.sizesChanged = true;
                    }
                }
                if (writeAttribute(this.edges.geometry.attributes.position, slot, attr.array)) this.sizesChanged = true;
            }
            e.lineAttr = attr;
            e.lineVersion = attr.version;
            if (e.index !== g.index || e.indexVersion !== g.index.version) this.layout = true;
            e.index = g.index;
            e.indexVersion = g.index.version;
            if (this.rigid) return;
            const offset = slot * bulkStride;
            if (e.unsafeSize) this.unsafeSizes--;
            e.unsafeSize = false;
            const inflate = cube.inflate ?? 0;
            if (this.data[offset + 19] !== Math.fround(inflate)) this.sizesChanged = true;
            this.data[offset + 19] = inflate;
            for (let i = 0; i < 3; i++) {
                const size = cube.to[i] - cube.from[i];
                const stretch = cube.stretch?.[i] ?? 1;
                if (this.data[offset + 16 + i] !== Math.fround(size) ||
                    this.data[offset + 20 + i] !== Math.fround(stretch)) this.sizesChanged = true;
                this.data[offset + 16 + i] = size;
                this.data[offset + 20 + i] = stretch;
                if (!(size >= 0)) e.unsafeSize = true;
            }
            if (e.unsafeSize) this.unsafeSizes++;
            if (initial) this.sizesChanged = true;
        }

        resume() {
            if (this.textured) {
                // Geometry slots belong to all Cubes, independent of their
                // selection. Only the compact edge index must change.
                if (this.invalid || this.entries.length !== this.cache.records.size) return false;
                this.revision = this.cache.nativeCubeRevision;
                this.edgesDirty = true;
                return true;
            }
            // A selection toggle changes which page slots are enabled, but
            // keeps their ownership and VBO layout. Recheck every slot before
            // reusing a dormant batch. Topology changes dispose it directly.
            if (this.invalid || this.entries.length !== this.cache.nativeCubes.size) return false;
            const light = this.body.geometry.attributes.highlight;
            for (const e of this.entries) {
                if (!this.accepts(e)) return false;
                const attr = e.mesh.outline.geometry.attributes.position;
                if (attr !== e.lineAttr || attr.version !== e.lineVersion) this.changed.add(e);
                writeAttribute(light, e.slot, e.mesh.geometry.attributes.highlight.array);
            }
            this.revision = this.cache.nativeCubeRevision;
            if (editStats) editStats.bulkReuses = (editStats.bulkReuses || 0) + 1;
            return true;
        }

        compatible(renderer, camera) {
            const {cache, outline} = this;
            // The view stream omits the constant fourth row. Custom camera
            // rigs and scene transforms can supply a non-affine matrix.
            if (camera.isArrayCamera || !affineTransform(camera.matrixWorldInverse) ||
                !affineTransform(cache.scene.matrixWorld)) return false;
            if (this.invalid || this.revision !== cache.nativeCubeRevision || !cache.canFlattenGroupPivot() ||
                renderer.sortObjects !== true || renderer.xr?.isPresenting || Canvas.outlines?.children.length ||
                !outline?.visible || outline !== Canvas.outlineMaterial || outline.version !== this.outlineVersion ||
                !outline.transparent || outline.vertexColors || outline.map || outline.stencilWrite ||
                outline.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
                outline.blending !== THREE.NormalBlending || outline.depthWrite !== this.edges.material.depthWrite) return false;
            for (const o of cache.scene.children) if (o !== cache.root && overlapsSelectionOrder(o)) return false;
            for (const item of this.materials.values()) {
                const {source, material} = item;
                if (!source.visible || source.version !== item.version || source.vertexShader !== item.vertex ||
                    source.fragmentShader !== item.fragment || source.uniforms !== item.uniforms ||
                    source.onBuild !== material.onBuild || source.customProgramCacheKey !== material.customProgramCacheKey) return false;
                if (!sameGroupMaterial(source, material)) return false;
            }
            if (!sameGroupMaterial(outline, this.edges.material)) return false;
            for (const entry of this.bones) {
                const b = entry.bone;
                if (!b.visible || b.parent !== entry.parent || b.renderOrder || b.layers.mask !== 1 ||
                    !b.matrixAutoUpdate || b.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld ||
                    b.scale.x <= 0 || b.scale.y <= 0 || b.scale.z <= 0) return false;
                // The renderer updates branch proxies. The original bone's
                // matrixWorldNeedsUpdate flag can therefore stay set forever.
                const pose = entry.pose;
                if (!this.refresh && (!pose.position.equals(b.position) || !pose.rotation.equals(b.quaternion) ||
                    !pose.scale.equals(b.scale) || !pose.world.equals(b.matrixWorld))) this.refresh = true;
            }
            for (const e of this.changed) {
                if (!this.accepts(e)) return false;
                this.write(e);
            }
            this.changed.clear();
            return true;
        }

        accepts(e) {
            const {mesh, cube, record} = e;
            return mesh === cube.mesh && (this.textured || this.partial || (cube.selected && mesh.visible)) && mesh.matrixAutoUpdate &&
                e.source === mesh.material && !mesh.renderOrder &&
                mesh.layers.mask === 1 && record === this.cache.records.get(cube) && mesh.parent === record.branch.parent &&
                stockControlNode(mesh) && compatibleBulkLine(mesh, mesh.outline, this.textured || this.partial);
        }

        updateOutline(cube) {
            const entry = this.lookup.get(cube);
            if (!entry || !this.accepts(entry)) {
                this.invalid = true;
                return;
            }
            const attr = entry.mesh.outline.geometry.attributes.position;
            entry.outlined = entry.mesh.outline.visible;
            if (attr !== entry.lineAttr || attr.version !== entry.lineVersion) this.changed.add(entry);
            this.edgesDirty = true;
        }

        mark(cube, moved = false) {
            const entry = this.lookup.get(cube);
            if (entry) this.changed.add(entry);
            if (moved) this.upload = true;
        }

        audit(cube) {
            if (this.revision !== this.cache.nativeCubeRevision) return;
            const entry = this.lookup.get(cube);
            if (!entry || !this.accepts(entry)) {
                this.invalid = true;
                return;
            }
            const attr = entry.mesh.outline.geometry.attributes.position;
            if (entry.outlined !== entry.mesh.outline.visible || attr !== entry.lineAttr ||
                attr.version !== entry.lineVersion) this.changed.add(entry);
        }

        prepare() {
            const {cache, view, outline} = this;
            // Deselecting only the roots can leave every Cube selected.
            // In this case rotation switches from group pivots to Cube pivots.
            const grouped = !this.rigid && !!(Format.bone_rig && Group.first_selected);
            if (grouped !== this.grouped) this.upload = true;
            this.grouped = grouped;
            const list = view.children;
            list.length = 0;
            list.push(this.body, this.edges, this.ghost);
            const pivot = Canvas.pivot_marker;
            this.pivot = cache.groupPivot || (cache.nativeCubes.has(pivot?.parent) ||
                (cache.merged && cache.branches.get(pivot?.parent?.parent)?.cached.has(pivot.parent)) ? pivot : null);
            if (this.pivot) {
                if (this.previewMatrix) {
                    if (this.proxySource !== this.pivot || this.proxyChildren?.some((c,i) => c !== this.pivot.children[i]) ||
                        this.proxyChildren.length !== this.pivot.children.length) {
                        this.proxySource = this.pivot;
                        this.proxyChildren = this.pivot.children.slice();
                        this.proxy = Object.create(this.pivot);
                        this.proxy.children = this.proxyChildren.map(child => {
                            const draw = Object.create(child);
                            draw.matrixWorld = new THREE.Matrix4();
                            return draw;
                        });
                    }
                    list.push(this.proxy);
                } else list.push(this.pivot);
            }
            for (const {material} of [this.edges, this.ghost]) {
                material.color.copy(outline.color);
                material.depthTest = outline.depthTest;
                material.linewidth = outline.linewidth;
                material.opacity = outline.opacity;
            }
            cache.view.children[cache.viewIndex] = view;
            cache.view.onBeforeRender = this.submit;
            cache.selectionCubes = cache.nativeCubes.size;
            cache.selectionDraws = this.materials.size + Number(cache.selectionCubes > 0 || cache.modeSelection?.entries.size > 0) +
                Number(this.ghost.visible);
            cache.bulkActive = true;
        }

        updateWorld() {
            const {cache} = this;
            if (this.refresh || !this.sceneWorld.equals(cache.scene.matrixWorld)) {
                cache.model.view.updateMatrixWorld(true);
                for (const e of this.bones) e.pose = capturePose(e.bone, e.pose);
                this.sceneWorld.copy(cache.scene.matrixWorld);
                this.refresh = false;
                this.upload = true;
            }
            if (this.pivot) {
                this.pivot.updateMatrixWorld(true);
                if (this.previewMatrix) {
                    for (let i = 0; i < this.proxy.children.length; i++) {
                        this.proxy.children[i].matrixWorld.multiplyMatrices(this.previewMatrix, this.pivot.children[i].matrixWorld);
                    }
                }
            }
        }

        project(camera) {
            const viewChanged = this.upload || !sameViewMatrix(this.inverse, camera.matrixWorldInverse);
            if (!viewChanged && !this.layout && this.projection.equals(camera.projectionMatrix)) {
                // Size and stretch only change the local vertices. Sorting
                // still uses the mesh origin. Bone changes upload in updateWorld.
                if (this.sizesChanged) this.uploadTexture();
                if (this.visibilityChanged) this.packIndices();
                else if (this.edgesDirty) this.packEdges();
                return;
            }
            const {data, point, rows} = this;
            if (viewChanged) this.inverse.copy(camera.matrixWorldInverse);
            this.projection.copy(camera.projectionMatrix);
            const screen = this.screen ??= new THREE.Matrix4();
            screen.multiplyMatrices(this.projection, this.inverse);
            const a = this.inverse.elements, s = screen.elements;
            let sort = this.layout;
            let last;
            // Write the camera stream in contiguous slot order. All native
            // Cube and bone transforms are affine. Preserve Three's double
            // precision product until the final Float32Array assignment.
            for (const e of this.entries) {
                const world = e.mesh.matrixWorld;
                if (this.upload && this.rigid) {
                    world.toArray(data, e.slot * rigidStride);
                } else if (this.upload) {
                    const offset = e.slot * bulkStride;
                    world.toArray(data, offset);
                    const parent = e.mesh.parent;
                    let top = parent;
                    while (top.parent && top.parent !== this.cache.root && top !== this.cache.root) top = top.parent;
                    const pivot = this.grouped && top !== this.cache.root ? top.matrixWorld : world;
                    point.setFromMatrixPosition(pivot).toArray(data, offset + 24);
                    this.orientation.setFromRotationMatrix(this.temp.extractRotation(pivot)).toArray(data, offset + 28);
                }
                const b = world.elements;
                const x = b[12], y = b[13], z = b[14];
                if (viewChanged) {
                    const base = e.slot * 12;
                    for (let i = 0; i < 3; i++) {
                        const k = base + i * 4, u = a[i], v = a[i+4], w = a[i+8];
                        rows[k]   = u*b[0] + v*b[1] + w*b[2];
                        rows[k+1] = u*b[4] + v*b[5] + w*b[6];
                        rows[k+2] = u*b[8] + v*b[9] + w*b[10];
                        rows[k+3] = u*x + v*y + w*z + a[i+12];
                    }
                }
                e.z = (s[2]*x + s[6]*y + s[10]*z + s[14]) * (1 / (s[3]*x + s[7]*y + s[11]*z + s[15]));
            }
            if (!sort) for (const e of this.order) {
                if (last && last.source === e.source && (this.textured ?
                    last.z < e.z || (last.z === e.z && last.mesh.id > e.mesh.id) : bodyOrder(last, e) > 0)) {
                    sort = true;
                    break;
                }
                last = e;
            }
            if (viewChanged) this.viewRows.needsUpdate = true;
            if (this.upload || this.sizesChanged) this.uploadTexture();
            this.upload = false;
            if (sort) this.sortIndices();
            else if (this.visibilityChanged) this.packIndices();
            else if (this.edgesDirty) this.packEdges();
            else {
                // The filled faces and outlines have different tie breakers.
                // Reuse the outline index when the camera preserves its order.
                for (let i = 1; i < this.lineOrder.length; i++) {
                    const a = this.lineOrder[i - 1], b = this.lineOrder[i];
                    if (a.z < b.z || (a.z === b.z && a.mesh.outline.id > b.mesh.outline.id)) {
                        this.packEdges();
                        break;
                    }
                }
            }
            this.layout = false;
        }

        uploadTexture() {
            this.texture.needsUpdate = true;
            this.uploads = (this.uploads || 0) + 1;
            this.sizesChanged = false;
        }

        sortIndices() {
            this.order.sort(this.textured ? (a,b) => b.z - a.z || a.mesh.id - b.mesh.id :
                (a,b) => a.source.id - b.source.id || a.z - b.z || a.mesh.id - b.mesh.id);
            this.packIndices();
        }

        packIndices() {
            this.visibilityChanged = false;
            const body = this.body.geometry;
            const indices = body.index.array;
            let j = 0, group;
            body.clearGroups();
            for (const e of this.order) {
                if (this.cache.locators) e.drawStart = j;
                if (!e.visible || e.block?.visible === false) continue;
                const slot = this.materials.get(e.source).slot;
                if (group?.materialIndex !== slot) {
                    body.addGroup(j, 0, slot);
                    group = body.groups[body.groups.length - 1];
                }
                const base = e.slot * VERTICES_PER_CUBE;
                for (let i = 0; i < e.index.count; i++) indices[j++] = base + e.index.array[i];
                group.count += e.index.count;
            }
            body.setDrawRange(0, j);
            if (j) markRange(body.index, 0, j);
            this.packEdges();
        }

        // r129 sorts transparent objects back-to-front by projected origin,
        // then id. Locate each sprite in the already sorted Cube stream. The
        // slices share the original attributes and index, including culling.
        // Moving a locator changes only draw ranges, never the Cube buffers.
        splitAtLocators(camera) {
            const {order, body, point, cache} = this;
            const cuts = this.cuts ??= [];
            cuts.length = 0;
            for (const mesh of cache.locators.keys()) {
                const sprite = mesh.sprite;
                if (!mesh.visible || !sprite.visible || !sprite.material.visible ||
                    !sprite.material.transparent || !sprite.layers.test(camera.layers)) continue;
                const z = point.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(this.screen).z;
                let lo = 0, hi = order.length;
                while (lo < hi) {
                    const mid = (lo + hi) >> 1, e = order[mid];
                    if (e.z > z || (e.z === z && e.mesh.id < sprite.id)) lo = mid + 1;
                    else hi = mid;
                }
                if (lo && lo < order.length) cuts.push(lo);
            }
            if (cuts.length > 1) cuts.sort((a,b) => a-b);
            cuts.push(order.length);
            const slices = this.slices ??= [];
            let first = 0, used = 0;
            // prepare() restores the ordinary body at slot zero each frame.
            const list = this.view.children;
            for (const end of cuts) {
                const start = order[first].drawStart;
                const stop = end === order.length ? body.geometry.drawRange.count : order[end].drawStart;
                if (stop > start) {
                    let slice = slices[used];
                    if (!slice) {
                        const geometry = new THREE.BufferGeometry();
                        geometry.attributes = body.geometry.attributes;
                        geometry.setIndex(body.geometry.index);
                        slice = slices[used] = Object.create(body);
                        slice.geometry = geometry;
                        slice.material = body.material[0];
                        Object.defineProperty(slice, 'id', {get() { return this.sortId; }});
                    }
                    // The shader uses the slot matrices. Only Three's sort
                    // reads this representative Cube's world transform.
                    slice.sortId = order[first].mesh.id;
                    slice.matrixWorld = order[first].mesh.matrixWorld;
                    slice.geometry.setDrawRange(start, stop - start);
                    if (used++) list.push(slice);
                    else list[0] = slice;
                }
                first = end;
            }
            cache.selectionDraws = used + Number(this.edges.geometry.drawRange.count > 0) + Number(this.ghost.visible);
        }

        packEdges() {
            const lines = this.edges.geometry, edges = lines.index.array;
            if (this.edgesDirty) {
                this.lineOrder.length = 0;
                for (const entry of this.entries) if (entry.outlined) this.lineOrder.push(entry);
            }
            if (this.lineOrder.length > 1) this.lineOrder.sort((a,b) => b.z - a.z || a.mesh.outline.id - b.mesh.outline.id);
            this.edgesDirty = false;
            let k = 0;
            for (const e of this.lineOrder) {
                if (!e.visible || !e.outlined || e.block?.visible === false) continue;
                const base = e.slot * outlineVertices;
                for (let i = 1; i < outlineVertices; i++) {
                    edges[k++] = base + i - 1;
                    edges[k++] = base + i;
                }
            }
            lines.setDrawRange(0, k);
            if (k) markRange(lines.index, 0, k);
        }

        dispose() {
            if (this.slices) for (const slice of this.slices) slice.geometry.dispose();
            this.body.geometry.dispose();
            this.edges.geometry.dispose();
            this.edges.material.dispose();
            this.ghost.material.dispose();
            for (const {material} of this.materials.values()) material.dispose();
            this.texture.dispose();
            this.viewRows.dispose();
            this.changed.clear();
            this.lookup.clear();
            this.view.children.length = 0;
        }
    }

// ---- paint_grid.js ----
    // Recognize the grid built by Cube.preview_controller.updatePixelGrid.
    // A replacement with custom shading, geometry or callbacks stays native.
    function stockPaintGrid(mesh, detached = false) {
        const grid = mesh.grid_box;
        const object = THREE.Object3D.prototype;
        if (!grid || (detached ? grid.parent !== null || mesh.children.includes(grid) :
            grid.parent !== mesh || !mesh.children.includes(grid)) || grid.constructor !== THREE.LineSegments ||
            grid.name !== mesh.name + '_grid_box' || grid.no_export !== true ||
            grid.renderOrder !== 2 || grid.frustumCulled || grid.children.length ||
            grid.castShadow || grid.receiveShadow || !grid.matrixAutoUpdate ||
            grid.matrixWorldAutoUpdate === false || grid.updateMatrix !== object.updateMatrix ||
            grid.updateMatrixWorld !== object.updateMatrixWorld ||
            grid.onBeforeRender !== object.onBeforeRender || grid.onAfterRender !== object.onAfterRender) return null;
        const {position, quaternion, scale, geometry, material} = grid;
        if (position.x !== 0 || position.y !== 0 || position.z !== 0 ||
            quaternion.x !== 0 || quaternion.y !== 0 || quaternion.z !== 0 || quaternion.w !== 1 ||
            scale.x !== 1 || scale.y !== 1 || scale.z !== 1) return null;
        const source = geometry?.attributes?.position;
        if (!geometry?.isBufferGeometry || geometry.index || geometry.groups.length ||
            !source || source.itemSize !== 3 || source.normalized ||
            source.isInterleavedBufferAttribute || source.isInstancedBufferAttribute ||
            !(source.array instanceof Float32Array) || source.array.length % 6 ||
            source.count * 3 !== source.array.length ||
            geometry.drawRange.start !== 0 || geometry.drawRange.count < source.count) return null;
        const line = THREE.Material.prototype;
        if (material?.constructor !== THREE.LineBasicMaterial || !material.color?.isColor ||
            material.linewidth !== 1 || material.linecap !== 'round' || material.linejoin !== 'round' ||
            !material.depthWrite || !material.depthTest || material.depthFunc !== THREE.LessEqualDepth ||
            !material.colorWrite || material.transparent || material.opacity !== 1 ||
            material.side !== THREE.FrontSide || material.blending !== THREE.NormalBlending ||
            !material.toneMapped || !material.fog || material.vertexColors || material.map ||
            material.morphTargets || material.stencilWrite || material.dithering || material.polygonOffset ||
            material.alphaTest || material.alphaToCoverage || material.premultipliedAlpha ||
            material.clippingPlanes || material.precision || material.defines ||
            material.onBeforeCompile !== line.onBeforeCompile || material.onBuild !== line.onBuild ||
            material.customProgramCacheKey !== line.customProgramCacheKey) return null;
        return grid;
    }

    // Only unwrap our own function during stock-controller checks. A later
    // replacement by another plugin must still take the normal fallback.
    const pixelGridSources = new WeakMap();

    // Project mode activation refreshes every UV even when its pixel grid
    // has not changed. Keep those native lines and their event notification,
    // avoiding another large temporary vertex array for a dense texture.
    function installPixelGridReuse() {
        if (typeof CubeFace !== 'function') return;
        const controller = Cube.preview_controller;
        const own = Object.getOwnPropertyDescriptor(controller, 'updatePixelGrid');
        const original = own?.value;
        const code = typeof original === 'function' && Function.prototype.toString.call(original);
        const stretched = Cube.prototype.isStretched;
        const stretchCode = typeof stretched === 'function' && Function.prototype.toString.call(stretched).replace(/\s+/g, '');
        const getTexture = CubeFace.prototype.getTexture;
        const textureCode = typeof getTexture === 'function' && Function.prototype.toString.call(getTexture);
        const uvSize = Object.getOwnPropertyDescriptor(CubeFace.prototype, 'uv_size')?.get;
        if (!own?.writable || !code || !['.grid_box', '.uv_width', '.frameCount', 'Float32BufferAttribute',
            'LineSegments', 'update_painting_grid'].every(part => code.includes(part)) ||
            !/^isStretched\(\)\{return!this\.stretch\.allEqual\(1\);?\}$/.test(stretchCode) ||
            !textureCode?.includes('Format.single_texture') || !textureCode.includes('this.texture') ||
            !uvSize) return;
        const getUVSize = Function.prototype.toString.call(uvSize).replace(/\s+/g, '');
        if (!/^getuv_size\(\)\{return\[this\.uv\[2\]-this\.uv\[0\],this\.uv\[3\]-this\.uv\[1\]\];?\}$/.test(getUVSize)) return;
        const allEqual = Array.prototype.allEqual;
        const dispatch = controller.dispatchEvent;
        const textureHooks = new WeakMap();
        let entries = new WeakMap();
        const sides = ['north', 'south', 'west', 'east', 'down', 'up'];
        const vector = v => Array.isArray(v) && v.length === 3 &&
            Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
        function inactiveTextureHooks(cube) {
            const hooks = Blockbench.events?.get_face_texture;
            if (!hooks?.length) return true;
            if (cube.scope) return false;
            return hooks.every(callback => {
                if (typeof callback !== 'function') return false;
                if (!textureHooks.has(callback)) {
                    // 5.2 installs the attachable texture hook globally. Its
                    // body has no effect for an element without a scope.
                    const body = Function.prototype.toString.call(callback).replace(/[\s;]/g, '');
                    textureHooks.set(callback, /^\(?([\w$]+)\)?=>\{if\(Project\.multi_file_ruleset==[\w$]+\.id&&\1\.element\?\.scope\)\{let([\w$]+)=Texture\.all\.find\(([\w$]+)=>\3\.scope==\1\.element\.scope\)if\(\2\)return\2\}\}$/.test(body));
                }
                return textureHooks.get(callback);
            });
        }
        function signature(cube, prior) {
            // Inflation and stretching may use custom deformation helpers.
            // The common uninflated path has no dependency on those helpers.
            if (Object.getPrototypeOf(cube) !== Cube.prototype || cube.preview_controller !== controller ||
                cube.visibility === false || cube.inflate !== 0 || cube.isStretched !== stretched ||
                Array.prototype.allEqual !== allEqual ||
                !vector(cube.from) || !vector(cube.to) || !vector(cube.origin) || !vector(cube.stretch) ||
                cube.stretch.some(value => value !== 1) || cube.isStretched() ||
                Object.getOwnPropertyDescriptor(CubeFace.prototype, 'uv_size')?.get !== uvSize ||
                controller.dispatchEvent !== dispatch || Object.hasOwn(controller, 'dispatchEvent') ||
                controller.events?.update_painting_grid?.some(callback => callback !== markGridDirty) ||
                !inactiveTextureHooks(cube)) return;
            const paint = !!(Modes.paint && settings.painting_grid.value);
            const edit = !!(Modes.edit && settings.pixel_grid.value);
            if (!paint && !edit) return;
            const color = Canvas.gizmo_colors?.grid;
            if (!color?.isColor) return;
            // Validate the saved inputs in place. Creating an array of up to
            // 98 values per Cube on every return to Paint creates GC spikes.
            const values = prior || [];
            const {from, to, origin, stretch} = cube;
            if (prior) {
                if (prior[0] !== cube.mesh || prior[1] !== cube.visibility || prior[2] !== cube.inflate ||
                    prior[15] !== paint || prior[16] !== edit || prior[17] !== color.r ||
                    prior[18] !== color.g || prior[19] !== color.b) return;
                for (let i = 0; i < 3; i++) {
                    if (!Object.is(prior[3+i], from[i]) || !Object.is(prior[6+i], to[i]) ||
                        !Object.is(prior[9+i], origin[i]) || !Object.is(prior[12+i], stretch[i])) return;
                }
            } else values.push(cube.mesh, cube.visibility, cube.inflate, ...from, ...to, ...origin, ...stretch,
                paint, edit, color.r, color.g, color.b);
            let i = 20;
            for (const name of sides) {
                const face = cube.faces[name];
                if (!face || Object.getPrototypeOf(face) !== CubeFace.prototype || face.getTexture !== getTexture ||
                    Object.hasOwn(face, 'uv_size') || !Array.isArray(face.uv) || face.uv.length !== 4 ||
                    !face.uv.every(Number.isFinite)) return;
                const texture = face.getTexture();
                if (prior) {
                    if (prior[i++] !== face || prior[i++] !== face.texture || prior[i++] !== face.rotation) return;
                    for (let j = 0; j < 4; j++) if (!Object.is(prior[i++], face.uv[j])) return;
                    if (prior[i++] !== texture) return;
                } else values.push(face, face.texture, face.rotation, ...face.uv, texture);
                if (texture) {
                    if (!(texture instanceof Texture)) return;
                    if (prior) {
                        if (prior[i++] !== texture.uv_width || prior[i++] !== texture.uv_height ||
                            prior[i++] !== texture.width || prior[i++] !== texture.height || prior[i++] !== texture.frameCount) return;
                    } else values.push(texture.uv_width, texture.uv_height, texture.width, texture.height, texture.frameCount);
                }
            }
            return values;
        }
        function updatePixelGrid(cube) {
            if (this !== controller || arguments.length !== 1 || !(cube instanceof Cube) ||
                !enabledProjects.has(getMCMOProjectKey())) {
                // A subsequent native edit may dispose or replace the grid
                // after optimization was disabled on this still-open model.
                entries.delete(cube);
                return original.apply(this, arguments);
            }
            // On leave the host removes the line and calls geometry.dispose().
            // Three releases its GPU resources but keeps the CPU attributes
            // on mesh.grid_box. Retain the signature while it is detached.
            const mesh = cube.mesh;
            if (!(Modes.paint && settings.painting_grid.value) && !(Modes.edit && settings.pixel_grid.value)) {
                return original.apply(this, arguments);
            }
            const entry = entries.get(cube);
            const detached = entry && mesh?.grid_box === entry.grid && entry.grid.parent === null;
            const grid = entry && mesh && stockPaintGrid(mesh, detached);
            const position = grid?.geometry.attributes.position;
            if (entry && grid === entry.grid && grid.geometry === entry.geometry &&
                position === entry.position && position.version === entry.version && position.array === entry.array &&
                grid.material === entry.material && grid.material.version === entry.materialVersion &&
                grid.visible === entry.visible && grid.layers.mask === entry.mask &&
                grid.material.visible === entry.materialVisible &&
                grid.material.color.r === entry.red && grid.material.color.g === entry.green && grid.material.color.b === entry.blue &&
                signature(cube, entry.values)) {
                if (detached) {
                    mesh.add(grid);
                    if (editStats) editStats.gridRestores++;
                }
                this.dispatchEvent('update_painting_grid', {element: cube});
                return;
            }
            entries.delete(cube);
            const values = signature(cube);
            const result = original.apply(this, arguments);
            const next = values && stockPaintGrid(cube.mesh);
            if (next) {
                const attribute = next.geometry.attributes.position;
                entries.set(cube, {values, grid: next, geometry: next.geometry, position: attribute,
                    version: attribute.version, array: attribute.array, material: next.material,
                    materialVersion: next.material.version, visible: next.visible, mask: next.layers.mask,
                    materialVisible: next.material.visible, red: next.material.color.r,
                    green: next.material.color.g, blue: next.material.color.b});
            }
            return result;
        }
        Object.defineProperty(controller, 'updatePixelGrid', {...own, value: updatePixelGrid});
        pixelGridSources.set(updatePixelGrid, original);
        listeners.push(() => {
            if (controller.updatePixelGrid === updatePixelGrid) Object.defineProperty(controller, 'updatePixelGrid', own);
            pixelGridSources.delete(updatePixelGrid);
            entries = new WeakMap();
        });
    }

    // Roughly 12 MiB of extra positions per render cache. Dense textures
    // can create far more grid vertices than Cube vertices.
    const paintGridVertexBudget = 1 << 20;
    class PaintGridBatches {
        constructor() {
            this.draws = new Map();
            this.attachments = new Map();
            this.bodies = new WeakMap();
            this.stats = {rebuilds: 0, reuses: 0, copiedVertices: 0};
            this.vertices = 0;
        }

        body(mesh) {
            const grid = stockPaintGrid(mesh);
            if (!grid) return mesh;
            let view = this.bodies.get(mesh);
            if (!view) {
                view = Object.create(mesh);
                view.children = [];
                this.bodies.set(mesh, view);
            }
            view.children.length = 0;
            for (const child of mesh.children) if (child !== grid) view.children.push(child);
            return view;
        }

        track(record) {
            const {mesh} = record;
            const grid = mesh.grid_box?.parent === mesh ? mesh.grid_box : null;
            record.grid = grid;
            record.gridGeometry = grid?.geometry;
            record.gridAttribute = grid?.geometry.attributes.position;
            record.gridVersion = record.gridAttribute?.version;
            record.gridMaterial = grid?.material;
            record.gridVisible = !!(grid?.visible && grid.material.visible);
            record.gridMask = grid?.layers.mask;
            if (grid) (record.gridColor ??= new THREE.Color()).copy(grid.material.color);
            record.branch.changed = record.branch.gridDirty = true;
        }

        matches(record) {
            const grid = record.grid;
            return grid === stockPaintGrid(record.mesh) && grid.geometry === record.gridGeometry &&
                grid.geometry.attributes.position === record.gridAttribute && record.gridAttribute.version === record.gridVersion &&
                grid.material === record.gridMaterial && record.gridColor.equals(grid.material.color) &&
                grid.layers.mask === record.gridMask && record.gridVisible === !!(grid.visible && grid.material.visible);
        }

        clear(branch) {
            this.attachments.delete(branch);
            const lines = this.draws.get(branch);
            if (!lines) return;
            this.draws.delete(branch);
            for (const line of lines) {
                this.vertices -= line.geometry.attributes.position.count;
                line.parent = null;
                line.geometry.dispose();
            }
        }

        rebuild(branch, children) {
            // A paint hit only changes which native body is submitted. Its
            // grid stays in this branch, even when the body changes pages.
            const saved = this.attachments.get(branch);
            if (!branch.gridDirty && saved) {
                for (const line of saved) children.push(line);
                this.stats.reuses++;
                return;
            }
            this.clear(branch);
            this.stats.rebuilds++;
            branch.gridDirty = false;
            const attachments = [];
            this.attachments.set(branch, attachments);
            const groups = new Map();
            for (const mesh of branch.cached) {
                if (!mesh.visible) continue;
                const grid = stockPaintGrid(mesh);
                if (!grid?.visible || !grid.material.visible) continue;
                const source = grid.geometry.attributes.position;
                if (!source.count) continue;
                const {r, g, b} = grid.material.color;
                const key = [r, g, b, grid.layers.mask].join('/');
                let group = groups.get(key);
                if (!group) groups.set(key, group = {count: 0, grids: []});
                group.count += source.count;
                group.grids.push(grid);
            }
            const cached = [];
            const vertex = new THREE.Vector3();
            const identity = new THREE.Matrix4();
            for (const {count, grids} of groups.values()) {
                if (grids.length < 2 || count > paintGridVertexBudget - this.vertices) {
                    // The original line can be drawn with its real parent.
                    // No extra vertex storage is needed for this branch.
                    for (const grid of grids) {
                        attachments.push(grid);
                        children.push(grid);
                    }
                    continue;
                }
                const positions = new Float32Array(count * 3);
                let offset = 0;
                for (const grid of grids) {
                    const {array} = grid.geometry.attributes.position;
                    const matrix = grid.parent.matrix;
                    if (matrix.equals(identity)) {
                        positions.set(array, offset);
                    } else {
                        for (let i = 0; i < array.length; i += 3) {
                            vertex.fromArray(array, i).applyMatrix4(matrix).toArray(positions, offset + i);
                        }
                    }
                    offset += array.length;
                }
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
                const first = grids[0];
                const draw = new THREE.LineSegments(geometry, first.material);
                draw.name = 'MCMO painting grid';
                draw.userData.mcmo_vbo = true;
                draw.matrixAutoUpdate = draw.frustumCulled = false;
                draw.renderOrder = first.renderOrder;
                draw.layers.mask = first.layers.mask;
                draw.parent = branch.parent;
                draw.raycast = () => {};
                cached.push(draw);
                this.vertices += count;
                this.stats.copiedVertices += count;
                attachments.push(draw);
                children.push(draw);
            }
            if (cached.length) this.draws.set(branch, cached);
        }

        dispose() {
            for (const branch of this.attachments.keys()) this.clear(branch);
        }
    }

// ---- viewport_modes.js ----
    // Display settings insert two native transforms between the scene and
    // model. Only mirror this known path. Shelf copies and references remain
    // real children of their original parents and keep their own callbacks.
    function supportedModelPath(mode, scene, root) {
        switch (mode) {
            case 'edit':
            case 'paint':
            case 'animate':
            case 'pose':
                return root.parent === scene;
            case 'display': {
                const display = typeof DisplayMode === 'object' && DisplayMode;
                const base = display?.display_base || (typeof display_base !== 'undefined' && display_base);
                const area = display?.display_area || (typeof display_area !== 'undefined' && display_area);
                return !!base && !!area && root.parent === base && base.parent === area && area.parent === scene &&
                    base.updateMatrixWorld === THREE.Object3D.prototype.updateMatrixWorld &&
                    area.updateMatrixWorld === THREE.Object3D.prototype.updateMatrixWorld;
            }
            default: return false;
        }
    }

    function fillRenderView(view, source, target, replacement) {
        const children = view.children;
        const originals = source.children;
        if (children.length !== originals.length) children.length = originals.length;
        let index = -1;
        for (let i = 0; i < originals.length; i++) {
            const child = originals[i];
            if (child === target) index = i;
            children[i] = child === target ? replacement : child;
        }
        return index;
    }

    class DisplayView {
        constructor(root) {
            this.base = root.parent;
            this.area = this.base.parent;
            this.baseView = Object.create(this.base);
            this.areaView = Object.create(this.area);
            this.baseView.children = [];
            this.areaView.children = [];
        }

        prepare(cache) {
            return cache.root.parent === this.base && this.base.parent === this.area &&
                fillRenderView(this.baseView, this.base, cache.root, cache.model.view) !== -1 &&
                fillRenderView(this.areaView, this.area, this.base, this.baseView) !== -1 &&
                fillRenderView(cache.view, cache.scene, this.area, this.areaView) !== -1;
        }

        // The stock reference player uses an HTML image with the same
        // cutout shader as an ordinary texture. A translucent custom skin
        // needs native depth sorting even when the item itself is opaque.
        isCutout(material, textures) {
            if (typeof displayReferenceObjects === 'undefined' ||
                material !== displayReferenceObjects.active?.material || !standardMaterial(material) ||
                !material.isShaderMaterial || material.uniforms.map?.value !== material.map) return false;
            const map = material.map, image = map?.image;
            if (!image?.complete || !image.naturalWidth || !image.naturalHeight ||
                map.minFilter !== THREE.NearestFilter || map.magFilter !== THREE.NearestFilter) return false;
            const previous = this.reference;
            if (previous && previous.material === material && previous.version === map.version &&
                previous.map === map && previous.image === image && previous.url === image.currentSrc &&
                previous.shader === material.fragmentShader) return previous.binary;
            const info = this.reference = {material, image, map, version: map.version, url: image.currentSrc,
                shader: material.fragmentShader, binary: false};
            if (image.naturalWidth * image.naturalHeight > 4194304) return false;
            for (const [source, item] of textures) {
                if (!item.binary || source.fragmentShader !== material.fragmentShader ||
                    source.vertexShader !== material.vertexShader) continue;
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = image.naturalWidth;
                    canvas.height = image.naturalHeight;
                    canvas.getContext('2d', {willReadFrequently: true}).drawImage(image, 0, 0);
                    info.binary = hasBinaryAlpha(map, canvas);
                } catch { /* An unreadable reference needs native sorting. */ }
                break;
            }
            return info.binary;
        }
    }

    function bitmapOnlyEdit(aspects) {
        return Mode.selected?.id === 'paint' && aspects?.bitmap === true &&
            (aspects.textures?.length || aspects.layers?.length) &&
            Object.keys(aspects).every(key => key === 'textures' || key === 'layers' ||
                key === 'bitmap' || key === 'selected_texture');
    }

// ---- model.js ----
    // Three r129 sorts translucent meshes by object depth. Only binary
    // alpha maps can use ordinary pages without an ordered index stream.
    const binaryAlphaCache = new WeakMap();
    function hasBinaryAlpha(map, image = map?.image) {
        if (!image || !image.width || !image.height || map.magFilter !== THREE.NearestFilter ||
            map.minFilter !== THREE.NearestFilter) return false;
        try {
            const ctx = image.getContext && image.getContext('2d');
            if (!ctx) return false;
            const nativeRead = typeof CanvasRenderingContext2D !== 'undefined' &&
                ctx.getImageData === CanvasRenderingContext2D.prototype.getImageData &&
                Function.prototype.toString.call(ctx.getImageData).includes('[native code]');
            const cached = nativeRead && binaryAlphaCache.get(map);
            if (cached && cached.version === map.version && cached.image === image &&
                cached.width === image.width && cached.height === image.height &&
                cached.magFilter === map.magFilter && cached.minFilter === map.minFilter && cached.context === ctx) {
                return cached.binary;
            }
            const version = map.version, width = image.width, height = image.height;
            let binary = true;
            const rows = Math.max(1, Math.floor(262144 / image.width));
            for (let y = 0; y < image.height; y += rows) {
                const pixels = ctx.getImageData(0, y, image.width, Math.min(rows, image.height - y)).data;
                for (let i = 3; i < pixels.length; i += 4) {
                    if (pixels[i] !== 0 && pixels[i] !== 255) {
                        binary = false;
                        break;
                    }
                }
                if (!binary) break;
            }
            if (nativeRead && version === map.version && width === image.width && height === image.height) {
                binaryAlphaCache.set(map, {version, image, width, height, context: ctx,
                    magFilter: map.magFilter, minFilter: map.minFilter, binary});
            }
            return binary;
        } catch {
            return false;
        }
    }

    function batchKey(mesh) {
        return [mesh.material.id, mesh.renderOrder, mesh.layers.mask].join('/');
    }

    // The stock knife moves its preview between Cubes without emitting
    // controller events. These children remain in the real hierarchy.
    function knifeHelper(child) {
        const context = typeof KnifeToolContext !== 'undefined' && KnifeToolContext.current;
        return context && (child === context.cross_mesh || child === context.preview_mesh) &&
            child.parent === context.cube?.mesh;
    }

    function snapGuide(root) {
        return typeof Vertexsnap !== 'undefined' && Vertexsnap.line?.parent === root ? Vertexsnap.line : null;
    }

    // A stock locator is an Object3D carrying a single native Sprite. Its
    // selected pivot, if any, stays attached to the original node.
    function stockLocator(element, mesh = element?.mesh) {
        if (typeof Locator !== 'function' || !element || Object.getPrototypeOf(element) !== Locator.prototype ||
            element.preview_controller !== Locator.preview_controller || !mesh || mesh !== element.mesh ||
            mesh.type !== 'locator' || mesh.name !== element.uuid || !mesh.isElement || mesh.geometry ||
            mesh.material || !stockControlNode(mesh)) return false;
        const sprite = mesh.sprite;
        return sprite?.isSprite && sprite.isElement && sprite.name === element.uuid &&
            sprite.parent === mesh && sprite.renderOrder === 0 && stockControlNode(sprite) &&
            sprite.material?.isSpriteMaterial && sprite.raycast === THREE.Sprite.prototype.raycast &&
            !sprite.children.length && mesh.children.includes(sprite) &&
            (mesh.children.length === 1 || (mesh.children.length === 2 && mesh.children.includes(Canvas.pivot_marker)));
    }

    function standardMaterial(material) {
        return material && (!material.wireframe || (material === Canvas.wireframeMaterial &&
            material.isMeshBasicMaterial && !material.map && !material.alphaMap && !material.envMap)) && !material.vertexColors &&
            material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile &&
            material.depthWrite && material.depthTest &&
            material.blending === THREE.NormalBlending && material.opacity === 1;
    }

    class ModelBuffers {
        constructor(project, scene, renderer) {
            this.project = project;
            this.scene = scene;
            this.root = project.model_3d;
            this.view = Object.create(scene);
            this.view.children = [];
            this.branches = new Map();
            this.records = new Map();
            this.nativeCubes = new Map();
            this.nativeCubeRevision = 0;
            this.groupPivot = null;
            this.groupPivotBranch = null;
            this.groupPivotIndex = -1;
            this.selectionCubes = this.selectionDraws = 0;
            this.dirty = new Set();
            this.selectionDirty = new Set();
            this.removed = new Set();
            this.pages = new Set();
            this.textures = new Map();
            this.transparentOrders = new Set();
            this.batchedMaterials = new Set();
            this.auditMatrix = new THREE.Matrix4();
            this.nativeMaterials = new Set([
                ...Canvas.emptyMaterials, ...(Canvas.coloredSolidMaterials || []),
                Canvas.monochromaticSolidMaterial, Canvas.normalHelperMaterial, Canvas.uvHelperMaterial,
                Canvas.wireframeMaterial
            ]);
            this.activeCount = 0;
            this.rebuild = true;
            this.mode = project.view_mode;
            this.workspace = Mode.selected?.id;
            this.supportsTextureOrder = this.workspace === 'edit' && renderer?.capabilities?.isWebGL2 &&
                renderer.capabilities.maxVertexTextures >= 2 && renderer.capabilities.maxVertexUniforms >= 320;
            this.constantOutlines = !!settings.constant_outlines?.value;
            if (this.gridEnabled()) this.paintGrid = new PaintGridBatches();
            // These passes keep selected bodies in their ordinary pages.
            // Flattening them into a separate bulk draw would lose grid lines
            // or conflate the selected and unselected outline materials.
            if (this.workspace === 'paint' || this.paintGrid || this.constantOutlines || this.mode === 'wireframe') {
                this.modeSelection = new ModeSelection(this, renderer);
            } else if (this.workspace === 'animate' || this.workspace === 'pose' || this.workspace === 'display') {
                this.merged = {bodyBuilds: 0, outlineBuilds: 0};
                this.modeSelection = new RigidOutlines(this);
            }
            this.paintOffsets = 0;
            if (this.workspace === 'display') this.display = new DisplayView(this.root);
        }

        gridEnabled() {
            return !!(this.workspace === 'paint' ? settings.painting_grid?.value :
                this.workspace === 'edit' && settings.pixel_grid?.value);
        }

        previewChanged() {
            return this.mode !== this.project.view_mode || this.workspace !== Mode.selected?.id ||
                this.constantOutlines !== !!settings.constant_outlines?.value || !!this.paintGrid !== this.gridEnabled();
        }

        acceptsMaterial(material) {
            if (!standardMaterial(material)) return false;
            if (this.nativeMaterials.has(material)) return !material.transparent;
            if (!material.transparent || !material.isShaderMaterial) return false;
            if (!this.textures.has(material)) {
                if (!Texture.all.some(texture => texture.getMaterial() === material)) return false;
                const map = material.uniforms.map && material.uniforms.map.value;
                if (!map) return false;
                const binary = hasBinaryAlpha(map);
                // Actual translucency is safe only when the whole model can
                // be sorted as one material. Never submit unordered pages
                // for this case, even when a temporary helper blocks batching.
                const ordered = !binary && this.supportsTextureOrder && state.settings?.group_batches &&
                    this.cubeCount >= bulkSelectionThreshold &&
                    this.project.elements.every(c => c instanceof Cube ? c.mesh?.material === material :
                        this.locators?.get(c.mesh) === c);
                this.textures.set(material, {map, version: map.version, binary, ordered});
                if (ordered) this.orderedOnly = material;
            }
            const info = this.textures.get(material);
            return info.binary || info.ordered;
        }

        checkTextures() {
            for (const material of this.nativeMaterials) {
                if (material && this.batchedMaterials.has(material) &&
                    (!standardMaterial(material) || material.transparent)) {
                    this.rebuild = true;
                    return;
                }
            }
            for (const [material, info] of this.textures) {
                const map = material.uniforms.map && material.uniforms.map.value;
                if (!standardMaterial(material) || !material.transparent) {
                    this.rebuild = true;
                    return;
                }
                if (map === info.map && map.version === info.version) continue;
                if (!map || hasBinaryAlpha(map) !== info.binary) {
                    this.rebuild = true;
                    return;
                }
                info.map = map;
                info.version = map.version;
            }
        }

        // Cutouts and true translucency share Three's transparent render list.
        // Keep native per-object sorting when another object could fall between
        // two cubes in a batch. Only walk the compact view, never the source tree.
        hasOrderConflict(object, camera) {
            if (!object.visible) return false;
            if (object.material && !object.userData.mcmo_vbo && object.layers.test(camera.layers) &&
                this.transparentOrders.has(object.renderOrder)) {
                const list = Array.isArray(object.material) ? object.material : [object.material];
                for (const material of list) {
                    // The ordered bulk draw splits at each native sprite's
                    // depth. Ordinary pages cannot promise this ordering.
                    if (this.bulkActive && this.locators?.has(object.parent) && object.parent.sprite === object) continue;
                    // r129 sorts by object origin. If each textured Cube
                    // shares its page origin the native brush keeps the
                    // same depth ordering relative to every Cube.
                    if (object === Canvas.brush_outline && this.workspace === 'paint' && !this.paintOffsets) continue;
                    // The stock motion trail shares the outline material but
                    // sits at order zero. At full opacity with depth testing it
                    // writes depth just like the binary cutout surfaces.
                    if (this.workspace === 'animate' && typeof Animator !== 'undefined' &&
                        object.parent === Animator.motion_trail && object.constructor === THREE.Line &&
                        object.no_export === true && material === Canvas.outlineMaterial &&
                        material.depthTest && material.depthWrite && material.opacity === 1 &&
                        material.blending === THREE.NormalBlending && !material.map && !material.vertexColors &&
                        material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) continue;
                    if (material?.visible && material.transparent && material !== Canvas.northMarkMaterial &&
                        !this.textures.get(material)?.binary && !this.display?.isCutout(material, this.textures)) return true;
                }
            }
            for (const child of object.children) {
                if (this.hasOrderConflict(child, camera)) return true;
            }
            return false;
        }

        eligible(mesh) {
            if (!mesh || !mesh.isMesh || mesh.type !== 'cube' || !mesh.isElement ||
                mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.castShadow || mesh.receiveShadow ||
                mesh.morphTargetInfluences?.length ||
                mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
                mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender ||
                mesh.children.some(child => child !== mesh.outline && child !== Canvas.pivot_marker && !knifeHelper(child) &&
                    (!this.paintGrid || child !== stockPaintGrid(mesh))) ||
                !this.acceptsMaterial(mesh.material)) return false;
            const geometry = mesh.geometry;
            if (!geometry || !geometry.index || geometry.index.itemSize !== 1 || geometry.index.count > 36 ||
                geometry.index.isInterleavedBufferAttribute || geometry.index.count % 3 ||
                geometry.drawRange.start !== 0 || geometry.drawRange.count < geometry.index.count) return false;
            for (let i = 0; i < geometry.index.count; i++) {
                const value = geometry.index.array[i];
                if (!Number.isInteger(value) || value < 0 || value >= VERTICES_PER_CUBE) return false;
            }
            const {position, normal, uv, highlight} = geometry.attributes;
            if (!position || !normal || !uv || !highlight || position.count !== 24 ||
                normal.count !== 24 || uv.count !== 24 || highlight.count !== 24 ||
                position.itemSize !== 3 || normal.itemSize !== 3 || uv.itemSize !== 2 || highlight.itemSize !== 1 ||
                position.isInterleavedBufferAttribute || normal.isInterleavedBufferAttribute ||
                uv.isInterleavedBufferAttribute || highlight.isInterleavedBufferAttribute ||
                position.normalized || normal.normalized || uv.normalized || highlight.normalized ||
                !(position.array instanceof Float32Array) || !(normal.array instanceof Float32Array) ||
                !(uv.array instanceof Float32Array) || !(highlight.array instanceof Uint8Array) ||
                uv.array.length !== 48 || highlight.array.length !== 24) return false;
            return mesh.matrix.determinant() > 0;
        }

        // Only the renderer sees this shorter child list. Native objects keep
        // their parent, children and the world matrices used by raycasting.
        branchFor(parent) {
            const view = Object.create(parent);
            view.children = [];
            const branch = {
                parent, view, sourceParent: parent.parent, count: parent.children.length,
                native: new Set(), pages: new Map(), cached: new Set(), changed: true
            };
            this.branches.set(parent, branch);
            const lastWorld = parent.matrixWorld.clone();
            const cache = this;
            view.updateMatrixWorld = function(force) {
                // Animator.stackAnimations already updated the full native tree.
                // Only reuse its result if the final transform still matches:
                // preview scale and other callbacks can run after the animation.
                const animated = cache.animatedFrame && !lastWorld.equals(parent.matrixWorld);
                if (animated) (branch.animatedWorld ??= new THREE.Matrix4()).copy(parent.matrixWorld);
                THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
                if (!lastWorld.equals(parent.matrixWorld)) {
                    // A moving bone changes picking matrices, not the local VBO.
                    lastWorld.copy(parent.matrixWorld);
                    cache.cullPagesChanged = true;
                    hoverSession?.invalidateBounds();
                    if (!animated || !branch.animatedWorld.equals(parent.matrixWorld)) {
                        for (const mesh of branch.cached) mesh.updateMatrixWorld(true);
                    }
                }
            };
            return branch;
        }

        addCube(branch, cube, mesh, key = batchKey(mesh), remaining) {
            if (this.groupBatches !== undefined || this.bulk) this.releaseGroups();
            let pages = branch.pages.get(key);
            if (!pages) {
                pages = [];
                branch.pages.set(key, pages);
            }
            let page = pages.find(item => item.size < item.capacity);
            if (!page) {
                // Size the initial pages by this material's actual population.
                // Subsequent insertions grow a batch without reallocating old pages.
                const previous = pages[pages.length - 1];
                const capacity = Math.min(1024, remaining || Math.max(16, (previous?.capacity || 0) * 2));
                page = new CubeBufferPage(branch.parent, mesh.material, mesh.renderOrder, mesh.layers.mask, capacity);
                if (this.workspace === 'paint' && mesh.material.transparent) {
                    // Preserve the shared pivot for depth sorting against
                    // the antialiased brush cursor, including rig offsets.
                    page.paintOrigin = new THREE.Vector3().setFromMatrixPosition(mesh.matrix);
                    page.mesh.matrix.setPosition(page.paintOrigin);
                }
                pages.push(page);
                this.pages.add(page);
                branch.changed = true;
            }
            this.cullPagesChanged = true;
            page.cache = this;
            const slot = page.add(mesh);
            const record = {branch, page, slot, key, mesh, active: true, native: false};
            this.records.set(cube, record);
            branch.cached.add(mesh);
            this.activeCount++;
            this.syncVisibility(cube, record);
        }

        needsNative(cube, mesh) {
            // During a viewport paint stroke, retain only the Cube whose
            // native hit is currently receiving the stroke. Other paint
            // Cubes keep using their cached VBO pages.
            if (this.workspace === 'paint' && cube === paintNativeTarget) return true;
            if (this.modeSelection) {
                const line = mesh.outline;
                if (line?.visible && (line.parent !== mesh || !stockControlNode(line) ||
                    !canBatchOutline(line, this.constantOutlines && line.material === Canvas.outlineUnselectedMaterial ?
                        Canvas.outlineUnselectedMaterial : Canvas.outlineMaterial))) return true;
                if (this.merged && line?.visible && !rigidOutlineTransform(line)) return true;
                return Canvas.pivot_marker?.parent === mesh && !stockControlNode(Canvas.pivot_marker);
            }
            return !!(mesh.outline?.visible ||
                (this.workspace === 'edit' ? cube.selected : Canvas.pivot_marker?.parent === mesh));
        }

        syncVisibility(cube, record) {
            const {mesh, branch, page, slot} = record;
            const native = mesh.visible && this.needsNative(cube, mesh);
            const active = mesh.visible && !native;
            if (this.workspace === 'paint') {
                const m = mesh.matrix.elements;
                const origin = page.paintOrigin;
                const offset = active && !!origin && (m[12] !== origin.x || m[13] !== origin.y || m[14] !== origin.z);
                this.paintOffsets += Number(offset) - Number(!!record.paintOffset);
                record.paintOffset = offset;
            }
            if (this.paintGrid && (record.grid === undefined || mesh.visible !== !!(record.native || record.active) ||
                !record.matrix?.equals(mesh.matrix) ||
                (record.grid ? !this.paintGrid.matches(record) : mesh.grid_box?.parent === mesh))) {
                this.paintGrid.track(record);
            }
            if (native !== record.native) {
                if (native) {
                    branch.native.add(mesh);
                    this.nativeCubes.set(mesh, cube);
                } else {
                    branch.native.delete(mesh);
                    this.nativeCubes.delete(mesh);
                }
                this.nativeCubeRevision++;
                // The current brush hit occupies the last slot of the
                // private child list. Changing it leaves all pages, grids
                // and the model's material/branch classification intact.
                if (this.workspace === 'paint' && !branch.changed && !branch.gridDirty &&
                    (native ? cube === paintNativeTarget && !branch.paintLast : branch.paintLast === mesh)) {
                    if (native) {
                        branch.view.children.push(this.paintGrid?.body(mesh) || mesh);
                        branch.paintLast = mesh;
                    } else {
                        branch.view.children.pop();
                        branch.paintLast = null;
                    }
                    if (this.paintGrid) this.paintGrid.stats.reuses++;
                } else {
                    branch.changed = true;
                }
                record.native = native;
                if (this.bulk?.textured) this.bulk.updateOutline(cube);
            }
            if (active !== record.active) {
                page.setActive(slot, mesh, active);
                this.activeCount += active ? 1 : -1;
                record.active = active;
            }
            this.modeSelection?.track(record, cube.selected, true);
            record.highlight = mesh.geometry.attributes.highlight.version;
            record.geometry = mesh.geometry;
            record.positionAttr = mesh.geometry.attributes.position;
            record.normalAttr = mesh.geometry.attributes.normal;
            record.uvAttr = mesh.geometry.attributes.uv;
            record.highlightAttr = mesh.geometry.attributes.highlight;
            record.position = mesh.geometry.attributes.position.version;
            record.normal = mesh.geometry.attributes.normal.version;
            record.uv = mesh.geometry.attributes.uv.version;
            record.index = mesh.geometry.index;
            record.indexVersion = record.index.version;
            record.matrix = (record.matrix || new THREE.Matrix4()).copy(mesh.matrix);
        }

        removeCube(cube, record) {
            this.cullPagesChanged = true;
            this.modeSelection?.remove(record);
            if (record.paintOffset) this.paintOffsets--;
            if (this.groupBatches !== undefined || this.bulk || this.selection) this.releaseGroups();
            const {branch, mesh, page, key} = record;
            if (record.active) this.activeCount--;
            branch.cached.delete(mesh);
            if (this.paintGrid) branch.gridDirty = true;
            branch.native.delete(mesh);
            if (this.nativeCubes.delete(mesh)) this.nativeCubeRevision++;
            branch.changed = true;
            page.remove(record.slot);
            this.records.delete(cube);
            if (!page.size) {
                const pages = branch.pages.get(key);
                pages.splice(pages.indexOf(page), 1);
                if (!pages.length) branch.pages.delete(key);
                this.pages.delete(page);
                page.dispose();
            }
        }

        buildBranch(parent, cubeByMesh) {
            const branch = this.branchFor(parent);
            const batches = new Map();
            const guide = parent === this.root && snapGuide(parent);
            for (const child of parent.children) {
                // Blockbench moves this object between bones and cubes while
                // selecting. Its attachment is independent of model topology.
                if ((child === Canvas.pivot_marker || child === guide) && child.parent === parent) {
                    branch.count--;
                    continue;
                }
                const cube = cubeByMesh.get(child);
                if (cube && this.eligible(child) && !(this.merged && this.needsNative(cube, child))) {
                    const key = batchKey(child);
                    if (!batches.has(key)) batches.set(key, []);
                    batches.get(key).push(cube);
                } else if (child.isGroup && !child.isMesh && child.type === 'Object3D') {
                    branch.native.add(this.buildBranch(child, cubeByMesh).view);
                } else {
                    branch.native.add(child);
                }
            }
            for (const [key, cubes] of batches) {
                if (this.merged) {
                    const pages = [];
                    branch.pages.set(key, pages);
                    for (let start = 0; start < cubes.length; start += paletteCubes) {
                        const part = cubes.slice(start, start + paletteCubes);
                        const page = new RigidMesh(parent, part);
                        if (!this.display && state.settings?.group_batches) page.bindFrames(part);
                        pages.push(page);
                        this.pages.add(page);
                        this.merged.bodyBuilds++;
                        for (let slot = 0; slot < part.length; slot++) {
                            const cube = part[slot], mesh = cube.mesh;
                            const record = {cube, branch, page, slot, key, mesh, active: mesh.visible, native: false};
                            this.records.set(cube, record);
                            branch.cached.add(mesh);
                            if (mesh.visible) this.activeCount++;
                            this.syncVisibility(cube, record);
                        }
                    }
                    continue;
                }
                let remaining = cubes.length;
                for (const cube of cubes) this.addCube(branch, cube, cube.mesh, key, remaining--);
            }
            return branch;
        }

        syncGroupPivot() {
            const pivot = Canvas.pivot_marker;
            let branch = this.branches.get(pivot?.parent);
            let index = -1;
            if (branch) {
                const children = branch.parent.children;
                if (children[this.groupPivotIndex] === pivot) {
                    index = this.groupPivotIndex;
                } else {
                    // The native controller removes the previous attachment
                    // and appends the marker to its new parent.
                    index = children.length - 1;
                    if (children[index] !== pivot) index = children.indexOf(pivot);
                }
                if (index < 0) branch = null;
            }
            const current = branch ? pivot : null;
            if (this.groupPivotBranch !== branch || this.groupPivot !== current) {
                if (this.groupPivotBranch) this.groupPivotBranch.changed = true;
                if (branch) branch.changed = true;
            }
            this.groupPivot = current;
            this.groupPivotBranch = branch;
            this.groupPivotIndex = index;
        }

        canFlattenGroupPivot() {
            const pivot = this.groupPivot;
            return !pivot || (stockControlNode(pivot) && !pivot.material && pivot.renderOrder === 0 &&
                pivot.children.every(child => child instanceof THREE.AxesHelper && stockControlNode(child) &&
                    child.renderOrder === 0 && !child.material?.transparent && !child.children.length));
        }

        build() {
            if (editStats) editStats.builds++;
            this.scene.updateMatrixWorld(true);
            const cubeByMesh = new Map();
            for (const cube of this.project.elements) {
                if (cube instanceof Cube && cube.mesh) cubeByMesh.set(cube.mesh, cube);
                else if (cachedModes.has(this.workspace) && stockLocator(cube)) {
                    (this.locators ??= new Map()).set(cube.mesh, cube);
                }
            }
            this.cubeCount = cubeByMesh.size;
            this.model = this.buildBranch(this.root, cubeByMesh);
            this.elementCount = this.project.elements.length;
            this.rebuild = false;
        }

        // A change of selection alone needs only an index toggle. A selected
        // Cube may have been edited while its regular page was inactive.
        updateSelectionSlot(cube) {
            const r = this.records.get(cube);
            const mesh = cube.mesh;
            if (!r || mesh !== r.mesh || r.pageStale || mesh.parent !== r.branch.parent ||
                mesh.material !== r.page.mesh.material || mesh.geometry !== r.geometry ||
                mesh.renderOrder !== r.page.mesh.renderOrder || mesh.layers.mask !== r.page.mesh.layers.mask ||
                !this.eligible(mesh) ||
                r.position !== r.geometry.attributes.position?.version || r.uv !== r.geometry.attributes.uv?.version ||
                r.normal !== r.geometry.attributes.normal?.version || r.geometry.index !== r.index ||
                r.index.version !== r.indexVersion || !r.matrix.equals(mesh.matrix) ||
                (mesh.matrixAutoUpdate && !r.matrix.equals(this.auditMatrix.compose(mesh.position, mesh.quaternion, mesh.scale)))) {
                return this.updateCube(cube);
            }
            this.syncVisibility(cube, r);
            if (r.active) r.page.writeSlot('highlight', r.slot, mesh.geometry.attributes.highlight.array);
            if (editStats) editStats.selectionChanges++;
        }

        // Controller events arrive before an edit has necessarily finished.
        // Resolve the final parent and material once, at the next render.
        updateCube(cube) {
            if (editStats) editStats.updates++;
            const record = this.records.get(cube);
            const mesh = cube.mesh;
            if (!mesh || !mesh.parent) {
                if (record) this.rebuild = true;
                return;
            }
            const branch = this.branches.get(mesh.parent);
            if (!branch || (record && (record.branch !== branch || record.mesh !== mesh))) {
                this.rebuild = true;
                return;
            }
            mesh.updateMatrixWorld(true);
            const moved = !record || !record.matrix.equals(mesh.matrix);
            if (moved || mesh.geometry !== record.geometry || mesh.geometry.attributes.position?.version !== record.position) {
                hoverSession?.dirty.add(cube);
            }
            const eligible = this.eligible(mesh);
            if (record && eligible && mesh.material === record.page.mesh.material &&
                mesh.renderOrder === record.page.mesh.renderOrder && mesh.layers.mask === record.page.mesh.layers.mask) {
                const native = this.needsNative(cube, mesh);
                record.pageStale = !mesh.visible || !!native;
                if (mesh.visible && !native) record.page.write(record.slot, mesh);
                this.syncVisibility(cube, record);
                this.bulk?.mark(cube, moved);
                return;
            }
            if (record) this.removeCube(cube, record);
            else if (!branch.native.has(mesh)) {
                branch.count++;
                this.elementCount++;
                this.cubeCount++;
            }
            if (eligible) {
                branch.native.delete(mesh);
                this.addCube(branch, cube, mesh);
            } else {
                branch.native.add(mesh);
            }
            branch.changed = true;
        }

        // Plugins may write a Mesh directly without a controller notification.
        // Reconcile a bounded sample each frame. Explicit invalidation is immediate.
        auditChanges() {
            if (!this.audit) this.audit = this.records.entries();
            const limit = auditLimit(this, this.records.size);
            for (let i = 0; i < limit; i++) {
                const next = this.audit.next();
                if (next.done) {
                    this.audit = null;
                    break;
                }
                const [cube, record] = next.value;
                if (this.dirty.has(cube) || this.selectionDirty.has(cube) || this.removed.has(cube)) continue;
                this.bulk?.audit(cube);
                const {mesh, page, geometry} = record;
                const attributes = geometry.attributes;
                const local = mesh.matrixAutoUpdate
                    ? this.auditMatrix.compose(mesh.position, mesh.quaternion, mesh.scale) : mesh.matrix;
                if (mesh !== cube.mesh || mesh.parent !== record.branch.parent ||
                    mesh.visible !== (record.native || record.active) ||
                    (mesh.visible && this.needsNative(cube, mesh) !== record.native) ||
                    (this.modeSelection && record.active && (record.line !== (mesh.outline?.visible ? mesh.outline : null) ||
                        (this.merged && record.line && (record.lineAttr !== record.line.geometry.attributes.position ||
                            record.lineVersion !== record.lineAttr?.version)) ||
                        record.selected !== !!cube.selected)) ||
                    mesh.material !== page.mesh.material || mesh.renderOrder !== page.mesh.renderOrder ||
                    mesh.layers.mask !== page.mesh.layers.mask || mesh.geometry !== geometry ||
                    geometry.index !== record.index || geometry.index.version !== record.indexVersion ||
                    attributes.position?.version !== record.position || attributes.normal?.version !== record.normal ||
                    attributes.uv?.version !== record.uv || attributes.highlight?.version !== record.highlight ||
                    !record.matrix.equals(local) || mesh.children.some(c => c !== mesh.outline &&
                        c !== Canvas.pivot_marker && c !== record.grid && !knifeHelper(c)) ||
                    (record.grid && !this.paintGrid.matches(record)) ||
                    mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
                    mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender ||
                    geometry.drawRange.start || geometry.drawRange.count < geometry.index.count) {
                    this.dirty.add(cube);
                }
            }
        }

        prepare(audit = true) {
            this.selectionCubes = this.selectionDraws = 0;
            this.modeFallbacks = 0;
            this.bulkActive = false;
            this.view.onBeforeRender = this.scene.onBeforeRender;
            if (this.rebuild || this.previewChanged()) return false;
            this.checkTextures();
            if (this.rebuild) return false;
            if (audit) this.auditChanges();
            if (this.merged) {
                // Pose presets send transform events to all child Cubes even
                // when only their parent moved. Geometry is immutable for the
                // lifetime of a merge. Real edits must invalidate it.
                if (this.removed.size || this.selectionDirty.size) return false;
                for (const cube of this.dirty) {
                    const record = this.records.get(cube);
                    if (!record || !unchangedRigidCube(this, cube, record)) return false;
                    this.modeSelection.track(record, cube.selected);
                }
                this.dirty.clear();
            }
            for (const cube of this.removed) {
                const record = this.records.get(cube);
                if (!record) return false;
                record.branch.count--;
                this.elementCount--;
                this.cubeCount--;
                this.removeCube(cube, record);
            }
            if (this.removed.size) this.removed.clear();
            for (const cube of this.selectionDirty) {
                if (!this.dirty.has(cube) && this.records.has(cube)) this.updateSelectionSlot(cube);
            }
            if (this.selectionDirty.size) this.selectionDirty.clear();
            for (const cube of this.dirty) {
                if (this.rebuild) return false;
                this.updateCube(cube);
            }
            if (this.dirty.size) this.dirty.clear();
            if (this.rebuild || this.elementCount !== this.project.elements.length) return false;
            this.syncGroupPivot();
            this.modeSelection?.refresh?.();
            const guide = snapGuide(this.root);
            let changed = false;
            for (const branch of this.branches.values()) {
                const pivot = branch === this.groupPivotBranch ? this.groupPivot : null;
                if (branch.count + Number(!!pivot) + Number(!!guide && branch === this.model) !== branch.parent.children.length) return false;
                if (!branch.changed) continue;
                changed = true;
                branch.paintLast = null;
                const children = Array.from(branch.native);
                // The native paint target keeps its own geometry and outline.
                // Its grid is already in the stable branch batch. Omit that
                // child from the renderer's view only, never from the model.
                if (this.paintGrid && this.nativeCubes.size) {
                    for (let i = 0; i < children.length; i++) {
                        const mesh = children[i];
                        if (!this.nativeCubes.has(mesh)) continue;
                        children[i] = this.paintGrid.body(mesh);
                    }
                }
                if (pivot) children.push(pivot);
                for (const pages of branch.pages.values()) {
                    for (const page of pages) children.push(page.mesh);
                }
                this.paintGrid?.rebuild(branch, children);
                branch.view.children = children;
                branch.changed = false;
            }
            if (changed) {
                this.canBatchBranches = true;
                for (const branch of this.branches.values()) {
                    for (const child of branch.native) {
                        if (!this.nativeCubes.has(child) && !this.locators?.has(child) &&
                            (!child.isGroup || this.branches.get(Object.getPrototypeOf(child))?.view !== child)) {
                            this.canBatchBranches = false;
                            break;
                        }
                    }
                }
                this.transparentOrders.clear();
                this.batchedMaterials.clear();
                for (const page of this.pages) {
                    this.batchedMaterials.add(page.mesh.material);
                    if (page.mesh.material.transparent) this.transparentOrders.add(page.mesh.renderOrder);
                }
            }
            // Camera helpers, lighting and other plugins' top-level objects
            // may change even on a frame with no model notifications.
            if (this.modeSelection) this.view.onBeforeRender = this.modeSelection.submit;
            if (this.display) return this.display.prepare(this);
            this.viewIndex = fillRenderView(this.view, this.scene, this.root, this.model.view);
            // Append after the model so the original parents have current
            // world matrices. Native and selected Cubes already draw children.
            if (guide && this.root.visible) this.view.children.push(guide);
            const knife = typeof KnifeToolContext !== 'undefined' && KnifeToolContext.current;
            if (knife?.cube) {
                const record = this.records.get(knife.cube);
                if (record?.active) {
                    let parent = record.mesh;
                    while (parent && parent.visible && parent !== this.scene) parent = parent.parent;
                    if (parent === this.scene) {
                        if (knife.cross_mesh?.parent === record.mesh) this.view.children.push(knife.cross_mesh);
                        if (knife.preview_mesh?.parent === record.mesh) this.view.children.push(knife.preview_mesh);
                    }
                }
            }
            return this.viewIndex !== -1;
        }

        chooseBatches(renderer, camera) {
            this.drawCount = this.pages.size;
            // During full-model scale a constant-outline view can use the
            // normal selected material. LargeSelection still checks every
            // child and rejects any extra pixel-grid geometry or helpers.
            if (this.display || (this.modeSelection && !this.merged && !this.scaleRequested)) return this.drawCount;
            if (!state.settings?.group_batches) {
                if (this.groupBatches || this.selection || this.controls || this.bulk) this.releaseGroups();
                return this.drawCount;
            }
            if (this.groupFailed || !this.canBatchBranches ||
                this.records.size + (this.locators?.size || 0) !== this.elementCount ||
                (this.transparentOrders.size && this.batchedMaterials.size !== 1) ||
                !renderer.capabilities?.isWebGL2 || !(renderer.capabilities.maxVertexUniforms >= 320)) return this.drawCount;
            if (this.locators) {
                for (const [mesh, element] of this.locators) {
                    if (!this.branches.get(mesh.parent)?.native.has(mesh) || !stockLocator(element, mesh)) return this.drawCount;
                }
            }
            try {
                const caps = renderer.capabilities;
                const textured = this.transparentOrders.size > 0;
                // The outline refresh can lag unselect_all by a tick. A failed
                // attempt in that gap would suppress the next Ctrl+A because
                // the native outline membership, and thus its revision, stays
                // the same. Wait until the selection itself is complete.
                const useBulk = textured ? (this.orderedOnly || this.locators || this.pages.size >= 8 || this.nativeCubes.size >= minSelectionBatch) :
                    this.records.size >= bulkThreshold && this.nativeCubes.size === this.records.size &&
                    this.project.selected_elements.length >= this.records.size;
                const precision = !this.scaleRequested &&
                    (Toolbox.selected?.id === 'vertex_snap_tool' || Toolbox.selected?.id === 'knife_tool');
                if (precision && this.bulk?.invalid) this.releaseBulk();
                // A locator sprite can sort between two surfaces on the same
                // bone. Keep native picking and use the ordered single-texture
                // stream for these rigs, including GeckoLib animations.
                const orderedRig = this.workspace === 'animate' && this.merged && textured &&
                    (this.locators || (typeof Format !== 'undefined' && Format.id === 'geckolib_model' &&
                        this.pages.size > 1));
                if (((this.workspace === 'edit' && (useBulk || this.scaleRequested)) || orderedRig) && camera && !precision &&
                    caps.maxVertexTextures >= 2 && caps.maxTextureSize >= Math.max(scaleWidth, Math.ceil(this.records.size / 64)) &&
                    renderer.sortObjects && !renderer.xr?.isPresenting && this.canFlattenGroupPivot()) {
                    if (this.bulk && this.bulk.revision !== this.nativeCubeRevision && !this.bulk.resume()) this.releaseBulk();
                    if (!this.bulk && this.bulkAttempt !== this.nativeCubeRevision) {
                        this.bulkAttempt = this.nativeCubeRevision;
                        this.bulk = LargeSelection.create(this, !!this.scaleRequested && !useBulk);
                    }
                    if (this.bulk?.compatible(renderer, camera)) {
                        this.bulk.prepare();
                        // Append after the flattened model so parent matrices
                        // are current. No reparenting, even during selection.
                        if (this.locators) for (const mesh of this.locators.keys()) this.view.children.push(mesh);
                        return this.drawCount = 0;
                    }
                }
                if ((textured || this.modeSelection) && !this.merged) return this.drawCount;
                let grouped;
                if (this.branches.size > 1 || this.merged) {
                    if (!this.merged && (this.pages.size < 8 || this.branches.size < 8)) return this.drawCount;
                    if (this.groupBatches === undefined) this.groupBatches = GroupBatches.create(this);
                    if (!this.groupBatches?.prepare(this)) return this.drawCount;
                    grouped = this.groupBatches;
                    this.view.children[this.viewIndex] = grouped.view;
                    this.drawCount = grouped.draws.length;
                }
                if (this.workspace === 'edit' && this.nativeCubes.size && camera && !renderer.xr?.isPresenting) {
                    if (grouped) {
                        this.controls ??= new SelectionControls();
                        this.controls.prepare(this, grouped, this.view, camera, renderer);
                        if (this.nativeCubes.size === 1) {
                            const mesh = this.nativeCubes.keys().next().value;
                            grouped.view.children[grouped.draws.length] = this.controls.wrapCube(mesh);
                        }
                    }
                    if (this.nativeCubes.size >= minSelectionBatch && !this.selectionFailed && (grouped || !this.locators)) {
                        this.selection ??= new SelectionBatches(this);
                        this.selection.grouped = grouped;
                        this.view.onBeforeRender = this.selection.submit;
                    }
                }
                if (this.selection && this.nativeCubes.size < minSelectionBatch) {
                    this.selection.dispose();
                    this.selection = null;
                }
                if (grouped && this.locators) for (const mesh of this.locators.keys()) this.view.children.push(mesh);
            } catch (error) {
                this.view.children[this.viewIndex] = this.model.view;
                this.drawCount = this.pages.size;
                this.releaseGroups();
                this.groupFailed = true;
                console.warn('[MCMO] 已恢复逐组绘制', error);
            }
            return this.drawCount;
        }

        releaseBulk() {
            this.bulk?.dispose();
            this.bulk = null;
            this.bulkAttempt = undefined;
            this.bulkActive = false;
        }

        releaseGroups() {
            this.releaseBulk();
            this.controls?.dispose();
            this.controls = null;
            this.selection?.dispose();
            this.selection = null;
            this.view.onBeforeRender = this.modeSelection?.submit || this.scene.onBeforeRender;
            this.groupBatches?.dispose();
            this.groupBatches = undefined;
        }

        dispose() {
            this.releaseGroups();
            this.modeSelection?.dispose();
            this.paintGrid?.dispose();
            for (const page of this.pages) page.dispose();
            this.pages.clear();
            this.records.clear();
            this.nativeCubes.clear();
            this.locators?.clear();
            this.groupPivot = this.groupPivotBranch = null;
            this.audit = null;
            this.branches.clear();
            this.textures.clear();
            this.batchedMaterials.clear();
            this.dirty.clear();
            this.selectionDirty.clear();
            this.removed.clear();
            this.view.children.length = 0;
        }
    }

// ---- mode_switch.js ----
    // Only the main, single viewport can keep inactive draws. A page has
    // its own WebGL upload ranges, so it must never cross renderer contexts.
    // Budget conservatively for both CPU and GPU copies of pages, grouped
    // draws, outlines and per-Cube bookkeeping. Native meshes belong to BB.
    const modeReserve = 96 * 1024 * 1024;
    const cachedModes = new Set(['edit', 'paint', 'animate']);

    function clearInactiveModes(binding) {
        if (!binding.inactive?.size) return;
        for (const cache of binding.inactive.values()) cache.dispose();
        binding.inactive.clear();
    }

    function invalidateInactiveModes() {
        for (const binding of renderers.values()) clearInactiveModes(binding);
    }

    function modeCost(cache) {
        let slots = 0;
        for (const page of cache.pages) slots += page.capacity;
        return slots * 8192 + cache.branches.size * 2048 + (cache.paintGrid?.vertices || 0) * 24;
    }

    function rotateModeCache(binding, scene, mode) {
        const current = binding.cache;
        if (renderers.size !== 1 || binding.preview !== Preview.selected || Project.EditSession || current.rebuild ||
            !cachedModes.has(mode) || !cachedModes.has(current.workspace) || binding.scaleDraw ||
            current.root !== Project.model_3d || current.scene !== scene || current.project !== Project ||
            current.records.size < bulkSelectionThreshold || current.mode !== Project.view_mode) {
            clearInactiveModes(binding);
            return;
        }
        const inactive = binding.inactive ??= new Map();
        const next = inactive.get(mode);
        inactive.delete(mode);
        binding.lastView = null;
        binding.cache = next || null;
        const cost = modeCost(current);
        if (cost <= modeReserve && !current.dirty.size && !current.removed.size &&
            current.canBatchBranches && !current.groupFailed && !current.bulk?.invalid &&
            !current.scaleRequested && !current.bulk?.previewMatrix && !current.bulk?.sliderPreview &&
            current.records.size + (current.locators?.size || 0) === current.elementCount) {
            // At most two dormant entries. Evict the oldest before retaining
            // the outgoing one, including after a change in the grid budget.
            for (const [key, old] of inactive) {
                if (cost + modeCost(old) <= modeReserve) break;
                inactive.delete(key);
                old.dispose();
            }
            current.view.children.length = 0;
            current.animatedFrame = false;
            inactive.set(current.workspace, current);
        } else {
            current.dispose();
        }
        if (next) next.resuming = true;
    }

    // Inactive pages receive no controller notifications. Validate every
    // membership, source and local transform before the very first draw,
    // not the rotating sample used in an ordinary frame.
    function resumeModeCache(cache) {
        if (cache.rebuild || cache.previewChanged() || cache.project !== Project ||
            cache.elementCount !== Project.elements.length || cache.dirty.size || cache.removed.size) return false;
        for (const branch of cache.branches.values()) {
            if (branch.parent.parent !== branch.sourceParent) return false;
        }
        cache.selectionDirty.clear();
        for (const cube of Project.elements) {
            const r = cache.records.get(cube), mesh = cube.mesh;
            if (!r) {
                if (cache.locators?.get(mesh) !== cube || !stockLocator(cube, mesh) ||
                    !cache.branches.get(mesh.parent)?.native.has(mesh)) return false;
                continue;
            }
            if (mesh !== r.mesh || mesh.parent !== r.branch.parent || mesh.material !== r.page.mesh.material ||
                mesh.geometry !== r.geometry || mesh.renderOrder !== r.page.mesh.renderOrder ||
                mesh.layers.mask !== r.page.mesh.layers.mask || mesh.visible !== (r.active || r.native) ||
                !cache.eligible(mesh)) return false;
            const {attributes: a, index} = mesh.geometry;
            const matrix = mesh.matrixAutoUpdate ?
                cache.auditMatrix.compose(mesh.position, mesh.quaternion, mesh.scale) : mesh.matrix;
            if (!r.matrix.equals(matrix) || index !== r.index || index.version !== r.indexVersion ||
                a.position !== r.positionAttr || a.normal !== r.normalAttr || a.uv !== r.uvAttr ||
                a.position.version !== r.position || a.normal.version !== r.normal || a.uv.version !== r.uv ||
                a.highlight !== r.highlightAttr || (r.grid ? !cache.paintGrid.matches(r) :
                    mesh.grid_box?.parent === mesh)) return false;
            const native = mesh.visible && cache.needsNative(cube, mesh);
            if (native !== r.native) {
                if (cache.merged) return false;
                cache.selectionDirty.add(cube);
            } else if (cache.modeSelection) {
                cache.modeSelection.track(r, cube.selected);
            }
            if (r.highlight !== a.highlight.version) syncHighlight(cache, cube, r);
            cache.bulk?.audit(cube);
        }
        // Bone poses can change while a mode is inactive. Synchronize native
        // raycasting matrices even when the returning pose matches a snapshot.
        cache.scene.updateMatrixWorld(true);
        if (cache.groupBatches) cache.groupBatches.refresh = true;
        cache.cullPagesChanged = true;
        return !cache.bulk?.invalid;
    }

    function switchWorkspace({mode} = {}) {
        if (!mode || mode !== Mode.selected || !cachedModes.has(mode.id) ||
            Project !== activeProject || Project?.EditSession) return markBuffersStale();
        hoverSession?.switchWorkspace();
        for (const binding of renderers.values()) {
            const {cache} = binding;
            // resizeWindow may have rendered the new mode synchronously,
            // or the user switched twice before a frame was submitted.
            if (cache?.workspace === mode.id) {
                if (cache.canBatchBranches &&
                    cache.records.size + (cache.locators?.size || 0) === cache.elementCount) cache.resuming = true;
                else cache.rebuild = true;
            }
        }
        previewScheduler?.wake();
    }

// ---- bulk_actions.js ----
    const bulkSelectionThreshold = 128;
    let bulkSelectionSync;

    function selectionWorkspace() {
        const mode = Mode.selected?.id;
        return (mode === 'edit' || mode === 'paint' || mode === 'animate') && Modes[mode] ? mode : null;
    }

    const paintSelectionTools = new Set(['brush_tool', 'eraser', 'color_picker', 'fill_tool', 'copy_brush',
        'draw_shape_tool', 'gradient_tool', 'selection_tool', 'move_layer_tool', 'pan_tool']);

    function stockSelectionTool(mode, tool = Toolbox.selected) {
        if (!tool || tool.onCanvasMouseMove || tool.raycast_options) return false;
        if (mode !== 'paint') return hoverTools.has(tool.id) && !tool.brush;
        return paintSelectionTools.has(tool.id) && BarItems[tool.id] === tool &&
            !(tool.brush?.screen_space && BarItems.screen_space_brush_projection?.value);
    }

    function bulkFunctionSource(fn) {
        return typeof fn === 'function' ? Function.prototype.toString.call(fn)
            .replace(/'([^'\\]*)'|"([^"\\]*)"|\s+/g, (_, single, double) =>
                single !== undefined || double !== undefined ? '"' + (single ?? double) + '"' : '') : '';
    }

    function stockBulkMark(mark, base, name) {
        const plain = bulkFunctionSource(base);
        if (!new RegExp('^' + name + '\\([\\w$]*\\)\\{(?:return)?Project\\.selected_elements\\.safePush\\(this\\)[;,]' +
            'this\\.selected=(?:true|!0)[;,]TickUpdates\\.selection=(?:true|!0)(?:;returnthis|,this);?\\}$').test(plain)) return false;
        const source = bulkFunctionSource(mark);
        const head = /^(markAsSelected|selectLow)\(\.\.\.([\w$]+)\)\{let([\w$]+)=this\.selected;/.exec(source);
        if (!head || head[1] !== name) return false;
        const [, , args, was] = head;
        const call = 'super.' + name + '(...' + args + ')';
        const rest = source.slice(head[0].length);
        const min = rest.startsWith('if(' + call + ',');
        const guard = min ? 'if(' + call + ',!' + was + '&&' : call + ';if(!' + was + '&&';
        if (!rest.startsWith(guard)) return false;
        const faces = /^[\w$]+\.selected\[0\]\)\{let([\w$]+)=UVEditor\.selected_faces\.slice\(\)(?:,|;let)([\w$]+)=UVEditor\.getSelectedFaces\(this,(?:true|!0)\);/.exec(rest.slice(guard.length));
        if (!faces) return false;
        const [, other, own] = faces;
        const body = rest.slice(guard.length + faces[0].length);
        const condition = other + '?.length&&!' + own + '?.length';
        const before = min ? condition + '&&' : 'if(' + condition + '){';
        const prefix = before + own + '.replace(' + other;
        if (!body.startsWith(prefix)) return false;
        let end = body.slice(prefix.length);
        if (name === 'markAsSelected') {
            const filter = /^\.filter\(([\w$]+)=>this\.faces\[\1\]\)/.exec(end);
            if (!filter) return false;
            end = end.slice(filter[0].length);
        }
        return end === (min ? ')}returnthis}' : ');}}returnthis;}');
    }

    function withBulkMethod(object, key, value, run) {
        const own = Object.getOwnPropertyDescriptor(object, key);
        if (own ? !own.writable : !Object.isExtensible(object)) return run();
        Object.defineProperty(object, key, own ? {...own, value} : {value, writable: true, configurable: true});
        try {
            return run();
        } finally {
            if (object[key] === value) {
                if (own) Object.defineProperty(object, key, own);
                else delete object[key];
            }
        }
    }

    function installBulkActions(cleanups, stats) {
        if (typeof SharedActions === 'undefined' || typeof OutlinerElement === 'undefined') return;
        const project = activeProject;
        const cube = Cube.prototype;
        const base = OutlinerElement.prototype;
        const name = cube.markAsSelected ? 'markAsSelected' : 'selectLow';
        const mark = cube[name], baseMark = base[name], unselect = base.unselect;
        const clear = window.unselectAllElements;
        const getFaces = UVEditor.getSelectedFaces;
        const facesGetter = Object.getOwnPropertyDescriptor(UVEditor, 'selected_faces')?.get;
        const safePush = Array.prototype.safePush;
        const remove = Array.prototype.remove;
        const includes = Array.prototype.includes;
        const each = Array.prototype.forEach;
        const originalSelection = window.updateSelection;
        const raycast = Preview.prototype.raycast;
        const raySource = bulkFunctionSource(raycast);
        const stockRay = raySource.startsWith('raycast(') &&
            raySource.includes('this.raycaster.setFromCamera(') && raySource.includes('Outliner.elements.forEach(') &&
            /this\.raycaster\.intersectObjects\([\w$]+,(?:false|!1)\)/.test(raySource);
        // Older versions can recursively pick children outside a Cube's box.
        const rayFromCamera = THREE.Raycaster.prototype.setFromCamera;
        const rayIntersections = THREE.Raycaster.prototype.intersectObjects;
        const paintClicks = new Map(Array.from(paintSelectionTools, id => [BarItems[id], BarItems[id]?.onCanvasClick]));
        const tick = TickUpdates.Run;
        const pushSource = bulkFunctionSource(safePush);
        const markStock = stockBulkMark(mark, baseMark, name) && pushSource.includes('this.includes(') &&
            pushSource.includes('this.push(') && bulkFunctionSource(includes).includes('[nativecode]');
        const unselectSource = bulkFunctionSource(unselect), clearSource = bulkFunctionSource(clear);
        const clearStock = unselectSource.includes('Project.selected_elements.remove(this)') &&
            unselectSource.includes('UVEditor.selected_element_faces[this.uuid]') &&
            /Project\.selected_elements\.(?:slice\(\)\.forEach|forEachReverse)\(/.test(clearSource) &&
            clearSource.includes('Group.multi_selected.empty()') && clearSource.includes('.unselect()');
        let active = true;
        stats.bulkMark = stats.bulkRemove = stats.bulkSync = 0;
        cleanups.push(() => { active = false; });

        function arrays() {
            const mode = selectionWorkspace();
            if (!active || !state.enabled || !project || Project !== project || activeProject !== project ||
                !mode || project.EditSession) return null;
            const {selected_elements: selected, elements} = project;
            if (!Array.isArray(selected) || !Array.isArray(elements) || elements.length < bulkSelectionThreshold ||
                selected.length > elements.length || Outliner.selected !== selected || Outliner.elements !== elements) return null;
            return {selected, elements, mode};
        }

        function bulkClear() {
            const current = (!arguments.length || (arguments.length === 1 && Array.isArray(arguments[0]))) && arrays();
            if (!current || current.selected.length < bulkSelectionThreshold ||
                current.selected.remove !== remove || current.selected.__ob__?.dep?.subs?.some?.(w => w.sync) ||
                (typeof PreviewModel !== 'undefined' && PreviewModel.transform_model) || base.unselect !== unselect) {
                return clear.apply(this, arguments);
            }
            const {selected} = current;
            const before = new Set(selected);
            if (before.size !== selected.length || selected.some(c => !c || Object.getPrototypeOf(c) !== cube || c.unselect !== unselect)) {
                return clear.apply(this, arguments);
            }
            const pending = new Set();
            function defer(item) {
                if (this !== selected || arguments.length !== 1 || !before.has(item)) return remove.apply(this, arguments);
                pending.add(item);
            }
            try {
                return withBulkMethod(selected, 'remove', defer, () => clear.apply(this, arguments));
            } finally {
                if (pending.size && selected.length === before.size && selected.every(c => before.has(c))) {
                    // A normal click preserves [this], including its selected UV faces.
                    const kept = selected.filter(c => !pending.has(c));
                    if (kept.length < 1024) selected.splice(0, selected.length, ...kept);
                    else {
                        let n = 0;
                        for (const item of kept) selected[n++] = item;
                        selected.splice(n);
                    }
                    stats.bulkRemove++;
                } else {
                    for (const c of pending) remove.call(selected, c);
                }
            }
        }

        const selectionSource = bulkFunctionSource(originalSelection);
        const linearHost = selectionSource.includes('newSet(Project.selected_elements)');
        const stockScan = (linearHost || (selectionSource.includes('Project.selected_elements.includes(') &&
            selectionSource.includes('Project.elements.includes(Outliner.selected['))) &&
            selectionSource.includes('.preview_controller.updateSelection(') && selectionSource.includes('update_selection');
        const highlights = Canvas.updateCubeHighlights;
        const highlightSource = bulkFunctionSource(highlights);
        const stockHighlights = highlightSource.includes('Outliner.elements.forEach(') &&
            highlightSource.includes('.preview_controller.updateHighlight(');
        const modernOutline = stockCubeEdit(originalEditMethod(Cube.preview_controller.updateSelection),
            'updateSelection', 'update_selection', 1) === 'modern';
        stats.selectionScans = stats.selectionChanges = stats.clickQueries = stats.clickCandidates = stats.bulkReuses = 0;
        let depth = 0;

        // Scope membership and removal helpers to the stock selection call.
        // Ctrl+A, group selects, rectangle selection and duplicate share this
        // path, including native callbacks, UV face inheritance and history.
        function runSelection(run, allowedPush = safePush) {
            const current = !depth && arrays();
            if (!current) return run();
            const {selected, elements, mode} = current;
            const canMark = markStock && cube[name] === mark && base[name] === baseMark &&
                selected.safePush === allowedPush && selected.includes === includes &&
                !selected.__ob__?.dep?.subs?.some?.(w => w.sync) && UVEditor.getSelectedFaces === getFaces &&
                Object.getOwnPropertyDescriptor(UVEditor, 'selected_faces')?.get === facesGetter &&
                elements.every(c => c && Object.getPrototypeOf(c) === cube && c[name] === mark);
            let members, expectedLength = -1, elementCount = -1, busy = false;
            function markBulk() {
                if (busy || !active || Project !== project || selectionWorkspace() !== mode || project.selected_elements !== selected ||
                    !this || Object.getPrototypeOf(this) !== cube || selected.safePush !== allowedPush) {
                    members = null;
                    return mark.apply(this, arguments);
                }
                if (!members || expectedLength !== selected.length || elementCount !== elements.length) {
                    // Cube.duplicate appends its copy before marking it. A
                    // group can instead replace many slots without resizing.
                    if (members && selected.length === expectedLength + 1 && elements.length === elementCount + 1 &&
                        selected[expectedLength] === this) members.add(this);
                    else members = new Set(selected);
                    elementCount = elements.length;
                }
                busy = true;
                try {
                    const was = this.selected;
                    if (!members.has(this)) {
                        members.add(this);
                        selected.push(this);
                    }
                    expectedLength = selected.length;
                    this.selected = true;
                    TickUpdates.selection = true;
                    if (!was) {
                        const other = UVEditor.selected_faces.slice();
                        const own = UVEditor.getSelectedFaces(this, true);
                        if (other?.length && !own?.length) own.replace(name === 'markAsSelected' ?
                            other.filter(key => this.faces[key]) : other);
                    }
                    stats.bulkMark++;
                    return this;
                } finally {
                    busy = false;
                }
            }
            const markRun = () => canMark ? withBulkMethod(cube, name, markBulk, run) : run();
            const clearing = () => clearStock && window.unselectAllElements === clear ?
                withBulkMethod(window, 'unselectAllElements', bulkClear, markRun) : markRun();
            depth++;
            try { return synchronize(clearing); }
            finally { depth--; }
        }

        function wrap(object, key, tokens, mode) {
            const original = object?.[key];
            const own = Object.getOwnPropertyDescriptor(object || {}, key);
            const source = bulkFunctionSource(original);
            if (!source || !tokens.every(k => source.includes(k)) ||
                (own ? !own.writable : !Object.isExtensible(object))) return;
            function wrapped() {
                const run = () => original.apply(this, arguments);
                if (depth || !active || Project !== project || !selectionWorkspace()) return run();
                if (mode === 'workspace') {
                    // 5.x reconciles selection synchronously near the end of
                    // Mode.select(). Its initial context is the outgoing mode.
                    // Only accelerate the incoming mode's stock membership
                    // checks. Keep mode events, tool setup and callbacks native.
                    if (!cachedModes.has(this.id) || this !== Modes.options[this.id] ||
                        Project.selected_elements.length < bulkSelectionThreshold ||
                        Transformer.dragging || Undo.current_save) return run();
                    return synchronize(run, null, this.id);
                }
                if (mode === 'click') return synchronize(run, this);
                if (mode === 'element' && !(arguments[0]?.shiftKey || Pressing.overrides.shift)) {
                    // A single click only needs the fast clear of the previous
                    // selection. No scan of the whole model is needed here.
                    return clearStock && window.unselectAllElements === clear && arrays()?.selected.length >= bulkSelectionThreshold ?
                        withBulkMethod(window, 'unselectAllElements', bulkClear, run) : run();
                }
                return runSelection(run);
            }
            Object.defineProperty(object, key, own ? {...own, value: wrapped} :
                {value: wrapped, writable: true, configurable: true});
            cleanups.push(() => {
                if (object[key] !== wrapped) return;
                if (own) Object.defineProperty(object, key, own);
                else delete object[key];
            });
        }

        function synchronize(run, clicking, incoming) {
            const current = arrays();
            if (!current) return run();
            const {selected, elements} = current;
            const mode = incoming || current.mode;
            const reconcile = stockScan && window.updateSelection === originalSelection;
            function canPick(preview) {
                const tool = Toolbox.selected;
                return stockRay && preview?.raycast === raycast && mode !== 'animate' &&
                    preview.raycaster?.setFromCamera === rayFromCamera && preview.raycaster.intersectObjects === rayIntersections &&
                    stockSelectionTool(mode, tool) && (mode !== 'paint' || paintClicks.has(tool) && paintClicks.get(tool) === tool.onCanvasClick) &&
                    hoverSession && !hoverSession.failed && !Transformer.dragging && !Undo.current_save;
            }
            if (!reconcile && !canPick(clicking)) return run();
            if (selected.includes !== includes || elements.includes !== includes || elements.forEach !== each) return run();
            let pruned, index, phase = 0, lightCache, lights;
            function scan(callback) {
                if (this !== elements || phase === 2 || !active || Project !== project || selectionWorkspace() !== mode ||
                    (incoming && project.selected_elements !== selected) ||
                    project.elements !== elements) return each.apply(this, arguments);
                const source = bulkFunctionSource(callback);
                // 5.1 skips locked elements directly. Later versions also
                // check the active tool's click_locked_elements setting.
                if (phase === 0 && canPick(clicking) &&
                    (source.includes('click_locked_elements') || /\.locked===(?:true|!0)\|\|/.test(source)) &&
                    source.includes('.visibility') && source.includes('.vertex_points')) {
                    const preview = clicking;
                    clicking = null;
                    hoverSession.prepare();
                    if (hoverSession.compatible && hoverSession.elements === elements &&
                        hoverSession.index?.valid && !hoverSession.boundsStale) {
                        const candidates = hoverSession.index.query(preview.raycaster.ray);
                        stats.clickQueries++;
                        stats.clickCandidates = candidates.length;
                        return each.call(candidates, callback);
                    }
                }
                if (!reconcile || window.updateSelection !== originalSelection) return each.apply(this, arguments);
                if (phase === 0 && (source.includes('Project.selected_elements.includes(') ||
                    (linearHost && source.includes('.has(') && source.includes('.unselect()') &&
                        source.includes('.' + name + '(')))) {
                    const membership = new Set(selected);
                    if (project.selected_elements !== selected || project.elements !== elements) return each.apply(this, arguments);
                    let consistent = true;
                    for (const c of elements) {
                        if (!c || Object.getPrototypeOf(c) !== cube) return each.apply(this, arguments);
                        if (c.selected !== membership.has(c) || (c.locked && c.selected)) consistent = false;
                    }
                    phase = 1;
                    if (consistent) return;
                    // A changed flag (e.g. duplicate) must still run native
                    // reconciliation. Locked nodes can remove themselves.
                    if (linearHost || selected.some(c => c.locked)) return each.apply(this, arguments);
                    function containsSelected(item) {
                        if (this === selected && arguments.length === 1 && membership.size === selected.length) {
                            return membership.has(item);
                        }
                        return includes.apply(this, arguments);
                    }
                    return withBulkMethod(selected, 'includes', containsSelected, () => each.apply(this, arguments));
                }
                if (phase !== 1 || !source.includes('.preview_controller.updateSelection(') ||
                    project.elements !== elements || project.selected_elements !== selected) return each.apply(this, arguments);
                const cache = !incoming && selectionSyncGuards?.();
                if (cache && cache.records.size === elements.length) {
                    // The only listeners here belong to this cache. Collect
                    // the highlight delta in the same pass as the outlines.
                    stats.selectionScans++;
                    lightCache = cache;
                    lights = [];
                    const hideOutlines = mode === 'paint' && settings.outlines_in_paint_mode?.value === false;
                    for (const c of elements) {
                        const record = cache.records.get(c), mesh = record?.mesh, line = mesh?.outline;
                        if (!line || c.preview_controller !== Cube.preview_controller || c.mesh !== mesh ||
                            (line.material !== Canvas.outlineMaterial && line.material !== Canvas.outlineUnselectedMaterial)) {
                            callback(c);
                            lights.push(c);
                            continue;
                        }
                        const visible = !hideOutlines && c.selected;
                        const material = c.selected ? Canvas.outlineMaterial : Canvas.outlineUnselectedMaterial;
                        const changeMaterial = !hideOutlines && modernOutline && line.material !== material;
                        if (line.visible !== visible || changeMaterial) {
                            line.visible = visible;
                            if (changeMaterial) line.material = material;
                            if (mode !== 'edit') markSelection({element: c});
                        } else stats.skippedSelection++;
                        if (mode === 'edit' && (mesh.visible && c.selected) !== record.native) cache.selectionDirty.add(c);
                        const attr = mesh.geometry.attributes.highlight;
                        if (c.visibility && ((mode === 'edit' && c.selected) || hoverSession?.previous === c || attr?.array[0] ||
                            attr?.version !== record.highlight)) lights.push(c);
                    }
                } else each.apply(this, arguments);
                if (!linearHost && selected.length >= bulkSelectionThreshold) {
                    pruned = new Set(elements);
                    index = selected.length - 1;
                }
                phase = 2;
            }
            function contains(item) {
                if (pruned && this === elements && arguments.length === 1 && index >= 0 && selected[index] === item) {
                    index--;
                    return pruned.has(item);
                }
                pruned = null;
                return includes.apply(this, arguments);
            }
            function lit() {
                const cache = selectionSyncGuards?.();
                if (phase !== 2 || this !== Canvas || arguments.length || !cache ||
                    Project !== project || project.elements !== elements) return highlights.apply(this, arguments);
                const value = mode === 'edit' && Settings.get('highlight_cubes') ? 1 : 0;
                if (cache !== lightCache || !lights) return highlights.apply(this, arguments);
                stats.skippedHighlight += elements.length - lights.length;
                for (const c of lights) {
                    if (!c.visibility || !c.mesh?.geometry) continue;
                    const attr = c.mesh.geometry.attributes.highlight;
                    const target = c.selected ? value : 0;
                    const record = cache.records.get(c);
                    if (c.preview_controller !== Cube.preview_controller || !record || attr?.count !== VERTICES_PER_CUBE ||
                        !(attr.array instanceof Uint8Array) || attr.array.length !== VERTICES_PER_CUBE) {
                        c.preview_controller.updateHighlight?.(c, undefined, undefined);
                    } else if (attr.array[0] === target && record.highlight === attr.version && hoverSession?.previous !== c) {
                        stats.skippedHighlight++;
                    } else {
                        if (attr.array[0] !== target) {
                            attr.array.fill(target);
                            attr.needsUpdate = true;
                        }
                        markHighlight({element: c});
                    }
                }
            }
            const center = Transformer.updateSelection;
            function centerSelection() {
                const apply = () => center.apply(this, arguments);
                if (mode !== 'edit' || phase !== 2 || this !== Transformer || arguments.length || selected.length < bulkSelectionThreshold ||
                    !lightCache || selectionSyncGuards?.() !== lightCache || !String(center).includes('.center(')) return apply();
                return refreshBulkGizmo({tool: Toolbox.selected, cache: lightCache}, apply);
            }
            const uiRun = mode === 'edit' ? () => withBulkMethod(Transformer, 'updateSelection', centerSelection, run) : run;
            const highlightRun = () => stockHighlights && Canvas.updateCubeHighlights === highlights ?
                withBulkMethod(Canvas, 'updateCubeHighlights', lit, uiRun) : uiRun();
            try {
                return withBulkMethod(elements, 'forEach', scan, () => !reconcile ? run() : linearHost ? highlightRun() :
                    withBulkMethod(elements, 'includes', contains, highlightRun));
            } finally {
                if (phase) {
                    stats.bulkSync++;
                    if (incoming) stats.modeSelectionSync++;
                }
            }
        }

        function runBulkTick() {
            if (this !== TickUpdates || TickUpdates.Run !== runBulkTick || !TickUpdates.selection) return tick.apply(this, arguments);
            return synchronize(() => tick.apply(this, arguments));
        }
        if (stockScan && Object.getOwnPropertyDescriptor(TickUpdates, 'Run')?.writable) {
            TickUpdates.Run = runBulkTick;
            bulkSelectionSync = synchronize;
            cleanups.push(() => {
                if (TickUpdates.Run === runBulkTick) TickUpdates.Run = tick;
                if (bulkSelectionSync === synchronize) bulkSelectionSync = null;
            });
        }
        stats.modeSelectionSync = 0;
        if (stockScan && !linearHost && typeof Mode === 'function') {
            wrap(Mode.prototype, 'select', ['.unselect()', 'updateSelection()', 'select_mode'], 'workspace');
        }
        for (const id of ['select_all', 'unselect_all']) {
            const handler = SharedActions.actions?.[id]?.find(a => a.subject === 'outliner');
            wrap(handler, 'run', ['Undo.initSelection()', 'unselectAllElements()', 'Undo.finishSelection("Unselect all elements")']);
        }
        wrap(Group.prototype, 'select', ['unselectAllElements()', '.matchesSelection()', 'updateSelection()', '.' + name + '(']);
        wrap(Group.prototype, 'multiSelect', ['.multi_selected.safePush(this)', '.' + name + '(']);
        wrap(cube, 'select', ['unselectAllElements([this])', 'added_to_selection', '.' + name + '('], 'element');
        wrap(Preview.prototype, 'click', ['this.raycast(', 'canvas_select', 'updateSelection()'], 'click');
        if (typeof installAreaSelection === 'function') installAreaSelection(cleanups, stats, runSelection);
        if (typeof installDuplicateActions === 'function') installDuplicateActions(cleanups, stats, runSelection);
    }

// ---- bulk_undo.js ----
    const undoFaceProperties = [
        ['rotation', 'number', 'isNumber', 0],
        ['tint', 'number', 'isNumber', -1],
        ['cullface', 'enum', 'isEnum', ''],
        ['material_name', 'string', 'isString', ''],
        ['enabled', 'boolean', 'isBoolean', true]
    ];
    const undoCullFaces = ['', 'north', 'south', 'west', 'east', 'up', 'down'];

    function stockFaceUndoCopy(copy) {
        const body = /^getUndoCopy\(\)\{([\s\S]*)\}$/.exec(bulkFunctionSource(copy))?.[1].replace(/;$/, '');
        const match = /^(?:let|const)([\w$]+)=newthis\.constructor\(this\.direction,this\);/.exec(body || '');
        if (!match) return false;
        const [, v] = match;
        const deletes = ['cube', 'mesh', 'direction'].map(key => 'delete' + v + '.' + key);
        return body === match[0] + deletes.join(';') + ';return' + v ||
            body === match[0] + 'return' + deletes.join(',') + ',' + v;
    }

    function stockFaceConstructors() {
        const face = bulkFunctionSource(Face);
        const source = bulkFunctionSource(CubeFace);
        const head = /^class[\w$]*extends[\w$]+\{constructor\(([\w$]+),([\w$]+),([\w$]+)\)\{/.exec(source);
        const base = /constructor\(([\w$]+)\)\{(?:(?:([\w$]+)\(this,"texture"\);\2\(this,"element"\);\2\(this,"direction"\);\2\(this,"uv"\);))?for\(let([\w$]+)inthis\.constructor\.properties\)/.exec(face);
        if (!head || !base) return false;
        const property = 'this.constructor.properties[' + base[3] + '].reset(this)';
        const baseBody = face.slice(base.index + base[0].length);
        if (!baseBody.startsWith(property + '}') && !baseBody.startsWith('{' + property + ';}}')) return false;

        const [, direction, data, cube] = head;
        const fields = ['this.direction=' + direction + '||"north"', 'this.cube=' + cube, 'this.element=' + cube,
            'this.uv=[0,0,canvasGridSize(),canvasGridSize()]', 'this.rotation=0'];
        const body = source.slice(head[0].length);
        const call = 'this.extend(' + data + ')';
        const dev = ['super()', 'this.texture=false', ...fields, 'if(' + data + '){' + call + '}}'];
        return body.startsWith(['super()', 'this.texture=!1', ...fields, data + '&&' + call + '}'].join(',')) ||
            body.replace(/;/g, '').startsWith(dev.join(''));
    }

    function stockFaceExtension(proto, base) {
        const cube = editMethodSource(proto.extend, 'extend', 1);
        const face = editMethodSource(base.extend, 'extend', 1);
        if (!cube || !face || Object.hasOwn(proto, 'getUndoCopy')) return false;
        const [data] = cube.args;
        const uvCalls = Array.from({length: 4}, (_, i) => 'Merge.number(this.uv,' + data + '.uv,' + i + ')');
        const superCall = 'super.extend(' + data + ')';
        if (cube.body.replace(/;/g, '') !== superCall + 'if(' + data + '.uv){' + uvCalls.join('') + '}returnthis' &&
            cube.body !== 'return' + superCall + ',' + data + '.uv&&(' + uvCalls.join(',') + '),this') return false;

        const [arg] = face.args;
        const loop = /^for\(let([\w$]+)inthis\.constructor\.properties\)/.exec(face.body);
        if (!loop) return false;
        const merge = 'this.constructor.properties[' + loop[1] + '].merge(this,' + arg + ')';
        const texture = arg + '.texture';
        const isTexture = texture + 'instanceofTexture&&Texture.all.includes(' + texture + ')';
        const isString = 'typeof' + texture + '==="string"';
        const mergeTexture = 'Merge.string(this,' + arg + ',"texture")';
        return face.body.replace(/;/g, '') === loop[0] + '{' + merge + '}if(' + texture + '===null){this.texture=null}else' +
            'if(' + texture + '===false){this.texture=false}elseif(' + isTexture + '){this.texture=' + texture +
            '.uuid}elseif(' + isString + '){' + mergeTexture + '}returnthis' ||
            face.body === loop[0] + merge + ';return' + texture + '===null?this.texture=null:' + texture +
            '===!1?this.texture=!1:' + isTexture + '?this.texture=' + texture + '.uuid:typeof' + texture +
            '=="string"&&' + mergeTexture + ',this';
    }

    function stockUndoFaceProperties() {
        const registry = CubeFace.properties;
        if (!registry || Object.getPrototypeOf(registry) !== Object.prototype ||
            Reflect.ownKeys(registry).length !== undoFaceProperties.length) return false;
        const {merge, reset, getDefault} = Property.prototype;
        const source = bulkFunctionSource(merge);
        if (!['Condition(this.condition,', 'this.isString', 'this.isEnum', 'this.isNumber', 'this.isBoolean',
            'Merge.string(', 'Merge.number(', 'Merge.boolean('].every(part => source.includes(part)) ||
            !bulkFunctionSource(reset).includes('this.getDefault(') ||
            !bulkFunctionSource(getDefault).includes('this.default') ||
            !bulkFunctionSource(Merge.number).includes('parseFloat(') ||
            !bulkFunctionSource(Merge.string).includes('.toString()') ||
            !bulkFunctionSource(Merge.boolean).includes('instanceofFunction')) return false;

        for (const [name, type, flag, defaultValue] of undoFaceProperties) {
            const prop = registry[name];
            // Some builds share the rotation Property. Its merge and reset
            // behavior, not its original registration owner, defines the copy.
            if (!prop || Object.getPrototypeOf(prop) !== Property.prototype ||
                prop.name !== name || prop.type !== type || prop[flag] !== true ||
                prop.default !== defaultValue || prop.condition !== undefined || prop.merge_validation !== undefined ||
                prop.merge !== merge || prop.reset !== reset || prop.getDefault !== getDefault ||
                ['isString', 'isEnum', 'isMolang', 'isNumber', 'isBoolean', 'isArray', 'isVector',
                    'isObject', 'isInstance'].some(key => key !== flag && prop[key])) return false;
            if (type === 'enum' && (prop.enum_values?.length !== undoCullFaces.length ||
                !undoCullFaces.every((value, index) => prop.enum_values[index] === value) ||
                prop.enum_values.includes !== Array.prototype.includes)) return false;
        }
        return true;
    }

    function fastUndoFaceCopy(proto, copy, stats) {
        if (!stockFaceUndoCopy(copy) || !stockFaceConstructors() || !stockFaceExtension(proto, Face.prototype) ||
            !stockUndoFaceProperties()) return;
        const shape = ['texture', 'element', 'uv', 'rotation', 'tint', 'cullface', 'material_name', 'enabled'];
        const data = {texture: 'mcmo_probe', uv: [1.25, -0, 5, -6],
            rotation: 90, tint: 3, cullface: 'east', material_name: 'mcmo_probe', enabled: false};
        const sample = new CubeFace('north', data);
        const native = copy.call(sample);
        // Compare the actual host's class layout before using the literal
        // below. The current builds retain an own, undefined element field.
        const keys = Reflect.ownKeys(native);
        if (Object.getPrototypeOf(native) !== proto || keys.length !== shape.length ||
            shape.some((name, i) => {
                const property = Object.getOwnPropertyDescriptor(native, name);
                return keys[i] !== name || !property?.enumerable || !property.configurable || !property.writable ||
                    (name === 'uv' ? !Array.isArray(property.value) || property.value === data.uv ||
                        property.value.length !== data.uv.length ||
                        data.uv.some((value, j) => !Object.is(property.value[j], value)) :
                        !Object.is(property.value, data[name]));
            })) return;
        const liveKeys = Object.keys(sample);

        function copyFace() {
            if (Object.getPrototypeOf(this) !== proto || this.constructor !== CubeFace || arguments.length) {
                return copy.apply(this, arguments);
            }
            const keys = Object.keys(this);
            if (keys.length !== liveKeys.length) return copy.call(this);
            const observed = this.__ob__?.value === this;
            for (let i = 0; i < liveKeys.length; i++) {
                if (liveKeys[i] !== keys[i]) return copy.call(this);
                if (!observed && !Object.getOwnPropertyDescriptor(this, keys[i])?.writable) return copy.call(this);
            }
            const {texture, uv, rotation, tint, cullface, material_name, enabled} = this;
            if (!(texture === false || texture === null || typeof texture === 'string') ||
                !Array.isArray(uv) || uv.length !== 4 || !Number.isFinite(rotation) || !Number.isFinite(tint) ||
                !undoCullFaces.includes(cullface) || typeof material_name !== 'string' ||
                typeof enabled !== 'boolean') return copy.call(this);
            const a = uv[0], b = uv[1], c = uv[2], d = uv[3];
            if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) return copy.call(this);
            stats.bulkFaceCopies = (stats.bulkFaceCopies || 0) + 1;
            return {__proto__: proto, texture, element: undefined, uv: [a, b, c, d],
                rotation, tint, cullface, material_name, enabled};
        }
        return copyFace;
    }

    function withBulkUndoFaces(run, stats) {
        if (typeof CubeFace !== 'function' || typeof Face !== 'function' || typeof UndoSystem !== 'function' ||
            typeof Property !== 'function' || typeof Merge !== 'object') return run();
        const proto = CubeFace.prototype;
        const save = UndoSystem.save?.prototype;
        const read = save?.fromState;
        const copy = Face.prototype.getUndoCopy;
        if (Object.getPrototypeOf(proto) !== Face.prototype || Object.getPrototypeOf(CubeFace) !== Face ||
            proto.getUndoCopy !== copy || !bulkFunctionSource(read).includes('.getUndoCopy(')) return run();

        function readBulk(aspects) {
            const apply = () => read.apply(this, arguments);
            // init_edit and finish_edit run outside the override. Inspect the
            // live face schema when the host enters the actual snapshot.
            if (!(this instanceof UndoSystem.save) || !Array.isArray(aspects?.elements) ||
                aspects.elements.length < bulkThreshold || Face.prototype.getUndoCopy !== copy ||
                proto.getUndoCopy !== copy) return apply();
            const replacement = safe(() => fastUndoFaceCopy(proto, copy, stats));
            return replacement ? withBulkMethod(proto, 'getUndoCopy', replacement, apply) : apply();
        }
        return withBulkMethod(save, 'fromState', readBulk, run);
    }

// ---- area_selection.js ----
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

// ---- duplicate.js ----
    function stockDuplicateRun(run) {
        const source = bulkFunctionSource(run);
        if (!['Undo.initEdit(', 'outliner:', 'updateSelection()', 'Undo.finishEdit('].every(part => source.includes(part))) return;
        if (['"Duplicate group"', 'Group.multi_selected.empty()', '.duplicate()', '.multiSelect()']
            .every(part => source.includes(part))) return 'group';
        if (['"Duplicate elements"', '.selected.empty()', '.duplicate()', '.markAsSelected()']
            .every(part => source.includes(part))) return 'cube';
    }

    function installDuplicateActions(cleanups, stats, runSelection = run => run()) {
        if (typeof SharedActions === 'undefined' || typeof OutlinerNode === 'undefined' ||
            typeof OutlinerElement === 'undefined' || typeof Clipbench === 'undefined') return;
        const project = activeProject, cube = Cube.prototype, group = Group.prototype;
        const cubeInit = cube.init, cubeDuplicate = cube.duplicate, groupDuplicate = group.duplicate;
        const {safePush, indexOf} = Array.prototype;
        const {updatePositions, updateAllBones, updateView} = Canvas;
        const native = (fn, ...parts) => {
            const source = bulkFunctionSource(fn);
            return parts.every(part => source.includes(part));
        };
        const registration = native(cubeInit, 'super.init()') &&
            native(OutlinerElement.prototype.init, 'super.init()', 'Project.elements.safePush(this)', '.setup(this)') &&
            native(OutlinerNode.prototype.init, '.uuids[this.uuid]=this') &&
            native(safePush, 'this.includes(', 'this.push(');
        const indexed = native(indexOf, '[nativecode]') &&
            native(cubeDuplicate, '.sortInBefore(', 'Outliner.selected.indexOf(this)', 'Outliner.selected.push(', 'TickUpdates.selection');
        const grouped = native(groupDuplicate, 'getChildlessCopy(', '.duplicate().addTo(', 'Canvas.updatePositions()') &&
            native(updatePositions, 'updateNslideValues()', 'Outliner.selected.slice()', '.updateAllBones()', '.updateView(') &&
            native(updateAllBones, 'preview_controller.updateTransform(') &&
            native(updateView, '.preview_controller.updateVisibility(', 'dispatchEvent("update_view"');
        let busy = false, installed = true;
        stats.duplicateActions = stats.duplicateAdds = stats.duplicateLookups = stats.duplicateGroupRefreshes = 0;
        stats.duplicateSkippedRefreshes = 0;
        cleanups.push(() => { installed = false; });

        function current() {
            return installed && state.enabled && Project === project && activeProject === project &&
                Modes.edit && !Modes.paint && !Project.EditSession;
        }

        function usable() {
            if (busy || !current() || Undo.current_save || Transformer.dragging) return;
            const {elements, selected_elements: selected} = project;
            if (!Array.isArray(elements) || !Array.isArray(selected) || Outliner.selected !== selected ||
                Outliner.elements !== elements ||
                elements.some(c => !c || Object.getPrototypeOf(c) !== cube) ||
                selected.some(c => !c || Object.getPrototypeOf(c) !== cube) ||
                [elements, selected].some(a => a.__ob__?.dep?.subs?.some?.(watcher => watcher.sync))) return;
            return {elements, selected};
        }

        function stockCubeModelListeners() {
            const known = [markCubeDirty, markVisibility, removeCachedCube, markSelection, markHighlight];
            if (typeof markCubeUV === 'function') known.push(markCubeUV);
            if (typeof markGridDirty === 'function') known.push(markGridDirty);
            return Object.values(Cube.preview_controller.events || {}).every(list =>
                Array.isArray(list) && list.every(fn => known.includes(fn)));
        }

        // Cube.init normally scans the entire project before pushing a new
        // instance. A fresh UUID and this exact native init call establish
        // that this instance has yet to be registered.
        function register(elements, apply) {
            if (!registration || cube.init !== cubeInit || elements.safePush !== safePush) return apply();
            let adding;
            function init() {
                const previous = adding;
                if (current() && elements === project.elements && Object.getPrototypeOf(this) === cube &&
                    !Object.hasOwn(OutlinerNode.uuids, this.uuid)) adding = this;
                try { return cubeInit.apply(this, arguments); }
                finally { adding = previous; }
            }
            function add(item) {
                if (item !== adding || !adding || this !== elements || arguments.length !== 1 ||
                    !current() || project.elements !== elements || OutlinerNode.uuids[item.uuid] !== item) {
                    return safePush.apply(this, arguments);
                }
                adding = null;
                elements.push(item);
                stats.duplicateAdds++;
                return true;
            }
            return withBulkMethod(elements, 'safePush', add, () => withBulkMethod(cube, 'init', init, apply));
        }

        function selectionIndex(selected, apply) {
            if (!indexed || cube.duplicate !== cubeDuplicate || selected.indexOf !== indexOf || !stockCubeModelListeners() ||
                new Set(selected).size !== selected.length) return apply();
            let slots, length = -1, active;
            function find(item) {
                if (!active || item !== active.source || this !== selected || arguments.length !== 1 ||
                    !current() || selected !== project.selected_elements || selected.length !== length) {
                    return indexOf.apply(this, arguments);
                }
                const i = slots.get(item);
                if (i !== undefined && selected[i] !== item) {
                    slots = null;
                    return indexOf.apply(this, arguments);
                }
                stats.duplicateLookups++;
                return active.index = i ?? -1;
            }
            function duplicate() {
                if (active || !current() || selected !== project.selected_elements ||
                    Object.getPrototypeOf(this) !== cube) return cubeDuplicate.apply(this, arguments);
                if (!slots || selected.length !== length) {
                    slots = new Map();
                    for (let i = 0; i < selected.length; i++) {
                        if (!slots.has(selected[i])) slots.set(selected[i], i);
                    }
                    length = selected.length;
                }
                const entry = active = {source: this};
                let copy;
                try { copy = cubeDuplicate.apply(this, arguments); }
                finally { active = null; }
                const target = entry.index === -1 ? length : entry.index;
                if (!slots || target === undefined || selected[target] !== copy ||
                    selected.length !== length + Number(target === length)) slots = null;
                else {
                    if (target < length) slots.delete(this);
                    slots.set(copy, target);
                    length = selected.length;
                }
                return copy;
            }
            return withBulkMethod(selected, 'indexOf', find, () => withBulkMethod(cube, 'duplicate', duplicate, apply));
        }

        function batchGroups(elements, apply) {
            // Plugins that use the intermediate display updates keep their
            // original notifications. The cache and scheduler need only the
            // final native updates for the completed copy.
            if (!grouped || group.duplicate !== groupDuplicate || Canvas.updatePositions !== updatePositions ||
                Canvas.updateAllBones !== updateAllBones || Canvas.updateView !== updateView ||
                Project.getMultiFileRuleset?.() ||
                (Blockbench.events.update_view || []).some(fn => fn !== previewScheduler?.wake &&
                    !native(fn, 'element_aspects?.visibility', 'visibilityChanged(')) ||
                !stockCubeModelListeners() ||
                !Object.entries(Group.preview_controller.events || {}).every(([name, list]) => Array.isArray(list) &&
                    list.every(fn => name === 'update_transform' &&
                        native(fn, 'hoverSession?.invalidateBounds()', 'previewScheduler?.wake()')))) return apply();
            const groups = project.groups;
            if (!Array.isArray(groups) || Group.all !== groups ||
                groups.some(g => Object.getPrototypeOf(g) !== group || g.duplicate !== groupDuplicate) ||
                groups.__ob__?.dep?.subs?.some?.(watcher => watcher.sync)) return apply();
            let copying = false;
            function duplicate() {
                if (copying || !current() || project.elements !== elements || project.groups !== groups ||
                    Object.getPrototypeOf(this) !== group) return groupDuplicate.apply(this, arguments);
                let calls = 0;
                const firstGroup = groups.length, firstCube = elements.length;
                function defer() {
                    if (this !== Canvas || arguments.length || !current()) return updatePositions.apply(this, arguments);
                    calls++;
                }
                copying = true;
                let copy;
                try {
                    copy = withBulkMethod(Canvas, 'updatePositions', defer, () => groupDuplicate.apply(this, arguments));
                } finally {
                    copying = false;
                    if (calls && current()) {
                        if (!copy || project.groups !== groups || project.elements !== elements ||
                            groups[firstGroup] !== copy) {
                            updatePositions.call(Canvas);
                        } else {
                            // Place new bones in their final parents before
                            // updating their Cubes. Native init builds the
                            // meshes before the recursive copies are attached.
                            if (Format.bone_rig) updateAllBones.call(Canvas, groups.slice(firstGroup));
                            updateView.call(Canvas, {
                                elements: elements.slice(firstCube),
                                element_aspects: {transform: true, geometry: true}
                            });
                            TickUpdates.selection = true;
                            stats.duplicateGroupRefreshes++;
                            stats.duplicateSkippedRefreshes += calls - 1;
                        }
                    }
                }
                return copy;
            }
            return withBulkMethod(group, 'duplicate', duplicate, apply);
        }

        function markCopiedGroups({elements, selected}, apply) {
            if (selected.safePush !== safePush || !native(safePush, 'this.includes(', 'this.push(')) return apply();
            let members, count, length;
            // Group duplication replaces selected slots directly. The
            // member set must track the registrations of each new group as
            // well as changes to the selection array's length.
            function add(item) {
                if (this !== selected || arguments.length !== 1 || !current() ||
                    selected !== project.selected_elements || elements !== project.elements ||
                    Object.getPrototypeOf(item || {}) !== cube) return safePush.apply(this, arguments);
                if (!members || count !== elements.length || length !== selected.length) {
                    members = new Set(selected);
                    count = elements.length;
                    length = selected.length;
                }
                if (members.has(item)) return false;
                selected.push(item);
                members.add(item);
                length = selected.length;
                return true;
            }
            return withBulkMethod(selected, 'safePush', add, () => apply(add));
        }

        function run(data, kind, apply) {
            busy = true;
            try {
                const perform = () => register(data.elements, () => {
                    if (kind === 'paste') return apply();
                    return selectionIndex(data.selected, () => kind === 'group' ? batchGroups(data.elements, apply) : apply());
                });
                const select = push => runSelection(perform, push);
                const result = withBulkUndoFaces(() => kind === 'group' ? markCopiedGroups(data, select) : select(), stats);
                stats.duplicateActions++;
                return result;
            } finally {
                busy = false;
            }
        }

        for (const action of SharedActions.actions?.duplicate || []) {
            if (action.subject !== 'outliner' || !Object.getOwnPropertyDescriptor(action, 'run')?.writable) continue;
            const original = action.run, kind = stockDuplicateRun(original);
            if (!kind) continue;
            function duplicate() {
                const data = this === action && action.run === duplicate && usable();
                const apply = () => original.apply(this, arguments);
                if (!data || (kind === 'cube' ? data.selected.length : data.elements.length) < bulkSelectionThreshold) return apply();
                return run(data, kind, apply);
            }
            action.run = duplicate;
            cleanups.push(() => { if (action.run === duplicate) action.run = original; });
        }

        const paste = Clipbench.pasteOutliner;
        if (native(paste, 'Undo.initEdit(', 'Undo.finishEdit("Paste Elements"', 'Outliner.selected.length=0') &&
            Object.getOwnPropertyDescriptor(Clipbench, 'pasteOutliner')?.writable) {
            function pasteOutliner() {
                const data = this === Clipbench && Clipbench.pasteOutliner === pasteOutliner && usable();
                const apply = () => paste.apply(this, arguments);
                if (!data || (data.elements.length < bulkSelectionThreshold &&
                    !(Clipbench.elements?.length >= bulkSelectionThreshold) && !Clipbench.groups?.length)) return apply();
                return run(data, 'paste', apply);
            }
            Clipbench.pasteOutliner = pasteOutliner;
            cleanups.push(() => { if (Clipbench.pasteOutliner === pasteOutliner) Clipbench.pasteOutliner = paste; });
        }
    }

// ---- delete.js ----
    function stockDeleteRun(run) {
        // Match the 5.x action in both development and bundled builds.
        const source = bulkFunctionSource(run).replace(/[;,]/g, '').replace(/!0/g, 'true').replace(/!1/g, 'false');
        const start = /^run\(\)\{let([\w$]+)=[\w$]+\.selected\.slice\(\)(?:let)?([\w$]+)=Group\.all\.filter\(([\w$]+)=>\3\.selected\)(?:let)?([\w$]+)=\1\.slice\(\)(?:let)?([\w$]+)=\2\.slice\(\)(?:let|const)?([\w$]+)=([\w$]+)=>\{/.exec(source);
        if (!start) return false;
        const [, selected, selectedGroups, , elements, groups, visit, node] = start;
        const body = source.slice(start[0].length);
        const loop = /^if\(!?[\w$]+\.children\)(?:return)?for\(let([\w$]+)of[\w$]+\.children\)/.exec(body);
        if (!loop) return false;
        const child = loop[1];
        const forChildren = 'if(' + node + '.children)';
        const forChild = 'for(let' + child + 'of' + node + '.children)';
        const group = child + 'instanceofGroup';
        const addGroup = groups + '.safePush(' + child + ')';
        const addElement = elements + '.safePush(' + child + ')';
        const descend = visit + '(' + child + ')';
        const dev = 'if(!' + node + '.children)return' + forChild +
            '{if(' + group + '){' + addGroup + '}else{' + addElement + '}' + descend + '}}';
        const min = forChildren + forChild + group + '?' + addGroup + ':' + addElement + descend + '}';
        const tree = body.startsWith(min) ? min : body.startsWith(dev) ? dev : null;
        if (!tree) return false;
        const snapshot = selected + '.forEach(' + visit + ')' + selectedGroups + '.forEach(' + visit +
            ')Undo.initEdit({elements:' + elements + 'groups:' + groups + 'selection:trueoutliner:true})';
        const after = body.slice(tree.length);
        if (!after.startsWith(snapshot)) return false;
        const removeLoop = (text, array) => {
            const match = /^for\(let([\w$]+)\)/.exec(text);
            const suffix = 'of' + array;
            if (!match || !match[1].endsWith(suffix) || match[1].length === suffix.length) return '';
            const remove = match[1].slice(0, -suffix.length) + '.remove(false)';
            const action = text.startsWith(match[0] + '{') ? '{' + remove + '}' : remove;
            return text.startsWith(match[0] + action) ? match[0] + action : '';
        };
        const removals = after.slice(snapshot.length);
        const first = removeLoop(removals, selected);
        const second = removeLoop(removals.slice(first.length), selectedGroups);
        return !!first && !!second &&
            removals.slice(first.length + second.length) === elements + '.empty()' + groups +
            '.empty()TickUpdates.selection=trueUndo.finishEdit("Delete outliner selection")}';
    }

    function installDeleteActions(cleanups, stats) {
        if (typeof SharedActions === 'undefined' || typeof OutlinerElement === 'undefined' ||
            typeof OutlinerNode === 'undefined' || typeof Group === 'undefined') return;
        const project = activeProject;
        const node = OutlinerNode.prototype, element = OutlinerElement.prototype;
        const cube = Cube.prototype, group = Group.prototype, object = THREE.Object3D.prototype;
        const {remove, safePush, indexOf, splice} = Array.prototype;
        const {removeFromParent, getParentArray} = node;
        const cubeRemove = cube.remove, cubeUnselect = cube.unselect, groupRemove = group.remove, groupUnselect = group.unselect;
        const cubeController = Cube.preview_controller, groupController = Group.preview_controller;
        const controllerRemove = cubeController.remove, dispatch = cubeController.dispatchEvent;
        const sceneRemove = object.remove, geometryDispose = THREE.BufferGeometry.prototype.dispose;
        const init = Undo.initEdit, finish = Undo.finishEdit;
        const sourceHas = (fn, ...keys) => {
            const source = bulkFunctionSource(fn);
            return keys.every(key => source.includes(key));
        };
        if (cubeRemove !== element.remove || cubeUnselect !== element.unselect || groupController.remove !== controllerRemove ||
            typeof indexOf !== 'function' || !sourceHas(indexOf, '[nativecode]') || !sourceHas(splice, '[nativecode]') ||
            !sourceHas(remove, 'this.indexOf(', 'this.splice(') || !sourceHas(safePush, 'this.includes(', 'this.push(') ||
            !sourceHas(cubeRemove, 'super.remove()', 'this.unselect()', 'Project.elements.remove(this)') ||
            !sourceHas(cubeUnselect, 'Project.selected_elements.remove(this)', 'UVEditor.selected_element_faces[this.uuid]') ||
            !sourceHas(groupRemove, 'super.remove()', 'this.unselect()', 'this.children.length-1', 'Project.groups.remove(this)') ||
            !sourceHas(groupUnselect, '.multi_selected.remove(this)', 'this.selected=') ||
            !sourceHas(node.remove, 'this.preview_controller.remove(this)', 'this.removeFromParent()') ||
            !sourceHas(removeFromParent, 'this.getParentArray()?.remove(this)') ||
            !sourceHas(getParentArray, 'this.parent==="root"', 'Outliner.root', 'this.parent.children') ||
            !sourceHas(sceneRemove, '.children.indexOf(', '.children.splice(', '.dispatchEvent(') ||
            !sourceHas(geometryDispose, '.dispatchEvent({type:"dispose"') ||
            !sourceHas(controllerRemove, '.geometry.dispose()', 'deleteProject.nodes_3d[', '.dispatchEvent("remove"') ||
            !sourceHas(dispatch, 'this.events[') || !sourceHas(init, 'this.current_save', '"init_edit"') ||
            !sourceHas(finish, '"finished_edit"')) return;
        const nodeRemove = node.remove;
        const dispatcher = THREE.EventDispatcher.prototype.dispatchEvent;
        const disposerChecks = new WeakMap();
        let busy = false;
        stats.deleteActions = stats.deleteCubes = stats.deleteGroups = stats.deleteCompactions = 0;
        stats.deleteDeferredRemovals = stats.deleteTailRemovals = 0;

        function current() {
            return state.enabled && Project === project && activeProject === project && (Modes.edit || Modes.paint) &&
                !Project.EditSession && !Transformer.dragging && !BarItems.mirror_modeling?.value && !Animator.open &&
                !(typeof Painter !== 'undefined' && Painter.painting) &&
                !(typeof Vue !== 'undefined' && Vue.config?.async === false);
        }

        function stockMethods() {
            return node.remove === nodeRemove && node.removeFromParent === removeFromParent && node.getParentArray === getParentArray &&
                cube.remove === cubeRemove && cube.unselect === cubeUnselect &&
                group.remove === groupRemove && group.unselect === groupUnselect &&
                Cube.preview_controller === cubeController && Group.preview_controller === groupController &&
                cubeController.remove === controllerRemove && groupController.remove === controllerRemove &&
                cubeController.dispatchEvent === dispatch && groupController.dispatchEvent === dispatch &&
                Undo.initEdit === init && Undo.finishEdit === finish && Array.prototype.remove === remove &&
                Array.prototype.safePush === safePush && Array.prototype.indexOf === indexOf && Array.prototype.splice === splice;
        }

        function collect(list, selectedGroups) {
            const cubes = list.slice(), groups = selectedGroups.slice();
            const cubeSet = new Set(cubes), groupSet = new Set(groups), visited = new Set();
            if (cubeSet.size !== cubes.length || groupSet.size !== groups.length ||
                cubes.some(c => !c || Object.getPrototypeOf(c) !== cube || c.children)) return;
            function walk(parent) {
                if (!parent || Object.getPrototypeOf(parent) !== group || !Array.isArray(parent.children)) return false;
                if (visited.has(parent)) return true;
                visited.add(parent);
                for (const child of parent.children) {
                    if (!child || child.parent !== parent) return false;
                    const type = Object.getPrototypeOf(child);
                    if (type === group) {
                        if (!groupSet.has(child)) {
                            groupSet.add(child);
                            groups.push(child);
                        }
                        if (!walk(child)) return false;
                    } else if (type !== cube || child.children) return false;
                    else if (!cubeSet.has(child)) {
                        cubeSet.add(child);
                        cubes.push(child);
                    }
                }
                return true;
            }
            return groups.every(walk) ? {cubes, groups, cubeSet, groupSet} : null;
        }

        function ordinaryNode(item) {
            const isCube = Object.getPrototypeOf(item) === cube, mesh = item.mesh;
            if (item.remove !== (isCube ? cubeRemove : groupRemove) ||
                item.unselect !== (isCube ? cubeUnselect : groupUnselect) ||
                item.getParentArray !== getParentArray || item.removeFromParent !== removeFromParent ||
                item.preview_controller !== (isCube ? cubeController : groupController) ||
                OutlinerNode.uuids[item.uuid] !== item || Object.hasOwn(item, 'mesh') ||
                !mesh || mesh.dispatchEvent !== dispatcher || mesh._listeners?.removed?.length ||
                (mesh.parent && mesh.parent.remove !== sceneRemove)) return false;
            for (const geometry of [mesh.geometry, mesh.outline?.geometry]) {
                if (!geometry) continue;
                if (geometry.dispose !== geometryDispose || geometry.dispatchEvent !== dispatcher) return false;
                for (const listener of geometry._listeners?.dispose || []) {
                    if (!disposerChecks.has(listener)) disposerChecks.set(listener,
                        sourceHas(listener, '.removeEventListener("dispose"', '.releaseStatesOfGeometry(', '.memory.geometries--'));
                    if (!disposerChecks.get(listener)) return false;
                }
            }
            return true;
        }

        function hasAnimators(plan) {
            if (!Animator.animations.length) return false;
            const ids = new Set();
            for (const cube of plan.cubes) ids.add(cube.uuid);
            for (const group of plan.groups) ids.add(group.uuid);
            return Animator.animations.some(animation => Object.keys(animation.animators || {}).some(id => ids.has(id)));
        }

        function syncObserver(value) {
            return value?.__ob__?.dep?.subs?.some?.(watcher => watcher?.sync || watcher?.onTrigger);
        }

        // Vue 2 stores watchers of cube.selected on the property's own Dep.
        // A synchronous watcher would otherwise see a stale selected array
        // between unselect() and the final compaction. Inspect the getter's
        // dependencies without subscribing or leaving a watcher installed.
        function selectionObserved(item) {
            if (syncObserver(item)) return true;
            const property = Object.getOwnPropertyDescriptor(item, 'selected');
            if (property?.writable) return false;
            const Dep = item.__ob__?.dep?.constructor;
            if (!property?.get || !Dep || !Object.getOwnPropertyDescriptor(Dep, 'target')?.writable || Dep.target ||
                !String(property.get).includes('.depend(')) return true;
            const target = Dep.target;
            let checked = false, sync = false;
            try {
                Dep.target = {addDep(dep) {
                    checked = true;
                    if (!Array.isArray(dep.subs) || dep.subs.some(w => w?.sync || w?.onTrigger)) sync = true;
                }};
                property.get.call(item);
                return !checked || sync;
            } catch {
                return true;
            } finally {
                Dep.target = target;
            }
        }

        function deletionLists(plan) {
            const {elements, selected_elements, groups, selected_groups} = project;
            const candidates = new Map();
            for (const array of [elements, selected_elements, groups, selected_groups]) candidates.set(array, false);
            if (syncObserver(TickUpdates) || syncObserver(UVEditor.selected_element_faces)) return;
            for (const item of plan.cubes) {
                if (selectionObserved(item)) return;
                // A stock Group.remove walks its live children backwards.
                // It must see the children left by the initial Cube loop.
                candidates.set(item.getParentArray(), plan.groupSet.has(item.parent));
            }
            for (const item of plan.groups) {
                if (selectionObserved(item)) return;
                candidates.set(item.getParentArray(), plan.groupSet.has(item.parent));
            }
            for (const array of candidates.keys()) if (syncObserver(array)) return;
            return candidates;
        }

        function deferLists(plan, candidates, run) {
            const buckets = new Map();
            const altered = [];
            let enabled = true;
            function defer(item) {
                const bucket = buckets.get(this);
                if (enabled && bucket && arguments.length === 1 &&
                    (plan.cubeSet.has(item) || plan.groupSet.has(item))) {
                    if (bucket.active) {
                        bucket.pending.add(item);
                        return;
                    }
                    // Unique child entries are often removed from the end
                    // during native recursive group deletion.
                    if (this[this.length - 1] === item) {
                        this.splice(this.length - 1, 1);
                        stats.deleteTailRemovals++;
                        return;
                    }
                }
                if (enabled && bucket?.active) {
                    enabled = false;
                    for (const entry of altered) flush(entry);
                }
                return remove.apply(this, arguments);
            }
            function flush(bucket) {
                const {array, pending} = bucket;
                if (!pending.size) return;
                let keep = 0;
                const length = array.length;
                for (let from = 0; from < length; from++) {
                    const item = array[from];
                    if (!pending.has(item)) {
                        if (keep !== from) array[keep] = item;
                        keep++;
                    }
                }
                pending.clear();
                if (keep < length) {
                    // Keep the observed array. Its splice notifies Vue once.
                    array.splice(keep);
                    stats.deleteCompactions++;
                    stats.deleteDeferredRemovals += length - keep;
                }
            }
            function afterCubes() {
                for (const bucket of buckets.values()) {
                    if (!bucket.cubesOnly) continue;
                    bucket.active = false;
                    flush(bucket);
                }
            }
            try {
                for (const [array, cubesOnly] of candidates) {
                    if (!Array.isArray(array) || array.length < 16 || array.remove !== remove ||
                        array.indexOf !== indexOf || Object.hasOwn(array, 'remove') || !Object.isExtensible(array) ||
                        !Object.getOwnPropertyDescriptor(array, 'length').writable ||
                        (array.splice !== splice && !(array.__ob__?.value === array && sourceHas(array.splice, '.dep.notify('))) ||
                        new Set(array).size !== array.length) continue;
                    const bucket = {array, cubesOnly, pending: new Set(), active: true};
                    Object.defineProperty(array, 'remove', {value: defer, writable: true, configurable: true});
                    altered.push(bucket);
                    buckets.set(array, bucket);
                }
                return run(afterCubes);
            } finally {
                enabled = false;
                for (const {array} of altered) if (array.remove === defer) delete array.remove;
                for (const bucket of altered) flush(bucket);
            }
        }

        for (const action of SharedActions.actions?.delete || []) {
            const original = action.run;
            if (action.subject !== 'outliner' || !stockDeleteRun(original) ||
                !Object.getOwnPropertyDescriptor(action, 'run')?.writable) continue;
            function deleteSelection() {
                const native = () => original.apply(this, arguments);
                const {elements, selected_elements, groups, selected_groups} = project;
                if (this !== action || action.run !== deleteSelection || busy || !current() || Undo.current_save ||
                    !stockMethods() || Outliner.elements !== elements || Outliner.selected !== selected_elements ||
                    Group.all !== groups || Group.multi_selected !== selected_groups ||
                    (selected_elements.length < bulkSelectionThreshold && !selected_groups.length) ||
                    (cubeController.events?.remove || []).some(fn => fn !== removeCachedCube) ||
                    groupController.events?.remove?.length) return native();
                const list = selected_elements.slice(), selectedGroups = groups.filter(g => g.selected);
                const plan = collect(list, selectedGroups);
                if (!plan || plan.cubes.length + plan.groups.length < bulkSelectionThreshold ||
                    hasAnimators(plan) ||
                    !plan.cubes.every(ordinaryNode) || !plan.groups.every(ordinaryNode) || !deletionLists(plan)) return native();
                const removeNodes = (afterCubes = () => {}) => {
                    for (const item of list) item.remove(false);
                    afterCubes();
                    for (const item of selectedGroups) item.remove(false);
                };
                const cubeCount = elements.length, groupCount = groups.length;
                busy = true;
                try {
                    const aspects = {elements: plan.cubes, groups: plan.groups, selection: true, outliner: true};
                    const save = withBulkUndoFaces(() => Undo.initEdit(aspects), stats);
                    // init_edit listeners run against the untouched model and
                    // can modify the planned removal. Only batch the live plan.
                    const live = current() && stockMethods() && save === Undo.current_save &&
                        project.elements === elements && project.selected_elements === selected_elements &&
                        project.groups === groups && project.selected_groups === selected_groups &&
                        (cubeController.events?.remove || []).every(fn => fn === removeCachedCube) &&
                        !groupController.events?.remove?.length && collect(list, selectedGroups);
                    const lists = live && live.cubes.every(ordinaryNode) && live.groups.every(ordinaryNode) &&
                        !hasAnimators(live) && deletionLists(live);
                    if (lists) {
                        deferLists(live, lists, removeNodes);
                        stats.deleteActions++;
                        stats.deleteCubes += cubeCount - elements.length;
                        stats.deleteGroups += groupCount - groups.length;
                    } else removeNodes();
                    plan.cubes.empty();
                    plan.groups.empty();
                    TickUpdates.selection = true;
                    Undo.finishEdit('Delete outliner selection');
                } finally {
                    busy = false;
                }
            }
            action.run = deleteSelection;
            cleanups.push(() => { if (action.run === deleteSelection) action.run = original; });
        }
    }

// ---- bulk_commit.js ----
    // Controller events and explicit invalidations remain in the normal dirty
    // sets, both for GPU commits and synchronous numeric transformations.
    const bulkGroupEdits = new WeakMap();

    function localCubeShape(cube, lo, hi) {
        // Match the host's inflate/stretch and Float32 rounding, including the
        // 0.001 face it gives a zero-thickness axis. A very large translation
        // can change the local coordinates through cancellation.
        for (let i = 0; i < 3; i++) {
            const half = (cube.to[i] - cube.from[i]) / 2;
            const mid = cube.from[i] + half;
            const extent = (half + cube.inflate) * cube.stretch[i];
            lo[i] = mid - extent - cube.origin[i];
            hi[i] = mid + extent - cube.origin[i];
            if (hi[i] === lo[i]) hi[i] += 0.001;
        }
    }

    function sameCubeShape(cube, mesh, lo, hi) {
        localCubeShape(cube, lo, hi);
        const p = mesh.geometry.attributes.position.array;
        return p[0] === Math.fround(hi[0]) && p[1] === Math.fround(hi[1]) && p[2] === Math.fround(hi[2]) &&
            p[12] === Math.fround(lo[0]) && p[7] === Math.fround(lo[1]) && p[5] === Math.fround(lo[2]);
    }

    function stockBulkGeometry(controller) {
        const source = bulkFunctionSource(controller.updateGeometry);
        const grid = controller.updatePixelGrid;
        const vertices = source.match(/\[([\w$]+)\[2\],\1\[3\],\1\[6\],\1\[7\],/);
        return vertices && source.includes('[' + bulkEdgePoints.map(i => vertices[1] + '[' + i + ']').join(',') + ']') &&
            ['.setShape(', '.computeBoundingBox()', '.computeBoundingSphere()', '.outline.geometry.setFromPoints(',
                'this.updatePixelGrid(', 'this.dispatchEvent("update_geometry"'].every(k => source.includes(k)) &&
            bulkFunctionSource(pixelGridSources.get(grid) || grid).includes('settings.pixel_grid.value') &&
            settings.pixel_grid?.value === false;
    }

    function reuseBulkOutlines(s, save, controller, apply, stats) {
        if (!stockBulkGeometry(controller) || s.cache.bulk !== s.bulk || s.cache.rebuild) return apply();
        const geometry = controller.updateGeometry;
        const lo = [0,0,0], hi = [0,0,0];
        // Keep native sizing, UV offsets and geometry notifications. Reuse
        // the line buffer instead of constructing 8 typed arrays and 16 vectors.
        function updateGeometry(cube) {
            const mesh = cube.mesh, g = mesh?.geometry, attr = mesh?.outline?.geometry?.attributes.position;
            const e = s.bulk.lookup.get(cube);
            const editing = s.command ? Undo.current_save?.elements?.[cube.uuid] : Undo.current_save === save;
            if (this !== controller || !editing || !e || mesh !== e.mesh ||
                e.record.geometry !== g || !cube.stretch || mesh.grid_box?.parent === mesh || settings.pixel_grid.value ||
                g.setShape !== THREE.BufferGeometry.prototype.setShape || g.attributes.position?.count !== 24 ||
                !attr || attr !== e.lineAttr || attr.itemSize !== 3 || attr.count !== bulkEdgePoints.length ||
                !(attr.array instanceof Float32Array) || attr.isInterleavedBufferAttribute) {
                return geometry.apply(this, arguments);
            }
            localCubeShape(cube, lo, hi);
            g.setShape(lo, hi);
            g.computeBoundingBox();
            g.computeBoundingSphere();
            const points = g.attributes.position.array, line = attr.array;
            for (let i = 0; i < bulkEdgePoints.length; i++) {
                const n = 3 * bulkEdgePoints[i], j = 3 * i;
                line[j] = points[n];
                line[j+1] = points[n+1];
                line[j+2] = points[n+2];
            }
            attr.needsUpdate = true;
            stats.reusedOutlines++;
            this.dispatchEvent('update_geometry', {element: cube});
        }
        return withBulkMethod(controller, 'updateGeometry', updateGeometry, apply);
    }

    // Use native slider math for typed expressions, ordinary changes and
    // the final commit of a deferred size drag. Recognize only our own
    // outer drag wrappers when checking whether a handler is still stock.
    function installTransformActions(cleanups, stats, editCache) {
        const controller = Cube.preview_controller;
        const delegates = new WeakMap();
        const geometry = controller.updateGeometry, pixelGrid = controller.updatePixelGrid;
        const project = activeProject;
        stats.liveTransforms = 0;
        let busy = false;
        function wrap(item, key) {
            const original = item[key];
            if (!Object.getOwnPropertyDescriptor(item, key)?.writable) return;
            function run() {
                const apply = () => original.apply(this, arguments);
                if (busy || (item[key] !== run && delegates.get(item[key]) !== run) ||
                    BarItems[item.id] !== item || Project !== project ||
                    !state.enabled || !state.settings.bulk_transform || !Modes.edit || Project.EditSession ||
                    Transformer.dragging || BarItems.mirror_modeling?.value || Project.selected_elements.length < bulkSelectionThreshold) {
                    return apply();
                }
                const cache = editCache();
                if (!cache || cache.modeSelection || !Project.selected_elements.every(c => c.selected &&
                    !c.locked && cache.records.get(c)?.mesh === c.mesh && c.preview_controller === controller)) return apply();
                busy = true;
                try {
                    if (key === 'onBefore' || key === 'onAfter') return withBulkUndoFaces(apply, stats);
                    const command = key === 'onClick';
                    const execute = command ? () => withBulkUndoFaces(apply, stats) : apply;
                    const bulk = cache.bulk, save = Undo.current_save;
                    const listeners = controller.events?.update_geometry;
                    if (!bulk || !cache.bulkActive || bulk.invalid || (command ? !!save : !save?.elements) ||
                        controller.updateGeometry !== geometry || controller.updatePixelGrid !== pixelGrid ||
                        listeners?.length !== 1 || listeners[0] !== markCubeDirty ||
                        item.events?.changed?.length) return execute();
                    if (!command) stats.liveTransforms++;
                    return reuseBulkOutlines({cache, bulk, command}, save, controller, execute, stats);
                } finally {
                    busy = false;
                }
            }
            item[key] = run;
            cleanups.push(() => { if (item[key] === run) item[key] = original; });
        }
        for (const [id, item] of Object.entries(BarItems)) {
            if (item?.id !== id) continue;
            if (/^slider_(?:inflate|(?:pos|size|stretch|rotation|origin)_[xyz])$/.test(id) &&
                bulkFunctionSource(item.onBefore).includes('Undo.initEdit(') &&
                bulkFunctionSource(item.onAfter).includes('Undo.finishEdit(') &&
                bulkFunctionSource(item.change).includes('.dispatchEvent("changed"')) {
                for (const key of ['onBefore', 'change', 'onAfter']) wrap(item, key);
            } else if (/^(?:rotate_[xyz]_c?cw|flip_(?:in_place_)?[xyz]|center_(?:[xyz]|lateral))$/.test(id)) {
                // Bundled builds shorten the module-local command names.
                const source = bulkFunctionSource(item.onClick);
                const axis = 'xyz'.indexOf(id.split('_')[1]);
                const steps = id.endsWith('_ccw') ? 3 : 1;
                const turn = /^click\(\)\{[\w$]+\(([012]),([13])\);?\}$/.exec(source);
                const flip = /^click\(\)\{[\w$]+\(([012])\);?\}$/.exec(source);
                if ((id.startsWith('rotate_') && turn && +turn[1] === axis && +turn[2] === steps) ||
                    (id.startsWith('flip_') && flip && +flip[1] === 'xyz'.indexOf(id.at(-1))) ||
                    (id.startsWith('center_') && source.includes('Undo.initEdit(') &&
                        source.includes('Undo.finishEdit("Center selection'))) wrap(item, 'onClick');
            }
        }
        return delegates;
    }

    function moveWholeRig(s, save, controller, apply, stats) {
        const transform = controller.updateTransform, geometry = controller.updateGeometry;
        const {cache, bulk} = s;
        const elements = save.aspects?.elements;
        if (cache.bulk !== bulk || cache.rebuild || !elements || elements.length !== s.before.length ||
            !Format.bone_rig || !s.groups.length || !save.elements || !bulk.grouped ||
            !stockBulkGeometry(controller) || !String(transform).includes('updateTransform.call(') ||
            elements.some((cube, i) => cube !== s.before[i] || !save.elements[cube.uuid])) return apply();

        // The native move updates group and Cube origins together. Most child
        // meshes keep their exact old local transform and geometry. Let the
        // host update the bones, including their children's world matrices.
        const lo = [0,0,0], hi = [0,0,0];
        let reused = 0, visited = 0, last;
        function updateTransform(cube) {
            last = null;
            const e = bulk.lookup.get(cube);
            if (e && this === controller && Undo.current_save === save && cube.parent instanceof Group &&
                cube.parent.selected && cube.parent.mesh === e.mesh.parent && cube.mesh === e.mesh &&
                !cache.dirty.has(cube) && e.record.geometry === e.mesh.geometry && cube.stretch &&
                !cube.rescale && !e.mesh.grid_box && cube.parent.getTypeBehavior('use_absolute_position') &&
                cube.preview_controller === controller && e.record.matrix.equals(e.mesh.matrix)) {
                const {position, rotation, scale} = e.mesh;
                const origin = cube.origin, parent = cube.parent.origin;
                if (scale.x === 1 && scale.y === 1 && scale.z === 1 && rotation.order === Format.euler_order &&
                    position.x === origin[0] - parent[0] && position.y === origin[1] - parent[1] &&
                    position.z === origin[2] - parent[2] &&
                    rotation.x === Math.degToRad(cube.rotation[0]) && rotation.y === Math.degToRad(cube.rotation[1]) &&
                    rotation.z === Math.degToRad(cube.rotation[2]) && sameCubeShape(cube, e.mesh, lo, hi)) {
                    last = cube;
                    return;
                }
            }
            return transform.apply(this, arguments);
        }
        function updateGeometry(cube) {
            if (cube === s.before[visited] && this === controller) visited++;
            if (cube === last && this === controller) {
                last = null;
                reused++;
                return;
            }
            return geometry.apply(this, arguments);
        }
        const result = withBulkMethod(controller, 'updateTransform', updateTransform, () =>
            withBulkMethod(controller, 'updateGeometry', updateGeometry, apply));
        if (reused && visited === s.before.length) {
            // The remaining Cubes, if any, went through their controllers.
            // Retain their notifications instead of dirtying all slots again.
            bulkGroupEdits.set(save.aspects, {elements, before: s.before});
            stats.bulkGroupMoves++;
            stats.reusedShapes += reused;
        }
        return result;
    }

    // finishEdit may run plugin callbacks before the stock final updateSelection.
    // Verify the selection again there, not just at the beginning of mouseup.
    function canRefreshBulk(s, save, guards) {
        if (!Project || Project !== s.cache.project || !state.enabled || Undo.current_save ||
            Undo.history[Undo.index - 1]?.before !== save || s.cache.bulk !== s.bulk ||
            s.cache.rebuild || s.cache.removed.size || s.cache.root !== Project.model_3d ||
            s.tool !== Toolbox.selected || !Modes.edit || Modes.paint || s.bulk.invalid ||
            s.selected !== Project.selected_elements || s.before.length !== s.selected.length ||
            Project.elements.length !== s.before.length || s.groups.length !== Group.multi_selected.length ||
            settings.constant_outlines?.value || !guards() ||
            s.groups.some((g, i) => g !== Group.multi_selected[i] || g.locked || !g.selected)) return false;
        const highlight = Settings.get('highlight_cubes') ? 1 : 0;
        for (let i = 0; i < s.before.length; i++) {
            const c = s.before[i], entry = s.bulk.lookup.get(c);
            if (!entry || c !== s.selected[i] || !c.selected || c.locked || OutlinerNode.uuids[c.uuid] !== c ||
                !s.bulk.lookup.has(Project.elements[i]) || c.preview_controller !== Cube.preview_controller ||
                !entry.mesh.visible || entry.mesh.material !== entry.source || entry.mesh.geometry !== entry.record.geometry ||
                c.mesh !== entry.mesh || !entry.mesh.outline?.visible || entry.mesh.outline.material !== Canvas.outlineMaterial ||
                entry.mesh.geometry.attributes.highlight?.array[0] !== highlight) return false;
        }
        return true;
    }

    function refreshBulkGizmo(s, run = () => Transformer.updateSelection()) {
        const original = Cube.prototype.getWorldCenter;
        const source = bulkFunctionSource(original);
        if (s.tool === BarItems.rotate_tool || !source.startsWith('getWorldCenter(){') ||
            !['.getWorldQuaternion(', '.applyQuaternion(', 'THREE.fastWorldPosition(', 'this.size(0)',
                'this.size(1)', 'this.size(2)'].every(k => source.includes(k))) return run();
        // Stock getWorldCenter updates the complete ancestor chain twice per
        // Cube. Each parent only needs one world update during this scan.
        const parents = new Set();
        const rotation = new THREE.Quaternion(), offset = new THREE.Vector3(), scale = new THREE.Vector3();
        const proto = THREE.Object3D.prototype;
        function center() {
            const mesh = this.mesh;
            if (arguments.length || s.cache.records.get(this)?.mesh !== mesh || !mesh?.parent ||
                mesh.getWorldQuaternion !== proto.getWorldQuaternion || mesh.localToWorld !== proto.localToWorld ||
                mesh.updateWorldMatrix !== proto.updateWorldMatrix || mesh.parent.updateWorldMatrix !== proto.updateWorldMatrix) {
                return original.apply(this, arguments);
            }
            const pos = new THREE.Vector3(this.from[0] + this.size(0)/2, this.from[1] + this.size(1)/2,
                this.from[2] + this.size(2)/2);
            pos.sub(offset.fromArray(this.origin)).multiply(mesh.scale);
            mesh.updateWorldMatrix(!parents.has(mesh.parent), false);
            parents.add(mesh.parent);
            mesh.matrixWorld.decompose(offset, rotation, scale);
            return pos.applyQuaternion(rotation).add(offset);
        }
        return withBulkMethod(Cube.prototype, 'getWorldCenter', center, run);
    }

    function finishBulkEdit(s, save, selection, guards, finishEdit, stats) {
        if (window.updateSelection !== selection) return finishEdit();
        function refresh() {
            if (arguments.length || Undo.current_save || window.updateSelection !== refresh) {
                return selection.apply(this, arguments);
            }
            // Restore the public API before notifying the UI or other plugins.
            window.updateSelection = selection;
            if (!canRefreshBulk(s, save, guards)) return selection.apply(this, arguments);
            stats.bulkRefreshes++;
            delete TickUpdates.selection;
            // An unchanged selection already has the correct face membership,
            // highlights and status counters. UV data can still change.
            if ((s.tool === BarItems.resize_tool ||
                (s.tool === BarItems.move_tool && s.before.some(c => !c.box_uv && c.autouv === 2))) &&
                Condition(Panels.uv.condition)) UVEditor.loadData();
            updateNslideValues();
            Format.cube_size_limiter?.updateBoxMarker?.();
            Canvas.updatePivotMarker();
            refreshBulkGizmo(s);
            for (const preview of Preview.all) preview.updateAnnotations?.();
            BARS.updateConditions();
            MenuBar.update();
            Blockbench.dispatchEvent('update_selection');
        }
        const run = () => withBulkMethod(window, 'updateSelection', refresh, finishEdit);
        return bulkSelectionSync ? bulkSelectionSync(run) : run();
    }

// ---- bulk_transform.js ----
    // The edit module still picks the handle, intersects its working plane and
    // snaps every input. Only the visual result is transient. Model writes and
    // the two native Undo snapshots happen once, on a successful release.
    function installBulkTransform(cleanups, stats, module, nativeMove, editCache, resize, stableSelection) {
        const outlines = Canvas.outlineObjects;
        const start = module.onStart, end = module.onEnd, cancel = module.onCancel;
        const offset = module.calculateOffset, move = module.onMove;
        const selection = window.updateSelection;
        const positions = Canvas.updatePositions, view = Canvas.updateView, bones = Canvas.updateAllBones;
        const controller = Cube.preview_controller;
        const updateGeometry = controller.updateGeometry, updateTransform = controller.updateTransform;
        const stock = (fn, keys) => keys.every(key => String(fn).includes(key));
        if (!stock(outlines, ['.outline.clone()', '.geometry.clone()', '_ghost_outline', '.outlines.add(']) ||
            !stock(start, ['Undo.initEdit(', 'old_size', 'Group.multi_selected', 'oldCenter']) ||
            !stock(end, ['Undo.finishEdit(', 'keep_changes', 'afterRotateOnAxis', 'updateSelection()']) ||
            !stock(cancel, ['Undo.cancelEdit(']) || !stock(offset, ['canvasGridSize', 'rotate_tool', 'resize_tool']) ||
            !stock(nativeMove, ['.resize(', 'Mesh.hasSelected()', 'rotateOnAxis(', 'Transformer.updateSelection()', 'axis_number']) ||
            !stock(module.dispatchMove, ['.onStart(', '.onMove(', '.previous_value']) ||
            !Object.getOwnPropertyDescriptor(Canvas, 'outlineObjects')?.writable ||
            !['onStart', 'onEnd', 'onCancel'].every(key => Object.getOwnPropertyDescriptor(module, key)?.writable) ||
            typeof getEditTransformSpace !== 'function') return;

        const cubePivot = Cube.prototype.transferOrigin, groupPivot = Group.prototype.transferOrigin;
        const groupController = Group.preview_controller;
        const groupTransform = groupController.updateTransform;
        const updateGizmo = Transformer.update;
        const getSpace = getEditTransformSpace;
        const cubeSize = Cube.prototype.size, setShape = THREE.BufferGeometry.prototype.setShape;
        const stockStretch = !!BarItems.stretch_tool &&
            stock(start, ['stretch_tool', 'oldStretch']) &&
            stock(offset, ['stretch_tool', '.direction']) &&
            stock(nativeMove, ['stretch_tool', 'oldStretch', '.stretch[', 'Canvas.updatePositions()']);
        const isSizeTool = tool => tool === BarItems.resize_tool || (stockStretch && tool === BarItems.stretch_tool);
        const unitScale = ({scale}) => scale.x === 1 && scale.y === 1 && scale.z === 1;
        const stockPivot = stock(nativeMove, ['pivot_tool', 'rotation_object.origin.slice()', '.transferOrigin(',
            'Outliner.selected.slice()', 'group_aspects', 'Canvas.updateView(']) &&
            stock(cubePivot, ['this.moveVector(', 'this.origin.V3_set(', 'updateGeometry(']) &&
            stock(groupPivot, ['this.children.forEach(', 'this.origin.V3_set(', 'Canvas.updatePositions()']) &&
            stock(updateGizmo, ['getWorldPosition(', 'getScale()', 'Canvas.pivot_marker.getWorldPosition(']);

        let session, ignoreCancel, enabled = true;
        stats.bulkPreviews = stats.bulkCommits = stats.bulkCancels = 0;
        stats.bulkGroupMoves = stats.bulkRefreshes = stats.reusedShapes = stats.reusedOutlines = stats.bulkFaceCopies = 0;
        stats.pivotPreviews = stats.pivotCommits = stats.pivotRefreshesSkipped = 0;
        stats.stretchPreviews = stats.stretchCommits = 0;

        function stockControllers() {
            return controller === Cube.preview_controller && controller.updateTransform === updateTransform &&
                controller.updateGeometry === updateGeometry &&
                ['update_geometry', 'update_transform'].every(name => {
                    const list = controller.events?.[name];
                    return list?.length === 1 && list[0] === markCubeDirty;
                });
        }

        function eligible(tool) {
            return enabled && state.settings.bulk_transform &&
                (tool === BarItems.pivot_tool || state.settings.group_batches) && stockControllers() &&
                !(Format.cube_size_limiter && !settings.deactivate_size_limit.value) &&
                !(tool === BarItems.rotate_tool && Format.rotation_limit) &&
                !(tool === BarItems.resize_tool && (Format.integer_size || settings.negative_size.value)) &&
                !BarItems.mirror_modeling?.value && !BarItems.proportional_editing?.value &&
                !tool.onCanvasMouseMove && !Undo.current_save && !Project.EditSession &&
                module.onStart === begin && module.onEnd === finish && module.onCancel === abort &&
                module.onMove === move && module.calculateOffset === offset && TransformerModule.active === module &&
                window.updateSelection === selection && Canvas.outlineObjects === outline && getEditTransformSpace === getSpace;
        }

        function matches(s) {
            if (!Project || Project !== s.cache.project) return false;
            const selected = Project.selected_elements;
            // Only the validity of the edit matters here. A redraw, an API
            // invalidation or a pending selection sync cannot cancel mouseup.
            return enabled && Modes.edit && !Project.EditSession && !Undo.current_save &&
                s.tool === Toolbox.selected && Transformer.axis === s.axis &&
                selected === s.selected && s.before.length === selected.length &&
                s.groups.length === Group.multi_selected.length &&
                s.groups.every((g, i) => g === Group.multi_selected[i] && g.selected && !g.locked) &&
                s.before.every((c, i) => c === selected[i] && c.selected && !c.locked && OutlinerNode.uuids[c.uuid] === c &&
                    (s.tool !== BarItems.resize_tool || c.resize === resize)) &&
                (s.shaping || (getEditTransformSpace === getSpace && s.space === getSpace())) &&
                (!s.pivot || (s.pivot.object === Transformer.rotation_object &&
                    s.pivot.mesh === s.pivot.object.mesh && s.pivot.origin.equals(s.pivot.object.origin) &&
                    (s.groups.length ? s.groups.every(g => g.transferOrigin === groupPivot) :
                        s.before.every(c => c.transferOrigin === cubePivot))));
        }

        function pivotCandidate(s) {
            const {selected, groups, space, axis} = s;
            const object = Transformer.rotation_object, mesh = object?.mesh;
            const grouped = Format.bone_rig && groups.length;
            if (!stockPivot || Transformer.update !== updateGizmo || !mesh || !/^[XYZ]$/.test(axis) ||
                !Transformer.dragging || (!Format.rotate_cubes && !grouped) || !mesh.visible) return false;

            if (grouped) {
                if (!groups.includes(object) || groups.some(g => g.mesh?.parent !== mesh.parent ||
                    g.transferOrigin !== groupPivot) || Group.preview_controller !== groupController ||
                    groupController.updateTransform !== groupTransform ||
                    groupController.events?.update_transform?.length > 1) return false;
                // All children touched by the native transfer must already
                // be covered by its Undo snapshot.
                const members = new Set(selected);
                let valid = true;
                for (const group of groups) group.forEachChild(node => {
                    if (node.locked || (node instanceof Group ? !node.selected : !members.has(node))) valid = false;
                });
                if (!valid) return false;
            } else if (groups.length || !selected.includes(object) ||
                selected.some(c => c.transferOrigin !== cubePivot || (!c.box_uv && c.autouv))) {
                // Cube.transferOrigin can remap automatic UVs on each move.
                return false;
            }
            const gizmoSpace = Transformer.rotation_ref;
            if (space === 0 ? gizmoSpace :
                space === 2 ? gizmoSpace !== mesh :
                !(space instanceof Group) || space.mesh !== mesh.parent || gizmoSpace !== space.mesh) return false;

            // TransferOrigin compensates a rigid transform. Scaled rigs
            // and custom world-matrix updates need the full native preview.
            const proto = THREE.Object3D.prototype;
            const checked = new Set();
            for (const target of grouped ? groups : selected) {
                for (let node = target.mesh; node && !checked.has(node); node = node.parent) {
                    if (node.scale.x !== 1 || node.scale.y !== 1 || node.scale.z !== 1 ||
                        !node.matrixAutoUpdate || node.updateWorldMatrix !== proto.updateWorldMatrix ||
                        node.getWorldQuaternion !== proto.getWorldQuaternion) return false;
                    checked.add(node);
                }
            }
            const marker = Canvas.pivot_marker, markerParent = marker?.parent;
            if (markerParent && (markerParent !== mesh || !stockControlNode(marker) || !marker.matrixAutoUpdate)) return false;
            const rotation = mesh.getWorldQuaternion(new THREE.Quaternion());
            s.axisVector[axis.toLowerCase()] = 1;
            if (space === 2) s.axisVector.applyQuaternion(rotation);
            else if (space !== 0) s.axisVector.applyQuaternion(mesh.parent.getWorldQuaternion(new THREE.Quaternion()));
            s.pivot = {object, mesh, origin: object.origin.slice(), marker, markerParent,
                markerPosition: marker?.position.clone(), markerInverse: rotation.invert()};
            return true;
        }

        function shapeCandidate(selected, bulk) {
            if (!stockBulkGeometry(controller) || THREE.BufferGeometry.prototype.setShape !== setShape ||
                !stock(cubeSize, ['.to[', '.from[']) || !stock(setShape, ['.array.set(', '.needsUpdate'])) return false;
            const lo = [0,0,0], hi = [0,0,0];
            return selected.every(c => {
                const mesh = bulk.lookup.get(c)?.mesh;
                return mesh && mesh === c.mesh && c.size === cubeSize && c.stretch?.length === 3 &&
                    Number.isFinite(Math.fround(c.inflate)) &&
                    c.stretch.every(v => Number.isFinite(Math.fround(v))) &&
                    c.to.every((v, i) => Number.isFinite(Math.fround(v - c.from[i]))) &&
                    mesh.geometry.setShape === setShape && sameCubeShape(c, mesh, lo, hi);
            });
        }

        function movesOrigin(cube) {
            let parent = cube?.parent;
            while (parent instanceof Group && parent.rotation.allEqual(0)) parent = parent.parent;
            return parent === 'root';
        }

        function motionCandidate(s) {
            const {selected, groups, space, cache, bulk, tool} = s;
            const grouped = Format.bone_rig && groups.length;
            const moving = tool === BarItems.move_tool;
            if (!bulk.bones.every(({bone}) => unitScale(bone))) return false;
            if (grouped) {
                // Each root moves in its own local space. A single GPU shift
                // also matches the native Cube move when those axes agree.
                const roots = new Set(groups.map(g => g.mesh));
                if (groups.some(g => g.mesh.parent !== cache.root) ||
                    cache.root.children.some(child => child !== Canvas.pivot_marker && !roots.has(child)) ||
                    Group.all.some(g => g.locked || !g.selected) || (space !== 0 && space !== 2)) return false;
                if (moving && space === 2) {
                    const rotation = groups[0].mesh.quaternion;
                    if (groups.some(g => !g.mesh.quaternion.equals(rotation))) return false;
                    s.motionRotation = groups[0].mesh.getWorldQuaternion(new THREE.Quaternion());
                }
            } else {
                if (space instanceof Group) {
                    if (Transformer.rotation_ref !== space.mesh ||
                        selected.some(c => c.parent !== space || c.mesh.parent !== space.mesh)) return false;
                    s.motionRotation = space.mesh.getWorldQuaternion(new THREE.Quaternion());
                } else if (space === 2) {
                    const first = selected[0];
                    if (Transformer.rotation_ref !== first.mesh || selected.some(c =>
                        c.mesh.parent !== first.mesh.parent || !c.rotation.equals(first.rotation))) return false;
                    if (moving) s.motionRotation = first.mesh.getWorldQuaternion(new THREE.Quaternion());
                } else if (space !== 0) return false;
                if (moving && selected.some(c => !unitScale(c.mesh))) return false;
                if (!moving) {
                    if (!Format.rotate_cubes || selected.some(c => c.rescale)) return false;
                    // Outside a rig, the native rotation tool may assign a
                    // shared pivot to a Cube whose origin is still all zero.
                    const zero = selected[0].origin.allEqual(0);
                    if (!Format.bone_rig && selected.some(c => c.origin.allEqual(0) !== zero)) return false;
                }
            }
            s.moveMarker = moving && (grouped || space instanceof Group || (space === 0 &&
                (!bulk.pivot || movesOrigin(cache.nativeCubes.get(bulk.pivot.parent)))));
            return true;
        }

        function candidate(selected) {
            const tool = Toolbox.selected, pivot = tool === BarItems.pivot_tool;
            const shaping = isSizeTool(tool);
            // A pivot move refreshes the full outliner even with just one
            // Cube selected. Gate it by the model size instead of the selection.
            if (!enabled || !state.enabled || selected !== Project.selected_elements || !selected.length ||
                (pivot ? Project.elements.length < bulkSelectionThreshold : selected.length < bulkThreshold) ||
                !Transformer.was_clicked || !Transformer.axis || !transformPress ||
                transformPress.canvas !== Transformer.canvas || Canvas.outlines.children.length || module.has_changed) return;
            if ((!pivot && !shaping && tool !== BarItems.move_tool && tool !== BarItems.rotate_tool) ||
                !eligible(tool)) return;
            const cache = editCache(), bulk = cache?.bulk;
            if (!cache || cache.dirty.size || (pivot && cache.selectionDirty.size) ||
                (!pivot && (!bulk || !cache.bulkActive || bulk.invalid || cache.records.size !== selected.length)) ||
                !canRenderBuffers(renderers.get(Preview.selected.renderer), Canvas.scene, Preview.selected.camera)) return;
            if (tool === BarItems.resize_tool && (!resize || !bulk.resizeSafe)) return;
            if (shaping && !shapeCandidate(selected, bulk)) return;
            if (cache.orderedOnly && !pivot) return;
            // GPU previews retain the starting UVs. These operations can
            // regenerate a texture layout at every snapped position.
            if (bulk?.textured && !pivot && (selected.some(c => !c.mesh.visible || !c.mesh.outline?.visible) ||
                (tool === BarItems.resize_tool && selected.some(c => c.box_uv || c.autouv)) ||
                (tool === BarItems.move_tool && selected.some(c => c.autouv === 2)))) return;
            const groups = Group.multi_selected.slice();
            const space = shaping ? null : getSpace();
            const s = {cache, bulk: pivot && !cache.bulkActive ? null : bulk,
                selected, before: selected.slice(), groups, space, shaping, tool, axis: Transformer.axis,
                position: Transformer.position.clone(), axisVector: new THREE.Vector3(), matrix: new THREE.Matrix4(),
                rotation: new THREE.Matrix4(), shift: new THREE.Vector3(), temp: new THREE.Vector3()};
            if ((pivot ? pivotCandidate(s) : shaping || motionCandidate(s)) && matches(s)) return s;
        }

        function reset(s) {
            session = null;
            const {bulk} = s;
            if (s.pivot) {
                const {marker, markerParent, markerPosition} = s.pivot;
                if (markerParent && Canvas.pivot_marker === marker) marker.position.copy(markerPosition);
            } else {
                bulk.ghost.visible = false;
                bulk.previewMatrix = null;
                const u = bulk.uniforms;
                u.mcmoOperation.value = 0;
                u.mcmoRotation.value.identity();
                u.mcmoShift.value.set(0, 0, 0);
                u.mcmoFrom.value.set(0, 0, 0);
                u.mcmoTo.value.set(0, 0, 0);
            }
            if ((s.pivot || s.tool === BarItems.move_tool) && s.tool === Toolbox.selected && Project === s.cache.project) {
                Transformer.position.copy(s.position);
                Transformer.update();
            }
            previewScheduler?.wake();
        }

        function outline(selected) {
            if (session || this !== Canvas || arguments.length !== 1) return outlines.apply(this, arguments);
            const s = safe(() => candidate(selected));
            if (!s || s.pivot) return outlines.apply(this, arguments);
            session = s;
            s.bulk.ghost.visible = true;
            previewScheduler?.wake();
        }
        function begin(context) {
            if (this !== module) return start.apply(this, arguments);
            // The gizmo intentionally skips outlineObjects for pivot drags.
            // A snapped change reaching onStart confirms the native drag.
            if (!session && Toolbox.selected === BarItems.pivot_tool) {
                session = safe(() => candidate(Outliner.selected));
            }
            if (!session) return start.apply(this, arguments);
            session.first = context;
            session.initial = this.previous_value;
        }

        function preview(context) {
            const s = session;
            if (!s) return false;
            const {axis, value, direction, second_axis, event} = context;
            if (!s.first || s.tool !== Toolbox.selected || Transformer.axis !== s.axis || !Number.isFinite(value) ||
                Undo.current_save) {
                s.invalid = true;
                return true;
            }
            s.last = context;
            const {bulk, matrix} = s, u = bulk?.uniforms;
            const delta = value - s.initial;
            let distance = value;
            if (s.pivot) {
                const {marker, markerParent, markerPosition, markerInverse} = s.pivot;
                const shift = s.shift.copy(s.axisVector).multiplyScalar(delta);
                if (markerParent && marker.parent === markerParent) {
                    marker.position.copy(markerPosition).add(s.temp.copy(shift).applyQuaternion(markerInverse));
                }
                Transformer.position.copy(s.position).add(shift);
                Transformer.update();
                stats.pivotPreviews++;
            } else if (s.tool === BarItems.move_tool) {
                const shift = u.mcmoShift.value.set(0, 0, 0);
                shift[axis] = delta;
                if (s.motionRotation) shift.applyQuaternion(s.motionRotation);
                u.mcmoOperation.value = 1;
                if (s.moveMarker) bulk.previewMatrix = matrix.makeTranslation(shift.x, shift.y, shift.z);
                Transformer.position.copy(s.position).add(shift);
                Transformer.update();
            } else if (s.tool === BarItems.rotate_tool) {
                const normal = s.axisVector.set(0, 0, 0);
                if (axis === 'e') normal.copy(context.rotate_normal);
                else {
                    normal[axis] = 1;
                    if (s.motionRotation) normal.applyQuaternion(s.motionRotation);
                }
                const local = s.space === 2 && axis !== 'e';
                const radians = delta * Math.PI / 180;
                u.mcmoOperation.value = local ? 4 : 2;
                u.mcmoRotation.value.setFromMatrix4(s.rotation.makeRotationAxis(normal, radians));
                if (bulk.pivot?.parent) {
                    const parent = bulk.pivot.parent.matrixWorld;
                    if (local) normal.transformDirection(parent);
                    const origin = s.shift.setFromMatrixPosition(parent);
                    matrix.makeRotationAxis(normal, radians);
                    matrix.setPosition(s.temp.copy(origin).sub(origin.applyMatrix4(matrix)));
                    bulk.previewMatrix = matrix;
                }
                distance = delta;
            } else if (s.tool === BarItems.stretch_tool) {
                const amount = u.mcmoTo.value.set(0, 0, 0);
                if (axis === 'e') amount.setScalar(value);
                else {
                    amount[axis] = value;
                    if (second_axis) amount[second_axis] = value;
                }
                u.mcmoOperation.value = 5;
                stats.stretchPreviews++;
            } else {
                u.mcmoOperation.value = 3;
                const from = u.mcmoFrom.value.set(0, 0, 0), to = u.mcmoTo.value.set(0, 0, 0);
                s.both = !!((event.altKey || Pressing.overrides.alt) && BarItems.swap_tools.keybind.key != 18);
                if (axis === 'e') {
                    from.setScalar(-value);
                    to.setScalar(value);
                } else if (second_axis || s.both) {
                    const amount = second_axis ? value : value * direction;
                    from[axis] = -amount;
                    to[axis] = amount;
                    if (second_axis) { from[second_axis] = -amount; to[second_axis] = amount; }
                } else (direction === -1 ? from : to)[axis] = value;
                distance = value * direction;
            }
            stats.bulkPreviews++;
            Blockbench.setCursorTooltip(trimFloatNumber(distance));
            previewScheduler?.wake();
            return true;
        }

        // On 5.x the resize loop calls Mesh.hasSelected() for each selected
        // Cube, and reads window.event.altKey. Use the same Cube.resize API
        // once per affected axis with the modifier from the last snapped move.
        function resizeAll(s) {
            const {axis, axis_number, second_axis, second_axis_number, value, direction} = s.last;
            for (const cube of s.before) {
                if (axis === 'e') {
                    for (let i = 0; i < 3; i++) cube.resize(value, i, false, null, true);
                } else if (second_axis) {
                    cube.resize(value, axis_number, false, null, true);
                    cube.resize(value, second_axis_number, false, null, true);
                } else cube.resize(value, axis_number, direction === -1, null, s.both);
            }
        }

        function canRotateGroups(s) {
            // rotateOnAxis only writes the selected root bones here. Avoid the
            // second updatePositions pass regenerating every child geometry.
            return Format.bone_rig && s.groups.length && Canvas.updatePositions === positions &&
                stock(positions, ['Outliner.selected.slice()', '.updateAllBones()', '.updateView(', 'geometry:']) &&
                stockControllers() &&
                stock(updateGeometry, ['.setShape(', 'computeBoundingSphere()', 'update_geometry']) &&
                stock(updateTransform, ['updateTransform.call(', 'update_transform']);
        }

        function applyPivot(s, save, apply) {
            if (!stockControllers() || Canvas.updateView !== view || window.updateSelection !== selection ||
                Blockbench.events.update_view?.length > 1) return apply();
            // updateView requests the same selection refresh that onEnd
            // performs after saving. Preserve explicit plugin calls.
            const move = () => withBulkMethod(window, 'updateSelection', function(...args) {
                if (args.length) return selection.apply(this, args);
            }, apply);
            if (!s.groups.length || Canvas.updatePositions !== positions ||
                Canvas.updateAllBones !== bones || Group.preview_controller !== groupController ||
                groupController.updateTransform !== groupTransform ||
                !stock(positions, ['Outliner.selected.slice()', '.updateAllBones()', '.updateView(']) ||
                !stock(view, ['.updateTransform(', '.updateGeometry(', '.updateAllBones(', 'updateSelection()']) ||
                groupController.events?.update_transform?.length > 1) return move();

            // Group.transferOrigin updates the whole selection once per root.
            // The roots share a parent and read its existing rotation. The
            // pivot tool's final updateView already refreshes all affected
            // Cubes and group matrices using the committed origins.
            return withBulkMethod(Canvas, 'updatePositions', function() {
                if (this === Canvas && !arguments.length && Undo.current_save === save && Toolbox.selected === s.tool) {
                    stats.pivotRefreshesSkipped++;
                    return;
                }
                return positions.apply(this, arguments);
            }, move);
        }

        function commit(s, context) {
            const previous = module.previous_value;
            let save;
            try {
                module.previous_value = s.initial;
                withBulkUndoFaces(() => start.call(module, s.first), stats);
                save = Undo.current_save;
                if (!save) return;
                if (s.tool === BarItems.resize_tool) {
                    if (stockControllers()) reuseBulkOutlines(s, save, controller, () => resizeAll(s), stats);
                    else resizeAll(s);
                }
                else {
                    // The native end handler performs the final selection sync.
                    const apply = () => nativeMove.call(module, s.last);
                    if (s.pivot) {
                        applyPivot(s, save, apply);
                    } else if (s.tool === BarItems.stretch_tool && stockControllers()) {
                        reuseBulkOutlines(s, save, controller, apply, stats);
                    } else if (s.tool === BarItems.move_tool && window.updateSelection === selection && stockControllers()) {
                        // Only suppress the redundant no-argument refresh from
                        // this move. Preserve explicit refresh requests.
                        withBulkMethod(window, 'updateSelection', function(...args) {
                            if (args.length) return selection.apply(this, args);
                        }, () => moveWholeRig(s, save, controller, apply, stats));
                    } else if (canRotateGroups(s)) {
                        withBulkMethod(Canvas, 'updatePositions', function(leaveSelection) {
                            if (this === Canvas && leaveSelection === true && Undo.current_save === save && Toolbox.selected === s.tool) {
                                Canvas.updateAllBones();
                                return;
                            }
                            return positions.apply(this, arguments);
                        }, apply);
                    } else apply();
                }
                module.previous_value = previous;
                const finishEdit = () => withBulkUndoFaces(() => end.call(module, context), stats);
                if (s.bulk) finishBulkEdit(s, save, selection, () => stableSelection() && stockControllers() &&
                    editCache() === s.cache, finishEdit, stats);
                else finishEdit();
                stats.bulkCommits++;
                if (s.pivot) stats.pivotCommits++;
                if (s.tool === BarItems.stretch_tool) stats.stretchCommits++;
            } catch (error) {
                if (save && Undo.current_save === save) {
                    try { end.call(module, {...context, keep_changes: false}); }
                    finally { cancel.call(module, context); }
                }
                throw error;
            } finally {
                if (save?.aspects) bulkGroupEdits.delete(save.aspects);
                module.previous_value = previous;
                Blockbench.setCursorTooltip();
            }
        }

        function finish(context) {
            const s = session;
            if (!s || this !== module) return end.apply(this, arguments);
            let valid;
            try { valid = context.keep_changes && context.has_changed && s.last && !s.invalid && matches(s); }
            finally { reset(s); }
            if (!context.keep_changes) ignoreCancel = context.event;
            if (valid) return commit(s, context);
            if (context.has_changed) {
                stats.bulkCancels++;
                if (context.keep_changes && enabled) quick('选区或工具已变化，已取消变换预览');
            }
        }
        function abort(context) {
            if (session) { reset(session); return; }
            if (ignoreCancel && context.event === ignoreCancel) { ignoreCancel = null; return; }
            return cancel.apply(this, arguments);
        }

        // Tool and mode changes can detach a gizmo before its mouseup
        // handler dispatches onEnd. Never carry a preview into another drag.
        function discardDetached() {
            if (!session || (Transformer.dragging && Transformer.axis === session.axis &&
                TransformerModule.active === module && Toolbox.selected === session.tool)) return;
            reset(session);
            module.has_changed = false;
            stats.bulkCancels++;
        }
        listen(Blockbench, 'render_frame', discardDetached, cleanups);
        Canvas.outlineObjects = outline;
        module.onStart = begin;
        module.onEnd = finish;
        module.onCancel = abort;
        cleanups.unshift(() => {
            enabled = false;
            if (session) {
                if (Transformer.dragging && TransformerModule.active === module) {
                    safe(() => Transformer.cancelMovement(new MouseEvent('mouseup', {button: 0}), false));
                }
                if (session) reset(session);
            }
            if (Canvas.outlineObjects === outline) Canvas.outlineObjects = outlines;
            if (module.onStart === begin) module.onStart = start;
            if (module.onEnd === finish) module.onEnd = end;
            if (module.onCancel === abort) module.onCancel = cancel;
        });
        return preview;
    }

// ---- scale_dialog.js ----
    // A scaled Cube has two independent contributions: scaling its local
    // vertices, and translating its pivot through the selected bone chain.
    // The latter is linear in each axis delta and in pivot * delta. Build
    // those coefficients once, including the rotation of each parent.
    function buildScaleTexture(cache, bulk, scaleGroups) {
        const groups = new Set(scaleGroups);
        const frames = new Map();
        const root = cache.root, data = new Float32Array(64 * bulk.texture.image.height * scaleStride);
        root.updateMatrixWorld(true);
        function coefficients(node, basis) {
            const parent = Format.bone_rig && node.parent instanceof Group ? node.parent : null;
            const parentMesh = parent ? parent.mesh : root;
            if (node.mesh.parent !== parentMesh || (parent && !parent.getTypeBehavior('use_absolute_position'))) return;
            const inherited = parent && frames.get(parent);
            if (parent && groups.has(parent) && !inherited) return;
            const world = parentMesh.matrixWorld;
            const base = inherited?.basis.elements;
            for (let i = 0; i < 3; i++) {
                const distance = node.origin[i] - (inherited ? parent.origin[i] : 0);
                for (let j = i * 4; j < i * 4 + 3; j++) {
                    basis.elements[j] = world.elements[j] * distance + (base ? base[j] : 0);
                }
            }
            return inherited?.frame || world;
        }
        function boneFrame(group) {
            if (frames.has(group)) return true;
            if (!group.temp_data || (groups.has(group.parent) && !boneFrame(group.parent))) return false;
            const basis = new THREE.Matrix4();
            const frame = coefficients(group, basis);
            if (!frame) return false;
            frames.set(group, {frame, basis});
            return true;
        }
        for (const group of groups) if (!boneFrame(group)) return;
        const basis = new THREE.Matrix4();
        let marker, uniform = cache.records.size === cache.project.selected_elements.length &&
            (!Format.bone_rig || groups.size === Group.all.length);
        for (const {cube, slot, mesh} of bulk.entries) {
            const start = slot * scaleStride;
            mesh.matrixWorld.toArray(data, start);
            if (!cube.selected) {
                if (groups.has(cube.parent)) return;
                continue;
            }
            if (!cube.temp_data || cube.locked ||
                cube.preview_controller !== Cube.preview_controller || !cube.stretch) return;
            const frame = coefficients(cube, basis);
            if (!frame) return;
            // The final column of each matrix is unused. The next block
            // starts there so we can reuse the standard 12-texel stride.
            basis.toArray(data, start + 16);
            frame.toArray(data, start + 28);
            for (let i = 0; i < 3; i++) {
                const half = (cube.to[i] - cube.from[i]) * 0.5 + cube.inflate;
                data[start + 40 + i] = Number(!half || !cube.stretch[i]);
                if (!half || !cube.stretch[i]) uniform = false;
            }
            data[start + 43] = 1;
            if (bulk.pivot?.parent === mesh) marker = {frame, basis: basis.clone()};
        }
        if (!marker && bulk.pivot) marker = frames.get(Group.first_selected);
        const texture = new THREE.DataTexture(data, scaleWidth, bulk.texture.image.height, THREE.RGBAFormat, THREE.FloatType);
        texture.magFilter = texture.minFilter = THREE.NearestFilter;
        texture.needsUpdate = true;
        return {texture, marker, uniform};
    }

    function installScaleDialog(cleanups, stats) {
        if (typeof ModelScaler === 'undefined' || !ModelScaler.dialog || !ModelScaler.scaleElements) return;
        const scaler = ModelScaler, dialog = scaler.dialog;
        const open = scaler.openDialog, change = dialog.onFormChange, confirm = dialog.onConfirm;
        const cancel = dialog.onCancel, hide = dialog.hide;
        const openSource = bulkFunctionSource(open), scaleSource = bulkFunctionSource(scaler.scaleElements);
        const formCall = /^onFormChange\(\)\{([\w$]+)\(\);?\}$/.exec(bulkFunctionSource(change));
        // A foreign cancel handler can own cleanup even when the dialog's
        // model data stayed unchanged. Only elide the stock thin callback.
        if (!formCall || !/^onCancel\(\)\{[\w$]+\(\);?\}$/.test(bulkFunctionSource(cancel)) ||
            typeof scaler.getScaleGroups !== 'function' ||
            !['Undo.initEdit(', '.temp_data.before=', '.temp_data.old_origin=', '.dialog.show()', '.dialog.setFormValues(']
            .every(key => openSource.includes(key)) ||
            !['.temp_data.before', '.inflate', '.temp_data.old_origin', 'Canvas.updateView(']
                .every(key => scaleSource.includes(key)) ||
            !bulkFunctionSource(confirm).startsWith('onConfirm(){' + formCall[1] + '(') ||
            !Object.getOwnPropertyDescriptor(scaler, 'openDialog')?.writable ||
            !['onFormChange', 'onCancel', 'onConfirm'].every(k => Object.getOwnPropertyDescriptor(dialog, k)?.writable) ||
            !Object.isExtensible(dialog)) return;
        const ownHide = Object.getOwnPropertyDescriptor(dialog, 'hide');
        if (ownHide && !ownHide.writable) return;
        const originalScale = scaler.scaleElements;
        let session, nativeSave, opening = false, badge;
        stats.scalePreviews = stats.scaleCommits = stats.scaleCancels = 0;
        stats.scaleMode = 'idle';

        function status(mode, reason) {
            stats.scaleMode = mode;
            stats.scaleFallback = reason || '';
            badge?.remove();
            badge = null;
            if (mode === 'idle' || Dialog.open !== dialog) return;
            const title = dialog.object?.querySelector('.dialog_title');
            if (!title) return;
            badge = document.createElement('span');
            badge.dataset.mcmoScale = mode;
            badge.textContent = mode === 'gpu' ? 'MCMO · GPU 预览' : 'MCMO · 原生';
            badge.title = reason || '拖动只更新预览，应用后写入模型和 UV';
            badge.style.cssText = 'margin-left:12px;font-size:12px;font-weight:normal;color:var(--color-subtle_text)';
            title.append(badge);
        }

        function ready() {
            return state.enabled && state.settings.group_batches && state.settings.bulk_transform &&
                !Transformer.dragging && !Format.integer_size && !Project.EditSession &&
                !(Format.cube_size_limiter && !settings.deactivate_size_limit.value) &&
                !BarItems.mirror_modeling?.value && scaler.scaleElements === originalScale &&
                dialog.onFormChange === preview && dialog.onConfirm === finish && dialog.onCancel === abort &&
                dialog.hide === close && Project === activeProject && Modes.edit;
        }

        function canceledScale(save) {
            // BB 5.1/5.2's native cancel deletes the temporary scale data
            // but can leave Undo.current_save in place. Match that specific
            // shape. Opening the next scale still uses the host's initEdit,
            // never finish or revert another tool's pending transaction.
            const a = save?.aspects;
            return !Dialog.open && !!save?.elements && a?.elements === Project.selected_elements &&
                a.outliner === Format.bone_rig && Array.isArray(a.groups) && Object.keys(a).length === 3 &&
                a.groups.every(g => !g.temp_data?.old_origin) && a.elements.every(c => !c.temp_data?.before);
        }

        function prepare(binding, selected, groups) {
            if (!binding || renderers.size !== 1 || !canRenderBuffers(binding, Canvas.scene, binding.preview.camera)) return;
            // Ctrl+A can still have pending selection notifications or a stale
            // cache after a previous edit. Resolve those before choosing a path.
            if (!binding.cache || binding.cache.rebuild || binding.cache.previewChanged()) {
                prepareRenderView(binding, Canvas.scene, false);
            }
            const cache = binding.cache;
            if (!cache || cache.workspace !== 'edit' || (cache.modeSelection &&
                (selected.length !== cache.records.size || cache.mode === 'wireframe')) ||
                cache.records.size !== Project.elements.length || cache.removed.size ||
                (cache.orderedOnly && selected.length !== cache.records.size)) return;
            cache.scaleRequested = true;
            let prepared;
            try {
                prepareRenderView(binding, Canvas.scene, false);
                const bulk = cache.bulk;
                if (binding.cache !== cache || !binding.usingBuffers || !cache.bulkActive || !bulk ||
                    bulk.uniforms.mcmoOperation.value || bulk.sliderPreview || bulk.ghost.visible ||
                    selected.some(c => !c.selected || !bulk.lookup.has(c) || c.locked ||
                        Object.getPrototypeOf(c) !== Cube.prototype || OutlinerNode.uuids[c.uuid] !== c)) return;
                const packed = buildScaleTexture(cache, bulk, groups);
                if (!packed) return;
                return prepared = {cache, binding, bulk, selected, before: selected.slice(), groups: groups.slice(),
                    revision: cache.nativeCubeRevision,
                    ...packed, translation: new THREE.Matrix4(), delta: new THREE.Vector3(), tmp: new THREE.Vector3()};
            } finally {
                if (!prepared) releaseRequest(cache);
            }
        }

        function releaseRequest(cache) {
            cache.scaleRequested = false;
            if (cache.bulk?.partial || cache.modeSelection) cache.releaseBulk();
        }

        function reset() {
            const s = session;
            if (!s) return;
            session = null;
            const {bulk, cache} = s;
            cancelScaleDraw(s.binding, bulk);
            bulk.uniforms.mcmoMatrices.value = bulk.texture;
            bulk.uniforms.mcmoOperation.value = 0;
            bulk.sliderPreview = false;
            bulk.previewMatrix = null;
            s.texture.dispose();
            releaseRequest(cache);
            previewScheduler?.wake();
            return s;
        }

        function start() {
            const apply = () => open.apply(this, arguments);
            if (this !== scaler || opening || session || !Modes.edit ||
                Project.elements.length < bulkSelectionThreshold) return apply();
            const native = reason => {
                const result = withBulkUndoFaces(apply, stats);
                if (Dialog.open === dialog) {
                    nativeSave = Undo.current_save;
                    status('native', reason);
                }
                return result;
            };
            if (!ready() || (Undo.current_save && !canceledScale(Undo.current_save))) return native(Undo.current_save ? '已有编辑尚未结束' :
                '请检查合批、变换预览、镜像建模和模型尺寸限制');
            if (!Outliner.selected.length) {
                setActivePanel('preview');
                BarItems.select_all.click();
            }
            const selected = Project.selected_elements;
            if (selected !== Outliner.selected || selected.length < bulkSelectionThreshold) {
                return native('需要选中至少 128 个兼容 Cube');
            }
            const binding = renderers.get(Preview.selected?.renderer);
            const groups = scaler.getScaleGroups();
            const s = safe(() => prepare(binding, selected, groups));
            if (!s) return native('当前视口、选区或材质不支持合批预览');
            opening = true;
            session = s;
            try {
                // ModelScaler.openDialog applies scale=1 even on an unchanged
                // model. Keep its snapshots and real dialog, skipping that
                // full geometry, box-UV and selection update.
                withBulkUndoFaces(() => Undo.initEdit({elements: selected, outliner: Format.bone_rig, groups}), stats);
                s.save = Undo.current_save;
                for (const cube of s.before) {
                    cube.temp_data.before = {from: cube.from.slice(), to: cube.to.slice(), origin: cube.origin.slice()};
                }
                for (const group of s.groups) group.temp_data.old_origin = group.origin.slice();
                const v = Format.centered_grid ? 0 : 8;
                const origin = Group.first_selected?.origin || [v, 0, v];
                dialog.show();
                dialog.setFormValues({origin, scale: 1});
                // Restore any culled slots on the opening frame. The first
                // movement must not cause index repacking or a texture upload.
                s.bulk.sliderPreview = true;
                status('gpu');
            } catch (error) {
                if (session === s) abort.call(dialog);
                throw error;
            } finally {
                opening = false;
            }
        }

        function preview(result) {
            if (opening && this === dialog) return;
            const s = session;
            if (!s || this !== dialog) return change.apply(this, arguments);
            const {bulk, cache} = s;
            const {origin, scale, axis} = result || dialog.getFormResult();
            if (Project !== cache.project || Undo.current_save !== s.save || s.selected !== Project.selected_elements ||
                s.selected.length !== s.before.length || cache.nativeCubeRevision !== s.revision) {
                dialog.cancel();
                return;
            }
            if (!ready() || renderers.size !== 1 || renderers.get(Preview.selected?.renderer) !== s.binding ||
                s.binding.cache !== cache || !s.binding.usingBuffers || cache.rebuild || !cache.bulkActive ||
                bulk !== cache.bulk || bulk.invalid || (cache.orderedOnly &&
                    !(s.uniform && axis?.x && axis.y && axis.z && scale > 0)) ||
                !axis || !Number.isFinite(scale) || !Array.isArray(origin) || origin.length !== 3 || !origin.every(Number.isFinite)) {
                if (!sameSelection(s)) return dialog.cancel();
                reset();
                nativeSave = s.save;
                status('native', '视口或模型在预览过程中发生了变化');
                return change.apply(this, arguments);
            }
            const u = bulk.uniforms;
            const d = scale - 1;
            u.mcmoTo.value.set(axis.x ? d : 0, axis.y ? d : 0, axis.z ? d : 0);
            u.mcmoShift.value.fromArray(origin);
            // For a uniform full-model scale even the original view-space
            // vertex can be reused. Only the center and one ratio change.
            const uniform = s.uniform && axis.x && axis.y && axis.z && scale > 0;
            u.mcmoMatrices.value = uniform ? bulk.texture : s.texture;
            u.mcmoOperation.value = uniform ? 8 : 6;
            bulk.sliderPreview = true;
            if (s.marker) {
                const v = s.delta.copy(u.mcmoTo.value).applyMatrix4(s.marker.basis);
                const frame = s.marker.frame;
                s.tmp.copy(u.mcmoShift.value).multiply(u.mcmoTo.value).applyMatrix4(frame);
                v.sub(s.tmp).add(s.tmp.setFromMatrixPosition(frame));
                bulk.previewMatrix = s.translation.makeTranslation(v.x, v.y, v.z);
            }
            if (uniform) u.mcmoShift.value.applyMatrix4(cache.root.matrixWorld);
            stats.scalePreviews++;
            previewScheduler?.wake();
            requestScaleDraw(s.binding, bulk);
        }

        function sameSelection(s) {
            if (Project !== s.cache.project || s.selected !== Project.selected_elements ||
                s.selected.length !== s.before.length || s.before.some((cube, i) =>
                    cube !== s.selected[i] || !cube.temp_data?.before || OutlinerNode.uuids[cube.uuid] !== cube)) return false;
            const groups = scaler.getScaleGroups();
            return s.groups.length === groups.length && s.groups.every((g, i) => groups[i] === g && g.temp_data.old_origin);
        }

        function finish() {
            if (!session) return confirm.apply(this, arguments);
            if (Undo.current_save !== session.save || !sameSelection(session)) return abort.call(dialog);
            const s = reset();
            const apply = () => withBulkUndoFaces(() => confirm.apply(this, arguments), stats);
            const controller = Cube.preview_controller;
            const listeners = controller.events?.update_geometry;
            const result = listeners?.length === 1 && listeners[0] === markCubeDirty ?
                reuseBulkOutlines(s, s.save, controller, apply, stats) : apply();
            stats.scaleCommits++;
            return result;
        }

        function abort() {
            const s = reset();
            if (!s) {
                const result = cancel.apply(this, arguments);
                if (nativeSave && Undo.current_save === nativeSave) Undo.cancelEdit(false);
                return result;
            }
            if (!s.save || Undo.current_save !== s.save) return;
            // GPU preview never touched geometry, UVs or bone poses. Native
            // cancel would rebuild all of them just to restore the same data.
            for (const cube of s.before) delete cube.temp_data?.before;
            for (const group of s.groups) delete group.temp_data?.old_origin;
            Undo.cancelEdit(false);
            stats.scaleCancels++;
        }

        function close() {
            if (this === dialog && session) abort.call(dialog);
            if (this === dialog) {
                nativeSave = null;
                status('idle');
            }
            return hide.apply(this, arguments);
        }

        scaler.openDialog = start;
        dialog.onFormChange = preview;
        dialog.onConfirm = finish;
        dialog.onCancel = abort;
        dialog.hide = close;
        cleanups.unshift(() => {
            if (session && Project === session.cache.project && Dialog.open === dialog) safe(() => dialog.cancel());
            reset();
            status('idle');
            if (scaler.openDialog === start) scaler.openDialog = open;
            if (dialog.onFormChange === preview) dialog.onFormChange = change;
            if (dialog.onConfirm === finish) dialog.onConfirm = confirm;
            if (dialog.onCancel === abort) dialog.onCancel = cancel;
            if (dialog.hide === close) {
                if (ownHide) Object.defineProperty(dialog, 'hide', ownHide);
                else delete dialog.hide;
            }
        });
    }

// ---- size_slider.js ----
    // The native size slider keeps its pointer lock, step size, modifier keys
    // and numeric label. Only the additive change from NumSlider.slide is
    // deferred. Typed expressions and key steps keep their original handlers.
    function installSizeSliders(cleanups, stats, editCache, delegates) {
        const project = activeProject, format = Format, undo = Undo;
        const proto = typeof NumSlider === 'function' && NumSlider.prototype;
        const originalSlide = proto?.slide, originalUpdate = proto?.update;
        const slideSource = bulkFunctionSource(originalSlide);
        if (!['this.sliding_start_pos', 'this.sensitivity', 'this.pre=', 'this.getInterval(',
            'this.change(', 'this.update()', 'Blockbench.setStatusBarText('].every(key => slideSource.includes(key))) return;
        const controller = Cube.preview_controller, geometry = controller.updateGeometry;
        const {resize, mapAutoUV, size, getSize} = Cube.prototype;
        if (!['this.mapAutoUV(', 'this.preview_controller.updateGeometry(', 'TickUpdates.selection']
            .every(key => bulkFunctionSource(resize).includes(key))) return;

        let session, driving, canceled;
        stats.sizeSliderPreviews = stats.sizeSliderCommits = stats.sizeSliderCancels = 0;

        function allowed() {
            return state.enabled && state.settings.bulk_transform && activeProject === project &&
                Project === project && Format === format && Undo === undo && Modes.edit && !project.EditSession &&
                !Transformer.dragging && !format.integer_size &&
                !(format.cube_size_limiter && !settings.deactivate_size_limit.value) &&
                !BarItems.mirror_modeling?.value && !BarItems.proportional_editing?.value;
        }

        function compatibleCube(cube) {
            return Object.getPrototypeOf(cube) === Cube.prototype && cube.selected && !cube.locked &&
                cube.preview_controller === controller && cube.resize === resize && cube.mapAutoUV === mapAutoUV &&
                cube.size === size && cube.getSize === getSize && !cube.box_uv && !cube.autouv &&
                cube.temp_data.old_size === undefined && OutlinerNode.uuids[cube.uuid] === cube;
        }

        function candidate(item, axis, save) {
            if (!save || Undo.current_save !== save || !allowed() || !stockBulkGeometry(controller) ||
                controller.updateGeometry !== geometry ||
                controller.events?.update_geometry?.length !== 1 ||
                controller.events.update_geometry[0] !== markCubeDirty ||
                item.events?.changed?.length || item.events?.update?.length) return;
            const cache = editCache(), bulk = cache?.bulk;
            const binding = renderers.get(Preview.selected?.renderer);
            const selected = project.selected_elements, before = save.aspects?.elements;
            if (!bulk || !cache.bulkActive || bulk.invalid || bulk.sliderPreview || bulk.ghost.visible ||
                bulk.uniforms.mcmoOperation.value !== 0 || cache.previewChanged() || cache.dirty.size ||
                cache.selectionDirty.size || cache.nativeCubes.size !== selected.length ||
                !selected.length || selected.length !== cache.records.size ||
                selected.length !== before?.length || selected.length !== bulk.entries.length ||
                !binding || !canRenderBuffers(binding, Canvas.scene, binding.preview.camera)) return;
            const lo = [0, 0, 0], hi = [0, 0, 0];
            if (!before.every((cube, index) => {
                const entry = bulk.lookup.get(cube), saved = save.elements?.[cube.uuid];
                return cube === selected[index] && compatibleCube(cube) && entry?.mesh === cube.mesh &&
                    entry.visible && entry.outlined && saved && sameSizeState(cube, saved) &&
                    sameCubeShape(cube, entry.mesh, lo, hi);
            })) return;
            return {item, cache, bulk, selected, before, save, axis, delta: 0, base: item.get(),
                revision: cache.nativeCubeRevision, centered: !!settings.transform_cube_from_center?.value};
        }

        function sameSizeState(cube, saved) {
            return saved.inflate === cube.inflate && saved.stretch.equals(cube.stretch) &&
                saved.from.equals(cube.from) && saved.to.equals(cube.to) && saved.origin.equals(cube.origin);
        }

        function current(s) {
            return allowed() && undo.current_save === s.save && s.selected === project.selected_elements &&
                s.selected.length === s.before.length && s.selected[0] === s.before[0] &&
                s.centered === !!settings.transform_cube_from_center?.value;
        }

        function reset(s) {
            session = null;
            const {bulk} = s;
            bulk.sliderPreview = false;
            bulk.uniforms.mcmoOperation.value = 0;
            bulk.uniforms.mcmoFrom.value.set(0, 0, 0);
            bulk.uniforms.mcmoTo.value.set(0, 0, 0);
            previewScheduler?.wake();
        }

        function cancel(release = false) {
            const s = session;
            if (!s) return;
            reset(s);
            canceled = s.item;
            if (undo.current_save === s.save) undo.cancelEdit(false);
            stats.sizeSliderCancels++;
            if (Project === project) safe(() => s.item.update());
            if (release && s.item.sliding) {
                // Let the native stop callback remove its document handlers
                // and release pointer lock, including after touch cancellation.
                document.dispatchEvent(s.touch ? new Event('touchend', {bubbles: true}) :
                    new MouseEvent('mouseup', {bubbles: true, button: 0}));
            }
        }

        const restore = [];
        function method(item, key, replacement) {
            const own = Object.getOwnPropertyDescriptor(item, key);
            delegates.set(replacement, item[key]);
            Object.defineProperty(item, key, own ? {...own, value: replacement} :
                {value: replacement, configurable: true, writable: true});
            restore.push(() => {
                delegates.delete(replacement);
                if (item[key] !== replacement) return;
                if (own) Object.defineProperty(item, key, own);
                else delete item[key];
            });
        }

        for (const [axis, letter] of ['x', 'y', 'z'].entries()) {
            const item = BarItems['slider_size_' + letter];
            if (!item || item.slide !== originalSlide || item.update !== originalUpdate ||
                !['onBefore', 'onAfter', 'get', 'change'].every(key =>
                    typeof item[key] === 'function' && Object.getOwnPropertyDescriptor(item, key)?.writable) ||
                !bulkFunctionSource(item.get).includes('.getSize(')) continue;
            const {onBefore, change, get, onAfter} = item;
            if (Object.hasOwn(item, 'slide') ? !Object.getOwnPropertyDescriptor(item, 'slide').writable :
                !Object.isExtensible(item)) continue;
            let armed;

            function before() {
                if (this !== item) return onBefore.apply(this, arguments);
                if (session) cancel(true);
                canceled = null;
                const idle = Undo === undo && !undo.current_save;
                const result = onBefore.apply(this, arguments);
                // Do the one-time selection checks next to Undo.initEdit,
                // before NumSlider starts receiving pointer-lock movement.
                armed = idle ? safe(() => candidate(item, axis, undo.current_save)) : null;
                return result;
            }

            function slide() {
                if (this !== item || !item.sliding || item.slide !== slide) return originalSlide.apply(this, arguments);
                if (canceled === item) return;
                const s = session;
                if (s?.item === item && (!current(s) || s.cache.bulk !== s.bulk || s.cache.rebuild ||
                    s.cache.nativeCubeRevision !== s.revision || s.bulk.invalid || item.get !== value ||
                    item.change !== applyDelta || item.onAfter !== after || item.update !== originalUpdate ||
                    item.events?.changed?.length || item.events?.update?.length)) {
                    cancel(true);
                    return;
                }
                const previous = driving;
                driving = item;
                try { return originalSlide.apply(this, arguments); }
                finally { driving = previous; }
            }

            function value() {
                return this === item && session?.item === item ? session.base + session.delta : get.apply(this, arguments);
            }

            function applyDelta(modify, event) {
                if (this !== item || driving !== item || !item.sliding || item.get !== value ||
                    item.onAfter !== after || item.update !== originalUpdate) return change.apply(this, arguments);
                let s = session;
                if (!s && armed) {
                    s = armed;
                    armed = null;
                    if (current(s) && s.cache.bulk === s.bulk && s.cache.bulkActive && !s.cache.rebuild &&
                        !item.events?.changed?.length && !item.events?.update?.length &&
                        !s.bulk.invalid && s.cache.nativeCubeRevision === s.revision &&
                        !s.cache.dirty.size && !s.cache.selectionDirty.size && Number.isFinite(s.base)) {
                        session = s;
                        s.bulk.sliderPreview = true;
                        s.bulk.uniforms.mcmoFrom.value.set(0, 0, 0);
                        s.bulk.uniforms.mcmoTo.value.set(0, 0, 0);
                    } else s = null;
                }
                if (s?.item !== item) return change.apply(this, arguments);
                const delta = modify(s.delta);
                if (!Number.isFinite(Math.fround(delta))) {
                    cancel(true);
                    return;
                }
                s.delta = delta;
                s.touch = !!event?.touches;
                const uniforms = s.bulk.uniforms;
                const half = s.centered ? delta * 0.5 : 0;
                uniforms.mcmoFrom.value.setComponent(axis, -half);
                uniforms.mcmoTo.value.setComponent(axis, delta - half);
                uniforms.mcmoOperation.value = 7;
                stats.sizeSliderPreviews++;
                previewScheduler?.wake();
            }

            function after() {
                if (this !== item) return onAfter.apply(this, arguments);
                armed = null;
                if (canceled === item) {
                    canceled = null;
                    return;
                }
                const s = session;
                if (s?.item !== item) return onAfter.apply(this, arguments);
                if (!s.delta || !current(s) || !s.before.every((cube, index) => cube === s.selected[index] &&
                    compatibleCube(cube) && sameSizeState(cube, s.save.elements[cube.uuid]))) {
                    cancel();
                    canceled = null;
                    return;
                }
                reset(s);
                try {
                    change.call(item, n => n + s.delta);
                    const result = onAfter.apply(this, arguments);
                    stats.sizeSliderCommits++;
                    return result;
                } catch (error) {
                    if (undo.current_save === s.save) undo.cancelEdit(true);
                    throw error;
                } finally {
                    item.update();
                }
            }

            method(item, 'onBefore', before);
            method(item, 'onAfter', after);
            method(item, 'get', value);
            method(item, 'change', applyDelta);
            method(item, 'slide', slide);
        }

        if (!restore.length) return;
        function check() {
            if (session && (!session.item.sliding || !current(session) ||
                session.cache.nativeCubeRevision !== session.revision)) cancel(true);
        }
        function escape(event) {
            if (session && event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                cancel(true);
            }
        }
        const abort = () => cancel(true);
        const visibility = () => { if (document.hidden) abort(); };
        const pointerCancel = event => {
            if (session && (!event.pointerType || (event.pointerType === 'touch') === session.touch)) abort();
        };
        listen(Blockbench, 'update_selection render_frame', check, cleanups);
        listen(Blockbench, 'select_mode change_view_mode undo redo', abort, cleanups);
        for (const [target, event, listener] of [[document, 'keydown', escape], [document, 'pointercancel', pointerCancel],
            [document, 'touchcancel', abort], [document, 'visibilitychange', visibility], [window, 'blur', abort]]) {
            target.addEventListener(event, listener, true);
            cleanups.push(() => target.removeEventListener(event, listener, true));
        }
        // Undo the outer hooks before the existing transform action wrappers.
        cleanups.unshift(() => {
            try { cancel(true); }
            finally { for (const restoreMethod of restore.reverse()) restoreMethod(); }
        });
    }

// ---- edit_events.js ----
    const editEventOriginals = new WeakMap();
    let selectionSyncGuards;

    function originalEditMethod(method) {
        return editEventOriginals.get(method) || method;
    }

    function editMethodSource(method, name, count) {
        if (typeof method !== 'function') return null;
        // Keep string contents intact while accepting development and minified
        // methods. Match the complete body before eliding any controller call.
        const source = Function.prototype.toString.call(method)
            .replace(/'([^'\\]*)'|"([^"\\]*)"|\s+/g, (_, single, double) =>
                single !== undefined || double !== undefined ? '"' + (single ?? double) + '"' : '');
        const match = /^([\w$]+)\(([\w$,]+)\)\{([\s\S]*)\}$/.exec(source);
        if (!match || match[1] !== name) return null;
        const args = match[2].split(',');
        if (args.length !== count || !args.every(arg => /^[a-zA-Z_$][\w$]*$/.test(arg))) return null;
        return {args, body: match[3].replace(/;$/, '')};
    }

    function stockCubeEdit(method, name, event, count) {
        const source = editMethodSource(method, name, count);
        if (!source) return null;
        const [element, hover, force] = source.args;
        const data = element === 'element' ? '{element}' : '{element:' + element + '}';
        const notification = 'this.dispatchEvent("' + event + '",' + data + ')';
        if (!source.body.endsWith(notification)) return null;
        const separator = source.body[source.body.length - notification.length - 1];
        if (separator !== ';' && separator !== ',' && separator !== '}') return null;
        const body = source.body.slice(0, -notification.length - (separator === '}' ? 0 : 1));
        if (name === 'updateVisibility') {
            return body === element + '.mesh.visible=' + element + '.visibility' ? 'stock' : null;
        }
        if (name === 'updateSelection') {
            const decl = /^let\{mesh(?::([\w$]+))?\}=/.exec(body);
            const mesh = decl?.[1] || 'mesh';
            const ready = decl?.[0] + element + ';';
            if (!decl || !body.startsWith(ready)) return null;
            const outline = mesh + '.outline';
            const paint = 'Modes.paint&&settings.outlines_in_paint_mode.value===';
            const constant = 'settings.constant_outlines.value&&!(' + element + 'instanceofTextureMesh)';
            const material = outline + '.material';
            const selected = element + '.selected';
            const recognized = material + '==Canvas.outlineMaterial||' + material + '==Canvas.outlineUnselectedMaterial';
            const setMaterial = material + '=' + selected + '?Canvas.outlineMaterial:Canvas.outlineUnselectedMaterial';
            const code = body.slice(ready.length);
            if (code === 'if(' + mesh + '&&' + outline + '){if(' + paint + 'false){' + outline +
                '.visible=false;}else{' + outline + '.visible=' + selected + ';}}' ||
                code === mesh + '&&' + outline + '&&(' + paint + '!1?' + outline + '.visible=!1:' + outline +
                '.visible=' + selected + ')') return 'legacy';
            if (code === 'if(' + mesh + '&&' + outline + '){if(' + paint + 'false){' + outline +
                '.visible=false;}else{' + outline + '.visible=' + selected + '||(' + constant + ');if(' + recognized + '){' +
                setMaterial + ';}}}' ||
                code === mesh + '&&' + outline + '&&(' + paint + '!1?' + outline + '.visible=!1:(' + outline +
                '.visible=' + selected + '||' + constant + ',(' + recognized + ')&&(' + setMaterial + ')))') return 'modern';
            return null;
        }
        if (name === 'updateHighlight') {
            const decl = /^(?:var|let|const)([\w$]+)=([\w$]+)\.mesh(;let|,)([\w$]+)=/.exec(body);
            if (!decl || decl[2] !== element) return null;
            const [, mesh, , , value] = decl;
            const attribute = mesh + '.geometry.attributes.highlight';
            const test = 'Settings.get("highlight_cubes")&&';
            const hovered = hover + '==' + element + '&&!Transformer.dragging';
            const selected = element + '.selected';
            const tail = '&&Modes.edit&&!' + force;
            const changed = attribute + '.array[0]!=' + value;
            const write = attribute + '.array.set(Array(' + attribute + '.count).fill(' + value + '))';
            const code = body.slice(decl[0].length);
            const minified = test + '(' + hovered + '||' + selected + ')' + tail + '?1:0';
            const minifiedWrite = changed + '&&(' + write + ',' + attribute + '.needsUpdate=!0)';
            if (code === '(' + test + '((' + hovered + ')||' + selected + ')' + tail +
                ')?1:0;if(' + changed + '){' + write + ';' + attribute + '.needsUpdate=true;}' ||
                code === minified + ';' + minifiedWrite || code === minified + ',' + minifiedWrite) return 'stock';
        }
        return null;
    }

    function stockEditDispatch(method) {
        const src = editMethodSource(method, 'dispatchEvent', 2);
        const prologue = /^(?:var|let)([\w$]+)=this\.events\[([\w$]+)\];if\(!\1\)return;/.exec(src?.body || '');
        if (!prologue || prologue[2] !== src.args[0]) return false;
        const list = prologue[1], data = src.args[1];
        const tail = src.body.slice(prologue[0].length);
        const indexed = /^for\(var([\w$]+)=0;\1</.exec(tail);
        if (indexed) {
            const i = indexed[1];
            return tail === 'for(var' + i + '=0;' + i + '<' + list + '.length;' + i + '++){' + list + '[' + i +
                '](' + data + ');}';
        }
        const forOf = /^let([\w$]+);for\(let([\w$]+)of/.exec(tail);
        if (!forOf) return false;
        const [, value, cb] = forOf;
        const start = 'let' + value + ';for(let' + cb + 'of' + list + ')';
        const call = value + '=' + cb + '(' + data + ')??' + value;
        return tail === start + '{' + call + ';}return' + value ||
            tail === start + call + ';return' + value;
    }

    function installEditEventGuards(cleanups, stats) {
        const controller = Cube.preview_controller;
        const dispatch = controller?.dispatchEvent;
        const project = activeProject;
        if (!controller || !project || typeof EventSystem === 'undefined' ||
            dispatch !== EventSystem.prototype.dispatchEvent || !stockEditDispatch(dispatch) ||
            Object.prototype.hasOwnProperty.call(controller, 'dispatchEvent')) return;
        const getSetting = Settings.get;
        const settingSource = editMethodSource(getSetting, 'get', 1);
        const stockGet = /^if\(([\w$]+)&&([\w$]+)\[\1\]\)(?:\{return\2\[\1\]\.value;\}|return\2\[\1\]\.value)$/
            .test(settingSource?.body || '');
        let active = true;
        stats.localDrags = stats.localVisibility = 0;

        function currentRecord(instance, wrapped, name, event, handler, element) {
            const mode = selectionWorkspace();
            if (!active || instance !== controller || Cube.preview_controller !== controller ||
                controller[name] !== wrapped || controller.dispatchEvent !== dispatch ||
                !mode || (name === 'updateVisibility' && mode !== 'edit')) return null;
            const listeners = controller.events?.[event];
            if (!Array.isArray(listeners) || listeners.length !== 1 || listeners[0] !== handler) return null;
            if (!stockSelectionTool(mode)) return null;
            // Leave independent render caches to their own notifications in
            // split views. Their last rendered state can differ between edits.
            const record = workspaceCache(mode)?.records.get(element);
            return record && record.mesh === element.mesh ? record : null;
        }

        const installed = Object.create(null);
        function install(name, event, count, handler, counter, unchanged) {
            stats[counter] ??= 0;
            const original = controller[name];
            const stock = stockCubeEdit(original, name, event, count);
            const own = Object.getOwnPropertyDescriptor(controller, name);
            if (!stock || !handler || (own ? !own.writable : !Object.isExtensible(controller))) return;
            function guarded(element, hover, force) {
                const method = own ? original : Object.getPrototypeOf(controller)?.[name];
                const record = method === original && currentRecord(this, guarded, name, event, handler, element);
                if (record && unchanged(record, element, record.mesh, stock, hover, force)) {
                    stats[counter]++;
                    return;
                }
                return method.apply(this, arguments);
            }
            editEventOriginals.set(guarded, original);
            installed[name] = () => controller[name] === guarded &&
                (own || Object.getPrototypeOf(controller)?.[name] === original);
            Object.defineProperty(controller, name, own ? {...own, value: guarded} :
                {value: guarded, writable: true, configurable: true});
            cleanups.push(() => {
                if (controller[name] !== guarded) return;
                if (own) Object.defineProperty(controller, name, own);
                else delete controller[name];
            });
        }
        cleanups.push(() => { active = false; });

        install('updateSelection', 'update_selection', 1, markSelection, 'skippedSelection',
            (record, element, mesh, stock) => {
                const outline = mesh.outline;
                const hidden = Modes.paint && settings.outlines_in_paint_mode?.value === false;
                if (!outline?.isLine || outline.parent !== mesh || outline.visible !== (!hidden && element.selected) ||
                    ('selected' in record && record.selected !== element.selected) ||
                    mesh.visible !== (record.active || record.native)) return false;
                if (Modes.edit && record.native !== !!(mesh.visible && (element.selected || outline.visible))) return false;
                if (hidden) return true;
                if (stock === 'legacy') return outline.material === Canvas.outlineMaterial;
                return settings.constant_outlines?.value === false &&
                    outline.material === (element.selected ? Canvas.outlineMaterial : Canvas.outlineUnselectedMaterial);
            });
        install('updateVisibility', 'update_visibility', 1,
            typeof markVisibility === 'function' ? markVisibility : markCubeDirty, 'skippedVisibility',
            (record, element, mesh) => mesh.visible === element.visibility &&
                mesh.visible === (record.active || record.native));
        install('updateHighlight', 'update_highlight', 3, markHighlight, 'skippedHighlight',
            (record, element, mesh, stock, hover, force) => {
                if (!stockGet || Settings.get !== getSetting || (hover != null && typeof hover !== 'object')) return false;
                const attribute = mesh.geometry?.attributes?.highlight;
                if (mesh.geometry !== record.geometry || !attribute || attribute.version !== record.highlight) return false;
                const value = Modes.edit && !force && (element.selected || (hover === element && !Transformer.dragging)) &&
                    getSetting.call(Settings, 'highlight_cubes') ? 1 : 0;
                if (attribute.array[0] !== value) return false;
                // The hover listener also tracks ownership of the old hover.
                // Keep that notification if selection changed the meaning of an
                // already lit vertex, even though the source attribute did not.
                return !hoverSession || (hoverSession.previous === element) === !!(value && !element.selected);
            });

        function compatible(event, fn, name) {
            const listeners = controller.events?.[event];
            return installed[name]?.() &&
                listeners?.length === 1 && listeners[0] === fn;
        }

        function workspaceCache(mode) {
            if (!active || !state.enabled || Project !== project || activeProject !== project ||
                Cube.preview_controller !== controller ||
                controller.dispatchEvent !== dispatch || Project.EditSession || renderers.size !== 1) return;
            const binding = renderers.get(Preview.selected?.renderer);
            const cache = binding?.cache;
            if (binding?.usingBuffers && cache && !cache.rebuild && !cache.removed.size &&
                cache.workspace === mode && cache.mode === project.view_mode &&
                cache.root === project.model_3d && cache.records.size === project.elements.length) return cache;
        }

        const editCache = () => selectionWorkspace() === 'edit' && workspaceCache('edit');
        const stableSelection = () => stockGet && Settings.get === getSetting &&
            compatible('update_selection', markSelection, 'updateSelection') &&
            compatible('update_highlight', markHighlight, 'updateHighlight');
        function selectionCache() {
            const mode = selectionWorkspace();
            const cache = mode && stableSelection() && !settings.constant_outlines?.value &&
                stockSelectionTool(mode) && workspaceCache(mode);
            // Edit-mode overlay batches track selected lines separately.
            // The fast edit scan assumes selection switches the body slot.
            if (mode !== 'edit' || !cache?.modeSelection) return cache;
        }
        selectionSyncGuards = selectionCache;
        cleanups.push(() => { if (selectionSyncGuards === selectionCache) selectionSyncGuards = null; });

        // Only while the built-in module applies an existing selection's
        // transform. Do not replace its movement, snapping or undo logic.
        const module = typeof TransformerModule !== 'undefined' && TransformerModule.modules?.edit;
        const originalMove = module?.onMove;
        const selection = window.updateSelection;
        const selectionSource = String(selection);
        const moveSource = String(originalMove);
        const resize = Cube.prototype.resize;
        const stockResize = ['mapAutoUV', 'updateGeometry', 'TickUpdates.selection'].every(k => String(resize).includes(k));
        if (module && typeof selection === 'function' && typeof updateNslideValues === 'function' &&
            Object.getOwnPropertyDescriptor(window, 'updateSelection')?.writable &&
            Object.getOwnPropertyDescriptor(module, 'onMove')?.writable &&
            ['Project.elements.forEach', 'updateSelection', 'update_selection', 'updatePivotMarker'].every(k => selectionSource.includes(k)) &&
            ['previous_value', 'move_tool', 'resize_tool', 'cube_size_limiter', 'updateSelection()', 'rotate_tool']
                .every(k => moveSource.includes(k))) {
            let previewBulk;
            const positions = Canvas.updatePositions;
            const stockStretch = BarItems.stretch_tool && moveSource.includes('oldStretch') &&
                moveSource.includes('Canvas.updatePositions()') && String(positions).includes('TickUpdates.selection') &&
                String(positions).includes('element_aspects') && String(positions).includes('updateNslideValues()');
            function localMove(context) {
                if (this === module && previewBulk?.(context)) return;
                const tool = Toolbox.selected;
                const stretch = stockStretch && tool === BarItems.stretch_tool && Canvas.updatePositions === positions &&
                    state.settings.bulk_transform && !BarItems.mirror_modeling?.value && !BarItems.proportional_editing?.value;
                const cache = this === module && module.onMove === localMove && Transformer.dragging &&
                    (stretch || tool === BarItems.move_tool || (tool === BarItems.resize_tool && stockResize)) && editCache();
                if (!cache) return originalMove.apply(this, arguments);
                const save = Undo.current_save;
                const selected = Project.selected_elements;
                if (window.updateSelection !== selection || TickUpdates.selection ||
                    !save?.elements || !selected.length || Group.first_selected || save.outliner ||
                    settings.constant_outlines?.value || !compatible('update_selection', markSelection, 'updateSelection') ||
                    !compatible('update_highlight', markHighlight, 'updateHighlight') || tool.onCanvasMouseMove ||
                    !selected.every(c => {
                        const record = cache.records.get(c);
                        // Pointer-down can change selection before the next draw.
                        return c.selected && !c.locked && save.elements[c.uuid] && record && record.mesh === c.mesh &&
                            (tool !== BarItems.resize_tool || c.resize === resize) &&
                            record.mesh.outline?.visible && (record.native || cache.dirty.has(c));
                    })) {
                    return originalMove.apply(this, arguments);
                }
                const before = selected.slice();
                function refresh() {
                    if (window.updateSelection === refresh) window.updateSelection = selection;
                    // Cube.resize queues a selection refresh after updating
                    // geometry, even when the actual selection is unchanged.
                    const resized = tool === BarItems.resize_tool && TickUpdates.selection === true;
                    if (arguments.length || editCache() !== cache || Toolbox.selected !== tool ||
                        (TickUpdates.selection && !resized) || Group.first_selected ||
                        selected !== Project.selected_elements || selected.length !== before.length ||
                        before.some((c, i) => c !== selected[i] || !c.selected || c.locked)) {
                        return selection.apply(this, arguments);
                    }
                    // The stock onEnd still reconciles the complete UI once.
                    // Keep numeric feedback, bounds, UVs and gizmos live.
                    stats.localDrags++;
                    if (resized) delete TickUpdates.selection;
                    if (!stretch) updateNslideValues();
                    Format.cube_size_limiter?.updateBoxMarker?.();
                    Canvas.updatePivotMarker();
                    Transformer.updateSelection();
                    if (tool === BarItems.resize_tool || selected.some(c => c.autouv === 2)) TickUpdates.UVEditor = true;
                    for (const preview of Preview.all) preview.updateAnnotations?.();
                }
                if (stretch) {
                    // A stretch updates only local geometry. The host already
                    // refreshes the numeric inputs in updatePositions. Avoid
                    // queuing a second, project-wide selection scan per tick.
                    return withBulkMethod(Canvas, 'updatePositions', function() {
                        if (this !== Canvas || arguments.length || Toolbox.selected !== tool ||
                            Undo.current_save !== save) return positions.apply(this, arguments);
                        const result = positions.call(this, true);
                        refresh();
                        return result;
                    }, () => originalMove.apply(this, arguments));
                }
                window.updateSelection = refresh;
                try {
                    return originalMove.apply(this, arguments);
                } finally {
                    if (window.updateSelection === refresh) window.updateSelection = selection;
                }
            }
            module.onMove = localMove;
            cleanups.push(() => { if (module.onMove === localMove) module.onMove = originalMove; });
            if (typeof installBulkTransform === 'function') {
                previewBulk = installBulkTransform(cleanups, stats, module, originalMove, editCache, stockResize && resize, stableSelection);
                const delegates = installTransformActions(cleanups, stats, editCache);
                installSizeSliders(cleanups, stats, editCache, delegates);
            }
        }

        // Undo restores the affected elements through updateAll, then asks
        // Canvas to repeat visibility on the entire project. Narrow only
        // matching in-place saves. Add/delete, hierarchy and remote changes
        // retain the native refresh.
        const undo = typeof Undo !== 'undefined' && Undo;
        const load = undo?.loadSave, visibility = Canvas.updateVisibility;
        if (!undo || !String(load).includes('.load(') ||
            !String(visibility).includes('Outliner.elements') || !String(visibility).includes('visibility:') ||
            !Object.getOwnPropertyDescriptor(Canvas, 'updateVisibility')?.writable ||
            !Object.isExtensible(undo)) return;
        const own = Object.getOwnPropertyDescriptor(undo, 'loadSave');
        if (own && !own.writable) return;
        function loadLocal(save, reference, mode) {
            const cache = this === undo && undo.loadSave === loadLocal && !mode && editCache();
            if (!cache || !save?.elements || !reference?.elements || !compatible('update_visibility', markVisibility, 'updateVisibility') ||
                Canvas.updateVisibility !== visibility || save.groups?.length || reference.groups?.length ||
                save.outliner || reference.outliner || save.textures || reference.textures || save.uv_mode || reference.uv_mode ||
                !String(save.load).includes('updateVisibility()')) return load.apply(this, arguments);
            const ids = Object.keys(save.elements);
            if (!ids.length || ids.length !== Object.keys(reference.elements).length) return load.apply(this, arguments);
            const elements = [];
            for (const id of ids) {
                const element = OutlinerNode.uuids[id];
                if (!reference.elements[id] || !cache.records.has(element)) return load.apply(this, arguments);
                elements.push(element);
            }
            function localVisibility() {
                if (Canvas.updateVisibility === localVisibility) Canvas.updateVisibility = visibility;
                if (arguments.length || editCache() !== cache || elements.some(c => cache.records.get(c)?.mesh !== c.mesh)) {
                    return visibility.apply(this, arguments);
                }
                stats.localVisibility++;
                Canvas.updateView({elements, element_aspects: {visibility: true}});
            }
            Canvas.updateVisibility = localVisibility;
            try {
                return load.apply(this, arguments);
            } finally {
                if (Canvas.updateVisibility === localVisibility) Canvas.updateVisibility = visibility;
            }
        }
        Object.defineProperty(undo, 'loadSave', own ? {...own, value: loadLocal} :
            {value: loadLocal, configurable: true, writable: true});
        cleanups.push(() => {
            if (undo.loadSave !== loadLocal) return;
            if (own) Object.defineProperty(undo, 'loadSave', own);
            else delete undo.loadSave;
        });
    }

// ---- renderer.js ----
    // Each WebGL context owns its update ranges. Three r129 consumes a
    // BufferAttribute's single updateRange on the first renderer that sees it.
    const renderers = new Map();
    let activeProject = null;
    let hoverSession = null;
    let previewScheduler = null;
    let cameraStats = null;
    let editStats = null;
    let uvDragWrite = null, uvDragFinish = null, uvDragPreview = null, bufferViewListener = null;
    let uvDragFrame = null;
    let paintNativeTarget = null;

    function setPaintNativeTarget(element) {
        const next = state.enabled && Modes.paint && Project === activeProject &&
            element instanceof Cube && element.mesh ? element : null;
        if (next === paintNativeTarget) return;
        const previous = paintNativeTarget;
        paintNativeTarget = next;
        for (const {cache} of renderers.values()) {
            if (!cache || cache.project !== Project || cache.workspace !== 'paint' || cache.rebuild) continue;
            // A hit transition masks two index slots, not their vertex data.
            // Independent controller changes in dirty still take precedence.
            if (previous && cache.records.has(previous)) cache.selectionDirty.add(previous);
            if (next && cache.records.has(next)) cache.selectionDirty.add(next);
        }
        previewScheduler?.wake();
    }

    function installPaintLocalRestore() {
        if (typeof Painter !== 'object' || !Painter) return;
        const cleanup = [];
        let active = false;
        const compact = fn => typeof fn === 'function' ? Function.prototype.toString.call(fn).replace(/\s+/g, '') : '';

        function patchMethod(key, accepts, after) {
            const descriptor = Object.getOwnPropertyDescriptor(Painter, key);
            const original = descriptor?.value;
            if (!descriptor?.writable || typeof original !== 'function' || !accepts(compact(original))) return false;
            function wrapped() {
                let succeeded = false;
                try {
                    const result = active && key === 'movePaintToolCanvas' && hoverSession && !arguments[1]
                        ? hoverSession.paintStroke(arguments[0], () => original.apply(this, arguments))
                        : original.apply(this, arguments);
                    succeeded = true;
                    return result;
                } finally {
                    safe(() => after(succeeded));
                }
            }
            Object.defineProperty(Painter, key, {...descriptor, value: wrapped});
            cleanup.push(() => {
                if (Painter[key] === wrapped) Object.defineProperty(Painter, key, descriptor);
            });
            return true;
        }

        const started = patchMethod('startPaintToolCanvas', code =>
            code.includes('getCanvasToolPixelCoords(') && code.includes('startPaintTool('), succeeded => {
                const element = Painter.current?.element;
                active = succeeded && !Painter.paint_stroke_canceled && !!Undo.current_save &&
                    element instanceof Cube && !!element.faces?.[Painter.current.face];
                setPaintNativeTarget(active ? element : null);
            });
        const moved = patchMethod('movePaintToolCanvas', code =>
            code.includes('getCanvasToolPixelCoords(') && code.includes('movePaintTool('), succeeded => {
                if (!active) return;
                if (!succeeded || !Undo.current_save || Painter.paint_stroke_canceled) {
                    active = false;
                    setPaintNativeTarget(null);
                    return;
                }
                const element = Painter.current?.element;
                setPaintNativeTarget(element instanceof Cube && element.faces?.[Painter.current.face] ? element : null);
            });
        const stopped = patchMethod('stopPaintTool', code =>
            code.includes('Undo.finishEdit(') && code.includes('updateChangesAfterEdit('), () => {
                if (!active) return;
                active = false;
                setPaintNativeTarget(null);
            });

        if (!(started && moved && stopped)) {
            active = false;
            setPaintNativeTarget(null);
            while (cleanup.length) cleanup.pop()();
            return;
        }
        function cancelStroke() {
            if (!active) return;
            active = false;
            try {
                // Blockbench registers pointerup for paint strokes, but a
                // pointercancel or window blur may omit that native stop.
                // Finish through its own cleanup path before releasing the
                // local native Mesh route.
                safe(() => Painter.stopPaintToolCanvas());
            } finally {
                setPaintNativeTarget(null);
            }
        }
        function hidden() {
            if (document.hidden) cancelStroke();
        }
        document.addEventListener('pointercancel', cancelStroke, true);
        document.addEventListener('visibilitychange', hidden);
        window.addEventListener('blur', cancelStroke);
        bufferListeners.push(() => {
            cancelStroke();
            document.removeEventListener('pointercancel', cancelStroke, true);
            document.removeEventListener('visibilitychange', hidden);
            window.removeEventListener('blur', cancelStroke);
            setPaintNativeTarget(null);
            while (cleanup.length) cleanup.pop()();
        });
    }

    // At very high submission rates Chromium can collect many fast draws
    // and block a later WebGL call for several milliseconds. Only flush
    // during a measured burst at rest. Never wait on a fence or skip a draw.
    class StaticSubmissions {
        constructor() {
            this.inverse = new THREE.Matrix4();
            this.projection = new THREE.Matrix4();
            this.flushes = 0;
        }

        submitted(renderer, camera, start) {
            const end = performance.now();
            if (this.camera !== camera || !sameViewMatrix(this.inverse, camera.matrixWorldInverse) ||
                !this.projection.equals(camera.projectionMatrix) || start - this.last > 16) {
                this.camera = camera;
                this.inverse.copy(camera.matrixWorldInverse);
                this.projection.copy(camera.projectionMatrix);
                this.until = 0;
                this.windowStart = end;
                this.fast = this.slow = 0;
            } else if (end >= this.until) {
                if (end - this.windowStart > 200) {
                    this.windowStart = end;
                    this.fast = this.slow = 0;
                }
                const ms = end - start;
                if (ms < 1) this.fast++;
                if (ms >= 3) this.slow++;
                if (this.slow >= 3 && this.fast >= 48) this.until = end + 1500;
            }
            if (end < this.until) {
                const gl = renderer.getContext();
                if (typeof gl?.flush === 'function') {
                    gl.flush();
                    this.flushes++;
                }
            }
            this.last = end;
        }
    }

    // At uncapped rates a fixed 16 checks per draw can poll the entire
    // model several times a second. Scale only the fallback scan. Retain
    // at least half the coverage per pass, including back-to-back draws.
    function auditLimit(owner, count) {
        if (count <= 16 || state.settings?.adaptive_render !== false) return 16;
        const now = performance.now();
        const elapsed = now - owner.lastAuditTime;
        owner.lastAuditTime = now;
        if (!(elapsed >= 0 && elapsed < 2)) return 16;
        return Math.max(8, Math.ceil(elapsed * 8));
    }

    function canRenderBuffers(binding, scene, camera) {
        const renderer = binding.renderer;
        const mode = Mode.selected?.id;
        return state.enabled && Project === activeProject && Project && Project.model_3d &&
            scene === Canvas.scene && camera === binding.preview.camera &&
            supportedModelPath(mode, scene, Project.model_3d) && scene.autoUpdate && !scene.overrideMaterial &&
            scene.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
            scene.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
            !renderer.getRenderTarget() && !renderer.shadowMap.enabled &&
            // withoutGizmos hides outlines, grids and marker nodes without
            // controller events. Render that transient pass from the real tree.
            typeof Transformer.was_visible === 'undefined';
    }

    function releaseBuffers(binding) {
        cancelScaleDraw(binding);
        clearInactiveModes(binding);
        if (binding.cache) binding.cache.dispose();
        binding.cache = null;
        binding.lastView = null;
    }

    function prepareRenderView(binding, scene, audit = true, scaleBulk = null) {
        let cache = binding.cache;
        if (!scaleBulk && cache && cache.workspace !== Mode.selected?.id) {
            rotateModeCache(binding, scene, Mode.selected?.id);
            cache = binding.cache;
        }
        const resuming = cache?.resuming;
        if (resuming) cache.resuming = false;
        if (!cache || cache.root !== Project.model_3d || cache.scene !== scene ||
            (resuming && !resumeModeCache(cache)) || !cache.prepare(audit && !resuming)) {
            // Slider input may only submit the current cache. Let the normal
            // preview handle changed layout and any required rebuild.
            if (scaleBulk) return;
            const merged = cache?.merged && cache.workspace === Mode.selected?.id && cache.project === Project
                ? {bodyBuilds: cache.merged.bodyBuilds, outlineBuilds: cache.merged.outlineBuilds} : null;
            // The old cache has already failed validation and cannot render
            // this view. Free it before allocating another full set of pages.
            if (cache) {
                releaseBuffers(binding);
                cache = null;
            }
            const next = new ModelBuffers(Project, scene, binding.renderer);
            if (next.merged && merged) Object.assign(next.merged, merged);
            try {
                next.build();
                if (!next.prepare()) throw new Error('Model changed during VBO build');
            } catch (error) {
                next.dispose();
                throw error;
            }
            binding.cache = cache = next;
        } else if (resuming && editStats) editStats.modeReuses++;
        // Resolve the draw list before checking for external translucency.
        // A textured selection can have thousands of native outline nodes
        // but only one body and one outline in the actual render list.
        let batches = cache.pages.size && cache.chooseBatches(binding.renderer, binding.preview.camera);
        if (cache.bulkActive) batches += cache.selectionDraws;
        const needsOrder = cache.orderedOnly && cache.batchedMaterials.has(cache.orderedOnly) && !cache.bulkActive;
        const conflict = needsOrder || (cache.transparentOrders.size && cache.hasOrderConflict(cache.view, binding.preview.camera));
        binding.fallback = !cache.pages.size ? 'no_compatible_pages' : needsOrder ? 'ordered_texture' :
            conflict ? 'transparent_object' : null;
        binding.usingBuffers = !binding.fallback;
        if (conflict) {
            cache.bulkActive = false;
            batches = cache.pages.size;
        }
        if (scaleBulk && (!cache.bulkActive || cache.bulk !== scaleBulk || !binding.usingBuffers)) return;
        if (binding.usingBuffers && (state.settings?.frustum_culling || cache.culler)) {
            const culler = cache.culler ??= new ViewFrustum(cache);
            culler.forward = cache.view.onBeforeRender;
            cache.view.onBeforeRender = culler.submit;
        }
        if (binding.preview === Preview.selected && (state.usingBuffers !== binding.usingBuffers ||
            state.last_cube_count !== cache.records.size || state.last_chunk_count !== batches)) {
            state.usingBuffers = binding.usingBuffers;
            state.last_cube_count = cache.records.size;
            state.last_chunk_count = batches;
            updateFloatingWidget();
        }
        return binding.usingBuffers ? cache.view : scene;
    }

    function installPreviewRenderer(preview) {
        const renderer = preview.renderer;
        if (!renderer || typeof renderer.render !== 'function' || renderers.has(renderer)) return;
        const original = renderer.render;
        const binding = {renderer, preview, original, cache: null, lastView: null};
        binding.render = function(scene, camera, ...args) {
            if (binding.disabled || binding.rendering) return original.apply(this, arguments);
            // The host's RAF is usually registered before the mouse event.
            // Consume the pending sample here to avoid a frame of UV lag.
            if (uvDragFrame && scene === Canvas.scene) uvDragFrame();
            // An external update can already contain the dragged UVs. End
            // the uniform shift before prepare() copies those slots.
            if (uvDragPreview && scene === Canvas.scene && uvDragPreview.cache.dirty.size) uvDragPreview.sync();
            let view = scene;
            binding.lastView = null;
            const scaleDraw = binding.scaleDraw;
            const scaleRevision = scaleDraw?.revision;
            const immediate = scaleDraw?.drawing;
            const schedule = binding.schedule;
            const scheduled = !immediate && schedule?.inside && Mode.selected?.id === 'edit' &&
                scene === Canvas.scene && camera === preview.camera;
            if (!immediate && hoverSession && scene === Canvas.scene && camera === preview.camera &&
                !renderer.getRenderTarget() && !scene.overrideMaterial) hoverSession.flushNavigation(preview);
            try {
                if (canRenderBuffers(binding, scene, camera)) {
                    if (scheduled && schedule.skip(camera)) return;
                    view = prepareRenderView(binding, scene, !immediate && (!scheduled || !schedule.audited),
                        immediate ? scaleDraw.bulk : null);
                    if (!view) return;
                } else if (immediate) {
                    return;
                } else if (binding.cache && scene === Canvas.scene && camera === preview.camera &&
                    !renderer.getRenderTarget() && !scene.overrideMaterial) {
                    // An unsupported pass may change data outside the edit controller.
                    if (typeof Transformer.was_visible === 'undefined') {
                        binding.cache.rebuild = true;
                    }
                    binding.usingBuffers = false;
                    binding.fallback = 'native_pass';
                    if (binding.preview === Preview.selected && state.usingBuffers) {
                        state.usingBuffers = false;
                        updateFloatingWidget();
                    }
                }
            } catch (error) {
                console.error('[MCMO] VBO 缓存创建失败，已恢复原生渲染', error);
                restoreModel(true);
                quick('VBO 缓存创建失败，已恢复原生渲染');
                if (immediate) return;
                view = scene;
            }
            // An offscreen pass, screenshot or temporary fallback cannot
            // see the editable batch's private UV uniform. Bring the source
            // attributes up to date before handing it to the host.
            if (uvDragPreview && scene === Canvas.scene && (view === scene ||
                !binding.cache?.bulkActive || binding.cache.bulk !== uvDragPreview.bulk)) uvDragPreview.sync();
            binding.rendering = true;
            try {
                const continuous = view !== scene && binding.cache.workspace === 'edit' && state.settings?.adaptive_render === false &&
                    preview === Preview.selected && renderers.size === 1 && !renderer.xr?.isPresenting &&
                    typeof renderer.getContext === 'function' && !Transformer.dragging && !Undo.current_save;
                const start = continuous ? performance.now() : 0;
                const result = original.call(this, view, camera, ...args);
                if (continuous && binding.cache?.view === view) {
                    (binding.cache.submissions ??= new StaticSubmissions()).submitted(renderer, camera, start);
                } else if (binding.cache?.submissions) {
                    binding.cache.submissions.camera = null;
                }
                if (view !== scene && !immediate) binding.lastView = view;
                if (!immediate && previewScheduler?.inTick) previewScheduler.drewTick = true;
                if (scheduled) schedule.submitted();
                else if (schedule) schedule.wake();
                if (scaleDraw && view !== scene && view === binding.cache?.view && binding.scaleDraw === scaleDraw &&
                    binding.cache?.bulkActive && binding.cache.bulk === scaleDraw.bulk && scaleDraw.bulk.sliderPreview) {
                    scaleDraw.submitted = scaleRevision;
                    if (immediate && editStats) editStats.scaleImmediateDraws++;
                }
                return result;
            } finally {
                if (binding.cache?.animatedFrame) binding.cache.animatedFrame = false;
                binding.rendering = false;
            }
        };
        renderer.render = binding.render;

        // Newer builds also walk model_3d in a separate CSS pass. Use the
        // matching view only for the pass that follows this WebGL render.
        const css = preview.css_renderer;
        if (css && typeof css.render === 'function') {
            const cssCamera = safe(() => attachEmptyCSSCamera(preview, css));
            binding.restoreCSSCamera = cssCamera?.dispose;
            binding.css = css;
            binding.cssOriginal = css.render;
            binding.cssRender = function(scene, camera, ...args) {
                if (binding.schedule?.skipCSS && scene === Canvas.scene && camera === preview.camera) return;
                const view = binding.lastView;
                binding.lastView = null;
                if (view && scene === Canvas.scene && camera === preview.camera && !binding.disabled) {
                    if (this === css && preview.css_renderer === css && css.render === binding.cssRender &&
                        args.length === 1 && args[0] === (preview === Preview.selected) &&
                        cssCamera?.skip(view, camera)) return;
                    return binding.cssOriginal.call(this, view, camera, ...args);
                }
                return binding.cssOriginal.apply(this, arguments);
            };
            css.render = binding.cssRender;
        }
        if (renderers.size) {
            uvDragPreview?.sync();
            invalidateInactiveModes();
        }
        renderers.set(renderer, binding);
        previewScheduler?.attach(binding);
        hoverSession?.attach(binding);
    }

    function uninstallPreviewRenderer(binding) {
        binding.disabled = true;
        binding.schedule?.dispose();
        binding.stopHover?.();
        binding.restoreCSSCamera?.();
        const {renderer, css} = binding;
        if (renderer.render === binding.render) renderer.render = binding.original;
        if (css && css.render === binding.cssRender) css.render = binding.cssOriginal;
        releaseBuffers(binding);
        renderers.delete(renderer);
    }

    function syncPreviews() {
        if (!state.enabled) return;
        const audit = !previewScheduler?.inTick || previewScheduler.audit;
        if (previewScheduler) previewScheduler.inTick = false;
        for (const preview of Preview.all) {
            if (preview.canvas && preview.canvas.isConnected) installPreviewRenderer(preview);
        }
        for (const binding of renderers.values()) {
            if (!Preview.all.includes(binding.preview) || binding.preview.renderer !== binding.renderer ||
                !binding.preview.canvas.isConnected) uninstallPreviewRenderer(binding);
            else binding.flushGizmo?.();
        }
        if (audit || hoverSession?.dirty.size) hoverSession?.prepare(true);
    }

    function getBufferStats() {
        const binding = renderers.get(Preview.selected?.renderer);
        const cache = binding && binding.cache;
        const selectionCubes = binding?.usingBuffers ? cache?.selectionCubes || 0 : 0;
        const bulkActive = !!(binding?.usingBuffers && cache?.bulkActive);
        const activeCubes = cache && binding.usingBuffers ? cache.activeCount + selectionCubes - cache.modeFallbacks : 0;
        const activeOutlines = binding?.usingBuffers && cache.modeSelection ?
            cache.modeSelection.entries.size - (cache.merged ? 0 : cache.modeFallbacks) : 0;
        return {
            cachedCubes: cache ? cache.records.size : 0,
            merged: binding?.usingBuffers && cache?.merged ? {
                ...cache.merged, meshes: bulkActive ? 1 : cache.drawCount, cubes: cache.activeCount - cache.modeFallbacks
            } : null,
            activeCubes,
            selectionCubes: selectionCubes + activeOutlines,
            selectionDraws: selectionCubes || activeOutlines ? cache.selectionDraws : 0,
            bulkActive,
            nativeLocators: cache?.locators?.size || 0,
            renderFallback: cache && !binding.usingBuffers ? binding.fallback : null,
            // Model/pivot changes and camera-only rows have separate lifetimes.
            bulkUploads: cache?.bulk?.uploads || 0,
            bulkViewUpdates: cache?.bulk?.viewRows.version || 0,
            staticFlushes: cache?.submissions?.flushes || 0,
            inactiveModes: binding?.inactive ? Array.from(binding.inactive.keys()) : [],
            culling: cache?.culler ? {...cache.culler.stats} : null,
            paintGrid: cache?.paintGrid ? {...cache.paintGrid.stats} : null,
            paintTarget: cache?.workspace === 'paint' && binding.usingBuffers &&
                cache.nativeCubes.has(paintNativeTarget?.mesh) ? paintNativeTarget.uuid : null,
            edits: editStats ? {...editStats} : null,
            nativeCubes: cache ? cache.cubeCount - activeCubes : 0,
            usingBuffers: !!(cache && binding.usingBuffers),
            batches: bulkActive && !selectionCubes ? cache.selectionDraws : (cache?.drawCount ?? cache?.pages.size ?? 0),
            bufferPages: cache?.pages.size || 0,
            views: renderers.size,
            vuePanels: typeof panelCleanup === 'function',
            scheduler: previewScheduler ? {...previewScheduler.stats, ...cameraStats} : null,
            camera: cameraStats ? {...cameraStats} : null,
            hover: hoverSession ? {...hoverSession.stats} : null
        };
    }

    function markBuffersStale() {
        hoverSession?.reset();
        for (const binding of renderers.values()) {
            clearInactiveModes(binding);
            if (binding.cache) binding.cache.rebuild = true;
        }
    }

    function markGridDirty({element}) {
        // Grid changes never alter the picking bounds. The incoming mode
        // validates the actual grid attachment when it resumes its pages.
        for (const {cache} of renderers.values()) {
            if (cache?.paintGrid && !cache.rebuild && cache.workspace === Mode.selected?.id) cache.dirty.add(element);
        }
    }

    function markCubeDirty({element}) {
        if (!element) return;
        hoverSession?.dirty.add(element);
        for (const binding of renderers.values()) {
            const {cache} = binding;
            if (binding.inactive?.size) clearInactiveModes(binding);
            if (!cache || cache.rebuild) continue;
            cache.removed.delete(element);
            cache.dirty.add(element);
        }
    }

    function markCubeUV(event) {
        const cube = event.element;
        if (!uvDragWrite?.has(cube)) return markCubeDirty(event);
        // In a stock UV drag only the UV attribute changes. The native Mesh
        // and the editable page (possibly masked by selection) both stay live.
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const r = cache.records.get(cube), mesh = cube.mesh;
            const uv = mesh?.geometry?.attributes.uv;
            if (!r || r.mesh !== mesh || cache.merged || cache.paintGrid || cache.workspace !== 'edit' ||
                mesh.geometry !== r.geometry || mesh.material !== r.page.mesh.material || uv !== r.uvAttr ||
                uv?.array?.length !== VERTICES_PER_CUBE * 2 || !(uv.array instanceof Float32Array)) {
                cache.dirty.add(cube);
                continue;
            }
            r.page.writeSlot('uv', r.slot, uv.array);
            const bulk = cache.bulk;
            const entry = bulk?.lookup.get(cube);
            if (entry) writeAttribute(bulk.body.geometry.attributes.uv, entry.slot, uv.array);
            r.uv = uv.version;
            if (editStats) editStats.uvSlots++;
        }
    }

    function markVisibility({element}) {
        if (!element) return;
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const record = cache.records.get(element);
            if (record && (record.mesh !== element.mesh || record.mesh.visible !== (record.active || record.native))) {
                cache.dirty.add(element);
            }
        }
    }

    function invalidateElements(elements) {
        if (!Array.isArray(elements)) return markBuffersStale();
        // Explicit invalidation also covers direct writes to attribute arrays
        // where no Three.js version counter changed.
        if (elements.some(element => element instanceof Cube && element.mesh)) {
            for (const {cache} of renderers.values()) if (cache?.merged) cache.rebuild = true;
        }
        for (const element of elements) {
            if (element instanceof Cube && element.mesh) markCubeDirty({element});
        }
    }

    function removeCachedCube({element}) {
        invalidateInactiveModes();
        if (hoverSession?.index || hoverSession?.modeIndex || hoverSession?.elements || hoverSession?.dirty.size) hoverSession.reset();
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            cache.dirty.delete(element);
            cache.selectionDirty.delete(element);
            cache.removed.add(element);
        }
    }

    // A stock delete records the entire outliner even if only a single
    // Cube disappeared. Reuse the page slots only when the native snapshot
    // and controller removals agree and no group changed.
    function reuseDeletedSlots(event, aspects) {
        if (event.message !== 'Delete outliner selection' || event.remote || !aspects?.outliner ||
            aspects.elements?.length !== 0 || aspects.groups?.length !== 0 || aspects.textures ||
            Project.EditSession || !Undo.index) return false;
        const entry = Undo.history[Undo.index - 1];
        if (entry?.action !== event.message || entry.before?.aspects !== aspects ||
            !Array.isArray(entry.before.groups) || entry.before.groups.length || !entry.before.elements ||
            !entry.post?.elements || Object.keys(entry.post.elements).length) return false;
        const count = Object.keys(entry.before.elements).length;
        if (!count) return false;
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            if (cache.merged || cache.project !== Project || cache.removed.size !== count ||
                cache.elementCount !== Project.elements.length + count) return false;
            for (const cube of cache.removed) {
                const record = cache.records.get(cube);
                if (!record || record.mesh.parent || !entry.before.elements[cube.uuid] ||
                    Project.nodes_3d[cube.uuid]) return false;
            }
        }
        return true;
    }

    function markHighlight({element}) {
        hoverSession?.observeHighlight(element);
        // BB emits this for every Cube on hover, even when the byte is unchanged.
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const record = cache.records.get(element);
            if (record) syncHighlight(cache, element, record);
        }
    }

    function syncHighlight(cache, element, record) {
        const attribute = record.mesh.geometry.attributes.highlight;
        if (attribute?.version === record.highlight) return;
        if (record.mesh.geometry !== record.geometry || !attribute || attribute.itemSize !== 1 ||
            attribute.array?.length !== VERTICES_PER_CUBE || !(attribute.array instanceof Uint8Array)) {
            cache.dirty.add(element);
            return;
        }
        // Hover is a byte change. Keep independent geometry edits dirty.
        if (record.active) record.page.writeSlot('highlight', record.slot, attribute.array);
        if (cache.bulk && (cache.bulk.textured ||
            (cache.bulk.revision === cache.nativeCubeRevision && !cache.selectionDirty.has(element)))) {
            const entry = cache.bulk.lookup.get(element);
            if (entry) writeAttribute(cache.bulk.body.geometry.attributes.highlight, entry.slot, attribute.array);
        }
        record.highlight = attribute.version;
        previewScheduler?.wake();
    }

    function markSelection({element}) {
        for (const {cache} of renderers.values()) {
            if (!cache || cache.rebuild) continue;
            const record = cache.records.get(element);
            if (!record) continue;
            const mesh = record.mesh;
            const native = mesh.visible && cache.needsNative(element, mesh);
            if (native !== record.native) cache.selectionDirty.add(element);
            else if (cache.modeSelection) cache.modeSelection.track(record, element.selected);
        }
    }

    function replayEdit(event) {
        const entry = event?.entry;
        if (entry?.type === 'selection') return;
        const before = entry?.before, after = entry?.post;
        // Native bitmap undo refreshes faces and UVs through the controllers.
        // Keep the pages and let those notifications update the affected slots.
        if (bitmapOnlyEdit(before?.aspects) && bitmapOnlyEdit(after?.aspects)) return;
        // Blockbench updates the restored Mesh through its controller. Only
        // reuse existing slots when the same elements remain in the model.
        if (!before?.elements || !after?.elements || before.outliner || after.outliner ||
            before.groups?.length || after.groups?.length || before.textures || after.textures ||
            before.uv_mode || after.uv_mode) return markBuffersStale();
        const ids = Object.keys(before.elements);
        if (ids.length !== Object.keys(after.elements).length) return markBuffersStale();
        for (const id of ids) {
            const element = OutlinerNode.uuids[id];
            if (!after.elements[id] || !element) return markBuffersStale();
            if (element instanceof Cube) markCubeDirty({element});
        }
    }

    function registerBufferEvents() {
        const on = (target, event, callback) => listen(target, event, callback, bufferListeners);
        const controller = Cube.preview_controller;
        on(controller, 'setup update_geometry update_transform update_faces', markCubeDirty);
        on(controller, 'update_uv', markCubeUV);
        on(controller, 'update_painting_grid', markGridDirty);
        on(controller, 'update_visibility', markVisibility);
        on(controller, 'remove', removeCachedCube);
        if (Group.preview_controller) on(Group.preview_controller, 'update_transform', () => {
            hoverSession?.invalidateBounds();
            previewScheduler?.wake();
        });
        on(controller, 'update_highlight', markHighlight);
        on(controller, 'update_selection', markSelection);
        on(Blockbench, 'render_frame', syncPreviews);
        on(Blockbench, 'display_animation_frame', () => {
            for (const {cache} of renderers.values()) {
                if (cache?.workspace === 'animate' && !cache.rebuild) cache.animatedFrame = true;
            }
        });
        installPaintLocalRestore();
        on(Blockbench, 'undo redo', replayEdit);
        on(Blockbench, 'select_mode', switchWorkspace);
        on(Blockbench, 'change_view_mode', markBuffersStale);
        const visibilityChanged = event => {
            // The stock full-list refresh has already visited each controller.
            if (Array.isArray(event?.elements) && event.elements !== Project.elements) {
                for (const element of event.elements) markVisibility({element});
            }
        };
        on(Blockbench, 'update_visibility', visibilityChanged);
        bufferViewListener = event => {
            if (event?.element_aspects?.visibility) visibilityChanged(event);
        };
        on(Blockbench, 'update_view', bufferViewListener);
        bufferListeners.push(() => { bufferViewListener = null; });
        on(Blockbench, 'finished_edit', event => {
            const aspects = event.aspects || event.entry?.before?.aspects;
            // The same material remains bound throughout a stroke. Map.version
            // drives the alpha recheck, including transitions to soft edges.
            if (bitmapOnlyEdit(aspects)) return;
            // 4.12 dispatches only {aspects}; the exact save object and
            // synchronous onEnd scope identify this edit on both versions.
            if (uvDragFinish && aspects === uvDragFinish && (!event.message || event.message === 'Move UV') && aspects.uv_only &&
                !aspects.textures && !aspects.outliner && !event.remote) return;
            if (!aspects || aspects.outliner || aspects.elements?.length || aspects.textures) invalidateInactiveModes();
            if (reuseDeletedSlots(event, aspects)) return;
            // A normal move includes groups: [] and a bone transform only
            // changes the shared parent matrix. Neither changes page layout.
            if (!aspects || aspects.outliner || aspects.textures) {
                markBuffersStale();
            } else if (aspects.elements) {
                const moved = bulkGroupEdits.get(aspects);
                if (!moved || moved.elements !== aspects.elements || moved.before.length !== aspects.elements.length ||
                    moved.before.some((cube, i) => cube !== aspects.elements[i])) invalidateElements(aspects.elements);
            }
        });
        editStats = {builds: 0, updates: 0, boundsBuilds: 0, boundsUpdates: 0, scaleImmediateDraws: 0,
            modeReuses: 0, modeRefits: 0, gridRestores: 0};
        installEditEventGuards(bufferListeners, editStats);
    }

// ---- billboard.js ----
    function getExistingCubeEdits(event) {
        if (!event || event.remote) return null;
        let entry = event.entry;
        if (!entry && event.aspects && typeof Undo !== 'undefined') {
            // finished_edit passes the aspects after writing the history entry.
            const latest = Undo?.history?.[Undo.index - 1];
            if (latest?.post?.aspects === event.aspects) entry = latest;
        }
        if (entry?.type === 'selection') return [];
        if (entry?.type !== 'edit' || typeof OutlinerNode === 'undefined') return null;
        const {before, post} = entry;
        function isLocal(save) {
            if (!save?.elements || !save.aspects || save.outliner || save.groups?.length) return false;
            return Object.keys(save.aspects).every(key =>
                key === 'elements' || key === 'groups' || key === 'selection' || key === 'keep_saved' ||
                (key === 'outliner' && !save.aspects.outliner));
        }
        if (!isLocal(before) || !isLocal(post)) return null;
        const ids = Object.keys(before.elements);
        if (!ids.length || ids.length !== Object.keys(post.elements).length) return null;
        const changes = [];
        for (const id of ids) {
            const a = before.elements[id];
            const b = post.elements[id];
            const element = OutlinerNode.uuids[id];
            if (a?.type !== 'cube' || b?.type !== 'cube' || element?.constructor !== Cube) return null;
            changes.push({element, before: a, after: b});
        }
        return changes;
    }

    function installBillboardGuard(cleanups, stats) {
        if (typeof Billboard !== 'function' || typeof Cube !== 'function') return;
        const type = Billboard;
        const project = activeProject;
        const controller = type.preview_controller;
        const event = 'update_camera_position';
        const callbacks = Blockbench.events?.[event];
        if (!project || !controller || !Array.isArray(callbacks)) return;
        const updateFacingCamera = controller.updateFacingCamera;
        if (typeof updateFacingCamera !== 'function') return;

        const source = (fn) => typeof fn === 'function' ? Function.prototype.toString.call(fn) : '';
        const compact = (fn) => source(fn).replace(/\s+/g, '');
        const descriptor = Object.getOwnPropertyDescriptor(type, 'all');
        const getAll = source(descriptor?.get);
        // Both types get their lists from OutlinerElement.registerType.
        if (!getAll.includes('Project.elements') || !getAll.includes('instanceof') ||
            getAll !== source(Object.getOwnPropertyDescriptor(Cube, 'all')?.get)) return;

        // The bundled renderer renames Billboard. Recover its local identifier
        // from the controller's own event dispatch, then match the entire
        // orientation callback so other camera listeners keep their behavior.
        const receiver = /[;,{}]([\w$]+)\.preview_controller\.dispatchEvent\(['"]update_faces['"],\{element(?::[\w$]+)?\}\);?\}$/
            .exec(compact(controller.updateFaces))?.[1];
        if (!receiver) return;
        const callbackPattern = /^(?:function[\w$]*\([\w$]*\)|(?:[\w$]+|\([\w$]*\))=>)\{([\w$]+)\.all\.forEach\(\(?([\w$]+)\)?=>\{([\w$]+)\.preview_controller\.updateFacingCamera\(([\w$]+)\);?\}\);?\}$/;
        const matches = callbacks.filter(callback => {
            const match = callbackPattern.exec(compact(callback));
            return match && match[1] === receiver && match[3] === receiver && match[2] === match[4];
        });
        if (matches.length !== 1) return;
        const original = matches[0];
        const index = callbacks.indexOf(original);
        if (!Object.getOwnPropertyDescriptor(callbacks, index)?.writable) return;

        let enabled = true;
        let cached;
        const invalidate = () => { cached = null; };

        function isCurrent(next, now) {
            if (!cached || cached.elements !== next || cached.count !== next.length ||
                now - cached.checkedAt >= 200) return false;
            // Also catch direct removals/reordering of the cached members.
            // A new member inserted into a different slot needs the poll.
            for (let i = 0; i < cached.list.length; i++) {
                if (next[cached.indices[i]] !== cached.list[i]) return false;
            }
            return true;
        }

        function snapshot(next, now) {
            // Use the stock getter so its type checks and order are preserved.
            const list = descriptor.get.call(type);
            stats.billboardScans++;
            if (!Array.isArray(list)) return null;
            const indices = [];
            let index = 0;
            for (const billboard of list) {
                while (index < next.length && next[index] !== billboard) index++;
                if (index === next.length) return null;
                indices.push(index++);
            }
            return {elements: next, count: next.length, list, indices, checkedAt: now};
        }

        function guarded() {
            if (enabled && state.enabled && Project === project && activeProject === project &&
                Billboard === type && type.preview_controller === controller &&
                controller.updateFacingCamera === updateFacingCamera &&
                type[Symbol.hasInstance] === Function.prototype[Symbol.hasInstance] &&
                (!descriptor.configurable || Object.getOwnPropertyDescriptor(type, 'all')?.get === descriptor.get)) {
                const next = project.elements;
                if (Array.isArray(next)) {
                    const now = performance.now();
                    if (!isCurrent(next, now)) cached = snapshot(next, now);
                    if (cached) {
                        const {list} = cached;
                        if (list.length === 0) stats.billboardSkips++;
                        // Iterate a single snapshot even if an update emits an
                        // event that invalidates the cached membership.
                        for (const billboard of list) type.preview_controller.updateFacingCamera(billboard);
                        stats.billboardUpdates += list.length;
                        return;
                    }
                }
            }
            invalidate();
            return original.apply(this, arguments);
        }

        callbacks[index] = guarded;
        stats.billboardGuarded = true;
        stats.billboardSkips ??= 0;
        stats.billboardScans ??= 0;
        stats.billboardUpdates ??= 0;
        cleanups.push(() => {
            enabled = false;
            stats.billboardGuarded = false;
            invalidate();
            const restore = (list) => {
                const position = Array.isArray(list) ? list.indexOf(guarded) : -1;
                if (position !== -1 && Object.getOwnPropertyDescriptor(list, position)?.writable) {
                    list[position] = original;
                }
            };
            restore(callbacks);
            if (Blockbench.events?.[event] !== callbacks) restore(Blockbench.events?.[event]);
        });
        listen(controller, 'setup remove', invalidate, cleanups);
        listen(Blockbench, 'select_project unselect_project update_outliner add_billboard', invalidate, cleanups);
        listen(Blockbench, 'finished_edit undo redo', event => {
            if (cached && !getExistingCubeEdits(event)) invalidate();
        }, cleanups);
    }

// ---- schedule.js ----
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

// ---- viewport_ui.js ----
    const emptyCSSCameras = new Set();
    let emptyCSSCameraStyle;

    function hasCSSObject(object, hidden = false) {
        // Match renderObject and its hideObject path. The latter also
        // walks group and element children beneath a hidden ancestor.
        if (!hidden && (object.isElement || object.isGroup)) return false;
        if (object.isCSS3DObject) return true;
        hidden ||= object.visible === false;
        const children = object.children;
        for (let i = 0; i < children.length; i++) {
            if (hasCSSObject(children[i], hidden)) return true;
        }
        return false;
    }

    function attachEmptyCSSCamera(preview, css) {
        const layer = css.domElement;
        if (!layer?.classList?.contains('preview_css_renderer_canvas') || layer.parentNode !== preview.node ||
            layer.childNodes.length !== 1) return;
        const view = layer.firstElementChild;
        const camera = view?.firstElementChild;
        const marker = 'data-mcmo-css-camera';
        if (view?.tagName !== 'DIV' || view.childNodes.length !== 1 || view.style.pointerEvents !== 'none' ||
            camera?.tagName !== 'DIV' || camera.style.transformStyle !== 'preserve-3d' || camera.hasAttribute(marker)) return;

        const render = Function.prototype.toString.call(css.render).replace(/\s+/g, '');
        if (!['projectionMatrix.elements[5]', 'matrixWorldInverse', 'matrixWorldAutoUpdate',
            'style.transform', 'perspective('].every(token => render.includes(token))) return;
        const selector = '.preview > .preview_css_renderer_canvas > div:only-child:has(> div[' + marker + '=""]:only-child:empty)';
        if (typeof CSS === 'undefined' || !CSS.supports('selector(' + selector + ')')) return;

        const constructor = Function.prototype.toString.call(Object.getPrototypeOf(css).constructor).replace(/\s+/g, '');
        const stock = render.startsWith('function(') && constructor.includes('this.render=' + render) &&
            ['.isElement||', '.isGroup', '.isCSS3DObject', '.onBeforeRender(', '.onAfterRender(']
                .every(token => constructor.includes(token));

        // The first attached child makes the view drawable in the same frame.
        if (!emptyCSSCameraStyle) {
            const style = document.createElement('style');
            style.id = 'mcmo_empty_css_camera';
            style.textContent = selector + '{display:none}';
            document.head.append(style);
            emptyCSSCameraStyle = style;
        }
        camera.setAttribute(marker, '');
        emptyCSSCameras.add(camera);
        return {
            skip(scene, activeCamera) {
                // An empty native layer has nothing to draw. In particular,
                // do not rewrite its transform for OrbitControls roundoff.
                // Check both the DOM and scene because an object may be
                // awaiting its first CSS draw.
                return stock && scene.matrixWorldAutoUpdate !== true &&
                    (activeCamera.parent !== null || activeCamera.matrixWorldAutoUpdate !== true) &&
                    emptyCSSCameraStyle?.isConnected && camera.getAttribute(marker) === '' &&
                    css.domElement === layer && layer.parentNode === preview.node &&
                    preview.node.classList.contains('preview') && layer.classList.contains('preview_css_renderer_canvas') &&
                    layer.firstChild === view && layer.lastChild === view &&
                    view.firstChild === camera && view.lastChild === camera &&
                    view.style.pointerEvents === 'none' && camera.style.transformStyle === 'preserve-3d' &&
                    !camera.hasChildNodes() && !hasCSSObject(scene);
            },
            dispose() {
                if (!emptyCSSCameras.delete(camera)) return;
                if (camera.getAttribute(marker) === '') camera.removeAttribute(marker);
                if (!emptyCSSCameras.size) {
                    emptyCSSCameraStyle.remove();
                    emptyCSSCameraStyle = null;
                }
            }
        };
    }

    // Moving nine DOM elements can make Chromium re-layer the entire UI,
    // including the expanded outliner. A single canvas can change its pixels
    // without invalidating the document's paint properties on each rotation.
    function orbitSurface(sides, strokes, filter, canvas) {
        if (filter !== 'brightness(0.7)') return;
        function dim(color) {
            if (!/^rgb\(\d+, \d+, \d+\)$/.test(color)) return;
            return color.replace(/\d+/g, n => Math.round(n * .7));
        }
        for (const stroke of strokes) {
            stroke.dim = dim(stroke.color);
            if (!stroke.dim) return;
        }
        const buttons = [];
        for (const {node, axis, sign} of sides) {
            const css = getComputedStyle(node);
            const behind = node.classList.contains('background');
            const fill = css.backgroundColor, ink = css.color;
            const darkFill = dim(fill), darkInk = dim(ink);
            if (node.childElementCount || node.style.opacity || css.opacity !== '1' ||
                css.width !== '16px' || css.height !== '16px' || css.margin !== '-8px' ||
                css.borderRadius !== '50%' || css.borderWidth !== '0px' || css.padding !== '0px' ||
                css.display === 'none' || css.visibility !== 'visible' || css.backgroundImage !== 'none' ||
                css.boxShadow !== 'none' || css.textShadow !== 'none' || css.textAlign !== 'center' ||
                css.letterSpacing !== 'normal' || css.textTransform !== 'none' ||
                getComputedStyle(node, '::before').content !== 'none' ||
                getComputedStyle(node, '::after').content !== 'none' ||
                css.filter !== (behind ? filter : 'none') || css.zIndex !== (behind ? '0' : '1') ||
                !darkFill || !darkInk) return;
            buttons.push({axis, sign, label: node.textContent, font: css.font, fill, ink, darkFill, darkInk});
        }
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.style.cssText = 'position:absolute;inset:0;width:80px;height:80px;pointer-events:none;image-rendering:auto;will-change:transform';
        }
        const size = Math.round(80 * window.devicePixelRatio);
        if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(size / 80, 0, 0, size / 80, 0, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        function paint(vectors) {
            ctx.clearRect(0, 0, 80, 80);
            for (const {axis, dim, width} of strokes) {
                const [u, v] = vectors[axis];
                ctx.strokeStyle = dim;
                ctx.lineWidth = width;
                ctx.beginPath();
                ctx.moveTo(40, 40);
                ctx.lineTo(40 + 28 * u, 40 + 28 * v);
                ctx.stroke();
            }
            // Match native z-index order, including the order of tied axes.
            for (const behind of [true, false]) for (const button of buttons) {
                const {axis, sign, label} = button;
                const [u, v, depth] = vectors[axis];
                if ((sign * depth < 0) !== behind) continue;
                const scale = 1 + .16 * sign * depth;
                ctx.save();
                ctx.translate(40 + sign * 28 * u, 40 + sign * 28 * v);
                ctx.scale(scale, scale);
                ctx.fillStyle = behind ? button.darkFill : button.fill;
                ctx.beginPath();
                ctx.arc(0, 0, 8, 0, Math.PI * 2);
                ctx.fill();
                if (label) {
                    ctx.font = button.font;
                    ctx.fillStyle = behind ? button.darkInk : button.ink;
                    ctx.fillText(label, 0, 1);
                }
                ctx.restore();
            }
        }
        return {canvas, paint};
    }

    // OrbitControls reads the canvas dimensions at the start of every move.
    // Updating left/top or an SVG path between those reads forces synchronous
    // layout, even if the outliner and UV watchers have done no work.
    function attachOrbitWidget(binding, navigation, cleanup, stats) {
        const {preview} = binding;
        const {orbit_gizmo: gizmo, controls} = preview;
        const update = gizmo?.update;
        if (!gizmo || typeof update !== 'function' || update !== Object.getPrototypeOf(gizmo)?.update ||
            Object.prototype.hasOwnProperty.call(gizmo, 'update')) return;
        const source = String(update).replace(/\s/g, '');
        if (!['getPolarAngle', 'getAzimuthalAngle', 'this.sides', 'this.lines', 'setAttribute',
            'style.left', 'style.top', 'background', '=40', '=28'].every(token => source.includes(token)) ||
            !/=0?\.16\b/.test(source)) return;
        const axes = ['x', 'y', 'z'];
        const sides = Object.values(gizmo.sides || {});
        const svg = gizmo.lines?.x?.parentNode;
        if (!svg || sides.length !== 6 || sides.some(side => !axes.includes(side.axis) || Math.abs(side.sign) !== 1)) return;
        function intact() {
            return svg.parentNode === gizmo.node && svg.childElementCount === 3 &&
                axes.every(axis => gizmo.lines?.[axis]?.parentNode === svg) &&
                sides.every(side => side.node?.parentNode === gizmo.node);
        }
        if (!intact()) return;

        let polar = controls.getPolarAngle(), azimuth = controls.getAzimuthalAngle();
        let pending = false, overlay, surface, canvas, lastDraw = 0;
        const lines = {};
        // Read the theme once per gesture. For custom buttons retain the
        // previous CSS path with the actual styled nodes and three lines.
        function begin() {
            const style = getComputedStyle(svg);
            if (style.opacity !== '1' || svg.style.opacity || style.display === 'none' ||
                style.width !== '80px' || style.height !== '80px') return false;
            const strokes = [];
            for (const axis of axes) {
                const style = getComputedStyle(gizmo.lines[axis]);
                if (!style.strokeWidth.endsWith('px') || !(parseFloat(style.strokeWidth) > 0) ||
                    !CSS.supports('color', style.stroke) || style.strokeDasharray !== 'none' ||
                    style.strokeLinecap !== 'butt' || style.strokeOpacity !== '1' || style.opacity !== '1' ||
                    style.filter !== 'none' || style.display === 'none' || style.visibility !== 'visible') return false;
                strokes.push({axis, color: style.stroke, width: parseFloat(style.strokeWidth)});
            }
            surface = orbitSurface(sides, strokes, style.filter, canvas);
            if (surface) canvas = surface.canvas;
            const layer = surface?.canvas || document.createElement('div');
            layer.className = 'mcmo_orbit_lines';
            layer.setAttribute('aria-hidden', 'true');
            if (!surface) {
                layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
                layer.style.filter = style.filter;
                for (const {axis, color, width} of strokes) {
                    const line = lines[axis] = document.createElement('div');
                    line.style.cssText = 'position:absolute;left:40px;top:40px;width:28px;transform-origin:0 50%';
                    line.style.backgroundColor = color;
                    line.style.height = width + 'px';
                    line.style.marginTop = -width / 2 + 'px';
                    layer.append(line);
                }
            }
            gizmo.node.insertBefore(layer, svg.nextSibling);
            overlay = layer;
            svg.style.opacity = '0';
            for (const {node} of sides) {
                if (surface) node.style.opacity = '0';
                else node.style.left = node.style.top = '40px';
            }
            return true;
        }
        function restore() {
            if (!overlay) return;
            overlay.remove();
            overlay = null;
            if (surface) {
                for (const {node} of sides) {
                    if (node.style.opacity === '0') node.style.removeProperty('opacity');
                }
                surface = null;
            }
            if (svg.style.opacity === '0') svg.style.removeProperty('opacity');
        }
        function schedule() {
            if (this !== gizmo || gizmo.update !== schedule || !navigation.button ||
                !navigation.isCurrent() || !Modes.edit) {
                if (this === gizmo) {
                    restore();
                    polar = controls.getPolarAngle();
                    azimuth = controls.getAzimuthalAngle();
                    pending = false;
                }
                return update.apply(this, arguments);
            }
            pending = true;
        }
        function finish() {
            const redraw = pending || !!overlay;
            pending = false;
            restore();
            if (!redraw || preview.orbit_gizmo !== gizmo) return;
            polar = controls.getPolarAngle();
            azimuth = controls.getAzimuthalAngle();
            safe(() => update.call(gizmo));
        }
        function flush() {
            if (!pending && !overlay) return;
            if (!navigation.button || !navigation.isCurrent() || gizmo.update !== schedule ||
                preview.orbit_gizmo !== gizmo || !Modes.edit) return finish();
            if (!pending) return;
            // Keep the last request queued at unlocked frame rates. This
            // interval applies only to the widget, never to camera input.
            const now = performance.now();
            if (overlay && now - lastDraw < 4) return;
            if (!intact() || (overlay && overlay.parentNode !== gizmo.node)) return detach();
            pending = false;
            const x = controls.getPolarAngle(), y = controls.getAzimuthalAngle();
            // Panning and dollying normally leave the orientation unchanged.
            if (Math.abs(x - polar) < 1e-9 && Math.abs(y - azimuth) < 1e-9) return;
            if (!overlay && gizmo.node.matches(':hover')) {
                pending = true;
                return finish();
            }
            polar = x;
            azimuth = y;
            if (!overlay && !safe(begin, false)) {
                pending = true;
                return detach();
            }
            lastDraw = now;
            const sx = Math.sin(x), cx = Math.cos(x), sy = Math.sin(y), cy = Math.cos(y);
            const vectors = {x: [cy, cx * sy, sy], y: [0, -sx, cx], z: [-sy, cx * cy, cy]};
            if (surface) {
                surface.paint(vectors);
                stats.gizmoUpdates++;
                return;
            }
            for (const {node, axis, sign} of sides) {
                const [u, v, depth] = vectors[axis];
                node.style.transform = 'translate(' + sign * 28 * u + 'px,' + sign * 28 * v +
                    'px) scale(' + (1 + .16 * sign * depth) + ')';
                node.classList.toggle('background', sign * depth < 0);
            }
            for (const axis of axes) {
                const [u, v] = vectors[axis];
                const length = Math.hypot(u, v) || 1;
                // Scale along the line only, keeping the native stroke width.
                lines[axis].style.transform = 'matrix(' + u + ',' + v + ',' + -v / length +
                    ',' + u / length + ',0,0)';
            }
            stats.gizmoUpdates++;
        }
        function detach() {
            gizmo.node.removeEventListener('pointerenter', finish);
            binding.flushGizmo = binding.finishGizmo = null;
            if (gizmo.update === schedule) delete gizmo.update;
            finish();
        }
        gizmo.update = schedule;
        // Hand hit testing back to the up-to-date native buttons as soon
        // as the pointer crosses into the widget, even before mouseup.
        gizmo.node.addEventListener('pointerenter', finish);
        binding.flushGizmo = flush;
        binding.finishGizmo = finish;
        cleanup.push(detach);
    }

// ---- resize.js ----
    // Avoid resizeWindow's full panel pass, drawing-buffer allocation and
    // outliner traversal while a stock divider is moving. Keep the layout
    // model untouched until release, including the per-mode sidebar widths.
    function installResizePreview(cleanups, stats) {
        if (typeof Interface !== 'object' || !Interface.Resizers ||
            typeof updateInterface !== 'function' || typeof PointerEvent === 'undefined') return;
        const screen = Interface.work_screen, preview = Interface.preview;
        if (!screen || !preview || typeof Blockbench.setCursorTooltip !== 'function') return;
        const handles = new Map();
        const sources = {
            left: ['left_bar_width', 'show_left_bar', 'snapToValues', '128'],
            right: ['right_bar_width', 'show_right_bar', 'snapToValues', '128'],
            top: ['getTopPanel', 'position_data.height', '150'],
            bottom: ['getBottomPanel', 'position_data.height', '150'],
            quad_view_x: ['quad_view_x', 'clientWidth', '95'],
            quad_view_y: ['quad_view_y', 'clientHeight', '95'],
            timeline_head: ['timeline_head', 'head_width', 'snapToValues']
        };
        stats.resizeMoves = stats.resizePreviews = stats.resizeCommits = 0;
        let drag;
        function finish(commit) {
            const d = drag;
            if (!d) return;
            drag = null;
            const {line, node} = d;
            cancelFrame(d.raf);
            for (const dispose of d.off) dispose();
            if (node.hasPointerCapture?.(d.pointer)) safe(() => node.releasePointerCapture(d.pointer));
            node.classList.remove('dragging');
            for (const restore of d.restore.reverse()) restore();
            safe(() => Blockbench.setCursorTooltip());
            if (!commit || !d.moved || !valid(d)) return;
            line.set(d.start, d.delta);
            updateInterface();
            line.update();
            stats.resizeCommits++;
            previewScheduler?.wake();
        }
        function valid(d) {
            return state.enabled && state.settings.resize_preview && Project === d.project &&
                Mode.selected === d.mode && Interface.Resizers[d.id] === d.line &&
                d.node.isConnected && d.line.set === d.setter && d.line.get === d.getter &&
                (!d.panel || d.panel === (d.id === 'top' ? Interface.getTopPanel() : Interface.getBottomPanel()));
        }
        function paint() {
            const d = drag;
            if (!d) return;
            d.raf = null;
            if (!valid(d)) return finish(false);
            const {id, start, delta, style} = d;
            if (!d.centered && id !== 'timeline_head') {
                // Keep the existing drawing buffers and projection intact. Clip
                // the old frame about its centre until the native resize runs.
                d.centered = true;
                for (const view of Preview.all) {
                    if (!preview.contains(view.canvas) || view.aspect_ratio || !view.width || !view.height) continue;
                    style(view.node, 'overflow', 'hidden');
                    for (const layer of [view.canvas, view.css_renderer?.domElement]) {
                        if (layer?.parentElement !== view.node) continue;
                        style(layer, 'position', 'absolute');
                        style(layer, 'left', 'calc(50% - ' + view.width / 2 + 'px)');
                        style(layer, 'top', 'calc(50% - ' + view.height / 2 + 'px)');
                    }
                }
            }
            let size = start + delta, shift = delta;
            if (d.sidebar) {
                const left = id === 'left';
                size = Math.clamp(start + (left ? delta : -delta), 128, window.innerWidth - 120 - d.other);
                size = size === 128 ? 0 : Math.snapToValues(size, [d.snap], left ? 16 : 12);
                shift = (size - start) * (left ? 1 : -1);
                style(screen, 'grid-template-columns', left ?
                    size + 'px auto ' + d.other + 'px' : d.other + 'px auto ' + size + 'px');
                if (d.bar) style(d.bar, 'overflow', 'hidden');
            } else if (d.panel) {
                const top = id === 'top';
                size = Math.min(d.available, Math.max(150, start + (top ? delta : -delta)));
                shift = (size - start) * (top ? 1 : -1);
                style(d.panelNode, 'height', size + 'px');
                style(preview, 'height', Math.max(0, d.available - size) + 'px');
            } else if (id === 'timeline_head') {
                size = Math.snapToValues(Math.clamp(size, 90, d.extent - 40), [d.snap], 12);
                shift = size - start;
            } else {
                size = Math.clamp(start + delta * 100 / d.extent, 5, 95);
                shift = (size - start) * d.extent / 100;
                style(preview, d.axis === 'clientX' ? '--split-x' : '--split-y', size + '%');
            }
            style(d.node, 'transform', (d.axis === 'clientX' ? 'translateX(' : 'translateY(') + shift + 'px)');
            Blockbench.setCursorTooltip(String(Math.round(size)));
            stats.resizePreviews++;
        }
        function start(event) {
            const h = handles.get(event.currentTarget);
            if (drag || !h || event.target !== h.node || event.defaultPrevented || event.button !== 0 ||
                event.isPrimary === false || Blockbench.isMobile || !state.enabled || !state.settings.resize_preview ||
                !Project || Project !== activeProject || Transformer.dragging || Undo.current_save || Dialog.open ||
                h.node.classList.contains('dragging') || h.node.classList.contains('disabled') ||
                !Condition(h.line.condition) || h.node.style.transform) return;
            const {line, node, id} = h;
            const axis = line.horizontal ? 'clientY' : 'clientX';
            const d = {...h, project: Project, mode: Mode.selected, axis, pointer: event.pointerId,
                origin: event[axis], start: line.get(), delta: 0, off: [], restore: [], raf: null};
            if (!valid(d) || !Number.isFinite(d.start)) return;
            if (id === 'left' || id === 'right') {
                d.sidebar = true;
                d.bar = id === 'left' ? Interface.left_bar : Interface.right_bar;
                d.other = id === 'left' ? Interface.right_bar_width : Interface.left_bar_width;
                d.snap = Interface.default_data[id + '_bar_width'];
            } else if (id === 'top' || id === 'bottom') {
                d.panel = id === 'top' ? Interface.getTopPanel() : Interface.getBottomPanel();
                // 4.12 puts the height on the panel itself. 5.x wraps tabs
                // in a shared container and applies it there.
                d.panelNode = d.panel?.container || d.panel?.node;
                if (!d.panelNode?.isConnected || d.panel.folded) return;
                d.available = preview.clientHeight + d.start;
            } else {
                d.extent = id === 'timeline_head' ? Panels.timeline.node.clientWidth :
                    line.horizontal ? preview.clientHeight : preview.clientWidth;
                if (!d.extent) return;
                d.snap = Interface.default_data.timeline_head;
            }
            // Only own styles that still have our last preview value. A
            // host resize or another plugin can replace them at any time.
            const changes = new Map();
            d.style = (element, key, value) => {
                let props = changes.get(element);
                if (!props) changes.set(element, props = new Map());
                const css = element.style;
                let item = props.get(key);
                if (!item) {
                    const old = css.getPropertyValue(key), priority = css.getPropertyPriority(key);
                    props.set(key, item = {});
                    d.restore.push(() => {
                        if (css.getPropertyValue(key) !== item.last) return;
                        if (old) css.setProperty(key, old, priority);
                        else css.removeProperty(key);
                    });
                }
                css.setProperty(key, value);
                item.last = css.getPropertyValue(key);
            };
            const on = (target, name, listener) => {
                target.addEventListener(name, listener, true);
                d.off.push(() => target.removeEventListener(name, listener, true));
            };
            const cancel = () => finish(false);
            const move = e => {
                if (e.pointerId !== d.pointer || drag !== d) return;
                const delta = e[axis] - d.origin;
                if (!Number.isFinite(delta) || delta === d.delta) return;
                d.delta = delta;
                d.moved = true;
                if (e.type === 'pointermove') stats.resizeMoves++;
                if (d.raf == null) d.raf = requestAnimationFrame(paint);
            };
            // Replace only the initiating stock handler. All actual move
            // and release events still reach the document and other plugins.
            event.stopImmediatePropagation();
            node.classList.add('dragging');
            drag = d;
            on(document, 'pointermove', move);
            on(document, 'pointerup', e => {
                if (e.pointerId !== d.pointer) return;
                move(e);
                finish(true);
            });
            on(document, 'pointercancel', e => { if (e.pointerId === d.pointer) cancel(); });
            on(node, 'lostpointercapture', e => { if (e.pointerId === d.pointer) cancel(); });
            on(window, 'blur', cancel);
            on(window, 'resize', cancel);
            on(document, 'visibilitychange', () => { if (document.hidden) cancel(); });
            on(document, 'keydown', e => { if (e.key === 'Escape') cancel(); });
            if (event.isTrusted) safe(() => node.setPointerCapture(d.pointer));
        }
        for (const [id, markers] of Object.entries(sources)) {
            const line = Interface.Resizers[id], node = line?.node;
            if (!node || node.id !== 'resizer_' + id || typeof line.get !== 'function' ||
                typeof line.update !== 'function' || typeof line.set !== 'function' ||
                !markers.every(key => bulkFunctionSource(line.set).includes(key))) continue;
            handles.set(node, {id, line, node, setter: line.set, getter: line.get});
            node.addEventListener('pointerdown', start, true);
        }
        listen(Blockbench, 'unselect_mode select_mode', () => finish(false), cleanups);
        cleanups.push(() => {
            finish(false);
            for (const node of handles.keys()) node.removeEventListener('pointerdown', start, true);
        });
    }

// ---- hover_index.js ----
    function setCubeHoverBounds(mesh, box, point, raycast, bulk = false) {
        const geometry = mesh?.geometry;
        const position = geometry?.attributes?.position;
        const matrix = mesh?.matrixWorld;
        const m = matrix?.elements;
        if (!mesh?.isMesh || mesh.raycast !== raycast || mesh.isSkinnedMesh || mesh.isInstancedMesh ||
            !geometry?.isBufferGeometry || geometry.morphAttributes?.position?.length ||
            mesh.morphTargetInfluences?.length || position?.itemSize !== 3 || position.isGLBufferAttribute ||
            !Number.isInteger(position.count) || position.count < 1 ||
            !m || m[3] !== 0 || m[7] !== 0 || m[11] !== 0 || m[15] !== 1) return false;
        const determinant = matrix.determinant();
        if (!determinant || !Number.isFinite(determinant)) return false;

        // Use the coordinates consumed by Mesh.raycast. The existing bounding
        // box may be absent or stale, and matrixWorld must match the native ray.
        const {min, max} = box;
        if (bulk && position.count === 24 && !position.isInterleavedBufferAttribute &&
            !position.normalized && position.array instanceof Float32Array) {
            // Keep the same getters and affine transform as raycasting.
            // Scan every vertex, including repeated corners a plugin may edit.
            let minX = Infinity, minY = Infinity, minZ = Infinity;
            let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
            for (let i = 0; i < 24; i++) {
                const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
                const tx = m[0]*x + m[4]*y + m[8]*z + m[12];
                const ty = m[1]*x + m[5]*y + m[9]*z + m[13];
                const tz = m[2]*x + m[6]*y + m[10]*z + m[14];
                if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(tz)) return false;
                minX = Math.min(minX, tx); maxX = Math.max(maxX, tx);
                minY = Math.min(minY, ty); maxY = Math.max(maxY, ty);
                minZ = Math.min(minZ, tz); maxZ = Math.max(maxZ, tz);
            }
            min.set(minX, minY, minZ);
            max.set(maxX, maxY, maxZ);
        } else {
            box.makeEmpty();
            for (let i = 0; i < position.count; i++) {
                point.fromBufferAttribute(position, i).applyMatrix4(matrix);
                if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) return false;
                box.expandByPoint(point);
            }
        }
        const magnitude = Math.max(Math.abs(min.x), Math.abs(min.y), Math.abs(min.z),
            Math.abs(max.x), Math.abs(max.y), Math.abs(max.z), Math.abs(m[12]), Math.abs(m[13]), Math.abs(m[14]));
        const padding = 1e-6 + magnitude * 1e-12;
        if (!Number.isFinite(magnitude + padding)) return false;
        box.expandByScalar(padding);
        return true;
    }

    function buildCubeHoverTree(leaves, parent = null) {
        if (leaves.length === 1) {
            const leaf = leaves[0];
            leaf.parent = parent;
            return leaf;
        }
        const node = {box: new THREE.Box3(), parent};
        for (const leaf of leaves) node.box.expandByPoint(leaf.center);
        const {min, max} = node.box;
        const x = max.x - min.x, y = max.y - min.y, z = max.z - min.z;
        const axis = x >= y && x >= z ? 'x' : y >= z ? 'y' : 'z';
        leaves.sort((a, b) => a.center[axis] - b.center[axis]);
        const mid = leaves.length >> 1;
        node.left = buildCubeHoverTree(leaves.slice(0, mid), node);
        node.right = buildCubeHoverTree(leaves.slice(mid), node);
        node.box.copy(node.left.box).union(node.right.box);
        return node;
    }

    function refitCubeHoverTree(node) {
        if (!node.left) return;
        refitCubeHoverTree(node.left);
        refitCubeHoverTree(node.right);
        node.box.copy(node.left.box).union(node.right.box);
    }

    // Broad phase only. The caller owns model invalidation, visibility checks,
    // and the native narrow phase that resolves faces and equal-depth hits.
    class CubeHoverIndex {
        constructor(elements, native = null) {
            this.elements = elements;
            // Edit rigs may have locator sprites. Paint can also contain meshes.
            // Keep those in every native query, in the original outliner order.
            this.native = native;
            this.leaves = new Map();
            this.point = new THREE.Vector3();
            this.meshRaycast = THREE.Mesh.prototype.raycast;
            this.valid = true;
            this.root = null;
            const leaves = [];
            for (let order = 0; order < elements.length; order++) {
                const cube = elements[order];
                if (native?.has(cube)) continue;
                const mesh = cube instanceof Cube && cube.mesh;
                const box = new THREE.Box3();
                if (this.leaves.has(cube) || !setCubeHoverBounds(mesh, box, this.point, this.meshRaycast)) {
                    this.valid = false;
                    this.leaves.clear();
                    return;
                }
                const leaf = {cube, mesh, order, box, center: box.getCenter(new THREE.Vector3())};
                this.leaves.set(cube, leaf);
                leaves.push(leaf);
            }
            if (leaves.length) this.root = buildCubeHoverTree(leaves);
        }

        update(cube) {
            if (!this.valid) return;
            const leaf = this.leaves.get(cube);
            const mesh = cube instanceof Cube && cube.mesh;
            if (!leaf || !setCubeHoverBounds(mesh, leaf.box, this.point, this.meshRaycast)) {
                this.valid = false;
                return;
            }
            leaf.mesh = mesh;
            for (let node = leaf.parent; node; node = node.parent) {
                node.box.copy(node.left.box).union(node.right.box);
            }
        }

        refit(elements, supported, native = null) {
            if (!this.valid || elements !== this.elements || elements.length !== this.leaves.size + (native?.size || 0) ||
                (native?.size || 0) !== (this.native?.size || 0) ||
                this.meshRaycast !== THREE.Mesh.prototype.raycast) return this.valid = false;
            if (native) {
                for (const [item, entry] of native) {
                    if (elements[entry.order] !== item || this.native?.get(item)?.order !== entry.order) return this.valid = false;
                }
            }
            // Use Map insertion order, which remains the model order even
            // though buildCubeHoverTree sorts the temporary leaf arrays.
            for (const leaf of this.leaves.values()) {
                const {cube, order, box, mesh} = leaf;
                if (elements[order] !== cube || cube.mesh !== mesh || !supported(cube, mesh) ||
                    !setCubeHoverBounds(mesh, box, this.point, this.meshRaycast, true)) {
                    // Some leaves may have changed already. No query may use
                    // this tree unless the entire pass succeeded.
                    return this.valid = false;
                }
            }
            if (this.root) refitCubeHoverTree(this.root);
            return true;
        }

        query(ray) {
            if (this.leaves.size + (this.native?.size || 0) !== this.elements.length ||
                this.meshRaycast !== THREE.Mesh.prototype.raycast) {
                this.valid = false;
            }
            if (!this.valid) return this.elements.slice();
            if (!this.root) return this.elements.slice();
            const hits = [];
            if (this.native) {
                for (const entry of this.native.values()) {
                    if (this.elements[entry.order] !== entry.cube) {
                        this.valid = false;
                        return this.elements.slice();
                    }
                    hits.push(entry);
                }
            }
            const pending = [this.root];
            while (pending.length) {
                const node = pending.pop();
                if (!ray.intersectsBox(node.box)) continue;
                if (node.left) pending.push(node.left, node.right);
                else hits.push(node);
            }
            if (hits.length === this.elements.length) return this.elements.slice();
            return hits.sort((a, b) => a.order - b.order).map(leaf => leaf.cube);
        }
    }

// ---- hover.js ----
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

// ---- timeline.js ----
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

// ---- vue_panels.js ----
    // These optimizations only apply to the stock Vue 2 templates. Never
    // replace Vue.prototype, freeze model data, or suspend the render watcher.
    let panelCleanup = null;
    let outlinerSwitchHeld = false;
    const outlinerRowSchedulers = new Set();

    // Project selection can replace thousands of keyed rows in one Vue tick.
    // Keep newly mounted rows native while the first model frame is settling.
    // This changes only MCMO's row conversion timing and leaves Blockbench's
    // tree, hit testing, search and drag implementation intact.
    function setOutlinerSwitchHeld(held) {
        outlinerSwitchHeld = !!held;
        if (!outlinerSwitchHeld) {
            for (const schedule of outlinerRowSchedulers) safe(schedule);
        }
    }

    // Use Blockbench's own UV-to-pixel conversion, margins and native boxes.
    // Filter the template input only. Selection, undo and dragging still use
    // the complete model, including objects behind the topmost visible box.
    function uvViewBounds(vm) {
        const viewport = vm.$refs.viewport;
        if (!viewport || !(vm.width > 0 && vm.height > 0) ||
            !(vm.inner_width > vm.width || vm.inner_height > vm.height)) return null;
        const scale = parseFloat(vm.toPixels(1));
        if (!(scale > 0 && Number.isFinite(scale))) return null;
        const margin = vm.getFrameMargin();
        const left = viewport.scrollLeft, top = viewport.scrollTop;
        const pad = 96;
        return {
            left, top,
            x0: (left - margin[0] - pad) / scale,
            y0: (top - margin[1] - pad) / scale,
            x1: (left - margin[0] + vm.width + pad) / scale,
            y1: (top - margin[1] + vm.height + pad) / scale,
            width: vm.inner_width / scale, height: vm.inner_height / scale
        };
    }

    function uvOutside(bounds, x0, y0, x1, y1) {
        // Out-of-texture UVs may affect scroll extents. Keep those mounted.
        return bounds && x0 >= 0 && y0 >= 0 && x1 <= bounds.width && y1 <= bounds.height &&
            (x1 < bounds.x0 || y1 < bounds.y0 || x0 > bounds.x1 || y0 > bounds.y1);
    }

    // In the native "all elements" view unselected per-face rectangles are
    // pointer-events:none. A project change can otherwise allocate six Vue
    // nodes, styles and three listeners per Cube, all in the same tick.
    function createUVBackground(vm) {
        let canvas, ctx;
        function clear() {
            if (!canvas) return;
            canvas.remove();
            canvas.width = canvas.height = 0;
            canvas = ctx = null;
        }
        function paint(input, view, bounds) {
            const frame = vm.$refs.frame;
            const paintOverlay = vm.mode === 'paint' && vm.uv_overlay;
            const allElements = !paintOverlay && vm.display_uv === 'all_elements';
            if (input.length < 128 || !frame?.isConnected || (!paintOverlay && !allElements) ||
                (!paintOverlay && (!input.every(c => c?.constructor === Cube && !c.box_uv) ||
                    !input.some(c => !view.includes(c))))) return;
            const scale = parseFloat(vm.toPixels(1));
            if (!(scale > 0 && Number.isFinite(scale) && vm.inner_width > 0 && vm.inner_height > 0)) return;
            // Only allocate the visible region plus the same scroll margin
            // as the normal face filter. Never allocate a zoom-sized bitmap.
            const x = bounds ? Math.max(-2, Math.floor(bounds.x0 * scale)) : -2;
            const y = bounds ? Math.max(-2, Math.floor(bounds.y0 * scale)) : -2;
            const right = bounds ? Math.min(vm.inner_width + 2, bounds.x1 * scale) : vm.inner_width + 2;
            const bottom = bounds ? Math.min(vm.inner_height + 2, bounds.y1 * scale) : vm.inner_height + 2;
            const w = Math.ceil(right - x), h = Math.ceil(bottom - y);
            if (!(w > 0 && h > 0)) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2048 / Math.max(w, h), Math.sqrt(1048576 / (w * h)));
            const width = Math.floor(w * dpr), height = Math.floor(h * dpr);
            if (!width || !height) return;
            if (!canvas) {
                canvas = document.createElement('canvas');
                canvas.className = 'mcmo-uv-background';
                Object.assign(canvas.style, {position: 'absolute', pointerEvents: 'none', zIndex: '1'});
                ctx = canvas.getContext('2d');
            }
            if (!ctx || ctx.isContextLost?.()) return;
            const css = getComputedStyle(frame);
            const fill = css.getPropertyValue('--color-uv-background').trim();
            const border = css.getPropertyValue('--color-text').trim();
            const line = parseFloat(css.getPropertyValue('--uv-line-width'));
            if (!fill || !border || !(line > 0)) return;
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            Object.assign(canvas.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'});
            ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -y * height / h);
            ctx.clearRect(x, y, w, h);
            ctx.fillStyle = fill;
            ctx.strokeStyle = border;
            ctx.lineWidth = line;
            // Consecutive identical UVs can cover an entire atlas. Composite
            // them once to avoid trading thousands of nodes for GPU overdraw.
            const rgba = ctx.fillStyle.match(/^rgba\((.+),\s*([\d.]+)\)$/);
            let left, top, rw, rh, repeats = 0, count = 0;
            function flush() {
                if (!repeats) return;
                if (rgba && repeats > 1) {
                    ctx.fillStyle = 'rgba(' + rgba[1] + ',' + (1 - (1 - Number(rgba[2])) ** repeats) + ')';
                }
                ctx.fillRect(left, top, rw, rh);
                if (rgba && repeats > 1) ctx.fillStyle = fill;
                ctx.strokeRect(left + line / 2, top + line / 2, rw - line, rh - line);
            }
            const native = [];
            for (const cube of input) {
                if (cube?.constructor !== Cube || cube.box_uv || view.includes(cube)) {
                    native.push(cube);
                    continue;
                }
                let standardPaintFaces = true;
                if (paintOverlay) {
                    for (const key in cube.faces) {
                        const face = cube.faces[key];
                        if (face?.constructor !== CubeFace || face.getTexture !== CubeFace.prototype.getTexture ||
                            !Array.isArray(face.uv) || face.uv.length !== 4 || !face.uv.every(Number.isFinite)) {
                            standardPaintFaces = false;
                            break;
                        }
                    }
                }
                // Paint mode shows every mapped face only as a wireframe.
                // Keep selected faces in Vue so their extra selection outline
                // and any custom face behavior stay native.
                if (paintOverlay && (!standardPaintFaces ||
                    (typeof cube.getTypeBehavior === 'function' && !cube.getTypeBehavior('cube_faces')))) {
                    native.push(cube);
                    continue;
                }
                for (const key in cube.faces) {
                    const face = cube.faces[key];
                    if (!face || !view.visible(face) ||
                        !(face.getTexture() == vm.texture || vm.texture == 0) || face.texture === null) continue;
                    const [u, v, u2, v2] = face.uv;
                    const l = Math.min(u, u2) * scale - 1, t = Math.min(v, v2) * scale - 1;
                    const a = Math.abs(u2 - u) * scale + 2, b = Math.abs(v2 - v) * scale + 2;
                    // Preserve native scroll extents for out-of-atlas UVs.
                    if (!(l >= -1 && t >= -1 && l + a <= vm.inner_width + 1.001 && t + b <= vm.inner_height + 1.001)) return;
                    count++;
                    if (l === left && t === top && a === rw && b === rh) {
                        repeats++;
                    } else {
                        flush();
                        left = l; top = t; rw = Math.max(a, line * 2); rh = Math.max(b, line * 2);
                        repeats = 1;
                    }
                }
            }
            flush();
            if (!count) return;
            canvas.dataset.faces = String(count);
            if (canvas.parentNode !== frame) frame.appendChild(canvas);
            return native;
        }
        return {paint, clear};
    }

    function patchUVSelection(vm) {
        const options = vm?.$options;
        const template = options?.template;
        const loop = 'v-for="element in getDisplayedUVElements()"';
        if (typeof template !== 'string' || !template.includes(loop) || !template.includes('class="cube_box_uv uv_face"') ||
            'mcmoUV' in vm || Vue.compile(template).render !== options.render) return;
        const original = options.render;
        const replacement = template.replace(loop, 'v-for="element in mcmoUV.items()"')
            .replace('class="cube_box_uv uv_face"', 'class="cube_box_uv uv_face" :data-mcmo-box="element.uuid"')
            .replaceAll('mappable_elements.includes(element)', 'mcmoUV.includes(element)')
            .replace('v-if="(face.getTexture() == texture || texture == 0)', 'v-if="mcmoUV.visible(face) && (face.getTexture() == texture || texture == 0)')
            .replace(/(class="uv_fill" [^>]*?v-if="[^"]+" :style="\{)/g, '$1backgroundColor: mcmoUV.fill(element), ')
            .replace(/element\.size\(([012]), 'box_uv'\)/g, 'mcmoUV.size(element, $1)');
        if (replacement.split('mcmoUV.fill(element)').length !== 3) return;
        const compiled = Vue.compile(replacement);
        if (compiled.staticRenderFns.length !== options.staticRenderFns.length) return;

        const canStack = typeof CSS !== 'undefined' &&
            CSS.supports('color', 'rgb(from red r g b / calc(1 - pow(1 - alpha, 2)))');
        // Older templates still filter per-face UVs in Paint, even with
        // the overlay enabled. Let their native selection predicate run.
        const paintShowsAll = template.includes("|| mode == 'paint' || isFaceSelected(element, key)");
        let frame, bounds, awaitingFrame = false;
        const background = createUVBackground(vm);
        const view = {
            version: 0,
            clippedBoxes: false,
            includes(element) {
                if (!frame.selected) frame.selected = vm.mappable_element_set || new Set(vm.mappable_elements);
                return frame.selected.has(element);
            },
            visible(face) {
                if (!bounds || !face.uv) return true;
                const [x0, y0, x1, y1] = face.uv;
                return !uvOutside(bounds, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
            },
            items() {
                const input = vm.getDisplayedUVElements();
                const overlay = vm.mode === 'paint' && !!vm.uv_overlay;
                if (overlay && vm.display_uv === 'selected_faces' && !paintShowsAll) return input;
                // Vue updates the element ref and overlay CSS after render.
                // Wait for that patch before sampling geometry and theme
                // values. Avoid mounting a full set of temporary face nodes.
                const node = vm.$refs.frame;
                if (input.length >= 128 && (overlay || vm.display_uv === 'all_elements') &&
                    (!node || node.classList.contains('overlay_mode') !== overlay) && !awaitingFrame) {
                    awaitingFrame = true;
                    vm.$nextTick(() => {
                        if (vm.mcmoUV !== view || vm._isDestroyed) return;
                        if (vm.$refs.frame) vm.$forceUpdate();
                        else awaitingFrame = false;
                    });
                    return [];
                }
                awaitingFrame = false;
                const foreground = background.paint(input, view, bounds);
                if (foreground) {
                    frame.painted = true;
                    return foreground;
                }
                const output = [];
                const all = vm.display_uv === 'all_elements';
                let previous;
                for (const element of input) {
                    if (!(element instanceof Cube) || !element.box_uv || !element.uv_offset ||
                        element.size !== Cube.prototype.size) {
                        previous = null;
                        output.push(element);
                        continue;
                    }
                    const size = element.size(undefined, 'box_uv');
                    const [sx, sy, sz] = size;
                    const [x, y] = element.uv_offset;
                    if (sx >= 0 && sy >= 0 && sz >= 0 &&
                        uvOutside(bounds, x, y, x + 2 * (sx + sz), y + sy + sz)) {
                        if (!all || view.includes(element)) view.clippedBoxes = true;
                        continue;
                    }
                    const selected = !all || view.includes(element);
                    // Only consecutive boxes in the same stacking layer can
                    // share a fill. Preserve the last (native hit-test) target.
                    if (canStack && previous && previous.selected === selected && previous.x === x && previous.y === y &&
                        previous.size[0] === sx && previous.size[1] === sy && previous.size[2] === sz) {
                        if (previous.count > 1) frame.boxes.delete(output.pop());
                        previous.count++;
                    } else {
                        previous = {x, y, size, selected, first: element, count: 1};
                    }
                    output.push(element);
                    frame.boxes.set(element, previous);
                }
                return output;
            },
            size(element, axis) {
                const box = frame.boxes.get(element);
                return box ? box.size[axis] : element.size(axis, 'box_uv');
            },
            fill(element) {
                const stack = frame.boxes.get(element);
                if (!stack || stack.first !== element || stack.count <= 2) return;
                // Composite the lower fills using the current theme's alpha.
                // The top box draws its original borders and handles all input.
                return 'rgb(from var(--color-uv-background) r g b / calc(1 - pow(1 - alpha, ' + (stack.count - 1) + ')))';
            }
        };
        function render(h) {
            view.version++;
            view.clippedBoxes = false;
            const paintOverlay = vm.mode === 'paint' && vm.uv_overlay;
            if (vm.mcmoUV !== view || (vm.mode !== 'uv' && !paintOverlay) ||
                !state.settings.uv_panel_enabled_when_optimized) {
                bounds = null;
                background.clear();
                return original.call(this, h);
            }
            frame = {boxes: new Map(), selected: null};
            bounds = uvViewBounds(vm);
            try {
                return compiled.render.call(this, h);
            } finally {
                if (!frame.painted) background.clear();
                frame = null;
            }
        }
        function onScroll(event) {
            if (!bounds || event.target !== vm.$refs.viewport) return;
            if (Math.abs(event.target.scrollLeft - bounds.left) > 48 ||
                Math.abs(event.target.scrollTop - bounds.top) > 48) vm.$forceUpdate();
        }
        const root = vm.$el;
        root.addEventListener('scroll', onScroll, true);
        vm.mcmoUV = view;
        options.render = render;
        vm.$forceUpdate();
        return () => {
            background.clear();
            root.removeEventListener('scroll', onScroll, true);
            if (options.render === render) options.render = original;
            if (vm.mcmoUV === view) delete vm.mcmoUV;
            if (!vm._isDestroyed) vm.$forceUpdate();
        };
    }

    // Keep the original element, classes, tooltip, toggle attribute, key and
    // listeners. A functional icon has no child instance or render watcher.
    function createRowIcon(Icon) {
        const cache = new Map();
        let getIcon = Blockbench.getIconNode;
        return Vue.extend({
            functional: true,
            render(h, {data}) {
                const {icon, color} = data.attrs;
                if (typeof icon !== 'string' || icon.length > 128 ||
                    (color && typeof color !== 'string')) return h(Icon, data);
                if (getIcon !== Blockbench.getIconNode) {
                    getIcon = Blockbench.getIconNode;
                    cache.clear();
                }
                const key = icon + '\0' + (color || '');
                let shape = cache.get(key);
                if (!shape) {
                    const node = Blockbench.getIconNode(icon, color);
                    shape = {tag: node.tagName, classes: node.className, color: node.style.color,
                        src: node.getAttribute('src'), text: node.textContent};
                    if (cache.size >= 128) cache.clear();
                    cache.set(key, shape);
                }
                // Data and listeners belong to this VNode. Only immutable icon
                // descriptions are shared between rows.
                delete data.attrs.icon;
                delete data.attrs.color;
                if (shape.src != null) data.attrs.src = shape.src;
                data.staticClass = data.staticClass ? data.staticClass + ' ' + shape.classes : shape.classes;
                data.style = {color: shape.color};
                return h(shape.tag, data, shape.text);
            }
        });
    }

    function watchOutlineCamera(moved, setHeld) {
        const listeners = [];
        const controlsByPreview = new Map();
        const held = new Set();
        const observer = typeof MutationObserver === 'function' ? new MutationObserver(syncControls) : null;

        function watchParents() {
            if (!observer) return;
            observer.disconnect();
            // A plugin can delete a viewport without emitting resize_window.
            // Observe only the held canvas's parent chain while it is held.
            for (const {canvas} of held) {
                for (let parent = canvas.parentNode; parent; parent = parent.parentNode) {
                    observer.observe(parent, {childList: true});
                }
            }
        }
        function syncControls() {
            const wasHeld = held.size > 0;
            for (const [preview, entry] of controlsByPreview) {
                if (preview.canvas === entry.canvas && entry.canvas.isConnected &&
                    preview.controls === entry.controls && Preview.all.includes(preview)) continue;
                entry.dispose();
                controlsByPreview.delete(preview);
                held.delete(entry);
            }
            for (const preview of Preview.all) {
                const {canvas, controls} = preview;
                if (!canvas?.isConnected || preview.offscreen || controls?.domElement !== canvas ||
                    !controls.addEventListener || !controls.removeEventListener || controlsByPreview.has(preview)) continue;
                const entry = {canvas, controls};
                const start = () => {
                    if (!canvas.isConnected || held.has(entry)) return;
                    held.add(entry);
                    setHeld(true);
                    watchParents();
                };
                const end = () => {
                    if (!held.delete(entry)) return;
                    if (!held.size) setHeld(false);
                    watchParents();
                };
                controls.addEventListener('start', start);
                controls.addEventListener('end', end);
                // Through 5.1 only updateSceneScale emits the Blockbench
                // event. Direct controls.update() still emits change.
                const legacy = String(controls.updateSceneScale).includes('update_camera_position');
                if (legacy) controls.addEventListener('change', moved);
                entry.dispose = () => {
                    controls.removeEventListener('start', start);
                    controls.removeEventListener('end', end);
                    if (legacy) controls.removeEventListener('change', moved);
                };
                controlsByPreview.set(preview, entry);
            }
            if (wasHeld && !held.size) setHeld(false);
            watchParents();
        }
        function release(event) {
            if (!held.size || (event.type === 'visibilitychange' && !document.hidden) ||
                (event.type === 'pointerup' && event.pointerType === 'touch') ||
                (event.type === 'touchend' && event.touches?.length) ||
                (event.type === 'mouseup' && event.buttons)) return;
            held.clear();
            watchParents();
            setHeld(false);
        }
        listen(Blockbench, 'update_camera_position', moved, listeners);
        listen(Blockbench, 'resize_window', syncControls, listeners);
        window.addEventListener('blur', release);
        const releaseEvents = ['mouseup', 'pointerup', 'pointercancel', 'touchend', 'touchcancel', 'visibilitychange'];
        for (const type of releaseEvents) document.addEventListener(type, release, true);
        syncControls();
        return () => {
            window.removeEventListener('blur', release);
            for (const type of releaseEvents) document.removeEventListener(type, release, true);
            for (const cleanup of listeners) safe(cleanup);
            for (const {dispose} of controlsByPreview.values()) safe(dispose);
            controlsByPreview.clear();
            held.clear();
            observer?.disconnect();
        };
    }

    function patchCubeRows(panel) {
        const Tree = Vue.component('vue-tree-item');
        const Icon = Vue.component('dynamic-icon');
        const template = Tree?.options.template;
        if (!panel || !Icon || typeof template !== 'string' || !template.includes('class="outliner_object"') ||
            !template.includes('<dynamic-icon') || Tree.options.components['dynamic-icon'] !== Icon) return;
        const iconRenderer = String(Icon.options.render);
        if (!['getIconNode', 'textContent', '$listeners'].every(token => iconRenderer.includes(token))) return;
        const native = Vue.compile(template);
        const dynamicClasses = template.includes(':class="getOutlinerNodeClasses(node)"');
        const classMethod = Tree.options.methods.getOutlinerNodeClasses;
        if (dynamicClasses && !String(classMethod).includes('get_outliner_node_classes')) return;
        const optimized = dynamicClasses
            ? template.replace(':class="getOutlinerNodeClasses(node)"', ':class="{selected: mcmoRowSelected}"')
            : template.replace('selected: node.selected }"', 'selected: mcmoRowSelected }"');
        if (optimized === template) return;
        const fast = Vue.compile(optimized);
        if (fast.staticRenderFns.length !== native.staticRenderFns.length) return;
        const InlineIcon = createRowIcon(Icon);
        // An unrelated status-bar or viewport repaint otherwise visits the
        // stacked descendants of every expanded branch. Isolate the scroll
        // container once without clipping, resizing or hiding any row.
        const list = panel.$el?.querySelector('ul#cubes_list');
        const isolate = list && !list.style.isolation;
        if (isolate) list.style.isolation = 'isolate';
        const rows = new Map();
        const pending = panel.$children.slice();
        let stopCamera;
        let cameraHeld = false;
        let frame = null;
        let timer = null;
        let quietAfter = 0;
        let batchSize = 24;
        let disposed = false;
        function customClasses(vm) {
            return dynamicClasses && (Blockbench.events?.get_outliner_node_classes?.length ||
                rows.get(vm)?.classGetter !== vm.getOutlinerNodeClasses);
        }
        function render(h) {
            if (disposed || !rows.has(this) || customClasses(this) || !(this.node instanceof Cube)) {
                return native.render.call(this, h);
            }
            return fast.render.call(this, h);
        }
        function attach(vm) {
            if (vm._isDestroyed || vm.constructor !== Tree || vm.options !== panel.options ||
                !(vm.node instanceof Cube) || vm.node.children || rows.has(vm) ||
                vm.$options.render !== native.render || 'mcmoRowSelected' in vm) return;

            const options = vm.$options;
            // Vue binds declared methods on each instance. Leave a directly
            // replaced row method or a custom component registration alone.
            if (options.components['dynamic-icon'] !== Icon || (dynamicClasses &&
                (options.methods.getOutlinerNodeClasses !== classMethod ||
                 vm.getOutlinerNodeClasses?.name !== 'bound ' + classMethod.name))) return;
            const components = Object.create(options.components);
            components['dynamic-icon'] = InlineIcon;
            const previous = Object.getOwnPropertyDescriptor(options, 'components');
            options.components = components;
            options.render = render;
            vm.mcmoRowSelected = !!vm.node.selected;
            // Selection alone only changes the class on the existing div.
            // Vue still owns input, model binding, toggles and every event.
            const unwatch = vm.$watch(() => !!vm.node.selected, selected => {
                vm.mcmoRowSelected = selected;
                if (customClasses(vm) || options.render !== render) {
                    vm.$forceUpdate();
                } else if (vm.$el?.firstElementChild) {
                    const row = vm.$el.firstElementChild;
                    row.classList.toggle('selected', selected);
                    // Vue 2 caches the last class string written by its patcher.
                    // The next full render must reconcile even after a rapid
                    // deselect + disable or a subsequent third-party hook.
                    row._prevClass = undefined;
                }
            });
            function forget() { rows.delete(vm); }
            vm.$once('hook:beforeDestroy', forget);
            const cleanup = () => {
                vm.$off('hook:beforeDestroy', forget);
                unwatch();
                if (options.render === render) options.render = native.render;
                if (options.components === components) {
                    if (previous) Object.defineProperty(options, 'components', previous);
                    else delete options.components;
                }
                delete vm.mcmoRowSelected;
                if (!vm._isDestroyed) vm.$forceUpdate();
            };
            rows.set(vm, {cleanup, classGetter: vm.getOutlinerNodeClasses});
            if (vm._isMounted) vm.$forceUpdate();
        }

        // Newly opened groups and newly created Cubes take the short path on
        // first mount. Convert already mounted rows in bounded batches.
        function beforeMount() {
            if (disposed) return;
            if (outlinerSwitchHeld) {
                pending.push(this);
                return;
            }
            attach(this);
        }
        const hooks = Tree.options.beforeMount;
        const installed = (hooks || []).concat(beforeMount);
        Tree.options.beforeMount = installed;
        function cameraMoved(event) {
            const preview = event?.preview ?? event?.target?.preview;
            if (preview?.canvas?.isConnected && !preview.offscreen) quietAfter = performance.now() + 100;
        }
        function cancelBatch() {
            frame = cancelFrame(frame);
            timer = cancelTimer(timer);
        }
        function setCameraHeld(held) {
            cameraHeld = held;
            if (held) cancelBatch();
            else {
                quietAfter = performance.now() + 100;
                scheduleBatch();
            }
        }
        function scheduleBatch() {
            if (disposed || cameraHeld || frame !== null || timer !== null) return;
            const remaining = quietAfter - performance.now();
            if (remaining > 0) {
                timer = setTimeout(updateBatch, Math.ceil(remaining));
                return;
            }
            // A background Electron window can suspend animation frames.
            frame = requestAnimationFrame(updateBatch);
            timer = setTimeout(updateBatch, 50);
        }
        const wakeAfterSwitch = () => {
            quietAfter = performance.now() + 100;
            scheduleBatch();
        };
        outlinerRowSchedulers.add(wakeAfterSwitch);
        function updateBatch() {
            if (disposed) return;
            cancelBatch();
            if (cameraHeld || outlinerSwitchHeld) return;
            // Lines in the queue are still native and can respond to clicks.
            // Defer only MCMO's conversion while the user moves a camera.
            if (performance.now() < quietAfter) {
                scheduleBatch();
                return;
            }
            const start = performance.now();
            let budget = batchSize;
            while (pending.length && budget-- > 0) {
                const vm = pending.pop();
                if (vm._isDestroyed || vm.constructor !== Tree) continue;
                if (vm.node?.children) {
                    for (const child of vm.$children) if (child.constructor === Tree) pending.push(child);
                }
                attach(vm);
            }
            if (!pending.length) {
                stopCamera?.();
                stopCamera = null;
                return;
            }
            // Include the Vue patch queued by $forceUpdate in the cost of
            // the batch. Timing only attach() misses most of the work.
            Vue.nextTick(() => {
                if (disposed) return;
                const elapsed = performance.now() - start;
                if (elapsed > 2) batchSize = Math.max(8, Math.floor(batchSize / 2));
                else if (elapsed < 1) batchSize = Math.min(48, batchSize + 8);
                scheduleBatch();
            });
        }
        if (pending.length) {
            stopCamera = watchOutlineCamera(cameraMoved, setCameraHeld);
            scheduleBatch();
        }
        return () => {
            disposed = true;
            outlinerRowSchedulers.delete(wakeAfterSwitch);
            cancelBatch();
            stopCamera?.();
            stopCamera = null;
            pending.length = 0;
            if (isolate && list.style.isolation === 'isolate' && !list.style.getPropertyPriority('isolation')) {
                list.style.removeProperty('isolation');
            }
            if (Tree.options.beforeMount === installed && installed[installed.length - 1] === beforeMount &&
                installed.length === (hooks?.length || 0) + 1 && (!hooks || hooks.every((fn, i) => installed[i] === fn))) {
                if (hooks) Tree.options.beforeMount = hooks;
                else delete Tree.options.beforeMount;
            } else if (Tree.options.beforeMount?.includes(beforeMount)) {
                Tree.options.beforeMount = Tree.options.beforeMount.filter(fn => fn !== beforeMount);
            }
            for (const {cleanup} of rows.values()) cleanup();
            rows.clear();
        };
    }

    function syncVuePanels() {
        if (panelCleanup) {
            if (state.enabled && state.settings.vue_panels) return;
            panelCleanup();
            panelCleanup = null;
        }
        if (!state.enabled || !state.settings.vue_panels || typeof Vue === 'undefined' ||
            !Vue.version.startsWith('2.') || !Vue.compile) return;
        const cleanups = [safe(() => patchCubeRows(Outliner.vue)), safe(() => patchUVSelection(UVEditor.vue))];
        panelCleanup = () => { for (const cleanup of cleanups) if (cleanup) safe(cleanup); };
    }

// ---- uv_panel.js ----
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

// ---- uv_drag.js ----
    // Integer boxes inside their common bounds have a path-independent
    // translation. Fractional sizes, invalid or oversize layouts retain the
    // host's per-sample floor/clamp order, including negative offsets.
    function uniformUVBoxes(list) {
        const w = UVEditor.getUVWidth(), h = UVEditor.getUVHeight();
        if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h)) return false;
        for (const c of list) {
            if (c.size !== Cube.prototype.size) return false;
            const [u, v] = c.uv_offset, [x,y,z] = c.size(undefined, Format.box_uv_float_size !== true);
            if (!Number.isSafeInteger(u) || !Number.isSafeInteger(v) ||
                !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !Number.isSafeInteger(z) ||
                x < 0 || y < 0 || z < 0 || u < 0 || v < 0 || u + 2*(x+z) > w || v+y+z > h) return false;
        }
        return true;
    }

    function boxUVStream(list, selected) {
        if (renderers.size !== 1 || Project.view_mode !== 'textured' || settings.pixel_grid?.value ||
            Texture.all.length !== 1 || Project.elements.length !== list.length || selected.size !== list.length) return;
        const binding = renderers.get(Preview.selected?.renderer), cache = binding?.cache;
        const bulk = cache?.bulk, tex = Texture.all[0];
        if (!binding?.usingBuffers || !cache?.bulkActive || !bulk?.uvShift || bulk.invalid ||
            bulk.entries.length !== list.length || cache.workspace !== 'edit' || cache.rebuild ||
            cache.dirty.size || cache.selectionDirty.size || cache.removed.size || cache.paintGrid ||
            bulk.uniforms.mcmoOperation.value || bulk.ghost.visible || bulk.sliderPreview ||
            tex.frameCount > 1 || !bulk.materials.has(tex.getMaterial()) ||
            !list.every(c => bulk.lookup.has(c) && c.mesh.material === tex.getMaterial())) return;
        const w = Format.per_texture_uv_size ? tex.getUVWidth() : Project.texture_width;
        const h = Format.per_texture_uv_size ? tex.getUVHeight() : Project.texture_height;
        // Integral shifts on a power-of-two grid preserve the native 1/64
        // UV inset, even on mirrored or rotated faces.
        if (![w,h].every(n => Number.isInteger(n) && n > 0 && n <= 65536 && !(n & (n-1)))) return;
        return {binding, cache, bulk, tex, w, h};
    }

    // dragFace owns selection, its undo snapshots, the UV constraints and
    // the final commit. Only replace the stock mouse driver for Move UV.
    // The shared native drag() also handles resize, vertices and other tools.
    function installUVDrag(cleanups, stats) {
        const vm = UVEditor.vue, controller = Cube.preview_controller;
        const methods = vm?.$options?.methods;
        const own = vm && Object.getOwnPropertyDescriptor(vm, 'drag');
        const original = own?.value, face = vm?.dragFace;
        const project = activeProject, update = controller.updateUV, updateView = Canvas.updateView;
        const source = bulkFunctionSource(methods?.drag);
        const faceSource = bulkFunctionSource(methods?.dragFace);
        const stock = (code, ...tokens) => tokens.every(token => code.includes(token));
        stats.uvDrags = stats.uvMoves = stats.uvPreviews = stats.uvSlots = stats.uvBoxPreviews = stats.uvGPUPreviews = 0;
        if (!own?.writable || !original || !face || original.name !== 'bound ' + methods?.drag?.name ||
            face.name !== 'bound ' + methods?.dragFace?.name ||
            !stock(source, 'mousemove touchmove', 'mouseup touchend', 'Math.round(', '.scrollLeft', '.scrollTop',
                '.getResolution(', '.loadData()', 'Canvas.updateView({elements,element_aspects:{uv:', '.dragging_uv', 'Undo.cancelEdit()') ||
            !stock(faceSource, 'this.drag(', '.isBoxUV()', 'move_texture_with_uv', 'Move UV') ||
            !stock(bulkFunctionSource(update), 'uv_offset', 'attributes.uv', 'update_uv', 'updatePixelGrid(') ||
            !stock(bulkFunctionSource(updateView), 'element_aspects', '.updateUV(', 'update_view')) return;

        let active = true, gesture, timer;
        const stockListeners = () => controller.events?.update_uv?.length === 1 &&
            controller.events.update_uv[0] === markCubeUV &&
            !(Blockbench.events?.update_view || []).some(fn => fn !== bufferViewListener && fn !== previewScheduler?.wake);
        function targets(options) {
            const event = options?.event;
            if (!active || gesture || vm.drag !== drag || vm.dragFace !== face || vm !== UVEditor.vue ||
                vm.mode !== 'uv' || !state.enabled || !Modes.edit || !project || Project !== project ||
                !Object.isExtensible(project) || Object.hasOwn(project, 'unselect') || typeof project.unselect !== 'function' ||
                Project.EditSession || activeProject !== project || Transformer.dragging || Undo.current_save?.aspects?.uv_only !== true ||
                event?.type !== 'mousedown' || event.button !== 0 || event.which > 1 || !vm.$refs.viewport ||
                !vm.$refs.frame?.isConnected || options.onStart || options.uv_grid === false ||
                (options.snap !== 1 && (options.snap !== undefined || typeof canvasGridSize !== 'function')) ||
                (BarItems.move_texture_with_uv?.value && vm.texture) || Canvas.updateView !== updateView ||
                controller !== Cube.preview_controller || controller.updateUV !== update || !stockListeners() ||
                !stock(bulkFunctionSource(options.onDrag), '.uv_offset[0]=Math.floor(', '.uv_offset[1]=Math.floor(',
                    'Undo.initEdit(', '.getSelectedFaces(') ||
                !stock(bulkFunctionSource(options.onEnd), '.disableAutoUV()', 'Undo.finishEdit("Move UV")')) return;
            const list = Undo.current_save.aspects.elements;
            if (!Array.isArray(list) || !list.length || !list.every(c => c?.constructor === Cube &&
                c.preview_controller === controller && c.mesh && !c.locked && c.selected)) return;
            return list;
        }

        function drag(options) {
            const list = this === vm && targets(options);
            if (!list) return original.apply(this, arguments);
            const {event, onDrag, onAbort, onEnd, snap} = options;
            const viewport = vm.$refs.viewport, sx = viewport.scrollLeft, sy = viewport.scrollTop;
            const box = snap === 1 && list.every(c => c.box_uv);
            const selected = new Set(list);
            const batch = box && list.length >= 32 && uniformUVBoxes(list);
            let stream = batch && boxUVStream(list, selected);
            let queued, shifted = false;
            const undo = Undo;
            let save = undo.current_save, x = 0, y = 0, started = false, pending = false, raf = null;
            let boxes, version, closed = false;
            const off = [];
            const owned = () => Project === project && Undo === undo && save && undo.current_save === save;
            const listenTo = (node, name, callback, capture = false) => {
                node.addEventListener(name, callback, capture);
                off.push(() => node.removeEventListener(name, callback, capture));
            };

            function moveBoxes() {
                const view = vm.mcmoUV;
                if (!box || !view || view.clippedBoxes || !state.settings.uv_panel_enabled_when_optimized ||
                    vm.mode !== 'uv' || vm.$refs.viewport !== viewport || !vm.$refs.frame) return false;
                // Vue can merge identical boxes. Move only its current visible
                // representatives, without changing their stacking or events.
                if (version !== view.version || !boxes) {
                    version = view.version;
                    boxes = [];
                    for (const node of vm.$refs.frame.querySelectorAll('[data-mcmo-box]:not(.unselected)')) {
                        const cube = OutlinerNode.uuids[node.dataset.mcmoBox];
                        if (!selected.has(cube)) {
                            boxes = null;
                            return false;
                        }
                        boxes.push({node, cube});
                    }
                }
                if (!boxes.length) return false;
                for (const {node, cube} of boxes) {
                    if (!node.isConnected) return false;
                    node.style.left = vm.toPixels(cube.uv_offset[0]);
                    node.style.top = vm.toPixels(cube.uv_offset[1]);
                }
                UVEditor.displayTools();
                UVEditor.updateUVNavigator();
                stats.uvBoxPreviews++;
                return true;
            }

            function previewStream() {
                if (!stream) return false;
                const {binding, cache, bulk, tex, w, h} = stream;
                if (renderers.size !== 1 || binding.cache !== cache || !binding.usingBuffers || cache.rebuild ||
                    !cache.bulkActive || cache.bulk !== bulk || bulk.invalid || cache.dirty.size ||
                    cache.removed.size || cache.selectionDirty.size || bulk.uniforms.mcmoOperation.value ||
                    Project.view_mode !== 'textured' || Texture.all[0] !== tex || tex.frameCount > 1 ||
                    settings.pixel_grid?.value || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
                    (Format.per_texture_uv_size ? tex.getUVWidth() : Project.texture_width) !== w ||
                    (Format.per_texture_uv_size ? tex.getUVHeight() : Project.texture_height) !== h) return false;
                bulk.uvShift.set(x/w, -y/h);
                uvDragPreview = stream;
                shifted = true;
                stats.uvGPUPreviews++;
                return true;
            }

            function stopStream() {
                if (!stream) return;
                if (uvDragPreview === stream) uvDragPreview = null;
                stream.bulk.uvShift.set(0,0);
                stream = null;
                shifted = false;
            }

            function flush(final = false, native = false) {
                if (uvDragFrame === preview) uvDragFrame = null;
                raf = cancelFrame(raf);
                if (!owned()) return;
                if (queued) {
                    const {u,v,e} = queued;
                    queued = null;
                    if (u !== x || v !== y) apply(u,v,e);
                }
                if (pending || ((native || final) && shifted)) {
                    pending = false;
                    if (!moveBoxes() && !final) UVEditor.loadData();
                    const local = controller.updateUV === update && Canvas.updateView === updateView && stockListeners();
                    if (!final && !native && local && previewStream()) {
                        previewScheduler?.wake();
                        stats.uvPreviews++;
                        return;
                    }
                    stopStream();
                    const previous = uvDragWrite;
                    if (local) uvDragWrite = selected;
                    try {
                        Canvas.updateView({elements: local ? list : Project.elements, element_aspects: {uv: true}});
                    } finally {
                        uvDragWrite = previous;
                    }
                    previewScheduler?.wake();
                    stats.uvPreviews++;
                }
                if (final) UVEditor.loadData();
            }

            function move(e) {
                if (closed) return;
                if (!owned() || !Modes.edit || !active || vm !== UVEditor.vue ||
                    vm.$refs.viewport !== viewport || !viewport.isConnected) return cancel();
                const step = snap ?? UVEditor.grid / canvasGridSize(e.shiftKey || Pressing.overrides.shift,
                    e.ctrlOrCmd || Pressing.overrides.ctrl);
                const dx = vm.inner_width / UVEditor.getResolution(0) / step;
                const dy = vm.inner_height / UVEditor.getResolution(1) / step;
                if (!(dx > 0 && dy > 0 && Number.isFinite(step))) return;
                const u = Math.round((e.clientX - event.clientX + viewport.scrollLeft - sx) / dx) / step;
                const v = Math.round((e.clientY - event.clientY + viewport.scrollTop - sy) / dy) / step;
                if (u === (queued?.u ?? x) && v === (queued?.v ?? y)) return;
                // The first delta creates the native undo snapshot. Further
                // whole-box samples can use the last absolute position.
                if (batch && started) queued = {u,v,e};
                else apply(u,v,e);
                stats.uvMoves++;
                if (raf == null) {
                    uvDragFrame = preview;
                    raf = requestAnimationFrame(preview);
                }
            }

            function preview() {
                if (closed || uvDragFrame !== preview) return;
                if (!owned() || !active || !Modes.edit || vm !== UVEditor.vue || !viewport.isConnected) return cancel();
                flush();
            }

            function apply(u,v,e) {
                const applied = onDrag(u-x, v-y, e);
                if (!started) {
                    save = undo.current_save;
                    started = vm.dragging_uv = true;
                    invalidateInactiveModes();
                }
                x += applied[0];
                y += applied[1];
                pending = true;
            }

            function finish(commit) {
                if (closed) return;
                closed = true;
                gesture = null;
                if (uvDragFrame === preview) uvDragFrame = null;
                raf = cancelFrame(raf);
                for (const dispose of off) dispose();
                try {
                    if (!owned()) return;
                    if (!started || !commit) {
                        stopStream();
                        if (!started) onAbort?.();
                        undo.cancelEdit(started);
                        if (started) {
                            moveBoxes();
                            UVEditor.loadData();
                        }
                        return;
                    }
                    flush(true);
                    if (!owned()) return;
                    uvDragFinish = save.aspects;
                    try { onEnd(); }
                    finally { uvDragFinish = null; }
                } finally {
                    stopStream();
                    // Suppress the click generated by this drag, not the next
                    // gesture. A simple click must retain native selection.
                    if (commit && started && active) {
                        timer = setTimeout(() => { timer = null; vm.dragging_uv = false; }, 10);
                    } else vm.dragging_uv = false;
                }
            }
            const cancel = () => finish(false);
            // unselect_project is dispatched after Project and the active
            // Undo system have been cleared. Revert while the old tab still
            // owns them. The temporary method belongs only to this gesture.
            const unselect = project.unselect;
            function leave() {
                if (this === project) cancel();
                return unselect.apply(this, arguments);
            }
            Object.defineProperty(project, 'unselect', {value: leave, writable: true, configurable: true});
            off.push(() => { if (project.unselect === leave) delete project.unselect; });
            if (stream) stream.sync = () => {
                if (!owned()) return cancel();
                flush(false, true);
            };
            timer = cancelTimer(timer);
            gesture = {cancel};
            stats.uvDrags++;
            listenTo(document, 'mousemove', move);
            listenTo(document, 'mouseup', () => finish(true));
            listenTo(document, 'pointercancel', cancel, true);
            listenTo(document, 'keydown', e => { if (e.key === 'Escape') cancel(); }, true);
            listenTo(document, 'visibilitychange', () => { if (document.hidden) cancel(); });
            // 5.x dispatches mouseup on blur. Complete the last preview
            // explicitly on hosts that omit it, ignoring child input blur.
            listenTo(window, 'blur', e => { if (e.target === window) finish(true); });
        }
        Object.defineProperty(vm, 'drag', {...own, value: drag});
        listen(Blockbench, 'unselect_mode unselect_project', () => gesture?.cancel(), cleanups);
        cleanups.unshift(() => {
            active = false;
            try { gesture?.cancel(); }
            finally {
                if (timer != null) {
                    timer = cancelTimer(timer);
                    vm.dragging_uv = false;
                }
                if (vm.drag === drag) Object.defineProperty(vm, 'drag', own);
            }
        });
    }

// ---- fps.js ----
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

// ---- ui.js ----
    let actions = [];
    let mcmo_floating_widget = null;
    let mcmo_command_epoch = 0;
    let mcmo_command_timer = null;
    let mcmo_command_raf = null;
    let mcmo_progress_timer = null;
    let mcmo_progress_raf = null;
    let mcmo_progress_pending = null;

    function registerAction(id, options) {
        const action = new Action(id, options);
        actions.push(action);
        return action;
    }

    function cancelMCMOCommand() {
        mcmo_command_epoch++;
        mcmo_command_timer = cancelTimer(mcmo_command_timer);
        mcmo_command_raf = cancelFrame(mcmo_command_raf);
    }

    function afterMCMOProgressPaint(fn) {
        cancelMCMOCommand();
        const epoch = mcmo_command_epoch;
        const projectKey = getMCMOProjectKey();
        const run = () => {
            if (epoch !== mcmo_command_epoch) return;
            cancelMCMOCommand();
            if (projectKey === getMCMOProjectKey()) safe(fn);
        };
        // Hidden or occluded windows can suspend animation frames entirely.
        mcmo_command_timer = setTimeout(run, 100);
        if (typeof requestAnimationFrame === 'function') {
            mcmo_command_raf = requestAnimationFrame(() => {
                if (epoch !== mcmo_command_epoch) return;
                mcmo_command_raf = null;
                mcmo_command_timer = cancelTimer(mcmo_command_timer);
                mcmo_command_timer = setTimeout(run, 0);
            });
        }
    }

    function runMCMOCommand(label, fn) {
        setMCMOProgress(label, 0.05, true);
        afterMCMOProgressPaint(fn);
    }

    function formatCompactCount(value) {
        const count = Math.max(0, Number(value) || 0);
        if (count >= 1000000) return (count / 1000000).toFixed(count >= 10000000 ? 0 : 1).replace(/\.0$/, '') + 'm';
        if (count >= 1000) return (count / 1000).toFixed(count >= 10000 ? 1 : 1).replace(/\.0$/, '') + 'k';
        return String(count);
    }

    function positionFloatingWidget() {
        if (!mcmo_floating_widget || typeof document === 'undefined') return;
        const status_bar = document.getElementById && document.getElementById('status_bar');
        const fps_node = document.querySelector && document.querySelector('#mcmo_fps_counter, .fps_counter_display');
        if (status_bar && fps_node && fps_node.parentNode === status_bar) {
            if (mcmo_floating_widget.parentNode !== status_bar || mcmo_floating_widget.nextSibling !== fps_node) {
                status_bar.insertBefore(mcmo_floating_widget, fps_node);
            }
            return;
        }
        if (status_bar && mcmo_floating_widget.parentNode !== status_bar) status_bar.appendChild(mcmo_floating_widget);
    }

    function createFloatingWidget() {
        if (!state.settings.floating_controls_enabled || typeof document === 'undefined' || mcmo_floating_widget) return;
        const node = document.createElement('div');
        node.id = 'mcmo_floating_widget';
        node.className = 'f_right';
        node.style.cssText = [
            'display:flex',
            'align-items:center',
            'height:100%',
            'gap:4px',
            'padding:0 0 0 4px!important',
            'width:auto',
            'min-width:0',
            'max-width:none',
            'box-sizing:border-box',
            'border-left:1px solid rgba(24,26,31,.95)',
            'background:transparent',
            'box-shadow:none',
            'font:12px var(--font-ui, sans-serif)',
            'color:var(--color-text, #f2f5fb)',
            'user-select:none',
            'pointer-events:auto'
        ].join(';');
        node.innerHTML = [
            '<button data-mcmo="opt" title="优化多 Cube 模型与动画" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">auto_fix_high</i></button>',
            '<button data-mcmo="reb" title="重建 VBO 缓存" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">refresh</i></button>',
            '<button data-mcmo="res" title="恢复原生渲染与面板" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">undo</i></button>',
            '<button data-mcmo="uv" title="切换 UV 面板性能模式" style="all:unset;width:24px!important;height:24px!important;min-width:24px!important;max-width:24px!important;flex:0 0 24px;display:flex;align-items:center;justify-content:center;border-radius:3px;color:inherit;cursor:pointer;box-sizing:border-box"><i class="material-icons" style="font-size:15px;line-height:15px">ac_unit</i></button>',
            '<div data-mcmo-readout style="position:relative;width:auto;min-width:0;max-width:78px;flex:0 1 auto;height:100%;padding:0;display:flex;align-items:center;box-sizing:border-box;overflow:hidden">',
            '<span data-mcmo-dot style="width:5px;height:5px;border-radius:50%;background:#7b8494;margin-right:6px;flex:0 0 auto"></span>',
            '<span data-mcmo-status style="min-width:0;max-width:62px;line-height:22px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:monospace;color:var(--color-text,#f2f5fb)">空闲</span>',
            '<div data-mcmo-progress-track style="position:absolute;left:0;right:0;bottom:2px;height:2px;opacity:0;background:rgba(255,255,255,.10);border-radius:2px;overflow:hidden"><div data-mcmo-bar style="width:0%;height:100%;background:#4aa3ff;transition:width .16s ease"></div></div>',
            '</div>'
        ].join('');
        const widget_buttons = node.querySelectorAll ? node.querySelectorAll('button') : [];
        Array.prototype.forEach.call(widget_buttons, button => {
            button.addEventListener('mouseenter', () => {
                button.style.background = 'rgba(255,255,255,.16)';
                button.style.color = '#fff';
            });
            button.addEventListener('mouseleave', () => {
                button.style.background = 'transparent';
                button.style.color = 'inherit';
                updateFloatingWidget();
            });
        });
        node.addEventListener('click', event => {
            const button = event.target && event.target.closest && event.target.closest('[data-mcmo]');
            if (!button) return;
            const action = button.getAttribute('data-mcmo');
            if (action === 'opt') runMCMOCommand('优化中', () => optimizeModel(false));
            if (action === 'reb') runMCMOCommand('重建中', () => rebuildOptimized(false));
            if (action === 'res') runMCMOCommand('恢复中', () => restoreModel(false));
            if (action === 'uv') toggleUVPanel();
        });
        const status_bar = document.getElementById && document.getElementById('status_bar');
        const fps_node = document.querySelector && document.querySelector('#mcmo_fps_counter, .fps_counter_display');
        if (status_bar && fps_node && fps_node.parentNode === status_bar) {
            status_bar.insertBefore(node, fps_node);
        } else if (status_bar) {
            status_bar.appendChild(node);
        } else {
            document.body.appendChild(node);
        }
        mcmo_floating_widget = node;
        updateFloatingWidget();
    }

    function updateFloatingWidget() {
        if (!mcmo_floating_widget) return;
        const status = mcmo_floating_widget.querySelector('[data-mcmo-status]');
        const readout = mcmo_floating_widget.querySelector('[data-mcmo-readout]');
        const dot = mcmo_floating_widget.querySelector('[data-mcmo-dot]');
        const uvButton = mcmo_floating_widget.querySelector('[data-mcmo="uv"]');
        if (uvButton) {
            const enabled = state.settings.uv_panel_enabled_when_optimized === true;
            const limited = !enabled;
            uvButton.title = limited ? 'UV 面板：性能模式' : 'UV 面板：已启用，完全显示';
            uvButton.setAttribute('aria-pressed', limited ? 'true' : 'false');
            uvButton.style.background = limited ? 'rgba(74,163,255,.18)' : 'transparent';
            uvButton.style.color = limited ? '#fff' : 'inherit';
            uvButton.style.boxShadow = limited ? 'inset 0 0 0 1px rgba(91,180,255,.28)' : 'none';
        }
        if (!status) return;
        if (state.enabled) {
            const cubes = state.last_cube_count || 0;
            const chunks = state.last_chunk_count || 0;
            const timeline = removeTimelinePatch && Modes.animate;
            status.textContent = state.usingBuffers ? `${formatCompactCount(cubes)} 块` : timeline ? '时间轴' : '原生';
            if (readout) readout.title = (timeline ? '已启用时间轴优化，' : '') + (state.usingBuffers
                ? `${cubes} 个方块，${chunks} 个 VBO 批次` : '当前视图使用原生渲染');
            if (dot) {
                dot.style.background = timeline || state.usingBuffers ? '#3fbf7f' : '#d6a357';
                dot.style.boxShadow = '0 0 4px rgba(63,191,127,.45)';
            }
        } else {
            status.textContent = '空闲';
            if (readout) readout.title = 'MCMO 空闲';
            if (dot) {
                dot.style.background = '#7b8494';
                dot.style.boxShadow = 'none';
            }
        }
        positionFloatingWidget();
    }

    function applyMCMOProgress(label, value, active) {
        if (!mcmo_floating_widget) return;
        const status = mcmo_floating_widget.querySelector('[data-mcmo-status]');
        const bar = mcmo_floating_widget.querySelector('[data-mcmo-bar]');
        const track = mcmo_floating_widget.querySelector('[data-mcmo-progress-track]');
        if (status && label) status.textContent = label;
        if (bar) {
            const pct = Math.max(0, Math.min(100, Math.round((Number(value) || 0) * 100)));
            bar.style.width = pct + '%';
            bar.style.background = active ? '#4aa3ff' : '#6fcf97';
        }
        if (track) track.style.opacity = active ? '1' : '0';
        positionFloatingWidget();
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
    }

    function flushMCMOProgress() {
        mcmo_progress_raf = null;
        const pending = mcmo_progress_pending;
        mcmo_progress_pending = null;
        if (!pending) return;
        applyMCMOProgress(pending.label, pending.value, pending.active);
    }

    function setMCMOProgress(label, value, active) {
        mcmo_progress_pending = { label, value, active };
        if (mcmo_progress_raf) return;
        if (typeof requestAnimationFrame === 'function') {
            mcmo_progress_raf = requestAnimationFrame(flushMCMOProgress);
        } else {
            mcmo_progress_raf = setTimeout(flushMCMOProgress, 16);
        }
    }

    function finishMCMOProgress(label, success) {
        if (!mcmo_floating_widget) return;
        if (mcmo_progress_raf) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(mcmo_progress_raf);
            else clearTimeout(mcmo_progress_raf);
            mcmo_progress_raf = null;
        }
        mcmo_progress_pending = null;
        const bar = mcmo_floating_widget.querySelector('[data-mcmo-bar]');
        const status = mcmo_floating_widget.querySelector('[data-mcmo-status]');
        const track = mcmo_floating_widget.querySelector('[data-mcmo-progress-track]');
        if (status && label) status.textContent = label;
        if (bar) {
            bar.style.width = '100%';
            bar.style.background = success ? '#6fcf97' : '#d98f4a';
        }
        if (track) track.style.opacity = '1';
        positionFloatingWidget();
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
        mcmo_progress_timer = setTimeout(() => {
            mcmo_progress_timer = null;
            if (bar) bar.style.width = '0%';
            if (track) track.style.opacity = '0';
            updateFloatingWidget();
        }, 1800);
    }

    function registerUI() {
        const optimize_action = registerAction('mcmo_optimize_model', {
            name: '优化多 Cube 模型与动画',
            description: '缓存 Cube 顶点和索引，优化大纲、UV 面板和时间轴关键帧',
            icon: 'view_in_ar',
            category: 'tools',
            click: () => runMCMOCommand('优化中', () => optimizeModel(false))
        });
        const restore_action = registerAction('mcmo_restore_model', {
            name: '恢复原生渲染与面板',
            description: '关闭当前项目的面板优化并释放 VBO 缓存',
            icon: 'visibility',
            category: 'tools',
            click: () => runMCMOCommand('恢复中', () => restoreModel(false))
        });
        const rebuild_action = registerAction('mcmo_rebuild_model', {
            name: '重建 VBO 缓存',
            icon: 'refresh',
            category: 'tools',
            click: () => runMCMOCommand('重建中', () => rebuildOptimized(false))
        });
        const settings_action = registerAction('mcmo_settings', {
            name: '多 Cube 优化器设置',
            icon: 'settings',
            category: 'tools',
            click: openSettingsDialog
        });

        if (typeof MenuBar !== 'undefined' && MenuBar.addAction) {
            safe(() => MenuBar.addAction(optimize_action, 'tools'));
            safe(() => MenuBar.addAction(restore_action, 'tools'));
            safe(() => MenuBar.addAction(rebuild_action, 'tools'));
            safe(() => MenuBar.addAction(settings_action, 'tools'));
        }
        createFloatingWidget();
    }

    function unregisterUI() {
        mcmo_progress_timer = cancelTimer(mcmo_progress_timer);
        cancelMCMOCommand();
        if (mcmo_progress_raf) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(mcmo_progress_raf);
            else clearTimeout(mcmo_progress_raf);
        }
        mcmo_progress_raf = null;
        mcmo_progress_pending = null;
        if (mcmo_floating_widget && mcmo_floating_widget.parentNode) mcmo_floating_widget.parentNode.removeChild(mcmo_floating_widget);
        mcmo_floating_widget = null;
        actions.forEach(action => safe(() => action.delete && action.delete()));
        actions = [];
    }

// ---- plugin.js ----
    function syncUVPanel() {
        if (state.enabled && !state.settings.uv_panel_enabled_when_optimized) {
            installUVAllElementsLimitPatch();
            markMCMOUVStaticIndexDirty();
        } else {
            uninstallUVAllElementsLimitPatch();
        }
        updateFloatingWidget();
    }

    function toggleUVPanel() {
        state.settings.uv_panel_enabled_when_optimized = !state.settings.uv_panel_enabled_when_optimized;
        syncUVPanel();
    }

    function openSettingsDialog() {
        const dialog = new Dialog({
            id: 'mcmo_settings',
            title: '多 Cube 优化器设置',
            form: {
                group_batches: {
                    type: 'checkbox', label: '合并同材质骨骼绘制', value: state.settings.group_batches,
                    description: '在 WebGL 2 视口合并同材质骨骼、贴图 Cube 和轮廓。单贴图模型支持按原生深度排序，复杂材质或排序冲突时保留原生绘制。'
                },
                frustum_culling: {
                    type: 'checkbox', label: '视锥剔除', value: state.settings.frustum_culling,
                    description: '跳过视口外的 Cube 批次。只影响绘制，保留选区、拾取和编辑数据。'
                },
                bulk_transform: {
                    type: 'checkbox', label: '预览枢轴和全选手柄变换', value: state.settings.bulk_transform,
                    description: '支持枢轴和全选手柄预览。缩放模型选中至少 128 个兼容 Cube 时可用 GPU 预览，点击应用后更新模型和盒式 UV。全选的大模型拖动尺寸滑块时只预览形状，松手写入。'
                },
                adaptive_render: {
                    type: 'checkbox', label: '按视角变化调度渲染', value: state.settings.adaptive_render,
                    description: '默认关闭。开启后，编辑模式静止时约每秒重绘 10 次。绘画、动画、显示调整和姿势模式持续绘制。'
                },
                elapsed_fps: {
                    type: 'checkbox', label: '按实际耗时统计 FPS', value: state.settings.elapsed_fps,
                    description: '按实际渲染帧间隔计时。遇到长帧时读数变色，悬停可查看时长。关闭后恢复原生计数器。'
                },
                cube_hover: {
                    type: 'checkbox', label: '优化 Cube 鼠标悬停', value: state.settings.cube_hover,
                    description: '为纯 Cube 模型的悬停、顶点捕捉和刀具移动缩小检测范围。保留原生点击、吸附和切割操作。'
                },
                vue_panels: {
                    type: 'checkbox', label: '优化 Cube 列表和原生 UV 面板', value: state.settings.vue_panels,
                    description: '精简列表图标，合并重叠的盒式 UV，缩放时只绘制视口附近的 UV。'
                },
                resize_preview: {
                    type: 'checkbox', label: '拖动分隔线时预览布局', value: state.settings.resize_preview,
                    description: '拖动时每帧预览一次尺寸，松手后再更新所有面板、视口和元素。'
                },
                timeline_elements: {
                    type: 'checkbox', label: '优化时间轴关键帧', value: state.settings.timeline_elements,
                    description: '仅显示视口附近和选中的关键帧。声音波形和曲线编辑器保留原生绘制。'
                },
                uv_panel_enabled_when_optimized: {
                    type: 'checkbox', label: '启用原生 UV 面板', value: state.settings.uv_panel_enabled_when_optimized,
                    description: '关闭后，所有元素视图使用静态 UV 图层。'
                },
                uv_panel_selected_cube_limit: {
                    type: 'number', label: 'UV 性能模式显示数量',
                    value: state.settings.uv_panel_selected_cube_limit, min: 1, max: 16, step: 1,
                    condition: form => !form.uv_panel_enabled_when_optimized
                }
            },
            onConfirm(form) {
                state.settings.group_batches = !!form.group_batches;
                state.settings.frustum_culling = !!form.frustum_culling;
                previewScheduler?.wake();
                state.settings.bulk_transform = !!form.bulk_transform;
                state.settings.adaptive_render = !!form.adaptive_render;
                state.settings.elapsed_fps = !!form.elapsed_fps;
                state.settings.cube_hover = !!form.cube_hover;
                state.settings.vue_panels = !!form.vue_panels;
                state.settings.resize_preview = !!form.resize_preview;
                state.settings.timeline_elements = !!form.timeline_elements;
                state.settings.uv_panel_enabled_when_optimized = !!form.uv_panel_enabled_when_optimized;
                state.settings.uv_panel_selected_cube_limit = Math.min(16, Math.max(1, Math.round(form.uv_panel_selected_cube_limit) || 5));
                syncFrameRate();
                syncPreviewScheduler();
                syncVuePanels();
                syncHover();
                syncTimeline();
                syncUVPanel();
                dialog.hide();
            }
        });
        dialog.show();
    }

    // Blockbench ends mouse gizmo drags on mouseup, which the browser may
    // omit after pointercancel. Never consume input or release a different pointer.
    let transformPress = null;
    function watchTransformCancellation() {
        function start(event) {
            if (!state.enabled || event.button !== 0 || event.pointerType === 'touch' ||
                typeof Transformer === 'undefined' || event.target !== Transformer.canvas ||
                Mode.selected?.id !== 'edit' || Undo.current_save || transformPress) return;
            transformPress = {id: event.pointerId, canvas: event.target};
        }
        function end(event) {
            if (!transformPress || (event.pointerId != null && transformPress.id !== event.pointerId)) return;
            const {canvas} = transformPress;
            transformPress = null;
            if (event.type === 'pointerup' || !state.enabled || canvas !== Transformer.canvas ||
                !(Transformer.dragging || Transformer.was_clicked) || typeof Transformer.cancelMovement !== 'function') return;
            // Native code ignores button -1 on a real pointercancel.
            const release = new MouseEvent('mouseup', {button: 0, clientX: event.clientX || 0, clientY: event.clientY || 0});
            safe(() => Transformer.cancelMovement(release, false));
        }
        function hidden(event) {
            if (document.hidden) end(event);
        }
        for (const [target, type, fn] of [
            [document, 'pointerdown', start], [document, 'pointerup', end],
            [document, 'pointercancel', end], [document, 'visibilitychange', hidden], [window, 'blur', end]
        ]) {
            target.addEventListener(type, fn, {capture: true, passive: true});
            bufferListeners.push(() => target.removeEventListener(type, fn, true));
        }
    }

    let projectTransition = null;
    let retainedProjectPanels = false;

    // Hold the Outliner root watcher through the first target frame. Native
    // ModelProject.select() still updates the active project synchronously,
    // while Vue applies the keyed tree only after the viewport is responsive.
    function deferOutlinerSwitch() {
        const vm = typeof Panels !== 'undefined' && Panels.outliner?.inside_vue;
        const watcher = vm?._watcher;
        const panel = vm?.$el;
        if (!vm || !watcher || !panel?.isConnected || typeof watcher.update !== 'function' ||
            typeof watcher.run !== 'function' || watcher.vm !== vm || watcher.lazy || watcher.sync) return null;
        const update = watcher.update, run = watcher.run;
        const updateDescriptor = Object.getOwnPropertyDescriptor(watcher, 'update');
        const runDescriptor = Object.getOwnPropertyDescriptor(watcher, 'run');
        if (updateDescriptor ? !updateDescriptor.writable : !Object.isExtensible(watcher)) return null;
        if (runDescriptor ? !runDescriptor.writable : !Object.isExtensible(watcher)) return null;
        let active = true, dirty = false, project = null, raf = null, timer = null, deadline = null, token;
        const inert = panel.inert;
        const ariaBusy = panel.getAttribute('aria-busy');
        const state = {
            loaded(value) {
                project = value;
                // A native target may not emit the optimized preview frame.
                // Keep input blocked only briefly there, while optimized
                // targets retain the longer first-frame safety window.
                if (!enabledProjects.has(value) && deadline != null) {
                    clearTimeout(deadline);
                    deadline = setTimeout(state.release, 100);
                }
            },
            release() {
                if (!active) return;
                active = false;
                token?.delete();
                if (raf != null) cancelAnimationFrame(raf);
                if (timer != null) clearTimeout(timer);
                if (deadline != null) clearTimeout(deadline);
                if (watcher.update === blockedUpdate) {
                    if (updateDescriptor) Object.defineProperty(watcher, 'update', updateDescriptor);
                    else delete watcher.update;
                }
                if (watcher.run === blockedRun) {
                    if (runDescriptor) Object.defineProperty(watcher, 'run', runDescriptor);
                    else delete watcher.run;
                }
                if (dirty && watcher.active && !vm._isDestroyed) update.call(watcher);
                Vue.nextTick(() => {
                    setOutlinerSwitchHeld(false);
                    panel.inert = inert;
                    if (ariaBusy == null) panel.removeAttribute('aria-busy');
                    else panel.setAttribute('aria-busy', ariaBusy);
                });
            }
        };
        function blockedUpdate() {
            if (this !== watcher || !active) return update.apply(this, arguments);
            dirty = true;
        }
        function blockedRun() {
            if (this !== watcher || !active) return run.apply(this, arguments);
            dirty = true;
        }
        Object.defineProperty(watcher, 'update', updateDescriptor
            ? {...updateDescriptor, value: blockedUpdate}
            : {value: blockedUpdate, writable: true, configurable: true});
        Object.defineProperty(watcher, 'run', runDescriptor
            ? {...runDescriptor, value: blockedRun}
            : {value: blockedRun, writable: true, configurable: true});
        panel.inert = true;
        panel.setAttribute('aria-busy', 'true');
        setOutlinerSwitchHeld(true);
        token = Blockbench.on('render_frame', () => {
            // select() may synchronously render the target before it returns.
            // Do not release until loaded() arms this transition after select.
            if (!project) return;
            if (Project !== project) return state.release();
            if (raf != null) return;
            raf = requestAnimationFrame(() => {
                raf = null;
                timer = setTimeout(() => { timer = null; state.release(); }, 0);
            });
        });
        deadline = setTimeout(state.release, 1500);
        return state;
    }

    function deactivateProject(keepPanels = false) {
        transformPress = null;
        cancelMCMOCommand();
        state.enabled = false;
        state.usingBuffers = false;
        syncPreviewScheduler();
        syncHover();
        cameraStats = null;
        editStats = null;
        activeProject = null;
        for (const dispose of bufferListeners.splice(0)) safe(dispose);
        for (const binding of renderers.values()) uninstallPreviewRenderer(binding);
        state.last_cube_count = state.last_chunk_count = 0;
        retainedProjectPanels = keepPanels;
        if (!keepPanels) {
            syncVuePanels();
            syncTimeline();
            syncUVPanel();
        }
    }

    // The panel components are shared by all project tabs. Retain their
    // patches only across one synchronous switch to another optimized tab,
    // before Vue can flush an intermediate native rendering of every row.
    function installProjectTransitions() {
        if (typeof ModelProject !== 'function') return;
        const proto = ModelProject.prototype;
        const own = Object.getOwnPropertyDescriptor(proto, 'select');
        const original = own?.value;
        if (!own?.writable || typeof original !== 'function') return;
        function select() {
            const activeOptimization = state.enabled && activeProject === getMCMOProjectKey();
            const retainedPanels = retainedProjectPanels && ModelProject.all.includes(this);
            if (!(this instanceof ModelProject) || projectTransition || this === getMCMOProjectKey() ||
                (!activeOptimization && !retainedPanels) ||
                this.locked || activeProject?.locked || this.EditSession || activeProject?.EditSession ||
                !ModelProject.all.includes(this)) return original.apply(this, arguments);
            const transition = projectTransition = {from: activeProject, to: this};
            const largeTree = (this.elements?.length || 0) >= 128 &&
                (this.outliner?.length || 0) > 0;
            const outliner = largeTree ? deferOutlinerSwitch() : null;
            let switched = false, optimized = false;
            try {
                const result = original.apply(this, arguments);
                switched = result !== false && getMCMOProjectKey() === this;
                optimized = switched && state.enabled && activeProject === this;
                if (switched) outliner?.loaded(this);
                else outliner?.release();
                return result;
            } catch (error) {
                outliner?.release();
                throw error;
            } finally {
                if (projectTransition === transition) projectTransition = null;
                if (retainedProjectPanels) {
                    if (optimized) retainedProjectPanels = false;
                    else if (!switched) deactivateProject();
                }
            }
        }
        Object.defineProperty(proto, 'select', {...own, value: select});
        listeners.push(() => {
            if (proto.select === select) Object.defineProperty(proto, 'select', own);
            projectTransition = null;
        });
    }

    function unselectProject({project} = {}) {
        // Vue panel patches are independent of the VBO cache. Keep them while
        // moving to an unoptimized tab too. Removing a patched row forces an
        // update for every expanded Cube, and installing it again on return
        // repeats the same tree-wide work. Restore the native panels only when
        // the user explicitly disables MCMO or the plugin is unloaded.
        const keepPanels = !!(projectTransition && projectTransition.from === project &&
            project === activeProject && ModelProject.all.includes(projectTransition.to));
        deactivateProject(keepPanels);
    }

    function optimizeModel(silent) {
        if (!getMCMOProjectKey() || !Project.model_3d ||
            !(Project.elements.length || Project.animations?.length || Modes.animate)) {
            finishMCMOProgress('无模型', false);
            if (!silent) quick('请先打开要优化的模型或动画');
            return;
        }
        enabledProjects.add(Project);
        activeProject = Project;
        if (!state.enabled) {
            registerBufferEvents();
            cameraStats = {billboardSkips: 0};
            safe(() => installBillboardGuard(bufferListeners, cameraStats));
            watchTransformCancellation();
            state.enabled = true;
            safe(() => installResizePreview(bufferListeners, editStats));
            safe(() => installUVDrag(bufferListeners, editStats));
            // ModelScaler is independent of the gizmo and selection hooks.
            // A plugin wrapping updateSelection should not disable the dialog.
            safe(() => installScaleDialog(bufferListeners, editStats));
            safe(() => installBulkActions(bufferListeners, editStats));
            safe(() => installDeleteActions(bufferListeners, editStats));
        }
        syncPreviewScheduler();
        markBuffersStale();
        syncPreviews();
        syncVuePanels();
        syncTimeline();
        syncUVPanel();
        const binding = renderers.get(Preview.selected?.renderer);
        if (binding && canRenderBuffers(binding, Canvas.scene, binding.preview.camera)) {
            try {
                prepareRenderView(binding, Canvas.scene);
            } catch (error) {
                console.error('[MCMO]', error);
                restoreModel(true);
                finishMCMOProgress('缓存失败', false);
                quick('VBO 缓存创建失败，已恢复原生渲染');
                return;
            }
        }
        syncHover();
        const stats = getBufferStats();
        const timeline = removeTimelinePatch && Modes.animate;
        finishMCMOProgress(stats.usingBuffers ? '已缓存' : timeline ? '时间轴' : '原生渲染', true);
        if (!silent) quick(stats.usingBuffers
            ? '已缓存 ' + stats.cachedCubes + ' 个 Cube，' + (stats.batches + stats.selectionDraws) + ' 个绘制批次'
            : timeline ? '已启用时间轴关键帧优化' : '已启用优化，当前视图使用原生渲染');
    }

    function rebuildOptimized(silent) {
        optimizeModel(silent);
    }

    function restoreModel(silent) {
        if (activeProject) enabledProjects.delete(activeProject);
        deactivateProject();
        finishMCMOProgress('已恢复', true);
        if (!silent) quick('已恢复原生面板并释放 VBO 缓存');
    }

    function selectProject({project}) {
        if (project === activeProject) return;
        const continuing = retainedProjectPanels && projectTransition?.to === project &&
            project === getMCMOProjectKey();
        if (!continuing && (state.enabled || activeProject || retainedProjectPanels)) deactivateProject();
        if (project === getMCMOProjectKey() && enabledProjects.has(project)) optimizeModel(true);
    }

    // Blockbench reuses the Plugin instance on a file reload. Keep only
    // project identities (weakly) and preferences, never an old GPU cache.
    const reloadState = Symbol.for('multi_cube_mesh_optimizer.reload');
    let loadedRevision;
    Plugin.register(PLUGIN_ID, {
        title: 'Multi Cube Mesh Optimizer',
        author: 'AI Assistant',
        description: '缓存 Cube 顶点和索引，优化变换手柄、批量删除、视口预览、大纲、UV 和时间轴关键帧。',
        icon: 'view_in_ar',
        version: VERSION,
        variant: 'both',
        min_version: '4.0.0',
        onload() {
            loadedRevision = this.cache_version;
            const resume = this[reloadState];
            delete this[reloadState];
            if (resume) {
                Object.assign(state.settings, resume.settings);
                for (const project of ModelProject.all) if (resume.projects.has(project)) enabledProjects.add(project);
            }
            registerUI();
            syncFrameRate();
            installProjectTransitions();
            installPixelGridReuse();
            listen(Blockbench, 'select_mode', updateFloatingWidget);
            listen(Blockbench, 'unselect_project', unselectProject);
            listen(Blockbench, 'select_project', selectProject);
            listen(Blockbench, 'close_project', ({project = Project} = {}) => {
                if (project === activeProject) deactivateProject();
                enabledProjects.delete(project);
            });
            window.__mcmo_api = {
                isEnabled() { return state.enabled; },
                isCubeHidden() { return false; },
                getCubeOriginalInfo(cube) {
                    const mesh = cube && cube.mesh;
                    return state.enabled && mesh ? {geometry: mesh.geometry, material: mesh.material} : null;
                },
                getStats() {
                    return {...getBufferStats(), frameRate: frameRateDisplay?.stats() ?? null};
                },
                invalidate: invalidateElements
            };
            if (resume && Project && enabledProjects.has(Project)) optimizeModel(true);
        },
        onunload() {
            if (this.cache_version > loadedRevision && !this.disabled) {
                this[reloadState] = {projects: enabledProjects, settings: {...state.settings}};
            }
            removeFrameRate();
            for (const dispose of listeners.splice(0)) safe(dispose);
            deactivateProject();
            unregisterUI();
            delete window.__mcmo_api;
        }
    });
})();
