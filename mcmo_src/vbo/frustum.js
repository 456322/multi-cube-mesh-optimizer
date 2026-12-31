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
