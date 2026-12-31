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
