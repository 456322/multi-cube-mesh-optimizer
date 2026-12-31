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
