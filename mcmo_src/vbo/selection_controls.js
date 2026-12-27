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
