    // Recognize the grid built by Cube.preview_controller.updatePixelGrid.
    // A replacement with custom shading, geometry or callbacks stays native.
    function stockPaintGrid(mesh) {
        const grid = mesh.grid_box;
        const object = THREE.Object3D.prototype;
        if (!grid || grid.parent !== mesh || !mesh.children.includes(grid) || grid.constructor !== THREE.LineSegments ||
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

    // Roughly 12 MiB of extra positions per render cache. Dense textures
    // can create far more grid vertices than Cube vertices.
    const paintGridVertexBudget = 1 << 20;
    class PaintGridBatches {
        constructor() {
            this.draws = new Map();
            this.vertices = 0;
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
            record.branch.changed = true;
        }

        matches(record) {
            const grid = record.grid;
            return grid === stockPaintGrid(record.mesh) && grid.geometry === record.gridGeometry &&
                grid.geometry.attributes.position === record.gridAttribute && record.gridAttribute.version === record.gridVersion &&
                grid.material === record.gridMaterial && record.gridColor.equals(grid.material.color) &&
                grid.layers.mask === record.gridMask && record.gridVisible === !!(grid.visible && grid.material.visible);
        }

        clear(branch) {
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
            this.clear(branch);
            const groups = new Map();
            for (const mesh of branch.cached) {
                if (!mesh.visible || branch.native.has(mesh)) continue;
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
                    for (const grid of grids) children.push(grid);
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
                children.push(draw);
            }
            if (cached.length) this.draws.set(branch, cached);
        }

        dispose() {
            for (const branch of this.draws.keys()) this.clear(branch);
        }
    }
