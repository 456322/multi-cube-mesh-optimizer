import assert from 'node:assert/strict';

export async function runHoverSmoke(evaluate, until) {
    const run = fn => evaluate('(' + fn.toString() + ')()');
    const native = await run(() => {
        newProject(Formats.free);
        const group = new Group({name: 'hover'}).init();
        const preview = Preview.selected;
        const cubes = Array.from({length: 1000}, (_, i) => {
            const from = [i % 10 - 5, Math.floor(i / 10) % 10 - 5, Math.floor(i / 100) - 5];
            return new Cube({from, to: from.map(n => n + .9), color: 0}).addTo(group).init();
        });
        Canvas.updateAll();
        TickUpdates.Run();
        const draw = () => preview.renderer.render(Canvas.scene, preview.camera);
        draw();
        const point = (x, y, z, buttons = 0) => {
            const p = new THREE.Vector3(x, y, z).project(preview.camera);
            const r = preview.canvas.getBoundingClientRect();
            return new MouseEvent('mousemove', {clientX: r.left + (p.x + 1) * preview.width / 2,
                clientY: r.top + (1 - p.y) * preview.height / 2, buttons, bubbles: true});
        };
        const events = Array.from({length: 40}, (_, i) => point(i % 10 - 4.5, Math.floor(i / 10) * 2 - 3, .4));
        const miss = new MouseEvent('mousemove', {clientX: -10000, clientY: -10000});
        events.push(miss);
        const controller = Cube.preview_controller;
        const caster = preview.raycaster;
        const nativeMove = preview.mousemove, nativeRaycast = preview.raycast;
        function measure(batch = events) {
            const dispatch = controller.dispatchEvent, intersect = caster.intersectObjects;
            const ownDispatch = Object.hasOwn(controller, 'dispatchEvent');
            const ownIntersect = Object.hasOwn(caster, 'intersectObjects');
            let highlights = 0, tested = 0;
            const sweep = () => batch.forEach(event => preview.mousemove(event));
            sweep();
            const samples = [];
            for (let pass = 0; pass < 5; pass++) {
                const start = performance.now();
                sweep();
                samples.push((performance.now() - start) / batch.length);
            }
            controller.dispatchEvent = function(name, ...args) {
                if (name === 'update_highlight') highlights++;
                return dispatch.call(this, name, ...args);
            };
            caster.intersectObjects = function(objects, ...args) {
                tested += objects.length;
                return intersect.call(this, objects, ...args);
            };
            try {
                sweep();
                return {ms: +samples.sort((a, b) => a - b)[2].toFixed(3), tested, highlights, moves: batch.length};
            } finally {
                if (ownDispatch) controller.dispatchEvent = dispatch;
                else delete controller.dispatchEvent;
                if (ownIntersect) caster.intersectObjects = intersect;
                else delete caster.intersectObjects;
            }
        }
        const lit = cube => !!cube.mesh.geometry.attributes.highlight.array[0];
        function check(event) {
            const hit = nativeRaycast.call(preview, event)?.element;
            preview.mousemove(event);
            if (!cubes.every(c => !c.visibility || lit(c) === !!(c.selected || c === hit))) {
                throw new Error('Hover mismatch at ' + event.clientX + ',' + event.clientY + ' expected ' +
                    cubes.indexOf(hit) + ' got ' + cubes.flatMap((c, i) => lit(c) ? [i] : []));
            }
            return hit;
        }
        window.hoverTest = {group, preview, cubes, draw, controller, point, events, miss, measure, check,
            nativeMove, nativeRaycast, lit};
        return measure();
    });
    assert.equal(native.tested, native.moves * 1000);
    assert.equal(native.highlights, native.moves * 1000);
    await evaluate('BarItems.mcmo_optimize_model.click()');
    await until(() => evaluate('window.__mcmo_api.isEnabled()'), 'enable hover');
    const result = await run(async () => {
        const {group, preview, cubes, draw, controller, point, events, miss, measure, check,
            nativeMove, nativeRaycast, lit} = hoverTest;
        const verify = (ok, label) => { if (!ok) throw new Error(label); };
        const hoverStats = () => window.__mcmo_api.getStats().hover;
        draw();
        const optimized = measure();
        const matches = new Set(events.map(check).filter(Boolean));
        verify(matches.size > 10, 'too few distinct hits');
        const e = events.find(event => nativeRaycast.call(preview, event)?.element);
        const front = check(e);
        front.locked = true;
        verify(check(e) !== front, 'locked front cube');
        front.locked = false;
        check(e);
        front.visibility = false;
        controller.updateVisibility(front);
        verify(check(e) !== front && !lit(front), 'hidden front cube');
        front.visibility = true;
        controller.updateVisibility(front);
        verify(check(e) === front, 'show front cube');
        // The native settings/screenshot path can clear a highlight between
        // two moves over the exact same Cube.
        controller.updateHighlight(front, null, true);
        preview.canvas.dispatchEvent(e);
        verify(lit(front), 'native clear followed by mousemove');
        preview.canvas.dispatchEvent(new MouseEvent('mouseleave'));
        verify(!lit(front), 'leave preview');
        front.select();
        TickUpdates.Run();
        check(e);
        check(miss);
        verify(lit(front), 'selection lost on miss');
        unselectAll();
        TickUpdates.Run();
        check(e);
        const oldFrom = front.from.slice(), oldTo = front.to.slice();
        // Move toward the camera side so the rest of the grid cannot occlude it.
        front.from[0] -= 15;
        front.to[0] -= 15;
        controller.updateGeometry(front);
        verify(check(e) !== front, 'stale geometry before draw');
        const moved = point(...front.from.map(v => v + .45));
        verify(check(moved) === front, 'new geometry missing before draw');
        front.from.V3_set(oldFrom);
        front.to.V3_set(oldTo);
        controller.updateGeometry(front);
        draw();
        check(e);
        group.rotation[1] = 55;
        group.preview_controller.updateTransform(group);
        draw();
        events.forEach(check);
        group.rotation[1] = 0;
        group.preview_controller.updateTransform(group);
        draw();
        preview.setProjectionMode(true, true);
        preview.camera.lookAt(preview.controls.target);
        preview.camera.updateProjectionMatrix();
        preview.camera.updateMatrixWorld();
        draw();
        const ortho = Array.from({length: 20}, (_, i) => check(point(i % 10 - 4.5, i < 10 ? -2 : 2, .4))).filter(Boolean).length;
        verify(ortho > 0, 'orthographic test missed all cubes');
        preview.setProjectionMode(false);
        preview.camera.updateMatrixWorld();
        draw();
        const twin = new Cube({from: oldFrom, to: oldTo, color: 0}).addTo(group).init();
        draw();
        verify(check(e) === front && !lit(twin), 'tie changed Outliner order');
        twin.remove();
        draw();
        check(e);
        check(miss);
        let notifications = 0;
        const listener = () => notifications++;
        controller.on('update_highlight', listener);
        try { preview.mousemove(e); } finally { controller.removeListener('update_highlight', listener); }
        verify(notifications === cubes.length, 'external highlight listener missed notifications');
        verify(hoverStats().reason === 'highlight_listener', 'report external listener fallback');
        check(miss);
        let callbacks = 0;
        const tool = Toolbox.selected;
        const callback = tool.onCanvasMouseMove;
        try {
            tool.onCanvasMouseMove = data => { if (data?.element && data.face && data.intersects.length) callbacks++; };
            preview.mousemove(e);
        } finally { tool.onCanvasMouseMove = callback; }
        verify(callbacks === 1, 'tool callback did not get native raycast');
        verify(hoverStats().reason === 'tool', 'report tool fallback');
        let calls = 0;
        preview.raycast = function(...args) { calls++; return nativeRaycast.apply(this, args); };
        try { preview.mousemove(e); } finally { delete preview.raycast; }
        verify(calls === 1, 'third-party preview raycast was bypassed');
        verify(hoverStats().reason === 'preview_override', 'report custom preview fallback');
        check(miss);
        // Even a mesh outside the current ray may install custom hit testing.
        const outside = cubes[0];
        let custom = 0;
        outside.mesh.raycast = () => { custom++; };
        try {
            window.__mcmo_api.invalidate([outside]);
            preview.mousemove(miss);
            verify(custom === 1, 'explicit custom hit test invalidation');
            delete outside.mesh.raycast;
            window.__mcmo_api.invalidate();
            preview.mousemove(miss);
            outside.mesh.raycast = () => { custom++; };
            for (let i = 0; i < 64; i++) Blockbench.dispatchEvent('render_frame', {});
            preview.mousemove(miss);
            verify(custom === 2, 'late custom hit test outside the broad phase');
        } finally {
            delete outside.mesh.raycast;
            window.__mcmo_api.invalidate();
            draw();
        }
        const caster = preview.raycaster;
        const intersect = caster.intersectObjects;
        const pressed = events.map((event, i) => new MouseEvent('mousemove', {
            clientX: event.clientX, clientY: event.clientY, buttons: [1, 2, 4][i % 3], bubbles: true
        }));
        const before = hoverStats().nativeMoves;
        const buttons = measure(pressed);
        pressed.forEach(check);
        Undo.initEdit({elements: [front]});
        try {
            verify(Undo.current_save, 'open native edit');
            front.from[0] -= 15;
            front.to[0] -= 15;
            controller.updateGeometry(front);
            verify(check(point(...front.from.map(v => v + .45), 1)) === front, 'stale hit during Undo edit');
            front.from.V3_set(oldFrom);
            front.to.V3_set(oldTo);
            controller.updateGeometry(front);
            check(pressed[0]);
        } finally {
            Undo.cancelEdit();
        }
        verify(hoverStats().nativeMoves === before && hoverStats().path === 'bvh', 'pressed moves reached native mousemove');
        verify(buttons.tested === optimized.tested && buttons.highlights === optimized.highlights, 'pressed moves rescan the grid');
        check(miss);
        const makeDrag = mouse => {
            const canvas = preview.canvas;
            const options = {bubbles: true, cancelable: true, ...mouse};
            const pointer = {pointerType: 'mouse', pointerId: 7, isPrimary: true};
            return {
                begin() {
                    canvas.dispatchEvent(new PointerEvent('pointerdown', {...options, ...pointer}));
                    canvas.dispatchEvent(new MouseEvent('mousedown', options));
                },
                release() {
                    document.dispatchEvent(new MouseEvent('mouseup', {...options, buttons: 0}));
                    document.dispatchEvent(new PointerEvent('pointerup', {...options, ...pointer, buttons: 0}));
                },
                cancel() {
                    canvas.dispatchEvent(new PointerEvent('pointercancel', {...options, ...pointer, button: -1, buttons: 0}));
                },
                move(dx, dy = 0) {
                    const event = new MouseEvent('mousemove', {...options, clientX: options.clientX + dx,
                        clientY: options.clientY + dy});
                    canvas.dispatchEvent(event);
                    return event;
                }
            };
        };
        const frame = () => {
            draw();
            Blockbench.dispatchEvent('render_frame', {});
        };
        const navigation = (() => {
            const {controls, camera} = preview;
            const position = camera.position.clone(), target = controls.target.clone();
            const {begin, move, release, cancel} = makeDrag({button: 2, buttons: 2, clientX: e.clientX, clientY: e.clientY});
            function checkLast(event) {
                const expected = nativeRaycast.call(preview, event)?.element;
                verify(cubes.every(c => !c.visibility || lit(c) === !!(c.selected || c === expected)),
                    'navigation picked with stale coordinates or camera');
            }
            const initial = hoverStats();
            try {
                begin();
                for (let i = 1; i < 8; i++) move(i * 2);
                const last = move(16);
                verify(hoverStats().queuedMoves === initial.queuedMoves + 8, 'native camera drag did not queue the moves');
                verify(hoverStats().navigationPicks === initial.navigationPicks, 'navigation picked before the frame');
                verify(!controls.target.equals(target), 'camera did not pan');
                frame();
                verify(hoverStats().navigationPicks === initial.navigationPicks + 1, 'one draw should pick once');
                verify(hoverStats().gizmoUpdates === initial.gizmoUpdates &&
                    !preview.orbit_gizmo.node.querySelector('.mcmo_orbit_lines'), 'pan refreshed the orbit widget');
                checkLast(last);
                check(miss);
                verify(hoverStats().path === 'bvh', 'explicit mousemove deferred during navigation');
                const final = move(18);
                release();
                draw();
                verify(hoverStats().navigationPicks === initial.navigationPicks + 2, 'mouseup lost the final move');
                checkLast(final);
                draw();
                verify(hoverStats().navigationPicks === initial.navigationPicks + 2, 'consumed move was picked again');
                move(20);
                verify(hoverStats().queuedMoves === initial.queuedMoves + 9, 'mousemove deferred after navigation ended');
                begin();
                move(2);
                verify(hoverStats().queuedMoves === initial.queuedMoves + 10, 'second drag did not queue');
                cancel();
                draw();
                verify(hoverStats().navigationPicks === initial.navigationPicks + 2 && !cubes.some(lit),
                    'cancel left a queued or lit target');
                return {queued: hoverStats().queuedMoves - initial.queuedMoves, picked: hoverStats().navigationPicks - initial.navigationPicks};
            } finally {
                release();
                camera.position.copy(position);
                controls.target.copy(target);
                controls.update();
                draw();
                check(miss);
            }
        })();
        const toggle = value => {
            BarItems.mcmo_settings.click();
            Dialog.open.setFormValues({cube_hover: value});
            Dialog.open.confirm();
        };
        const orbitWidget = await (async () => {
            const {canvas, controls, camera, orbit_gizmo: gizmo} = preview;
            const position = camera.position.clone(), target = controls.target.clone();
            const nativeUpdate = Object.getPrototypeOf(gizmo).update;
            verify(gizmo.update !== nativeUpdate, 'orbit widget was not wrapped');
            const svg = gizmo.lines.x.parentNode, opacity = svg.style.opacity;
            const sideNodes = Object.entries(gizmo.sides).map(([key, side]) => [key, side.node]);
            const buttonOpacity = sideNodes.map(([, node]) => node.style.opacity);
            const axes = ['x', 'y', 'z'];
            const overlay = () => gizmo.node.querySelector('.mcmo_orbit_lines');
            const paths = () => JSON.stringify(axes.map(axis => gizmo.lines[axis].getAttribute('d')));
            const matrix = node => new DOMMatrix(node.style.transform);
            const near = (actual, expected, label) => verify(Math.abs(actual - expected) < .002,
                `${label}: expected ${expected}, got ${actual}`);
            const compare = (actual, expected, label) => {
                verify(actual.length === expected.length, `${label}: geometry length`);
                actual.forEach((number, i) => near(number, expected[i], `${label} coordinate ${i}`));
            };
            const pathCoords = node => node.getAttribute('d').split(/[ML,\s]+/i).filter(Boolean).map(Number);
            const positionAndScale = node => {
                const m = matrix(node);
                return [parseFloat(node.style.left) + m.e, parseFloat(node.style.top) + m.f, m.a, m.d];
            };
            const nativeGeometry = () => JSON.stringify(sideNodes.map(([, node]) => [
                ...positionAndScale(node), node.classList.contains('background')
            ]));
            function referenceGeometry() {
                // Use the stock update on detached nodes to get reference positions at this camera angle.
                const sides = Object.fromEntries(Object.entries(gizmo.sides).map(([key, side]) =>
                    [key, {...side, node: side.node.cloneNode(false)}]));
                const lines = Object.fromEntries(axes.map(axis => [axis, gizmo.lines[axis].cloneNode(false)]));
                nativeUpdate.call({preview, sides, lines});
                return {sides, lines};
            }
            function verifyButtons(label, hidden = false) {
                for (const [index, [key, node]] of sideNodes.entries()) {
                    verify(gizmo.sides[key].node === node && node.parentNode === gizmo.node, `${label}: replaced ${key} button`);
                    verify(hidden ? getComputedStyle(node).opacity === '0' : node.style.opacity === buttonOpacity[index],
                        `${label}: ${key} button opacity`);
                }
            }
            function verifyGeometry(layer, label) {
                const {sides, lines} = referenceGeometry();
                verifyButtons(label);
                for (const [key, node] of sideNodes) {
                    const expected = sides[key].node;
                    compare(positionAndScale(node), positionAndScale(expected), `${label}: ${key} button`);
                    verify(node.classList.contains('background') === expected.classList.contains('background'),
                        `${label}: ${key} button depth`);
                }
                for (const [index, axis] of axes.entries()) {
                    let actual;
                    if (layer) {
                        const line = layer.children[index], m = matrix(line);
                        const width = parseFloat(line.style.width);
                        const x = parseFloat(line.style.left) + m.e;
                        const y = parseFloat(line.style.top) + parseFloat(line.style.marginTop) +
                            parseFloat(line.style.height) / 2 + m.f;
                        actual = [x, y, x + m.a * width, y + m.b * width];
                    } else {
                        actual = pathCoords(gizmo.lines[axis]);
                    }
                    compare(actual, pathCoords(lines[axis]), `${label}: ${axis} line`);
                }
            }
            function verifyCanvas(layer, label) {
                verify(layer?.tagName === 'CANVAS', `${label}: standard widget should use a canvas`);
                const style = getComputedStyle(layer);
                verify(style.width === '80px' && style.height === '80px' && style.pointerEvents === 'none',
                    `${label}: canvas size or mouse hit testing`);
                verify(Math.abs(layer.width - 80 * devicePixelRatio) <= 1 && layer.width === layer.height,
                    `${label}: canvas did not use the screen's pixel ratio`);
                verifyButtons(label, true);
                const pixels = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height).data;
                const width = layer.width;
                const filled = (x, y) => {
                    const px = Math.floor(x * width / 80), py = Math.floor(y * width / 80);
                    for (let row = py - 1; row <= py + 1; row++) {
                        for (let column = px - 1; column <= px + 1; column++) {
                            if (pixels[(row * width + column) * 4 + 3] > 0) return true;
                        }
                    }
                    return false;
                };
                const {sides, lines} = referenceGeometry();
                // Test coverage at native positions, independent of color and antialiasing.
                verify(!filled(2, 2), `${label}: widget canvas painted its background`);
                for (const [key, side] of Object.entries(sides)) {
                    const [x, y] = positionAndScale(side.node);
                    verify(filled(x, y), `${label}: no button at the native ${key} position`);
                }
                for (const axis of axes) {
                    const [x, y, endX, endY] = pathCoords(lines[axis]);
                    verify(filled((x + endX) / 2, (y + endY) / 2), `${label}: no stroke on the native ${axis} axis`);
                }
                return pixels;
            }
            const rect = canvas.getBoundingClientRect();
            const start = [[.1, .1], [.9, .1], [.1, .9], [.9, .9]].map(([x, y]) => ({
                clientX: Math.round(rect.left + x * rect.width), clientY: Math.round(rect.top + y * rect.height),
                button: 0, buttons: 1
            })).find(options => !nativeRaycast.call(preview, new MouseEvent('mousedown', options)));
            verify(start, 'could not find empty space to start camera rotation');
            const drag = makeDrag(start), zoom = makeDrag({...start, shiftKey: true});
            const initialUpdates = hoverStats().gizmoUpdates;
            const stops = {
                mouseup: drag.release,
                pointerenter: () => gizmo.node.dispatchEvent(new PointerEvent('pointerenter', {pointerType: 'mouse', buttons: 1})),
                pointercancel: drag.cancel,
                blur: () => window.dispatchEvent(new Event('blur')),
                disable: () => toggle(false)
            };
            let needsEnable = false, latestUpdates = initialUpdates;
            try {
                zoom.begin();
                zoom.move(0, 20);
                verify(camera.position.distanceToSquared(position) > .01, 'camera did not zoom');
                frame();
                verify(hoverStats().gizmoUpdates === initialUpdates && !overlay(), 'zoom refreshed the orbit widget');
                zoom.release();
                for (const [label, stop] of Object.entries(stops)) {
                    const updates = hoverStats().gizmoUpdates;
                    const beforeDrag = camera.position.clone();
                    const direction = label === 'pointercancel' || label === 'disable' ? -1 : 1;
                    drag.begin();
                    const beforePaths = paths();
                    const beforeGeometry = nativeGeometry();
                    for (let i = 1; i <= 5; i++) drag.move(i * 6 * direction, i * 4 * direction);
                    verify(camera.position.distanceToSquared(beforeDrag) > .01, `${label}: camera did not rotate`);
                    verify(hoverStats().gizmoUpdates === updates && !overlay() && paths() === beforePaths,
                        `${label}: widget mutated before the frame`);
                    frame();
                    const layer = overlay();
                    verify(hoverStats().gizmoUpdates === updates + 1, `${label}: expected one widget refresh for five moves`);
                    verify(getComputedStyle(svg).opacity === '0' && paths() === beforePaths &&
                        nativeGeometry() === beforeGeometry, `${label}: native widget geometry changed while drawing the canvas`);
                    const pixels = verifyCanvas(layer, label);
                    frame();
                    latestUpdates = hoverStats().gizmoUpdates;
                    verify(latestUpdates === updates + 1, `${label}: stationary camera refreshed the widget`);
                    if (label === 'mouseup') {
                        await new Promise(resolve => setTimeout(resolve, 8));
                        const observer = new MutationObserver(() => {});
                        observer.observe(gizmo.node, {attributes: true, childList: true, characterData: true, subtree: true});
                        try {
                            drag.move(39 * direction, 27 * direction);
                            frame();
                            verify(hoverStats().gizmoUpdates === latestUpdates + 1 && overlay() === layer,
                                'second rotation did not redraw the same canvas');
                            verify(observer.takeRecords().length === 0, 'second rotation mutated the widget DOM');
                            const nextPixels = verifyCanvas(layer, 'second rotation');
                            verify(nextPixels.some((value, index) => value !== pixels[index]), 'second rotation left stale pixels');
                            latestUpdates++;
                        } finally {
                            observer.disconnect();
                        }
                    }
                    drag.move(52 * direction, 36 * direction);
                    if (label === 'disable') needsEnable = true;
                    stop();
                    verify(!overlay() && svg.parentNode === gizmo.node && svg.style.opacity === opacity,
                        `${label}: did not restore native SVG`);
                    verifyGeometry(null, `${label} restore`);
                    if (label !== 'mouseup') drag.release();
                    if (label === 'mouseup') {
                        const loadAngle = preview.loadAnglePreset;
                        const own = Object.hasOwn(preview, 'loadAnglePreset');
                        let preset;
                        try {
                            preview.loadAnglePreset = angle => { preset = angle; };
                            gizmo.sides.east.node.click();
                        } finally {
                            if (own) preview.loadAnglePreset = loadAngle;
                            else delete preview.loadAnglePreset;
                        }
                        verify(preset?.id === (preview.angle === 'east' ? 'west' : 'east'), 'orbit button lost its click action');
                    }
                }
                verify(gizmo.update === nativeUpdate && preview.mousemove === nativeMove && window.__mcmo_api.isEnabled(),
                    'disable hover did not restore only the native hover and widget methods');
                toggle(true);
                needsEnable = false;
                const shadow = gizmo.sides.east.node.style;
                const previousShadow = shadow.boxShadow;
                try {
                    shadow.boxShadow = '0 0 2px red';
                    drag.begin();
                    drag.move(32, 14);
                    frame();
                    const layer = overlay();
                    verify(layer?.tagName === 'DIV' && layer.childElementCount === 3 && getComputedStyle(svg).opacity === '0',
                        'custom button style did not keep CSS transforms');
                    verifyGeometry(layer, 'custom button');
                } finally {
                    drag.release();
                    shadow.boxShadow = previousShadow;
                }
                verify(!overlay() && svg.style.opacity === opacity, 'CSS widget fallback did not restore the SVG');
                verifyGeometry(null, 'custom button restore');
                const stroke = gizmo.lines.x.style;
                const previous = stroke.strokeLinecap;
                try {
                    stroke.strokeLinecap = 'round';
                    drag.begin();
                    drag.move(32, 14);
                    frame();
                    verify(!overlay() && svg.style.opacity === opacity && gizmo.update === nativeUpdate &&
                        stroke.strokeLinecap === 'round', 'custom axis style did not keep native rendering');
                    verifyGeometry(null, 'custom stroke');
                } finally {
                    drag.release();
                    stroke.strokeLinecap = previous;
                }
                return {updates: latestUpdates - initialUpdates, restored: Object.keys(stops),
                    canvasWithoutDOMChanges: true, customButton: true, customStroke: true};
            } finally {
                drag.release();
                camera.position.copy(position);
                controls.target.copy(target);
                controls.update();
                if (needsEnable) toggle(true);
                draw();
                check(miss);
            }
        })();
        verify(preview.mousemove !== nativeMove && preview.raycast === nativeRaycast, 'reactivate hover');
        check(e);
        const other = new Mesh({name: 'mixed_project'}).init();
        let mixedCalls = 0;
        caster.intersectObjects = function(objects, ...args) {
            mixedCalls += objects.includes(other.mesh) ? 1 : 0;
            return intersect.call(this, objects, ...args);
        };
        try { preview.mousemove(e); } finally { delete caster.intersectObjects; }
        verify(mixedCalls === 1, 'mixed scene must stay native');
        verify(hoverStats().reason === 'unsupported_elements', 'report mixed scene fallback');
        other.remove();
        draw();
        check(e);
        Modes.options.animate.select();
        const animation = new Animation({name: 'hover', length: 3}).add(true);
        animation.select();
        group.select();
        TickUpdates.Run();
        const beforeAnimate = hoverStats().nativeMoves;
        const animated = measure(pressed);
        verify(hoverStats().nativeMoves === beforeAnimate && hoverStats().path === 'animation', 'animation used native hover');
        verify(!cubes.some(lit), 'edit highlight leaked into animation');
        // The timeline changes the viewport height. Project a fresh point.
        verify(preview.raycast === nativeRaycast && !!preview.raycast(point(.45, .45, .45))?.element, 'native animation pick');
        Modes.options.edit.select();
        unselectAll();
        TickUpdates.Run();
        draw();
        check(point(.45, .45, .45));
        return {optimized, buttons, navigation, orbitWidget, targets: matches.size, ortho, notifications, animated,
            errors: (window.ErrorLog || []).slice()};
    });
    assert.deepEqual(result.errors, []);
    assert.ok(result.optimized.tested > 0 && result.optimized.tested < native.tested / 10, JSON.stringify(result));
    assert.ok(result.optimized.highlights > 0 && result.optimized.highlights <= 2 * native.moves, JSON.stringify(result));
    assert.equal(result.animated.tested, 0, JSON.stringify(result));
    assert.equal(result.animated.highlights, 0, JSON.stringify(result));
    // Switching back from animation can expand the 1,000-row group. Let
    // Chromium commit that accessibility tree before restoring native icons
    // so the two independent changes aren't measured as one renderer task.
    await run(() => new Promise(resolve => {
        const timer = setTimeout(resolve, 100);
        requestAnimationFrame(() => {
            clearTimeout(timer);
            setTimeout(resolve, 0);
        });
    }));
    await evaluate('BarItems.mcmo_restore_model.click()');
    await until(() => evaluate('!window.__mcmo_api.isEnabled()'), 'restore hover');
    assert.ok(await run(() => {
        const {preview, nativeMove, nativeRaycast, cubes, lit} = hoverTest;
        delete window.hoverTest;
        return preview.mousemove === nativeMove && preview.raycast === nativeRaycast && !cubes.some(lit);
    }));
    return {native, ...result};
}
