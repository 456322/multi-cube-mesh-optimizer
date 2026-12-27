    // Display settings insert two native transforms between the scene and
    // model. Only mirror this known path. Shelf copies and references remain
    // real children of their original parents and keep their own callbacks.
    function supportedModelPath(mode, scene, root) {
        switch (mode) {
            case 'edit':
            case 'paint':
            case 'animate':
            case 'pose':
                return root.parent === scene;
            case 'display': {
                const display = typeof DisplayMode === 'object' && DisplayMode;
                const base = display?.display_base || (typeof display_base !== 'undefined' && display_base);
                const area = display?.display_area || (typeof display_area !== 'undefined' && display_area);
                return !!base && !!area && root.parent === base && base.parent === area && area.parent === scene &&
                    base.updateMatrixWorld === THREE.Object3D.prototype.updateMatrixWorld &&
                    area.updateMatrixWorld === THREE.Object3D.prototype.updateMatrixWorld;
            }
            default: return false;
        }
    }

    function fillRenderView(view, source, target, replacement) {
        const children = view.children;
        const originals = source.children;
        if (children.length !== originals.length) children.length = originals.length;
        let index = -1;
        for (let i = 0; i < originals.length; i++) {
            const child = originals[i];
            if (child === target) index = i;
            children[i] = child === target ? replacement : child;
        }
        return index;
    }

    class DisplayView {
        constructor(root) {
            this.base = root.parent;
            this.area = this.base.parent;
            this.baseView = Object.create(this.base);
            this.areaView = Object.create(this.area);
            this.baseView.children = [];
            this.areaView.children = [];
        }

        prepare(cache) {
            return cache.root.parent === this.base && this.base.parent === this.area &&
                fillRenderView(this.baseView, this.base, cache.root, cache.model.view) !== -1 &&
                fillRenderView(this.areaView, this.area, this.base, this.baseView) !== -1 &&
                fillRenderView(cache.view, cache.scene, this.area, this.areaView) !== -1;
        }

        // The stock reference player uses an HTML image with the same
        // cutout shader as an ordinary texture. A translucent custom skin
        // needs native depth sorting even when the item itself is opaque.
        isCutout(material, textures) {
            if (typeof displayReferenceObjects === 'undefined' ||
                material !== displayReferenceObjects.active?.material || !standardMaterial(material) ||
                !material.isShaderMaterial || material.uniforms.map?.value !== material.map) return false;
            const map = material.map, image = map?.image;
            if (!image?.complete || !image.naturalWidth || !image.naturalHeight ||
                map.minFilter !== THREE.NearestFilter || map.magFilter !== THREE.NearestFilter) return false;
            const previous = this.reference;
            if (previous && previous.material === material && previous.version === map.version &&
                previous.map === map && previous.image === image && previous.url === image.currentSrc &&
                previous.shader === material.fragmentShader) return previous.binary;
            const info = this.reference = {material, image, map, version: map.version, url: image.currentSrc,
                shader: material.fragmentShader, binary: false};
            if (image.naturalWidth * image.naturalHeight > 4194304) return false;
            for (const [source, item] of textures) {
                if (!item.binary || source.fragmentShader !== material.fragmentShader ||
                    source.vertexShader !== material.vertexShader) continue;
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = image.naturalWidth;
                    canvas.height = image.naturalHeight;
                    canvas.getContext('2d', {willReadFrequently: true}).drawImage(image, 0, 0);
                    info.binary = hasBinaryAlpha(map, canvas);
                } catch { /* An unreadable reference needs native sorting. */ }
                break;
            }
            return info.binary;
        }
    }

    function bitmapOnlyEdit(aspects) {
        return Mode.selected?.id === 'paint' && aspects?.bitmap === true &&
            (aspects.textures?.length || aspects.layers?.length) &&
            Object.keys(aspects).every(key => key === 'textures' || key === 'layers' ||
                key === 'bitmap' || key === 'selected_texture');
    }
