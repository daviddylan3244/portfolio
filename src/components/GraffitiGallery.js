import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import '../styles/Header.css';
import '../styles/Portfolio.css';
import '../styles/GraffitiGallery.css';
import designStacks from '../data/design-stacks.json';
import captions from '../data/design-captions.json';
import { layPile } from '../utils/pileLayout';
import { createTextReveal, setDescriptionText } from '../utils/textReveal';
import { SIDEWAYS_PHONE, notch } from '../utils/pastNotch';
import { isInCart, removeFromCart } from '../utils/cart';
import { itemFor } from '../utils/storeItems';
import CartButton from './CartButton';
import PencilChoice from './PencilChoice';
import { IndexPage, PageNumber, Pile, pileSize, whenDrawable } from './FolderPages';

const CLOSE_MS = 450;
const CHROME_FADE_MS = 180;
const OPEN_STAGGER_MS = 40;
const DETAIL_MS = 450;
const DETAIL_BUSY_MARGIN_MS = 120;
const DETAIL_EASE = [0.22, 1, 0.36, 1];
const DETAIL_NARROW_PX = 819;
const DETAIL_LOREM =
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.';

const FILE_TURN_MS = 750;
const FILE_OPEN_MS = 700;
const FILE_DEPTH = 2200;
const FILE_FIRST_TURN_MS = 1500;
const FILE_EVERY_MS = 1600;
const FILE_BACK_GAP_MS = 110;
const FILE_LOOP_PAUSE_MS = 700;
const FILE_SETTLE_MS = 350;

const FILE_REST_FILL = 0.8;

const fileNumber = (index) => String(index + 1).padStart(3, '0');

