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
