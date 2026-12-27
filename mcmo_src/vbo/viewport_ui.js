    const emptyCSSCameras = new Set();
    let emptyCSSCameraStyle;

    function hasCSSObject(object, hidden = false) {
        // Match renderObject and its hideObject path. The latter also
        // walks group and element children beneath a hidden ancestor.
        if (!hidden && (object.isElement || object.isGroup)) return false;
        if (object.isCSS3DObject) return true;
        hidden ||= object.visible === false;
        const children = object.children;
        for (let i = 0; i < children.length; i++) {
            if (hasCSSObject(children[i], hidden)) return true;
        }
        return false;
    }

    function attachEmptyCSSCamera(preview, css) {
        const layer = css.domElement;
        if (!layer?.classList?.contains('preview_css_renderer_canvas') || layer.parentNode !== preview.node ||
            layer.childNodes.length !== 1) return;
        const view = layer.firstElementChild;
        const camera = view?.firstElementChild;
        const marker = 'data-mcmo-css-camera';
        if (view?.tagName !== 'DIV' || view.childNodes.length !== 1 || view.style.pointerEvents !== 'none' ||
            camera?.tagName !== 'DIV' || camera.style.transformStyle !== 'preserve-3d' || camera.hasAttribute(marker)) return;

        const render = Function.prototype.toString.call(css.render).replace(/\s+/g, '');
        if (!['projectionMatrix.elements[5]', 'matrixWorldInverse', 'matrixWorldAutoUpdate',
            'style.transform', 'perspective('].every(token => render.includes(token))) return;
        const selector = '.preview > .preview_css_renderer_canvas > div:only-child:has(> div[' + marker + '=""]:only-child:empty)';
        if (typeof CSS === 'undefined' || !CSS.supports('selector(' + selector + ')')) return;

        const constructor = Function.prototype.toString.call(Object.getPrototypeOf(css).constructor).replace(/\s+/g, '');
        const stock = render.startsWith('function(') && constructor.includes('this.render=' + render) &&
            ['.isElement||', '.isGroup', '.isCSS3DObject', '.onBeforeRender(', '.onAfterRender(']
                .every(token => constructor.includes(token));

        // The first attached child makes the view drawable in the same frame.
        if (!emptyCSSCameraStyle) {
            const style = document.createElement('style');
            style.id = 'mcmo_empty_css_camera';
            style.textContent = selector + '{display:none}';
            document.head.append(style);
            emptyCSSCameraStyle = style;
        }
        camera.setAttribute(marker, '');
        emptyCSSCameras.add(camera);
        return {
            skip(scene, activeCamera) {
                // An empty native layer has nothing to draw. In particular,
                // do not rewrite its transform for OrbitControls roundoff.
                // Check both the DOM and scene because an object may be
                // awaiting its first CSS draw.
                return stock && scene.matrixWorldAutoUpdate !== true &&
                    (activeCamera.parent !== null || activeCamera.matrixWorldAutoUpdate !== true) &&
                    emptyCSSCameraStyle?.isConnected && camera.getAttribute(marker) === '' &&
                    css.domElement === layer && layer.parentNode === preview.node &&
                    preview.node.classList.contains('preview') && layer.classList.contains('preview_css_renderer_canvas') &&
                    layer.firstChild === view && layer.lastChild === view &&
                    view.firstChild === camera && view.lastChild === camera &&
                    view.style.pointerEvents === 'none' && camera.style.transformStyle === 'preserve-3d' &&
                    !camera.hasChildNodes() && !hasCSSObject(scene);
            },
            dispose() {
                if (!emptyCSSCameras.delete(camera)) return;
                if (camera.getAttribute(marker) === '') camera.removeAttribute(marker);
                if (!emptyCSSCameras.size) {
                    emptyCSSCameraStyle.remove();
                    emptyCSSCameraStyle = null;
                }
            }
        };
    }

    // Moving nine DOM elements can make Chromium re-layer the entire UI,
    // including the expanded outliner. A single canvas can change its pixels
    // without invalidating the document's paint properties on each rotation.
    function orbitSurface(sides, strokes, filter, canvas) {
        if (filter !== 'brightness(0.7)') return;
        function dim(color) {
            if (!/^rgb\(\d+, \d+, \d+\)$/.test(color)) return;
            return color.replace(/\d+/g, n => Math.round(n * .7));
        }
        for (const stroke of strokes) {
            stroke.dim = dim(stroke.color);
            if (!stroke.dim) return;
        }
        const buttons = [];
        for (const {node, axis, sign} of sides) {
            const css = getComputedStyle(node);
            const behind = node.classList.contains('background');
            const fill = css.backgroundColor, ink = css.color;
            const darkFill = dim(fill), darkInk = dim(ink);
            if (node.childElementCount || node.style.opacity || css.opacity !== '1' ||
                css.width !== '16px' || css.height !== '16px' || css.margin !== '-8px' ||
                css.borderRadius !== '50%' || css.borderWidth !== '0px' || css.padding !== '0px' ||
                css.display === 'none' || css.visibility !== 'visible' || css.backgroundImage !== 'none' ||
                css.boxShadow !== 'none' || css.textShadow !== 'none' || css.textAlign !== 'center' ||
                css.letterSpacing !== 'normal' || css.textTransform !== 'none' ||
                getComputedStyle(node, '::before').content !== 'none' ||
                getComputedStyle(node, '::after').content !== 'none' ||
                css.filter !== (behind ? filter : 'none') || css.zIndex !== (behind ? '0' : '1') ||
                !darkFill || !darkInk) return;
            buttons.push({axis, sign, label: node.textContent, font: css.font, fill, ink, darkFill, darkInk});
        }
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.style.cssText = 'position:absolute;inset:0;width:80px;height:80px;pointer-events:none;image-rendering:auto;will-change:transform';
        }
        const size = Math.round(80 * window.devicePixelRatio);
        if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(size / 80, 0, 0, size / 80, 0, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        function paint(vectors) {
            ctx.clearRect(0, 0, 80, 80);
            for (const {axis, dim, width} of strokes) {
                const [u, v] = vectors[axis];
                ctx.strokeStyle = dim;
                ctx.lineWidth = width;
                ctx.beginPath();
                ctx.moveTo(40, 40);
                ctx.lineTo(40 + 28 * u, 40 + 28 * v);
                ctx.stroke();
            }
            // Match native z-index order, including the order of tied axes.
            for (const behind of [true, false]) for (const button of buttons) {
                const {axis, sign, label} = button;
                const [u, v, depth] = vectors[axis];
                if ((sign * depth < 0) !== behind) continue;
                const scale = 1 + .16 * sign * depth;
                ctx.save();
                ctx.translate(40 + sign * 28 * u, 40 + sign * 28 * v);
                ctx.scale(scale, scale);
                ctx.fillStyle = behind ? button.darkFill : button.fill;
                ctx.beginPath();
                ctx.arc(0, 0, 8, 0, Math.PI * 2);
                ctx.fill();
                if (label) {
                    ctx.font = button.font;
                    ctx.fillStyle = behind ? button.darkInk : button.ink;
                    ctx.fillText(label, 0, 1);
                }
                ctx.restore();
            }
        }
        return {canvas, paint};
    }

    // OrbitControls reads the canvas dimensions at the start of every move.
    // Updating left/top or an SVG path between those reads forces synchronous
    // layout, even if the outliner and UV watchers have done no work.
    function attachOrbitWidget(binding, navigation, cleanup, stats) {
        const {preview} = binding;
        const {orbit_gizmo: gizmo, controls} = preview;
        const update = gizmo?.update;
        if (!gizmo || typeof update !== 'function' || update !== Object.getPrototypeOf(gizmo)?.update ||
            Object.prototype.hasOwnProperty.call(gizmo, 'update')) return;
        const source = String(update).replace(/\s/g, '');
        if (!['getPolarAngle', 'getAzimuthalAngle', 'this.sides', 'this.lines', 'setAttribute',
            'style.left', 'style.top', 'background', '=40', '=28'].every(token => source.includes(token)) ||
            !/=0?\.16\b/.test(source)) return;
        const axes = ['x', 'y', 'z'];
        const sides = Object.values(gizmo.sides || {});
        const svg = gizmo.lines?.x?.parentNode;
        if (!svg || sides.length !== 6 || sides.some(side => !axes.includes(side.axis) || Math.abs(side.sign) !== 1)) return;
        function intact() {
            return svg.parentNode === gizmo.node && svg.childElementCount === 3 &&
                axes.every(axis => gizmo.lines?.[axis]?.parentNode === svg) &&
                sides.every(side => side.node?.parentNode === gizmo.node);
        }
        if (!intact()) return;

        let polar = controls.getPolarAngle(), azimuth = controls.getAzimuthalAngle();
        let pending = false, overlay, surface, canvas, lastDraw = 0;
        const lines = {};
        // Read the theme once per gesture. For custom buttons retain the
        // previous CSS path with the actual styled nodes and three lines.
        function begin() {
            const style = getComputedStyle(svg);
            if (style.opacity !== '1' || svg.style.opacity || style.display === 'none' ||
                style.width !== '80px' || style.height !== '80px') return false;
            const strokes = [];
            for (const axis of axes) {
                const style = getComputedStyle(gizmo.lines[axis]);
                if (!style.strokeWidth.endsWith('px') || !(parseFloat(style.strokeWidth) > 0) ||
                    !CSS.supports('color', style.stroke) || style.strokeDasharray !== 'none' ||
                    style.strokeLinecap !== 'butt' || style.strokeOpacity !== '1' || style.opacity !== '1' ||
                    style.filter !== 'none' || style.display === 'none' || style.visibility !== 'visible') return false;
                strokes.push({axis, color: style.stroke, width: parseFloat(style.strokeWidth)});
            }
            surface = orbitSurface(sides, strokes, style.filter, canvas);
            if (surface) canvas = surface.canvas;
            const layer = surface?.canvas || document.createElement('div');
            layer.className = 'mcmo_orbit_lines';
            layer.setAttribute('aria-hidden', 'true');
            if (!surface) {
                layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
                layer.style.filter = style.filter;
                for (const {axis, color, width} of strokes) {
                    const line = lines[axis] = document.createElement('div');
                    line.style.cssText = 'position:absolute;left:40px;top:40px;width:28px;transform-origin:0 50%';
                    line.style.backgroundColor = color;
                    line.style.height = width + 'px';
                    line.style.marginTop = -width / 2 + 'px';
                    layer.append(line);
                }
            }
            gizmo.node.insertBefore(layer, svg.nextSibling);
            overlay = layer;
            svg.style.opacity = '0';
            for (const {node} of sides) {
                if (surface) node.style.opacity = '0';
                else node.style.left = node.style.top = '40px';
            }
            return true;
        }
        function restore() {
            if (!overlay) return;
            overlay.remove();
            overlay = null;
            if (surface) {
                for (const {node} of sides) {
                    if (node.style.opacity === '0') node.style.removeProperty('opacity');
                }
                surface = null;
            }
            if (svg.style.opacity === '0') svg.style.removeProperty('opacity');
        }
        function schedule() {
            if (this !== gizmo || gizmo.update !== schedule || !navigation.button ||
                !navigation.isCurrent() || !Modes.edit) {
                if (this === gizmo) {
                    restore();
                    polar = controls.getPolarAngle();
                    azimuth = controls.getAzimuthalAngle();
                    pending = false;
                }
                return update.apply(this, arguments);
            }
            pending = true;
        }
        function finish() {
            const redraw = pending || !!overlay;
            pending = false;
            restore();
            if (!redraw || preview.orbit_gizmo !== gizmo) return;
            polar = controls.getPolarAngle();
            azimuth = controls.getAzimuthalAngle();
            safe(() => update.call(gizmo));
        }
        function flush() {
            if (!pending && !overlay) return;
            if (!navigation.button || !navigation.isCurrent() || gizmo.update !== schedule ||
                preview.orbit_gizmo !== gizmo || !Modes.edit) return finish();
            if (!pending) return;
            // Keep the last request queued at unlocked frame rates. This
            // interval applies only to the widget, never to camera input.
            const now = performance.now();
            if (overlay && now - lastDraw < 4) return;
            if (!intact() || (overlay && overlay.parentNode !== gizmo.node)) return detach();
            pending = false;
            const x = controls.getPolarAngle(), y = controls.getAzimuthalAngle();
            // Panning and dollying normally leave the orientation unchanged.
            if (Math.abs(x - polar) < 1e-9 && Math.abs(y - azimuth) < 1e-9) return;
            if (!overlay && gizmo.node.matches(':hover')) {
                pending = true;
                return finish();
            }
            polar = x;
            azimuth = y;
            if (!overlay && !safe(begin, false)) {
                pending = true;
                return detach();
            }
            lastDraw = now;
            const sx = Math.sin(x), cx = Math.cos(x), sy = Math.sin(y), cy = Math.cos(y);
            const vectors = {x: [cy, cx * sy, sy], y: [0, -sx, cx], z: [-sy, cx * cy, cy]};
            if (surface) {
                surface.paint(vectors);
                stats.gizmoUpdates++;
                return;
            }
            for (const {node, axis, sign} of sides) {
                const [u, v, depth] = vectors[axis];
                node.style.transform = 'translate(' + sign * 28 * u + 'px,' + sign * 28 * v +
                    'px) scale(' + (1 + .16 * sign * depth) + ')';
                node.classList.toggle('background', sign * depth < 0);
            }
            for (const axis of axes) {
                const [u, v] = vectors[axis];
                const length = Math.hypot(u, v) || 1;
                // Scale along the line only, keeping the native stroke width.
                lines[axis].style.transform = 'matrix(' + u + ',' + v + ',' + -v / length +
                    ',' + u / length + ',0,0)';
            }
            stats.gizmoUpdates++;
        }
        function detach() {
            gizmo.node.removeEventListener('pointerenter', finish);
            binding.flushGizmo = binding.finishGizmo = null;
            if (gizmo.update === schedule) delete gizmo.update;
            finish();
        }
        gizmo.update = schedule;
        // Hand hit testing back to the up-to-date native buttons as soon
        // as the pointer crosses into the widget, even before mouseup.
        gizmo.node.addEventListener('pointerenter', finish);
        binding.flushGizmo = flush;
        binding.finishGizmo = finish;
        cleanup.push(detach);
    }