// Keep in sync with pageSrc in scripts/make-design-pages.js.
const pageSrc = (src) => String(src)
    .replace(/^\/Product-design\//, '/Product-design/pages/')
    .replace(/\.[^./]+$/, '.jpg');

const aspectOf = (item) => {
    const width = Number(item?.width);
    const height = Number(item?.height);
    if (width > 0 && height > 0) return width / height;
    return 1;
};

const itemImages = (item) => {
    if (Array.isArray(item?.images) && item.images.length) {
        return item.images
            .filter((image) => image?.src)
            .map((image) => ({
                src: image.src,
                width: Number(image.width) || 0,
                height: Number(image.height) || 0,
            }));
    }
    if (item?.type === 'image' && item.src) {
        return [{
            src: item.src,
            width: Number(item.width) || 0,
            height: Number(item.height) || 0,
        }];
    }
    return [];
};

// Hover multi-prints use the same 3.5% white edge as a single page image.
const PAGE_EDGE = 0.035;
// The space between two pictures on one page, as in GraffitiGallery.css.
const PAGE_GAP = PAGE_EDGE * 2;

const pageStackAspect = (images) => {
    const edge = PAGE_EDGE;
    const total = images.reduce((sum, image) => {
        const aspect = Math.max(0.2, aspectOf(image));
        return sum + ((1 - edge * 2) / aspect) + edge * 2;
    }, 0) + Math.max(0, images.length - 1) * PAGE_GAP;
    return 1 / total;
};

const usesOwnCard = (stack, item) => (
    stack.cardShape === 'fixed'
    && stack.fit === 'cover'
    && stack.cardAspect > 1
    && aspectOf(item) < 1
);

const pileFit = (item, stack) => {
    if (stack.cardShape === 'square') return { w: 1, h: 1 };
    const aspect = usesOwnCard(stack, item)
        ? aspectOf(item)
        : (stack.cardAspect > 0 ? stack.cardAspect : aspectOf(item));
    if (aspect >= 1) return { w: 1, h: 1 / aspect };
    return { w: aspect, h: 1 };
};

const cardClassNames = (stack, extra = [], item = null) => {
    const names = [
        stack.cardShape === 'square' ? 'is-square' : '',
        stack.cardShape === 'fixed' ? 'is-fixed' : '',
        stack.cardShape === 'natural' ? 'is-natural' : '',
        stack.fit === 'cover' && !(item && usesOwnCard(stack, item)) ? 'is-cover' : '',
        stack.frame === 'thin-white' ? 'is-framed' : '',
        ...extra,
    ];
    return names.filter(Boolean).join(' ');
};

const itemCopy = (item) => ({
    title: item?.title ? item.title : 'Untitled',
    date: item?.date ? item.date : '',
    description: item?.description ? String(item.description).trim() : '',
});

const itemGridAspect = (stack, item) => {
    if (usesOwnCard(stack, item)) return aspectOf(item);
    if (stack.cardShape === 'square') return 1;
    if (stack.cardAspect > 0) return stack.cardAspect;
    return aspectOf(item);
};

const thumbWidthFor = (vw) => Math.round(Math.min(220, Math.max(165, vw * 0.1146)));
const textWidthFor = (vw) => Math.round(Math.min(380, Math.max(300, vw * 0.21)));

const readSafe = (name) => {
    if (typeof document === 'undefined') return 0;
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
    const value = parseFloat(raw);
    return Number.isFinite(value) ? value : 0;
};

const detailIsNarrow = (vw, vh) => vw <= DETAIL_NARROW_PX || vh <= 500;

let copyProbe = null;

const measureDetailCopyHeight = (copy, textW) => {
    if (!copy || !(textW > 0) || typeof document === 'undefined') return 0;
    if (!copyProbe) {
        const probe = document.createElement('div');
        probe.className = 'stack-detail-copy is-stacked';
        probe.setAttribute('aria-hidden', 'true');
        probe.style.position = 'fixed';
        probe.style.left = '0';
        probe.style.top = '0';
        probe.style.visibility = 'hidden';
        probe.style.pointerEvents = 'none';
        probe.style.height = 'auto';
        probe.style.maxHeight = 'none';
        probe.style.zIndex = '-1';
        const meta = document.createElement('div');
        meta.className = 'stack-detail-meta';
        const title = document.createElement('i');
        title.className = 'stack-detail-title';
        const date = document.createElement('div');
        date.className = 'stack-detail-date';
        const text = document.createElement('p');
        text.className = 'stack-detail-text';
        meta.append(title, date);
        probe.append(meta, text);
        document.body.appendChild(probe);
        copyProbe = { probe, title, date, text };
    }
    copyProbe.title.textContent = copy.title || '';
    copyProbe.date.textContent = copy.date || '';
    copyProbe.date.style.display = copy.date ? '' : 'none';
    setDescriptionText(copyProbe.text, copy.description || DETAIL_LOREM);
    copyProbe.probe.style.width = `${Math.round(textW)}px`;
    return Math.ceil(copyProbe.probe.offsetHeight);
};

const fitRect = (aspect, maxW, maxH) => {
    const safe = Math.max(0.2, aspect || 1);
    let width = Math.max(1, maxW);
    let height = width / safe;
    if (height > maxH) {
        height = Math.max(1, maxH);
        width = height * safe;
    }
    return { w: width, h: height };
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const easeBezier = ([p1x, p1y, p2x, p2y], amount) => {
    const x = Math.max(0, Math.min(1, amount));
    const cx = 3 * p1x;
    const bx = 3 * (p2x - p1x) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * p1y;
    const by = 3 * (p2y - p1y) - cy;
    const ay = 1 - cy - by;
    const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
    const sampleY = (t) => ((ay * t + by) * t + cy) * t;
    const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;
    let t = x;
    for (let i = 0; i < 8; i += 1) {
        const dx = sampleX(t) - x;
        const slope = sampleDX(t);
        if (Math.abs(dx) < 1e-5) break;
        if (Math.abs(slope) < 1e-6) break;
        t -= dx / slope;
    }
    return sampleY(Math.max(0, Math.min(1, t)));
};

const lerp = (from, to, amount) => from + (to - from) * amount;

const lerpPose = (from, to, amount) => {
    const start = from || to || { x: 0, y: 0, w: 1, h: 1, o: 1 };
    const end = to || from || start;
    return {
        x: lerp(start.x ?? 0, end.x ?? 0, amount),
        y: lerp(start.y ?? 0, end.y ?? 0, amount),
        w: lerp(start.w ?? 1, end.w ?? 1, amount),
        h: lerp(start.h ?? 1, end.h ?? 1, amount),
        o: lerp(start.o ?? 1, end.o ?? 1, amount),
        z: end.z ?? start.z,
        role: end.role || start.role,
    };
};

const poseOr = (pose, fallback) => pose || fallback || { x: 0, y: 0, w: 1, h: 1, o: 1, role: 'grid' };

const CLOSE_BTN = 44;
const CLOSE_BTN_PAD = 8;
const TITLE_TOP_REM = 5.5;
const DETAIL_PROBE = process.env.NODE_ENV !== 'production';

const predictedTitleBottom = (vw) => {
    const rem = remPx();
    const font = clamp(vw * 0.024, 1.2 * rem, 1.7 * rem);
    return TITLE_TOP_REM * rem + font * 1.2;
};

const sameBox = (a, b) => (
    !!a
    && !!b
    && Math.abs(a.x - b.x) < 0.01
    && Math.abs(a.y - b.y) < 0.01
    && Math.abs(a.w - b.w) < 0.01
    && Math.abs(a.h - b.h) < 0.01
);

const remPx = () => {
    if (typeof window === 'undefined') return 16;
    const raw = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return Number.isFinite(raw) && raw > 0 ? raw : 16;
};

const closeGapFor = (vw) => Math.round(clamp((vw * 28) / 1440, 22, 36));

const gridClosePose = (vw) => {
    const rem = remPx();
    return {
        x: vw - 1.25 * rem - CLOSE_BTN,
        y: 5.5 * rem,
    };
};

const boxesOverlap = (a, b) => (
    !!a
    && !!b
    && a.x < b.x + b.w
    && a.x + a.w > b.x
    && a.y < b.y + b.h
    && a.y + a.h > b.y
);

const asBox = (rect) => {
    if (!rect) return null;
    if (rect.w != null) return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
    return {
        x: rect.left,
        y: rect.top,
        w: rect.width,
        h: rect.height,
    };
};

const nudgeClear = (btn, box, minX, maxX, minY, maxY) => {
    if (!boxesOverlap(btn, box)) return btn;
    const options = [
        { x: box.x + box.w + 2, y: btn.y },
        { x: box.x - btn.w - 2, y: btn.y },
        { x: btn.x, y: box.y + box.h + 2 },
        { x: btn.x, y: box.y - btn.h - 2 },
    ].map((option) => ({
        x: clamp(option.x, minX, maxX),
        y: clamp(option.y, minY, maxY),
    }));
    let best = btn;
    let bestCost = Infinity;
    options.forEach((option) => {
        const cost = Math.abs(option.x - btn.x) + Math.abs(option.y - btn.y);
        if (cost < bestCost && !boxesOverlap({ ...option, w: btn.w, h: btn.h }, box)) {
            best = { ...btn, x: option.x, y: option.y };
            bestCost = cost;
        }
    });
    return best;
};

const detailClosePose = (hero, view, copy, title) => {
    const { vw, vh } = view;
    const gap = closeGapFor(vw);
    const minX = CLOSE_BTN_PAD;
    const maxX = vw - CLOSE_BTN_PAD - CLOSE_BTN;
    const minY = Math.max(CLOSE_BTN_PAD, readSafe('--sat'));
    const maxY = vh - CLOSE_BTN_PAD - CLOSE_BTN;
    let x = clamp(hero.x + hero.w + gap - CLOSE_BTN / 2, minX, maxX);
    let y = clamp(hero.y - gap - CLOSE_BTN / 2, minY, maxY);
    let btn = { x, y, w: CLOSE_BTN, h: CLOSE_BTN };
    btn = nudgeClear(btn, { x: hero.x, y: hero.y, w: hero.w, h: hero.h }, minX, maxX, minY, maxY);
    btn = nudgeClear(btn, asBox(copy), minX, maxX, minY, maxY);
    btn = nudgeClear(btn, asBox(title), minX, maxX, minY, maxY);
    return { x: btn.x, y: btn.y };
};

const closePoseFromPoses = (poses, view, copy, title) => {
    const hero = poses?.find((pose) => pose && pose.role === 'hero');
    if (!hero) return gridClosePose(view.vw);
    return detailClosePose(hero, view, copy, title);
};

const gridMetrics = (width) => {
    if (width <= 640) return { cols: 2, gap: 18 };
    if (width <= 900) return { cols: 3, gap: 18 };
    return { cols: 4, gap: 18 };
};

const computeGridLayout = (stack, stage) => {
    const { left, top, width } = stage;
    const { cols, gap } = gridMetrics(width);
    const colW = (width - gap * (cols - 1)) / cols;
    const rows = [];
    stack.items.forEach((item, index) => {
        const row = Math.floor(index / cols);
        const aspect = itemGridAspect(stack, item);
        const height = colW / aspect;
        if (!rows[row] || height > rows[row]) rows[row] = height;
    });
    let y = top;
    const rowTop = rows.map((height) => {
        const topY = y;
        y += height + gap;
        return topY;
    });
    return stack.items.map((item, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const aspect = itemGridAspect(stack, item);
        const w = colW;
        const h = w / aspect;
        return {
            x: left + col * (colW + gap),
            y: rowTop[row] + (rows[row] - h) / 2,
            w,
            h,
            o: 1,
            role: 'grid',
        };
    });
};

const computeDetailLayout = (stack, heroIndex, view) => {
    const { vw, vh, margin, titleBottom, menuBottom } = view;
    const narrow = detailIsNarrow(vw, vh);
    const gap = narrow ? 16 : 32;
    const thumbW = narrow
        ? Math.round(Math.min(120, Math.max(88, vw * 0.18)))
        : thumbWidthFor(vw);
    const textW = narrow
        ? Math.min(380, vw - margin * 2)
        : textWidthFor(vw);
    const titleGap = 12;
    const heroAspect = aspectOf(stack.items[heroIndex]);

    if (narrow) {
        const bandTop = titleBottom + 8;
        const bandBottom = vh - margin;
        const bandH = Math.max(160, bandBottom - bandTop);
        const maxHeroW = (vw - margin * 2) * 0.8;
        const maxHeroH = Math.min(bandH * 0.52, vh * 0.42) * 0.8;
        const hero = fitRect(heroAspect, maxHeroW, maxHeroH);
        const heroX = (vw - hero.w) / 2;
        const heroY = bandTop;
        const textY = heroY + hero.h + 14;
        const textH = measureDetailCopyHeight(itemCopy(stack.items[heroIndex]), textW);
        const thumbY = textY + textH + 16;
        const thumbs = [];
        let x = margin;
        let maxThumbH = 44;
        stack.items.forEach((item, index) => {
            if (index === heroIndex) {
                thumbs[index] = null;
                return;
            }
            const aspect = itemGridAspect(stack, item);
            const w = Math.max(thumbW, 44);
            const h = Math.max(44, w / aspect);
            thumbs[index] = { x, y: thumbY, w, h, o: 1, role: 'thumb' };
            maxThumbH = Math.max(maxThumbH, h);
            x += w + 12;
        });
        const railH = maxThumbH + 8;
        const contentBottom = thumbY + railH + Math.max(margin, readSafe('--sab'));
        return {
            narrow: true,
            poses: stack.items.map((item, index) => (
                index === heroIndex
                    ? { x: heroX, y: heroY, w: hero.w, h: hero.h, o: 1, role: 'hero' }
                    : thumbs[index]
            )),
            copy: { x: margin, y: textY, w: textW, h: textH, stacked: true },
            thumbW,
            textW,
            extent: contentBottom > vh ? contentBottom : 0,
            rail: {
                x: margin,
                y: thumbY,
                w: vw - margin * 2,
                h: railH,
                pad: 16,
                gap: 12,
                contentH: x - margin,
                axis: 'x',
            },
        };
    }

    const thumbGap = Math.round(thumbW * 0.07);
    const hoverPad = Math.round(thumbW * 0.08);
    const railTop = menuBottom;
    const railBottom = vh - 16;
    const railH = Math.max(160, railBottom - railTop);
    const leftReserve = margin + thumbW + gap;
    const rightReserve = gap + textW + margin;
    const maxHeroW = Math.max(160, vw - 2 * Math.max(leftReserve, rightReserve));
    const maxHeroH = Math.max(
        160,
        Math.min(vh - margin * 2, vh - (titleBottom + titleGap) - margin)
    );
    let hero = fitRect(heroAspect, maxHeroW, maxHeroH);
    const heroX = (vw - hero.w) / 2;
    let heroY = (vh - hero.h) / 2;
    if (heroY < titleBottom + titleGap) heroY = titleBottom + titleGap;
    if (heroY + hero.h > vh - margin) {
        hero = fitRect(heroAspect, maxHeroW, Math.max(160, vh - margin - heroY));
    }
    const thumbX = heroX - gap - thumbW;
    const thumbSizes = stack.items.map((item, index) => {
        if (index === heroIndex) return null;
        const aspect = itemGridAspect(stack, item);
        return { w: thumbW, h: thumbW / aspect };
    });
    const contentH = thumbSizes.reduce((sum, size) => (
        size ? sum + size.h + thumbGap : sum
    ), -thumbGap);
    let thumbY = railTop;
    const poses = stack.items.map((item, index) => {
        if (index === heroIndex) {
            return { x: heroX, y: heroY, w: hero.w, h: hero.h, o: 1, role: 'hero' };
        }
        const size = thumbSizes[index];
        const pose = { x: thumbX, y: thumbY, w: size.w, h: size.h, o: 1, role: 'thumb' };
        thumbY += size.h + thumbGap;
        return pose;
    });
    return {
        narrow: false,
        poses,
        copy: { x: heroX + hero.w + gap, y: heroY, w: textW, h: hero.h, stacked: false },
        thumbW,
        textW,
        rail: {
            x: thumbX - hoverPad,
            y: railTop,
            w: thumbW + hoverPad * 2,
            h: railH,
            pad: hoverPad,
            gap: thumbGap,
            contentH: Math.max(0, contentH),
            axis: 'y',
        },
    };
};

function DockableCard({ docked, host, children }) {
    if (docked && host) return createPortal(children, host);
    return children;
}

const emptyRailCue = {
    canScroll: false,
    fadeStart: false,
    fadeEnd: false,
    thumbPx: 0,
    thumbPos: 0,
    ratio: 0,
};

const KEYBOARD_INPUT_KEYS = new Set([
    'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape',
]);

let amlethInputMode = 'pointer';

const getInputMode = () => amlethInputMode;

const setInputMode = (mode) => {
    if (amlethInputMode === mode) return;
    amlethInputMode = mode;
    document.documentElement.dataset.amlethInput = mode;
};

const bindInputModeTracking = () => {
    document.documentElement.dataset.amlethInput = amlethInputMode;
    const onKeyDown = (event) => {
        if (KEYBOARD_INPUT_KEYS.has(event.key)) setInputMode('keyboard');
    };
    const onPointer = () => setInputMode('pointer');
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('pointermove', onPointer, true);
    return () => {
        document.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('pointerdown', onPointer, true);
        document.removeEventListener('pointermove', onPointer, true);
    };
};

function isKeyboardFocus(target) {
    return getInputMode() === 'keyboard' && target === document.activeElement;
}

function decodeImage(node) {
    if (!node) return Promise.resolve();
    if (typeof node.decode === 'function') {
        return node.decode().catch(() => undefined);
    }
    return Promise.resolve();
}

function DecodedImage({ src, alt, loading, fetchPriority, placeholder, hold = false }) {
    const [ready, setReady] = useState(false);
    const nodeRef = useRef(null);

    const reveal = useCallback((node) => {
        decodeImage(node).then(() => setReady(true));
    }, []);

    useEffect(() => {
        setReady(false);
        const node = nodeRef.current;
        if (node && node.complete && node.naturalWidth > 0) {
            reveal(node);
        }
    }, [src, reveal]);

    const shown = ready && !(hold && placeholder);

    return (
        <>
            {placeholder && !shown ? (
                <img
                    className="stack-card-image stack-card-placeholder is-ready"
                    src={placeholder}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="sync"
                />
            ) : null}
            <img
                ref={nodeRef}
                className={`stack-card-image${shown ? ' is-ready' : ''}`}
                style={hold && placeholder ? { visibility: 'hidden' } : undefined}
                src={src}
                alt={alt}
                draggable={false}
                loading={loading}
                decoding="async"
                fetchPriority={fetchPriority}
                onLoad={(event) => reveal(event.currentTarget)}
                onError={() => setReady(true)}
            />
        </>
    );
}

function StackCardFace({ item, index, title, loading = 'lazy', fetchPriority = 'low', placeholder, hold }) {
    if (item.type === 'image' && item.src) {
        return (
            <DecodedImage
                src={item.src}
                alt={item.title || `${title} ${index + 1}`}
                loading={loading}
                fetchPriority={fetchPriority}
                placeholder={placeholder}
                hold={hold}
            />
        );
    }
    return (
        <div
            className="stack-card-color"
            style={{ backgroundColor: item.color || '#FFFFFF' }}
        />
    );
}

const contentsOf = (items) => {
    const counts = new Map();
    items.forEach((item) => {
        const { title } = itemCopy(item);
        counts.set(title, (counts.get(title) || 0) + 1);
    });
    return [...counts];
};

function ClipWire({ front = false }) {
    return (
        <svg className={`design-file-clip${front ? ' is-front' : ' is-back'}`} viewBox="0 0 22 56" aria-hidden="true" focusable="false">
            <path d={front ? 'M16 9v34a7.5 7.5 0 0 1-15 0V14' : 'M7 40V9a4.5 4.5 0 0 1 9 0'} />
        </svg>
    );
}

function ClipBox({ children, style }) {
    return (
        <span className="design-file-clip-box" style={style}>
            <ClipWire />
            {children}
            <ClipWire front />
        </span>
    );
}

const contentBox = (img) => {
    const rect = img?.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return null;
    const style = getComputedStyle(img);
    const left = parseFloat(style.paddingLeft) || 0;
    const right = parseFloat(style.paddingRight) || 0;
    const top = parseFloat(style.paddingTop) || 0;
    const bottom = parseFloat(style.paddingBottom) || 0;
    return {
        left: rect.left + left,
        top: rect.top + top,
        width: Math.max(1, rect.width - left - right),
        height: Math.max(1, rect.height - top - bottom),
    };
};

// Stamp metrics are fractions of the folder width (the mockup's --w).
// Ink matches the mockup's displacement of 2.4 at a 260px folder.
const STAMP_FONT = '"Black Ops One"';
const STAMP_FONT_SPEC = '400 16px "Black Ops One"';
const STAMP_FALLBACK_FONT = 'Impact, "Arial Black", sans-serif';
const STAMP_INK_REF_W = 260;
const STAMP_INK_REF_SCALE = 2.4;
const STAMP_REVEAL_MS = 1500;
const stampCache = new Map();

let stampFontName = '';
let stampFontLocked = false;
const stampFontWaiters = new Set();

const notifyStampFont = () => {
    stampFontWaiters.forEach((fn) => fn());
};

const stampFontIsReady = () => (
    typeof document !== 'undefined'
    && Boolean(document.fonts?.check?.(STAMP_FONT_SPEC))
);

const lockStampFallback = () => {
    if (stampFontName === STAMP_FONT) return;
    stampFontLocked = true;
    stampFontName = STAMP_FALLBACK_FONT;
    notifyStampFont();
};

if (typeof document !== 'undefined' && document.fonts?.load) {
    if (stampFontIsReady()) stampFontName = STAMP_FONT;
    document.fonts.load(STAMP_FONT_SPEC).then(() => {
        if (stampFontLocked || !stampFontIsReady()) return;
        stampFontName = STAMP_FONT;
        notifyStampFont();
    }).catch(() => undefined);
}

const stampScale = () => Math.min(2, window.devicePixelRatio || 1);
const stampKey = (text, folderW, fontFamily) => (
    `${fontFamily}|${Math.round(folderW)}|${stampScale()}|${text}`
);

function bakeStamp(text, folderW, fontFamily) {
    const safeW = Math.max(1, folderW);
    const dpr = stampScale();
    const key = stampKey(text, safeW, fontFamily);
    const cached = stampCache.get(key);
    if (cached) return cached;
    const fontSize = safeW * 0.1;
    const padX = fontSize * 0.46;
    const padTop = fontSize * 0.34;
    const padBottom = fontSize * 0.26;
    const border = safeW * 0.011;
    const outline = safeW * 0.005;
    const outlineOffset = safeW * 0.012;
    const maxBoxW = safeW * 0.72;
    const maxLineW = Math.max(1, maxBoxW - padX * 2 - border * 2);
    const font = `400 ${fontSize}px ${fontFamily}`;
    const tracking = `${fontSize * 0.05}px`;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = font;
    probe.letterSpacing = tracking;
    const words = String(text).toUpperCase().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    words.forEach((word) => {
        const next = current ? `${current} ${word}` : word;
        if (current && probe.measureText(next).width > maxLineW) {
            lines.push(current);
            current = word;
        } else {
            current = next;
        }
    });
    if (current) lines.push(current);
    const lineH = fontSize * 1.02;
    const textH = Math.max(lineH, lines.length * lineH);
    const widest = lines.reduce((max, line) => Math.max(max, probe.measureText(line).width), 0);
    const borderBoxW = widest + padX * 2 + border * 2;
    const borderBoxH = padTop + textH + padBottom + border * 2;
    const rim = outline + outlineOffset;
    const boxW = borderBoxW + rim * 2;
    const boxH = borderBoxH + rim * 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(boxW * dpr));
    canvas.height = Math.max(1, Math.ceil(boxH * dpr));
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.font = font;
    ctx.letterSpacing = tracking;
    ctx.fillStyle = '#b2281f';
    ctx.strokeStyle = '#b2281f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = outline;
    ctx.strokeRect(outline / 2, outline / 2, boxW - outline, boxH - outline);
    ctx.lineWidth = border;
    const edge = rim + border / 2;
    ctx.strokeRect(edge, edge, boxW - edge * 2, boxH - edge * 2);
    lines.forEach((line, index) => {
        const y = rim + border + padTop + lineH * (index + 0.5);
        ctx.fillText(line, boxW / 2, y);
    });
    const rough = document.createElement('canvas');
    rough.width = canvas.width;
    rough.height = canvas.height;
    const out = rough.getContext('2d');
    const filter = document.getElementById('design-stamp-ink');
    const displacement = filter?.querySelector('feDisplacementMap');
    const prevScale = displacement?.getAttribute('scale');
    if (displacement) {
        displacement.setAttribute(
            'scale',
            String(STAMP_INK_REF_SCALE * (safeW / STAMP_INK_REF_W) * dpr)
        );
    }
    let url = '';
    try {
        out.filter = 'url(#design-stamp-ink)';
        out.drawImage(canvas, 0, 0);
        url = (out.filter !== 'none' ? rough : canvas).toDataURL('image/png');
    } catch (err) {
        url = canvas.toDataURL('image/png');
    } finally {
        if (displacement && prevScale != null) displacement.setAttribute('scale', prevScale);
    }
    const baked = {
        src: url,
        width: canvas.width / dpr,
        height: canvas.height / dpr,
    };
    stampCache.set(key, baked);
    return baked;
}

// small: the small folder this one grew from. Its stamp stands in, blown up,
// until this one has its own.
function BakedStamp({ text, moving, holdUntilBaked = false, small = null, onBaked }) {
    const nodeRef = useRef(null);
    const [baked, setBaked] = useState(null);
    const [fontFamily, setFontFamily] = useState(stampFontName);
    const movingRef = useRef(moving);
    const onBakedRef = useRef(onBaked);
    const bakedKeyRef = useRef('');
    movingRef.current = moving;
    onBakedRef.current = onBaked;

    useLayoutEffect(() => {
        const apply = () => {
            if (stampFontName) setFontFamily(stampFontName);
        };
        apply();
        stampFontWaiters.add(apply);
        return () => stampFontWaiters.delete(apply);
    }, []);

    useLayoutEffect(() => {
        const cover = nodeRef.current?.closest('.design-file-cover');
        if (!cover) return undefined;
        const attempt = () => {
            if (movingRef.current || !fontFamily) return false;
            const width = cover.offsetWidth || 0;
            if (!(width > 0)) return false;
            const key = `${fontFamily}|${Math.round(width)}`;
            if (bakedKeyRef.current === key) return true;
            bakedKeyRef.current = key;
            setBaked(bakeStamp(text, width, fontFamily));
            onBakedRef.current?.(text);
            return true;
        };
        attempt();
        if (typeof ResizeObserver !== 'function') return undefined;
        const observer = new ResizeObserver(() => {
            const width = cover.offsetWidth || 0;
            const key = `${fontFamily}|${Math.round(width)}`;
            if (!(width > 0) || bakedKeyRef.current === key) return;
            attempt();
        });
        observer.observe(cover);
        return () => observer.disconnect();
    }, [fontFamily, text, moving]);

    const stamp = baked || (small && stampCache.get(stampKey(text, small.width, fontFamily)));
    const grow = baked || !small ? 1 : small.grow;
    if (!stamp) {
        if (holdUntilBaked) {
            return <span ref={nodeRef} className="design-file-stamp is-baking" aria-hidden="true" />;
        }
        return <span ref={nodeRef} className="design-file-stamp">{text}</span>;
    }
    return (
        <img
            ref={nodeRef}
            className="design-file-stamp is-baked"
            src={stamp.src}
            alt=""
            draggable={false}
            width={stamp.width * grow}
            height={stamp.height * grow}
            style={{ width: `${stamp.width * grow}px`, height: `${stamp.height * grow}px` }}
        />
    );
}

// The pages of an open folder, in reading order: left, right, left, right. An
// uneven folder ends on its contents list, so no page is left blank. A folder
// with one design keeps the list on the left. Only a phone turned sideways has
// no room for two designs: there the left page is for the list and the notes.
const CONTENTS_PAGE = -1;
const sidesOf = (items) => {
    const sides = items.map((item, index) => index);
    if (sides.length === 1) return [CONTENTS_PAGE, 0];
    if (sides.length % 2) sides.push(CONTENTS_PAGE);
    return sides;
};

// Where a design sits in that folder: how many leaves are turned to reach it,
// and which page of the spread it is on.
const spreadOf = (index) => Math.floor(index / 2);
const isLeftPage = (index, count) => count > 1 && index % 2 === 0;

// A folder can start with an index, on its first left page. It is a page like
// the others, but not a design. A phone held sideways shows one design at a
// time with a list beside it: there the index is that list.
const isIndexed = (stack) => stack.items[0]?.type === 'index';
const withoutIndex = (stack) => (
    isIndexed(stack) ? { ...stack, items: stack.items.slice(1), index: true } : stack
);
const designCount = (stack) => stack.items.length - (isIndexed(stack) ? 1 : 0);
// Such a folder has numbered pages, and its index is page 1, also where it is
// the list beside the designs.
const isNumbered = (stack) => isIndexed(stack) || Boolean(stack.index);
const pageNo = (stack, index) => index + (stack.index ? 2 : 1);
const pageTotal = (stack) => pageNo(stack, stack.items.length - 1);
const indexRows = (stack) => stack.items
    .map((item, index) => ({ goTo: index, title: itemCopy(item).title, page: pageNo(stack, index) }))
    .slice(isIndexed(stack) ? 1 : 0);
const placeOf = (stack, index) => (
    `${isNumbered(stack) ? 'Page' : 'Item'} ${pageNo(stack, index)} of ${pageTotal(stack)}`
);

// Thin lines come out dotted when a turned picture is drawn a lot smaller than
// it is: the small polaroids have pictures of their own.
const polaroidSrc = (src) => pageSrc(src).replace('/Product-design/pages/', '/Product-design/polaroids/');

const printsOf = (item) => item.prints || itemImages(item).map((image) => ({
    ...image,
    small: polaroidSrc(image.src),
    page: pageSrc(image.src),
    title: captions[image.src] || '',
    alt: [item.title, captions[image.src]?.toLowerCase()].filter(Boolean).join(', '),
}));

// Designs that follow each other under one title are one project: polaroids on
// one page, and no two of those pages have them lying the same way. A design by
// itself stays as it is, also one with two pictures of its own, like GOYA.
const pagesWith = {};
const projectsOf = (items) => {
    const projects = [];
    items.forEach((item) => {
        const same = projects[projects.length - 1];
        if (same && item.title && same[0].title === item.title) same.push(item);
        else projects.push([item]);
    });
    return projects.map((project) => {
        const [item] = project;
        if (project.length < 2 && !item.prints) return item;
        const prints = project.flatMap(printsOf).map((print) => ({ ...print, aspect: aspectOf(print) }));
        const nth = pagesWith[prints.length] || 0;
        pagesWith[prints.length] = nth + 1;
        return { ...item, type: 'pile', prints, layout: layPile(prints.map(({ aspect }) => aspect), nth) };
    });
};

// A folder starts with an index, unless there is only one design to find.
const folders = designStacks.map((stack) => {
    const items = projectsOf(stack.items);
    return { ...stack, items: items.length > 1 ? [{ type: 'index', title: 'Index' }, ...items] : items };
});
const foldersOneByOne = folders.map(withoutIndex);

function PageWords({ item, place }) {
    return (
        <>
            <span className="design-file-cap">{itemCopy(item).title}</span>
            <span className="design-file-meta">{place}</span>
        </>
    );
}

function PageDesign({ item, index, place, phone = false, priority = false, onHold }) {
    const images = itemImages(item);
    if (item.type === 'pile') {
        return (
            <>
                <span className="design-file-mount is-pile" data-item={index}>
                    <Pile name={item.title} prints={item.prints} layout={item.layout} tap={phone} onHold={onHold} />
                </span>
                <PageWords item={item} place={place} />
            </>
        );
    }
    return (
        <>
            <span className={`design-file-mount${images.length > 1 ? ' is-multi' : ''}`} data-item={index}>
                {images.length ? <PagePictures item={item} priority={priority} /> : null}
            </span>
            <PageWords item={item} place={place} />
        </>
    );
}

// The page beside the last design of a folder with an index: its notes, as in
// the enlarged folder.
function PageNotes({ item }) {
    const { title, description } = itemCopy(item);
    return (
        <>
            <span className="design-file-cap">{title}</span>
            <span className="design-file-notes">{description}</span>
        </>
    );
}

function PageContents({ items }) {
    return (
        <>
            <span className="design-file-typed">Contents</span>
            <span className="design-file-index">
                {contentsOf(items).map(([title, views], entry) => (
                    <span key={title} className="design-file-entry">
                        <span className="design-file-entry-no">{entry + 1}.</span>
                        <span>
                            {title}
                            {views > 1 ? (
                                <span className="design-file-entry-views"> ({views} views)</span>
                            ) : null}
                        </span>
                    </span>
                ))}
            </span>
        </>
    );
}

// How far a page or the cover is turned: 0 lies on the right, -180 on the left.
const angleOf = (node) => {
    const { m11, m13 } = new DOMMatrixReadOnly(getComputedStyle(node).transform);
    const angle = (-Math.atan2(m13, m11) * 180) / Math.PI;
    return angle > 1 ? angle - 360 : angle;
};

// The move that a part of the folder is in the middle of.
const moveOf = (node, property, pseudo = null) => {
    const running = node.getAnimations({ subtree: Boolean(pseudo) }).find((move) => (
        move.transitionProperty === property
        && move.effect.target === node
        && (move.effect.pseudoElement || null) === pseudo
    ));
    return running ? {
        frames: running.effect.getKeyframes(),
        timing: running.effect.getTiming(),
        time: running.currentTime || 0,
    } : null;
};

// On a computer a folder with a single design opens onto the bare inside of its
// cover, with the notes on a sheet there.
const isBare = (stack, onComputer) => onComputer && stack.items.length === 1;

// phone: only a tap or a swipe does anything, and the folder stays open while
// one of its designs is enlarged.
// paired: both pages of the open folder hold a design.
function CaseFile({ stack, stackIndex, className, inert, phone, paired, showPage, setButton, setHandle, onOpenDetail, onOpenFile, onStampBaked }) {
    const slotRef = useRef(null);
    const fileRef = useRef(null);
    const coverRef = useRef(null);
    const pageRefs = useRef([]);
    const stateRef = useRef({
        open: false,
        turned: 0,
        timers: [],
        auto: 0,
        manual: false,
        flipping: false,
        pointer: 'mouse',
        byTouch: false,
        openedAt: 0,
        swipe: null,
        swiped: false,
        leaving: false,
        hold: false,
    });
    const propsRef = useRef({});
    propsRef.current = { inert, onOpenDetail, onOpenFile };
    const showPageRef = useRef(showPage);
    showPageRef.current = showPage;
    const count = stack.items.length;
    const number = fileNumber(stackIndex);
    const sides = paired ? sidesOf(stack.items) : [];
    const leafCount = paired ? sides.length / 2 : count;
    // What the arrows under a paired folder show, and whether a tap elsewhere
    // has a folder to close.
    const [nav, setNav] = useState({ on: false, spread: 0 });

    const syncNav = () => {
        if (!phone && !stateRef.current.byTouch) return;
        const { open, turned } = stateRef.current;
        setNav((prev) => (
            prev.on === open && prev.spread === turned ? prev : { on: open, spread: turned }
        ));
    };

    const pages = () => pageRefs.current.slice(0, leafCount).filter(Boolean);

    const later = (ms, fn) => {
        const state = stateRef.current;
        const id = window.setTimeout(() => {
            state.timers = state.timers.filter((timer) => timer !== id);
            fn();
        }, ms);
        state.timers.push(id);
    };

    const clearAuto = () => {
        const state = stateRef.current;
        window.clearTimeout(state.auto);
        state.auto = 0;
    };

    const clearTimers = () => {
        const state = stateRef.current;
        state.timers.forEach((timer) => window.clearTimeout(timer));
        state.timers = [];
        state.flipping = false;
        clearAuto();
    };

    const pageIsMoving = (page) => {
        const transition = getComputedStyle(page).transitionProperty;
        if (!transition || transition === 'none') return false;
        const running = getComputedStyle(page);
        return running.transitionDuration !== '0s'
            && (page.classList.contains('is-turned')
                || page.classList.contains('is-turning')
                || page.classList.contains('is-fading'));
    };

    const resetPages = () => {
        const file = fileRef.current;
        if (!file) return;
        if (pages().some(pageIsMoving)) return;
        file.classList.add('no-anim');
        pages().forEach((page, index) => {
            page.classList.remove('is-turned', 'is-turning', 'is-fading');
            page.style.zIndex = String(100 - index);
        });
        stateRef.current.turned = 0;
        void file.offsetWidth;
        file.classList.remove('no-anim');
    };

    const turnForward = () => {
        const state = stateRef.current;
        const list = pages();
        if (state.turned >= list.length - 1) return;
        const page = list[state.turned];
        page.style.zIndex = String(200 + state.turned);
        page.classList.add('is-turned', 'is-turning');
        later(FILE_TURN_MS * 0.6, () => page.classList.remove('is-turning'));
        state.turned += 1;
        syncNav();
    };

    const turnBack = () => {
        const state = stateRef.current;
        if (state.turned === 0) return;
        state.turned -= 1;
        syncNav();
        const index = state.turned;
        const page = pages()[index];
        page.classList.remove('is-turned');
        later(FILE_TURN_MS, () => {
            page.style.zIndex = String(100 - index);
        });
    };

    const flipAllBack = (done) => {
        const state = stateRef.current;
        const list = pages();
        const turned = state.turned;
        state.flipping = true;
        for (let k = turned - 1, step = 0; k >= 0; k -= 1, step += 1) {
            const index = k;
            const page = list[index];
            later(step * FILE_BACK_GAP_MS, () => {
                page.classList.remove('is-turned');
                later(FILE_TURN_MS, () => {
                    page.style.zIndex = String(100 - index);
                });
            });
        }
        state.turned = 0;
        syncNav();
        later(Math.max(0, turned - 1) * FILE_BACK_GAP_MS + FILE_TURN_MS + 20, () => {
            state.flipping = false;
            done?.();
        });
    };

    const scheduleTick = (ms) => {
        const state = stateRef.current;
        clearAuto();
        state.auto = window.setTimeout(() => {
            state.auto = 0;
            tick();
        }, ms);
    };

    function tick() {
        const state = stateRef.current;
        if (!state.open || state.manual) return;
        // Not while the mouse is on something that reacts to it.
        if (state.hold) {
            scheduleTick(FILE_EVERY_MS);
            return;
        }
        if (state.turned < pages().length - 1) {
            turnForward();
            scheduleTick(FILE_EVERY_MS);
            return;
        }
        flipAllBack(() => scheduleTick(FILE_LOOP_PAUSE_MS));
    }

    const hold = (on) => {
        stateRef.current.hold = on;
    };

    // Pages turn by themselves only while a mouse or the keyboard is on the
    // folder. Opened by touch, they wait for a swipe.
    const openFile = (byTouch = false) => {
        const state = stateRef.current;
        if (propsRef.current.inert || Number.isInteger(showPageRef.current)) return;
        const file = fileRef.current;
        const turnsItself = leafCount > 1 && !phone && !byTouch;
        if (!state.open) {
            state.openedAt = performance.now();
            state.byTouch = byTouch;
        }
        if (state.closing) {
            clearTimers();
            state.closing = false;
            state.open = true;
            state.manual = false;
            file?.classList.remove('is-closing');
            file?.classList.add('is-open');
            const restored = state.turnedAtClose || 0;
            pages().forEach((page, index) => {
                page.classList.remove('is-turning', 'is-fading');
                if (index < restored) {
                    page.style.zIndex = String(200 + index);
                    page.classList.add('is-turned');
                }
            });
            state.turned = restored;
            later(FILE_OPEN_MS * 0.55, () => coverRef.current?.classList.add('is-low'));
            if (turnsItself) scheduleTick(restored > 0 ? FILE_EVERY_MS : FILE_FIRST_TURN_MS);
            syncNav();
            propsRef.current.onOpenFile?.(stackIndex);
            return;
        }
        if (state.open) return;
        clearTimers();
        state.open = true;
        state.manual = false;
        file?.classList.remove('is-closing');
        file?.classList.add('is-open');
        later(FILE_OPEN_MS * 0.55, () => coverRef.current?.classList.add('is-low'));
        if (turnsItself) scheduleTick(FILE_FIRST_TURN_MS);
        syncNav();
        propsRef.current.onOpenFile?.(stackIndex);
    };

    const settleClosed = () => {
        const state = stateRef.current;
        if (state.open || !state.closing) return;
        pages().forEach((page, index) => {
            page.classList.remove('is-turning', 'is-fading');
            page.style.zIndex = String(100 - index);
        });
        state.turned = 0;
        state.turnedAtClose = 0;
        state.closing = false;
        fileRef.current?.classList.remove('is-closing');
        syncNav();
    };

    const closeFile = () => {
        const state = stateRef.current;
        if (!state.open || Number.isInteger(showPageRef.current)) return;
        clearTimers();
        state.hold = false;
        state.open = false;
        state.closing = true;
        state.turnedAtClose = state.turned;
        syncNav();
        const file = fileRef.current;
        pages().forEach((page) => {
            page.classList.remove('is-turning', 'is-fading');
            if (page.classList.contains('is-turned')) page.classList.remove('is-turned');
        });
        coverRef.current?.classList.remove('is-low');
        file?.classList.add('is-closing');
        file?.classList.remove('is-open');
        later(FILE_OPEN_MS + 40, settleClosed);
    };

    const closeNow = () => {
        const file = fileRef.current;
        clearTimers();
        const state = stateRef.current;
        state.hold = false;
        state.open = false;
        state.closing = false;
        state.leaving = false;
        state.turnedAtClose = 0;
        if (!file) return;
        file.classList.add('no-anim');
        file.classList.remove('is-open', 'is-closing');
        coverRef.current?.classList.remove('is-low');
        pages().forEach((page, index) => {
            page.classList.remove('is-turned', 'is-turning', 'is-fading');
            page.style.zIndex = String(100 - index);
        });
        state.turned = 0;
        void file.offsetWidth;
        file.classList.remove('no-anim');
        syncNav();
    };

    const snapOpenAt = (index) => {
        const file = fileRef.current;
        if (!file) return;
        clearTimers();
        file.classList.add('no-anim');
        file.classList.remove('is-closing');
        file.classList.add('is-open');
        coverRef.current?.classList.add('is-low');
        pages().forEach((page, pageIndex) => {
            page.classList.remove('is-turning', 'is-fading');
            if (pageIndex < index) {
                page.classList.add('is-turned');
                page.style.zIndex = String(200 + pageIndex);
            } else {
                page.classList.remove('is-turned');
                page.style.zIndex = String(100 - pageIndex);
            }
        });
        const state = stateRef.current;
        state.open = true;
        state.closing = false;
        state.manual = true;
        state.turned = index;
        state.turnedAtClose = index;
        void file.offsetWidth;
        file.classList.remove('no-anim');
    };

    const currentIndex = () => Math.min(stateRef.current.turned, Math.max(0, count - 1));

    // The folder waits underneath, still open, while a design is enlarged.
    const stayOpen = () => {
        clearTimers();
        stateRef.current.leaving = true;
        setNav((prev) => ({ ...prev, on: false }));
    };

    // The enlarged design is about to shrink back: open on its own page.
    const showItem = (index) => {
        stateRef.current.leaving = true;
        snapOpenAt(paired ? spreadOf(index) : index);
    };

    const openDetail = (index) => {
        const img = pages()[index]?.querySelector('.design-file-mount img');
        const stage = fileRef.current?.querySelector('.design-file-stage')?.getBoundingClientRect();
        const stageBox = stage
            ? { left: stage.left, top: stage.top, width: stage.width, height: stage.height }
            : null;
        const wasOpen = stateRef.current.open;
        propsRef.current.onOpenDetail?.(stackIndex, index, contentBox(img), stageBox, wasOpen);
        if (phone && wasOpen) stayOpen();
        else closeNow();
    };

    // Which page of the open spread was tapped. The stage starts at the spine.
    // goTo: the design to turn to from there, picked in the index.
    const openTappedPage = (clientX, byTouch, goTo = null) => {
        const state = stateRef.current;
        const stage = fileRef.current?.querySelector('.design-file-stage')?.getBoundingClientRect();
        if (!stage) return;
        const [left, right] = sides.slice(state.turned * 2);
        const onLeft = clientX == null ? left !== CONTENTS_PAGE : clientX < stage.left;
        let side = onLeft ? left : right;
        if (side === CONTENTS_PAGE) {
            // A mouse closes the folder by leaving it. Here it means the design
            // beside the list.
            if (byTouch) {
                closeFile();
                return;
            }
            side = onLeft ? right : left;
        }
        const box = { left: stage.left, top: stage.top, width: stage.width, height: stage.height };
        propsRef.current.onOpenDetail?.(stackIndex, side, null, box, state.open, goTo);
        stayOpen();
    };

    // On a computer the folder opens and turns its pages under the mouse, so a
    // click can come while something moves. The enlarged folder goes on with
    // that. This one is done with it at once, to be measured and then to wait.
    const handOver = () => {
        const file = fileRef.current;
        const stage = file?.querySelector('.design-file-stage');
        const { open, turned } = stateRef.current;
        if (!stage || !open) return null;
        const { left, top, width, height } = stage.getBoundingClientRect();
        // One that was still waiting for its turn back sets off now.
        const setOff = {
            frames: [-180, 0].map((angle) => ({
                transform: `perspective(${FILE_DEPTH}px) rotateY(${angle}deg)`,
            })),
            timing: {
                delay: 0,
                duration: FILE_TURN_MS,
                easing: getComputedStyle(file).getPropertyValue('--file-ease').trim(),
            },
            time: 0,
        };
        const live = {
            stage: { left, top, width, height },
            cover: moveOf(coverRef.current, 'transform'),
            pages: pages().map((page, index) => (
                moveOf(page, 'transform') || (index >= turned && angleOf(page) < -1 ? setOff : null)
            )),
            shadows: ['::before', '::after'].map((part) => [part, moveOf(stage, 'opacity', part)]),
        };
        snapOpenAt(turned);
        return live;
    };

    const actionsRef = useRef(null);
    actionsRef.current = {
        resetPages, clearTimers, closeNow, snapOpenAt, closeFile, showItem, handOver, syncNav,
    };

    useEffect(() => {
        setHandle?.({
            showItem: (index) => actionsRef.current.showItem(index),
            handOver: () => actionsRef.current.handOver(),
            shut: () => actionsRef.current.closeNow(),
        });
        return () => setHandle?.(null);
    }, []);

    useLayoutEffect(() => {
        const actions = actionsRef.current;
        actions.resetPages();
        return () => actions.clearTimers();
    }, []);

    useEffect(() => {
        const state = stateRef.current;
        if (inert) {
            if (!state.leaving) actionsRef.current.closeNow();
            return;
        }
        if (!state.leaving) return;
        state.leaving = false;
        actionsRef.current.syncNav();
    }, [inert]);

    // Phones never move the focus on a tap, so a tap anywhere else is what
    // closes the folder.
    useEffect(() => {
        if (!nav.on) return undefined;
        let start = null;
        const onDown = (event) => {
            const folder = slotRef.current || fileRef.current?.closest('button');
            const outside = event.isPrimary && !folder?.contains(event.target);
            start = outside ? { x: event.clientX, y: event.clientY } : null;
        };
        const onUp = (event) => {
            const from = start;
            start = null;
            if (!from || Math.hypot(event.clientX - from.x, event.clientY - from.y) > 10) return;
            actionsRef.current.closeFile();
        };
        const onCancel = () => {
            start = null;
        };
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('pointerup', onUp, true);
        document.addEventListener('pointercancel', onCancel, true);
        return () => {
            document.removeEventListener('pointerdown', onDown, true);
            document.removeEventListener('pointerup', onUp, true);
            document.removeEventListener('pointercancel', onCancel, true);
        };
    }, [nav.on]);

    const posedRef = useRef(false);
    useLayoutEffect(() => {
        const actions = actionsRef.current;
        if (Number.isInteger(showPage)) {
            actions.snapOpenAt(showPage);
            posedRef.current = true;
            return;
        }
        if (!posedRef.current) return;
        posedRef.current = false;
        const button = fileRef.current?.closest('button');
        const hovered = stateRef.current.pointer !== 'touch' && button?.matches(':hover');
        const focused = document.activeElement === button && isKeyboardFocus(button);
        if (!hovered && !focused) actions.closeFile();
    }, [showPage]);

    const onPointerDown = (event) => {
        const state = stateRef.current;
        state.pointer = event.pointerType || 'mouse';
        state.swiped = false;
        const canSwipe = state.open && event.isPrimary && (phone || state.pointer === 'touch');
        state.swipe = canSwipe
            ? { id: event.pointerId, x: event.clientX, y: event.clientY }
            : null;
    };

    // One page per swipe. Swiping back from the first page closes the folder.
    const onPointerMove = (event) => {
        const state = stateRef.current;
        const start = state.swipe;
        if (!start || event.pointerId !== start.id || !state.open || propsRef.current.inert) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) < VIEWER_SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        state.swipe = null;
        state.swiped = true;
        state.manual = true;
        clearAuto();
        if (state.flipping) return;
        if (dx < 0) turnForward();
        else if (state.turned > 0) turnBack();
        else closeFile();
    };

    const onPointerEnd = () => {
        stateRef.current.swipe = null;
    };

    const onArrow = (turn) => () => {
        const state = stateRef.current;
        if (propsRef.current.inert || !state.open || state.flipping) return;
        turn();
    };

    const onPointerEnter = (event) => {
        if (event.pointerType === 'touch' || phone) return;
        openFile();
    };

    const onPointerLeave = (event) => {
        if (event.pointerType === 'touch' || phone || propsRef.current.inert) return;
        const button = event.currentTarget;
        if (document.activeElement === button && isKeyboardFocus(button)) return;
        closeFile();
    };

    const onFocus = (event) => {
        if (!isKeyboardFocus(event.currentTarget)) return;
        openFile();
    };

    const onBlur = (event) => {
        if (propsRef.current.inert || phone) return;
        const hovered = stateRef.current.pointer !== 'touch' && event.currentTarget.matches(':hover');
        if (!hovered) closeFile();
    };

    // The arrows belong to the folder, so moving between them keeps it open.
    const onSlotBlur = (event) => {
        if (propsRef.current.inert || event.currentTarget.contains(event.relatedTarget)) return;
        if (getInputMode() === 'keyboard') closeFile();
    };

    const onKeyDown = (event) => {
        if (propsRef.current.inert) return;
        const state = stateRef.current;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            event.preventDefault();
            if (!state.open) {
                openFile();
                return;
            }
            if (state.flipping) return;
            state.manual = true;
            clearAuto();
            if (state.turned < pages().length - 1) turnForward();
            else if (pages().length > 1) flipAllBack();
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!state.open || state.flipping) return;
            state.manual = true;
            clearAuto();
            turnBack();
        } else if (event.key === 'Escape') {
            if (!state.open) return;
            event.preventDefault();
            closeFile();
        }
    };

    const onClick = (event) => {
        if (propsRef.current.inert) return;
        const state = stateRef.current;
        const fromKeyboard = event.detail === 0;
        const row = fromKeyboard ? null : event.target.closest('[data-goto]');
        const goTo = row ? Number(row.dataset.goto) : null;
        if (state.swiped) {
            state.swiped = false;
            return;
        }
        if (paired) {
            const byTouch = !fromKeyboard && (phone || state.pointer === 'touch');
            if (!state.open && (byTouch || fromKeyboard)) {
                openFile(phone || byTouch);
                return;
            }
            // A quick second tap still belongs to the one that opened it.
            if (byTouch && performance.now() - state.openedAt < FILE_SETTLE_MS) return;
            // A page number turns back to the index, and there it stays.
            if (!byTouch && event.target.closest('.design-page-no.is-back')) {
                state.manual = true;
                clearAuto();
                if (!state.flipping) flipAllBack();
                return;
            }
            // The rows of a small index are too small for a finger: that enlarges it.
            openTappedPage(fromKeyboard ? null : event.clientX, byTouch, byTouch ? null : goTo);
            return;
        }
        if (!fromKeyboard && (phone || state.pointer === 'touch')) {
            if (!state.open) {
                openFile(true);
                return;
            }
            if (goTo != null) {
                openDetail(goTo);
                return;
            }
            const onCover = event.target.closest('.design-file-cover, .design-file-page.is-turned');
            if (onCover) {
                closeFile();
                return;
            }
            openDetail(currentIndex());
            return;
        }
        if (fromKeyboard && !state.open) {
            openFile();
            return;
        }
        openDetail(currentIndex());
    };

    const pageKind = (side) => {
        if (side === CONTENTS_PAGE) return stack.index ? ' is-index' : ' is-contents';
        const { type } = stack.items[side] || {};
        return type === 'index' || type === 'pile' ? ` is-${type}` : '';
    };

    const renderSide = (side) => {
        const kind = pageKind(side);
        if (kind === ' is-index') return <IndexPage rows={indexRows(stack)} onHold={hold} />;
        if (side !== CONTENTS_PAGE) {
            return (
                <>
                    {isNumbered(stack) ? (
                        // The first two pages have the index in view.
                        <PageNumber page={pageNo(stack, side)} onHold={!phone && side > 1 ? hold : null} />
                    ) : null}
                    <PageDesign
                        item={stack.items[side]}
                        index={side}
                        place={placeOf(stack, side)}
                        phone={phone}
                        priority={side === 0}
                        onHold={hold}
                    />
                </>
            );
        }
        if (isIndexed(stack)) return <PageNotes item={stack.items[count - 1]} />;
        return <PageContents items={stack.items} />;
    };

    const leaves = Array.from({ length: leafCount }, (_, leaf) => (
        paired
            ? { front: sides[leaf * 2 + 1], back: sides[leaf * 2 + 2] }
            : { front: leaf, back: undefined }
    ));
    const leftSheet = paired && sides[0] !== CONTENTS_PAGE;

    const folder = (
        <button
            type="button"
            ref={setButton}
            className={className}
            aria-label={`${stack.title}, ${designCount(stack)} items`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
            onFocus={onFocus}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            onClick={onClick}
        >
            <span className="design-file" ref={fileRef}>
                <span className="design-file-stage">
                    <span className="design-file-back">
                        <span className="design-file-tab">
                            <span className="design-file-tab-label">FILE {number}</span>
                        </span>
                    </span>
                    <span className="design-file-pages">
                        {leaves.map(({ front, back }, leaf) => (
                            <span
                                key={leaf}
                                className="design-file-page"
                                ref={(node) => {
                                    pageRefs.current[leaf] = node;
                                }}
                            >
                                <span className={`design-file-face is-front${pageKind(front)}`}>
                                    {renderSide(front)}
                                </span>
                                <span className={`design-file-face is-reverse${back == null ? '' : ` has-design${pageKind(back)}`}`}>
                                    {back == null ? null : renderSide(back)}
                                </span>
                            </span>
                        ))}
                    </span>
                    <span className="design-file-cover" ref={coverRef}>
                        <span className="design-file-face is-front">
                            <span className="design-file-typed">
                                <span>Design Work</span>
                                <span>File No. {number}</span>
                                <span>Contents: {designCount(stack)} {designCount(stack) === 1 ? 'item' : 'items'}</span>
                            </span>
                            <BakedStamp
                                text={stack.title}
                                moving={false}
                                holdUntilBaked
                                onBaked={onStampBaked}
                            />
                        </span>
                        <span className="design-file-face is-inside">
                            <span className={`design-file-sheet${pageKind(leftSheet ? sides[0] : CONTENTS_PAGE)}`}>
                                {renderSide(leftSheet ? sides[0] : CONTENTS_PAGE)}
                            </span>
                        </span>
                    </span>
                </span>
            </span>
        </button>
    );

    if (!paired) return folder;

    const shown = [sides[nav.spread * 2], sides[nav.spread * 2 + 1]]
        .filter((side) => side >= 0)
        .map((side) => side + 1);
    return (
        <span className={`design-slot${isBare(stack, !phone) ? ' is-bare' : ''}`} ref={slotRef} onBlur={onSlotBlur}>
            {folder}
            {phone && leafCount > 1 ? (
                <span className={`design-file-nav${nav.on ? ' is-on' : ''}`}>
                    <button
                        type="button"
                        className="design-file-arrow"
                        aria-label="Previous pages"
                        disabled={nav.spread <= 0}
                        onClick={onArrow(turnBack)}
                    >
                        ‹
                    </button>
                    <span className="design-file-count">{`${shown.join('–')} / ${count}`}</span>
                    <button
                        type="button"
                        className="design-file-arrow"
                        aria-label="Next pages"
                        disabled={nav.spread >= leafCount - 1}
                        onClick={onArrow(turnForward)}
                    >
                        ›
                    </button>
                </span>
            ) : null}
        </span>
    );
}

