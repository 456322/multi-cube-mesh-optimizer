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
