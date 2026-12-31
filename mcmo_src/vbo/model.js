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