// The folders open into FolderViewer. The grid and detail overlay below are
// kept but unreachable while this is false.
const LEGACY_OVERLAY = false;

const VIEWER_FILL = 0.9;
const VIEWER_SINGLE_PX = 640;
const UPRIGHT_PHONE = `(max-width: ${VIEWER_SINGLE_PX}px)`;

// True while the screen matches, and kept up to date when a phone is turned.
const useScreen = (media) => {
    const [matches, setMatches] = useState(() => window.matchMedia(media).matches);
    useEffect(() => {
        const query = window.matchMedia(media);
        const update = () => setMatches(query.matches);
        update();
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, [media]);
    return matches;
};

const VIEWER_ARROW = 44;
const VIEWER_ARROW_GAP = 20;
const VIEWER_FADE_MS = 300;
const VIEWER_SWIPE_PX = 40;
const VIEWER_MARGIN = 24;
// CSS tab height is 0.075 of the stage; measure overwrites this after layout.
const VIEWER_TAB_RATIO = 0.075;

const viewerGeometry = (vw, vh, tabRatio = VIEWER_TAB_RATIO) => {
    const single = vw <= VIEWER_SINGLE_PX;
    const ratio = Math.max(0.04, tabRatio);
    // Desktop: half-spread w, with arrows outside and VIEWER_MARGIN from the edge.
    const maxW = single
        ? vw - VIEWER_MARGIN * 2
        : (vw / 2) - VIEWER_ARROW - VIEWER_ARROW_GAP - VIEWER_MARGIN;
    // Visible height is the tab plus the back panel.
    const tall = 1.29 * (1 + ratio);
    const maxWFromH = (vh - VIEWER_MARGIN * 2) / tall;
    const raw = Math.min(
        maxW,
        maxWFromH,
        single ? vw * VIEWER_FILL : (vw * VIEWER_FILL) / 2
    );
    // In whole, even pixels, so that both halves come out sharp and alike.
    const w = Math.max(120, 4 * Math.floor(raw / 4));
    const h = 2 * Math.round((w * 1.29) / 2);
    const tabH = Math.round(h * ratio);
    const totalH = h + tabH;
    const fileTop = Math.round(Math.max(VIEWER_MARGIN, (vh - totalH) / 2));
    const fileLeft = Math.round((vw - w) / 2);
    return {
        vw,
        vh,
        single,
        w,
        h,
        tabH,
        fileTop,
        fileLeft,
        stageTop: fileTop + tabH,
    };
};

// Beside a notch the enlarged folder has that strip as well.
const viewerWidth = () => window.innerWidth + notch;

const applyViewerGeo = (file, geo) => {
    if (!file || !geo) return;
    file.style.left = `${geo.fileLeft}px`;
    file.style.top = `${geo.fileTop}px`;
    file.style.paddingTop = `${geo.tabH}px`;
    file.style.setProperty('--w', `${geo.w}px`);
    file.style.setProperty('--h', `${geo.h}px`);
};

const measureViewerTabRatio = (file) => {
    const tab = file?.querySelector('.design-file-tab');
    const stage = file?.querySelector('.design-file-stage');
    const label = tab?.querySelector('.design-file-tab-label');
    if (!tab || !stage) return VIEWER_TAB_RATIO;
    const stageRect = stage.getBoundingClientRect();
    if (!(stageRect.height > 0)) return VIEWER_TAB_RATIO;
    const tabRect = tab.getBoundingClientRect();
    const labelTop = label ? label.getBoundingClientRect().top : tabRect.top;
    const above = stageRect.top - Math.min(tabRect.top, labelTop);
    if (!(above > 0)) return VIEWER_TAB_RATIO;
    return above / stageRect.height;
};

const computeViewerGeo = (file) => {
    const vw = viewerWidth();
    const vh = window.innerHeight;
    let geo = viewerGeometry(vw, vh, VIEWER_TAB_RATIO);
    applyViewerGeo(file, geo);
    void file.offsetWidth;
    let ratio = measureViewerTabRatio(file);
    geo = viewerGeometry(vw, vh, ratio);
    applyViewerGeo(file, geo);
    void file.offsetWidth;
    const again = measureViewerTabRatio(file);
    if (Math.abs(again - ratio) > 0.002) {
        geo = viewerGeometry(vw, vh, again);
        applyViewerGeo(file, geo);
    }
    return geo;
};

// Whose large pictures to fetch: what is on show, and what comes next to it.
const viewerWindow = (index, count, spread) => (
    (spread ? [-2, -1, 0, 1, 2, 3] : [-1, 0, 1, 2])
        .map((by) => (spread ? spreadOf(index) * 2 : index) + by)
        .filter((i) => i >= 0 && i < count)
);

function PagePictures({ item, priority = false }) {
    const images = itemImages(item);
    return (
        <span className="design-file-prints" style={{ '--stack-aspect': pageStackAspect(images) }}>
            {images.map((image, imageIndex) => {
                const aspectRatio = image.width > 0 && image.height > 0
                    ? `${image.width} / ${image.height}`
                    : '1 / 1';
                const print = (
                    <span className="design-file-print">
                        <img
                            src={pageSrc(image.src)}
                            width={image.width}
                            height={image.height}
                            alt=""
                            draggable={false}
                            decoding="async"
                            fetchPriority={priority && imageIndex === 0 ? 'high' : 'low'}
                        />
                    </span>
                );
                return imageIndex === 0 ? (
                    <ClipBox key={image.src} style={{ aspectRatio }}>{print}</ClipBox>
                ) : (
                    <span key={image.src} className="design-file-print" style={{ aspectRatio }}>
                        <img
                            src={pageSrc(image.src)}
                            width={image.width}
                            height={image.height}
                            alt=""
                            draggable={false}
                            decoding="async"
                            fetchPriority="low"
                        />
                    </span>
                );
            })}
        </span>
    );
}

const viewerPrint = (item, geo) => {
    const leafW = geo.w * 0.97;
    const leafH = geo.h * 0.95;
    const areaW = leafW * (geo.single ? 0.84 : 0.82);
    const areaH = leafH * (geo.single ? 0.5 : 0.81);
    const border = Math.max(4, Math.round(Math.min(areaW, areaH) * 0.03));
    const inner = fitRect(aspectOf(item), areaW - border * 2, areaH - border * 2);
    return {
        w: Math.round(inner.w + border * 2),
        h: Math.round(inner.h + border * 2),
        border,
    };
};

// Phone notes card, from the option 1 + 3 mockup. Peek is 12.5% of the
// screen width, and the open card covers 60% of the page, or less if its words
// need less.
// below: the picture starts below the page number in the corner while the notes
// are down. belowUp: also with the notes up, when it is not small enough to lie
// beside it.
const viewerPhoneBox = (geo, lift, wordsH, { below = false, belowUp = false } = {}) => {
    const clamped = Math.min(1, Math.max(0, lift || 0));
    const leafW = geo.w * 0.97;
    const leafH = geo.h * 0.95;
    const peek = geo.vw * 0.125;
    const cardH = Math.round(Math.min(leafH * 0.6, wordsH ? peek + wordsH + 34 : leafH));
    const top = geo.vw * 0.06;
    const under = geo.w * 0.165;
    const padDown = below ? under : top;
    const padTop = padDown + ((belowUp ? under : top) - padDown) * clamped;
    const closedH = leafH - peek - geo.vw * 0.01;
    const openH = leafH - cardH - geo.vw * 0.005;
    const photoH = closedH + (openH - closedH) * clamped;
    return {
        peek,
        cardH,
        padTop,
        photoH,
        areaW: leafW * 0.84,
        areaH: Math.max(36, photoH - padTop - 2),
    };
};

// The enlarged pictures keep the proportions of the small ones, white edges and
// all, so that one grows straight into the other.
const viewerGrownPrint = (images, areaW, areaH) => {
    const aspect = pageStackAspect(images);
    const w = Math.min(areaW, areaH * aspect);
    return { w, h: w / aspect, border: w * PAGE_EDGE, gap: w * PAGE_GAP };
};

// Whether a picture is so wide that it would be under the page number, with the
// notes down (lift 0) or up (1).
const isUnderNumber = (images, geo, lift, wordsH) => {
    const { areaW, areaH } = viewerPhoneBox(geo, lift, wordsH);
    return viewerGrownPrint(images, areaW, areaH).w > geo.w * 0.7;
};

// The white edges of a single design on a computer are a little thinner.
const viewerThinPrint = (images, areaW, areaH) => {
    const border = Math.max(4, Math.round(Math.min(areaW, areaH) * 0.03));
    const gap = border * (PAGE_GAP / PAGE_EDGE);
    const edges = images.length * 2 * border + (images.length - 1) * gap;
    const tall = images.reduce((sum, image) => sum + 1 / Math.max(0.2, aspectOf(image)), 0);
    const contentW = Math.max(1, Math.min(areaW - border * 2, (areaH - edges) / tall));
    return { w: contentW + border * 2, h: contentW * tall + edges, border, gap };
};

// The page number in the top right corner, with a little room around it, in parts
// of the page width: how far down it goes, and how far in from the right. Keep in
// sync with .design-page-no.
const NUMBER_BOTTOM = 0.153;
const NUMBER_LEFT = 0.135;

// A page on a computer. The design has all the room above the closed card. When
// the card is up, as far as its words need, the design moves to the middle of
// what is left, and shrinks if it must. It never covers the page number: a wide
// one stays below it, or gets small enough to lie beside it. Polaroids keep their
// size, and the card pushes them up ahead of it (floor), with the same room between.
const viewerSpreadBox = (geo, item, wordsH, numbered) => {
    const leafW = geo.w * 0.97;
    const leafH = geo.h * 0.95;
    const peek = Math.round(clamp(geo.w * 0.085, 40, 56));
    const cardH = Math.round(Math.min(leafH * 0.62, peek + wordsH + 34));
    const top = Math.round(geo.w * 0.065);
    const under = Math.round(geo.w * 0.04);
    const areaW = leafW * 0.84;
    const areaH = Math.round(leafH - peek - top - under);
    const left = leafH - cardH - top - under;
    if (item.type === 'pile') {
        const pile = pileSize(areaW, areaH);
        const floor = (leafH - cardH - top - (areaH - pile.h) / 2 - under) / pile.w;
        return { peek, cardH, top, areaW, areaH, up: 0, less: 0, floor };
    }
    const { w, h } = viewerGrownPrint(itemImages(item), areaW, areaH);
    const beside = leafW - 2 * geo.w * NUMBER_LEFT;
    const lower = numbered ? Math.max(0, geo.w * NUMBER_BOTTOM - top) : 0;
    let size = Math.min(1, left / h);
    let down = 0;
    if (lower && w * size > beside) {
        const below = Math.min(1, (left - lower) / h);
        size = Math.max(below, Math.min(size, beside / w));
        if (size === below) down = Math.max(0, lower - (left - h * size) / 2);
    }
    return {
        peek,
        cardH,
        top,
        areaW,
        areaH,
        up: (left - areaH) / 2 + down,
        less: 1 - size,
    };
};

// The version that is picked at first: the one in the cart, else the last one that
// was picked, else the one for this computer. A phone gets the one for Windows.
const OWN_COMPUTER = /Macintosh/.test(navigator.userAgent) && !navigator.maxTouchPoints
    ? 'Mac'
    : 'Windows';
const lastPicked = new Map();
const pickedAtFirst = (ids) => (
    ids.find(isInCart)
    || lastPicked.get(ids[0])
    || ids.find((id) => itemFor(id).kind === OWN_COMPUTER)
    || ids[0]
);

// Up to this width the foot has no room for the names beside "Windows version added".
// Keep in sync with FolderPages.css.
const FOOT_NARROW_PX = 342;

// Under the words of a design. On the right the graphic that puts it in the cart, on
// the left the names of its versions, if it has more than one. Nothing here turns or
// closes the page.
function ItemFoot({ item, footRef, tabIndex }) {
    const ownRef = useRef(null);
    const ref = footRef || ownRef;
    const cartRef = useRef(null);
    const [picked, setPicked] = useState(() => pickedAtFirst(item.cart));
    const { title, kind } = itemFor(picked);
    const versions = item.cart.length > 1 ? item.cart.map(itemFor) : [];
    const pick = (name) => {
        const { id } = versions.find((version) => version.kind === name);
        if (id === picked) return;
        // The other one leaves the cart, as with a press on the graphic. In a narrow
        // foot it leaves without words, or the names would make way for them.
        if (isInCart(picked)) {
            if (ref.current.offsetWidth > FOOT_NARROW_PX) cartRef.current.click();
            else removeFromCart(picked);
        }
        lastPicked.set(item.cart[0], id);
        setPicked(id);
    };
    const wordsNear = () => [
        ...ref.current.parentNode.querySelectorAll('.folder-viewer-desc-words'),
    ];
    return (
        <span className="folder-viewer-card-foot" ref={ref}>
            {versions.length ? (
                <PencilChoice
                    label={`${title} for`}
                    words={versions.map((version) => version.kind)}
                    picked={kind}
                    onPick={pick}
                    tabIndex={tabIndex}
                />
            ) : null}
            <CartButton
                id={picked}
                title={versions.length ? `${title} for ${kind}` : title}
                tabIndex={tabIndex}
                wordsNear={wordsNear}
                added={versions.length ? `${kind} version added` : undefined}
                buttonRef={cartRef}
            />
        </span>
    );
}

function ViewerText({ item, place, below = false }) {
    const copy = itemCopy(item);
    return (
        <span className={`folder-viewer-text${below ? ' is-below' : ''}${item.cart ? ' has-cart' : ''}`}>
            <span className="folder-viewer-title">{copy.title}</span>
            {copy.date ? <span className="folder-viewer-date">{copy.date}</span> : null}
            {copy.description ? (
                <span className="folder-viewer-desc">
                    <span className="folder-viewer-desc-words">{copy.description}</span>
                </span>
            ) : null}
            {item.cart ? (
                <ItemFoot item={item} />
            ) : (
                <span className="folder-viewer-item">{place}</span>
            )}
        </span>
    );
}

function ViewerFrame({ image, contentW, border, load, title, clip = false, moving = false }) {
    const [fullReady, setFullReady] = useState(false);
    useEffect(() => {
        setFullReady(false);
    }, [image.src, load]);
    const aspect = Math.max(0.2, aspectOf(image));
    const width = contentW + border * 2;
    const height = contentW / aspect + border * 2;
    const ready = fullReady && !moving;
    const print = (
        <span className="folder-viewer-print" style={{ '--b': `${border}px` }}>
            <img
                className="folder-viewer-image is-small"
                src={pageSrc(image.src)}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="sync"
            />
            {load ? (
                <img
                    className={`folder-viewer-image is-full${ready ? ' is-ready' : ''}`}
                    src={image.src}
                    alt={title}
                    draggable={false}
                    decoding="async"
                    onLoad={(event) => whenDrawable(event, () => setFullReady(true))}
                    onError={() => setFullReady(true)}
                />
            ) : null}
        </span>
    );
    if (!clip) {
        return (
            <span
                className="folder-viewer-print"
                style={{ width: `${width}px`, height: `${height}px`, '--b': `${border}px` }}
            >
                <img
                    className="folder-viewer-image is-small"
                    src={pageSrc(image.src)}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    decoding="sync"
                />
                {load ? (
                    <img
                        className={`folder-viewer-image is-full${ready ? ' is-ready' : ''}`}
                        src={image.src}
                        alt={title}
                        draggable={false}
                        decoding="async"
                        onLoad={(event) => whenDrawable(event, () => setFullReady(true))}
                        onError={() => setFullReady(true)}
                    />
                ) : null}
            </span>
        );
    }
    return (
        <ClipBox style={{ width: `${width}px`, height: `${height}px` }}>
            {print}
        </ClipBox>
    );
}

function ViewerSingle({ item, geo, load, top = false, frame = null, moving = false }) {
    const print = frame || viewerPrint(item, geo);
    const { title } = itemCopy(item);
    const [fullReady, setFullReady] = useState(false);
    useEffect(() => {
        setFullReady(false);
    }, [item?.src, load]);
    return (
        <span className={`folder-viewer-mount${top ? ' is-top' : ''}`}>
            <ClipBox style={{ width: `${print.w}px`, height: `${print.h}px` }}>
            <span
                className="folder-viewer-print"
                style={{ '--b': `${print.border}px` }}
            >
                {item.type === 'image' && item.src ? (
                    <>
                        <img
                            className="folder-viewer-image is-small"
                            src={pageSrc(item.src)}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            decoding="sync"
                        />
                        {load ? (
                            <img
                                className={`folder-viewer-image is-full${fullReady && !moving ? ' is-ready' : ''}`}
                                src={item.src}
                                alt={title}
                                draggable={false}
                                decoding="async"
                                onLoad={(event) => whenDrawable(event, () => setFullReady(true))}
                                onError={() => setFullReady(true)}
                            />
                        ) : null}
                    </>
                ) : null}
            </span>
            </ClipBox>
        </span>
    );
}

// box: the room for the picture, where that is not simply the whole page.
// moving: the folder is on its way up, and keeps the picture it left with.
// pile: what a pile of polaroids has to know besides.
function ViewerMount({ item, geo, load, top = false, box = null, thin = false, moving = false, closing = false, pile = null }) {
    const images = itemImages(item);
    const { title } = itemCopy(item);
    const areaW = box ? box.areaW : geo.w * 0.97 * 0.82;
    const areaH = box ? box.areaH : geo.h * 0.95 * 0.81;
    if (item.type === 'pile') {
        const { w, h } = pileSize(areaW, areaH);
        return (
            <span className={`folder-viewer-mount${top ? ' is-top' : ''}`}>
                <Pile
                    big
                    name={title}
                    prints={item.prints}
                    layout={item.layout}
                    style={{ width: `${w}px`, height: `${h}px` }}
                    load={load}
                    still={moving || closing}
                    closing={closing}
                    {...pile}
                />
            </span>
        );
    }
    const print = images.length ? (thin ? viewerThinPrint : viewerGrownPrint)(images, areaW, areaH) : null;
    if (images.length <= 1) {
        return <ViewerSingle item={item} geo={geo} load={load} top={top} frame={print} moving={moving} />;
    }
    const { border, gap } = print;
    const contentW = print.w - border * 2;
    return (
        <span className={`folder-viewer-mount is-stack${top ? ' is-top' : ''}`}>
            <span className="folder-viewer-stack" style={{ gap: `${gap}px` }}>
                {images.map((image, imageIndex) => (
                    <ViewerFrame
                        key={image.src}
                        image={image}
                        contentW={contentW}
                        border={border}
                        load={load}
                        title={imageIndex === 0 ? title : ''}
                        clip={imageIndex === 0}
                        moving={moving}
                    />
                ))}
            </span>
        </span>
    );
}

// onWords hears how tall the words are, and hidden is for a page under others.
function NotesCard({ item, open, hidden = false, onWords, onToggle, onPointerDown, onPointerMove, onPointerUp }) {
    const copy = itemCopy(item);
    const scrollRef = useRef(null);
    const footRef = useRef(null);
    const [more, setMore] = useState(false);
    const watch = `${open}|${copy.date}|${copy.description}`;

    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return undefined;
        const update = () => {
            setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 2);
        };
        update();
        el.addEventListener('scroll', update, { passive: true });
        const id = window.setTimeout(update, 480);
        return () => {
            el.removeEventListener('scroll', update);
            window.clearTimeout(id);
        };
    }, [watch]);

    useLayoutEffect(() => {
        if (!onWords) return undefined;
        const words = [...scrollRef.current.children];
        if (footRef.current) words.push(footRef.current);
        const measure = () => onWords(words.reduce((sum, node) => sum + node.offsetHeight, footRef.current ? 8 : 0));
        measure();
        const observer = new ResizeObserver(measure);
        words.forEach((node) => observer.observe(node));
        return () => observer.disconnect();
    }, [onWords]);

    return (
        <span className="folder-viewer-card">
            <button
                type="button"
                className="folder-viewer-card-head"
                aria-expanded={open}
                tabIndex={hidden ? -1 : undefined}
                onClick={(event) => {
                    event.stopPropagation();
                    onToggle();
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                <span className="folder-viewer-card-title">{copy.title}</span>
                <span className="folder-viewer-card-chev" aria-hidden="true">▲</span>
            </button>
            <span className={`folder-viewer-card-body${item.cart ? ' has-cart' : ''}`}>
                <span
                    className={`folder-viewer-card-scroll${more ? ' has-more' : ''}`}
                    ref={scrollRef}
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerUp={(event) => event.stopPropagation()}
                    onTouchStart={(event) => event.stopPropagation()}
                    onTouchEnd={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                >
                    {copy.date ? <span className="folder-viewer-card-date">{copy.date}</span> : null}
                    {copy.description ? (
                        <span className="folder-viewer-card-desc">{copy.description}</span>
                    ) : null}
                </span>
                {item.cart ? (
                    <ItemFoot item={item} footRef={footRef} tabIndex={open && !hidden ? undefined : -1} />
                ) : null}
            </span>
        </span>
    );
}

// The words of a small page inside the enlarged one: laid out at their small
// size, then scaled up with the page.
function SmallPage({ contents = false, stays = false, children }) {
    return (
        <span className={`folder-viewer-was${stays ? ' is-staying' : ''}`}>
            <span className={`folder-viewer-was-page${contents ? ' is-contents' : ''}`}>{children}</span>
        </span>
    );
}

// A page of the enlarged folder on a computer: a design, and under it the card
// that brings up its notes.
function SpreadPage({ item, index, geo, numbered, load, moving, closing, pile, shown, open, onToggle, children }) {
    const [wordsH, setWordsH] = useState(0);
    const box = viewerSpreadBox(geo, item, wordsH, numbered);
    return (
        <span
            className={`folder-viewer-phone${shown ? ' is-current' : ''}`}
            data-item={index}
            style={{
                '--lift': open ? 1 : 0,
                '--peek': `${box.peek}px`,
                '--card-h': `${box.cardH}px`,
                '--photo-top': `${box.top}px`,
                '--photo-h': `${box.areaH}px`,
                '--photo-up': `${box.up}px`,
                '--photo-less': box.less,
            }}
        >
            {children}
            <span className="folder-viewer-phone-photo">
                <ViewerMount
                    item={item}
                    geo={geo}
                    load={load}
                    box={box}
                    moving={moving}
                    closing={closing}
                    pile={{ ...pile, floor: open ? box.floor : undefined }}
                />
            </span>
            <NotesCard
                item={item}
                open={open}
                hidden={!shown}
                onWords={setWordsH}
                onToggle={onToggle}
            />
        </span>
    );
}

// phone: a tap on the enlarged folder closes it, back into the open folder.
// The small folder and the enlarged one are one thing that changes size: it
// starts looking exactly like the small one, and on a phone ends like that too.
// goTo: the design to turn to once it is up, picked in the small index.
function FolderViewer({ stack, stackIndex, startIndex, goTo: picked, from, wasOpen, phone, reduced, getRestRect, getSmallPhoto, showInFolder, handOver, shutFolder, onBack, onClosed }) {
    const count = stack.items.length;
    const indexed = isIndexed(stack);
    const paged = isNumbered(stack);
    const [small, setSmall] = useState(from);
    const number = fileNumber(stackIndex);
    const [geo, setGeo] = useState(() => viewerGeometry(viewerWidth(), window.innerHeight));
    // One page of the folder fills an upright phone, and a computer shows both
    // (spread), with the same designs left and right as in the small folder. A
    // phone turned sideways has the notes on the left, the design on the right.
    const paired = geo.single || !phone;
    const spread = paired && !geo.single;
    const sides = paired ? sidesOf(stack.items) : [];
    const leafCount = paired ? sides.length / 2 : count;
    const [geoReady, setGeoReady] = useState(false);
    const [index, setIndex] = useState(startIndex);
    const [phase, setPhase] = useState('opening');
    const [on, setOn] = useState(false);
    const [loaded, setLoaded] = useState(() => new Set(viewerWindow(startIndex, count, spread)));
    // On a computer: whether the card on the left and on the right page is up.
    const [cardsUp, setCardsUp] = useState([false, false]);
    const rootRef = useRef(null);
    const fileRef = useRef(null);
    const coverRef = useRef(null);
    const leafRefs = useRef([]);
    const indexRef = useRef(startIndex);
    const phaseRef = useRef('opening');
    const geoRef = useRef(geo);
    const timersRef = useRef([]);
    const leafTimersRef = useRef(new Map());
    const swipeRef = useRef(null);
    // Lets down the polaroid that a tap brought up, while there is one.
    const pickedRef = useRef(null);
    const notesDragRef = useRef(null);
    const ignoreNotesClickRef = useRef(false);
    const [notesLift, setNotesLift] = useState(0);
    const [notesDragging, setNotesDragging] = useState(false);
    const notesLiftRef = useRef(0);
    // How tall the words of each design are on an upright phone.
    const [phoneWords, setPhoneWords] = useState({});
    const phoneWordsRef = useRef(phoneWords);
    const hearersRef = useRef({});
    phoneWordsRef.current = phoneWords;
    const pairedRef = useRef(paired);
    geoRef.current = geo;
    pairedRef.current = paired;
    notesLiftRef.current = notesLift;

    // An upright phone has room for the notes or for a polaroid that is picked.
    const setNotes = (value) => {
        const next = Math.min(1, Math.max(0, value));
        if (next > 0) pickedRef.current?.();
        notesLiftRef.current = next;
        setNotesLift(next);
    };

    const leaves = () => leafRefs.current.slice(0, leafCount).filter(Boolean);
    const turnedFor = (itemIndex) => (pairedRef.current ? spreadOf(itemIndex) : itemIndex);

    const later = (ms, fn) => {
        const id = window.setTimeout(() => {
            timersRef.current = timersRef.current.filter((timer) => timer !== id);
            fn();
        }, ms);
        timersRef.current.push(id);
    };

    const leafLater = (leafIndex, ms, fn) => {
        const map = leafTimersRef.current;
        window.clearTimeout(map.get(leafIndex));
        map.set(leafIndex, window.setTimeout(() => {
            map.delete(leafIndex);
            fn();
        }, ms));
    };

    const clearLeafTimers = () => {
        leafTimersRef.current.forEach((timer) => window.clearTimeout(timer));
        leafTimersRef.current.clear();
    };

    const clearAll = () => {
        timersRef.current.forEach((timer) => window.clearTimeout(timer));
        timersRef.current = [];
        clearLeafTimers();
    };

    // Pages with a card on them lie flat unless one is turning. An iPhone or an
    // iPad can't be relied on to scroll or tap on a page turned over in 3D.
    const layFlat = () => {
        const bare = isBare(stack, !geoRef.current.single);
        fileRef.current?.classList.toggle('is-flat', pairedRef.current && !bare);
    };

    const standUp = () => {
        const file = fileRef.current;
        if (!file?.classList.contains('is-flat')) return;
        file.classList.add('is-lifting');
        file.classList.remove('is-flat');
        void file.offsetWidth;
        file.classList.remove('is-lifting');
    };

    const liftToTurn = () => {
        if (!pairedRef.current) return;
        leafLater('flat', FILE_TURN_MS + 40, layFlat);
        standUp();
    };

    const enterPhase = (next) => {
        phaseRef.current = next;
        setPhase(next);
    };

    // The small page has its picture in a slightly different place. While the
    // enlarged folder lies right over the small one (stage), these moves put
    // each picture on show right over its small self.
    // turning: pages are in the air, and more than two pictures can be seen.
    const photoMoves = (stage, turning = false) => {
        const { w, h } = geoRef.current;
        const file = fileRef.current;
        const paper = file.querySelector('.design-file-pages');
        const k = indexRef.current;
        const first = spreadOf(k) * 2;
        const sx = w / stage.width;
        const sy = h / stage.height;
        const inPairs = pairedRef.current;
        const onShow = inPairs ? [first, first + 1] : [k];
        return (turning ? stack.items.map((_, i) => i) : onShow).map((i) => {
            const page = inPairs
                ? file.querySelector(`.folder-viewer-phone[data-item="${i}"]`)
                : leaves()[i];
            const photo = page?.querySelector('.folder-viewer-stack, .design-file-clip-box, .design-pile');
            const was = getSmallPhoto(i);
            if (!photo?.offsetWidth || !(was?.width > 0)) return null;
            // Where it lies, counted from the fold.
            let left = inPairs && isLeftPage(i, count) ? -paper.offsetWidth : 0;
            let top = paper.offsetTop;
            let node = photo;
            while (node && !node.matches('.folder-viewer-face, .design-file-sheet')) {
                left += node.offsetLeft;
                top += node.offsetTop;
                node = node.offsetParent;
            }
            // A page that faces away is on the other side of the fold.
            const by = spreadOf(i) - spreadOf(k);
            const facesAway = inPairs && (isLeftPage(i, count) ? by > 0 : by < 0);
            const wasLeft = facesAway ? 2 * stage.left - was.left - was.width : was.left;
            const x = (wasLeft - stage.left) * sx - left;
            const y = (was.top - stage.top) * sy - top;
            const scale = [(was.width * sx) / photo.offsetWidth, (was.height * sy) / photo.offsetHeight];
            return { photo, move: `translate(${x}px, ${y}px) scale(${scale.join(', ')})` };
        }).filter(Boolean);
    };

    const setPhoto = (photo, transition, transform) => {
        photo.style.transition = transition;
        photo.style.transformOrigin = '0 0';
        photo.style.transform = transform;
    };

    // On a computer the folder may have been clicked while it opened or turned
    // a page: that goes on here, at the same place. Returns how long it takes.
    const goOn = ({ cover, pages, shadows }, grown) => {
        const depth = `perspective(${FILE_DEPTH * grown}px)`;
        const play = (node, move, pseudoElement) => {
            if (!move) return 0;
            const { frames, timing, time } = move;
            const copy = node.animate(
                frames.map((frame) => (frame.transform ? {
                    ...frame,
                    transform: frame.transform.replace(/perspective\([^)]*\)/, depth),
                } : frame)),
                pseudoElement ? { ...timing, pseudoElement } : timing
            );
            copy.currentTime = time;
            return timing.delay + timing.duration - time;
        };
        const stage = fileRef.current.querySelector('.design-file-stage');
        const rests = [
            play(coverRef.current, cover),
            ...shadows.map(([part, move]) => play(stage, move, part)),
        ];
        // Under the pages in the air another one shows on either side.
        const k = turnedFor(indexRef.current);
        const inAir = pages.flatMap((move, i) => (move ? [i] : []));
        const lowest = Math.min(k, ...inAir) - 1;
        const highest = Math.max(k - 1, ...inAir) + 1;
        leaves().forEach((leaf, i) => {
            if (inAir.length && i >= lowest && i <= highest) leaf.style.display = '';
            const rest = play(leaf, pages[i]);
            if (!rest) return;
            rests.push(rest);
            // It is above the others until it lies down, on either side.
            leaf.style.zIndex = String(200 + i);
            if (leaf.classList.contains('is-turned')) return;
            leafLater(i, rest, () => {
                leaf.style.zIndex = String(100 - i);
            });
        });
        return Math.max(...rests);
    };

    // Measure the real tab and commit size/position before the open flight starts.
    useLayoutEffect(() => {
        const file = fileRef.current;
        if (!file) return undefined;
        const nextGeo = computeViewerGeo(file);
        setGeo(nextGeo);
        geoRef.current = nextGeo;
        setGeoReady(true);
        return undefined;
    }, []);

    useLayoutEffect(() => {
        if (!geoReady) return undefined;
        const file = fileRef.current;
        const cover = coverRef.current;
        if (!file || !cover) return undefined;
        applyViewerGeo(file, geoRef.current);
        const list = leaves();
        const k = turnedFor(startIndex);
        const startOpen = wasOpen || reduced;
        const live = !phone && wasOpen && !reduced ? handOver() : null;
        const start = live ? live.stage : from;
        file.classList.add('no-anim');
        if (phone || reduced) layFlat();
        list.forEach((leaf, i) => {
            const turned = startOpen && i < k;
            leaf.classList.toggle('is-turned', turned);
            leaf.style.zIndex = String(turned ? 200 + i : 100 - i);
        });
        if (startOpen) {
            file.classList.add('is-open');
            cover.classList.add('is-low');
        }
        rootRef.current?.focus({ preventScroll: true });
        if (reduced) {
            void file.offsetWidth;
            file.classList.remove('no-anim');
            file.style.transition = 'none';
            file.style.transform = 'none';
            setOn(true);
            later(VIEWER_FADE_MS, () => {
                enterPhase('open');
                if (picked != null) goTo(picked);
            });
            return clearAll;
        }
        const wrap = file.getBoundingClientRect();
        const box = file.querySelector('.design-file-stage').getBoundingClientRect();
        const flight = `transform ${FILE_OPEN_MS}ms var(--file-ease)`;
        let moves = [];
        let turning = 0;
        if (start && start.width > 0 && box.width > 0) {
            const s = start.width / box.width;
            const tall = start.height / box.height;
            const x = start.left - wrap.left - s * (box.left - wrap.left);
            const y = start.top - wrap.top - tall * (box.top - wrap.top);
            file.style.transition = 'none';
            file.style.transformOrigin = '0 0';
            file.style.transform = `translate(${x}px, ${y}px) scale(${s}, ${tall})`;
            if (live) turning = goOn(live, 1 / s);
            if (wasOpen) moves = photoMoves((live && getRestRect()) || from, turning > 0);
            moves.forEach(({ photo, move }) => setPhoto(photo, 'none', move));
        }
        void file.offsetWidth;
        file.classList.remove('no-anim');
        file.style.transition = flight;
        file.style.transformOrigin = '0 0';
        file.style.transform = 'none';
        moves.forEach(({ photo }) => setPhoto(photo, flight, 'none'));
        setOn(true);
        if (!startOpen) {
            file.classList.add('is-open');
            list.forEach((leaf, i) => {
                if (i < k) leaf.classList.add('is-with-cover', 'is-turned');
            });
            later(FILE_OPEN_MS * 0.55, () => {
                cover.classList.add('is-low');
                list.forEach((leaf, i) => {
                    if (i < k) leaf.style.zIndex = String(200 + i);
                });
            });
        }
        later(Math.max(FILE_OPEN_MS, turning) + 30, () => {
            list.forEach((leaf) => leaf.classList.remove('is-with-cover'));
            layFlat();
            file.style.transition = 'none';
            file.style.transform = 'none';
            moves.forEach(({ photo }) => setPhoto(photo, 'none', ''));
            void file.offsetWidth;
            file.style.transition = '';
            moves.forEach(({ photo }) => setPhoto(photo, '', ''));
            enterPhase('open');
            if (picked != null) goTo(picked);
        });
        return clearAll;
    }, [geoReady]);

    useEffect(() => {
        setLoaded((prev) => {
            const want = viewerWindow(index, count, spread);
            if (want.every((i) => prev.has(i))) return prev;
            const next = new Set(prev);
            want.forEach((i) => next.add(i));
            return next;
        });
    }, [index, count, spread]);

    useEffect(() => {
        if (phase !== 'open') return undefined;
        const onResize = () => {
            const file = fileRef.current;
            if (!file) {
                setGeo(viewerGeometry(viewerWidth(), window.innerHeight));
                return;
            }
            const nextGeo = computeViewerGeo(file);
            setGeo(nextGeo);
            geoRef.current = nextGeo;
            setSmall((prev) => getRestRect() || prev);
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, [phase]);

    // Held sideways a phone has no page for the index, so every design is one
    // place further to the front.
    const indexedRef = useRef(indexed);
    useLayoutEffect(() => {
        if (indexedRef.current === indexed) return;
        indexedRef.current = indexed;
        const next = clamp(indexRef.current + (indexed ? 1 : -1), 0, count - 1);
        indexRef.current = next;
        setIndex(next);
    }, [indexed, count]);

    // Turning the phone changes how many leaves there are: put them straight
    // to where this design is.
    const pagesRef = useRef('');
    useLayoutEffect(() => {
        const file = fileRef.current;
        const pages = `${geo.single} ${paired}`;
        const before = pagesRef.current;
        pagesRef.current = pages;
        if (!file || !before || before === pages) return;
        clearLeafTimers();
        const turned = turnedFor(indexRef.current);
        file.classList.add('no-anim');
        layFlat();
        leaves().forEach((leaf, i) => {
            leaf.classList.remove('is-turning', 'is-hiding');
            leaf.classList.toggle('is-turned', i < turned);
            leaf.style.zIndex = String(i < turned ? 200 + i : 100 - i);
        });
        void file.offsetWidth;
        file.classList.remove('no-anim');
    }, [geo.single, paired]);

    const turnForward = (i) => {
        const leaf = leaves()[i];
        if (!leaf) return;
        if (reduced && pairedRef.current) {
            leaf.style.zIndex = String(200 + i);
            leaf.classList.add('is-turned');
            return;
        }
        if (reduced) {
            leaf.classList.add('is-hiding');
            leafLater(i, VIEWER_FADE_MS, () => {
                leaf.style.zIndex = String(200 + i);
                leaf.classList.add('is-turned');
                leaf.classList.remove('is-hiding');
            });
            return;
        }
        liftToTurn();
        leaf.style.zIndex = String(200 + i);
        leaf.classList.add('is-turned', 'is-turning');
        leafLater(i, FILE_TURN_MS * 0.6, () => leaf.classList.remove('is-turning'));
    };

    const turnBack = (i) => {
        const leaf = leaves()[i];
        if (!leaf) return;
        if (reduced && pairedRef.current) {
            leaf.style.zIndex = String(100 - i);
            leaf.classList.remove('is-turned');
            return;
        }
        if (reduced) {
            leaf.classList.add('is-hiding');
            leafLater(i, VIEWER_FADE_MS, () => {
                leaf.classList.remove('is-turned', 'is-hiding');
                leafLater(i, VIEWER_FADE_MS, () => {
                    leaf.style.zIndex = String(100 - i);
                });
            });
            return;
        }
        liftToTurn();
        leaf.classList.remove('is-turned', 'is-turning');
        leafLater(i, FILE_TURN_MS, () => {
            leaf.style.zIndex = String(100 - i);
        });
    };

    // From a left page to the right one beside it no leaf turns: the folder
    // only slides over. From the index it can be several, one after another.
    const goTo = (next) => {
        if (phaseRef.current !== 'open' || next < 0 || next >= count) return;
        const turned = turnedFor(indexRef.current);
        const turnedNext = turnedFor(next);
        const turn = turnedNext > turned ? turnForward : turnBack;
        const leavesToTurn = Math.abs(turnedNext - turned);
        for (let k = 0; k < leavesToTurn; k += 1) {
            const leaf = turnedNext > turned ? turned + k : turned - 1 - k;
            if (k) later(k * FILE_BACK_GAP_MS, () => turn(leaf));
            else turn(leaf);
        }
        indexRef.current = next;
        setIndex(next);
    };

    // On a computer two designs are on show, and the next two come after them.
    const step = (by) => {
        const k = indexRef.current;
        goTo(spread ? (spreadOf(k) + by) * 2 : k + by);
    };
    const goNext = () => step(1);
    const goBack = () => step(-1);

    const close = () => {
        if (phaseRef.current !== 'open') return;
        // Capture at close start so mouse movement during the flight cannot
        // change whether focus returns to the folder.
        const restoreFocus = getInputMode() === 'keyboard';
        enterPhase('closing');
        clearAll();
        const file = fileRef.current;
        const cover = coverRef.current;
        // On a phone the folder underneath is still open. It goes to this
        // design, and the enlarged folder shrinks back until it is that one.
        if (phone) {
            showInFolder(indexRef.current);
            onBack(reduced);
        } else {
            shutFolder();
        }
        if (reduced || !file || !cover) {
            setOn(false);
            later(VIEWER_FADE_MS, () => onClosed(restoreFocus));
            return;
        }
        const rest = getRestRect();
        const wrap = file.getBoundingClientRect();
        if (phone) {
            if (rest && rest.width > 0) {
                const { single, w, h, tabH } = geoRef.current;
                const left = isLeftPage(indexRef.current, count);
                const spine = single ? (left ? w : 0) : w / 2;
                const flight = `transform ${FILE_OPEN_MS}ms var(--file-ease)`;
                const s = rest.width / w;
                const tall = rest.height / h;
                const x = rest.left - wrap.left - s * spine;
                const y = rest.top - wrap.top - tall * tabH;
                file.style.transition = flight;
                file.style.transformOrigin = '0 0';
                file.style.transform = `translate(${x}px, ${y}px) scale(${s}, ${tall})`;
                photoMoves(rest).forEach(({ photo, move }) => setPhoto(photo, flight, move));
            }
            setOn(false);
            later(FILE_OPEN_MS + 20, () => onClosed(restoreFocus));
            return;
        }
        const box = file.querySelector('.design-file-stage').getBoundingClientRect();
        // The open stage is shifted right by half a page; closing removes that
        // shift, so the flight target must aim at the unshifted stage.
        const stageShift = box.width * 0.5;
        standUp();
        file.classList.add('is-closing');
        leaves().forEach((leaf) => {
            if (!leaf.classList.contains('is-turned')) return;
            leaf.classList.add('is-with-cover');
            leaf.classList.remove('is-turned', 'is-turning', 'is-hiding');
        });
        later(FILE_OPEN_MS * 0.45, () => cover.classList.remove('is-low'));
        file.classList.remove('is-open');
        if (rest && rest.width > 0 && box.width > 0) {
            const s = rest.width / box.width;
            const tall = rest.height / box.height;
            const localX = box.left - wrap.left - stageShift;
            const localY = box.top - wrap.top;
            const x = rest.left - wrap.left - s * localX;
            const y = rest.top - wrap.top - tall * localY;
            file.style.transition = `transform ${FILE_OPEN_MS}ms var(--file-ease)`;
            file.style.transformOrigin = '0 0';
            file.style.transform = `translate(${x}px, ${y}px) scale(${s}, ${tall})`;
        }
        setOn(false);
        later(FILE_OPEN_MS + 20, () => onClosed(restoreFocus));
    };

    // With a polaroid up, the first thing to go back is that.
    const stepBack = () => {
        if (pickedRef.current) pickedRef.current();
        else close();
    };

    const actionsRef = useRef(null);
    actionsRef.current = { goNext, goBack, stepBack };

    useEffect(() => {
        const onKeyDown = (event) => {
            const actions = actionsRef.current;
            if (event.key === 'Escape') {
                event.preventDefault();
                actions.stepBack();
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                actions.goNext();
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                actions.goBack();
            } else if (event.key === 'Tab') {
                const root = rootRef.current;
                const focusable = root ? [...root.querySelectorAll('button:not([disabled], [tabindex="-1"]), a[href]:not([tabindex="-1"])')] : [];
                if (!focusable.length) {
                    event.preventDefault();
                    return;
                }
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                const active = document.activeElement;
                if (event.shiftKey && (active === first || !root.contains(active) || active === root)) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && (active === last || !root.contains(active))) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);

    // One that starts on the card is no swipe, and must not end an earlier one. A
    // mouse on a computer turns the pages with the arrows only.
    const beginSwipe = (target, x, y, byMouse = false) => {
        const isNone = (byMouse && !phone) || target.closest('.folder-viewer-card');
        swipeRef.current = isNone ? null : { x, y, swiped: false };
    };

    const endSwipe = (x, y) => {
        const start = swipeRef.current;
        // A finger reports its lift twice, as a pointer and as a touch.
        if (!start || start.swiped) return;
        const dx = x - start.x;
        const dy = y - start.y;
        if (Math.abs(dx) > VIEWER_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
            start.swiped = true;
            window.setTimeout(() => {
                if (swipeRef.current === start) swipeRef.current = null;
            }, 400);
            if (dx < 0) goNext();
            else goBack();
        }
    };

    const onPointerDown = (event) => {
        beginSwipe(event.target, event.clientX, event.clientY, event.pointerType === 'mouse');
    };

    const onPointerUp = (event) => {
        endSwipe(event.clientX, event.clientY);
    };

    const onTouchStart = (event) => {
        const touch = event.changedTouches[0];
        if (touch) beginSwipe(event.target, touch.clientX, touch.clientY);
    };

    const onTouchEnd = (event) => {
        const touch = event.changedTouches[0];
        if (touch) endSwipe(touch.clientX, touch.clientY);
    };

    const onBookClick = (event) => {
        event.stopPropagation();
        const start = swipeRef.current;
        if (start?.swiped) {
            swipeRef.current = null;
            return;
        }
        // The notes card is for reading, and a drag is not a tap.
        if (event.target.closest('.folder-viewer-card')) return;
        // On a phone a tap on the paper goes back. On a computer it only lets down
        // the polaroid that a finger brought up.
        if (!phone && !pickedRef.current) return;
        const dragged = start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10;
        if (!dragged) stepBack();
    };

    const onNotesPointerDown = (event) => {
        event.stopPropagation();
        if (phaseRef.current !== 'open') return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        notesDragRef.current = {
            id: event.pointerId,
            y: event.clientY,
            base: notesLiftRef.current,
            moved: false,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    const onNotesPointerMove = (event) => {
        const drag = notesDragRef.current;
        if (!drag || event.pointerId !== drag.id) return;
        event.stopPropagation();
        const dy = event.clientY - drag.y;
        if (!drag.moved) {
            if (Math.abs(dy) < 8) return;
            drag.moved = true;
            ignoreNotesClickRef.current = true;
            setNotesDragging(true);
        }
        const metrics = viewerPhoneBox(geoRef.current, 0, phoneWordsRef.current[indexRef.current]);
        const range = Math.max(1, metrics.cardH - metrics.peek);
        setNotes(drag.base - dy / range);
    };

    const onNotesPointerUp = (event) => {
        const drag = notesDragRef.current;
        if (!drag || event.pointerId !== drag.id) return;
        event.stopPropagation();
        notesDragRef.current = null;
        if (!drag.moved) return;
        window.setTimeout(() => {
            ignoreNotesClickRef.current = false;
        }, 400);
        const lift = notesLiftRef.current;
        const open = drag.base > 0.5 ? lift > 0.7 : lift > 0.3;
        setNotesDragging(false);
        setNotes(open ? 1 : 0);
    };

    const onNotesToggle = () => {
        if (ignoreNotesClickRef.current) {
            ignoreNotesClickRef.current = false;
            return;
        }
        if (phaseRef.current !== 'open') return;
        setNotes(notesLiftRef.current > 0.5 ? 0 : 1);
    };

    const onCardToggle = (which) => () => {
        if (phaseRef.current !== 'open') return;
        setCardsUp((prev) => prev.map((up, i) => (i === which ? !up : up)));
    };

    const putCardAway = (which) => setCardsUp((prev) => prev.map((up, i) => up && i !== which));

    // The designs on show, and what a screen reader says about them.
    const firstShown = spread ? spreadOf(index) * 2 : index;
    const lastShown = spread ? Math.min(firstShown + 1, count - 1) : index;
    const shownNames = [...new Set([firstShown, lastShown].map((i) => itemCopy(stack.items[i]).title))].join(' and ');
    const shownItems = firstShown === lastShown
        ? `${paged ? 'page' : 'item'} ${pageNo(stack, firstShown)}`
        : `${paged ? 'pages' : 'items'} ${pageNo(stack, firstShown)} and ${pageNo(stack, lastShown)}`;
    const phoneNavTop = Math.round(Math.min(
        geo.stageTop + geo.h + 24,
        geo.vh - VIEWER_ARROW - 12
    ));
    const arrowTop = geo.stageTop + geo.h / 2 - VIEWER_ARROW / 2;
    const leftArrow = Math.max(8, geo.vw / 2 - geo.w - VIEWER_ARROW_GAP - VIEWER_ARROW);
    const rightArrow = Math.min(geo.vw - VIEWER_ARROW - 8, geo.vw / 2 + geo.w + VIEWER_ARROW_GAP);

    // How much bigger than the small folder this is.
    const grow = small?.width > 0 ? [geo.w / small.width, geo.h / small.height] : null;
    const flying = !reduced && phase === 'opening';
    // Drawing every page at once made it stumble on its way up. Until it lies
    // still only the pages that can be seen are there.
    const waits = (leaf) => {
        const right = turnedFor(index);
        return flying && leaf !== right && leaf !== right - 1 && (wasOpen || leaf > 0);
    };
    // The words of the small page fade out as the folder leaves its place, and
    // back in as it returns there. On a computer it returns closed.
    const between = Boolean(grow) && !reduced && (phone ? phase !== 'open' : flying);
    const renderWords = (side) => (between ? (
        <SmallPage>
            <span />
            <PageWords item={stack.items[side]} place={placeOf(stack, side)} />
        </SmallPage>
    ) : null);

    const renderNumber = (side) => (paged ? (
        <PageNumber
            page={pageNo(stack, side)}
            onBack={indexed ? () => goTo(0) : null}
            hidden={phase !== 'open' || side < firstShown || side > lastShown}
        />
    ) : null);

    const renderIndex = () => (
        <IndexPage rows={indexRows(stack)} onPick={goTo} still={phase !== 'open'} />
    );

    const pileOn = (side) => ({
        tap: phone,
        away: side < firstShown || side > lastShown,
        picked: pickedRef,
    });

    // One page of the folder on a computer. A design without another beside it
    // has its notes there, on the page that has the contents list in the small
    // folder, and needs no card.
    const renderSpreadSide = (side) => {
        const last = count - 1;
        if (side === CONTENTS_PAGE) {
            return (
                <span className="folder-viewer-notes">
                    <ViewerText item={stack.items[last]} place={placeOf(stack, last)} />
                    {between ? (
                        <SmallPage contents>
                            {indexed ? <PageNotes item={stack.items[last]} /> : <PageContents items={stack.items} />}
                        </SmallPage>
                    ) : null}
                </span>
            );
        }
        const item = stack.items[side];
        if (item.type === 'index') return renderIndex();
        const shown = side >= firstShown && side <= lastShown;
        const words = renderWords(side);
        if (side === last && count % 2) {
            return (
                <span className="folder-viewer-phone" data-item={side}>
                    {renderNumber(side)}
                    {words}
                    <span className="folder-viewer-phone-photo">
                        <ViewerMount
                            item={item}
                            geo={geo}
                            load={loaded.has(side)}
                            thin={isBare(stack, spread)}
                            moving={flying}
                            closing={phase === 'closing'}
                            pile={pileOn(side)}
                        />
                    </span>
                </span>
            );
        }
        const which = side % 2;
        return (
            <SpreadPage
                item={item}
                index={side}
                geo={geo}
                numbered={paged}
                load={loaded.has(side)}
                moving={flying}
                closing={phase === 'closing'}
                pile={{ ...pileOn(side), onPicked: () => putCardAway(which) }}
                shown={shown}
                open={cardsUp[which]}
                onToggle={onCardToggle(which)}
            >
                {renderNumber(side)}
                {words}
            </SpreadPage>
        );
    };

    // The same function for a page every time, or its card would measure again.
    const hearWords = (side) => {
        hearersRef.current[side] ??= (tall) => {
            setPhoneWords((prev) => (prev[side] === tall ? prev : { ...prev, [side]: tall }));
        };
        return hearersRef.current[side];
    };

    // One page of the folder, where both hold a design.
    const renderSide = (side) => {
        if (side == null) return null;
        if (spread) return renderSpreadSide(side);
        if (side === CONTENTS_PAGE) {
            return (
                <SmallPage contents stays>
                    {indexed ? <PageNotes item={stack.items[count - 1]} /> : <PageContents items={stack.items} />}
                </SmallPage>
            );
        }
        const item = stack.items[side];
        if (item.type === 'index') return renderIndex();
        const wordsH = phoneWords[side];
        const flat = paged && item.type !== 'pile';
        const below = flat && isUnderNumber(itemImages(item), geo, 0, wordsH);
        const belowUp = flat && isUnderNumber(itemImages(item), geo, 1, wordsH);
        const box = viewerPhoneBox(geo, item.type === 'pile' ? 0 : notesLift, wordsH, { below, belowUp });
        // The card pushes the polaroids up as far as it comes. As the folder closes
        // it goes away, and they are back in their places when it lies there small.
        const pile = pileOn(side);
        if (item.type === 'pile' && notesLift > 0 && phase !== 'closing') {
            pile.floor = viewerPhoneBox(geo, notesLift, wordsH).areaH / pileSize(box.areaW, box.areaH).w;
        }
        pile.onPicked = () => setNotes(0);
        return (
            <span
                className={`folder-viewer-phone${side === index ? ' is-current' : ''}`}
                data-item={side}
                style={{ '--card-h': `${box.cardH}px` }}
            >
                {renderNumber(side)}
                {spreadOf(side) === spreadOf(index) ? renderWords(side) : null}
                <span
                    className={[
                        'folder-viewer-phone-photo',
                        below ? 'is-below-number' : '',
                        belowUp ? 'stays-below' : '',
                    ].filter(Boolean).join(' ')}
                >
                    <ViewerMount item={item} geo={geo} load={loaded.has(side)} box={box} moving={flying} closing={phase === 'closing'} pile={pile} />
                </span>
                <NotesCard
                    item={item}
                    open={notesLift > 0.5}
                    onWords={hearWords(side)}
                    onToggle={onNotesToggle}
                    onPointerDown={onNotesPointerDown}
                    onPointerMove={onNotesPointerMove}
                    onPointerUp={onNotesPointerUp}
                />
            </span>
        );
    };

    const renderLeaf = (leaf) => {
        if (paired) {
            return {
                front: renderSide(sides[leaf * 2 + 1]),
                back: renderSide(sides[leaf * 2 + 2]),
            };
        }
        const next = stack.items[leaf + 1];
        return {
            front: (
                <>
                    {renderNumber(leaf)}
                    <ViewerMount item={stack.items[leaf]} geo={geo} load={loaded.has(leaf)} moving={flying} closing={phase === 'closing'} pile={pileOn(leaf)} />
                    {leaf === index ? renderWords(leaf) : null}
                </>
            ),
            back: next ? <ViewerText item={next} place={placeOf(stack, leaf + 1)} /> : null,
        };
    };

    const renderCoverInside = () => {
        if (!paired) {
            return (
                <span className="design-file-sheet is-text">
                    <ViewerText item={stack.items[0]} place={placeOf(stack, 0)} />
                    {between && index === 0 ? (
                        <SmallPage contents>
                            {stack.index ? <IndexPage rows={indexRows(stack)} still /> : <PageContents items={stack.items} />}
                        </SmallPage>
                    ) : null}
                </span>
            );
        }
        return <span className="design-file-sheet">{renderSide(sides[0])}</span>;
    };

    return (
        <div
            className={[
                'folder-viewer',
                on ? 'is-on' : '',
                phase === 'open' ? 'is-ready' : '',
                phase === 'closing' ? 'is-closing' : '',
                phone ? 'is-phone' : '',
                geo.single ? 'is-single' : '',
                spread ? 'is-spread' : '',
                isBare(stack, spread) ? 'is-bare' : '',
                geo.single && isLeftPage(index, count) ? 'is-left' : '',
                geo.single && notesDragging ? 'is-notes-dragging' : '',
                flying ? 'is-from-page' : '',
                reduced ? 'is-reduced' : '',
            ].filter(Boolean).join(' ')}
            role="dialog"
            aria-modal="true"
            aria-label={`${stack.title}, file ${number}`}
            tabIndex={-1}
            ref={rootRef}
            style={geo.single ? {
                '--lift': String(notesLift),
                '--peek': `${Math.round(geo.vw * 0.125)}px`,
            } : undefined}
        >
            <div className="folder-viewer-backdrop" onClick={stepBack} />
            <span
                className="design-file folder-viewer-file"
                ref={fileRef}
                style={{
                    left: `${geo.fileLeft}px`,
                    top: `${geo.fileTop}px`,
                    paddingTop: `${geo.tabH}px`,
                    '--w': `${geo.w}px`,
                    '--h': `${geo.h}px`,
                    ...(grow ? {
                        '--grow': grow[0],
                        '--grow-tall': grow[1],
                        '--edge': `${Math.round(small.edge * grow[0])}px`,
                        '--small-w': `${small.width}px`,
                        '--small-h': `${small.height}px`,
                        '--small-edge': `${small.edge}px`,
                    } : null),
                }}
                onClick={onBookClick}
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
            >
                <span className="design-file-stage">
                    <span className="design-file-back">
                        <span className="design-file-tab">
                            <span className="design-file-tab-label">FILE {number}</span>
                        </span>
                    </span>
                    <span className="design-file-pages">
                        {Array.from({ length: leafCount }, (_, leaf) => {
                            const { front, back } = renderLeaf(leaf);
                            return (
                                <span
                                    key={leaf}
                                    className="folder-viewer-leaf"
                                    style={waits(leaf) ? { display: 'none' } : undefined}
                                    ref={(node) => {
                                        leafRefs.current[leaf] = node;
                                    }}
                                >
                                    <span className="folder-viewer-face is-front">{front}</span>
                                    <span className="folder-viewer-face is-back">{back}</span>
                                </span>
                            );
                        })}
                    </span>
                    <span className="design-file-cover" ref={coverRef}>
                        <span className="design-file-face is-front">
                            <span className="design-file-typed">
                                <span>Design Work</span>
                                <span>File No. {number}</span>
                                <span>Contents: {designCount(stack)} {designCount(stack) === 1 ? 'item' : 'items'}</span>
                            </span>
                            {/* On a phone the cover stays open. Elsewhere it is next seen when the
                                folder closes, so the stamp can wait until this lies still. */}
                            {phone ? null : (
                                <BakedStamp
                                    text={stack.title}
                                    moving={phase === 'closing' || (flying && wasOpen)}
                                    holdUntilBaked
                                    small={grow && { width: small.width, grow: grow[0] }}
                                />
                            )}
                        </span>
                        <span className="design-file-face is-inside">{renderCoverInside()}</span>
                    </span>
                </span>
            </span>
            {geo.single ? (
                <div className="folder-viewer-nav" style={{ top: `${phoneNavTop}px` }}>
                    <button
                        type="button"
                        className="folder-viewer-arrow is-back"
                        aria-label="Previous piece"
                        disabled={index <= 0}
                        onClick={goBack}
                    >
                        ‹
                    </button>
                    <span className="folder-viewer-count">{`${index + 1} / ${count}`}</span>
                    <button
                        type="button"
                        className="folder-viewer-arrow is-next"
                        aria-label="Next piece"
                        disabled={index >= count - 1}
                        onClick={goNext}
                    >
                        ›
                    </button>
                </div>
            ) : null}
            {!geo.single && leafCount > 1 ? (
                <>
                    <button
                        type="button"
                        className="folder-viewer-arrow is-back"
                        style={{ left: `${leftArrow}px`, top: `${arrowTop}px` }}
                        aria-label={spread ? 'Previous pages' : 'Previous piece'}
                        disabled={firstShown <= 0}
                        onClick={goBack}
                    >
                        ‹
                    </button>
                    <button
                        type="button"
                        className="folder-viewer-arrow is-next"
                        style={{ left: `${rightArrow}px`, top: `${arrowTop}px` }}
                        aria-label={spread ? 'Next pages' : 'Next piece'}
                        disabled={lastShown >= count - 1}
                        onClick={goNext}
                    >
                        ›
                    </button>
                </>
            ) : null}
            <button
                type="button"
                className="folder-viewer-close"
                aria-label="Close"
                onClick={close}
            >
                ×
            </button>
            <span className="folder-viewer-sr" aria-live="polite">
                {`${shownNames}, ${shownItems} of ${pageTotal(stack)}`}
            </span>
        </div>
    );
}

const GraffitiGallery = () => {
    const navigate = useNavigate();
    const uprightPhone = useScreen(UPRIGHT_PHONE);
    const sidewaysPhone = useScreen(SIDEWAYS_PHONE);
    const phone = uprightPhone || sidewaysPhone;
    const oneByOne = phone && !uprightPhone;
    const stacks = oneByOne ? foldersOneByOne : folders;
    const foldersRef = useRef([]);

    const [openStack, setOpenStack] = useState(null);
    const [isLeaving, setIsLeaving] = useState(false);
    const [restoreFolder, setRestoreFolder] = useState(false);
    const [viewer, setViewer] = useState(null);
    const [origin] = useState({ x: 0, y: 0 });
    const [detailIndex, setDetailIndex] = useState(null);
    const [copyVisible, setCopyVisible] = useState(false);
    const [copyBox, setCopyBox] = useState(null);
    const [railBox, setRailBox] = useState(null);
    const [detailExtent, setDetailExtent] = useState(0);
    const [thumbsDocked, setThumbsDocked] = useState(false);
    const [railCue, setRailCue] = useState(emptyRailCue);
    const [motionGen, setMotionGen] = useState(0);
    const [chromeOn, setChromeOn] = useState(false);
    const [heroHold, setHeroHold] = useState(false);

    const buttonsRef = useRef([]);
    const overlayRef = useRef(null);
    const overlayGestureRef = useRef({ scroll: 0 });
    const closeRef = useRef(null);
    const headRef = useRef(null);
    const navRef = useRef(null);
    const stageRef = useRef(null);
    const railElRef = useRef(null);
    const railInnerRef = useRef(null);
    const railBarRef = useRef(null);
    const veilRef = useRef(null);
    const pileRef = useRef([]);
    const leaveTimerRef = useRef(0);
    const preloadedRef = useRef(new Map());
    const returnArmed = useRef(false);
    const returnIndexRef = useRef(null);
    const cardRefs = useRef([]);
    const copyRef = useRef(null);
    const titleRef = useRef(null);
    const dateRef = useRef(null);
    const textRef = useRef(null);
    const revealRef = useRef(null);
    const posesRef = useRef([]);
    const destRef = useRef([]);
    const settledRef = useRef(null);
    const animRef = useRef(0);
    const busyRef = useRef(false);
    const busyTokenRef = useRef(0);
    const busyTimerRef = useRef(0);
    const railRef = useRef(null);
    const openedRef = useRef(false);
    const pendingJobRef = useRef(null);
    const pendingPinRef = useRef(null);
    const pendingCloseRef = useRef(null);
    const thumbsDockedRef = useRef(false);
    if (!revealRef.current) revealRef.current = createTextReveal();
    thumbsDockedRef.current = thumbsDocked;

    const motion = useMemo(
        () => ({
            reduced:
                typeof window !== 'undefined'
                && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        }),
        []
    );

    useEffect(() => bindInputModeTracking(), []);

    const [gridHold, setGridHold] = useState(() => !stampFontIsReady());
    const bakedStampsRef = useRef(new Set());
    const onStampBaked = useCallback((text) => {
        bakedStampsRef.current.add(text);
        if (bakedStampsRef.current.size >= stacks.length) setGridHold(false);
    }, [stacks.length]);

    useEffect(() => {
        if (!gridHold) return undefined;
        const id = window.setTimeout(() => {
            lockStampFallback();
            setGridHold(false);
        }, STAMP_REVEAL_MS);
        return () => window.clearTimeout(id);
    }, [gridHold]);

    const isOpen = Number.isInteger(openStack);
    const inDetail = detailIndex != null;
    const openDetail = isOpen ? stacks[openStack] : null;
    const activeItem = openDetail && inDetail ? openDetail.items[detailIndex] : null;
    const copy = activeItem ? itemCopy(activeItem) : null;

    const viewBox = () => {
        const vw = window.innerWidth;
        const viewport = window.visualViewport;
        const rawHeight = window.innerHeight;
        const vh = detailIsNarrow(vw, viewport?.height || rawHeight) && viewport?.height
            ? viewport.height
            : rawHeight;
        const head = headRef.current?.getBoundingClientRect();
        const nav = navRef.current?.getBoundingClientRect();
        return {
            vw,
            vh,
            margin: detailIsNarrow(vw, vh) ? 16 : 28,
            titleBottom: head && head.height > 1 ? head.bottom : predictedTitleBottom(vw),
            menuBottom: (nav && nav.height > 1 ? nav.bottom : (head && head.height > 1 ? head.bottom : 94)) + 10,
        };
    };

    const stageBox = () => {
        const view = viewBox();
        const width = Math.min(980, view.vw - view.margin * 2);
        return {
            left: (view.vw - width) / 2,
            top: view.titleBottom + 8,
            width,
        };
    };

    const applyVisual = (el, visual, dest) => {
        if (!el || !visual || !dest) return;
        el.style.position = 'absolute';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.width = `${dest.w}px`;
        el.style.height = `${dest.h}px`;
        el.style.opacity = String(visual.o ?? 1);
        el.style.transformOrigin = 'top left';
        el.style.transform =
            `translate3d(${visual.x}px, ${visual.y}px, 0) scale(${visual.w / dest.w}, ${visual.h / dest.h})`;
        if (dest.z != null || visual.z != null) {
            el.style.zIndex = String(dest.z ?? visual.z);
        }
        const rail = railRef.current;
        if (rail && visual.role === 'thumb') {
            const sy = visual.h / Math.max(1, dest.h);
            const pad = rail.pad || Math.round(dest.w * 0.08);
            const clipTop = Math.max(0, (rail.y - visual.y) / sy);
            const clipBottom = Math.max(0, (visual.y + visual.h - (rail.y + rail.h)) / sy);
            el.style.clipPath = `inset(${clipTop}px ${-pad}px ${clipBottom}px ${-pad}px)`;
        } else {
            el.style.clipPath = '';
        }
    };

    const applyAll = (visuals, dests, skipRoles = null) => {
        visuals.forEach((visual, index) => {
            const dest = dests[index] || visual;
            if (skipRoles && dest?.role && skipRoles.has(dest.role)) return;
            applyVisual(cardRefs.current[index], visual, dest);
        });
    };

    const titleBox = () => asBox(headRef.current?.querySelector('.stack-overlay-title')?.getBoundingClientRect());

    const placeClose = (pose) => {
        const el = closeRef.current;
        if (!el || !pose) return;
        el.style.transform = `translate3d(${pose.x}px, ${pose.y}px, 0)`;
    };

    const syncClose = (poses, copy) => {
        placeClose(closePoseFromPoses(poses, viewBox(), copy, titleBox()));
    };

    const applyBox = (el, box) => {
        if (!el || !box) return;
        el.style.left = `${box.x}px`;
        el.style.top = `${box.y}px`;
        el.style.width = `${box.w}px`;
        el.style.height = `${box.h}px`;
    };

    const pinSettledHero = (layout = settledRef.current) => {
        if (!layout?.poses) return;
        const index = layout.poses.findIndex((pose) => pose && pose.role === 'hero');
        if (index < 0) return;
        applyVisual(cardRefs.current[index], layout.poses[index], layout.poses[index]);
    };

    const probeHero = (label, layout = settledRef.current) => {
        if (!DETAIL_PROBE || !layout?.poses) return;
        const index = layout.poses.findIndex((pose) => pose && pose.role === 'hero');
        const dest = index >= 0 ? layout.poses[index] : null;
        const el = index >= 0 ? cardRefs.current[index] : null;
        if (!dest || !el) return;
        const rect = el.getBoundingClientRect();
        const edges = {
            left: rect.left - dest.x,
            top: rect.top - dest.y,
            right: rect.right - (dest.x + dest.w),
            bottom: rect.bottom - (dest.y + dest.h),
        };
        const max = Math.max(
            Math.abs(edges.left),
            Math.abs(edges.top),
            Math.abs(edges.right),
            Math.abs(edges.bottom)
        );
        const row = {
            label,
            stack: openDetail?.title,
            index,
            dest: { x: dest.x, y: dest.y, w: dest.w, h: dest.h },
            actual: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
            edges,
            max,
        };
        if (!window.__detailGrowProbe) window.__detailGrowProbe = [];
        window.__detailGrowProbe.push(row);
        if (max > 0.5) {
            console.warn('[detail-grow] hero missed target', row);
        }
    };

    const lockDetailLayout = (heroIndex, predicted) => {
        const view = viewBox();
        const layout = heroIndex == null
            ? {
                poses: computeGridLayout(openDetail, stageBox()),
                copy: null,
                rail: null,
            }
            : computeDetailLayout(openDetail, heroIndex, view);
        settledRef.current = layout;
        destRef.current = layout.poses;
        railRef.current = layout.rail;
        applyBox(copyRef.current, layout.copy);
        const railWrap = railElRef.current?.parentElement;
        if (railWrap && layout.rail) {
            applyBox(railWrap, layout.rail);
        }
        if (
            predicted
            && layout.copy
            && predicted.copy
            && !sameBox(layout.copy, predicted.copy)
        ) {
            setCopyBox(layout.copy);
        }
        if (
            predicted
            && layout.rail
            && predicted.rail
            && !sameBox(layout.rail, predicted.rail)
        ) {
            setRailBox(layout.rail);
        }
        const extent = layout.extent || 0;
        if ((predicted?.extent || 0) !== extent) setDetailExtent(extent);
        return layout;
    };

    const measurePilePoses = (stackIndex) => {
        const stack = stacks[stackIndex];
        if (!stack) return [];
        const button = buttonsRef.current[stackIndex];
        const box = button?.querySelector('.design-file-stage')?.getBoundingClientRect();
        const size = (box?.width || 200) * FILE_REST_FILL;
        return stack.items.map((item, itemIndex) => {
            const fit = pileFit(item, stack);
            const w = size * fit.w;
            const h = size * fit.h;
            return {
                x: (box?.left ?? 0) + ((box?.width ?? size) - w) / 2,
                y: (box?.top ?? 0) + ((box?.height ?? size) - h) / 2,
                w,
                h,
                o: 1,
                z: stack.items.length - itemIndex,
                role: 'pile',
            };
        });
    };

    const measureOnScreen = () => {
        const fallback = posesRef.current.length ? posesRef.current : destRef.current;
        const scroller = overlayRef.current;
        if (!openDetail) {
            if (scroller) {
                scroller.scrollTop = 0;
                scroller.scrollLeft = 0;
            }
            return fallback;
        }
        const poses = openDetail.items.map((_, index) => {
            const el = cardRefs.current[index];
            const prev = fallback[index];
            if (!el) return poseOr(prev, destRef.current[index]);
            const rect = el.getBoundingClientRect();
            return {
                x: rect.left,
                y: rect.top,
                w: rect.width,
                h: rect.height,
                o: 1,
                role: destRef.current[index]?.role || prev?.role || 'grid',
            };
        });
        if (scroller) {
            scroller.scrollTop = 0;
            scroller.scrollLeft = 0;
        }
        return poses;
    };

    const applyDockedLayout = () => {
        destRef.current.forEach((pose, index) => {
            const el = cardRefs.current[index];
            if (!el || pose.role !== 'thumb') return;
            el.style.position = 'relative';
            el.style.left = 'auto';
            el.style.top = 'auto';
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            el.style.width = `${pose.w}px`;
            el.style.height = `${pose.h}px`;
            el.style.opacity = '1';
            el.style.transform = 'none';
            el.style.clipPath = '';
            el.style.flex = '0 0 auto';
        });
        const hero = destRef.current.find((pose) => pose && pose.role === 'hero');
        if (hero) syncClose(destRef.current, copyBox);
        else syncClose(destRef.current, null);
    };

    const updateRailCue = () => {
        const node = railElRef.current;
        const rail = railRef.current;
        if (!node || !rail) {
            setRailCue(emptyRailCue);
            return;
        }
        const vertical = rail.axis !== 'x';
        const client = vertical ? node.clientHeight : node.clientWidth;
        const scrollSize = vertical ? node.scrollHeight : node.scrollWidth;
        const scroll = vertical ? node.scrollTop : node.scrollLeft;
        const max = Math.max(0, scrollSize - client);
        const canScroll = max > 1;
        const track = Math.max(0, client - 8);
        const thumbPx = canScroll ? Math.max(24, (client / Math.max(1, scrollSize)) * track) : 0;
        const travel = Math.max(0, track - thumbPx);
        const ratio = max ? scroll / max : 0;
        const next = {
            canScroll,
            fadeStart: canScroll && scroll > 1,
            fadeEnd: canScroll && scroll < max - 1,
            thumbPx,
            thumbPos: ratio * travel,
            ratio,
        };
        setRailCue((prev) => (
            prev.canScroll === next.canScroll
            && prev.fadeStart === next.fadeStart
            && prev.fadeEnd === next.fadeEnd
            && Math.abs(prev.thumbPx - next.thumbPx) < 0.5
            && Math.abs(prev.thumbPos - next.thumbPos) < 0.5
                ? prev
                : next
        ));
    };

    const stopMotion = () => {
        if (animRef.current) cancelAnimationFrame(animRef.current);
        animRef.current = 0;
    };

    const clearBusyTimer = () => {
        if (busyTimerRef.current) {
            window.clearTimeout(busyTimerRef.current);
            busyTimerRef.current = 0;
        }
    };

    const releaseBusy = (token) => {
        if (token != null && token !== busyTokenRef.current) return false;
        clearBusyTimer();
        busyRef.current = false;
        return true;
    };

    const armBusy = () => {
        const token = busyTokenRef.current + 1;
        busyTokenRef.current = token;
        busyRef.current = true;
        clearBusyTimer();
        busyTimerRef.current = window.setTimeout(() => {
            if (busyTokenRef.current === token) {
                busyRef.current = false;
                busyTimerRef.current = 0;
            }
        }, DETAIL_MS + DETAIL_BUSY_MARGIN_MS);
        return token;
    };

    const runMotion = (from, to, onDone, extras = {}) => {
        stopMotion();
        destRef.current = to;
        const duration = extras.duration ?? DETAIL_MS;
        const veilFrom = extras.veilFrom;
        const veilTo = extras.veilTo;
        const skipRoles = extras.skipRoles || null;
        const view = viewBox();
        const closeStart = extras.closeFrom
            || closePoseFromPoses(from, view, extras.copyFrom, titleBox());
        const closeEnd = extras.closeTo
            || closePoseFromPoses(to, view, extras.copyTo, titleBox());
        const setVeil = (amount) => {
            if (!veilRef.current || veilFrom == null || veilTo == null) return;
            veilRef.current.style.opacity = String(lerp(veilFrom, veilTo, amount));
        };
        const setClose = (amount) => {
            placeClose({
                x: lerp(closeStart.x, closeEnd.x, amount),
                y: lerp(closeStart.y, closeEnd.y, amount),
            });
        };
        const safeFrom = to.map((pose, index) => poseOr(from[index], pose));
        const finish = () => {
            setVeil(1);
            setClose(1);
            applyAll(to, to, skipRoles);
            posesRef.current = to;
            if (extras.probe) probeHero(extras.probe, { poses: to });
            onDone?.();
        };
        if (motion.reduced) {
            finish();
            return;
        }
        setVeil(0);
        setClose(0);
        applyAll(safeFrom, to, skipRoles);
        posesRef.current = safeFrom;
        let t0 = extras.startOnFrame ? null : performance.now();
        const tick = (now) => {
            try {
                if (t0 == null) t0 = now;
                const raw = Math.min(1, (now - t0) / duration);
                const amount = easeBezier(DETAIL_EASE, raw);
                const next = safeFrom.map((pose, index) => lerpPose(pose, to[index], amount));
                posesRef.current = next;
                applyAll(next, to, skipRoles);
                setVeil(amount);
                setClose(amount);
                if (raw < 1) {
                    animRef.current = requestAnimationFrame(tick);
                    return;
                }
                animRef.current = 0;
                finish();
            } catch (err) {
                animRef.current = 0;
                finish();
            }
        };
        animRef.current = requestAnimationFrame(tick);
    };

    const layoutFor = useCallback((heroIndex) => {
        if (!openDetail) return null;
        if (heroIndex == null) {
            return {
                poses: computeGridLayout(openDetail, stageBox()),
                copy: null,
                rail: null,
            };
        }
        return computeDetailLayout(openDetail, heroIndex, viewBox());
    }, [openDetail]);

    const preloadStack = useCallback((stackIndex) => {
        const stack = stacks[stackIndex];
        if (!stack || preloadedRef.current.has(stackIndex)) return;
        const images = [];
        stack.items.forEach((item) => {
            (item.prints || itemImages(item)).flatMap(({ page, src }) => (page ? [page, src] : [src])).forEach((src) => {
                const preload = new Image();
                preload.decoding = 'async';
                preload.src = src;
                decodeImage(preload);
                images.push(preload);
            });
        });
        preloadedRef.current.set(stackIndex, images);
    }, [stacks]);

    const hideCopy = () => {
        revealRef.current.clear({
            container: copyRef.current,
            textEls: [titleRef.current, dateRef.current, textRef.current],
        });
        setCopyVisible(false);
    };

    const finishClose = useCallback(() => {
        const trigger = Number.isInteger(openStack) ? buttonsRef.current[openStack] : null;
        stopMotion();
        hideCopy();
        setIsLeaving(false);
        setOpenStack(null);
        setDetailIndex(null);
        setCopyBox(null);
        setRailBox(null);
        setDetailExtent(0);
        setThumbsDocked(false);
        setRailCue(emptyRailCue);
        setChromeOn(false);
        setHeroHold(false);
        setRestoreFolder(false);
        returnArmed.current = false;
        returnIndexRef.current = null;
        posesRef.current = [];
        destRef.current = [];
        settledRef.current = null;
        pileRef.current = [];
        openedRef.current = false;
        busyTokenRef.current += 1;
        releaseBusy();
        railRef.current = null;
        pendingJobRef.current = null;
        pendingPinRef.current = null;
        pendingCloseRef.current = null;
        if (trigger) window.requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
    }, [openStack]);

    const moveDetail = useCallback((nextIndex) => {
        if (!openDetail) return;
        if (nextIndex === detailIndex && !busyRef.current) return;
        hideCopy();
        setHeroHold(false);
        const layout = layoutFor(nextIndex);
        if (!layout) {
            releaseBusy();
            return;
        }
        const measured = measureOnScreen();
        const from = (measured.length ? measured : layout.poses)
            .map((pose, index) => poseOr(pose, layout.poses[index]));
        stopMotion();
        destRef.current = layout.poses;
        settledRef.current = layout;
        const token = armBusy();
        pendingJobRef.current = { from, layout, nextIndex, token };
        pendingPinRef.current = from;
        pendingCloseRef.current = null;
        setDetailIndex(nextIndex);
        setCopyBox(layout.copy);
        setRailBox(layout.rail);
        setDetailExtent(layout.extent || 0);
        railRef.current = layout.rail;
        setThumbsDocked(false);
        setMotionGen((value) => value + 1);
    }, [openDetail, detailIndex, layoutFor]);

    const closeDetail = useCallback(() => {
        if (!isOpen || isLeaving || detailIndex == null) return;
        returnIndexRef.current = detailIndex;
        setHeroHold(true);
        setChromeOn(false);
        setIsLeaving(true);
        setRestoreFolder(true);
    }, [isOpen, isLeaving, detailIndex]);

    const closeStack = useCallback(() => {
        if (!isOpen || isLeaving) return;
        if (detailIndex != null) {
            closeDetail();
            return;
        }
        hideCopy();
        const from = measureOnScreen();
        const to = from.map((pose) => ({ ...pose, o: 0 }));
        setIsLeaving(true);
        setChromeOn(false);
        const token = armBusy();
        runMotion(from, to, () => {
            releaseBusy(token);
            finishClose();
        }, { duration: CLOSE_MS, veilFrom: 1, veilTo: 0 });
    }, [isOpen, isLeaving, detailIndex, closeDetail, finishClose]);

    useLayoutEffect(() => {
        if (!restoreFolder) {
            returnArmed.current = false;
            return;
        }
        if (returnArmed.current) return;
        returnArmed.current = true;
        const index = returnIndexRef.current;
        const button = buttonsRef.current[openStack];
        const img = button?.querySelectorAll('.design-file-page')[index]
            ?.querySelector('.design-file-mount img');
        const box = contentBox(img);
        const from = measureOnScreen();
        const docked = thumbsDockedRef.current;
        const to = from.map((pose, poseIndex) => {
            if (poseIndex === index && box) {
                return {
                    x: box.left,
                    y: box.top,
                    w: box.width,
                    h: box.height,
                    o: 1,
                    role: 'hero',
                };
            }
            if (poseIndex === index) {
                return { ...poseOr(pose, pose), o: 0, role: 'hero' };
            }
            return { ...poseOr(pose, pose), o: 0, role: 'thumb' };
        });
        const closeRect = closeRef.current?.getBoundingClientRect();
        const closePose = closeRect ? { x: closeRect.left, y: closeRect.top } : null;
        const token = armBusy();
        runMotion(from, to, () => {
            releaseBusy(token);
            finishClose();
        }, {
            duration: CLOSE_MS,
            veilFrom: 1,
            veilTo: 0,
            startOnFrame: true,
            skipRoles: docked ? new Set(['thumb']) : null,
            closeFrom: closePose,
            closeTo: closePose,
        });
    }, [restoreFolder, openStack, finishClose]);

    const onCloseStep = (event) => {
        event.stopPropagation();
        if (detailIndex != null) closeDetail();
        else closeStack();
    };

    useLayoutEffect(() => {
        if (!openDetail || openedRef.current || isLeaving) return;
        openedRef.current = true;
        const grid = computeGridLayout(openDetail, stageBox());
        destRef.current = grid;
        const pile = pileRef.current.length ? pileRef.current : measurePilePoses(openStack);
        const start = pile.length === grid.length
            ? pile
            : grid.map((pose) => ({
                x: window.innerWidth / 2 + origin.x - pose.w * 0.36,
                y: window.innerHeight / 2 + origin.y - pose.h * 0.36,
                w: pose.w * 0.72,
                h: pose.h * 0.72,
                o: 1,
                role: 'pile',
            }));
        posesRef.current = start;
        if (motion.reduced) {
            applyAll(grid, grid);
            posesRef.current = grid;
            syncClose(grid, null);
            if (veilRef.current) veilRef.current.style.opacity = '1';
            releaseBusy();
            return;
        }
        const token = armBusy();
        runMotion(start, grid, () => {
            releaseBusy(token);
        }, { duration: CLOSE_MS, veilFrom: 0, veilTo: 1 });
    }, [openDetail, origin, motion.reduced, isLeaving, openStack]);

    useLayoutEffect(() => {
        if (!isOpen || isLeaving) {
            setChromeOn(false);
            return undefined;
        }
        const id = window.requestAnimationFrame(() => setChromeOn(true));
        return () => window.cancelAnimationFrame(id);
    }, [isOpen, isLeaving]);

    useLayoutEffect(() => {
        if (!openDetail || isLeaving || animRef.current) return;
        const poses = destRef.current.length ? destRef.current : posesRef.current;
        if (poses.length) syncClose(poses, inDetail ? copyBox : null);
    }, [openDetail, isLeaving, inDetail, copyBox, chromeOn]);

    useLayoutEffect(() => {
        if (pendingPinRef.current) {
            const pin = pendingPinRef.current;
            pendingPinRef.current = null;
            applyAll(pin, destRef.current.length ? destRef.current : pin);
            posesRef.current = pin;
        }
        if (pendingCloseRef.current) {
            const leave = pendingCloseRef.current;
            pendingCloseRef.current = null;
            leave();
            return;
        }
        const job = pendingJobRef.current;
        if (job) {
            pendingJobRef.current = null;
            const layout = lockDetailLayout(job.nextIndex, job.layout);
            destRef.current = layout.poses;
            applyAll(job.from, layout.poses);
            runMotion(job.from, layout.poses, () => {
                setHeroHold(false);
                if (!releaseBusy(job.token)) return;
                pinSettledHero(layout);
                probeHero(job.nextIndex != null ? 'grow-end' : 'grid-end', layout);
                if (job.nextIndex != null) {
                    setThumbsDocked(true);
                    setCopyVisible(true);
                    return;
                }
                settledRef.current = layout;
                setThumbsDocked(false);
                setRailBox(null);
                setRailCue(emptyRailCue);
                railRef.current = null;
                destRef.current = layout.poses;
                posesRef.current = layout.poses;
                applyAll(layout.poses, layout.poses);
            }, {
                probe: job.nextIndex != null ? 'grow-frame' : null,
                ...job.extras,
            });
            return;
        }
        if (thumbsDocked) {
            if (railElRef.current) {
                railElRef.current.scrollTop = 0;
                railElRef.current.scrollLeft = 0;
            }
            pinSettledHero();
            applyDockedLayout();
            updateRailCue();
            probeHero('after-dock');
        }
    }, [thumbsDocked, motionGen]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const onResize = () => {
            if (busyRef.current) return;
            const layout = layoutFor(detailIndex);
            if (!layout) return;
            const from = measureOnScreen();
            settledRef.current = layout;
            destRef.current = layout.poses;
            setCopyBox(layout.copy);
            setRailBox(layout.rail);
            setDetailExtent(layout.extent || 0);
            railRef.current = layout.rail;
            const docked = detailIndex != null && thumbsDockedRef.current;
            const token = armBusy();
            runMotion(from, layout.poses, () => {
                releaseBusy(token);
                if (docked) {
                    applyDockedLayout();
                    updateRailCue();
                }
                pinSettledHero(layout);
                syncClose(layout.poses, layout.copy);
            }, {
                skipRoles: docked ? new Set(['thumb']) : null,
            });
        };
        window.addEventListener('resize', onResize);
        const viewport = window.visualViewport;
        if (viewport) viewport.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('resize', onResize);
            if (viewport) viewport.removeEventListener('resize', onResize);
        };
    }, [isOpen, detailIndex, layoutFor]);

    useLayoutEffect(() => {
        if (!inDetail || !textRef.current) return;
        setDescriptionText(textRef.current, copy?.description || DETAIL_LOREM);
    }, [inDetail, copy?.description, detailIndex]);

    useEffect(() => {
        const container = copyRef.current;
        if (!copyVisible || detailIndex == null || !container) return undefined;
        const textEls = [titleRef.current, dateRef.current, textRef.current].filter(Boolean);
        const holdEls = copy && !copy.description && textRef.current
            ? [textRef.current]
            : [];
        const id = window.requestAnimationFrame(() => {
            revealRef.current.start({
                container,
                textEls,
                holdEls,
                reducedMotion: motion.reduced,
            });
        });
        return () => {
            window.cancelAnimationFrame(id);
            revealRef.current.clear({ container, textEls });
        };
    }, [copyVisible, detailIndex, motion.reduced, copy?.description]);

    useEffect(() => () => {
        window.clearTimeout(leaveTimerRef.current);
        stopMotion();
        clearBusyTimer();
        revealRef.current.clear();
    }, []);

    useEffect(() => {
        if (Number.isInteger(openStack)) preloadStack(openStack);
    }, [openStack, preloadStack]);

    const viewerOpen = viewer != null;

    useEffect(() => {
        if (!isOpen && !viewerOpen) return undefined;
        const { body } = document;
        const previousOverflow = body.style.overflow;
        const previousPadding = body.style.paddingRight;
        const gutter = window.innerWidth - document.documentElement.clientWidth;
        body.style.overflow = 'hidden';
        if (gutter > 0) body.style.paddingRight = `${gutter}px`;
        if (isOpen) {
            const node = closeRef.current || overlayRef.current;
            if (node) node.focus();
        }
        return () => {
            body.style.overflow = previousOverflow;
            body.style.paddingRight = previousPadding;
        };
    }, [isOpen, viewerOpen]);

    // The border of card around the pages of a small folder.
    const folderEdge = (stackIndex) => (
        buttonsRef.current[stackIndex]?.querySelector('.design-file-pages')?.offsetTop || 0
    );

    const openViewer = (stackIndex, itemIndex, imgBox, stageBox, wasOpen, goTo = null) => {
        const stack = stacks[stackIndex];
        if (isOpen || viewerOpen || !stack?.items[itemIndex]) return;
        preloadStack(stackIndex);
        setViewer({
            stackIndex,
            index: itemIndex,
            from: stageBox && { ...stageBox, edge: folderEdge(stackIndex) },
            goTo,
            wasOpen: Boolean(wasOpen),
            back: '',
        });
    };

    const showInFolder = (itemIndex) => {
        if (!viewer) return;
        foldersRef.current[viewer.stackIndex]?.showItem(itemIndex);
        // Turning the phone meanwhile can move the folder off the screen.
        const button = buttonsRef.current[viewer.stackIndex];
        const box = button?.getBoundingClientRect();
        if (box && (box.bottom < 0 || box.top > window.innerHeight)) button.scrollIntoView({ block: 'center' });
    };

    const smallPhotoRect = (itemIndex) => {
        const button = viewer ? buttonsRef.current[viewer.stackIndex] : null;
        const prints = button?.querySelector(`[data-item="${itemIndex}"] :is(.design-file-prints, .design-pile)`);
        return prints ? prints.getBoundingClientRect() : null;
    };

    // Closing on a phone: the small folder gets ready under the enlarged one,
    // so that it is there in full the moment it takes over. Where nothing
    // moves (reduced) it shows at once.
    const onViewerBack = (atOnce) => {
        setViewer((prev) => prev && { ...prev, back: atOnce ? 'shown' : 'ready' });
    };

    const viewerRestRect = () => {
        if (!viewer) return null;
        const stage = buttonsRef.current[viewer.stackIndex]?.querySelector('.design-file-stage');
        const rect = stage?.getBoundingClientRect();
        return rect ? {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            edge: folderEdge(viewer.stackIndex),
        } : null;
    };

    const onViewerClosed = (restoreFocus = false) => {
        const button = viewer ? buttonsRef.current[viewer.stackIndex] : null;
        setViewer(null);
        if (restoreFocus && button) {
            window.requestAnimationFrame(() => button.focus({ preventScroll: true }));
        }
    };

    useEffect(() => {
        if (!isOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            if (detailIndex != null) closeDetail();
            else closeStack();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [isOpen, detailIndex, closeDetail, closeStack]);

    const onRailBarPointerDown = (event) => {
        event.preventDefault();
        event.stopPropagation();
        const node = railElRef.current;
        const rail = railRef.current;
        const bar = railBarRef.current;
        if (!node || !rail || !bar) return;
        const vertical = rail.axis !== 'x';
        const rect = bar.getBoundingClientRect();
        const client = vertical ? node.clientHeight : node.clientWidth;
        const scrollSize = vertical ? node.scrollHeight : node.scrollWidth;
        const max = Math.max(0, scrollSize - client);
        const track = Math.max(1, vertical ? rect.height : rect.width);
        const thumbPx = Math.max(24, (client / Math.max(1, scrollSize)) * track);
        const travel = Math.max(1, track - thumbPx);
        const pointer = vertical ? event.clientY - rect.top : event.clientX - rect.left;
        const currentPos = max ? ((vertical ? node.scrollTop : node.scrollLeft) / max) * travel : 0;
        if (pointer < currentPos || pointer > currentPos + thumbPx) {
            const next = ((pointer - thumbPx / 2) / travel) * max;
            if (vertical) node.scrollTop = next;
            else node.scrollLeft = next;
        }
        const start = vertical ? event.clientY : event.clientX;
        const startScroll = vertical ? node.scrollTop : node.scrollLeft;
        const onMove = (moveEvent) => {
            const delta = (vertical ? moveEvent.clientY : moveEvent.clientX) - start;
            const next = startScroll + (delta / travel) * max;
            if (vertical) node.scrollTop = next;
            else node.scrollLeft = next;
        };
        const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const onOverlayKeyDown = (event) => {
        if (event.key !== 'Tab') return;
        const overlay = overlayRef.current;
        if (!overlay) return;
        const focusable = overlay.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) {
            event.preventDefault();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };

    const onOverlayPointerDown = () => {
        overlayGestureRef.current.scroll = overlayRef.current?.scrollTop || 0;
    };

    const onOverlayClick = (event) => {
        const scrolled = Math.abs(
            (overlayRef.current?.scrollTop || 0) - (overlayGestureRef.current.scroll || 0)
        );
        if (scrolled > 2) return;
        if (event.target.closest('.stack-grid-card')) return;
        if (event.target.closest('.stack-overlay-close')) return;
        if (event.target.closest('.stack-detail-copy')) return;
        if (event.target.closest('.stack-detail-rail-wrap')) return;
        if (event.target.closest('.stack-overlay-title')) return;
        if (detailIndex != null) {
            closeDetail();
            return;
        }
        closeStack();
    };

    const openFromFolder = (stackIndex, itemIndex, rect) => {
        const stack = stacks[stackIndex];
        if (!stack || isOpen || !stack.items[itemIndex]) return;
        window.clearTimeout(leaveTimerRef.current);
        stopMotion();
        hideCopy();
        busyTokenRef.current += 1;
        releaseBusy();
        const layout = computeDetailLayout(stack, itemIndex, viewBox());
        const from = layout.poses.map((pose, index) => (
            index === itemIndex && rect
                ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height, o: 1, role: 'hero' }
                : { ...pose, o: 0 }
        ));
        openedRef.current = true;
        pileRef.current = [];
        posesRef.current = [];
        destRef.current = layout.poses;
        settledRef.current = layout;
        railRef.current = layout.rail;
        const token = armBusy();
        pendingJobRef.current = {
            from,
            layout,
            nextIndex: itemIndex,
            token,
            extras: { veilFrom: 0, veilTo: 1, startOnFrame: true },
        };
        pendingPinRef.current = from;
        pendingCloseRef.current = null;
        setThumbsDocked(false);
        setRailCue(emptyRailCue);
        setHeroHold(Boolean(rect));
        setDetailIndex(itemIndex);
        setCopyBox(layout.copy);
        setRailBox(layout.rail);
        setDetailExtent(layout.extent || 0);
        setOpenStack(stackIndex);
        setMotionGen((value) => value + 1);
    };

    return (
        <div className="bg-level-3 design-page">
            <div className="header-container">
                <div className="header-nav" ref={navRef}>
                    <button className="header-button" onClick={() => navigate('/portfolio')}>
                        Portfolio
                    </button>
                    <button className="header-button" onClick={() => navigate('/store')}>
                        Store
                    </button>
                </div>
                <span className="header-logo" onClick={() => navigate('/')}>
                    Return Home
                </span>
            </div>

            <svg className="design-file-defs" width="0" height="0" aria-hidden="true" focusable="false">
                <filter id="design-stamp-ink" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
                    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" result="grit" />
                    <feDisplacementMap in="SourceGraphic" in2="grit" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="rough" />
                    <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="1" seed="9" result="spots" />
                    <feColorMatrix in="spots" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 5" result="holes" />
                    <feComposite in="rough" in2="holes" operator="in" />
                </filter>
            </svg>

            <div className={`design-stacks${gridHold ? ' is-holding' : ''}`}>
                <div className="design-stacks-grid">
                    {stacks.map((stack, stackIndex) => (
                        <CaseFile
                            key={`${stack.title} ${uprightPhone} ${phone}`}
                            phone={phone}
                            paired={uprightPhone || !phone}
                            stack={stack}
                            stackIndex={stackIndex}
                            className={[
                                'design-stack',
                                isOpen && stackIndex !== openStack ? 'is-background' : '',
                                isOpen && stackIndex === openStack && !restoreFolder ? 'is-source-open' : '',
                                viewerOpen && viewer.stackIndex !== stackIndex ? 'is-background' : '',
                                viewerOpen && viewer.stackIndex === stackIndex && !viewer.back ? 'is-source-open' : '',
                                viewerOpen && viewer.stackIndex === stackIndex && viewer.back === 'ready' ? 'is-source-back' : '',
                            ].filter(Boolean).join(' ')}
                            inert={(isOpen && !restoreFolder) || viewerOpen}
                            showPage={restoreFolder && stackIndex === openStack ? detailIndex : null}
                            setButton={(node) => {
                                buttonsRef.current[stackIndex] = node;
                            }}
                            setHandle={(handle) => {
                                foldersRef.current[stackIndex] = handle;
                            }}
                            onOpenDetail={LEGACY_OVERLAY ? openFromFolder : openViewer}
                            onOpenFile={preloadStack}
                            onStampBaked={onStampBaked}
                        />
                    ))}
                </div>
            </div>

            {viewer ? (
                <FolderViewer
                    stack={stacks[viewer.stackIndex]}
                    stackIndex={viewer.stackIndex}
                    startIndex={viewer.index}
                    goTo={viewer.goTo}
                    from={viewer.from}
                    wasOpen={viewer.wasOpen}
                    phone={phone}
                    reduced={motion.reduced}
                    getRestRect={viewerRestRect}
                    getSmallPhoto={smallPhotoRect}
                    showInFolder={showInFolder}
                    handOver={() => foldersRef.current[viewer.stackIndex]?.handOver()}
                    shutFolder={() => foldersRef.current[viewer.stackIndex]?.shut()}
                    onBack={onViewerBack}
                    onClosed={onViewerClosed}
                />
            ) : null}

            {openDetail ? (
                <div
                    className={`stack-overlay${isLeaving ? ' is-leaving' : ''}${chromeOn ? ' is-chrome-on' : ''}${motion.reduced ? ' is-reduced' : ''}${inDetail ? ' is-detail' : ''}${detailExtent > 0 ? ' is-detail-scroll' : ''}`}
                    style={{
                        '--chrome-fade-ms': `${CHROME_FADE_MS}ms`,
                        '--detail-scroll-h': `${detailExtent > 0 ? detailExtent : 0}px`,
                    }}
                    role="dialog"
                    aria-modal="true"
                    aria-label={openDetail.title}
                    ref={overlayRef}
                    tabIndex={-1}
                    onPointerDown={onOverlayPointerDown}
                    onClick={onOverlayClick}
                    onKeyDown={onOverlayKeyDown}
                >
                    <div className="stack-page-veil" ref={veilRef} />
                    <div className="stack-overlay-head" ref={headRef}>
                        <h2 className="stack-overlay-title">{openDetail.title}</h2>
                    </div>
                    <button
                        type="button"
                        className="stack-overlay-close"
                        aria-label="Close"
                        ref={closeRef}
                        onClick={onCloseStep}
                    >
                        ×
                    </button>
                    <div className="stack-overlay-stage" ref={stageRef}>
                        {inDetail && railBox ? (
                            <div
                                className={[
                                    'stack-detail-rail-wrap',
                                    railBox.axis === 'x' ? 'is-x' : 'is-y',
                                    (thumbsDocked && (railCue.canScroll || railBox.contentH > railBox.h + 1)) ? 'is-scrollable' : '',
                                    railCue.fadeStart ? 'has-fade-start' : '',
                                    railCue.fadeEnd ? 'has-fade-end' : '',
                                ].filter(Boolean).join(' ')}
                                style={{
                                    left: `${railBox.x}px`,
                                    top: `${railBox.y}px`,
                                    width: `${railBox.w}px`,
                                    height: `${railBox.h}px`,
                                }}
                                onClick={(event) => event.stopPropagation()}
                                onWheel={(event) => {
                                    event.stopPropagation();
                                    const node = railElRef.current;
                                    const rail = railRef.current;
                                    if (!node || !rail || !event.target.closest('.stack-detail-rail-bar')) return;
                                    if (rail.axis === 'x') node.scrollLeft += event.deltaX || event.deltaY;
                                    else node.scrollTop += event.deltaY;
                                }}
                            >
                                <div
                                    className="stack-detail-rail"
                                    ref={railElRef}
                                    onScroll={updateRailCue}
                                >
                                    <div
                                        className="stack-detail-rail-inner"
                                        ref={railInnerRef}
                                        style={{
                                            gap: `${railBox.gap || 0}px`,
                                            padding: railBox.axis === 'x'
                                                ? `${railBox.pad || 0}px 0`
                                                : `0 ${railBox.pad || 0}px`,
                                        }}
                                    />
                                </div>
                                <div className="stack-detail-rail-fade is-start" />
                                <div className="stack-detail-rail-fade is-end" />
                                {railCue.canScroll ? (
                                    <div
                                        className="stack-detail-rail-bar"
                                        ref={railBarRef}
                                        role="scrollbar"
                                        aria-orientation={railBox.axis === 'x' ? 'horizontal' : 'vertical'}
                                        aria-valuenow={Math.round(railCue.ratio * 100)}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        onPointerDown={onRailBarPointerDown}
                                    >
                                        <div
                                            className="stack-detail-rail-bar-thumb"
                                            style={
                                                railBox.axis === 'x'
                                                    ? {
                                                        width: `${railCue.thumbPx}px`,
                                                        transform: `translateX(${railCue.thumbPos}px)`,
                                                    }
                                                    : {
                                                        height: `${railCue.thumbPx}px`,
                                                        transform: `translateY(${railCue.thumbPos}px)`,
                                                    }
                                            }
                                        />
                                    </div>
                                ) : null}
                            </div>
                        ) : null}
                        {openDetail.items.map((item, itemIndex) => {
                            const role = !inDetail
                                ? 'grid'
                                : (itemIndex === detailIndex ? 'hero' : 'thumb');
                            const aspect = role === 'hero'
                                ? aspectOf(item)
                                : itemGridAspect(openDetail, item);
                            const docked = thumbsDocked && role === 'thumb';
                            const hot = !isLeaving && role !== 'hero' && role !== 'pile';
                            return (
                                <DockableCard
                                    key={itemIndex}
                                    docked={docked}
                                    host={railInnerRef.current}
                                >
                                    <button
                                        type="button"
                                        ref={(node) => {
                                            cardRefs.current[itemIndex] = node;
                                        }}
                                        className={`stack-grid-card ${cardClassNames(openDetail, [
                                            role === 'hero' ? 'is-hero' : '',
                                            role === 'thumb' ? 'is-thumb' : '',
                                            role === 'pile' ? 'is-pile' : '',
                                            docked ? 'is-docked' : '',
                                            hot ? 'is-hot' : '',
                                        ], item)}`}
                                        style={{
                                            '--delay': `${itemIndex * OPEN_STAGGER_MS}ms`,
                                            '--aspect': String(aspect),
                                            zIndex: role === 'hero' ? 4 : 2,
                                        }}
                                        aria-label={
                                            role === 'hero'
                                                ? (item.title || `${openDetail.title} ${itemIndex + 1}`)
                                                : `Open ${item.title || `${openDetail.title} ${itemIndex + 1}`}`
                                        }
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            if (role === 'hero') return;
                                            moveDetail(itemIndex);
                                        }}
                                    >
                                        <span className="stack-grid-card-face">
                                            <StackCardFace
                                                item={item}
                                                index={itemIndex}
                                                title={openDetail.title}
                                                loading="eager"
                                                fetchPriority="high"
                                                placeholder={role === 'hero' && item.src ? pageSrc(item.src) : null}
                                                hold={role === 'hero' && heroHold}
                                            />
                                        </span>
                                    </button>
                                </DockableCard>
                            );
                        })}
                        {inDetail && copy && copyBox ? (
                            <div
                                className={`stack-detail-copy${copyVisible ? ' is-on' : ''}${copyBox.stacked ? ' is-stacked' : ''}`}
                                ref={copyRef}
                                style={{
                                    left: `${copyBox.x}px`,
                                    top: `${copyBox.y}px`,
                                    width: `${copyBox.w}px`,
                                    height: `${copyBox.h}px`,
                                }}
                            >
                                <div className="stack-detail-meta">
                                    <i className="stack-detail-title" ref={titleRef}>{copy.title}</i>
                                    {copy.date ? (
                                        <div className="stack-detail-date" ref={dateRef}>{copy.date}</div>
                                    ) : null}
                                </div>
                                <p
                                    className="stack-detail-text"
                                    ref={textRef}
                                    aria-hidden={copy.description ? undefined : 'true'}
                                />
                            </div>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default GraffitiGallery;
