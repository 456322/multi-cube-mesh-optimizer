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
