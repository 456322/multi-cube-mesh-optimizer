    const undoFaceProperties = [
        ['rotation', 'number', 'isNumber', 0],
        ['tint', 'number', 'isNumber', -1],
        ['cullface', 'enum', 'isEnum', ''],
        ['material_name', 'string', 'isString', ''],
        ['enabled', 'boolean', 'isBoolean', true]
    ];
    const undoCullFaces = ['', 'north', 'south', 'west', 'east', 'up', 'down'];

    function stockFaceUndoCopy(copy) {
        const body = /^getUndoCopy\(\)\{([\s\S]*)\}$/.exec(bulkFunctionSource(copy))?.[1].replace(/;$/, '');
        const match = /^(?:let|const)([\w$]+)=newthis\.constructor\(this\.direction,this\);/.exec(body || '');
        if (!match) return false;
        const [, v] = match;
        const deletes = ['cube', 'mesh', 'direction'].map(key => 'delete' + v + '.' + key);
        return body === match[0] + deletes.join(';') + ';return' + v ||
            body === match[0] + 'return' + deletes.join(',') + ',' + v;
    }

    function stockFaceConstructors() {
        const face = bulkFunctionSource(Face);
        const source = bulkFunctionSource(CubeFace);
        const head = /^class[\w$]*extends[\w$]+\{constructor\(([\w$]+),([\w$]+),([\w$]+)\)\{/.exec(source);
        const base = /constructor\(([\w$]+)\)\{(?:(?:([\w$]+)\(this,"texture"\);\2\(this,"element"\);\2\(this,"direction"\);\2\(this,"uv"\);))?for\(let([\w$]+)inthis\.constructor\.properties\)/.exec(face);
        if (!head || !base) return false;
        const property = 'this.constructor.properties[' + base[3] + '].reset(this)';
        const baseBody = face.slice(base.index + base[0].length);
        if (!baseBody.startsWith(property + '}') && !baseBody.startsWith('{' + property + ';}}')) return false;

        const [, direction, data, cube] = head;
        const fields = ['this.direction=' + direction + '||"north"', 'this.cube=' + cube, 'this.element=' + cube,
            'this.uv=[0,0,canvasGridSize(),canvasGridSize()]', 'this.rotation=0'];
        const body = source.slice(head[0].length);
        const call = 'this.extend(' + data + ')';
        const dev = ['super()', 'this.texture=false', ...fields, 'if(' + data + '){' + call + '}}'];
        return body.startsWith(['super()', 'this.texture=!1', ...fields, data + '&&' + call + '}'].join(',')) ||
            body.replace(/;/g, '').startsWith(dev.join(''));
    }

    function stockFaceExtension(proto, base) {
        const cube = editMethodSource(proto.extend, 'extend', 1);
        const face = editMethodSource(base.extend, 'extend', 1);
        if (!cube || !face || Object.hasOwn(proto, 'getUndoCopy')) return false;
        const [data] = cube.args;
        const uvCalls = Array.from({length: 4}, (_, i) => 'Merge.number(this.uv,' + data + '.uv,' + i + ')');
        const superCall = 'super.extend(' + data + ')';
        if (cube.body.replace(/;/g, '') !== superCall + 'if(' + data + '.uv){' + uvCalls.join('') + '}returnthis' &&
            cube.body !== 'return' + superCall + ',' + data + '.uv&&(' + uvCalls.join(',') + '),this') return false;

        const [arg] = face.args;
        const loop = /^for\(let([\w$]+)inthis\.constructor\.properties\)/.exec(face.body);
        if (!loop) return false;
        const merge = 'this.constructor.properties[' + loop[1] + '].merge(this,' + arg + ')';
        const texture = arg + '.texture';
        const isTexture = texture + 'instanceofTexture&&Texture.all.includes(' + texture + ')';
        const isString = 'typeof' + texture + '==="string"';
        const mergeTexture = 'Merge.string(this,' + arg + ',"texture")';
        return face.body.replace(/;/g, '') === loop[0] + '{' + merge + '}if(' + texture + '===null){this.texture=null}else' +
            'if(' + texture + '===false){this.texture=false}elseif(' + isTexture + '){this.texture=' + texture +
            '.uuid}elseif(' + isString + '){' + mergeTexture + '}returnthis' ||
            face.body === loop[0] + merge + ';return' + texture + '===null?this.texture=null:' + texture +
            '===!1?this.texture=!1:' + isTexture + '?this.texture=' + texture + '.uuid:typeof' + texture +
            '=="string"&&' + mergeTexture + ',this';
    }

    function stockUndoFaceProperties() {
        const registry = CubeFace.properties;
        if (!registry || Object.getPrototypeOf(registry) !== Object.prototype ||
            Reflect.ownKeys(registry).length !== undoFaceProperties.length) return false;
        const {merge, reset, getDefault} = Property.prototype;
        const source = bulkFunctionSource(merge);
        if (!['Condition(this.condition,', 'this.isString', 'this.isEnum', 'this.isNumber', 'this.isBoolean',
            'Merge.string(', 'Merge.number(', 'Merge.boolean('].every(part => source.includes(part)) ||
            !bulkFunctionSource(reset).includes('this.getDefault(') ||
            !bulkFunctionSource(getDefault).includes('this.default') ||
            !bulkFunctionSource(Merge.number).includes('parseFloat(') ||
            !bulkFunctionSource(Merge.string).includes('.toString()') ||
            !bulkFunctionSource(Merge.boolean).includes('instanceofFunction')) return false;

        for (const [name, type, flag, defaultValue] of undoFaceProperties) {
            const prop = registry[name];
            // Some builds share the rotation Property. Its merge and reset
            // behavior, not its original registration owner, defines the copy.
            if (!prop || Object.getPrototypeOf(prop) !== Property.prototype ||
                prop.name !== name || prop.type !== type || prop[flag] !== true ||
                prop.default !== defaultValue || prop.condition !== undefined || prop.merge_validation !== undefined ||
                prop.merge !== merge || prop.reset !== reset || prop.getDefault !== getDefault ||
                ['isString', 'isEnum', 'isMolang', 'isNumber', 'isBoolean', 'isArray', 'isVector',
                    'isObject', 'isInstance'].some(key => key !== flag && prop[key])) return false;
            if (type === 'enum' && (prop.enum_values?.length !== undoCullFaces.length ||
                !undoCullFaces.every((value, index) => prop.enum_values[index] === value) ||
                prop.enum_values.includes !== Array.prototype.includes)) return false;
        }
        return true;
    }

    function fastUndoFaceCopy(proto, copy, stats) {
        if (!stockFaceUndoCopy(copy) || !stockFaceConstructors() || !stockFaceExtension(proto, Face.prototype) ||
            !stockUndoFaceProperties()) return;
        const shape = ['texture', 'element', 'uv', 'rotation', 'tint', 'cullface', 'material_name', 'enabled'];
        const data = {texture: 'mcmo_probe', uv: [1.25, -0, 5, -6],
            rotation: 90, tint: 3, cullface: 'east', material_name: 'mcmo_probe', enabled: false};
        const sample = new CubeFace('north', data);
        const native = copy.call(sample);
        // Compare the actual host's class layout before using the literal
        // below. The current builds retain an own, undefined element field.
        const keys = Reflect.ownKeys(native);
        if (Object.getPrototypeOf(native) !== proto || keys.length !== shape.length ||
            shape.some((name, i) => {
                const property = Object.getOwnPropertyDescriptor(native, name);
                return keys[i] !== name || !property?.enumerable || !property.configurable || !property.writable ||
                    (name === 'uv' ? !Array.isArray(property.value) || property.value === data.uv ||
                        property.value.length !== data.uv.length ||
                        data.uv.some((value, j) => !Object.is(property.value[j], value)) :
                        !Object.is(property.value, data[name]));
            })) return;
        const liveKeys = Object.keys(sample);

        function copyFace() {
            if (Object.getPrototypeOf(this) !== proto || this.constructor !== CubeFace || arguments.length) {
                return copy.apply(this, arguments);
            }
            const keys = Object.keys(this);
            if (keys.length !== liveKeys.length) return copy.call(this);
            const observed = this.__ob__?.value === this;
            for (let i = 0; i < liveKeys.length; i++) {
                if (liveKeys[i] !== keys[i]) return copy.call(this);
                if (!observed && !Object.getOwnPropertyDescriptor(this, keys[i])?.writable) return copy.call(this);
            }
            const {texture, uv, rotation, tint, cullface, material_name, enabled} = this;
            if (!(texture === false || texture === null || typeof texture === 'string') ||
                !Array.isArray(uv) || uv.length !== 4 || !Number.isFinite(rotation) || !Number.isFinite(tint) ||
                !undoCullFaces.includes(cullface) || typeof material_name !== 'string' ||
                typeof enabled !== 'boolean') return copy.call(this);
            const a = uv[0], b = uv[1], c = uv[2], d = uv[3];
            if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) return copy.call(this);
            stats.bulkFaceCopies = (stats.bulkFaceCopies || 0) + 1;
            return {__proto__: proto, texture, element: undefined, uv: [a, b, c, d],
                rotation, tint, cullface, material_name, enabled};
        }
        return copyFace;
    }

    function withBulkUndoFaces(run, stats) {
        if (typeof CubeFace !== 'function' || typeof Face !== 'function' || typeof UndoSystem !== 'function' ||
            typeof Property !== 'function' || typeof Merge !== 'object') return run();
        const proto = CubeFace.prototype;
        const save = UndoSystem.save?.prototype;
        const read = save?.fromState;
        const copy = Face.prototype.getUndoCopy;
        if (Object.getPrototypeOf(proto) !== Face.prototype || Object.getPrototypeOf(CubeFace) !== Face ||
            proto.getUndoCopy !== copy || !bulkFunctionSource(read).includes('.getUndoCopy(')) return run();

        function readBulk(aspects) {
            const apply = () => read.apply(this, arguments);
            // init_edit and finish_edit run outside the override. Inspect the
            // live face schema when the host enters the actual snapshot.
            if (!(this instanceof UndoSystem.save) || !Array.isArray(aspects?.elements) ||
                aspects.elements.length < bulkThreshold || Face.prototype.getUndoCopy !== copy ||
                proto.getUndoCopy !== copy) return apply();
            const replacement = safe(() => fastUndoFaceCopy(proto, copy, stats));
            return replacement ? withBulkMethod(proto, 'getUndoCopy', replacement, apply) : apply();
        }
        return withBulkMethod(save, 'fromState', readBulk, run);
    }
