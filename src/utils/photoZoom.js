// Pinch to zoom on an opened photo. Touch screens only.
//
// The photo is copied onto its own layer above the page and only that layer is
// scaled, so the page itself never zooms, scrolls or lays out again. The
// original stays where it is, hidden, and the copy glides back into it.
//
// The copy always shows the sharpest file there is. If the big file has not
// arrived yet, the small one is shown first and the big one fades in over it,
// even in the middle of a pinch.

import { notch } from './pastNotch';

const MAX_SCALE = 4;
// Let go below this and the photo returns to its frame.
const CLOSE_BELOW = 1.15;
const SETTLE_MS = 280;
const SETTLE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SHARP_FADE_MS = 180;
const TAP_MS = 350;
const TAP_SLOP_PX = 8;
// A tap this soon after a zoom belongs to the zoom, not to the page.
const GHOST_TAP_MS = 400;
// Long side of the big files. It decides how finely the copy is drawn.
const SHARP_LONG_SIDE_PX = 2000;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const spread = (a, b) => Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
const middle = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
// Past an edge the photo follows the finger at about a third of the speed.
const rubber = (value, low, high) => {
    if (value < low) return low - (low - value) * 0.35;
    if (value > high) return high + (value - high) * 0.35;
    return value;
};

// findPhoto(touches) -> { frame, spec } for the opened photo under the fingers,
// or null. loadSharp(spec) -> promise of the decoded big image, or null.
export function createPhotoZoom({ findPhoto, loadSharp, onOpen, reducedMotion = false }) {
    const settleMs = reducedMotion ? 0 : SETTLE_MS;
    let zoom = null;
    let endedAt = -Infinity;
    let touchedAt = -Infinity;
    let fingers = 0;
    let listening = false;

    const render = (z) => {
        z.frameId = 0;
        z.stage.style.transform = `translate3d(${z.x}px, ${z.y}px, 0) scale(${z.scale / z.drawn})`;
        z.shade.style.opacity = String(clamp((z.scale - 1) * 1.6, 0, 0.96));
    };
    const queueRender = (z) => {
        if (z.frameId) return;
        z.frameId = requestAnimationFrame(() => {
            if (zoom === z) render(z);
        });
    };

    // Lay the copy out at `drawn` times its size, so it is painted with that
    // much detail and stays sharp while the fingers are still moving.
    const drawAt = (z, drawn) => {
        z.drawn = drawn;
        z.stage.style.width = `${z.width * drawn}px`;
        z.stage.style.height = `${z.height * drawn}px`;
        render(z);
    };

    // The photo covers the screen, or is centred when it is smaller than it.
    // Beside a notch the screen starts a little before the page does.
    const boundsAt = (z, scale) => {
        const spareX = window.innerWidth + notch - z.width * scale;
        const spareY = window.innerHeight - z.height * scale;
        return {
            lowX: (spareX < 0 ? spareX : spareX / 2) - notch,
            highX: (spareX < 0 ? 0 : spareX / 2) - notch,
            lowY: spareY < 0 ? spareY : spareY / 2,
            highY: spareY < 0 ? 0 : spareY / 2,
        };
    };

    const glide = (z, to, done) => {
        if (z.frameId) cancelAnimationFrame(z.frameId);
        z.gliding = true;
        z.stage.style.willChange = 'transform';
        z.stage.style.transition = `transform ${settleMs}ms ${SETTLE_EASE}`;
        z.shade.style.transition = `opacity ${settleMs}ms ease`;
        Object.assign(z, to);
        render(z);
        window.clearTimeout(z.timer);
        z.timer = window.setTimeout(() => {
            z.gliding = false;
            z.stage.style.transition = 'none';
            z.shade.style.transition = 'none';
            done();
        }, settleMs + 20);
    };

    // A new touch takes over from wherever the photo is right now.
    const takeOver = (z) => {
        if (!z.gliding) return;
        const box = z.stage.getBoundingClientRect();
        window.clearTimeout(z.timer);
        z.gliding = false;
        z.stage.style.transition = 'none';
        z.shade.style.transition = 'none';
        z.x = box.left;
        z.y = box.top;
        z.scale = box.width / z.width;
        render(z);
    };

    const rest = (z, speedX = 0, speedY = 0) => {
        const scale = clamp(z.scale, 1, z.most);
        // Pulled past the limit, it comes back around the middle of the screen.
        const midX = (window.innerWidth - notch) / 2;
        const midY = window.innerHeight / 2;
        const x = midX - ((midX - z.x) / z.scale) * scale;
        const y = midY - ((midY - z.y) / z.scale) * scale;
        const edge = boundsAt(z, scale);
        z.layer.classList.add('is-resting');
        glide(z, {
            scale,
            x: clamp(x + speedX * 160, edge.lowX, edge.highX),
            y: clamp(y + speedY * 160, edge.lowY, edge.highY),
        }, () => {
            z.stage.style.willChange = 'auto';
            drawAt(z, Math.max(scale, z.fine));
        });
    };

    const remove = (z) => {
        window.clearTimeout(z.timer);
        if (z.frameId) cancelAnimationFrame(z.frameId);
        window.removeEventListener('resize', onResize);
        z.frame.classList.remove('is-photo-lifted');
        z.layer.style.pointerEvents = 'none';
        if (zoom === z) zoom = null;
        endedAt = performance.now();
        if (!fingers) listen(false);
    };
    // Turned off at once, for a rotation or when the page goes away.
    const drop = () => {
        const z = zoom;
        if (!z) return;
        remove(z);
        z.layer.remove();
    };
    const close = () => {
        const z = zoom;
        if (!z || z.closing) return;
        z.closing = true;
        z.layer.classList.remove('is-resting');
        takeOver(z);
        const home = z.frame.getBoundingClientRect();
        if (!z.frame.isConnected || home.width < 1) {
            drop();
            return;
        }
        glide(z, { x: home.left, y: home.top, scale: home.width / z.width }, () => {
            remove(z);
            // The original gets two frames to paint before its copy goes.
            requestAnimationFrame(() => requestAnimationFrame(() => z.layer.remove()));
        });
    };

    // A phone's toolbar only changes the height. Turning it changes the width.
    function onResize() {
        const z = zoom;
        if (!z) return;
        if (window.innerWidth !== z.screenWidth) {
            drop();
            return;
        }
        if (!z.pinch && !z.pan && !z.closing) rest(z);
    }

    const open = ({ frame, spec }) => {
        const box = frame.getBoundingClientRect();
        const originals = Array.from(frame.querySelectorAll('img')).filter((img) => (
            img.getAttribute('src')
            && img.style.visibility !== 'hidden'
            && (img.style.opacity === '' || Number(img.style.opacity) === 1)
        ));
        if (box.width < 1 || box.height < 1 || !originals.length) return null;

        const layer = document.createElement('div');
        layer.className = 'photo-zoom';
        const shade = document.createElement('div');
        shade.className = 'photo-zoom-shade';
        const stage = document.createElement('div');
        stage.className = 'photo-zoom-photo';
        stage.style.willChange = 'transform';
        const closeEl = document.createElement('button');
        closeEl.type = 'button';
        closeEl.className = 'photo-zoom-close';
        closeEl.setAttribute('aria-label', 'Zoom out');
        closeEl.textContent = '×';
        layer.append(shade, stage, closeEl);
        layer.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });

        // How many times more detail the big file has than the screen shows now.
        const longSide = Math.max(box.width, box.height) * (window.devicePixelRatio || 1);
        const detail = SHARP_LONG_SIDE_PX / longSide;
        const z = {
            frame,
            layer,
            shade,
            stage,
            width: box.width,
            height: box.height,
            x: box.left,
            y: box.top,
            scale: 1,
            drawn: 1,
            fine: clamp(detail, 1, 2),
            most: Math.max(MAX_SCALE, detail * 1.5),
            screenWidth: window.innerWidth,
            frameId: 0,
            timer: 0,
            gliding: false,
            closing: false,
            pinch: null,
            pan: null,
            moved: false,
            downAt: 0,
        };

        const orientation = window.getComputedStyle(originals[0]).imageOrientation;
        const addCopy = (source) => {
            const copy = new Image();
            copy.alt = '';
            copy.draggable = false;
            copy.decoding = 'async';
            if (orientation) copy.style.imageOrientation = orientation;
            copy.src = source.currentSrc || source.src;
            return copy;
        };
        const copies = originals.map(addCopy);
        stage.append(...copies);
        zoom = z;
        drawAt(z, z.fine);
        document.body.append(layer);
        window.addEventListener('resize', onResize);

        // The original is hidden only once its copy is ready to paint.
        Promise.all(copies.map((copy) => copy.decode().catch(() => {}))).then(() => {
            if (zoom === z && !z.closing) frame.classList.add('is-photo-lifted');
        });
        loadSharp(spec).then((image) => {
            if (!image || zoom !== z || copies.some((copy) => copy.src === image.src)) return;
            const sharp = addCopy(image);
            sharp.style.opacity = '0';
            sharp.style.transition = `opacity ${SHARP_FADE_MS}ms ease`;
            stage.append(sharp);
            sharp.decode().then(() => {
                sharp.style.opacity = '1';
            }).catch(() => sharp.remove());
        });
        if (onOpen) onOpen();
        return z;
    };

    const startPinch = (z, touches) => {
        takeOver(z);
        z.pan = null;
        z.moved = true;
        z.stage.style.willChange = 'transform';
        z.layer.classList.remove('is-resting');
        const mid = middle(touches[0], touches[1]);
        z.pinch = {
            spread: spread(touches[0], touches[1]),
            scale: z.scale,
            // The spot on the photo that stays between the fingers.
            holdX: (mid.x - z.x) / z.scale,
            holdY: (mid.y - z.y) / z.scale,
        };
    };
    const startPan = (z, touch) => {
        takeOver(z);
        z.pinch = null;
        z.pan = {
            startX: touch.clientX,
            startY: touch.clientY,
            fromX: z.x,
            fromY: z.y,
            lastX: touch.clientX,
            lastY: touch.clientY,
            lastT: performance.now(),
            speedX: 0,
            speedY: 0,
        };
    };

    const onTouchStart = (event) => {
        const { touches } = event;
        fingers = touches.length;
        if (!zoom) {
            if (touches.length < 2) return;
            const photo = findPhoto(touches);
            if (!photo || !open(photo)) return;
        }
        const z = zoom;
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        if (z.closing) return;
        if (touches.length >= 2) {
            startPinch(z, touches);
            return;
        }
        z.moved = false;
        z.downAt = performance.now();
        startPan(z, touches[0]);
    };

    const onTouchMove = (event) => {
        const z = zoom;
        if (!z) return;
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        if (z.closing) return;
        const { touches } = event;
        if (z.pinch && touches.length >= 2) {
            const mid = middle(touches[0], touches[1]);
            let scale = z.pinch.scale * (spread(touches[0], touches[1]) / z.pinch.spread);
            if (scale > z.most) scale = z.most + (scale - z.most) * 0.25;
            if (scale < 1) scale = Math.max(0.7, 1 - (1 - scale) * 0.4);
            z.scale = scale;
            z.x = mid.x - z.pinch.holdX * scale;
            z.y = mid.y - z.pinch.holdY * scale;
            queueRender(z);
            return;
        }
        if (!z.pan || touches.length !== 1) return;
        const { pan } = z;
        const touch = touches[0];
        const dx = touch.clientX - pan.startX;
        const dy = touch.clientY - pan.startY;
        if (!z.moved && Math.hypot(dx, dy) < TAP_SLOP_PX) return;
        z.moved = true;
        z.stage.style.willChange = 'transform';
        const now = performance.now();
        const elapsed = Math.max(1, now - pan.lastT);
        pan.speedX = pan.speedX * 0.6 + ((touch.clientX - pan.lastX) / elapsed) * 0.4;
        pan.speedY = pan.speedY * 0.6 + ((touch.clientY - pan.lastY) / elapsed) * 0.4;
        pan.lastX = touch.clientX;
        pan.lastY = touch.clientY;
        pan.lastT = now;
        const edge = boundsAt(z, z.scale);
        z.x = rubber(pan.fromX + dx, edge.lowX, edge.highX);
        z.y = rubber(pan.fromY + dy, edge.lowY, edge.highY);
        queueRender(z);
    };

    const onTouchEnd = (event) => {
        fingers = event.touches.length;
        const z = zoom;
        if (!z) {
            if (!fingers) listen(false);
            return;
        }
        touchedAt = performance.now();
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        if (z.closing) return;
        const { touches } = event;
        if (z.pinch) {
            if (touches.length >= 2) {
                startPinch(z, touches);
                return;
            }
            z.pinch = null;
            if (z.scale < CLOSE_BELOW) {
                close();
            } else if (touches.length === 1) {
                // One finger stays down: it carries on moving the photo.
                startPan(z, touches[0]);
            } else {
                rest(z);
            }
            return;
        }
        if (!z.pan || touches.length) return;
        const { pan } = z;
        z.pan = null;
        if (!z.moved && touchedAt - z.downAt < TAP_MS) {
            close();
            return;
        }
        const stopped = touchedAt - pan.lastT > 60;
        rest(z, stopped ? 0 : pan.speedX, stopped ? 0 : pan.speedY);
    };

    // While zoomed, and just after, nothing may count as a tap on the page.
    const onTap = (event) => {
        const now = performance.now();
        if (!zoom && now - endedAt > GHOST_TAP_MS) return;
        event.stopPropagation();
        if (event.type !== 'click') return;
        event.preventDefault();
        // Touches never get this far, so this is a mouse on a touchscreen laptop.
        if (zoom && now - touchedAt > GHOST_TAP_MS) close();
    };
    const onKeyDown = (event) => {
        if (!zoom || event.key !== 'Escape') return;
        event.stopPropagation();
        close();
    };
    // Older iPhones zoom the page from this event as well.
    const onGesture = (event) => {
        if (zoom) event.preventDefault();
    };

    // The browser holds a scroll back until these have run. So they are on the
    // page only while a finger is on an opened photo, or while one is zoomed.
    const HOLDS_SCROLL = { capture: true, passive: false };
    const touchListeners = [
        ['touchstart', onTouchStart],
        ['touchmove', onTouchMove],
        ['touchend', onTouchEnd],
        ['touchcancel', onTouchEnd],
    ];
    function listen(on) {
        if (listening === on) return;
        listening = on;
        touchListeners.forEach(([type, handler]) => {
            if (on) document.addEventListener(type, handler, HOLDS_SCROLL);
            else document.removeEventListener(type, handler, HOLDS_SCROLL);
        });
    }
    // The first finger on a photo turns them on, so the second one is caught
    // even when it lands beside the photo.
    const onPhotoTouch = (event) => {
        listen(true);
        onTouchStart(event);
    };

    const listeners = [
        ['gesturestart', onGesture, HOLDS_SCROLL],
        ['pointerup', onTap, true],
        ['click', onTap, true],
        ['keydown', onKeyDown, true],
    ];
    listeners.forEach(([type, handler, options]) => document.addEventListener(type, handler, options));

    return {
        // Call this once for every element that shows an opened photo.
        watch: (el) => {
            el.addEventListener('touchstart', onPhotoTouch, HOLDS_SCROLL);
            el.addEventListener('touchmove', onTouchMove, HOLDS_SCROLL);
        },
        destroy: () => {
            listeners.forEach(([type, handler, options]) => document.removeEventListener(type, handler, options));
            drop();
            listen(false);
        },
    };
}
