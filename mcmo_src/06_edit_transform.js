    function getNativeMoveSnap(event) {
        const override = Number(state.settings.fast_move_snap) || 0;
        if (override > 0) return override;
        // Blockbench 原生移动/缩放使用 canvasGridSize(shift, ctrl)，比直接读某个 BarItem 更可靠。
        const nativeSnap = safe(() => typeof canvasGridSize === 'function'
            ? canvasGridSize(!!(event && (event.shiftKey || (typeof Pressing !== 'undefined' && Pressing.overrides && Pressing.overrides.shift))), !!(event && (event.ctrlKey || event.metaKey || (typeof Pressing !== 'undefined' && Pressing.overrides && Pressing.overrides.ctrl))))
            : 0, 0);
        if (isFinite(Number(nativeSnap)) && Number(nativeSnap) > 0) return Number(nativeSnap);
        const candidates = [
            () => typeof BarItems !== 'undefined' && BarItems.slider_snap && BarItems.slider_snap.get && BarItems.slider_snap.get(),
            () => typeof BarItems !== 'undefined' && BarItems.grid_size && BarItems.grid_size.get && BarItems.grid_size.get(),
            () => typeof Canvas !== 'undefined' && Canvas.grid_size,
            () => typeof Project !== 'undefined' && Project.grid_size,
            () => typeof settings !== 'undefined' && settings && settings.move_snap && settings.move_snap.value,
            () => typeof settings !== 'undefined' && settings && settings.grid_size && settings.grid_size.value
        ];
        for (const fn of candidates) {
            const v = Number(safe(fn, 0));
            if (isFinite(v) && v > 0) return v;
        }
        return 1;
    }

    function getCubeWorldCenter(cube) {
        const THREE = getTHREE();
        const center = new THREE.Vector3();
        if (cube && cube.mesh && cube.mesh.geometry) {
            updateCubeMeshWorldMatrix(cube);
            const geo = cube.mesh.geometry;
            if (!geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
            if (geo.boundingBox) return geo.boundingBox.getCenter(center).applyMatrix4(cube.mesh.matrixWorld);
            cube.mesh.matrixWorld.decompose(center, new THREE.Quaternion(), new THREE.Vector3());
            return center;
        }
        if (cube && Array.isArray(cube.from) && Array.isArray(cube.to)) {
            center.set((cube.from[0] + cube.to[0]) / 2, (cube.from[1] + cube.to[1]) / 2, (cube.from[2] + cube.to[2]) / 2);
        }
        return center;
    }

    function getFastMoveBaseCenter() {
        const THREE = getTHREE();
        const selectedCubes = getSelectedCubes().filter(c => c && c.mesh);
        if (!THREE || !selectedCubes.length) return new THREE.Vector3();
        const center = new THREE.Vector3();
        selectedCubes.forEach(cube => center.add(getCubeWorldCenter(cube)));
        return center.multiplyScalar(1 / selectedCubes.length);
    }

    function worldAxisVector(axis) {
        const THREE = getTHREE();
        if (!THREE) return null;
        if (axis === 'x') return new THREE.Vector3(1, 0, 0);
        if (axis === 'y') return new THREE.Vector3(0, 1, 0);
        if (axis === 'z') return new THREE.Vector3(0, 0, 1);
        return null;
    }

    function projectAxisToScreen(axis, center, event) {
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        const canvas = event && event.currentTarget;
        const vec = worldAxisVector(axis);
        if (!THREE || !camera || !canvas || !vec) return null;
        const rect = canvas.getBoundingClientRect();
        const p1 = center.clone().project(camera);
        const p2 = center.clone().add(vec).project(camera);
        const sx1 = (p1.x + 1) * 0.5 * rect.width;
        const sy1 = (-p1.y + 1) * 0.5 * rect.height;
        const sx2 = (p2.x + 1) * 0.5 * rect.width;
        const sy2 = (-p2.y + 1) * 0.5 * rect.height;
        const d = new THREE.Vector2(sx2 - sx1, sy2 - sy1);
        if (d.lengthSq() < 0.0001) return null;
        return d.normalize();
    }

    function getNativeGizmoAxis() {
        return safe(() => {
            if (typeof Transformer === 'undefined' || !Transformer) return null;
            const raw = Transformer.hoverAxis || Transformer.axis;
            if (!raw || typeof raw !== 'string') return null;
            return raw;
        }, null);
    }

    function normalizeSingleAxis(raw) {
        if (!raw || typeof raw !== 'string') return null;
        const s = raw.replace(/^N/i, '').toLowerCase();
        if (s === 'x' || s === 'y' || s === 'z') return s;
        return null;
    }

    function getActiveTransformToolMode() {
        return safe(() => {
            const toolbox = (typeof Toolbox !== 'undefined' && Toolbox && Toolbox.selected) ? Toolbox.selected : null;
            const values = [];
            if (toolbox) {
                if (toolbox.id === 'pivot_tool') return 'pivot';
                values.push(toolbox.id, toolbox.name, toolbox.tool, toolbox.transformerMode, toolbox.mode);
            }
            if (typeof BarItems !== 'undefined') {
                values.push(
                    BarItems.move_tool && BarItems.move_tool.value,
                    BarItems.resize_tool && BarItems.resize_tool.value,
                    BarItems.rotate_tool && BarItems.rotate_tool.value,
                    BarItems.transform_tool && BarItems.transform_tool.value,
                    BarItems.tool && BarItems.tool.value
                );
            }
            const v = values.filter(Boolean).join(' ').toLowerCase();

            if (v.includes('resize') || v.includes('scale') || v.includes('stretch')) return 'scale';
            if (v.includes('rotate')) return 'rotate';
            if (v.includes('pivot') || v.includes('origin')) return 'pivot';
            if (v.includes('move') || v.includes('translate')) return 'move';

            // 关键：无法确认当前工具是 move 时，不要默认当 move。
            // Blockbench 的 rotate/resize 依赖原生 pointerdown 时记录的 rotation_ref、resize handle、正负方向等状态；
            // 如果这里误判为 move，MCMO 会接管事件并走代理/合成路径，表现就是：
            // 旋转按绝对轴、resize 方向反、预览和最终结果不一致。
            // 因此未知工具一律视为 native，完全放回 Blockbench 原生路径。
            return 'native';
        }, 'native');
    }

    function getAxisIndex(axis) {
        axis = normalizeSingleAxis(axis) || axis;
        if (axis === 'x') return 0;
        if (axis === 'y') return 1;
        if (axis === 'z') return 2;
        return -1;
    }

    function chooseFastMoveAxis(event, center) {
        const configured = state.settings.fast_move_axis_lock || 'auto';
        if (configured === 'none') return null;
        if (configured === 'x' || configured === 'y' || configured === 'z') return configured;
        if (event.shiftKey) return null;
        const nativeAxis = normalizeSingleAxis(getNativeGizmoAxis());
        if (nativeAxis) return nativeAxis;
        // auto 不再在按下瞬间按“屏幕投影长度”猜轴；等鼠标真的移动几像素后，按拖动方向动态选最贴近的轴。
        return null;
    }

    function chooseFastMoveAxisFromDrag(event) {
        const THREE = getTHREE();
        if (!THREE || !event || !fast_move_start) return null;
        const configured = state.settings.fast_move_axis_lock || 'auto';
        if (configured === 'none' || event.shiftKey) return null;
        if (configured === 'x' || configured === 'y' || configured === 'z') return configured;
        const dx = Number(event.clientX) - Number(fast_move_start.eventX);
        const dy = Number(event.clientY) - Number(fast_move_start.eventY);
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 4) return null;
        const drag = new THREE.Vector2(dx / len, dy / len);
        let best = null;
        let bestScore = -Infinity;
        ['x', 'y', 'z'].forEach(axis => {
            const screenAxis = projectAxisToScreen(axis, fast_move_start.origin, fast_move_start.event || event);
            if (!screenAxis) return;
            const score = Math.abs(drag.dot(screenAxis));
            if (score > bestScore) {
                bestScore = score;
                best = axis;
                fast_move_screen_axis = screenAxis;
            }
        });
        return best;
    }

    function rayClosestParameterOnAxis(ray, axisOrigin, axisDir) {
        const THREE = getTHREE();
        if (!THREE || !ray || !axisOrigin || !axisDir) return 0;
        const d1 = ray.direction.clone().normalize();
        const d2 = axisDir.clone().normalize();
        const r = ray.origin.clone().sub(axisOrigin);
        const a = d1.dot(d1);
        const b = d1.dot(d2);
        const c = d2.dot(d2);
        const d = d1.dot(r);
        const e = d2.dot(r);
        const denom = a * c - b * b;
        if (Math.abs(denom) < 1e-6) return e / c;
        // r = ray.origin - axisOrigin。求轴参数 s 时：
        //   ray.origin + t*d1 ≈ axisOrigin + s*d2
        // 正确解是 s = (a*e - b*d) / (a*c - b*b)。
        // 旧版写成 (b*d - a*e)，符号相反，会导致快速移动沿所选轴反向移动。
        return (a * e - b * d) / denom;
    }

    function getFastMovePlane(event) {
        const THREE = getTHREE();
        const camera = getPreviewCamera();
        if (!THREE || !camera || !event) return null;
        const selectedCubes = getSelectedCubes();
        let origin = getFastMoveBaseCenter();
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir.clone().normalize(), origin);
        const pick = getPickRayFromPointerEvent(event);
        if (!pick) return null;
        const point = new THREE.Vector3();
        if (!pick.ray.intersectPlane(plane, point)) return null;
        return { plane, point, origin };
    }

    function getFastMoveProxyResources() {
        const THREE = getTHREE();
        if (!THREE) return null;
        if (!fast_move_proxy_geometry) fast_move_proxy_geometry = new THREE.BoxGeometry(1, 1, 1);
        if (!fast_move_proxy_material) {
            // 保持材质极简：不关闭 depthTest、不启用 wireframe、不为每个 cube 新建 material。
            // 之前大量 MeshBasicMaterial({depthTest:false, transparent:true}) 在部分环境会诱发 WebGLProgram/LineBasicMaterial 编译风暴。
            fast_move_proxy_material = new THREE.MeshBasicMaterial({ color: 0x3399ff });
            fast_move_proxy_material.name = 'MCMO Fast Move Proxy Material';
        }
        if (!fast_move_proxy_edge_geometry) fast_move_proxy_edge_geometry = new THREE.EdgesGeometry(fast_move_proxy_geometry);
        if (!fast_move_proxy_edge_material) {
            fast_move_proxy_edge_material = new THREE.LineBasicMaterial({ color: 0xffffff });
            fast_move_proxy_edge_material.name = 'MCMO Fast Move Proxy Edge Material';
        }
        return {
            geometry: fast_move_proxy_geometry,
            material: fast_move_proxy_material,
            edgeGeometry: fast_move_proxy_edge_geometry,
            edgeMaterial: fast_move_proxy_edge_material
        };
    }

    function makeFastMoveProxyForBox(worldCenter, quat, size) {
        const THREE = getTHREE();
        const scene = getPreviewScene();
        const res = getFastMoveProxyResources();
        if (!THREE || !scene || !res) return null;
        const proxy = new THREE.Mesh(res.geometry, res.material);
        proxy.name = 'MCMO Fast Move Proxy';
        proxy.position.copy(worldCenter);
        proxy.quaternion.copy(quat || new THREE.Quaternion());
        proxy.scale.set(Math.max(0.001, size.x), Math.max(0.001, size.y), Math.max(0.001, size.z));
        const edges = new THREE.LineSegments(res.edgeGeometry, res.edgeMaterial);
        edges.name = 'MCMO Fast Move Proxy Edges';
        edges.raycast = function() {};
        edges.userData.mcmo_non_interactive = true;
        edges.userData.ignore_raycast = true;
        edges.userData.no_raycast = true;
        proxy.add(edges);
        proxy.raycast = function() {};
        proxy.userData.mcmo_non_interactive = true;
        proxy.userData.ignore_raycast = true;
        proxy.userData.no_raycast = true;
        scene.add(proxy);
        return proxy;
    }

    function makeFastMoveAggregateProxy(cubes) {
        const THREE = getTHREE();
        if (!THREE || !cubes || !cubes.length) return null;
        const box = new THREE.Box3();
        let valid = false;
        cubes.forEach(cube => safe(() => {
            if (!cube || !cube.mesh || !cube.mesh.geometry) return;
            updateCubeMeshWorldMatrix(cube);
            const geo = cube.mesh.geometry;
            if (!geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
            if (!geo.boundingBox) return;
            box.union(geo.boundingBox.clone().applyMatrix4(cube.mesh.matrixWorld));
            valid = true;
        }));
        if (!valid || (box.isEmpty && box.isEmpty())) return null;
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        return makeFastMoveProxyForBox(center, new THREE.Quaternion(), size);
    }

    function makeFastMoveProxyForCube(cube) {
        const THREE = getTHREE();
        if (!THREE || !cube || !cube.mesh || !cube.mesh.geometry) return null;
        updateCubeMeshWorldMatrix(cube);
        const geo = cube.mesh.geometry;
        if (!geo.boundingBox && geo.computeBoundingBox) geo.computeBoundingBox();
        if (!geo.boundingBox) return null;
        const localCenter = geo.boundingBox.getCenter(new THREE.Vector3());
        const localSize = geo.boundingBox.getSize(new THREE.Vector3());
        const worldCenter = localCenter.clone().applyMatrix4(cube.mesh.matrixWorld);
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scale = new THREE.Vector3(1, 1, 1);
        cube.mesh.matrixWorld.decompose(pos, quat, scale);
        return makeFastMoveProxyForBox(worldCenter, quat, new THREE.Vector3(
            Math.max(0.001, Math.abs(localSize.x * scale.x)),
            Math.max(0.001, Math.abs(localSize.y * scale.y)),
            Math.max(0.001, Math.abs(localSize.z * scale.z))
        ));
    }

    function startFastMoveProxy(event) {
        const THREE = getTHREE();
        if (!THREE || fast_move_active) return false;
        const selectedCubes = getSelectedCubes().filter(c => c && c.mesh);
        if (!selectedCubes.length) return false;
        const planeInfo = getFastMovePlane(event);
        if (!planeInfo) return false;
        const mode = getActiveTransformToolMode();
        if (mode !== 'move') return false;
        fast_transform_mode = mode;
        fast_transform_axis_raw = getNativeGizmoAxis();
        fast_transform_last_value = 0;
        fast_move_active = true;
        edit_transform_active = true;
        fast_move_last_update_time = 0;
        fast_move_last_event = null;
        if (fast_move_update_raf) {
            fast_move_update_raf = cancelFrame(fast_move_update_raf);
        }
        fast_move_start = { eventX: event.clientX, eventY: event.clientY, event: event, plane: planeInfo.plane, point: planeInfo.point.clone(), origin: planeInfo.origin.clone(), axisStartT: 0 };
        fast_move_axis = chooseFastMoveAxis(event, fast_move_start.origin);
        if (fast_move_axis) {
            const axisDir = worldAxisVector(fast_move_axis);
            const pick = getPickRayFromPointerEvent(event);
            fast_move_start.axisStartT = pick ? rayClosestParameterOnAxis(pick.ray, fast_move_start.origin, axisDir) : 0;
            fast_move_screen_axis = projectAxisToScreen(fast_move_axis, fast_move_start.origin, event);
        }
        fast_move_last_delta = new THREE.Vector3();
        fast_move_items = [];
        fast_move_proxies = [];
        disposeLightweightHoverHighlight();
        // 快速代理拖动中才使用“完整外观”的临时合并 Mesh 作为预览载体；
        // 普通选中状态下保留真实 Cube，避免看不出哪个 Cube 被选中。
        const selectedVisibility = new Map();
        selectedCubes.forEach(cube => selectedVisibility.set(cube, cube.mesh ? cube.mesh.visible : true));
        // 快速代理拖动必须直接构建临时完整外观 Mesh，不能走普通 selection-preview 重建路径；
        // 普通路径包含选择态/隐藏态保护，某些情况下会直接返回，导致这里又退回蓝色 Box。
        disposeSelectionPreviewMesh();
        const previewMesh = buildSelectionPreviewMesh(selectedCubes);
        if (previewMesh) {
            selection_preview_mesh = previewMesh;
            selectedCubes.forEach(c => selection_preview_cubes.add(c));
            setSelectionPreviewVisible(true);
        }

        const useAggregateProxy = !selection_preview_mesh && selectedCubes.length > FAST_MOVE_PROXY_DETAIL_LIMIT;
        let aggregateProxy = useAggregateProxy ? makeFastMoveAggregateProxy(selectedCubes) : null;
        if (aggregateProxy) fast_move_proxies.push(aggregateProxy);

        selectedCubes.forEach(cube => {
            const item = {
                cube,
                from: Array.isArray(cube.from) ? cube.from.slice() : null,
                to: Array.isArray(cube.to) ? cube.to.slice() : null,
                origin: Array.isArray(cube.origin) ? cube.origin.slice() : null,
                rotation: Array.isArray(cube.rotation) ? cube.rotation.slice() : null,
                meshVisible: selectedVisibility.has(cube) ? selectedVisibility.get(cube) : (cube.mesh ? cube.mesh.visible : true)
            };
            if (aggregateProxy) {
                item.proxy = aggregateProxy;
            } else if (selection_preview_mesh) {
                // 已有完整外观 selection preview 时，不再创建蓝色 Box 代理；拖动时直接移动该预览 Mesh。
                item.proxy = null;
            } else {
                const proxy = makeFastMoveProxyForCube(cube);
                if (proxy) {
                    item.proxy = proxy;
                    fast_move_proxies.push(proxy);
                }
            }
            if (selection_preview_mesh || item.proxy) {
                if (cube.mesh) cube.mesh.visible = false;
            }
            fast_move_items.push(item);
        });
        installFastMoveDocumentListeners();
        updateFastMoveCursor();
        updateView();
        return true;
    }

    function getFastRotateWorldAxis(axis, item) {
        const THREE = getTHREE();
        if (!THREE) return null;
        axis = normalizeSingleAxis(axis) || axis || 'y';
        const local = worldAxisVector(axis);
        if (!local) return null;

        // Blockbench 的 rotate 工具不是绕全局固定 XYZ 转。
        // rotate gizmo 会按当前 rotation_ref / Transformer.rotation_ref 的世界旋转来解释 X/Y/Z，
        // 所以代理预览也必须把轴转换到当前局部/父级空间，而不是直接用 worldAxisVector。
        const q = new THREE.Quaternion();
        const ref = safe(() => (typeof Transformer !== 'undefined' && Transformer && Transformer.rotation_ref) || null, null);
        if (ref && ref.getWorldQuaternion) {
            safe(() => ref.updateMatrixWorld && ref.updateMatrixWorld(true));
            ref.getWorldQuaternion(q);
            return local.applyQuaternion(q).normalize();
        }
        if (item && item.cube && item.cube.mesh && item.cube.mesh.getWorldQuaternion) {
            updateCubeMeshWorldMatrix(item.cube);
            item.cube.mesh.getWorldQuaternion(q);
            return local.applyQuaternion(q).normalize();
        }
        return local.normalize();
    }

    function getFastRotatePreviewQuaternion(item, angleDeg) {
        const THREE = getTHREE();
        if (!THREE || !item || !item.proxy) return null;
        const raw = fast_transform_axis_raw || getNativeGizmoAxis() || 'Y';
        const axis = normalizeSingleAxis(raw) || 'y';
        const axisVec = getFastRotateWorldAxis(axis, item);
        if (!axisVec) return null;
        const base = item.proxy.userData.mcmo_base_quaternion || item.proxy.quaternion;
        // 世界/局部轴增量左乘更接近 three.js 对世界轴旋转的表现；轴本身已经由 rotation_ref 转成世界方向。
        return new THREE.Quaternion().setFromAxisAngle(axisVec, Math.degToRad(angleDeg || 0)).multiply(base);
    }

    function getFastTransformPreviewValueFromDelta(delta, event) {
        const THREE = getTHREE();
        if (!THREE || !delta) return 0;
        if (fast_transform_mode === 'rotate') {
            const dx = Number(event.clientX) - Number(fast_move_start.eventX);
            const dy = Number(event.clientY) - Number(fast_move_start.eventY);
            let angle = (dx - dy) * 0.5;
            const snap = safe(() => typeof getRotationInterval === 'function' ? getRotationInterval(event) : (event && event.ctrlKey ? 1 : 2.5), 2.5);
            if (snap > 0) angle = Math.round(angle / snap) * snap;
            return angle;
        }
        if (fast_transform_mode === 'scale') {
            const raw = String(fast_transform_axis_raw || getNativeGizmoAxis() || fast_move_axis || 'E').toUpperCase();
            let v;
            if (raw === 'E') {
                const dx = Number(event.clientX) - Number(fast_move_start.eventX);
                const dy = Number(event.clientY) - Number(fast_move_start.eventY);
                v = (dx - dy) * 0.03;
            } else {
                const axis = normalizeSingleAxis(raw) || fast_move_axis || 'x';
                v = delta[axis] || 0;
                if (raw[0] === 'N') v = -v;
            }
            const snap = getNativeMoveSnap(event);
            if (snap > 0) v = Math.round(v / snap) * snap;
            return v;
        }
        return delta.length ? delta.length() : 0;
    }

    function getFastPreviewTransformCenter() {
        const THREE = getTHREE();
        if (!THREE || !selection_preview_mesh) return null;
        if (selection_preview_mesh.geometry && selection_preview_mesh.geometry.boundingBox) {
            return selection_preview_mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(selection_preview_mesh.matrixWorld);
        }
        if (selection_preview_mesh.geometry && selection_preview_mesh.geometry.computeBoundingBox) {
            safe(() => selection_preview_mesh.geometry.computeBoundingBox());
            if (selection_preview_mesh.geometry.boundingBox) {
                return selection_preview_mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(selection_preview_mesh.matrixWorld);
            }
        }
        return selection_preview_mesh.getWorldPosition ? selection_preview_mesh.getWorldPosition(new THREE.Vector3()) : null;
    }

    function updateFastMoveCursor() {
        if (!fast_move_active || typeof Transformer === 'undefined' || !Transformer) return;
        const center = getFastPreviewTransformCenter();
        if (!center) return;
        safe(() => {
            Transformer.position.copy(center);
            Transformer.updateMatrixWorld && Transformer.updateMatrixWorld(true);
            // update() 会刷新 gizmo 缩放/朝向/高亮；传入 rotation_ref 可避免重新按隐藏的真实 cube 中心定位。
            Transformer.update && Transformer.update(Transformer.rotation_ref || undefined);
        });
        safe(() => {
            if (typeof Canvas !== 'undefined' && Canvas.pivot_marker && Canvas.pivot_marker.position) {
                Canvas.pivot_marker.position.copy(center);
                Canvas.pivot_marker.updateMatrixWorld && Canvas.pivot_marker.updateMatrixWorld(true);
            }
        });
    }

    function updateFastMoveProxy(event) {
        const THREE = getTHREE();
        if (!THREE || !fast_move_active || !fast_move_start) return;
        const pick = getPickRayFromPointerEvent(event);
        if (!pick) return;
        let delta;
        if (!fast_move_axis && (state.settings.fast_move_axis_lock || 'auto') === 'auto' && !event.shiftKey) {
            const chosen = chooseFastMoveAxisFromDrag(event);
            if (chosen) {
                fast_move_axis = chosen;
                const axisDir = worldAxisVector(fast_move_axis);
                fast_move_start.axisStartT = rayClosestParameterOnAxis(pick.ray, fast_move_start.origin, axisDir);
            }
        }
        if (fast_move_axis) {
            const axisDir = worldAxisVector(fast_move_axis);
            const t = rayClosestParameterOnAxis(pick.ray, fast_move_start.origin, axisDir);
            delta = axisDir.multiplyScalar(t - (fast_move_start.axisStartT || 0));
        } else {
            const point = new THREE.Vector3();
            if (!pick.ray.intersectPlane(fast_move_start.plane, point)) return;
            delta = point.sub(fast_move_start.point);
        }
        const snap = getNativeMoveSnap(event);
        if (snap > 0) {
            delta.set(
                Math.round(delta.x / snap) * snap,
                Math.round(delta.y / snap) * snap,
                Math.round(delta.z / snap) * snap
            );
        }
        fast_move_last_delta.copy(delta);
        fast_transform_last_value = getFastTransformPreviewValueFromDelta(delta, event);
        const updated = new Set();
        if (selection_preview_mesh && !updated.has(selection_preview_mesh)) {
            updated.add(selection_preview_mesh);
            if (!selection_preview_mesh.userData.mcmo_base_position) selection_preview_mesh.userData.mcmo_base_position = selection_preview_mesh.position.clone();
            if (!selection_preview_mesh.userData.mcmo_base_scale) selection_preview_mesh.userData.mcmo_base_scale = selection_preview_mesh.scale.clone();
            if (!selection_preview_mesh.userData.mcmo_base_quaternion) selection_preview_mesh.userData.mcmo_base_quaternion = selection_preview_mesh.quaternion.clone();
            selection_preview_mesh.position.copy(selection_preview_mesh.userData.mcmo_base_position);
            selection_preview_mesh.scale.copy(selection_preview_mesh.userData.mcmo_base_scale);
            selection_preview_mesh.quaternion.copy(selection_preview_mesh.userData.mcmo_base_quaternion);
            if (fast_transform_mode === 'scale') {
                const raw = String(fast_transform_axis_raw || getNativeGizmoAxis() || fast_move_axis || 'E').toUpperCase();
                const v = fast_transform_last_value || 0;
                if (raw === 'E') selection_preview_mesh.scale.multiplyScalar(Math.max(0.01, 1 + v * 0.1));
                else selection_preview_mesh.position.add(delta.clone().multiplyScalar(0.5));
            } else if (fast_transform_mode === 'rotate') {
                const raw = fast_transform_axis_raw || getNativeGizmoAxis() || 'Y';
                const axisVec = getFastRotateWorldAxis(normalizeSingleAxis(raw) || 'y', fast_move_items[0]);
                if (axisVec) selection_preview_mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(axisVec, Math.degToRad(fast_transform_last_value || 0)).multiply(selection_preview_mesh.userData.mcmo_base_quaternion));
            } else {
                selection_preview_mesh.position.add(delta);
            }
            selection_preview_mesh.updateMatrix && selection_preview_mesh.updateMatrix();
            selection_preview_mesh.updateMatrixWorld && selection_preview_mesh.updateMatrixWorld(true);
            updateFastMoveCursor();
        }
        fast_move_items.forEach(item => {
            if (item.proxy && !updated.has(item.proxy)) {
                updated.add(item.proxy);
                if (!item.proxy.userData.mcmo_base_position) item.proxy.userData.mcmo_base_position = item.proxy.position.clone();
                if (!item.proxy.userData.mcmo_base_scale) item.proxy.userData.mcmo_base_scale = item.proxy.scale.clone();
                if (!item.proxy.userData.mcmo_base_quaternion) item.proxy.userData.mcmo_base_quaternion = item.proxy.quaternion.clone();
                item.proxy.position.copy(item.proxy.userData.mcmo_base_position);
                item.proxy.scale.copy(item.proxy.userData.mcmo_base_scale);
                item.proxy.quaternion.copy(item.proxy.userData.mcmo_base_quaternion);
                if (fast_transform_mode === 'scale') {
                    const raw = String(fast_transform_axis_raw || getNativeGizmoAxis() || fast_move_axis || 'E').toUpperCase();
                    const v = fast_transform_last_value || 0;
                    if (raw === 'E') {
                        const factor = Math.max(0.01, 1 + v * 0.1);
                        item.proxy.scale.multiplyScalar(factor);
                    } else {
                        const axis = normalizeSingleAxis(raw) || fast_move_axis || 'x';
                        item.proxy.scale[axis] = Math.max(0.001, item.proxy.userData.mcmo_base_scale[axis] + Math.abs(v));
                        item.proxy.position.add(delta.clone().multiplyScalar(0.5));
                    }
                } else if (fast_transform_mode === 'rotate') {
                    const q = getFastRotatePreviewQuaternion(item, fast_transform_last_value || 0);
                    if (q) item.proxy.quaternion.copy(q);
                } else {
                    item.proxy.position.add(delta);
                }
            }
        });
        updateFastMoveCursor();
        updateFastMoveView();
    }

    function applyFastScaleValue(value) {
        const axisRaw = fast_transform_axis_raw || getNativeGizmoAxis() || 'E';
        const raw = String(axisRaw).toUpperCase();
        const axes = raw === 'E' ? [0, 1, 2]
            : raw.length === 2 && raw[0] !== 'N' ? [getAxisIndex(raw[0].toLowerCase()), getAxisIndex(raw[1].toLowerCase())]
            : [getAxisIndex(raw.toLowerCase())];
        const direction = raw[0] === 'N' ? -1 : 1;
        safe(() => typeof Undo !== 'undefined' && Undo.initEdit && Undo.initEdit({ elements: fast_move_items.map(i => i.cube) }));
        fast_move_items.forEach(item => {
            const cube = item.cube;
            if (!cube || !item.from || !item.to) return;
            cube.from = item.from.slice();
            cube.to = item.to.slice();
            cube.origin = item.origin ? item.origin.slice() : cube.origin;
            axes.forEach(axis => {
                if (axis < 0) return;
                if (typeof cube.resize === 'function') {
                    safe(() => cube.resize(value, axis, direction < 0, null, raw === 'E' || axes.length > 1), null);
                } else {
                    if (direction < 0) cube.from[axis] -= value;
                    else cube.to[axis] += value;
                }
            });
            safe(() => cube.mapAutoUV && cube.mapAutoUV());
            safe(() => cube.init && cube.init());
            safe(() => cube.preview_controller && cube.preview_controller.updateTransform && cube.preview_controller.updateTransform());
            safe(() => cube.preview_controller && cube.preview_controller.updateGeometry && cube.preview_controller.updateGeometry(cube));
            if (cube.mesh) cube.mesh.visible = item.meshVisible;
        });
        safe(() => typeof Canvas !== 'undefined' && Canvas.updateAll && Canvas.updateAll());
        safe(() => typeof Undo !== 'undefined' && Undo.finishEdit && Undo.finishEdit('MCMO fast resize'));
        markChunksForCubes(fast_move_items.map(i => i.cube).filter(Boolean));
        rebuildDirtyChunkMeshesPreserveRestored(fast_move_items.map(i => i.cube).filter(Boolean), true);
        setHoverRecoveryWindow();
    }

    function applyFastRotateValue(angleDeg) {
        const axis = normalizeSingleAxis(fast_transform_axis_raw || getNativeGizmoAxis()) || 'y';
        const axisIndex = getAxisIndex(axis);
        const cubes = fast_move_items.map(i => i.cube).filter(Boolean);
        if (axisIndex < 0 || !cubes.length) return;

        // 先恢复到拖动前状态，再交给 Blockbench 原生 rotateOnAxis。
        // 不能直接 cube.rotation[axis] += angle：Blockbench 的欧拉旋转会受 rotation_ref、local/global/parent space、已有旋转顺序影响。
        fast_move_items.forEach(item => {
            const cube = item.cube;
            if (!cube) return;
            if (item.from && Array.isArray(cube.from)) cube.from = item.from.slice();
            if (item.to && Array.isArray(cube.to)) cube.to = item.to.slice();
            if (item.origin && Array.isArray(cube.origin)) cube.origin = item.origin.slice();
            if (item.rotation && Array.isArray(cube.rotation)) cube.rotation = item.rotation.slice();
            if (cube.mesh) cube.mesh.visible = item.meshVisible;
            safe(() => cube.init && cube.init());
        });

        safe(() => typeof Undo !== 'undefined' && Undo.initEdit && Undo.initEdit({ elements: cubes }));
        if (typeof rotateOnAxis === 'function') {
            safe(() => rotateOnAxis(n => n + angleDeg, axisIndex));
            safe(() => typeof Canvas !== 'undefined' && Canvas.updatePositions && Canvas.updatePositions(true));
            safe(() => typeof Transformer !== 'undefined' && Transformer.updateSelection && Transformer.updateSelection());
            safe(() => typeof afterRotateOnAxis === 'function' && afterRotateOnAxis());
        } else {
            // 极少数环境没有导出 rotateOnAxis 时的保底逻辑
            fast_move_items.forEach(item => {
                const cube = item.cube;
                if (!cube || !Array.isArray(cube.rotation)) return;
                cube.rotation[axisIndex] = (item.rotation ? item.rotation[axisIndex] : 0) + angleDeg;
                cube.rotation_axis = axis;
                safe(() => cube.init && cube.init());
                safe(() => cube.preview_controller && cube.preview_controller.updateTransform && cube.preview_controller.updateTransform());
                safe(() => cube.preview_controller && cube.preview_controller.updateGeometry && cube.preview_controller.updateGeometry(cube));
            });
            safe(() => typeof Canvas !== 'undefined' && Canvas.updateAll && Canvas.updateAll());
        }
        safe(() => typeof Undo !== 'undefined' && Undo.finishEdit && Undo.finishEdit('MCMO fast rotate'));
        markChunksForCubes(cubes);
        rebuildDirtyChunkMeshesPreserveRestored(cubes, true);
        setHoverRecoveryWindow();
    }

    function applyFastMoveDelta(delta) {
        if (!delta || !fast_move_items.length) return;
        safe(() => typeof Undo !== 'undefined' && Undo.initEdit && Undo.initEdit({ elements: fast_move_items.map(i => i.cube) }));
        fast_move_items.forEach(item => {
            const cube = item.cube;
            if (!cube) return;
            if (item.from && Array.isArray(cube.from)) {
                cube.from[0] = item.from[0] + delta.x;
                cube.from[1] = item.from[1] + delta.y;
                cube.from[2] = item.from[2] + delta.z;
            }
            if (item.to && Array.isArray(cube.to)) {
                cube.to[0] = item.to[0] + delta.x;
                cube.to[1] = item.to[1] + delta.y;
                cube.to[2] = item.to[2] + delta.z;
            }
            if (item.origin && Array.isArray(cube.origin)) {
                cube.origin[0] = item.origin[0] + delta.x;
                cube.origin[1] = item.origin[1] + delta.y;
                cube.origin[2] = item.origin[2] + delta.z;
            }
            safe(() => cube.init && cube.init());
            safe(() => cube.preview_controller && cube.preview_controller.updateTransform && cube.preview_controller.updateTransform());
            if (cube.mesh) cube.mesh.visible = item.meshVisible;
        });
        safe(() => typeof Canvas !== 'undefined' && Canvas.updateAll && Canvas.updateAll());
        safe(() => typeof Undo !== 'undefined' && Undo.finishEdit && Undo.finishEdit('MCMO fast move'));
        markChunksForCubes(fast_move_items.map(i => i.cube).filter(Boolean));
        rebuildDirtyChunkMeshesPreserveRestored(fast_move_items.map(i => i.cube).filter(Boolean), true);
        setHoverRecoveryWindow();
    }

    function cleanupFastMoveProxyObjects() {
        uninstallFastMoveDocumentListeners();
        fast_move_update_raf = cancelFrame(fast_move_update_raf);
        fast_move_last_event = null;
        fast_move_proxies.forEach(proxy => safe(() => {
            if (proxy.parent) proxy.parent.remove(proxy);
        }));
        fast_move_proxies = [];
    }

    function scheduleFastMoveProxyUpdate(event) {
        if (!fast_move_active || !event) return;
        fast_move_last_event = event;
        if (fast_move_update_raf) return;
        fast_move_update_raf = requestAnimationFrame((ts) => {
            fast_move_update_raf = null;
            if (!fast_move_active || !fast_move_last_event) return;
            const fps = Math.max(30, Math.min(240, Number(state.settings.fast_move_preview_fps) || 75));
            const interval = 1000 / fps;
            if (ts - fast_move_last_update_time >= interval) {
                const e = fast_move_last_event;
                fast_move_last_event = null;
                fast_move_last_update_time = ts;
                updateFastMoveProxy(e);
            }
            if (fast_move_active && fast_move_last_event) scheduleFastMoveProxyUpdate(fast_move_last_event);
        });
    }

    function installFastMoveDocumentListeners() {
        uninstallFastMoveDocumentListeners();
        if (typeof document === 'undefined') return;
        const move = function(e) {
            if (!fast_move_active) return;
            scheduleFastMoveProxyUpdate(e);
            stopEvent(e);
        };
        const up = function(e) {
            if (!fast_move_active) return;
            finishFastMoveProxy(false);
            async_pick_suppress_until = nowMs() + Math.max(0, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0);
            stopEvent(e);
        };
        const cancel = function(e) {
            if (e && e.key === 'Escape') cancelFastMoveProxy();
        };
        if (state.settings.fast_move_use_document_pointermove) {
            document.addEventListener('mousemove', move, { capture: true, passive: false });
            document.addEventListener('pointermove', move, { capture: true, passive: false });
            fast_move_doc_cleanups.push(() => document.removeEventListener('mousemove', move, { capture: true, passive: false }));
            fast_move_doc_cleanups.push(() => document.removeEventListener('pointermove', move, { capture: true, passive: false }));
        }
        document.addEventListener('mouseup', up, { capture: true, passive: false });
        document.addEventListener('pointerup', up, { capture: true, passive: false });
        document.addEventListener('keydown', cancel, true);
        fast_move_doc_cleanups.push(() => document.removeEventListener('mouseup', up, { capture: true, passive: false }));
        fast_move_doc_cleanups.push(() => document.removeEventListener('pointerup', up, { capture: true, passive: false }));
        fast_move_doc_cleanups.push(() => document.removeEventListener('keydown', cancel, true));
    }

    function uninstallFastMoveDocumentListeners() {
        fast_move_doc_cleanups.forEach(fn => safe(fn));
        fast_move_doc_cleanups = [];
    }

    function finishFastMoveProxy(skipApply) {
        if (!fast_move_active) return;
        const delta = fast_move_last_delta ? fast_move_last_delta.clone() : null;
        const scalarValue = fast_transform_last_value || 0;
        const shouldApply = fast_transform_mode === 'move'
            ? (!skipApply && delta && delta.lengthSq && delta.lengthSq() > 0.000001)
            : (!skipApply && Math.abs(scalarValue) > 0.000001);
        cleanupFastMoveProxyObjects();
        fast_move_items.forEach(item => { if (item.cube && item.cube.mesh) item.cube.mesh.visible = item.meshVisible; });
        if (shouldApply) {
            if (fast_transform_mode === 'scale') applyFastScaleValue(scalarValue);
            else if (fast_transform_mode === 'rotate') applyFastRotateValue(scalarValue);
            else applyFastMoveDelta(delta);
        }
        const changedCubes = fast_move_items.map(item => item && item.cube).filter(Boolean);
        disposeSelectionPreviewMesh();
        fast_move_active = false;
        edit_transform_active = false;
        fast_move_start = null;
        fast_move_items = [];
        fast_move_last_delta = null;
        fast_move_axis = null;
        fast_move_screen_axis = null;
        fast_transform_mode = 'move';
        fast_transform_axis_raw = null;
        fast_transform_last_value = 0;
        if (!refreshAsyncPickIndexForCubes(changedCubes, { rebuildWhenLarge: true })) {
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }
        scheduleViewUpdate();
    }

    function cancelFastMoveProxy() {
        if (!fast_move_active) return;
        cleanupFastMoveProxyObjects();
        fast_move_items.forEach(item => { if (item.cube && item.cube.mesh) item.cube.mesh.visible = item.meshVisible; });
        disposeSelectionPreviewMesh();
        fast_move_active = false;
        edit_transform_active = false;
        fast_move_start = null;
        fast_move_items = [];
        fast_move_last_delta = null;
        fast_move_axis = null;
        fast_move_screen_axis = null;
        fast_transform_mode = 'move';
        fast_transform_axis_raw = null;
        fast_transform_last_value = 0;
        uninstallFastMoveDocumentListeners();
        scheduleViewUpdate();
    }

    function disposeFastMoveSharedResources() {
        cleanupFastMoveProxyObjects();
        safe(() => fast_move_proxy_geometry && fast_move_proxy_geometry.dispose && fast_move_proxy_geometry.dispose());
        safe(() => fast_move_proxy_material && fast_move_proxy_material.dispose && fast_move_proxy_material.dispose());
        safe(() => fast_move_proxy_edge_geometry && fast_move_proxy_edge_geometry.dispose && fast_move_proxy_edge_geometry.dispose());
        safe(() => fast_move_proxy_edge_material && fast_move_proxy_edge_material.dispose && fast_move_proxy_edge_material.dispose());
        fast_move_proxy_geometry = null;
        fast_move_proxy_material = null;
        fast_move_proxy_edge_geometry = null;
        fast_move_proxy_edge_material = null;
    }

    function handleNativeTransformClickSuppressEvent(e) {
        if (!isCubeEditContextActive()) return false;
        const mode = getActiveTransformToolMode();
        if ((e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0) {
            const overGizmo = isNativeTransformGizmoPointerDown(e, getPreviewFromEvent(e)) || !!getNativeGizmoAxis();
            if (overGizmo && mode !== 'move') {
                native_transform_click_suppress_until = nowMs() + 600;
                captureTransformGizmoRectCache(e);
                edit_transform_active = true;
                native_edit_transform_active = true;
                native_edit_transform_moved = false;
                native_edit_transform_down_x = Number(e.clientX || 0);
                native_edit_transform_down_y = Number(e.clientY || 0);
                freezeOutlinerDuringEditDrag();
                disposeLightweightHoverHighlight();
                ensureSmoothEditUIPatch();
                ensureSmoothEditVuePatch();
                if (smooth_edit_ui_patch) smooth_edit_ui_patch.dirty = true;
                extendSmoothUVSuppressWindow(1800);
                scheduleSmoothEditUIFlush(Math.max(300, Number(state.settings.defer_interface_updates_during_smooth_edit_ms) || 180));
            }
        }
        if ((e.type === 'pointermove' || e.type === 'mousemove') && Number(e.buttons || 0) !== 0 && native_edit_transform_active && mode !== 'move') {
            const dx = Number(e.clientX || 0) - native_edit_transform_down_x;
            const dy = Number(e.clientY || 0) - native_edit_transform_down_y;
            if ((dx * dx + dy * dy) >= 9) native_edit_transform_moved = true;
            edit_transform_active = true;
            native_edit_transform_active = true;
            ensureSmoothEditVuePatch();
            extendSmoothUVSuppressWindow(1800);
            scheduleEditDragPivotMarkerUpdate();
        }
        if ((e.type === 'pointerup' || e.type === 'mouseup') && native_edit_transform_active && mode !== 'move') {
            const now = nowMs();
            finalizeNativeEditInteraction(now);
            transform_gizmo_rect_cache = null;
            native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + 220);
            native_edit_transform_moved = false;
        }
        return false;
    }

    function handleExperimentalFastMoveEditEvent(e) {
        if (!isCubeEditContextActive() || !state.settings.fast_move_proxy_enabled) return false;
        const trigger = state.settings.fast_move_trigger || 'alt';
        const trigger_ok = trigger === 'always' || e.altKey;
        if ((e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0 && trigger_ok) {
            if (getActiveTransformToolMode() !== 'move') return false;
            const gizmoAxis = getNativeGizmoAxis();
            if (!gizmoAxis) return false;
            if (startFastMoveProxy(e)) {
                stopEvent(e);
                return true;
            }
        }
        if (fast_move_active && (e.type === 'mousemove' || e.type === 'pointermove')) {
            scheduleFastMoveProxyUpdate(e);
            stopEvent(e);
            return true;
        }
        if (fast_move_active && (e.type === 'pointerup' || e.type === 'mouseup' || e.type === 'click')) {
            finishFastMoveProxy(e.type === 'click');
            async_pick_suppress_until = nowMs() + Math.max(0, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0);
            stopEvent(e);
            return true;
        }
        return false;
    }

    function scheduleEditDragPivotMarkerUpdate() {
        if (edit_drag_pivot_update_raf) return;
        edit_drag_pivot_update_raf = requestAnimationFrame(() => {
            edit_drag_pivot_update_raf = null;
            if (!state.enabled || !isCubeEditContextActive()) return;
            if (!native_edit_transform_active && !edit_transform_active && !isNativeTransformInteractionActive()) return;
            const mode = getActiveTransformToolMode();
            getSelectedCubes().forEach(cube => safe(() => {
                if (!cube || !cube.mesh) return;
                if (cube.preview_controller && cube.preview_controller.updateTransform) cube.preview_controller.updateTransform(cube);
                if (mode === 'pivot' && cube.preview_controller && cube.preview_controller.updateGeometry) cube.preview_controller.updateGeometry(cube);
                updateCubeMeshWorldMatrix(cube);
            }));
            if (mode === 'rotate') {
                safe(() => {
                    if (typeof Canvas === 'undefined' || !Canvas.pivot_marker) return;
                    const marker = Canvas.pivot_marker;
                    if (marker.parent && marker.parent.updateMatrixWorld) marker.parent.updateMatrixWorld(true);
                    marker.updateMatrixWorld && marker.updateMatrixWorld(true);
                });
                safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.update && Transformer.update(Transformer.rotation_ref || undefined));
            } else {
                safe(() => typeof Canvas !== 'undefined' && Canvas.updatePivotMarker && Canvas.updatePivotMarker());
                safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.updateSelection && Transformer.updateSelection());
                safe(() => typeof Transformer !== 'undefined' && Transformer && Transformer.update && Transformer.update(Transformer.rotation_ref || undefined));
            }
            updateView();
        });
    }

    function installNativeTransformFollowListener() {
        if (native_transform_follow_cleanups.length || typeof document === 'undefined') return;
        const handleMove = function(e) {
            if (e) last_pointer_event = e;
            if (!state.enabled || !isCubeEditContextActive() || !isSmoothEditOperationMode()) return;
            if (e && (e.__mcmo_synthetic || e.mcmo_synthetic)) return;
            if (e && Number(e.buttons || 0) === 0) return;
            if (!isNativeTransformInteractionActive()) return;
            if (getActiveTransformToolMode() === 'rotate') {
                extendSmoothUVSuppressWindow(1800);
                scheduleEditDragPivotMarkerUpdate();
                return;
            }
            edit_transform_active = true;
            native_edit_transform_active = true;
            extendSmoothUVSuppressWindow(1800);
            scheduleEditDragPivotMarkerUpdate();
        };
        const handleUp = function(e) {
            if (e) last_pointer_event = e;
            if (!native_edit_transform_active && !edit_transform_active) return;
            if (e && (e.__mcmo_synthetic || e.mcmo_synthetic)) return;
            scheduleEditDragPivotMarkerUpdate();
            setTimeout(() => {
                if (!native_edit_transform_active && !edit_transform_active) return;
                finalizeNativeEditInteraction(nowMs());
            }, 0);
        };
        document.addEventListener('mousemove', handleMove, { capture: true, passive: true });
        document.addEventListener('pointermove', handleMove, { capture: true, passive: true });
        document.addEventListener('mouseup', handleUp, { capture: true, passive: true });
        document.addEventListener('pointerup', handleUp, { capture: true, passive: true });
        native_transform_follow_cleanups.push(() => document.removeEventListener('mousemove', handleMove, { capture: true, passive: true }));
        native_transform_follow_cleanups.push(() => document.removeEventListener('pointermove', handleMove, { capture: true, passive: true }));
        native_transform_follow_cleanups.push(() => document.removeEventListener('mouseup', handleUp, { capture: true, passive: true }));
        native_transform_follow_cleanups.push(() => document.removeEventListener('pointerup', handleUp, { capture: true, passive: true }));
    }

    function uninstallNativeTransformFollowListener() {
        native_transform_follow_cleanups.forEach(fn => safe(fn));
        native_transform_follow_cleanups = [];
    }

    function handleSmoothNativeEditTransformEvent(e) {
        if (!isCubeEditContextActive() || !isSmoothEditOperationMode()) return false;
        if (state.settings.fast_move_proxy_enabled || state.settings.edit_drag_throttle) return false;
        const now = nowMs();
        const leftPointerDown = (e.type === 'pointerdown' || e.type === 'mousedown') && Number(e.button || 0) === 0;
        const hoverGizmo = !!getNativeGizmoAxis() || safe(() => {
            if (typeof Transformer === 'undefined' || !Transformer) return false;
            return !!(Transformer.hoverAxis || Transformer.hover_axis || Transformer.axis || Transformer.selectedAxis || Transformer.selected_axis);
        }, false);
        const overGizmo = leftPointerDown ? isNativeTransformGizmoPointerDown(e, getPreviewFromEvent(e)) : hoverGizmo;
        if (leftPointerDown) {
            if (overGizmo) {
                captureTransformGizmoRectCache(e);
                edit_transform_active = true;
                native_edit_transform_active = true;
                native_edit_transform_moved = false;
                native_edit_transform_down_x = Number(e.clientX || 0);
                native_edit_transform_down_y = Number(e.clientY || 0);
                freezeOutlinerDuringEditDrag();
                disposeLightweightHoverHighlight();
                ensureSmoothEditUIPatch();
                ensureSmoothEditVuePatch();
                if (smooth_edit_ui_patch) smooth_edit_ui_patch.dirty = true;
                extendSmoothUVSuppressWindow(1800);
                scheduleSmoothEditUIFlush(Math.max(300, Number(state.settings.defer_interface_updates_during_smooth_edit_ms) || 180));
            }
            return false;
        }
        if ((e.type === 'pointermove' || e.type === 'mousemove') && Number(e.buttons || 0) !== 0 && (native_edit_transform_active || isNativeTransformInteractionActive())) {
            const dx = Number(e.clientX || 0) - native_edit_transform_down_x;
            const dy = Number(e.clientY || 0) - native_edit_transform_down_y;
            if ((dx * dx + dy * dy) >= 9) native_edit_transform_moved = true;
            edit_transform_active = true;
            native_edit_transform_active = true;
            extendSmoothUVSuppressWindow(1800);
            scheduleEditDragPivotMarkerUpdate();
            return false;
        }
        if ((e.type === 'pointerup' || e.type === 'mouseup') && native_edit_transform_active) {
            finalizeNativeEditInteraction(now);
            transform_gizmo_rect_cache = null;
            native_transform_click_suppress_until = Math.max(native_transform_click_suppress_until || 0, now + 220);
            native_edit_transform_moved = false;
            return false;
        }
        return false;
    }

    function finalizeLegacyEditDragThrottle(e) {
        edit_transform_active = false;
        native_edit_transform_active = false;
        async_pick_suppress_until = nowMs() + Math.min(220, Math.max(120, Number(state.settings.suspend_async_pick_after_edit_drag_ms) || 0));
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        flushDeferredEditUpdates();
        const changed = getEffectiveSelectedCubesForMCMO().filter(c => c && c.mesh);
        if (changed.length) {
            scheduleEditChunkSync(changed, state.settings.defer_chunk_sync_after_edit_ms, !isSmoothEditOperationMode());
        }
        if (!refreshAsyncPickIndexForCubes(changed, { rebuildWhenLarge: true })) {
            scheduleAsyncPickIndexRebuild(isSmoothEditOperationMode() ? state.settings.defer_pick_index_after_edit_ms : 120, true);
        }
        stopEvent(e);
    }

    function handleLegacyEditDragThrottleEvent(e) {
        if (!isCubeEditContextActive() || !state.settings.edit_drag_throttle) return false;
        const buttons = Number(e.buttons || 0);
        if (e.type === 'pointerup' || e.type === 'mouseup' || buttons === 0) {
            if (edit_transform_active) {
                finalizeLegacyEditDragThrottle(e);
                return true;
            }
            return false;
        }
        if (e.type !== 'mousemove' && e.type !== 'pointermove') return false;
        if (buttons === 0) return false;
        if (getActiveTransformToolMode() !== 'move') return false;
        if (!edit_transform_active) {
            edit_transform_active = true;
            freezeOutlinerDuringEditDrag();
            tempHideUnselectedRestoredDuringEditDrag();
        }
        if (state.settings.hide_hover_highlight_during_edit_drag) disposeLightweightHoverHighlight();
        scheduleSyntheticDragMove(e, state.settings.edit_drag_mousemove_interval);
        stopEvent(e);
        return true;
    }

    function installEditDragThrottleListeners() {
        if (edit_drag_throttle_active || typeof document === 'undefined') return;
        const handler = function(e) {
            if (!isCubeEditContextActive()) return;
            if (!isPreviewCanvasEvent(e)) return;
            if (e.__mcmo_synthetic || e.mcmo_synthetic) return;
            if ((state.settings.fast_move_proxy_enabled || state.settings.edit_drag_throttle) && handleNativeTransformClickSuppressEvent(e)) return;
            if (handleExperimentalFastMoveEditEvent(e)) return;
            if (handleSmoothNativeEditTransformEvent(e)) return;
            handleLegacyEditDragThrottleEvent(e);
        };
        const targets = getPreviewCanvases().filter(Boolean);
        ['mousedown', 'pointerdown', 'mousemove', 'pointermove', 'mouseup', 'pointerup', 'click'].forEach(type => {
            targets.forEach(target => safe(() => {
                target.addEventListener(type, handler, { capture: true, passive: false });
                edit_event_cleanups.push(() => target.removeEventListener(type, handler, { capture: true, passive: false }));
            }));
        });
        edit_drag_throttle_active = true;
        installEditUpdateDeferPatch();
        log('edit drag throttle installed on', targets.length, 'targets');
    }

    function uninstallEditDragThrottleListeners() {
        edit_event_cleanups.forEach(fn => safe(fn));
        edit_event_cleanups = [];
        edit_drag_throttle_active = false;
        edit_transform_active = false;
        native_edit_transform_active = false;
        edit_drag_pivot_update_raf = cancelFrame(edit_drag_pivot_update_raf);
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        cancelFastMoveProxy();
        flushDeferredEditUpdates();
    }

    function tempHideUnselectedRestoredDuringEditDrag() {
        if (!state.settings.hide_unselected_restored_during_edit_drag) return;
        edit_drag_temp_hidden_cubes.clear();
        const selectedSet = new Set(getEffectiveSelectedCubesForMCMO());
        if (typeof Cube === 'undefined' || !Array.isArray(Cube.all)) return;
        Cube.all.forEach(cube => {
            if (!cube || selectedSet.has(cube)) return;
            if (!state.hidden_cubes.has(cube) && render_state_map.has(cube) && cube.mesh) {
                safe(() => {
                    cube.mesh.visible = false;
                    if (cube.mesh.raycast) cube.mesh.raycast = function() {};
                    edit_drag_temp_hidden_cubes.add(cube);
                });
            }
        });
    }

    function restoreTempHiddenDuringEditDrag() {
        if (!edit_drag_temp_hidden_cubes || !edit_drag_temp_hidden_cubes.size) return;
        edit_drag_temp_hidden_cubes.forEach(cube => safe(() => {
            if (!cube || !cube.mesh) return;
            // 只恢复“仍然处于真实恢复状态”的 Cube。已经被 hideCube 收回的不要强行 visible=true，
            // 避免选择变化/取消选择/导航恢复交错时出现错误可见或错误隐藏。
            if (!state.hidden_cubes.has(cube) && render_state_map.has(cube)) cube.mesh.visible = true;
        }));
        edit_drag_temp_hidden_cubes.clear();
        scheduleViewUpdate();
    }

    function installEditUpdateDeferPatch() {
        if (edit_update_defer_patch) return;
        const patch = { items: [], dirty: false };
        function wrap(obj, key) {
            if (!obj || typeof obj[key] !== 'function') return;
            const original = obj[key];
            obj[key] = function() {
                if (state.enabled && isCubeEditContextActive() && edit_transform_active && state.settings.defer_ui_updates_during_edit_drag) {
                    patch.dirty = true;
                    return;
                }
                return original.apply(this, arguments);
            };
            patch.items.push({ obj, key, original });
        }
        safe(() => {
            if (typeof Outliner !== 'undefined') {
                wrap(Outliner, 'update');
                wrap(Outliner, 'updateSelection');
            }
            // 注意：不要 patch Canvas.updateAll/updateView/updateSelection。
            // 上一版延后 Canvas 刷新会导致“拖动时看不到过程，松手后才完成编辑”。
            // 这里仅延后大纲/选择面板类 UI 刷新，真实 cube mesh 仍由 Blockbench 正常实时更新。
        });
        edit_update_defer_patch = patch;
        log('edit update defer patch installed', patch.items.length);
    }

    function uninstallEditUpdateDeferPatch() {
        if (!edit_update_defer_patch) return;
        edit_update_defer_patch.items.forEach(item => safe(() => { item.obj[item.key] = item.original; }));
        edit_update_defer_patch = null;
    }

    function flushDeferredEditUpdates() {
        const patch = edit_update_defer_patch;
        if (!patch || !patch.dirty) return;
        patch.dirty = false;
        if (isSmoothEditOperationMode()) {
            scheduleOutlinerUpdate(state.settings.defer_selection_ui_after_pick_ms);
            scheduleViewUpdate();
        } else {
            safe(() => typeof Outliner !== 'undefined' && Outliner.update && Outliner.update());
            updateView();
        }
    }

    function getModelScalerSelectedCubes() {
        return Array.from(new Set(safe(() => {
            const outlinerSelected = (typeof Outliner !== 'undefined' && Array.isArray(Outliner.selected)) ? Outliner.selected : [];
            return outlinerSelected.filter(obj => {
                if (!obj) return false;
                if (typeof Cube !== 'undefined' && obj instanceof Cube) return true;
                return obj.type === 'cube' || obj.constructor && obj.constructor.name === 'Cube';
            });
        }, [])));
    }

    function prepareModelScalerForMCMO() {
        if (!state.enabled || display_mode_native_bypass_active || isDisplayModeActive()) return [];
        const cubes = getModelScalerSelectedCubes();
        if (!cubes.length) return [];
        state.edit_mode = true;
        disposeSelectionPreviewMesh();
        restorePreviouslyRestoredCubesExcept(cubes);
        cubes.forEach(cube => {
            if (cube && state.hidden_cubes && state.hidden_cubes.has(cube)) restoreCube(cube);
        });
        syncSelectedCubesNativeShellNow(cubes);
        setHoverRecoveryWindow();
        return cubes;
    }

    function finishModelScalerForMCMO(cubes, didApply) {
        if (!state.enabled || !cubes || !cubes.length) return;
        const list = Array.from(new Set(cubes)).filter(cube => cube && cube.mesh);
        if (!list.length) return;
        state.edit_mode = true;
        edit_transform_active = false;
        native_edit_transform_active = false;
        native_edit_transform_moved = false;
        transform_gizmo_rect_cache = null;
        restoreOutlinerAfterEditDrag();
        restoreTempHiddenDuringEditDrag();
        list.forEach(clearCubeHighlightResidue);
        if (didApply) {
            scheduleEditChunkSync(list, state.settings.defer_chunk_sync_after_edit_ms, false, { keepPickIndex: true });
            refreshAsyncPickIndexForCubes(list);
            scheduleMCMOUVStaticLayoutRefresh(true, true);
        }
        setHoverRecoveryWindow();
        scheduleViewUpdate();
    }

    function installModelScalerCompatPatch() {
        if (model_scaler_action_patch) return;
        const scaleAction = safe(() => typeof BarItems !== 'undefined' && BarItems.scale, null);
        const dialog = safe(() => typeof ModelScaler !== 'undefined' && ModelScaler && ModelScaler.dialog, null);
        if (!scaleAction || typeof scaleAction.click !== 'function' || !dialog) return;
        const patch = {
            action: scaleAction,
            originalClick: scaleAction.click,
            dialog,
            originalConfirm: dialog.onConfirm,
            originalCancel: dialog.onCancel,
            cubes: []
        };
        scaleAction.click = function() {
            patch.cubes = prepareModelScalerForMCMO();
            const result = patch.originalClick.apply(this, arguments);
            if (!patch.cubes.length) {
                const selectedAfterNativeOpen = prepareModelScalerForMCMO();
                if (selectedAfterNativeOpen.length) patch.cubes = selectedAfterNativeOpen;
            }
            return result;
        };
        if (typeof dialog.onConfirm === 'function') {
            dialog.onConfirm = function() {
                const cubes = patch.cubes && patch.cubes.length ? patch.cubes.slice() : prepareModelScalerForMCMO();
                const result = patch.originalConfirm.apply(this, arguments);
                setTimeout(() => finishModelScalerForMCMO(cubes, true), 0);
                patch.cubes = [];
                return result;
            };
        }
        if (typeof dialog.onCancel === 'function') {
            dialog.onCancel = function() {
                const cubes = patch.cubes && patch.cubes.length ? patch.cubes.slice() : getModelScalerSelectedCubes();
                const result = patch.originalCancel.apply(this, arguments);
                setTimeout(() => finishModelScalerForMCMO(cubes, false), 0);
                patch.cubes = [];
                return result;
            };
        }
        model_scaler_action_patch = patch;
    }

    function uninstallModelScalerCompatPatch() {
        if (!model_scaler_action_patch) return;
        const patch = model_scaler_action_patch;
        safe(() => {
            if (patch.action && patch.originalClick) patch.action.click = patch.originalClick;
            if (patch.dialog && patch.originalConfirm) patch.dialog.onConfirm = patch.originalConfirm;
            if (patch.dialog && patch.originalCancel) patch.dialog.onCancel = patch.originalCancel;
        });
        model_scaler_action_patch = null;
    }
