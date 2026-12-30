import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Header.css';
import '../styles/Clothing.css';
import photoManifest from '../data/photo-manifest.json';
import photoInfo from '../data/photo-info.json';
import photoLight from '../data/photo-light.json';
import photosLeftOut from '../data/photos-left-out.json';
import { createTextReveal, setMarkedText } from '../utils/textReveal';
import { buildPhotoSearchIndex, searchPhotos } from '../utils/photoSearch';
import { createPhotoZoom } from '../utils/photoZoom';
import { SECTIONS, createSectionDecks, hasSection } from '../utils/photoSections';
import { createSectionMarks } from '../utils/sectionMarks';
import { createPhotoLoader } from '../utils/photoLoader';
import { CAN_GLIDE, createPhotoRows } from '../utils/photoRows';
import { createPhotoHover } from '../utils/photoHover';
import { CART_MARK_PX, createCartMark } from '../utils/photoCartMark';
import { countPhoto, countSeen } from '../utils/counter';
import { fitPastNotch, notch, phoneIsSideways } from '../utils/pastNotch';
import searchGlass from '../assets/searchglass.png';

const ASPECT_BY_NUMBER = new Map(
    photoManifest.map((entry) => [entry.number, entry.aspect])
);

// ---------------------------------------------------------------------------
// Gallery-wall experiment. true = enlarged photo sits to the right of a text
// panel. false = the previous version, a small title label under the photo.
// ---------------------------------------------------------------------------
const GALLERY_PANEL_ENABLED = true;
const GALLERY_PANEL_MIN_PX = 280;
const GALLERY_PANEL_MAX_PX = 360;
const GALLERY_PANEL_GAP_PX = 40;
// Italic glyphs draw past the layout width. This keeps that ink inside the
// panel, in the gap before the frame, without changing the text box.
const PANEL_INK_PAD_PX = 8;
// Narrower than this and there is no room for a panel beside the photo.
const GALLERY_SIDE_MIN_PX = 820;
// Below the photo the panel gets a block of its own and scrolls inside it.
const GALLERY_BELOW_GAP_PX = 12;
const GALLERY_BELOW_PX = 140;
// Opening is in two steps: grow to the centre, then slide across to the panel
// layout. The text sweeps in left to right once the slide lands.
const GALLERY_SLIDE_MS = 350;
const GALLERY_SWEEP_MS = 620;
const GALLERY_CHAR_MIN_MS = 160;
const GALLERY_CHAR_EXTRA_MS = 140;
const GALLERY_TEXT_OUT_MS = 150;
// When a photo closes, its text goes first and only then the photos behind it come
// back, so words and photos are never seen over each other.
const CLOSE_TEXT_OUT_MS = 70;

// ---------------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------------
// Desktop at 1440px used (1440 + 120) / 14 px/s at a 120px row height.
const ROW_SPEED_HEIGHTS_PER_SECOND = (1440 + 120) / 14 / 120;

// clamp(ITEM_HEIGHT_MIN_PX, ITEM_HEIGHT_VW * 1vw, ITEM_HEIGHT_MAX_PX)
const ITEM_HEIGHT_MIN_PX = 70;
const ITEM_HEIGHT_VW = 10;
const ITEM_HEIGHT_MAX_PX = 120;

const ITEM_GAP_PX = 40;
// On a phone held sideways the photos are a little smaller than on a computer.
// They stand as far apart as they do there for their size: 40px beside each
// other and 52px between the rows, for photos of 120px.
const SIDEWAYS_GAP = ITEM_GAP_PX / ITEM_HEIGHT_MAX_PX;
const SIDEWAYS_ROW_GAP = 52 / ITEM_HEIGHT_MAX_PX;

// First intro row starts as soon as its images are ready.
const INTRO_FIRST_DELAY_SECONDS = 0.0;
// Random wait between later row starts. Irregular, never two at once.
const INTRO_MIN_GAP_SECONDS = 0.8;
const INTRO_MAX_GAP_SECONDS = 4;
// The last intro row aims to start at this time.
const INTRO_TARGET_SECONDS = 10.0;
// Sideways on a phone the rows come in together, spread over this much time, so
// they don't look like one row.
const INTRO_TOGETHER_SECONDS = 0.9;
// A row starts with this many photos, or with fewer once it is this late.
const INTRO_PHOTOS = 4;
const INTRO_LATE_SECONDS = 2.5;
const INTRO_PLAY_ONCE_PER_VISIT = true;
const INTRO_STORAGE_KEY = 'clothing-intro-played';

// Used only if sessionStorage is unavailable.
let introPlayedThisVisit = false;

// The browser moves the rows by itself (photoRows.js). This code only looks in
// every now and then, to take away what has left the screen and to make what is
// about to come in.
const LOOK_IN_MS = 100;
// The rows waiting above and below the screen are made one strip at a time. While
// the page scrolls that goes on in every frame, for this long at most, and so
// does filling rows that are already on the screen.
const BUILD_PAUSE_MS = 24;
const BUILD_BUDGET_MS = 2;
const FILL_BUDGET_MS = 5;
const SCROLLING_MS = 140;
// Rows made on the side the page comes from hold photos that nobody gets to see,
// and the others come back sooner for it. So there are only this many of them
// until the page has been still for a moment.
const ROWS_LEFT_BEHIND = 1;
const AT_REST_MS = 900;
// A row keeps its photos until it is this far off the screen.
const ROW_LINGER_PX = 48;
// While the page stays in one spot, a row waiting off screen gets new photos
// this often, so every photo stays in the mix.
const WAITING_ROW_SECONDS = 3;
// This part of all photos may be out at once, on the screen and in the rows
// waiting around it. The others keep the mix going.
const PHOTOS_OUT = 0.68;
// A photo hangs in two places at once only if they are this many rows apart.
const COPY_ROWS_APART = 5;
// A row that had to wait for its photos fades in instead of popping up.
const ROW_FADE_MS = 260;

// How many photos load at once. A phone only loads this many ahead.
const LOAD_AT_ONCE = 10;
const LOAD_AT_ONCE_WHILE_OPENING = 2;
const PHONE_LOAD_AHEAD = 90;

const MOBILE_BREAKPOINT_PX = 768;
// The photos of a phone held sideways keep the size they have upright. This is
// the width of that phone upright. A short window on a computer has none, so
// its height stands in for it.
const uprightWidth = () => {
    const shortSide = Math.min(window.screen.width, window.screen.height);
    return shortSide <= 500 ? shortSide : window.innerHeight;
};

const LOOKAHEAD_SCREENS = 3;
const FAST_SCROLL_SCREENS = 6;
const FAST_SCROLL_PX_PER_SEC = 1400;
const HEIGHT_CHUNK_ROWS = 20;
// How far from a photo a finger still means that photo, and how far it may move
// before it is no longer a tap.
const TAP_SLACK_PX = 12;
// No photo lights up under the mouse while the page is scrolling past it.
const HOVER_AFTER_SCROLL_MS = 120;
// The big file is fetched early when the mouse has come to rest on a photo.
const LARGE_REST_MS = 140;
const LARGE_AFTER_SCROLL_MS = 300;
const LARGE_CROSSFADE_MS = 200;
const LARGE_CACHE_LIMIT = 8;
const SEARCH_WIPE_MS = 720;
const SEARCH_FADE_MS = 250;

// Click-to-open viewer
const OPEN_TRANSITION_MS = 450;
const OPEN_EASE_POINTS = [0.22, 1, 0.36, 1];
const OPEN_EASING = `cubic-bezier(${OPEN_EASE_POINTS.join(', ')})`;
const CLOSE_EASE_POINTS = [0.22, 1, 0.36, 1];
const CLOSE_EASING = `cubic-bezier(${CLOSE_EASE_POINTS.join(', ')})`;
const REDUCED_MOTION_VIEWER_MS = 180;
const VIEWER_GAP_PX = 32;
const VIEWER_BORDER_MIN_PX = 12;
const VIEWER_BORDER_MAX_PX = 48;
const CART_GAP_PX = 10;
// Wall label under the enlarged photo: gap below the frame, plus the room the
// layout keeps free for one line of it at its largest size.
const CAPTION_GAP_PX = 10;
const CAPTION_MIN_FONT_PX = 13;
const CAPTION_MAX_FONT_PX = 16;
const CAPTION_RESERVE_PX = CAPTION_GAP_PX + Math.ceil(CAPTION_MAX_FONT_PX * 1.3);
// ---------------------------------------------------------------------------
// Item library. src = the light copy that drifts in the rows, srcFull = the
// enlarged view. Raise PHOTO_COUNT when a new batch is added, then run
// "npm run photos:light". Files are photo-1 through photo-N.
// ---------------------------------------------------------------------------
const PHOTO_COUNT = 288;
const PHOTO_DIR = '/photos/Website digital/Photography';
const LIGHT_DIR = '/photos/Website digital/Photography/light';
// Held out on purpose, except 177, which has no files. 208 has no Large file.
const EXCLUDED_PHOTOS = photosLeftOut;

const STREAM_LIBRARY = Array.from({ length: PHOTO_COUNT }, (_, index) => index + 1)
    .filter((number) => !EXCLUDED_PHOTOS.includes(number))
    .map((number) => {
        const file = `${number}.jpg${number === 120 ? '?v=2' : ''}`;
        const small = `${PHOTO_DIR}/small/small-photo-${file}`;
        return {
            number,
            id: `photo-${number}`,
            src: photoLight[number] ? `${LIGHT_DIR}/${photoLight[number]}` : small,
            // Shown if the light copy doesn't come.
            srcSmall: small,
            srcFull: `${PHOTO_DIR}/Large/Large-photo-${file}`,
        };
    });

const PHOTO_BY_NUMBER = new Map(STREAM_LIBRARY.map((item) => [item.number, item]));

const AVERAGE_ASPECT = STREAM_LIBRARY.reduce(
    (sum, { number }) => sum + (ASPECT_BY_NUMBER.get(number) || 1.4),
    0
) / STREAM_LIBRARY.length;

// Where a photo was taken, from its details: "Paris, France · 35mm film".
const PLACE_BY_NUMBER = new Map(STREAM_LIBRARY.map(({ number }) => {
    const place = String(photoInfo[number]?.details || '').split('·')[0].trim();
    const region = place.split(',').pop().trim();
    return [number, { place, region: region === 'NYC' ? 'NY' : region }];
}));
const placeOfPhoto = (number) => PLACE_BY_NUMBER.get(number);

// Wall label text, keyed by photo number. Returns null when there is no title.
// The pads are how close to the edge of the page a title may come. Beside a
// notch the page already starts a little past it, so there it needs less.
const LABEL_EDGE_PAD_PX = 8;
const LABEL_NOTCH_PAD_PX = 3;
const LABEL_GAP_PX = 6;
const LABEL_BREATH_PX = 4;
const HEADER_TO_ROW_GAP_PX = 18;

function photoLabelFor(spec) {
    const info = spec && spec.number != null ? photoInfo[spec.number] : null;
    return info && info.title ? info : null;
}

function photoHasDescription(spec) {
    const info = photoLabelFor(spec);
    return !!(info && String(info.description || '').trim());
}

function photoNumberInPath(src) {
    const match = String(src || '').match(/photo-(\d+)(?:-[0-9a-f]{8})?\.jpg(?:\?|#|$)/i);
    return match ? Number(match[1]) : null;
}

// A blank line in the source description is a paragraph break. Photo 233 uses one.
function setDescriptionText(el, text) {
    if (!el) return;
    const value = String(text ?? '').trim();
    if (!value.includes('\n\n')) {
        setMarkedText(el, value);
        return;
    }
    el.replaceChildren();
    value.split(/\n\n+/).forEach((paragraph, index) => {
        const part = paragraph.trim();
        if (!part) return;
        if (el.childNodes.length) {
            el.append(document.createElement('br'), document.createElement('br'));
        }
        const holder = document.createElement('span');
        setMarkedText(holder, part);
        while (holder.firstChild) el.append(holder.firstChild);
    });
}

if (process.env.NODE_ENV !== 'production') {
    STREAM_LIBRARY.forEach((item) => {
        const smallNumber = photoNumberInPath(item.src);
        const largeNumber = photoNumberInPath(item.srcFull);
        if (item.number == null || smallNumber !== item.number || largeNumber !== item.number) {
            console.error(
                `Photo pairing error: number ${item.number}, small ${item.src}, large ${item.srcFull}`
            );
        }
    });
}

function clampItemHeight(viewportWidth) {
    if (viewportWidth <= MOBILE_BREAKPOINT_PX) {
        const preferred = viewportWidth * 0.26;
        return Math.min(ITEM_HEIGHT_MAX_PX, Math.max(96, preferred));
    }
    const preferred = (ITEM_HEIGHT_VW / 100) * viewportWidth;
    return Math.min(ITEM_HEIGHT_MAX_PX, Math.max(ITEM_HEIGHT_MIN_PX, preferred));
}

function introGaps(count, sum) {
    if (count <= 0) return [];
    const min = INTRO_MIN_GAP_SECONDS;
    const max = INTRO_MAX_GAP_SECONDS;
    const minSum = min * count;
    const maxSum = max * count;
    const target = Math.max(minSum, sum);
    const ceiling = target > maxSum ? Math.max(max, (target / count) * 1.75) : max;
    const weights = Array.from({ length: count }, () => 0.2 + Math.random());
    const weightSum = weights.reduce((total, weight) => total + weight, 0);
    let gaps = weights.map((weight) => min + (target - minSum) * (weight / weightSum));

    for (let pass = 0; pass < 8; pass += 1) {
        let overflow = 0;
        gaps = gaps.map((gap) => {
            if (gap > ceiling) {
                overflow += gap - ceiling;
                return ceiling;
            }
            if (gap < min) {
                overflow -= min - gap;
                return min;
            }
            return gap;
        });
        if (Math.abs(overflow) < 0.001) break;
        const room = gaps.reduce((total, gap) => {
            return total + (overflow > 0 ? ceiling - gap : gap - min);
        }, 0);
        if (room <= 0.001) break;
        gaps = gaps.map((gap) => {
            const space = overflow > 0 ? ceiling - gap : gap - min;
            return gap + overflow * (space / room);
        });
    }

    for (let index = 1; index < gaps.length; index += 1) {
        if (Math.abs(gaps[index] - gaps[index - 1]) >= 0.02) continue;
        const nudge = 0.02 + Math.random() * 0.08;
        if (gaps[index] + nudge <= ceiling) gaps[index] += nudge;
        else if (gaps[index] - nudge >= min) gaps[index] -= nudge;
    }
    return gaps;
}

function introStartTimes(rowIndexes) {
    const count = rowIndexes.length;
    if (!count) return [];
    const order = shuffle(rowIndexes);
    const span = Math.max(0, INTRO_TARGET_SECONDS - INTRO_FIRST_DELAY_SECONDS);
    const gaps = introGaps(count - 1, span);
    let time = INTRO_FIRST_DELAY_SECONDS;
    return order.map((index, orderIndex) => {
        const at = time;
        if (orderIndex < gaps.length) time += gaps[orderIndex];
        return { index, at };
    });
}

function viewerBorderPx() {
    return Math.round(
        Math.min(
            VIEWER_BORDER_MAX_PX,
            Math.max(
                VIEWER_BORDER_MIN_PX,
                (phoneIsSideways() ? uprightWidth() : window.innerWidth) * 0.025
            )
        )
    );
}

function hoverOutlineEstimatePx() {
    return Math.max(6, Math.round(viewerBorderPx() * 0.3));
}

function labelClearancePx(height) {
    const fontPx = Math.max(11, Math.min(13, height * 0.12));
    const labelH = Math.ceil(fontPx * 1.2);
    return labelH + LABEL_GAP_PX + hoverOutlineEstimatePx() + LABEL_BREATH_PX;
}

function easeBezier(points, amount) {
    const [x1, y1, x2, y2] = points;
    const x = Math.max(0, Math.min(1, amount));
    if (x === 0 || x === 1) return x;
    const cx = 3 * x1;
    const bx = 3 * (x2 - x1) - cx;
    const ax = 1 - cx - bx;
    const cy = 3 * y1;
    const by = 3 * (y2 - y1) - cy;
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
}

function easeOpen(amount) {
    return easeBezier(OPEN_EASE_POINTS, amount);
}

function easeClose(amount) {
    return easeBezier(CLOSE_EASE_POINTS, amount);
}

function frameOpacityFor(phase, amount) {
    if (phase === 'opening' || phase === 'switching') return amount;
    if (phase === 'open') return 1;
    if (phase === 'closing') {
        if (amount < 0.55) return 1;
        return Math.max(0, 1 - (amount - 0.55) / 0.45);
    }
    return 0;
}

function easeInOut(amount) {
    const x = Math.max(0, Math.min(1, amount));
    return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
}

function lerpPose(from, to, amount) {
    return {
        x: from.x + (to.x - from.x) * amount,
        y: from.y + (to.y - from.y) * amount,
        scale: from.scale + (to.scale - from.scale) * amount,
    };
}

// Invert lerpPose so a mid-flight retarget (tile recycled → exit right)
// keeps the current pose at this amount and still lands on `to` at 1.
function startPoseFor(current, to, amount) {
    if (amount <= 0) return { ...current };
    if (amount >= 1) return { ...to };
    const inv = 1 - amount;
    return {
        x: (current.x - to.x * amount) / inv,
        y: (current.y - to.y * amount) / inv,
        scale: (current.scale - to.scale * amount) / inv,
    };
}

function fitInBox(aspectRatio, maxWidth, maxHeight) {
    const ratio = aspectRatio || 1;
    let width = maxWidth;
    let height = width / ratio;
    if (height > maxHeight) {
        height = maxHeight;
        width = height * ratio;
    }
    return { width, height };
}

// Phone search frames use the opened viewer's border / photo width at
// 1440×900. Header min-height is 70px and the menu ends a little lower;
// the first gallery row then starts HEADER_TO_ROW_GAP_PX under that.
const DESKTOP_VIEWER_W = 1440;
const DESKTOP_VIEWER_H = 900;
const DESKTOP_VIEWER_FIRST_TOP = 92;

function desktopViewerPhotoSize(aspect, hasDesc) {
    const ratio = aspect > 0 ? aspect : 1;
    const border = Math.round(Math.min(
        VIEWER_BORDER_MAX_PX,
        Math.max(VIEWER_BORDER_MIN_PX, DESKTOP_VIEWER_W * 0.025)
    ));
    const itemH = Math.min(
        ITEM_HEIGHT_MAX_PX,
        Math.max(ITEM_HEIGHT_MIN_PX, DESKTOP_VIEWER_W * (ITEM_HEIGHT_VW / 100))
    );
    const fontPx = Math.max(11, Math.min(13, itemH * 0.12));
    const clearance = Math.ceil(fontPx * 1.2) + LABEL_GAP_PX
        + Math.max(6, Math.round(border * 0.3)) + LABEL_BREATH_PX;
    const available = DESKTOP_VIEWER_H - DESKTOP_VIEWER_FIRST_TOP - clearance;
    const n = Math.max(1, Math.floor((available + clearance) / (itemH + clearance)));
    const gap = n <= 1
        ? clearance
        : Math.max(clearance, Math.round((available - n * itemH) / (n - 1)));
    const lastTop = DESKTOP_VIEWER_FIRST_TOP + (n - 1) * (itemH + gap);
    const topGap = Math.max(VIEWER_GAP_PX, clearance);
    const between = (lastTop - VIEWER_GAP_PX) - (DESKTOP_VIEWER_FIRST_TOP + itemH + topGap);
    const room = DESKTOP_VIEWER_H - VIEWER_GAP_PX * 2;
    const maxTotalH = Math.max(80, Math.min(room, between > 40 ? between : room));
    const panelW = Math.max(
        GALLERY_PANEL_MIN_PX,
        Math.min(GALLERY_PANEL_MAX_PX, Math.round(DESKTOP_VIEWER_W * 0.24))
    );
    const sideCost = hasDesc ? panelW + GALLERY_PANEL_GAP_PX : 0;
    const maxTotalW = Math.max(80, DESKTOP_VIEWER_W - VIEWER_GAP_PX * 2 - sideCost);
    const inner = fitInBox(
        ratio,
        Math.max(40, maxTotalW - border * 2),
        Math.max(40, maxTotalH - border * 2)
    );
    return { border, width: inner.width };
}

function frameBorderForWidth(photoWidth, aspect, hasDesc) {
    const desk = desktopViewerPhotoSize(aspect, hasDesc);
    if (!(desk.width > 0) || !(photoWidth > 0)) return 0;
    return Math.max(1, Math.round((desk.border / desk.width) * photoWidth));
}

// The largest photo that fits together with its border, which is as wide for
// that photo as it is on a computer.
function fitFramed(aspect, hasDesc, maxWidth, maxHeight) {
    const desk = desktopViewerPhotoSize(aspect, hasDesc);
    const ratio = desk.width > 0 ? desk.border / desk.width : 0;
    const width = Math.min(maxWidth / (1 + 2 * ratio), maxHeight / (1 / aspect + 2 * ratio));
    const border = Math.max(1, Math.round(width * ratio));
    const inner = fitInBox(
        aspect,
        Math.max(40, maxWidth - border * 2),
        Math.max(40, maxHeight - border * 2)
    );
    return { border, inner };
}

function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const swap = copy[i];
        copy[i] = copy[j];
        copy[j] = swap;
    }
    return copy;
}

function hasPlayedIntro() {
    if (!INTRO_PLAY_ONCE_PER_VISIT) return false;
    try {
        return sessionStorage.getItem(INTRO_STORAGE_KEY) === '1';
    } catch (err) {
        return introPlayedThisVisit;
    }
}

function markIntroPlayed() {
    introPlayedThisVisit = true;
    if (!INTRO_PLAY_ONCE_PER_VISIT) return;
    try {
        sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch (err) {
        // Private browsing can block sessionStorage. The memory flag still covers this tab.
    }
}

function readJpegMeta(buffer) {
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) {
        return { width: 0, height: 0, orientation: 1 };
    }
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let i = 2;
    let width = 0;
    let height = 0;
    let orientation = 1;
    while (i < data.length - 8) {
        if (data[i] !== 0xff) {
            i += 1;
            continue;
        }
        const marker = data[i + 1];
        if (marker === 0xda) break;
        if (marker === 0xd8 || marker === 0xd9) {
            i += 2;
            continue;
        }
        const seglen = view.getUint16(i + 2);
        if (marker >= 0xc0 && marker <= 0xc3 && seglen >= 7) {
            height = view.getUint16(i + 5);
            width = view.getUint16(i + 7);
        }
        if (marker === 0xe1 && seglen > 14) {
            const isExif =
                data[i + 4] === 0x45 &&
                data[i + 5] === 0x78 &&
                data[i + 6] === 0x69 &&
                data[i + 7] === 0x66;
            if (isExif) {
                const tiffStart = i + 10;
                const little = data[tiffStart] === 0x49;
                const ru16 = (offset) => view.getUint16(offset, little);
                const ru32 = (offset) => view.getUint32(offset, little);
                const if0 = tiffStart + ru32(tiffStart + 4);
                if (if0 + 2 < data.length) {
                    const count = ru16(if0);
                    for (let k = 0; k < count; k += 1) {
                        const off = if0 + 2 + k * 12;
                        if (off + 12 > data.length) break;
                        if (ru16(off) === 0x0112) orientation = ru16(off + 8);
                    }
                }
            }
        }
        i += 2 + seglen;
    }
    return { width, height, orientation };
}

function orientedJpegSize(meta) {
    const swap = meta.orientation >= 5 && meta.orientation <= 8;
    return swap
        ? { width: meta.height, height: meta.width }
        : { width: meta.width, height: meta.height };
}

function throwIfAborted(signal) {
    if (!signal?.aborted) return;
    throw new DOMException('Aborted', 'AbortError');
}

function imgFromBlob(blob, options = {}) {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    if (options.fetchPriority) img.fetchPriority = options.fetchPriority;
    const objectUrl = URL.createObjectURL(blob);
    img.src = objectUrl;
    const decoded =
        typeof img.decode === 'function'
            ? img.decode().catch(() => {})
            : new Promise((resolve) => {
                  img.onload = resolve;
                  img.onerror = resolve;
              });
    return decoded.then(() => ({ img, objectUrl }));
}

// Size the frame the way the browser paints the file. naturalWidth already
// includes EXIF orientation in current browsers. A tagged file that is still
// reported at its stored size is swapped, because orientations 5–8 are painted
// on their side.
function displayedJpegSize(meta, naturalWidth, naturalHeight) {
    const oriented = orientedJpegSize(meta);
    const swap = meta.orientation >= 5 && meta.orientation <= 8;
    const reportsStored = swap
        && naturalWidth === meta.width
        && naturalHeight === meta.height
        && (oriented.width !== meta.width || oriented.height !== meta.height);
    if (!reportsStored && naturalWidth > 0 && naturalHeight > 0) {
        return { width: naturalWidth, height: naturalHeight };
    }
    if (oriented.width > 0 && oriented.height > 0) return oriented;
    return { width: naturalWidth || 1, height: naturalHeight || 1 };
}

async function loadDecodedImage(src, options = {}) {
    if (!src) {
        return { img: null, objectUrl: '', aspectRatio: 1, src };
    }
    const { priority, signal } = options;
    throwIfAborted(signal);
    const fetchOptions = {};
    if (priority) fetchOptions.priority = priority;
    if (signal) fetchOptions.signal = signal;
    const response = await fetch(encodeURI(src), fetchOptions);
    throwIfAborted(signal);
    if (!response.ok) throw new Error(`${response.status} for ${src}`);
    const buffer = await response.arrayBuffer();
    throwIfAborted(signal);
    const meta = readJpegMeta(buffer);
    const blob = new Blob([buffer], { type: 'image/jpeg' });
    throwIfAborted(signal);
    const loaded = await imgFromBlob(blob, { fetchPriority: priority });
    if (signal?.aborted) {
        if (loaded.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
        throwIfAborted(signal);
    }
    const displayed = displayedJpegSize(
        meta,
        loaded.img.naturalWidth || 0,
        loaded.img.naturalHeight || 0
    );
    if (
        meta.orientation >= 5 &&
        meta.orientation <= 8 &&
        loaded.img.naturalWidth === meta.width &&
        loaded.img.naturalHeight === meta.height
    ) {
        loaded.img.style.imageOrientation = 'from-image';
    }
    const aspectRatio = displayed.width / displayed.height;
    return { ...loaded, aspectRatio, src };
}

function Clothing() {
    const navigate = useNavigate();
    const sectionRef = useRef(null);
    const searchBoardRef = useRef(null);

    useEffect(() => {
        const section = sectionRef.current;
        const searchBoard = searchBoardRef.current;
        if (!section || !searchBoard) return undefined;
        section.replaceChildren();
        const rowTitle = document.createElement('h2');
        rowTitle.className = 'row-title';
        rowTitle.textContent = SECTIONS[0].title;
        section.append(rowTitle);
        const marks = createSectionMarks();
        searchBoard.replaceChildren();
        // The rows, the order of the photos and the loading each have a file of
        // their own. What they need from here comes further down.
        const stream = createPhotoRows({
            section,
            takePhoto: (row, urgent, taken) => takePhoto(row, urgent, taken),
            returnPhoto: (photo, seen) => returnPhoto(photo, seen),
            onNewRow: (rowEl) => bindRow(rowEl),
            onStrip: (strip) => marks.join(strip),
            onSeen: (photo) => countSeen(photo.number),
            onLeave: (slot) => {
                if (slot === hoverSlot) dropHover(true);
                marks.leave(slot);
                if (!viewer) return;
                if (viewer.slot === slot) viewer.tileGone = true;
                viewer.departures.forEach((departure) => {
                    if (departure.slot === slot) departure.tileGone = true;
                });
            },
        });
        // Every photo in the rows, and the element of each row by its number.
        const { rows, tiles: pool } = stream;
        const deck = createSectionDecks([...PHOTO_BY_NUMBER.keys()], placeOfPhoto);

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const transitionMs = reducedMotion ? REDUCED_MOTION_VIEWER_MS : OPEN_TRANSITION_MS;
        section.style.setProperty('--stream-open-ms', `${transitionMs}ms`);
        section.style.setProperty('--stream-open-ease', OPEN_EASING);
        section.style.setProperty('--stream-close-ease', CLOSE_EASING);

        // Rows of the intro that haven't come in yet, and when they will.
        const introPlan = new Set();
        const introSchedule = [];
        let introTogether = false;
        let introElapsed = 0;
        let introLookedAt = 0;
        let allocatedRows = 0;
        let lastScrollY = 0;
        let lastScrollT = 0;
        let scrollSpeed = 0;
        let scrollDir = 1;
        let rafId = 0;
        let lookInTimer = 0;
        let running = false;
        let inView = true;
        let viewportWidth = 0;
        let itemHeight = 0;
        let rowGapPx = 0;
        let itemGap = ITEM_GAP_PX;
        let pageRowCount = 0;
        let restFirstTop = 0;
        let baseSpeed = 0;
        let cancelled = false;
        const galleryBands = [];
        const closingBands = [];
        let bandSyncAt = 0;
        const rowShift = (index) => galleryBands.reduce(
            (sum, band) => (band.row < index ? sum + band.height + rowGapPx : sum),
            0
        );
        // Desktop search: open photo bands, in the order they were opened.
        // Closing ones stay listed until their photo has flown home.
        const searchBands = [];
        const searchRowShift = (index) => searchBands.reduce(
            (sum, band) => (!band.closing && band.row < index ? sum + band.height + rowGapPx : sum),
            0
        );

        const overlay = document.createElement('div');
        overlay.className = 'stream-overlay';
        overlay.hidden = true;

        const headerEl = () =>
            section.parentElement
                ? section.parentElement.querySelector('.header-container')
                : null;
        const searchForm = section.parentElement
            ? section.parentElement.querySelector('.stream-search')
            : null;
        const searchInput = searchForm
            ? searchForm.querySelector('.stream-search-input')
            : null;
        const searchClear = searchForm
            ? searchForm.querySelector('.stream-search-clear')
            : null;
        const searchStatus = searchForm
            ? searchForm.querySelector('.stream-search-status')
            : null;
        const searchIndex = buildPhotoSearchIndex(STREAM_LIBRARY, photoInfo, EXCLUDED_PHOTOS);
        let searchActive = false;
        let searchBusy = false;
        let searchGen = 0;
        let searchQuery = '';
        let gallerySearchFading = false;
        let searchReturnQueued = false;
        const searchPool = [];
        const searchRows = [];
        let storedSectionHeight = '';

        const layoutRoot = () => (searchActive ? searchBoard : section);
        const activeRows = () => (searchActive ? searchRows : rows);

        const clipOverlayToHeader = () => {
            const header = headerEl();
            const top = header ? Math.ceil(header.getBoundingClientRect().bottom) : 0;
            overlay.style.top = `${Math.max(0, top)}px`;
        };

        const resetOverlayClip = () => {
            overlay.style.top = '';
        };

        const makeFlyer = () => {
            const root = document.createElement('div');
            root.className = 'stream-flyer';
            root.setAttribute('role', 'img');
            root.hidden = true;

            const body = document.createElement('div');
            body.className = 'stream-flyer-body';

            const frame = document.createElement('div');
            frame.className = 'stream-flyer-frame';

            const small = document.createElement('img');
            small.alt = '';
            small.draggable = false;
            small.className = 'stream-flyer-small';

            const large = document.createElement('img');
            large.alt = '';
            large.draggable = false;
            large.className = 'stream-flyer-large';
            body.append(frame, small, large);
            root.append(body);
            document.body.append(root);
            return { root, body, frame, small, large };
        };

        const flyers = [];
        const trackFlyer = (node) => {
            flyers.push(node);
            return node;
        };
        const homeFlyer = trackFlyer(makeFlyer());
        let activeFlyer = homeFlyer;

        // Nobody sees this one: a click on the photo or beside it closes it. It is for
        // keyboards and screen readers.
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'stream-close';
        closeBtn.textContent = 'Close photo';
        closeBtn.hidden = true;
        const cartMark = createCartMark('is-corner', () => (
            [panelTitle, panelYear, panelDetails, panelText, panelLinks]
        ));
        cartMark.el.hidden = true;

        // Sits outside the flyer so it does not scale with the opening photo.
        // pointer-events stay off, so taps on it reach the overlay underneath.
        const caption = document.createElement('div');
        caption.className = 'stream-caption';
        caption.hidden = true;
        caption.style.opacity = '0';
        const captionTitle = document.createElement('i');
        captionTitle.className = 'stream-caption-title';
        const captionYear = document.createElement('span');
        captionYear.className = 'stream-caption-year';
        caption.append(captionTitle, captionYear);

        // Gallery-wall text panel. Unlike the caption it takes pointer events,
        // so text in it can be selected.
        const panel = document.createElement('div');
        panel.className = 'stream-panel';
        panel.hidden = true;
        panel.style.opacity = '0';
        panel.style.setProperty('--panel-out-ms', `${GALLERY_TEXT_OUT_MS}ms`);
        const panelInner = document.createElement('div');
        panelInner.className = 'stream-panel-inner';
        const panelCopy = document.createElement('div');
        panelCopy.className = 'stream-panel-copy';
        const panelTitle = document.createElement('i');
        panelTitle.className = 'stream-panel-title';
        const panelYear = document.createElement('div');
        panelYear.className = 'stream-panel-year';
        const panelDetails = document.createElement('div');
        panelDetails.className = 'stream-panel-details';
        panelCopy.append(panelTitle, panelYear, panelDetails);
        const panelRule = document.createElement('div');
        panelRule.className = 'stream-panel-rule';
        const panelText = document.createElement('p');
        panelText.className = 'stream-panel-text';
        const panelLinks = document.createElement('div');
        panelLinks.className = 'stream-panel-links';
        panelLinks.hidden = true;
        panelInner.append(panelCopy, panelRule, panelText, panelLinks);
        panel.append(panelInner);

        document.body.append(overlay, closeBtn, cartMark.el, caption);
        if (GALLERY_PANEL_ENABLED) document.body.append(panel);

        const menuEl = section.parentElement
            ? section.parentElement.querySelector('.header-nav')
            : null;
        const fineHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        let pointerX = 0;
        let pointerY = 0;
        let pointerInside = false;
        let hoverSlot = null;
        const largeDecoded = new Map();
        const largeDecodedOrder = [];
        const largeInflight = new Map();
        let viewer = null;

        const opacityForSlot = (slot) => {
            if (!viewer) return null;
            if (slot === viewer.slot && !viewer.tileGone) return viewer.thumbOpacity;
            const departing = viewer.departures.find((item) => item.slot === slot);
            return departing && !departing.tileGone ? departing.thumbOpacity : null;
        };

        let scrollLockY = null;
        let scrollLockPad = '';
        let suppressScroll = false;
        let postCloseFrame = 0;
        // While a photo is open the rows keep the size they have. A change of the
        // window in that time is caught up on afterwards.
        let layoutHeld = false;
        let resizeMissed = false;
        // How the page was held when the rows got their size, and how big it was
        // when the opened photo got its place.
        let rowsMadeFor = '';
        let viewerMadeFor = '';
        const howHeld = () => [
            window.innerWidth < MOBILE_BREAKPOINT_PX,
            window.innerWidth > window.innerHeight,
            phoneIsSideways(),
        ].join();
        const pageSize = () => `${window.innerWidth} ${Math.round(viewHeight())}`;
        let deferredFlyers = [];
        let streamOriginY = 0;
        let viewOriginX = 0;
        let viewOriginY = 0;
        const cacheStreamOrigin = () => {
            const rect = layoutRoot().getBoundingClientRect();
            viewOriginX = rect.left;
            viewOriginY = rect.top;
            streamOriginY = rect.top + pageScroll();
        };
        const viewportPan = () => {
            if (window.innerWidth >= MOBILE_BREAKPOINT_PX) return 0;
            const viewport = window.visualViewport;
            return viewport ? Math.max(0, viewport.offsetTop || 0) : 0;
        };
        const applyHeaderRowGap = () => {
            const header = headerEl();
            if (!header) {
                section.style.marginTop = '';
                return;
            }
            const headerBox = header.getBoundingClientRect();
            const pan = viewportPan();
            let chromeBottom = headerBox.top - pan;
            const logo = header.querySelector('.header-logo');
            if (logo) {
                chromeBottom = Math.max(chromeBottom, logo.getBoundingClientRect().bottom - pan);
            }
            if (menuEl) {
                chromeBottom = Math.max(chromeBottom, menuEl.getBoundingClientRect().bottom - pan);
            }
            if (searchForm) {
                chromeBottom = Math.max(chromeBottom, searchForm.getBoundingClientRect().bottom - pan);
            }
            if (searchStatus && !searchStatus.hidden) {
                chromeBottom = Math.max(chromeBottom, searchStatus.getBoundingClientRect().bottom - pan);
            }
            chromeBottom = Math.max(0, chromeBottom);
            // Gallery keeps the 24px header gap. Search results sit one
            // mobile photo-gap below the status line itself, not below the
            // header's extra padding, and not including the keyboard pan.
            let belowChrome = HEADER_TO_ROW_GAP_PX;
            const headerPinned = window.innerWidth < MOBILE_BREAKPOINT_PX;
            const statusShown = headerPinned && searchActive && searchStatus && !searchStatus.hidden;
            if (statusShown) {
                chromeBottom = Math.max(0, searchStatus.getBoundingClientRect().bottom - pan);
                belowChrome = mobilePhotoGapPx();
            } else if (headerPinned) {
                belowChrome = 24;
            }
            let margin;
            if (headerPinned) {
                margin = Math.round(chromeBottom + belowChrome);
            } else {
                // Measured against the header itself so scroll position and
                // scroll lock (header above the viewport) don't change it.
                let chromeBelowHeader = headerBox.top - headerBox.bottom;
                [logo, menuEl, searchForm, searchStatus && !searchStatus.hidden ? searchStatus : null]
                    .forEach((el) => {
                        if (!el) return;
                        chromeBelowHeader = Math.max(
                            chromeBelowHeader,
                            el.getBoundingClientRect().bottom - headerBox.bottom
                        );
                    });
                margin = Math.round(chromeBelowHeader + belowChrome);
            }
            const marginStr = margin ? `${margin}px` : '';
            if (searchActive) {
                section.style.marginTop = '0px';
                searchBoard.style.marginTop = marginStr;
            } else {
                section.style.marginTop = marginStr;
                searchBoard.style.marginTop = '0px';
            }
        };

        const fitRowsToViewport = (firstTop) => {
            const minGap = labelClearancePx(itemHeight);
            if (window.innerWidth < MOBILE_BREAKPOINT_PX || phoneIsSideways()) {
                const gap = phoneIsSideways()
                    ? Math.max(minGap, Math.round(itemHeight * SIDEWAYS_ROW_GAP))
                    : minGap;
                const room = Math.max(itemHeight, viewHeight() - firstTop);
                const stride = itemHeight + gap;
                return {
                    gap,
                    count: Math.max(1, Math.ceil((room + gap) / stride)),
                };
            }
            const available = viewHeight() - firstTop - minGap;
            if (!(itemHeight > 0) || available < itemHeight) {
                return { gap: minGap, count: 1 };
            }
            const n = Math.max(
                1,
                Math.floor((available + minGap) / (itemHeight + minGap))
            );
            if (n <= 1) return { gap: minGap, count: 1 };
            let gap = Math.round((available - n * itemHeight) / (n - 1));
            gap = Math.max(minGap, gap);
            const used = n * itemHeight + (n - 1) * gap;
            if (used > available && gap > minGap) gap -= 1;
            return { gap, count: n };
        };

        const applyLayoutMetrics = () => {
            rowsMadeFor = howHeld();
            const mobile = window.innerWidth < MOBILE_BREAKPOINT_PX;
            viewportWidth = mobile
                ? layoutWidth
                : (section.clientWidth || window.innerWidth);
            const sizedFor = phoneIsSideways() ? uprightWidth() : window.innerWidth;
            itemHeight = clampItemHeight(mobile && !phoneIsSideways() ? layoutWidth : sizedFor);
            itemGap = phoneIsSideways() ? Math.round(itemHeight * SIDEWAYS_GAP) : ITEM_GAP_PX;
            applyHeaderRowGap();
            cacheStreamOrigin();
            restFirstTop = Math.max(0, Math.round(streamOriginY));
            const fitted = fitRowsToViewport(restFirstTop);
            rowGapPx = fitted.gap;
            pageRowCount = fitted.count;
            baseSpeed = itemHeight * ROW_SPEED_HEIGHTS_PER_SECOND;
            section.style.setProperty('--stream-item-height', `${itemHeight}px`);
            section.style.setProperty('--stream-row-gap', `${rowGapPx}px`);
            searchBoard.style.setProperty('--stream-item-height', `${itemHeight}px`);
            searchBoard.style.setProperty('--stream-row-gap', `${rowGapPx}px`);
        };

        const stridePx = () => itemHeight + rowGapPx;
        // Section Y of row i, including every open band (and its gap) above it.
        const rowTopPx = (index) => index * stridePx() + rowShift(index);
        // Viewport Y of that same row. Bands are empty on desktop, so this
        // matches the old index * stride there.
        const rowTopInView = (index) => viewOriginY + rowTopPx(index);
        const pageScroll = () =>
            scrollLockY == null ? window.scrollY || window.pageYOffset || 0 : scrollLockY;
        // On phones, size from the layout height captured when the width last
        // changed. The keyboard and Safari's toolbar change visualViewport
        // height only, and must not reflow rows or open photos.
        let layoutWidth = window.innerWidth;
        let layoutHeight = window.innerHeight;
        const viewHeight = () => {
            if (window.innerWidth < MOBILE_BREAKPOINT_PX) return layoutHeight;
            const viewport = window.visualViewport;
            if (viewport && viewport.height) return viewport.height;
            return window.innerHeight;
        };

        const visibleBounds = (margin = 0) => {
            // Viewport coordinates of row 0 — not document Y + scroll. Mixing
            // those after body scroll-lock was mounting the top-of-page rows
            // while the user was looking further down. Open bands push later
            // rows down, so the index is found from rowTopInView, not stride alone.
            cacheStreamOrigin();
            // On mobile the header is pinned, so rows fully behind it are
            // above the content area. Desktop still starts at the viewport top.
            const viewTop = (window.innerWidth < MOBILE_BREAKPOINT_PX ? chromeBottomPx() : 0) - margin;
            const viewBottom = viewHeight() + margin;
            const stride = stridePx();
            if (!(stride > 0)) return { first: 0, last: 0 };
            const extent = itemHeight + labelClearancePx(itemHeight);
            let hi = Math.max(8, allocatedRows + 2);
            while (rowTopInView(hi) < viewBottom && hi < 4000) hi += 40;
            let lo = 0;
            let bound = hi;
            while (lo < bound) {
                const mid = (lo + bound) >> 1;
                if (rowTopInView(mid) + extent <= viewTop) lo = mid + 1;
                else bound = mid;
            }
            let first = lo;
            if (first > 0 && rowTopInView(first) >= viewBottom) first -= 1;
            let last = first;
            while (last < hi && rowTopInView(last + 1) < viewBottom) last += 1;
            return { first: Math.max(0, first), last: Math.max(0, last) };
        };

        const pageIsZoomed = () => {
            const viewport = window.visualViewport;
            return !!(viewport && Math.abs(viewport.scale - 1) > 0.01);
        };

        const blockTouchScroll = (event) => {
            event.preventDefault();
        };

        const lockScroll = () => {
            if (scrollLockY != null) return;
            // Measure before hiding overflow: once the scrollbar is gone the
            // layout viewport gets wider and a centered header would jump.
            // A reserved gutter (scrollbar-gutter: stable) keeps its width.
            const reserved = String(
                getComputedStyle(document.documentElement).scrollbarGutter || ''
            ).startsWith('stable');
            const gutter = reserved
                ? 0
                : Math.max(0, window.innerWidth - document.documentElement.clientWidth);
            scrollLockY = window.scrollY || window.pageYOffset || 0;
            scrollLockPad = document.body.style.paddingRight;
            document.body.style.position = 'fixed';
            document.body.style.top = `-${scrollLockY}px`;
            document.body.style.left = '0';
            document.body.style.right = '0';
            document.body.style.width = '100%';
            document.body.style.paddingRight = `${gutter}px`;
            document.documentElement.style.overflow = 'hidden';
            document.addEventListener('touchmove', blockTouchScroll, { passive: false });
            cacheStreamOrigin();
            layoutHeld = true;
        };

        const unlockScroll = () => {
            document.removeEventListener('touchmove', blockTouchScroll);
            if (scrollLockY == null) return;
            const y = scrollLockY;
            suppressScroll = true;
            document.body.style.position = '';
            document.body.style.top = '';
            document.body.style.left = '';
            document.body.style.right = '';
            document.body.style.width = '';
            document.body.style.paddingRight = scrollLockPad;
            scrollLockPad = '';
            document.documentElement.style.overflow = '';
            document.documentElement.scrollTop = y;
            document.body.scrollTop = y;
            window.scrollTo(notch, y);
            scrollLockY = null;
            cacheStreamOrigin();
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        suppressScroll = false;
                    });
                });
            });
        };

        // The size of everything in the rows, for photoRows.js.
        const fitStream = () => stream.setSize({
            width: viewportWidth,
            height: itemHeight,
            gap: itemGap,
            notch,
            speed: baseSpeed,
        });

        const widthPerPhoto = () => itemHeight * AVERAGE_ASPECT + itemGap;
        // How many photos it takes to fill a row from side to side.
        const photosAcross = () => Math.ceil((viewportWidth + itemGap) / widthPerPhoto()) + 1;
        // How many a row holds together with those waiting beside the screen.
        const photosPerRow = () => Math.ceil(
            (viewportWidth + stream.spareWidth()) / widthPerPhoto()
        );

        const photoKey = (item) => (item && (item.src || item.id)) || '';

        const aspectFor = (item) => ASPECT_BY_NUMBER.get(item?.number) || AVERAGE_ASPECT;

        const isLoaded = (number) => loader.has(number);

        // False once a photo has left the rows.
        const slotIsLive = (slot) => !!(slot && slot.strip && rows[slot.row]);

        const slotHasLoadedPhoto = (slot) => !!slot?.spec?.img?.naturalWidth;

        // Photos that are open somewhere on the page stay out of the rows.
        const openPhotos = () => {
            const open = new Set();
            const add = ({ spec }) => {
                if (spec) open.add(spec.number);
            };
            if (viewer) {
                add(viewer);
                viewer.departures.forEach(add);
            }
            galleryBands.forEach(add);
            closingBands.forEach(add);
            return open;
        };

        // A row with an open photo stays, so the photo can go home to it.
        const rowIsNeeded = (index) => (
            (!!viewer && (
                viewer.homeRow === index
                || viewer.departures.some((departure) => departure.homeRow === index)
            ))
            || galleryBands.some((band) => band.row === index)
            || closingBands.some((band) => band.row === index)
        );

        // The row waiting furthest from the screen gives up its photos.
        const giveUpRow = (except) => {
            let furthest = null;
            let most = 1;
            stream.indexes().forEach((index) => {
                if (index === except || rowIsNeeded(index)) return;
                const away = Math.max(shownFrom - index, index - shownTo);
                if (away <= most) return;
                furthest = index;
                most = away;
            });
            if (furthest === null) return false;
            stream.close(furthest);
            return true;
        };

        // A huge screen can have room for more photos than there are. Then one
        // that is far enough away hangs a second time.
        const secondCopy = (row) => {
            const far = pool.filter((slot) => Math.abs(slot.row - row) >= COPY_ROWS_APART);
            if (!far.length) return null;
            const { spec } = far[Math.floor(Math.random() * far.length)];
            return { ...spec, img: spec.img.cloneNode(), copy: true };
        };

        const takePhoto = (row, urgent, taken) => {
            const open = openPhotos();
            const near = stream.neighbors(row);
            const isReady = (number) => loader.has(number) && !open.has(number);
            const wish = {
                row: [...taken.map((photo) => photo.number).reverse(), ...near.row],
                beside: near.beside,
                anything: urgent,
            };
            let number = deck.take(row, isReady, wish);
            while (number === null && urgent && !hasSection(row) && giveUpRow(row)) {
                number = deck.take(row, isReady, wish);
            }
            if (number !== null) return loader.get(number);
            return urgent && !loader.busy() ? secondCopy(row) : null;
        };

        const returnPhoto = (photo, seen) => {
            if (!photo.copy) deck.putBack(photo.number, seen);
        };

        // The next visit goes on where this one ends.
        const rememberPhotos = () => {
            const unseen = [];
            const seen = [];
            pool.forEach((slot) => {
                if (!slot.spec.copy) (slot.seen ? seen : unseen).push(slot.spec.number);
            });
            deck.remember(unseen, seen);
        };

        // An opened photo gets the connection first.
        const bigPhotoLoads = () => (
            galleryBands.some((band) => band.largeLoading)
            || (!!viewer && viewer.phase !== 'closing' && !viewer.largeReady)
        );

        const loader = createPhotoLoader({
            nextPhoto: (isWanted) => {
                const onPhone = window.innerWidth < MOBILE_BREAKPOINT_PX;
                // A row that drifts in starts with a few photos, any other needs them all.
                const ready = introPlan.size ? INTRO_PHOTOS + 2 : photosAcross();
                const number = deck.first(isWanted, onPhone ? PHONE_LOAD_AHEAD : undefined, ready);
                return number === null ? null : PHOTO_BY_NUMBER.get(number);
            },
            places: () => (bigPhotoLoads() ? LOAD_AT_ONCE_WHILE_OPENING : LOAD_AT_ONCE),
            onLoad: () => onPhotoLoaded(),
        });

        // The enlarged mobile photo is a separate copy. Its source slot stays
        // in the row at opacity 0 until the copy lands, or until it has left the
        // screen.
        const sourceBandHidden = (slot) => {
            if (slot?.search) return searchBands.some((band) => band.slot === slot);
            if (!slot || !slot.spec) return false;
            const key = photoKey(slot.spec);
            if (!key) return false;
            const match = (band) => band.slot === slot && band.key === key;
            return galleryBands.some(match) || closingBands.some(match);
        };

        // A photo in the rows moves with its strip. Only search results are put
        // in their place one by one.
        const paint = (slot) => {
            if (!slot?.el) return;
            if (slot.search) {
                const transform = `translate3d(${slot.x}px, 0, 0)`;
                if (slot.paintedTransform !== transform) {
                    slot.paintedTransform = transform;
                    slot.el.style.transform = transform;
                }
            } else if (gallerySearchFading) {
                // The search is fading the photos right now.
                return;
            }
            const held = sourceBandHidden(slot) ? 0 : opacityForSlot(slot);
            const opacity = held === null ? 1 : held;
            if (slot.paintedOpacity === opacity) return;
            slot.paintedOpacity = opacity;
            slot.el.style.opacity = String(opacity);
        };

        const revealSlot = (slot) => {
            if (!slot?.el) return;
            slot.paintedOpacity = 1;
            slot.el.style.opacity = '1';
            paint(slot);
        };

        const getCachedLarge = (spec) => {
            const key = spec?.srcFull;
            if (!key || !largeDecoded.has(key)) return null;
            const index = largeDecodedOrder.indexOf(key);
            if (index >= 0) {
                largeDecodedOrder.splice(index, 1);
                largeDecodedOrder.push(key);
            }
            return largeDecoded.get(key).img;
        };

        const largeKeyInUse = (key) => {
            if (!key) return false;
            if (viewer?.spec?.srcFull === key) return true;
            if (viewer?.departures?.some((dep) => dep.spec?.srcFull === key)) return true;
            if (galleryBands.some((band) => band.largeOn && band.spec?.srcFull === key)) return true;
            if (searchBands.some((band) => band.spec?.srcFull === key)) return true;
            const loaded = largeDecoded.get(key);
            const src = loaded?.img?.src;
            if (!src) return false;
            return flyers.some((node) => node.large && node.large.src === src);
        };

        const trimLargeCache = () => {
            while (largeDecodedOrder.length > LARGE_CACHE_LIMIT) {
                const victim = largeDecodedOrder.find((key) => !largeKeyInUse(key));
                if (!victim) break;
                const index = largeDecodedOrder.indexOf(victim);
                if (index >= 0) largeDecodedOrder.splice(index, 1);
                const loaded = largeDecoded.get(victim);
                largeDecoded.delete(victim);
                if (loaded?.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
            }
        };

        const rememberLarge = (key, loaded) => {
            if (!key || !loaded?.img) return;
            if (largeDecoded.has(key)) {
                const index = largeDecodedOrder.indexOf(key);
                if (index >= 0) largeDecodedOrder.splice(index, 1);
            }
            largeDecoded.set(key, loaded);
            largeDecodedOrder.push(key);
            trimLargeCache();
        };

        const abortOtherLarges = (keepKey) => {
            largeInflight.forEach((load, key) => {
                if (key === keepKey) return;
                if (load.reason === 'open' && viewer?.spec?.srcFull === key) return;
                if (galleryBands.some((band) => (
                    band.spec?.srcFull === key && (band.largeOn || band.largeLoading)
                ))) return;
                if (searchBands.some((band) => band.spec?.srcFull === key)) return;
                load.controller.abort();
                largeInflight.delete(key);
            });
        };

        const loadLarge = (spec, { priority = 'low', reason = 'preload' } = {}) => {
            const key = spec?.srcFull;
            if (!key) return Promise.resolve(null);
            const cached = getCachedLarge(spec);
            if (cached) return Promise.resolve(cached);
            const existing = largeInflight.get(key);
            if (existing) {
                if (priority === 'high' && existing.priority !== 'high') existing.priority = 'high';
                return existing.promise;
            }
            const controller = new AbortController();
            const promise = loadDecodedImage(key, { priority, signal: controller.signal })
                .then((loaded) => {
                    if (largeInflight.get(key)?.controller !== controller) return null;
                    largeInflight.delete(key);
                    rememberLarge(key, loaded);
                    return loaded?.img || null;
                })
                .catch((err) => {
                    if (largeInflight.get(key)?.controller === controller) {
                        largeInflight.delete(key);
                    }
                    if (err?.name === 'AbortError') return null;
                    return null;
                });
            largeInflight.set(key, { promise, controller, priority, reason });
            return promise;
        };

        const scheduleLarge = (spec, reason) => {
            if (!spec?.srcFull || cancelled) return;
            // Where the mouse only rests, the rows get their photos first.
            if (reason === 'hover' && loader.busy()) return;
            abortOtherLarges(spec.srcFull);
            loadLarge(spec, { priority: reason === 'hover' ? 'low' : 'high', reason });
        };

        const lookaheadRows = () => {
            const screens =
                scrollSpeed > FAST_SCROLL_PX_PER_SEC ? FAST_SCROLL_SCREENS : LOOKAHEAD_SCREENS;
            return Math.max(1, Math.ceil(viewHeight() / Math.max(1, stridePx()))) * screens;
        };

        const rectsOverlap = (a, b) =>
            a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

        const obstructionBoxes = (layout) => {
            const border = layout.border || 0;
            const boxes = [
                {
                    left: layout.endLeft - border,
                    top: layout.endTop - border,
                    right: layout.endLeft + layout.inner.width + border,
                    bottom: layout.endTop + layout.inner.height + border,
                },
            ];
            if (layout.panel) {
                boxes.push({
                    left: layout.panel.left,
                    top: layout.panel.top,
                    right: layout.panel.left + layout.panel.width,
                    bottom: layout.panel.top + layout.panel.height,
                });
            }
            return boxes;
        };

        const rowFadeBox = (index) => {
            const top = rowTopInView(index);
            const outline = hoverOutlineEstimatePx();
            const clearance = labelClearancePx(itemHeight);
            const width = viewportWidth || window.innerWidth;
            return {
                left: viewOriginX,
                top: top - outline,
                right: viewOriginX + width,
                bottom: top + itemHeight + clearance,
            };
        };

        const hiddenRowsFor = (layout) => {
            const hidden = new Set();
            if (!layout) return hidden;
            cacheStreamOrigin();
            const boxes = obstructionBoxes(layout);
            const viewH = viewHeight();
            const check = (index) => {
                const box = rowFadeBox(index);
                if (box.bottom <= 0 || box.top >= viewH) return;
                if (boxes.some((other) => rectsOverlap(box, other))) hidden.add(index);
            };
            if (searchActive) {
                searchRows.forEach((row, index) => {
                    if (row) check(index);
                });
                return hidden;
            }
            // Goes by the places of the rows: some may still have to come in.
            const { first, last } = visibleBounds();
            for (let index = Math.max(0, first - 1); index <= last + 1; index += 1) check(index);
            return hidden;
        };

        const rowStaysVisible = (rowIndex) =>
            !!viewer && !(viewer.hiddenRows && viewer.hiddenRows.has(rowIndex));

        const applyRows = (amount) => {
            const hidden = viewer && viewer.hiddenRows ? viewer.hiddenRows : null;
            activeRows().forEach((row, index) => {
                if (!row) return;
                const stay = !hidden || !hidden.has(index);
                const targetOpacity = viewer && !stay ? 0 : 1;
                const opacity = 1 + (targetOpacity - 1) * amount;
                const opacityStr = String(opacity);
                if (row.dataset.opacity !== opacityStr) {
                    row.dataset.opacity = opacityStr;
                    row.style.opacity = opacityStr;
                }
                const blocked = opacity < 0.2;
                const blockedFlag = blocked ? '1' : '0';
                if (row.dataset.blocked !== blockedFlag) {
                    row.dataset.blocked = blockedFlag;
                }
                const z = viewer && stay ? '2' : '';
                if (row.style.zIndex !== z) row.style.zIndex = z;
                const pointerEvents = blocked ? 'none' : '';
                if (row.style.pointerEvents !== pointerEvents) {
                    row.style.pointerEvents = pointerEvents;
                }
            });
            const open = amount > 0.02 || !!(viewer && viewer.phase === 'closing');
            section.classList.toggle('is-viewer-open', open && !searchActive);
            searchBoard.classList.toggle('is-viewer-open', open && searchActive);
        };

        const viewerAspect = (spec, slot) => {
            if (spec?.aspectRatio) return spec.aspectRatio;
            if (spec?.number != null && ASPECT_BY_NUMBER.has(spec.number)) {
                return ASPECT_BY_NUMBER.get(spec.number);
            }
            if (slot?.width && itemHeight) return slot.width / itemHeight;
            return 1;
        };

        // The panel sits beside the photo on wide screens and below it on
        // narrow ones; either way its room comes out of the viewer's box.
        const panelBeside = () =>
            GALLERY_PANEL_ENABLED
            && window.innerWidth >= GALLERY_SIDE_MIN_PX
            && viewHeight() >= 500;

        const panelWidthPx = () =>
            Math.max(
                GALLERY_PANEL_MIN_PX,
                Math.min(GALLERY_PANEL_MAX_PX, Math.round(window.innerWidth * 0.24))
            );

        const bottomReservePx = () => {
            if (!GALLERY_PANEL_ENABLED) return CAPTION_RESERVE_PX;
            return panelBeside() ? 0 : GALLERY_BELOW_GAP_PX + GALLERY_BELOW_PX;
        };

        const panelGeometry = (box) => {
            if (!GALLERY_PANEL_ENABLED) return null;
            const { beside, hasDesc, groupLeft, border, inner, endLeft, endTop, bandBottom } = box;
            if (beside) {
                if (!hasDesc) {
                    const frameLeft = endLeft - border;
                    const maxWidth = Math.max(80, frameLeft - GALLERY_PANEL_GAP_PX - 8);
                    return {
                        beside: true,
                        compact: true,
                        frameLeft,
                        maxWidth,
                        left: Math.max(8, frameLeft - GALLERY_PANEL_GAP_PX - maxWidth),
                        top: endTop - border,
                        width: maxWidth,
                        height: inner.height + border * 2,
                    };
                }
                // Spans the photo's height; the text inside sits at the bottom.
                return {
                    beside: true,
                    left: groupLeft,
                    top: endTop - border,
                    width: panelWidthPx(),
                    height: inner.height + border * 2,
                };
            }
            const side = 16;
            const top = endTop + inner.height + border + GALLERY_BELOW_GAP_PX;
            return {
                beside: false,
                left: side,
                top,
                width: Math.max(80, window.innerWidth - side * 2 - PANEL_INK_PAD_PX),
                height: Math.max(80, (bandBottom || viewHeight()) - top),
            };
        };

        const chromeBottomPx = () => {
            const header = headerEl();
            if (!header) return 0;
            let bottom = header.getBoundingClientRect().bottom;
            const logo = header.querySelector('.header-logo');
            if (logo) bottom = Math.max(bottom, logo.getBoundingClientRect().bottom);
            if (menuEl) {
                const box = menuEl.getBoundingClientRect();
                if (box.height > 1) bottom = Math.max(bottom, box.bottom);
            }
            if (searchForm) bottom = Math.max(bottom, searchForm.getBoundingClientRect().bottom);
            if (searchStatus && !searchStatus.hidden) {
                bottom = Math.max(bottom, searchStatus.getBoundingClientRect().bottom);
            }
            return Math.ceil(bottom);
        };

        const layoutViewerStacked = (spec, slot) => {
            const aspect = viewerAspect(spec, slot);
            const hasDesc = photoHasDescription(spec);
            const border = viewerBorderPx();
            const side = 16;
            const headerBottom = chromeBottomPx();
            const minPanel = 120;
            const roomBelow = viewHeight() - headerBottom - 8 - GALLERY_BELOW_GAP_PX - minPanel;
            const maxFrameW = Math.max(80, window.innerWidth - side * 2);
            const maxFrameH = Math.max(80, Math.min(viewHeight() * 0.6, roomBelow));
            const inner = fitInBox(
                aspect,
                Math.max(40, maxFrameW - border * 2),
                Math.max(40, maxFrameH - border * 2)
            );
            const totalW = inner.width + border * 2;
            const totalH = inner.height + border * 2;
            const frameLeft = (window.innerWidth - totalW) / 2;
            const endLeft = frameLeft + border;
            const endTop = Math.ceil(Math.max(side, headerBottom + 8) + border);
            return {
                border,
                inner,
                totalW,
                totalH,
                endLeft,
                endTop,
                centerLeft: endLeft,
                standardEndTop: endTop,
                hasDesc,
                panel: panelGeometry({
                    beside: false,
                    hasDesc,
                    groupLeft: frameLeft,
                    border,
                    inner,
                    endLeft,
                    endTop,
                    bandBottom: viewHeight(),
                }),
            };
        };

        // A phone held sideways has no height to spare for text under the
        // photo, so the photo takes the full height and the text sits beside
        // it, the way it does on a computer.
        const layoutViewerSideways = (spec, slot) => {
            const hasDesc = photoHasDescription(spec);
            const edge = 12;
            const top = Math.max(edge, chromeBottomPx() + 8);
            const textRoom = hasDesc ? edge + panelWidthPx() + GALLERY_PANEL_GAP_PX : 0;
            // Without a description the photo stays centered, and the title
            // needs its own column to the left of it.
            const sideRoom = hasDesc ? textRoom + edge : (120 + GALLERY_PANEL_GAP_PX + 8) * 2;
            const { border, inner } = fitFramed(
                viewerAspect(spec, slot),
                hasDesc,
                window.innerWidth - sideRoom,
                viewHeight() - top - edge
            );
            const totalW = inner.width + border * 2;
            const totalH = inner.height + border * 2;
            const spare = window.innerWidth - textRoom - edge - totalW;
            const groupLeft = edge + Math.max(0, spare) / 2;
            const frameLeft = hasDesc
                ? groupLeft + panelWidthPx() + GALLERY_PANEL_GAP_PX
                : (window.innerWidth - totalW) / 2;
            const endLeft = frameLeft + border;
            const endTop = Math.round(top + Math.max(0, viewHeight() - top - edge - totalH) / 2 + border);
            return {
                border,
                inner,
                totalW,
                totalH,
                endLeft,
                endTop,
                centerLeft: endLeft,
                standardEndTop: endTop,
                hasDesc,
                panel: panelGeometry({
                    beside: true,
                    hasDesc,
                    groupLeft,
                    border,
                    inner,
                    endLeft,
                    endTop,
                    bandBottom: viewHeight(),
                }),
            };
        };

        const layoutViewer = (spec, slot) => {
            if (phoneIsSideways() && window.innerWidth >= MOBILE_BREAKPOINT_PX) {
                return layoutViewerSideways(spec, slot);
            }
            if (GALLERY_PANEL_ENABLED && !panelBeside()) return layoutViewerStacked(spec, slot);
            const aspect = viewerAspect(spec, slot);
            const reserve = bottomReservePx();
            const beside = panelBeside();
            const hasDesc = photoHasDescription(spec);
            const sidePanel = beside && hasDesc;
            const sideCost = sidePanel ? panelWidthPx() + GALLERY_PANEL_GAP_PX : 0;
            const seedBorder = viewerBorderPx();
            let border = seedBorder;
            const firstTop = restFirstTop;
            const count = Math.max(1, pageRowCount);
            const lastTop = firstTop + (count - 1) * stridePx();
            const topGap = Math.max(VIEWER_GAP_PX, labelClearancePx(itemHeight));
            const bottomGap = VIEWER_GAP_PX;
            const gapTop = firstTop + itemHeight + topGap;
            const gapBottom = lastTop - bottomGap;
            const visibleTop = Math.max(gapTop, topGap);
            const visibleBottom = Math.min(gapBottom, viewHeight() - bottomGap);
            const betweenRows = visibleBottom - visibleTop;
            const room = viewHeight() - VIEWER_GAP_PX * 2;
            const maxTotalH = Math.max(
                80,
                Math.min(room, betweenRows > 40 ? betweenRows : room) - reserve
            );
            const maxTotalW = Math.max(
                80,
                window.innerWidth - VIEWER_GAP_PX * 2 - sideCost
            );
            let inner = fitInBox(
                aspect,
                Math.max(40, maxTotalW - border * 2),
                Math.max(40, maxTotalH - border * 2)
            );
            const ratioBorder = frameBorderForWidth(inner.width, aspect, hasDesc);
            if (ratioBorder && Math.abs(ratioBorder - seedBorder) > 1) {
                border = ratioBorder;
                inner = fitInBox(
                    aspect,
                    Math.max(40, maxTotalW - border * 2),
                    Math.max(40, maxTotalH - border * 2)
                );
            }
            const totalW = inner.width + border * 2;
            const totalH = inner.height + border * 2;
            const groupLeft = Math.max(
                VIEWER_GAP_PX,
                (window.innerWidth - (totalW + sideCost)) / 2
            );
            const centerLeft = (window.innerWidth - inner.width) / 2;
            const endLeft = sidePanel ? groupLeft + sideCost + border : centerLeft;
            let standardEndTop = visibleTop + Math.max(0, maxTotalH - totalH) / 2 + border;
            const minEndTop = Math.ceil(
                Math.max(VIEWER_GAP_PX, headerEl()?.getBoundingClientRect().bottom || 0)
                + border
            );
            const maxEndTop = Math.floor(
                viewHeight() - inner.height - VIEWER_GAP_PX - border - reserve
            );
            standardEndTop = Math.max(minEndTop, Math.min(standardEndTop, maxEndTop));

            const buildLayout = (endTop) => ({
                border,
                inner,
                totalW,
                totalH,
                endLeft,
                endTop,
                centerLeft,
                standardEndTop,
                hasDesc,
                panel: panelGeometry({
                    beside,
                    hasDesc,
                    groupLeft,
                    border,
                    inner,
                    endLeft,
                    endTop,
                    bandBottom: viewHeight() - VIEWER_GAP_PX,
                }),
            });

            cacheStreamOrigin();
            const viewH = viewHeight();
            const headerBottom = Math.ceil(headerEl()?.getBoundingClientRect().bottom || 0);
            const minBoxTop = Math.max(VIEWER_GAP_PX, headerBottom);
            const stride = stridePx();
            const firstIndex = Math.max(0, Math.floor((0 - viewOriginY) / Math.max(1, stride)) - 2);
            const fadeIndexes = [];
            for (let index = firstIndex; index < firstIndex + 24; index += 1) {
                fadeIndexes.push(index);
            }

            const layoutFits = (layout) =>
                obstructionBoxes(layout).every(
                    (box) =>
                        box.top >= minBoxTop - 0.5
                        && box.bottom <= viewH + 0.5
                        && box.left >= -0.5
                        && box.right <= window.innerWidth + 0.5
                );

            const countFades = (layout) => {
                const boxes = obstructionBoxes(layout);
                let n = 0;
                for (let i = 0; i < fadeIndexes.length; i += 1) {
                    const box = rowFadeBox(fadeIndexes[i]);
                    if (box.bottom <= 0 || box.top >= viewH) continue;
                    if (boxes.some((other) => rectsOverlap(box, other))) n += 1;
                }
                return n;
            };

            const gapAboveRowBelow = (layout) => {
                const frameBottom = layout.endTop + layout.inner.height + layout.border;
                const boxes = obstructionBoxes(layout);
                let nearest = Infinity;
                for (let i = 0; i < fadeIndexes.length; i += 1) {
                    const index = fadeIndexes[i];
                    const top = rowTopInView(index);
                    if (top + itemHeight <= 0 || top >= viewH) continue;
                    const box = rowFadeBox(index);
                    if (boxes.some((other) => rectsOverlap(box, other))) continue;
                    if (top >= frameBottom - 0.5 && top < nearest) nearest = top;
                }
                return nearest - frameBottom;
            };

            // Same size as the top-of-page photo; only the vertical position
            // may move, so it sits in the row gaps and fades as few rows as
            // possible. Prefer a normal gap above the row below, then the
            // standard (top-of-page) position.
            let bestY = standardEndTop;
            let bestFades = Infinity;
            let bestComfort = -1;
            let bestDist = Infinity;
            const consider = (y) => {
                if (y < minEndTop || y > maxEndTop) return;
                const layout = buildLayout(y);
                if (!layoutFits(layout)) return;
                const fades = countFades(layout);
                const comfort = gapAboveRowBelow(layout) >= VIEWER_GAP_PX - 0.5 ? 1 : 0;
                const dist = Math.abs(y - standardEndTop);
                if (
                    fades < bestFades
                    || (fades === bestFades && comfort > bestComfort)
                    || (fades === bestFades && comfort === bestComfort && dist < bestDist)
                ) {
                    bestY = y;
                    bestFades = fades;
                    bestComfort = comfort;
                    bestDist = dist;
                }
            };
            consider(standardEndTop);
            for (let y = minEndTop; y <= maxEndTop; y += 1) consider(y);

            return buildLayout(bestY);
        };

        // Step A grows the photo to the centre; the slide across to the panel
        // layout is a second step, so the two never blend into one move.
        const openTargetFor = (layout) => {
            const slide =
                GALLERY_PANEL_ENABLED
                && !reducedMotion
                && Math.abs(layout.endLeft - layout.centerLeft) > 0.5;
            return {
                slide,
                pose: {
                    x: slide ? layout.centerLeft : layout.endLeft,
                    y: layout.endTop,
                    scale: 1,
                },
            };
        };

        const poseFromThumb = (thumb, layout) => {
            const scale = thumb.width / Math.max(1, layout.inner.width);
            return {
                x: thumb.left,
                y: thumb.top,
                scale,
            };
        };

        const liveThumb = (slot) => ({
            left: viewOriginX + slot.x,
            top: rowTopInView(slot.row),
            width: slot.width,
            height: itemHeight,
        });

        const liveClosePose = (slot, layout) => poseFromThumb(liveThumb(slot), layout);

        const prepareHomeTile = (slot) => {
            if (!slot?.el) return;
            const img = slot.spec && slot.spec.img;
            if (img && typeof img.decode === 'function') img.decode().catch(() => undefined);
            // It will be shown while its row is moving.
            slot.el.style.willChange = 'opacity';
            paint(slot);
        };

        const thumbOnScreen = (thumb) =>
            !!thumb && thumb.left < window.innerWidth && thumb.left + thumb.width > 0;

        const homeTileStillThere = (slot, key, tileGone) => {
            if (tileGone || !key || !slotIsLive(slot)) return false;
            if (photoKey(slot.spec) !== key) return false;
            return thumbOnScreen(liveThumb(slot));
        };

        const exitRightPose = (layout, thumb, rowIndex) => {
            const width = thumb?.width || itemHeight;
            const height = thumb?.height || itemHeight;
            const scale = width / Math.max(1, layout.inner.width);
            const top = rowTopInView(rowIndex) + (itemHeight - height) / 2;
            return {
                x: window.innerWidth,
                y: top,
                scale,
            };
        };

        const closeTargetFor = (slot, layout, tileGone, homeWidth, homeKey, homeRow) => {
            if (homeTileStillThere(slot, homeKey, tileGone)) {
                return { exitRight: false, pose: liveClosePose(slot, layout) };
            }
            return {
                exitRight: true,
                pose: exitRightPose(
                    layout,
                    {
                        width: homeWidth || itemHeight,
                        height: itemHeight,
                    },
                    homeRow != null ? homeRow : (slot ? slot.row : 0)
                ),
            };
        };

        const placeNode = (node, pose) => {
            node.root.style.transform = `translate3d(${pose.x}px, ${pose.y}px, 0) scale(${pose.scale})`;
        };

        const releaseFlyer = (node) => {
            if (!node) return;
            node.root.style.willChange = 'auto';
            node.root.style.opacity = '1';
            node.small.removeAttribute('src');
            node.large.removeAttribute('src');
            node.small.style.visibility = '';
            node.large.style.opacity = '0';
            if (node.frame) node.frame.style.opacity = '0';
            if (node === homeFlyer) {
                node.root.hidden = true;
                return;
            }
            node.root.remove();
        };

        const sizeFlyer = (node, layout) => {
            node.root.style.transition = 'none';
            node.root.style.width = `${layout.inner.width}px`;
            node.root.style.height = `${layout.inner.height}px`;
            node.root.style.padding = '0';
            node.root.style.setProperty('--flyer-border', `${layout.border}px`);
        };

        const setFlyerFrame = (node, opacity) => {
            if (!node?.frame) return;
            const value = String(Math.max(0, Math.min(1, opacity)));
            if (node.frame.style.opacity !== value) node.frame.style.opacity = value;
        };

        const attachLargeToFlyer = (node, image) => {
            if (!node?.large || !image) return;
            node.large.fetchPriority = 'high';
            node.large.setAttribute('fetchpriority', 'high');
            node.large.decoding = 'async';
            if (node.large.src !== image.src) node.large.src = image.src;
        };

        const configureFlyer = (node, layout, spec) => {
            const { root, small, large } = node;
            sizeFlyer(node, layout);
            root.style.transformOrigin = '0 0';
            root.style.willChange = 'transform, opacity';
            root.style.opacity = '1';
            root.hidden = false;
            const shown = spec?.img && (spec.img.currentSrc || spec.img.src);
            small.src = shown || (spec?.src ? encodeURI(spec.src) : '');
            const cached = getCachedLarge(spec);
            if (cached) {
                small.style.visibility = 'hidden';
                attachLargeToFlyer(node, cached);
                large.style.opacity = '1';
            } else {
                small.style.visibility = 'visible';
                large.removeAttribute('src');
                large.style.opacity = '0';
            }
            setFlyerFrame(node, 0);
        };

        const armLarge = (node, spec) => {
            abortOtherLarges(spec?.srcFull);
            loadLarge(spec, { priority: 'high', reason: 'open' }).then((image) => {
                if (!image || cancelled || !viewer || viewer.spec !== spec) return;
                if (viewer.phase === 'closing') return;
                if (activeFlyer !== node) return;
                attachLargeToFlyer(node, image);
                viewer.largeReady = true;
                if (viewer.largeFromStart || viewer.largeOpacity >= 1) {
                    viewer.largeOpacity = 1;
                    viewer.largeShown = true;
                    node.large.style.opacity = '1';
                    node.small.style.visibility = 'hidden';
                    return;
                }
                if (!viewer.largeFadeStart) viewer.largeFadeStart = performance.now();
                play();
            });
        };

        const syncLargeFade = (now) => {
            if (!viewer || !activeFlyer) return;
            if (viewer.phase !== 'closing' && viewer.largeReady) {
                if (viewer.largeFromStart) {
                    viewer.largeOpacity = 1;
                    viewer.largeShown = true;
                } else {
                    if (!viewer.largeFadeStart) viewer.largeFadeStart = now;
                    const t = Math.min(1, (now - viewer.largeFadeStart) / Math.max(1, LARGE_CROSSFADE_MS));
                    viewer.largeOpacity = t;
                    if (t >= 1) viewer.largeShown = true;
                }
            }
            const opacity = viewer.largeOpacity || 0;
            const opacityText = String(opacity);
            if (activeFlyer.large.style.opacity !== opacityText) {
                activeFlyer.large.style.opacity = opacityText;
            }
            const vis = opacity >= 1 ? 'hidden' : 'visible';
            if (activeFlyer.small.style.visibility !== vis) {
                activeFlyer.small.style.visibility = vis;
            }
        };

        // Beside the photo where there is room, else under it at the right end.
        const cartFitsBeside = (layout) => (
            layout.endLeft - (layout.border || 0) - CART_GAP_PX - CART_MARK_PX >= 8
        );

        const placeOverlay = (pose, layout) => {
            viewer.pose = pose;
            placeNode(activeFlyer, pose);
            setFlyerFrame(activeFlyer, viewer.frameOpacity);
            if (viewer.phase === 'closing' || viewer.closeDone) return;
            const extra = (layout.border || 0) * pose.scale * (viewer.frameOpacity || 0);
            const left = pose.x - extra;
            const right = pose.x + layout.inner.width * pose.scale + extra;
            const bottom = pose.y + layout.inner.height * pose.scale + extra;
            const beside = cartFitsBeside(layout);
            const cartX = beside ? left - CART_GAP_PX - CART_MARK_PX : right - CART_MARK_PX;
            const cartY = beside ? bottom - CART_MARK_PX : bottom + GALLERY_BELOW_GAP_PX;
            cartMark.el.style.transform = `translate3d(${cartX}px, ${cartY}px, 0)`;
        };

        // Text is rewritten on every open and every switch, so the caption can
        // never be left showing the photo before it.
        const setCaptionText = (spec) => {
            if (GALLERY_PANEL_ENABLED) {
                caption.hidden = true;
                return;
            }
            const info = photoLabelFor(spec);
            captionTitle.textContent = info ? info.title : '';
            captionYear.textContent = info && info.year ? `, ${info.year}` : '';
            caption.hidden = !info;
        };

        // Parked at the flyer's resting place, not its animated pose.
        const placeCaption = (layout) => {
            if (caption.hidden || !layout) return;
            const border = layout.border || 0;
            const left = Math.max(8, layout.endLeft - border);
            const top = layout.endTop + layout.inner.height + border + CAPTION_GAP_PX;
            const size = Math.max(
                CAPTION_MIN_FONT_PX,
                Math.min(CAPTION_MAX_FONT_PX, Math.round(layout.inner.width * 0.014))
            );
            caption.style.fontSize = `${size}px`;
            caption.style.maxWidth = `${Math.max(120, window.innerWidth - left - 8)}px`;
            caption.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
        };

        const syncCaption = () => {
            if (GALLERY_PANEL_ENABLED) return;
            const show = !!viewer && viewer.phase === 'open' && !viewer.closeDone;
            const value = show ? '1' : '0';
            if (caption.style.opacity !== value) caption.style.opacity = value;
        };

        // Panel text reveal. Shared engine with Design Work: real text stays in
        // flow so wrapping is locked; scramble sits on top and matches baseline.
        let panelShown = false;
        const panelReveal = createTextReveal({
            sweepMs: GALLERY_SWEEP_MS,
            charMinMs: GALLERY_CHAR_MIN_MS,
            charExtraMs: GALLERY_CHAR_EXTRA_MS,
        });

        const panelLinkEls = () => [...panelLinks.querySelectorAll('a')];

        const panelFieldEls = () => [
            panelTitle,
            panelYear,
            panelDetails,
            panelText,
            ...panelLinkEls(),
        ].filter(Boolean);

        const panelTextEls = () => panelFieldEls().filter((el) => (
            el && !el.hidden && el.textContent
        ));

        const resetPanelFieldChrome = () => {
            panelFieldEls().forEach((el) => {
                el.style.visibility = '';
                el.removeAttribute('aria-hidden');
                el.classList.remove('is-spacer', 'is-ready');
            });
            panelRule.style.visibility = '';
            panelRule.style.opacity = '';
            panelRule.style.clipPath = '';
            panelRule.classList.remove('is-spacer');
            panelRule.removeAttribute('aria-hidden');
        };

        const markPanelLinksReady = () => {
            panelLinkEls().forEach((el) => {
                el.style.visibility = '';
                el.classList.add('is-ready');
                el.dataset.revealReady = '1';
                el.removeAttribute('tabindex');
            });
        };

        const panelRevealArgs = () => ({
            container: panel,
            textEls: panelTextEls(),
            ruleEl: panelRule.hidden ? null : panelRule,
            innerEl: panelInner,
        });

        const panelClearArgs = () => ({
            container: panel,
            textEls: panelFieldEls(),
            ruleEl: panelRule,
            innerEl: panelInner,
        });

        const stopPanelRevealLoop = () => {
            panelReveal.stop();
        };

        const clearPanelReveal = () => {
            panelReveal.clear(panelClearArgs());
            resetPanelFieldChrome();
        };

        const startPanelReveal = () => {
            if (!GALLERY_PANEL_ENABLED || panel.hidden) return;
            resetPanelFieldChrome();
            const started = panelReveal.start({
                ...panelRevealArgs(),
                reducedMotion,
                debug: process.env.NODE_ENV !== 'production',
                debugLabel: photoHasDescription(viewer && viewer.spec) ? 'described' : 'compact',
                sweepWidth: panelWidthPx(),
            });
            if (!started || reducedMotion) markPanelLinksReady();
        };

        // On open and on switch the panel drops out without a fade, so the new
        // text never fades out before it fades in.
        const hidePanelInstantly = () => {
            if (!GALLERY_PANEL_ENABLED) return;
            panelShown = false;
            clearPanelReveal();
            panel.classList.remove('is-leaving');
            panel.style.transition = 'none';
            panel.style.opacity = '0';
            panel.style.pointerEvents = 'none';
            void panel.offsetWidth;
            panel.style.transition = '';
        };

        const setPanelText = (spec) => {
            if (!GALLERY_PANEL_ENABLED) return;
            const info = photoLabelFor(spec);
            const details = info && String(info.details || '').trim();
            const description = info && String(info.description || '').trim();
            const links = info && Array.isArray(info.links) ? info.links : [];
            cartMark.setPhoto(spec, info?.title);
            resetPanelFieldChrome();
            setMarkedText(panelTitle, info ? info.title : '');
            panelYear.textContent = info && info.year ? info.year : '';
            panelYear.hidden = !(info && info.year);
            setMarkedText(panelDetails, details);
            panelDetails.hidden = !details;
            setDescriptionText(panelText, description);
            panelText.hidden = !description;
            panelRule.hidden = !description;
            panelLinks.replaceChildren();
            links.forEach((link) => {
                if (!link || !link.url || !link.text) return;
                const anchor = document.createElement('a');
                anchor.className = 'stream-panel-link';
                anchor.href = link.url;
                anchor.target = '_blank';
                anchor.rel = 'noopener noreferrer';
                anchor.textContent = link.text;
                anchor.tabIndex = -1;
                anchor.addEventListener('click', (event) => {
                    event.stopPropagation();
                });
                panelLinks.append(anchor);
            });
            panelLinks.hidden = !panelLinks.childNodes.length;
            panel.classList.remove('is-copy-shift', 'is-copy-only');
            panel.hidden = !info;
            panel.scrollTop = 0;
        };

        // The words stand in the middle beside the photo. Where they would reach
        // down to the cart graphic, they get the room above it.
        const heightAboveCart = (height, wordsH) => {
            const above = height - CART_MARK_PX - 4;
            return (height + wordsH) / 2 > above ? above : height;
        };

        // Parked at the flyer's resting place, like the caption.
        const placePanel = (layout) => {
            if (!GALLERY_PANEL_ENABLED || panel.hidden || !layout?.panel) return;
            let box = layout.panel;
            if (!box.beside && !cartFitsBeside(layout)) {
                box = { ...box, width: box.width - CART_MARK_PX - 16 };
            }
            panel.classList.toggle('is-below', !box.beside);
            panel.classList.toggle('is-compact', !!box.compact);
            panel.style.height = `${Math.round(box.height)}px`;
            if (box.compact) {
                // Measure the text box with no ink pad, so wrapping stays put.
                panel.style.paddingRight = '0px';
                panel.style.width = `${Math.round(box.maxWidth)}px`;
                panel.style.transform =
                    `translate3d(${Math.round(box.left)}px, ${Math.round(box.top)}px, 0)`;
                void panel.offsetWidth;
                const copyW = Math.ceil(Math.max(
                    panelCopy.getBoundingClientRect().width,
                    panelTitle.getBoundingClientRect().width,
                    panelYear.hidden ? 0 : panelYear.getBoundingClientRect().width,
                    panelDetails.hidden ? 0 : panelDetails.getBoundingClientRect().width
                ));
                const width = Math.min(box.maxWidth, Math.max(copyW, 1));
                const left = Math.max(8, Math.round(box.frameLeft - GALLERY_PANEL_GAP_PX - width));
                box = { ...box, width, left };
                layout.panel = box;
            }
            panel.style.paddingRight = `${PANEL_INK_PAD_PX}px`;
            panel.style.width = `${Math.round(box.width) + PANEL_INK_PAD_PX}px`;
            panel.style.transform =
                `translate3d(${Math.round(box.left)}px, ${Math.round(box.top)}px, 0)`;
            if (box.beside) {
                const height = heightAboveCart(box.height, panelInner.offsetHeight);
                panel.style.height = `${Math.round(height)}px`;
            }
        };

        // Edge triggered: the sweep starts the moment the slide lands.
        const syncPanel = () => {
            if (!GALLERY_PANEL_ENABLED) return;
            const show = !!viewer && viewer.phase === 'open' && !viewer.closeDone;
            if (show === panelShown) return;
            panelShown = show;
            if (!show) {
                stopPanelRevealLoop();
                panel.style.opacity = '0';
                panel.style.pointerEvents = 'none';
                return;
            }
            panel.classList.remove('is-leaving');
            panel.style.transition = 'none';
            panel.style.opacity = '1';
            panel.style.pointerEvents = 'auto';
            void panel.offsetWidth;
            panel.style.transition = '';
            startPanelReveal();
        };

        const handoffHomeTile = () => {
            if (!viewer || viewer.handedOff || viewer.closeExitRight) return;
            const slot = viewer.slot;
            if (!homeTileStillThere(slot, viewer.shownKey, viewer.tileGone)) return;
            const live = liveClosePose(slot, viewer.layout);
            if (activeFlyer) placeNode(activeFlyer, live);
            viewer.pose = live;
            viewer.thumbOpacity = 1;
            revealSlot(slot);
            overlay.style.pointerEvents = 'none';
            if (activeFlyer?.root) {
                activeFlyer.root.hidden = true;
                activeFlyer.root.style.willChange = 'auto';
            }
            viewer.handedOff = true;
            if (fineHover) syncHover(true);
        };

        const finishViewer = (atOnce = false) => {
            if (!viewer) return;
            if (postCloseFrame) cancelAnimationFrame(postCloseFrame);
            const slot = viewer.slot;
            const revealHome = !viewer.handedOff
                && homeTileStillThere(slot, viewer.shownKey, viewer.tileGone);
            const departures = viewer.departures;
            const flyer = activeFlyer;
            viewer.stopLook();
            viewer = null;
            if (revealHome) revealSlot(slot);
            else paint(slot);
            const leftoverFlyers = [];
            departures.forEach((dep) => {
                paint(dep.slot);
                if (dep.flyer?.root) dep.flyer.root.hidden = true;
                leftoverFlyers.push(dep.flyer);
            });
            if (flyer?.root) flyer.root.hidden = true;
            activeFlyer = homeFlyer;
            closeBtn.hidden = true;
            cartMark.el.hidden = true;
            caption.style.opacity = '0';
            caption.hidden = true;
            panelShown = false;
            panel.classList.remove('is-leaving');
            panel.style.opacity = '0';
            panel.style.pointerEvents = 'none';
            if (menuEl) {
                menuEl.style.opacity = '';
                menuEl.style.pointerEvents = '';
            }
            if (slot?.el) {
                window.setTimeout(() => {
                    if (slot.el) slot.el.style.willChange = 'auto';
                }, 1000);
            }
            overlay.style.pointerEvents = 'none';
            const settle = () => {
                if (cancelled) return;
                leftoverFlyers.concat(deferredFlyers).forEach((node) => {
                    if (node && node !== homeFlyer && node !== activeFlyer) releaseFlyer(node);
                });
                deferredFlyers = [];
                if (viewer) {
                    if (flyer && flyer !== homeFlyer && flyer !== activeFlyer) releaseFlyer(flyer);
                    return;
                }
                if (flyer === homeFlyer) releaseFlyer(homeFlyer);
                else if (flyer && flyer !== activeFlyer) releaseFlyer(flyer);
                clearPanelReveal();
                resetOverlayClip();
                panel.style.transition = '';
                panel.hidden = true;
                overlay.hidden = true;
                overlay.style.pointerEvents = '';
                section.classList.remove('is-viewer-open');
                searchBoard.classList.remove('is-viewer-open');
                applyRows(0);
                unlockScroll();
                layoutHeld = false;
                if (searchActive && searchLayoutStale) relayoutSearchBoard();
                if (resizeMissed) relayoutPage();
                syncPlayback();
            };
            if (atOnce) {
                hidePanelInstantly();
                settle();
                return;
            }
            const later = typeof requestIdleCallback === 'function'
                ? (fn) => requestIdleCallback(fn, { timeout: 280 })
                : (fn) => window.setTimeout(fn, 80);
            postCloseFrame = requestAnimationFrame(() => {
                postCloseFrame = requestAnimationFrame(() => {
                    later(settle);
                });
            });
        };

        const advanceDepartures = (now) => {
            if (!viewer) return;
            const duration = Math.max(1, viewer.duration);
            const landed = [];
            viewer.departures = viewer.departures.filter((dep) => {
                const raw = Math.min(1, (now - dep.t0) / duration);
                const amount = easeClose(raw);
                let next;
                if (dep.closeExitRight) {
                    next = { exitRight: true, pose: dep.closeTo };
                } else {
                    next = closeTargetFor(
                        dep.slot,
                        dep.layout,
                        dep.tileGone,
                        dep.homeThumbWidth,
                        dep.shownKey,
                        dep.homeRow
                    );
                    if (next.exitRight) {
                        dep.from = startPoseFor(dep.pose, next.pose, amount);
                        dep.closeExitRight = true;
                        dep.closeTo = next.pose;
                    }
                }
                const pose = reducedMotion
                    ? dep.from
                    : lerpPose(dep.from, next.pose, amount);
                dep.pose = pose;
                dep.thumbOpacity = 0;
                dep.frameOpacity = frameOpacityFor('closing', amount);
                if (!dep.tileGone) dep.slot.el.style.opacity = '0';
                placeNode(dep.flyer, pose);
                setFlyerFrame(dep.flyer, dep.frameOpacity);
                if (reducedMotion) dep.flyer.root.style.opacity = String(1 - amount);
                if (raw >= 1) {
                    landed.push(dep.slot);
                    if (dep.flyer?.root) dep.flyer.root.hidden = true;
                    if (viewer && viewer.phase === 'closing') deferredFlyers.push(dep.flyer);
                    else releaseFlyer(dep.flyer);
                    return false;
                }
                return true;
            });
            landed.forEach(paint);
        };

        const syncCartMark = () => {
            const show = viewer && viewer.phase === 'open' && !viewer.closeDone;
            cartMark.el.style.opacity = show ? '1' : '0';
            cartMark.el.style.pointerEvents = show ? 'auto' : 'none';
        };

        const advanceViewer = (now) => {
            if (!viewer) return;
            if (
                viewer.phase === 'open'
                && viewer.rowMotion === 'hold'
                && viewer.departures.length === 0
            ) {
                if (!viewer.settled) {
                    applyRows(1);
                    viewer.frameOpacity = 1;
                    viewer.thumbOpacity = 0;
                    placeOverlay(viewer.to, viewer.layout);
                    viewer.settled = true;
                    syncCartMark();
                    syncCaption();
                    syncPanel();
                }
                syncLargeFade(now);
                return;
            }
            viewer.settled = false;
            const duration = Math.max(1, viewer.duration);
            const closeDuration = Math.max(1, viewer.closeDuration || duration);

            if (viewer.rowMotion === 'in') {
                viewer.rowAmount = easeOpen(Math.min(1, (now - viewer.rowT0) / duration));
                if (viewer.rowAmount >= 1) viewer.rowMotion = 'hold';
            } else if (viewer.rowMotion === 'out') {
                const back = Math.max(0, now - viewer.rowT0) / Math.max(1, closeDuration - viewer.rowWait);
                viewer.rowAmount = 1 - easeClose(Math.min(1, back));
            } else {
                viewer.rowAmount = 1;
            }
            if (!(viewer.phase === 'closing' && viewer.closeDone)) {
                applyRows(viewer.rowAmount);
            }

            if (viewer.phase === 'opening' || viewer.phase === 'switching') {
                const raw = Math.min(1, (now - viewer.t0) / duration);
                const amount = easeOpen(raw);
                viewer.progress = raw;
                viewer.thumbOpacity = 0;
                viewer.frameOpacity = reducedMotion ? amount : frameOpacityFor(viewer.phase, amount);
                const pose = reducedMotion
                    ? viewer.openTo
                    : lerpPose(viewer.from, viewer.openTo, amount);
                if (reducedMotion) activeFlyer.root.style.opacity = String(amount);
                placeOverlay(pose, viewer.layout);
                syncLargeFade(now);
                if (raw >= 1) {
                    viewer.frameOpacity = 1;
                    activeFlyer.root.style.opacity = '1';
                    if (viewer.needsSlide) {
                        viewer.phase = 'sliding';
                        viewer.slideT0 = now;
                    } else {
                        viewer.phase = 'open';
                    }
                }
            } else if (viewer.phase === 'sliding') {
                const raw = Math.min(1, (now - viewer.slideT0) / GALLERY_SLIDE_MS);
                const amount = easeInOut(raw);
                viewer.progress = 1;
                viewer.thumbOpacity = 0;
                viewer.frameOpacity = 1;
                const x = viewer.openTo.x + (viewer.to.x - viewer.openTo.x) * amount;
                placeOverlay({ x, y: viewer.to.y, scale: 1 }, viewer.layout);
                syncLargeFade(now);
                if (raw >= 1) viewer.phase = 'open';
            } else if (viewer.phase === 'open') {
                viewer.thumbOpacity = 0;
                viewer.frameOpacity = 1;
                placeOverlay(viewer.to, viewer.layout);
                syncLargeFade(now);
            } else if (viewer.phase === 'closing') {
                const raw = Math.min(1, (now - viewer.closeT0) / closeDuration);
                const amount = easeClose(raw);
                viewer.progress = 1 - raw;
                viewer.thumbOpacity = viewer.closeExitRight ? 0 : 0.001;
                viewer.frameOpacity = reducedMotion ? 1 - amount : frameOpacityFor('closing', amount);
                viewer.closeDone = raw >= 1;
                if (GALLERY_PANEL_ENABLED && !panel.hidden) {
                    const fade = Math.min(1, (now - viewer.closeT0) / CLOSE_TEXT_OUT_MS);
                    panel.style.opacity = String(1 - fade);
                }
                if (!viewer.closeExitRight) {
                    const next = closeTargetFor(
                        viewer.slot,
                        viewer.layout,
                        viewer.tileGone,
                        viewer.homeThumbWidth,
                        viewer.shownKey,
                        viewer.homeRow
                    );
                    if (next.exitRight) {
                        viewer.closeFrom = startPoseFor(viewer.pose, next.pose, amount);
                        viewer.closeExitRight = true;
                    }
                    viewer.closeTo = next.pose;
                }
                const live = viewer.closeTo;
                const pose = viewer.closeDone
                    ? live
                    : (reducedMotion ? viewer.closeFrom : lerpPose(viewer.closeFrom, live, amount));
                if (reducedMotion) activeFlyer.root.style.opacity = String(1 - amount);
                if (!viewer.handedOff) placeOverlay(pose, viewer.layout);
            }

            advanceDepartures(now);

            if (!viewer) return;
            if (viewer.phase !== 'closing') {
                syncCartMark();
                syncCaption();
                syncPanel();
            }

            if (viewer.phase === 'closing' && viewer.closeDone) {
                if (!viewer.handedOff) {
                    if (!viewer.closeExitRight) {
                        handoffHomeTile();
                    } else {
                        if (activeFlyer?.root) {
                            activeFlyer.root.hidden = true;
                            activeFlyer.root.style.willChange = 'auto';
                        }
                        viewer.handedOff = true;
                    }
                }
                if (viewer.departures.length === 0 && !viewer.finishScheduled) {
                    viewer.finishScheduled = true;
                    postCloseFrame = requestAnimationFrame(() => {
                        postCloseFrame = 0;
                        finishViewer();
                    });
                }
            }
        };

        // At once: the photo is there right away, without growing out of its row.
        const openViewer = (slot, atOnce = false) => {
            const spec = slot && slot.spec;
            if (viewer || !spec) return;

            const now = performance.now();
            const startedAt = atOnce ? now - transitionMs : now;
            lockScroll();
            viewerMadeFor = pageSize();
            cacheStreamOrigin();
            const layout = layoutViewer(spec, slot);
            const from = poseFromThumb(liveThumb(slot), layout);
            const to = { x: layout.endLeft, y: layout.endTop, scale: 1 };
            const opening = openTargetFor(layout);

            activeFlyer = homeFlyer;
            viewer = {
                slot,
                spec,
                shownKey: photoKey(spec),
                phase: 'opening',
                t0: startedAt,
                duration: transitionMs,
                from,
                to,
                openTo: atOnce ? to : opening.pose,
                needsSlide: opening.slide && !atOnce,
                slideT0: 0,
                pose: from,
                layout,
                hiddenRows: hiddenRowsFor(layout),
                tileGone: !slot.strip,
                closeExitRight: false,
                homeThumbWidth: slot.width,
                homeRow: slot.row,
                rowMotion: 'in',
                rowT0: startedAt,
                rowWait: 0,
                rowAmount: 0,
                thumbOpacity: 0,
                frameOpacity: 0,
                progress: 0,
                closeFrom: null,
                closeT0: 0,
                closeDuration: transitionMs,
                closeDone: false,
                departures: [],
                largeReady: false,
                largeOpacity: 0,
                largeFadeStart: 0,
                largeFromStart: false,
                settled: false,
                largeShown: false,
                stopLook: countPhoto(spec.number, null, atOnce),
            };

            abortOtherLarges(spec.srcFull);
            const cachedLarge = getCachedLarge(spec);
            viewer.largeReady = !!cachedLarge;
            viewer.largeFromStart = !!cachedLarge;
            viewer.largeOpacity = cachedLarge ? 1 : 0;
            viewer.largeShown = !!cachedLarge;
            configureFlyer(activeFlyer, layout, spec);
            if (reducedMotion) activeFlyer.root.style.opacity = '0';
            placeOverlay(reducedMotion ? to : from, layout);
            caption.style.opacity = '0';
            setCaptionText(spec);
            placeCaption(layout);
            hidePanelInstantly();
            setPanelText(spec);
            placePanel(layout);
            viewer.hiddenRows = hiddenRowsFor(layout);
            clipOverlayToHeader();
            overlay.hidden = false;
            overlay.style.pointerEvents = '';
            cartMark.el.hidden = false;
            cartMark.el.style.opacity = '0';
            closeBtn.hidden = false;
            dropHover(true);
            paint(slot);
            applyRows(0);
            play();
            if (cachedLarge) {
                loadLarge(spec, { priority: 'high', reason: 'open' });
            } else {
                armLarge(activeFlyer, spec);
            }
            if (atOnce) advanceViewer(now);
            closeBtn.focus({ preventScroll: true });
        };

        const isFramingRow = (rowIndex) => rowStaysVisible(rowIndex);

        const switchTo = (slot) => {
            if (!viewer || viewer.phase === 'closing') return;
            if (slot === viewer.slot && !viewer.tileGone) return;
            if (!isFramingRow(slot.row)) return;

            const now = performance.now();
            const existing = viewer.departures.findIndex((item) => item.slot === slot);
            let node;
            let from;
            let layout;
            let spec;

            if (existing >= 0) {
                const dep = viewer.departures.splice(existing, 1)[0];
                node = dep.flyer;
                from = dep.pose;
                layout = dep.layout;
                spec = dep.spec;
            } else {
                spec = slot.spec;
                if (!spec) return;
                layout = layoutViewer(spec, slot);
                node = trackFlyer(makeFlyer());
                from = poseFromThumb(liveThumb(slot), layout);
                configureFlyer(node, layout, spec);
            }

            activeFlyer.root.style.willChange = 'transform';
            viewer.departures.push({
                slot: viewer.slot,
                spec: viewer.spec,
                shownKey: viewer.shownKey,
                flyer: activeFlyer,
                layout: viewer.layout,
                from: viewer.pose,
                pose: viewer.pose,
                t0: now,
                thumbOpacity: 0,
                frameOpacity: viewer.frameOpacity || 1,
                tileGone: !!viewer.tileGone,
                closeExitRight: false,
                homeThumbWidth: viewer.homeThumbWidth,
                homeRow: viewer.homeRow,
            });
            activeFlyer = node;
            node.root.style.willChange = 'transform';
            document.body.append(node.root);

            viewer.slot = slot;
            viewer.spec = spec;
            viewer.stopLook();
            viewer.stopLook = countPhoto(spec.number);
            viewer.shownKey = photoKey(spec);
            viewer.tileGone = false;
            viewer.closeExitRight = false;
            viewer.homeThumbWidth = slot.width;
            viewer.homeRow = slot.row;
            viewer.phase = 'switching';
            viewer.t0 = now;
            viewer.from = from;
            viewer.to = { x: layout.endLeft, y: layout.endTop, scale: 1 };
            const switchOpening = openTargetFor(layout);
            viewer.openTo = switchOpening.pose;
            viewer.needsSlide = switchOpening.slide;
            viewer.slideT0 = 0;
            viewer.pose = from;
            viewer.layout = layout;
            viewer.hiddenRows = hiddenRowsFor(layout);
            applyRows(viewer.rowAmount || 1);
            viewer.thumbOpacity = 0;
            viewer.frameOpacity = 0;
            viewer.progress = 0;
            viewer.settled = false;
            const switchedLarge = getCachedLarge(spec) || (node.large.getAttribute('src') ? { src: node.large.src } : null);
            const switchedOpacity = Number(node.large.style.opacity) || 0;
            viewer.largeReady = !!switchedLarge;
            viewer.largeFromStart = !!switchedLarge && switchedOpacity >= 1;
            viewer.largeOpacity = switchedLarge ? switchedOpacity : 0;
            viewer.largeFadeStart = viewer.largeFromStart
                ? 0
                : switchedLarge && switchedOpacity > 0
                  ? now - switchedOpacity * LARGE_CROSSFADE_MS
                  : 0;
            viewer.largeShown = viewer.largeFromStart;
            if (switchedLarge) attachLargeToFlyer(node, switchedLarge);
            placeOverlay(from, layout);
            caption.style.opacity = '0';
            setCaptionText(spec);
            placeCaption(layout);
            hidePanelInstantly();
            setPanelText(spec);
            placePanel(layout);
            viewer.hiddenRows = hiddenRowsFor(layout);
            node.root.hidden = false;
            sizeFlyer(node, layout);
            if (!viewer.largeReady) armLarge(node, spec);
            else loadLarge(spec, { priority: 'high', reason: 'open' });
            dropHover(true);
            paint(slot);
            play();
        };

        const closeViewer = () => {
            if (!viewer || viewer.phase === 'closing') return;
            const now = performance.now();
            const duration = Math.max(1, viewer.duration);
            viewer.phase = 'closing';
            viewer.stopLook();
            viewer.settled = false;
            viewer.rowMotion = 'out';
            viewer.rowWait = panelShown ? CLOSE_TEXT_OUT_MS : 0;
            viewer.rowT0 = now + viewer.rowWait;
            viewer.closeFrom = viewer.pose;
            viewer.closeT0 = now;
            viewer.closeDuration = duration;
            const closingTo = closeTargetFor(
                viewer.slot,
                viewer.layout,
                viewer.tileGone,
                viewer.homeThumbWidth,
                viewer.shownKey,
                viewer.homeRow
            );
            viewer.closeExitRight = closingTo.exitRight;
            viewer.closeTo = closingTo.pose;
            viewer.closeDone = false;
            viewer.handedOff = false;
            viewer.thumbOpacity = closingTo.exitRight ? 0 : 0.001;
            if (!closingTo.exitRight) prepareHomeTile(viewer.slot);
            caption.style.opacity = '0';
            // Freeze the sweep where it is; opacity is driven on the same rAF
            // as the shrink so the CSS panel transition cannot fight it.
            stopPanelRevealLoop();
            panelShown = false;
            panel.classList.add('is-leaving');
            panel.style.transition = 'none';
            panel.style.pointerEvents = 'none';
            cartMark.el.style.opacity = '0';
            cartMark.el.style.pointerEvents = 'none';
            activeFlyer.root.style.willChange = 'transform, opacity';
            play();
        };

        let touchToggleAt = 0;
        let swallowNextClick = false;
        let lastMobileToggle = { slot: null, at: 0 };
        const markTouchToggle = () => {
            touchToggleAt = performance.now();
        };
        const isGhostClick = () => performance.now() - touchToggleAt < 500;
        const activateSlot = (slot) => {
            if (!slot?.spec) return;
            if (window.innerWidth < MOBILE_BREAKPOINT_PX) {
                const now = performance.now();
                if (lastMobileToggle.slot === slot && now - lastMobileToggle.at < 500) return;
                lastMobileToggle = { slot, at: now };
                if (slot.search) toggleMobileSearchCopy(slot);
                else toggleGalleryBand(slot);
                return;
            }
            if (slot.search) {
                toggleSearchBand(slot);
                return;
            }
            if (!viewer) {
                openViewer(slot);
                return;
            }
            if (viewer.phase === 'closing' || !isFramingRow(slot.row)) return;
            if (slot === viewer.slot && !viewer.tileGone) return;
            switchTo(slot);
        };

        const wasTapped = (event, start) => (
            Math.abs(event.clientX - start.x) <= TAP_SLACK_PX
            && Math.abs(event.clientY - start.y) <= TAP_SLACK_PX
        );

        // One set of listeners for a whole row. Its photos move by themselves, so
        // the one that is meant is looked up by its place at that moment.
        const bindRow = (rowEl) => {
            let pressed = null;

            const slotAt = (event) => {
                cacheStreamOrigin();
                const index = Number(rowEl.dataset.rowIndex);
                const x = event.clientX - viewOriginX;
                const slot = stream.tileAt(index, x);
                if (slot || event.pointerType !== 'touch') return slot;
                return stream.tileAt(index, x - TAP_SLACK_PX) || stream.tileAt(index, x + TAP_SLACK_PX);
            };

            rowEl.addEventListener('pointerdown', (event) => {
                const slot = slotAt(event);
                pressed = slot && {
                    slot,
                    spec: slot.spec,
                    x: event.clientX,
                    y: event.clientY,
                    id: event.pointerId,
                };
                // A finger may only be scrolling. The big file waits for the tap.
                if (slot && event.pointerType !== 'touch') scheduleLarge(slot.spec, 'pointerdown');
            });
            rowEl.addEventListener('pointerup', (event) => {
                if (event.pointerType !== 'touch' || !pressed || pressed.id !== event.pointerId) return;
                const { slot, spec } = pressed;
                const tapped = wasTapped(event, pressed);
                pressed = null;
                if (!tapped || slot.spec !== spec) return;
                openTouchId = event.pointerId;
                swallowNextClick = true;
                markTouchToggle();
                activateSlot(slot);
            });
            rowEl.addEventListener('click', (event) => {
                if (isGhostClick()) {
                    event.stopPropagation();
                    return;
                }
                // The photo that was pressed, even if it has moved on since.
                const same = pressed && pressed.slot.spec === pressed.spec && wasTapped(event, pressed);
                const slot = same ? pressed.slot : slotAt(event);
                pressed = null;
                if (!slot) return;
                event.stopPropagation();
                activateSlot(slot);
            });
            rowEl.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                const slot = stream.tileOf(event.target);
                if (!slot) return;
                event.preventDefault();
                activateSlot(slot);
            });
        };

        const bindSearchTile = (slot) => {
            const { el } = slot;
            let start = null;
            el.className = 'stream-item';
            el.tabIndex = 0;
            el.setAttribute('role', 'button');
            el.setAttribute('aria-label', 'Open image');
            el.addEventListener('pointerdown', (event) => {
                if (event.pointerType === 'touch') {
                    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
                    return;
                }
                scheduleLarge(slot.spec, 'pointerdown');
            });
            el.addEventListener('pointerup', (event) => {
                if (event.pointerType !== 'touch' || !start || !wasTapped(event, start)) return;
                openTouchId = start.id;
                swallowNextClick = true;
                markTouchToggle();
                activateSlot(slot);
            });
            el.addEventListener('click', (event) => {
                event.stopPropagation();
                if (!isGhostClick()) activateSlot(slot);
            });
            el.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                activateSlot(slot);
            });
        };

        const placeRow = (index) => {
            if (rows[index]) rows[index].style.top = `${rowTopPx(index)}px`;
        };

        // One that comes in while a photo is open vanishes behind it like the rest.
        const openRow = (index) => {
            if (!stream.has(index)) {
                stream.open(index);
                if (viewer) applyRows(viewer.rowAmount);
            }
            placeRow(index);
        };

        const growSection = (throughIndex) => {
            const needed = throughIndex + 1;
            if (needed <= allocatedRows) return;
            allocatedRows = Math.ceil(needed / HEIGHT_CHUNK_ROWS) * HEIGHT_CHUNK_ROWS;
            section.style.height = `${rowTopPx(allocatedRows)}px`;
        };

        // The rows on the screen, and the key of what was mounted for them.
        let shownFrom = 0;
        let shownTo = -1;
        let mountedRange = '';
        // Rows on the screen that have nothing to show yet.
        const lateRows = new Set();
        // True when a row had to go without photos.
        let photosShort = false;
        let fillFrame = 0;
        let buildFrame = 0;
        let buildTimer = 0;
        let rowsSlideUntil = 0;

        const isScrolling = () => performance.now() - lastScrollT < SCROLLING_MS;
        const isAtRest = () => performance.now() - lastScrollT >= AT_REST_MS;
        // The last scroll that the waiting rows have caught up with.
        let restedAfter = 0;

        // A photo that is opening or closing has the screen to itself.
        const photoIsMoving = () => (
            (!!viewer && viewer.phase !== 'open')
            || closingBands.length > 0
            || performance.now() < rowsSlideUntil
        );

        // A row of the intro stays empty until it is its turn.
        const introProtect = (index) => introPlan.has(index) && pageScroll() < 8;

        const drift = () => {
            if (!running || reducedMotion || searchActive) return;
            stream.drift(shownFrom - 1, shownTo + 1);
        };

        const fadeIn = (rowEl) => {
            if (reducedMotion || typeof rowEl.animate !== 'function') return;
            rowEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ROW_FADE_MS, easing: 'ease-out' });
        };

        // While photos are still coming in, a row waits until there are enough
        // for all of it.
        const fillRow = (index) => {
            const needed = photosAcross();
            if (loader.busy() && deck.count(isLoaded, needed, index) < needed) return false;
            return stream.fill(index);
        };

        // Fills the rows on the screen that weren't ready when they came on it. A
        // few at a time, unless it has to be done at once.
        const fillScreen = (atOnce = false) => {
            if (fillFrame) window.cancelAnimationFrame(fillFrame);
            fillFrame = 0;
            if (cancelled || searchActive) return;
            const started = performance.now();
            const count = shownTo - shownFrom + 1;
            let outOfTime = false;
            for (let step = 0; step < count; step += 1) {
                const index = scrollDir < 0 ? shownTo - step : shownFrom + step;
                if (!introProtect(index)) {
                    introPlan.delete(index);
                    openRow(index);
                    const wasHidden = rows[index].style.visibility === 'hidden';
                    let ready = stream.isCovered(index);
                    if (!ready && !outOfTime) {
                        ready = fillRow(index);
                        outOfTime = !atOnce && performance.now() - started > FILL_BUDGET_MS;
                    }
                    if (ready) {
                        const inTheWay = !!viewer && !rowStaysVisible(index);
                        if (lateRows.delete(index) && wasHidden && !inTheWay) fadeIn(rows[index]);
                        stream.show(index);
                    } else {
                        lateRows.add(index);
                    }
                }
            }
            if (outOfTime && lateRows.size) {
                fillFrame = window.requestAnimationFrame(() => {
                    fillScreen();
                    drift();
                });
            }
        };

        // Which rows wait above and below the screen: as many as the photos allow,
        // most of them in the direction the page scrolls. The first ones to come
        // are first in the order.
        const waitingRows = () => {
            const onScreen = shownTo - shownFrom + 1;
            const perRow = photosPerRow();
            const spare = STREAM_LIBRARY.length * PHOTOS_OUT - (onScreen + 2) * perRow;
            const total = Math.max(1, Math.floor(spare / perRow));
            const most = Math.ceil(onScreen * 1.5);
            const roomAbove = Math.max(0, shownFrom - 1);
            const behind = Math.min(
                isAtRest() ? onScreen : ROWS_LEFT_BEHIND,
                Math.floor(total * 0.35)
            );
            const down = scrollDir >= 0;
            const above = down
                ? Math.min(roomAbove, behind)
                : Math.min(roomAbove, most, total - behind);
            const below = down ? Math.min(most, total - above) : behind;
            const from = Math.max(0, shownFrom - 1 - above);
            const to = shownTo + 1 + below;
            const upward = [];
            const downward = [];
            for (let index = shownFrom - 1; index >= from; index -= 1) upward.push(index);
            for (let index = shownTo + 1; index <= to; index += 1) downward.push(index);
            const [ahead, back] = down ? [downward, upward] : [upward, downward];
            return {
                from,
                to,
                order: [...ahead.slice(0, 1), ...back.slice(0, 1), ...ahead.slice(1), ...back.slice(1)],
            };
        };

        // Does one small piece of work on the waiting rows. Gives false when there
        // is nothing left to do, or no photo left to do it with.
        const buildOne = () => {
            const { from, to, order } = waitingRows();
            const tooFar = stream.indexes().find((index) => (
                (index < from || index > to) && !rowIsNeeded(index)
            ));
            if (tooFar !== undefined) {
                stream.close(tooFar);
                return true;
            }
            for (let i = 0; i < order.length; i += 1) {
                const index = order[i];
                if (!introProtect(index)) {
                    openRow(index);
                    const result = stream.grow(index);
                    if (result === 'grew') return true;
                    if (result === 'short') {
                        photosShort = true;
                        return false;
                    }
                }
            }
            return false;
        };

        const keepBuilding = () => {
            if (buildFrame || buildTimer || cancelled) return;
            if (isScrolling()) buildFrame = window.requestAnimationFrame(build);
            else buildTimer = window.setTimeout(build, BUILD_PAUSE_MS);
        };

        function build() {
            buildFrame = 0;
            buildTimer = 0;
            if (cancelled || !running || searchActive || gallerySearchFading) return;
            if (photoIsMoving()) {
                buildTimer = window.setTimeout(build, 120);
                return;
            }
            // While photos are still coming in, the rows on the screen come first and
            // a few photos are kept for them.
            const kept = photosAcross();
            if (loader.busy() && (lateRows.size || deck.count(isLoaded, kept) < kept)) {
                photosShort = true;
                return;
            }
            const started = performance.now();
            const inABurst = isScrolling();
            let more = buildOne();
            while (more && inABurst && performance.now() - started < BUILD_BUDGET_MS) more = buildOne();
            drift();
            if (more) keepBuilding();
        }

        const rangeKey = (shown, near) => [shown.first, shown.last, near.first, near.last].join(':');

        // Runs whenever a row comes on or goes off the screen. One that was on it
        // gets new photos when it leaves; the ones nobody has seen yet are kept.
        const mountRange = (atOnce = false) => {
            const shown = visibleBounds();
            const near = visibleBounds(ROW_LINGER_PX);
            mountedRange = rangeKey(shown, near);
            shownFrom = shown.first;
            shownTo = shown.last;
            growSection(shownTo + lookaheadRows());
            stream.indexes().forEach((index) => {
                if (index >= near.first && index <= near.last) return;
                if (stream.isShown(index) && !rowIsNeeded(index)) stream.close(index);
            });
            lateRows.forEach((index) => {
                if (index < shownFrom || index > shownTo) lateRows.delete(index);
            });
            fillScreen(atOnce);
            drift();
            keepBuilding();
            loader.run();
        };

        const onPhotoLoaded = () => {
            if (cancelled || searchActive) return;
            if (lateRows.size && !fillFrame) {
                fillFrame = window.requestAnimationFrame(() => {
                    fillScreen();
                    drift();
                });
            }
            if (photosShort) {
                photosShort = false;
                keepBuilding();
            }
        };

        // The photos in rows waiting off screen are out of the mix. While the page
        // stays in one spot, those rows take turns getting new ones.
        let waitingRowAt = 0;
        const refreshWaitingRow = (now) => {
            if (now - Math.max(waitingRowAt, lastScrollT) < WAITING_ROW_SECONDS * 1000) return;
            waitingRowAt = now;
            if (viewer || introSchedule.length || lateRows.size || buildTimer || buildFrame) return;
            let oldest = null;
            stream.indexes().forEach((index) => {
                if (index >= shownFrom - 1 && index <= shownTo + 1) return;
                if (rowIsNeeded(index)) return;
                if (oldest === null || stream.madeAt(index) < stream.madeAt(oldest)) oldest = index;
            });
            if (oldest === null) return;
            stream.close(oldest);
            keepBuilding();
        };

        // Sideways only a couple of rows fit on a phone, and one that stays empty
        // for a while looks broken. They come in together, one just after the other.
        const startTogether = () => {
            introTogether = true;
            const each = INTRO_TOGETHER_SECONDS / introSchedule.length;
            shuffle(introSchedule).forEach((item, order) => {
                item.at = 0;
                item.wait = (order + Math.random() * 0.6) * each;
            });
        };

        const planIntro = (indexes) => {
            const schedule = introStartTimes(indexes).sort((a, b) => a.at - b.at);
            // A row under a title comes in first, so the title is never alone.
            const titled = schedule.find((item) => hasSection(item.index));
            if (titled) [schedule[0].index, titled.index] = [titled.index, schedule[0].index];
            schedule.forEach((item) => introPlan.add(item.index));
            introSchedule.push(...schedule.sort((a, b) => a.at - b.at));
            if (phoneIsSideways()) startTogether();
        };

        const startIntroRows = (now) => {
            if (!introSchedule.length) return;
            introElapsed += Math.min(0.25, Math.max(0, now - introLookedAt) / 1000);
            introLookedAt = now;
            const late = introElapsed - introSchedule[0].at > INTRO_LATE_SECONDS;
            const needed = INTRO_PHOTOS * (introTogether ? introSchedule.length : 1);
            // Every row goes by its own photos, so none waits for those of another.
            const isReady = (row) => {
                const least = hasSection(row) ? INTRO_PHOTOS : needed;
                return deck.count(isLoaded, least, row) >= least;
            };
            const enough = late || (
                introTogether
                    ? introSchedule.every((item) => isReady(item.index))
                    : isReady(introSchedule[0].index)
            );
            do {
                const { index, at, wait = 0 } = introSchedule[0];
                if (at > introElapsed) break;
                // Once the page has scrolled, a row is filled like any other.
                if (introProtect(index)) {
                    if (!enough) break;
                    openRow(index);
                    if (!stream.enter(index, wait * baseSpeed)) break;
                    markIntroPlayed();
                    const next = introSchedule[1];
                    if (next && !introTogether) {
                        next.at = Math.max(next.at, introElapsed + INTRO_MIN_GAP_SECONDS);
                    }
                }
                introPlan.delete(index);
                introSchedule.shift();
            } while (introTogether && introSchedule.length);
            drift();
        };

        const outlineFor = (slot) => {
            if (!slot?.spec || !(slot.width > 0)) return 0;
            const aspect = slot.aspectRatio || viewerAspect(slot.spec, slot);
            return frameBorderForWidth(slot.width, aspect, photoHasDescription(slot.spec));
        };

        const rowUnderPointer = () => {
            for (let index = shownFrom; index <= shownTo; index += 1) {
                const top = rowTopInView(index);
                if (pointerY >= top && pointerY < top + itemHeight) return index;
            }
            return -1;
        };

        const resultUnderPointer = () => {
            for (let i = searchPool.length - 1; i >= 0; i -= 1) {
                const slot = searchPool[i];
                if (slot.paintedOpacity !== 0 && slot.el.style.opacity !== '0' && slotHasLoadedPhoto(slot)) {
                    // Rows slide while search bands open and close.
                    const box = slot.el.getBoundingClientRect();
                    if (
                        pointerX >= box.left
                        && pointerX < box.right
                        && pointerY >= box.top
                        && pointerY < box.bottom
                    ) return slot;
                }
            }
            return null;
        };

        const slotUnderPointer = () => {
            cacheStreamOrigin();
            if (searchActive) return resultUnderPointer();
            const index = rowUnderPointer();
            if (index < 0) return null;
            const slot = stream.tileAt(index, pointerX - viewOriginX);
            if (!slot || slot.paintedOpacity === 0) return null;
            if (
                viewer
                && !viewer.handedOff
                && (!rowStaysVisible(index) || (slot === viewer.slot && !viewer.tileGone))
            ) return null;
            return slot;
        };

        const hover = createPhotoHover({
            stream,
            rowOfResult: (slot) => searchRows[slot.row],
            outlineOf: outlineFor,
            titleOf: (slot) => photoLabelFor(slot.spec),
            edges: () => ({
                left: notch ? LABEL_NOTCH_PAD_PX : LABEL_EDGE_PAD_PX,
                right: viewportWidth - LABEL_EDGE_PAD_PX,
            }),
        });

        const dropHover = (atOnce = false) => {
            if (hoverSlot) marks.drop(hoverSlot, atOnce);
            hoverSlot = null;
            hover.hide(atOnce);
        };

        const syncHover = (force = false) => {
            if (!fineHover) return;
            const phoneSearch = searchActive && window.innerWidth < MOBILE_BREAKPOINT_PX;
            if (phoneSearch || (viewer && viewer.phase !== 'open' && !viewer.handedOff)) {
                if (hoverSlot) dropHover();
                return;
            }
            if (!force && !pointerInside && !hoverSlot) return;
            const slot = (force || pointerInside) ? slotUnderPointer() : null;
            if (slot === hoverSlot) return;
            if (hoverSlot) dropHover();
            const scrolling = performance.now() - lastScrollT < HOVER_AFTER_SCROLL_MS;
            if (!slot || (scrolling && !searchActive)) return;
            hoverSlot = slot;
            hover.show(slot);
            marks.lift(slot, outlineFor(slot), stream);
        };

        // Set when the mouse moves, until it has come to rest somewhere.
        let pointerMovedAt = 0;
        const loadWhereMouseRests = (now) => {
            if (!pointerMovedAt || now - pointerMovedAt < LARGE_REST_MS) return;
            if (now - lastScrollT < LARGE_AFTER_SCROLL_MS) return;
            pointerMovedAt = 0;
            if (hoverSlot && !viewer) scheduleLarge(hoverSlot.spec, 'hover');
        };

        const onHoverPointerMove = (event) => {
            if (event.pointerType === 'touch') {
                pointerInside = false;
                return;
            }
            pointerX = event.clientX;
            pointerY = event.clientY;
            pointerInside = true;
            pointerMovedAt = performance.now();
            play();
        };

        const onHoverPointerOut = (event) => {
            if (event.relatedTarget) return;
            pointerInside = false;
            pointerMovedAt = 0;
        };

        if (fineHover) {
            window.addEventListener('pointermove', onHoverPointerMove, { passive: true });
            window.addEventListener('pointerout', onHoverPointerOut);
        }

        let tendedAt = 0;
        const tendRows = (now) => {
            if (CAN_GLIDE && now - tendedAt < LOOK_IN_MS * 0.9) return;
            tendedAt = now;
            if (!stream.tend(photoIsMoving() ? 0 : 1)) photosShort = true;
            if (lateRows.size && !fillFrame) {
                fillScreen();
                drift();
            }
            if (restedAfter !== lastScrollT && isAtRest()) {
                restedAfter = lastScrollT;
                keepBuilding();
            }
            refreshWaitingRow(now);
        };

        // An opened photo that has arrived and stands still needs no frames.
        const viewerNeedsFrames = () => (
            !!viewer && !(
                viewer.phase === 'open'
                && viewer.settled
                && !viewer.departures.length
                && (viewer.largeShown || !viewer.largeReady)
            )
        );

        const needsFrames = () => (
            viewerNeedsFrames()
            || closingBands.length > 0
            || (searchActive && fineHover)
            || (!CAN_GLIDE && !reducedMotion)
        );

        const lookInAgain = () => {
            if (!running || rafId || lookInTimer) return;
            if (needsFrames()) {
                rafId = window.requestAnimationFrame(step);
                return;
            }
            let wait = LOOK_IN_MS;
            if (fineHover && pointerInside) {
                // Right when the next photo slides under the mouse.
                const index = rowUnderPointer();
                if (index >= 0) {
                    wait = Math.min(wait, stream.nextEdgeIn(index, pointerX - viewOriginX));
                }
            }
            lookInTimer = window.setTimeout(() => {
                lookInTimer = 0;
                if (running && !rafId) rafId = window.requestAnimationFrame(step);
            }, wait);
        };

        function step(now) {
            rafId = 0;
            if (!running) return;
            try {
                advanceBandCloses(now);
                if (galleryBands.length && (!bandSyncAt || now - bandSyncAt > 500)) {
                    bandSyncAt = now;
                    syncBandLarges();
                }
                if (!searchActive && !gallerySearchFading) {
                    startIntroRows(now);
                    tendRows(now);
                }
                advanceViewer(now);
                const closing = viewer && viewer.phase === 'closing' && !viewer.handedOff;
                if (fineHover && !closing && !searchBandScroll) syncHover();
                loadWhereMouseRests(now);
                loader.run();
            } catch (err) {
                if (process.env.NODE_ENV !== 'production') {
                    console.error('[photo-rows]', err);
                }
            }
            lookInAgain();
        }

        const play = () => {
            if (!inView || cancelled || document.hidden) return;
            if (!running) {
                running = true;
                introLookedAt = performance.now();
                drift();
                keepBuilding();
            }
            if (lookInTimer) window.clearTimeout(lookInTimer);
            lookInTimer = 0;
            if (!rafId) rafId = window.requestAnimationFrame(step);
        };

        const pause = () => {
            running = false;
            stream.rest();
            [rafId, fillFrame, buildFrame].forEach((id) => window.cancelAnimationFrame(id));
            [lookInTimer, buildTimer].forEach((id) => window.clearTimeout(id));
            rafId = 0;
            fillFrame = 0;
            buildFrame = 0;
            lookInTimer = 0;
            buildTimer = 0;
        };

        const syncPlayback = () => {
            if (inView && !document.hidden) play();
            else pause();
        };

        const waitMs = (ms) => new Promise((resolve) => {
            window.setTimeout(resolve, ms);
        });

        const wipeDelayForX = (x) => {
            const travel = Math.max(0, SEARCH_WIPE_MS - SEARCH_FADE_MS);
            const span = Math.max(1, viewportWidth || window.innerWidth);
            return Math.round(Math.max(0, Math.min(1, x / span)) * travel);
        };

        // A line moves over the page from left to right, and each photo fades when
        // the line gets to it.
        const wipeElements = (els, toVisible) => {
            const nodes = (els || []).filter(Boolean);
            if (!nodes.length) return Promise.resolve();
            if (reducedMotion) {
                nodes.forEach((el) => {
                    el.style.transition = 'none';
                    el.style.opacity = toVisible ? '1' : '0';
                });
                return Promise.resolve();
            }
            nodes.forEach((el) => {
                const from = toVisible ? '0' : (el.style.opacity === '' ? '1' : el.style.opacity);
                el.style.transition = 'none';
                el.style.opacity = from;
            });
            void nodes[0].offsetWidth;
            nodes.forEach((el) => {
                const delay = wipeDelayForX(el.getBoundingClientRect().left);
                el.style.transition = `opacity ${SEARCH_FADE_MS}ms linear ${delay}ms`;
                el.style.opacity = toVisible ? '1' : '0';
            });
            return waitMs(SEARCH_WIPE_MS);
        };

        // The photos in the rows on the screen, also those about to come in.
        const visibleGalleryEls = () => pool
            .filter((slot) => (
                slot.row >= shownFrom && slot.row <= shownTo && slot.x < viewportWidth
            ))
            .map((slot) => slot.el);

        const setSearchStatus = (query, count) => {
            if (!searchStatus) return;
            const trimmed = String(query || '').trim();
            if (!trimmed) {
                searchStatus.hidden = true;
                searchStatus.textContent = '';
                return;
            }
            const noun = count === 1 ? 'photo' : 'photos';
            searchStatus.hidden = false;
            searchStatus.textContent = `${count} ${noun} for '${trimmed}'`;
        };

        const syncSearchClear = () => {
            if (!searchClear) return;
            const show = !!(searchInput && searchInput.value) || searchActive;
            searchClear.hidden = !show;
        };

        const destroySearchBoard = () => {
            if (hoverSlot && hoverSlot.search) dropHover(true);
            searchPool.forEach((slot) => {
                if (slot.reveal) {
                    slot.reveal.clear({
                        container: slot.copyEl,
                        textEls: slot.copyFields || [],
                        ruleEl: slot.copyRule,
                        innerEl: slot.copyInner,
                    });
                    slot.reveal = null;
                }
                slot.copyEl = null;
                if (slot.searchOpen) slot.stopLook();
                slot.searchOpen = false;
            });
            searchBands.slice().forEach(dropSearchBand);
            searchBoard.classList.remove('is-band-slide');
            searchPool.length = 0;
            searchRows.length = 0;
            searchBoard.replaceChildren();
            searchBoard.hidden = true;
            searchBoard.setAttribute('aria-hidden', 'true');
            searchBoard.classList.remove('is-viewer-open', 'is-empty', 'is-stacked', 'is-sliding');
            searchBoard.style.height = '';
            searchBoard.style.visibility = '';
            searchBoard.style.pointerEvents = '';
        };

        const hideGalleryForSearch = () => {
            if (!searchActive) storedSectionHeight = section.style.height;
            gallerySearchFading = false;
            if (hoverSlot) dropHover(true);
            stream.rest();
            searchActive = true;
            inView = true;
            section.classList.add('is-search-hidden');
            section.style.visibility = 'hidden';
            section.style.pointerEvents = 'none';
            section.setAttribute('aria-hidden', 'true');
            section.style.height = '0px';
        };

        const restoreGalleryAfterSearch = () => {
            searchActive = false;
            inView = true;
            section.classList.remove('is-search-hidden');
            section.style.height = storedSectionHeight || '';
            section.style.visibility = '';
            section.style.pointerEvents = '';
            section.removeAttribute('aria-hidden');
            applyHeaderRowGap();
            applyLayoutMetrics();
            fitStream();
            cacheStreamOrigin();
        };

        const searchInsetPx = () => itemGap;
        const MOBILE_SEARCH_COPY_GAP_PX = 12;
        const MOBILE_SEARCH_SLIDE_MS = 300;

        const queryFromInput = () => String(searchInput?.value || '').trim();

        const mobileSearchLayout = () => window.innerWidth < MOBILE_BREAKPOINT_PX;

        const searchOutgoingSelector = '.stream-item, .stream-search-empty, .stream-search-copy, .stream-search-band';

        const ensureSearchRow = (index) => {
            if (searchRows[index]) return searchRows[index];
            const rowEl = document.createElement('div');
            rowEl.className = 'floating-streams-row';
            rowEl.dataset.rowIndex = String(index);
            rowEl.style.top = `${index * stridePx() + searchRowShift(index)}px`;
            rowEl.style.height = `${itemHeight}px`;
            searchBoard.append(rowEl);
            searchRows[index] = rowEl;
            return rowEl;
        };

        const syncSearchBoardHeight = (rowCount, empty) => {
            if (empty) {
                searchBoard.style.height = `${Math.max(160, viewHeight() - Math.round(viewOriginY))}px`;
                return;
            }
            const count = Math.max(1, rowCount);
            const boardHeight = (count - 1) * stridePx() + itemHeight + labelClearancePx(itemHeight)
                + searchRowShift(count);
            searchBoard.style.height = `${Math.max(boardHeight, itemHeight)}px`;
        };

        const measureSearchHits = (hits) => {
            const gap = searchInsetPx();
            const rowWidth = Math.max(
                1,
                searchBoard.clientWidth || viewportWidth || window.innerWidth
            );
            const maxContent = Math.max(1, rowWidth - gap * 2);
            const packed = [];
            let current = [];
            let rowContent = 0;
            (hits || []).forEach((hit) => {
                const aspect = aspectFor(hit.item);
                const width = itemHeight * (aspect || 1);
                const extra = current.length ? gap + width : width;
                if (current.length && rowContent + extra > maxContent) {
                    packed.push(current);
                    current = [];
                    rowContent = 0;
                }
                current.push({ hit, width, aspect });
                rowContent += current.length === 1 ? width : gap + width;
            });
            if (current.length) packed.push(current);
            const positions = [];
            packed.forEach((items, rowIndex) => {
                const contentWidth = items.reduce(
                    (sum, item, index) => sum + item.width + (index ? gap : 0),
                    0
                );
                let x = Math.round((rowWidth - contentWidth) / 2);
                x = Math.max(gap, Math.min(x, rowWidth - gap - contentWidth));
                items.forEach((item) => {
                    positions.push({
                        hit: item.hit,
                        row: rowIndex,
                        x,
                        width: item.width,
                        aspect: item.aspect,
                    });
                    x += item.width + gap;
                });
            });
            return positions;
        };

        const searchBoardWidth = () => {
            if (window.innerWidth < MOBILE_BREAKPOINT_PX) return Math.max(1, layoutWidth);
            return Math.max(1, searchBoard.clientWidth || viewportWidth || window.innerWidth);
        };

        // Vertical space between mobile search results, and the minimum
        // distance an auto-scrolled white frame may sit from the top.
        const mobilePhotoGapPx = () => Math.round(searchBoardWidth() * 0.2);

        const MOBILE_TITLE_RESERVE_PX = 40;

        // Outer frame, border included, stays inside 4% side margins and is
        // centered. A portrait frame shrinks, keeping the border ratio, so
        // the photo and its title line fit under the pinned header.
        const mobileTitleReserve = (spec, width) => {
            const info = photoLabelFor(spec);
            const title = info && String(info.title || '').trim();
            if (!title || !(width > 0)) return MOBILE_TITLE_RESERVE_PX;
            const host = document.createElement('div');
            host.className = 'stream-search-copy';
            host.style.visibility = 'hidden';
            host.style.pointerEvents = 'none';
            host.style.left = '0';
            host.style.top = '0';
            host.style.width = `${Math.round(width)}px`;
            host.style.height = 'auto';
            const probe = document.createElement('i');
            probe.className = 'stream-panel-title';
            host.append(probe);
            section.append(host);
            setMarkedText(probe, title);
            const height = Math.ceil(probe.getBoundingClientRect().height);
            host.remove();
            return Math.max(MOBILE_TITLE_RESERVE_PX, height + MOBILE_SEARCH_COPY_GAP_PX);
        };

        const fitMobileFrame = (boardW, aspect, hasDesc, gapAbove, reservePx, limitHeight) => {
            const safeAspect = aspect > 0 ? aspect : 1;
            const desk = desktopViewerPhotoSize(safeAspect, hasDesc);
            const ratio = desk.width > 0 ? desk.border / desk.width : 0;
            const maxOuterW = Math.max(1, boardW * 0.92);
            const reserve = reservePx > 0 ? reservePx : MOBILE_TITLE_RESERVE_PX;
            const maxOuterH = limitHeight
                ? Math.max(80, viewHeight() - chromeBottomPx() - Math.max(0, gapAbove) - reserve)
                : Number.POSITIVE_INFINITY;
            let photoW = maxOuterW / (1 + 2 * ratio);
            const outerH = photoW * (1 / safeAspect + 2 * ratio);
            if (outerH > maxOuterH) photoW = maxOuterH / (1 / safeAspect + 2 * ratio);
            let border = Math.max(1, Math.round(ratio * photoW));
            photoW = Math.max(1, Math.round(photoW));
            let photoH = Math.max(1, Math.round(photoW / safeAspect));
            if (photoH + border * 2 > maxOuterH) {
                photoH = Math.max(1, Math.floor(maxOuterH - border * 2));
                photoW = Math.max(1, Math.round(photoH * safeAspect));
                border = Math.max(1, Math.round(ratio * photoW));
                if (photoH + border * 2 > maxOuterH) {
                    photoH = Math.max(1, Math.floor(maxOuterH - border * 2));
                }
            }
            let outerW = photoW + border * 2;
            if ((boardW - outerW) % 2 !== 0) {
                photoW = Math.max(1, photoW - 1);
                photoH = Math.max(1, Math.min(photoH, Math.round(photoW / safeAspect)));
                if (photoH + border * 2 > maxOuterH) {
                    photoH = Math.max(1, Math.floor(maxOuterH - border * 2));
                }
                outerW = photoW + border * 2;
            }
            const frameLeft = Math.floor((boardW - outerW) / 2);
            return { frameW: outerW, frameLeft, border, photoW, photoH };
        };

        const fitMobileFrameFor = (boardW, spec, aspect, gapAbove, limitHeight) => {
            const hasDesc = photoHasDescription(spec);
            let frame = fitMobileFrame(boardW, aspect, hasDesc, gapAbove, MOBILE_TITLE_RESERVE_PX, limitHeight);
            let reserve = mobileTitleReserve(spec, frame.frameW);
            if (reserve !== MOBILE_TITLE_RESERVE_PX) {
                frame = fitMobileFrame(boardW, aspect, hasDesc, gapAbove, reserve, limitHeight);
                const again = mobileTitleReserve(spec, frame.frameW);
                if (again !== reserve) {
                    frame = fitMobileFrame(boardW, aspect, hasDesc, gapAbove, again, limitHeight);
                }
            }
            return frame;
        };

        // One photo per row. The white frame's outer edge is at most 92% of
        // the board (4% each side) and centered. The gap under a frame, or
        // under open text, is 20% of that width.
        const measureMobileSearchHits = (hits) => {
            const rowWidth = searchBoardWidth();
            const gapAbove = mobilePhotoGapPx();
            return (hits || []).map((hit, row) => {
                const aspect = aspectFor(hit.item) || 1;
                const frame = fitMobileFrameFor(rowWidth, hit.item, aspect, gapAbove, false);
                return {
                    hit,
                    row,
                    aspect,
                    width: frame.photoW,
                    photoH: frame.photoH,
                    border: frame.border,
                    x: frame.frameLeft + frame.border,
                };
            });
        };

        const layoutMobileSearch = () => {
            const ordered = searchPool.slice().sort((a, b) => a.row - b.row);
            const gap = mobilePhotoGapPx();
            let y = 0;
            ordered.forEach((slot, index) => {
                const border = slot.searchBorder || 0;
                const photoH = slot.photoH || itemHeight;
                const copyH = slot.searchOpen ? (slot.copyHeight || 0) : 0;
                const copyGap = copyH > 0 ? MOBILE_SEARCH_COPY_GAP_PX : 0;
                const rowH = border * 2 + photoH + copyGap + copyH;
                const rowEl = searchRows[slot.row];
                if (rowEl) {
                    rowEl.style.top = `${Math.round(y)}px`;
                    rowEl.style.height = `${Math.round(rowH)}px`;
                }
                if (slot.copyEl) {
                    slot.copyEl.style.top = `${Math.round(border * 2 + photoH + (copyH > 0 ? MOBILE_SEARCH_COPY_GAP_PX : 0))}px`;
                    slot.copyEl.style.left = `${Math.round(slot.x - border)}px`;
                    slot.copyEl.style.width = `${Math.round(slot.width + border * 2)}px`;
                }
                y += rowH;
                if (index < ordered.length - 1) y += gap;
            });
            searchBoard.style.height = `${Math.max(1, Math.round(y + 24))}px`;
        };

        const MOBILE_OPEN_SCROLL_MS = 400;
        const MOBILE_SCROLL_EASE = [0.25, 0.1, 0.25, 1];
        let mobileOpenScroll = null;
        let openTouchId = null;
        const scrollLimit = () => Math.max(
            0,
            (document.scrollingElement || document.documentElement).scrollHeight - viewHeight()
        );
        const cancelMobileOpenScroll = () => {
            if (!mobileOpenScroll) return;
            if (mobileOpenScroll.timer) clearTimeout(mobileOpenScroll.timer);
            mobileOpenScroll = null;
        };

        // Park the white frame one gap under the pinned header. Scroll and
        // visualViewport events from Safari's toolbar must not cancel it.
        const scrollOpenedBandIntoView = (frameEl, gapAbove, atOnce = false) => {
            if (window.innerWidth >= MOBILE_BREAKPOINT_PX || !frameEl) return;
            cancelMobileOpenScroll();
            const gap = Math.max(0, gapAbove || 0);
            // 2 px less, so that no sliver of the row above shows under the header.
            const wantedTop = () => chromeBottomPx() + gap - 2;
            const frameTop = frameEl.getBoundingClientRect().top;
            const delta = frameTop - wantedTop();
            if (Math.abs(delta) <= 1 && !atOnce) return;
            const startY = window.scrollY || window.pageYOffset || 0;
            const targetY = Math.max(0, Math.min(scrollLimit(), startY + delta));
            const settle = () => {
                if (mobileOpenScroll) {
                    if (mobileOpenScroll.timer) clearTimeout(mobileOpenScroll.timer);
                    mobileOpenScroll = null;
                }
                if (!frameEl.isConnected) return;
                const fix = frameEl.getBoundingClientRect().top - wantedTop();
                if (Math.abs(fix) <= 1) return;
                const y = window.scrollY || window.pageYOffset || 0;
                window.scrollTo(notch, Math.max(0, Math.min(scrollLimit(), y + fix)));
            };
            if (Math.abs(targetY - startY) <= 1 || reducedMotion || atOnce) {
                window.scrollTo(notch, targetY);
                settle();
                // A phone that has just been turned may still move the page itself.
                if (atOnce) mobileOpenScroll = { timer: window.setTimeout(settle, 400), touchId: null };
                return;
            }
            const state = { timer: 0, touchId: openTouchId };
            const t0 = performance.now();
            const step = () => {
                if (mobileOpenScroll !== state) return;
                const raw = Math.min(1, (performance.now() - t0) / MOBILE_OPEN_SCROLL_MS);
                const y = startY + (targetY - startY) * easeBezier(MOBILE_SCROLL_EASE, raw);
                window.scrollTo(notch, y);
                if (raw < 1) state.timer = window.setTimeout(step, 16);
                else settle();
            };
            mobileOpenScroll = state;
            state.timer = window.setTimeout(step, 16);
        };

        const searchCopyFields = (slot) => [
            slot.copyTitle,
            slot.copyYear,
            slot.copyDetails,
            slot.copyText,
            ...(slot.copyLinks ? [...slot.copyLinks.querySelectorAll('a')] : []),
        ].filter(Boolean);

        const clearSearchCopyReveal = (slot) => {
            if (!slot?.reveal) return;
            slot.reveal.clear({
                container: slot.copyEl,
                textEls: slot.copyFields || searchCopyFields(slot),
                ruleEl: slot.copyRule,
                innerEl: slot.copyInner,
            });
            slot.reveal = null;
        };

        const fillSearchCopy = (slot, copy) => {
            const info = photoLabelFor(slot.spec);
            const details = info && String(info.details || '').trim();
            const description = info && String(info.description || '').trim();
            const links = info && Array.isArray(info.links) ? info.links : [];
            const inner = document.createElement('div');
            inner.className = 'stream-search-copy-inner';
            const title = document.createElement('i');
            title.className = 'stream-panel-title';
            const year = document.createElement('div');
            year.className = 'stream-panel-year';
            const detailEl = document.createElement('div');
            detailEl.className = 'stream-panel-details';
            const rule = document.createElement('div');
            rule.className = 'stream-panel-rule';
            const text = document.createElement('p');
            text.className = 'stream-panel-text';
            const linkWrap = document.createElement('div');
            linkWrap.className = 'stream-panel-links';
            inner.append(title, year, detailEl);
            copy.append(inner, rule, text, linkWrap);
            setMarkedText(title, info ? info.title : '');
            year.textContent = info && info.year ? info.year : '';
            year.hidden = !(info && info.year);
            setMarkedText(detailEl, details);
            detailEl.hidden = !details;
            setDescriptionText(text, description);
            text.hidden = !description;
            rule.hidden = !description;
            links.forEach((link) => {
                if (!link || !link.url || !link.text) return;
                const anchor = document.createElement('a');
                anchor.className = 'stream-panel-link is-ready';
                anchor.href = link.url;
                anchor.target = '_blank';
                anchor.rel = 'noopener noreferrer';
                anchor.textContent = link.text;
                anchor.addEventListener('click', (event) => {
                    event.stopPropagation();
                });
                linkWrap.append(anchor);
            });
            linkWrap.hidden = !linkWrap.childNodes.length;
            const cart = createCartMark('is-under', () => [title, year, detailEl, text, linkWrap]);
            cart.setPhoto(slot.spec, info?.title);
            copy.append(cart.el);
            slot.copyInner = inner;
            slot.copyTitle = title;
            slot.copyYear = year;
            slot.copyDetails = detailEl;
            slot.copyRule = rule;
            slot.copyText = text;
            slot.copyLinks = linkWrap;
            slot.copyFields = searchCopyFields(slot);
        };

        const startSearchCopyReveal = (slot) => {
            clearSearchCopyReveal(slot);
            const reveal = createTextReveal({
                sweepMs: GALLERY_SWEEP_MS,
                charMinMs: GALLERY_CHAR_MIN_MS,
                charExtraMs: GALLERY_CHAR_EXTRA_MS,
            });
            slot.reveal = reveal;
            const textEls = (slot.copyFields || []).filter((el) => el && !el.hidden && el.textContent);
            const started = reveal.start({
                container: slot.copyEl,
                textEls,
                ruleEl: null,
                innerEl: slot.copyInner,
                reducedMotion,
                sweepWidth: slot.width,
                lineStaggerMs: reducedMotion ? 0 : 180,
            });
            if (slot.copyRule && !slot.copyRule.hidden) {
                const linesBefore = [slot.copyTitle, slot.copyYear, slot.copyDetails]
                    .filter((el) => el && !el.hidden && el.textContent).length;
                slot.copyRule.style.opacity = '0';
                window.setTimeout(() => {
                    if (!slot.copyRule) return;
                    slot.copyRule.style.transition = 'opacity 180ms ease';
                    slot.copyRule.style.opacity = '1';
                }, reducedMotion ? 0 : linesBefore * 180);
            }
            if (!started || reducedMotion) {
                slot.copyFields.forEach((el) => {
                    if (el && el.tagName === 'A') el.classList.add('is-ready');
                });
            }
        };

        const measureSearchCopy = (slot) => {
            const rowEl = searchRows[slot.row];
            if (!rowEl) return 0;
            const copy = document.createElement('div');
            copy.className = 'stream-search-copy';
            fillSearchCopy(slot, copy);
            const border = slot.searchBorder || 0;
            copy.style.left = `${Math.round(slot.x - border)}px`;
            copy.style.width = `${Math.round(slot.width + border * 2)}px`;
            copy.style.height = 'auto';
            copy.style.visibility = 'hidden';
            copy.style.pointerEvents = 'none';
            rowEl.append(copy);
            const height = Math.ceil(copy.getBoundingClientRect().height);
            copy.style.visibility = '';
            copy.style.height = 'auto';
            copy.style.overflow = 'visible';
            copy.style.pointerEvents = 'auto';
            slot.copyEl = copy;
            slot.copyHeight = height;
            return height;
        };

        const toggleMobileSearchCopy = (slot) => {
            if (!searchActive || !slot?.el || !mobileSearchLayout()) return;
            if (slot.searchOpen) {
                cancelMobileOpenScroll();
                slot.stopLook();
                slot.el.setAttribute('aria-expanded', 'false');
                const copy = slot.copyEl;
                if (copy && !reducedMotion) {
                    copy.style.transition = 'opacity 180ms ease';
                    copy.style.opacity = '0';
                }
                const token = (slot.copyToken || 0) + 1;
                slot.copyToken = token;
                window.setTimeout(() => {
                    if (slot.copyToken !== token || !slot.searchOpen) return;
                    slot.searchOpen = false;
                    clearSearchCopyReveal(slot);
                    layoutMobileSearch();
                    window.setTimeout(() => {
                        if (slot.copyToken !== token || slot.searchOpen) return;
                        if (slot.copyEl) slot.copyEl.remove();
                        slot.copyEl = null;
                        slot.copyHeight = 0;
                    }, reducedMotion ? 0 : MOBILE_SEARCH_SLIDE_MS + 40);
                }, copy && !reducedMotion ? 180 : 0);
                return;
            }
            if (!slot.copyEl) measureSearchCopy(slot);
            slot.searchOpen = true;
            slot.stopLook = countPhoto(slot.spec.number, slot.el);
            slot.el.setAttribute('aria-expanded', 'true');
            if (slot.copyEl) {
                slot.copyEl.style.opacity = '1';
                slot.copyEl.style.height = 'auto';
                slot.copyEl.style.overflow = 'visible';
            }
            if (slot.copyEl) slot.copyEl.style.opacity = '0';
            layoutMobileSearch();
            const rowEl = searchRows[slot.row];
            if (rowEl) scrollOpenedBandIntoView(rowEl, mobilePhotoGapPx());
            window.setTimeout(() => {
                if (!slot.searchOpen || !slot.copyEl) return;
                slot.copyEl.style.transition = 'none';
                slot.copyEl.style.opacity = '1';
                startSearchCopyReveal(slot);
            }, reducedMotion ? 0 : MOBILE_SEARCH_SLIDE_MS);
        };

        const placeGalleryBands = () => {
            const grouped = new Map();
            galleryBands.forEach((band) => {
                const list = grouped.get(band.row) || [];
                list.push(band);
                grouped.set(band.row, list);
            });
            grouped.forEach((list, row) => {
                let top = (row + 1) * stridePx() + rowShift(row);
                list.forEach((band) => {
                    band.el.style.top = `${Math.round(top)}px`;
                    top += band.height + rowGapPx;
                });
            });
        };

        const placeAllGalleryRows = (slideMs, slideEase) => {
            if (slideMs != null) {
                rowsSlideUntil = performance.now() + slideMs;
                section.style.setProperty('--band-slide-ms', `${slideMs}ms`);
                section.style.setProperty('--band-slide-ease', slideEase || 'ease');
            }
            rows.forEach((row, index) => {
                if (row) placeRow(index);
            });
            placeGalleryBands();
            if (allocatedRows > 0) {
                section.style.height = `${rowTopPx(allocatedRows)}px`;
            }
        };

        const dropBandNodes = (band) => {
            if (!band) return;
            band.stopLook();
            clearSearchCopyReveal(band.slot);
            if (band.photoEl) band.photoEl.remove();
            if (band.el && band.el.parentNode) band.el.remove();
            if (band.slot) {
                band.slot.copyEl = null;
                band.slot.copyHeight = 0;
                band.slot.bandOpen = false;
                if (band.slot.el) {
                    band.slot.el.setAttribute('aria-expanded', 'false');
                    if (photoKey(band.slot.spec) === band.key) {
                        band.slot.paintedOpacity = 1;
                        band.slot.el.style.opacity = '1';
                    }
                }
            }
        };

        const noteBandClose = (reason) => {
            if (process.env.NODE_ENV === 'production') return;
            console.info('[band-close]', reason);
        };

        const dismissGalleryBands = (reason) => {
            if (!galleryBands.length && !closingBands.length) return;
            noteBandClose(reason || 'dismiss');
            cancelMobileOpenScroll();
            closingBands.splice(0).forEach(dropBandNodes);
            galleryBands.splice(0).forEach(dropBandNodes);
            section.classList.remove('is-band-slide');
            placeAllGalleryRows();
        };

        const mobileCloseTarget = (band) => {
            const layout = { inner: { width: band.photoW, height: band.photoH } };
            const slot = band.slot;
            const box = slot?.el ? slot.el.getBoundingClientRect() : null;
            const samePhoto = !!(
                slot
                && box
                && band.key
                && photoKey(slot.spec) === band.key
                && slot.el.parentNode
                && box.left < window.innerWidth
                && box.right > 0
                && box.top < window.innerHeight
                && box.bottom > 0
            );
            if (samePhoto) {
                return {
                    exitRight: false,
                    pose: {
                        x: box.left,
                        y: box.top,
                        scale: box.width / Math.max(1, band.photoW),
                    },
                };
            }
            const next = closeTargetFor(
                slot,
                layout,
                true,
                band.homeWidth,
                band.key,
                band.row
            );
            return {
                exitRight: true,
                pose: {
                    x: next.pose.x,
                    y: band.exitY,
                    scale: next.pose.scale,
                },
            };
        };

        const placeFlyingPhoto = (band, pose) => {
            if (!band.photoEl) return;
            band.photoEl.style.transform = `translate3d(${pose.x}px, ${pose.y}px, 0) scale(${pose.scale})`;
        };

        const applyExitClip = (band) => {
            const photo = band.photoEl;
            if (!photo) return;
            const box = photo.getBoundingClientRect();
            const rowBottom = rowTopInView(band.row) + itemHeight;
            const nextRow = rows[band.row + 1];
            const nextTop = nextRow
                ? nextRow.getBoundingClientRect().top
                : window.innerHeight;
            const topInset = Math.max(0, rowBottom - box.top);
            const bottomInset = Math.max(0, box.bottom - nextTop);
            photo.style.clipPath = `inset(${topInset}px 0px ${bottomInset}px 0px)`;
        };

        const advanceBandCloses = (now) => {
            if (!closingBands.length) return;
            cacheStreamOrigin();
            for (let i = closingBands.length - 1; i >= 0; i -= 1) {
                const band = closingBands[i];
                const raw = Math.min(1, (now - band.t0) / Math.max(1, band.duration));
                const amount = easeClose(raw);
                if (!band.exitRight) {
                    const next = mobileCloseTarget(band);
                    if (next.exitRight) {
                        band.from = startPoseFor(band.pose, next.pose, amount);
                        band.exitRight = true;
                    }
                    band.to = next.pose;
                }
                const pose = raw >= 1
                    ? band.to
                    : lerpPose(band.from, band.to, amount);
                band.pose = pose;
                placeFlyingPhoto(band, pose);
                const frame = frameOpacityFor('closing', amount);
                if (band.photoEl) {
                    band.photoEl.style.boxShadow = `0 0 0 ${band.border}px rgba(255,255,255,${frame})`;
                    if (band.exitRight) applyExitClip(band);
                    else band.photoEl.style.clipPath = '';
                }
                if (raw >= 1) {
                    closingBands.splice(i, 1);
                    dropBandNodes(band);
                }
            }
            if (!galleryBands.length && !closingBands.length) {
                section.classList.remove('is-band-slide');
            }
        };

        const beginBandFlight = (band) => {
            const photo = band.photoEl;
            if (!photo || !galleryBands.includes(band)) {
                const index = galleryBands.indexOf(band);
                if (index >= 0) galleryBands.splice(index, 1);
                dropBandNodes(band);
                placeAllGalleryRows();
                return;
            }
            cacheStreamOrigin();
            const rect = photo.getBoundingClientRect();
            band.exitY = rect.top;
            band.from = { x: rect.left, y: rect.top, scale: 1 };
            band.pose = band.from;
            band.duration = transitionMs;
            band.t0 = performance.now();
            const target = mobileCloseTarget(band);
            band.exitRight = target.exitRight;
            band.to = target.pose;
            photo.classList.add('is-flying');
            photo.style.position = 'fixed';
            photo.style.left = '0';
            photo.style.top = '0';
            photo.style.margin = '0';
            photo.style.width = `${band.photoW}px`;
            photo.style.height = `${band.photoH}px`;
            photo.style.transformOrigin = '0 0';
            photo.style.transition = 'none';
            photo.style.pointerEvents = 'none';
            photo.style.zIndex = '6';
            document.body.append(photo);
            placeFlyingPhoto(band, band.from);
            galleryBands.splice(galleryBands.indexOf(band), 1);
            closingBands.push(band);
            if (band.el) {
                band.el.style.pointerEvents = 'none';
                band.el.style.height = '0px';
                band.el.style.overflow = 'hidden';
            }
            section.classList.add('is-band-slide');
            placeAllGalleryRows(transitionMs, CLOSE_EASING);
            play();
        };

        const syncBandLarges = () => {
            if (!galleryBands.length) return;
            const margin = viewHeight();
            galleryBands.forEach((band) => {
                if (band.closing || !band.el || !band.largeEl || !band.spec) return;
                const rect = band.el.getBoundingClientRect();
                const near = rect.bottom > -margin && rect.top < margin * 2;
                if (near && !band.largeOn && !band.largeLoading) {
                    band.largeLoading = true;
                    abortOtherLarges(band.spec.srcFull);
                    loadLarge(band.spec, { priority: 'high', reason: 'open' }).then((image) => {
                        band.largeLoading = false;
                        if (!cancelled) loader.run();
                        if (!image || !galleryBands.includes(band) || band.closing) return;
                        const box = band.el.getBoundingClientRect();
                        const stillNear = box.bottom > -viewHeight() && box.top < viewHeight() * 2;
                        if (!stillNear) return;
                        if (band.largeEl.getAttribute('src') !== image.src) {
                            band.largeEl.src = image.src;
                        }
                        band.largeEl.style.opacity = '1';
                        band.largeOn = true;
                    });
                    return;
                }
                if (!near && band.largeOn && band.largeEl) {
                    band.largeEl.removeAttribute('src');
                    band.largeEl.style.opacity = '0';
                    band.largeOn = false;
                }
            });
        };

        const frameForMobileBand = (spec, aspect) => {
            const boardW = window.innerWidth < MOBILE_BREAKPOINT_PX
                ? layoutWidth
                : Math.max(1, section.clientWidth || viewportWidth || window.innerWidth);
            return fitMobileFrameFor(boardW, spec, aspect, rowGapPx, true);
        };

        const closeGalleryBand = (existing, reason) => {
            if (!existing || existing.closing || !galleryBands.includes(existing)) return;
            noteBandClose(reason || 'close');
            cancelMobileOpenScroll();
            existing.stopLook();
            existing.closing = true;
            if (existing.slot?.el) existing.slot.el.setAttribute('aria-expanded', 'false');
            const copy = existing.slot && existing.slot.copyEl;
            if (copy && !reducedMotion) {
                copy.style.transition = `opacity ${GALLERY_TEXT_OUT_MS}ms ease`;
                copy.style.opacity = '0';
                copy.style.pointerEvents = 'none';
            }
            const token = (existing.token || 0) + 1;
            existing.token = token;
            window.setTimeout(() => {
                if (existing.token !== token || !galleryBands.includes(existing)) return;
                if (reducedMotion) {
                    galleryBands.splice(galleryBands.indexOf(existing), 1);
                    dropBandNodes(existing);
                    placeAllGalleryRows();
                    return;
                }
                beginBandFlight(existing);
            }, copy && !reducedMotion ? GALLERY_TEXT_OUT_MS : 0);
        };

        // At once: the photo is there right away, without growing out of its row.
        const toggleGalleryBand = (slot, atOnce = false) => {
            if (!slot?.el || slot.search || window.innerWidth >= MOBILE_BREAKPOINT_PX) return;
            const still = reducedMotion || atOnce;
            const key = photoKey(slot.spec);
            if (closingBands.some((band) => band.slot === slot && band.key === key)) return;
            const existing = galleryBands.find((band) => band.slot === slot && band.key === key);
            if (existing) {
                closeGalleryBand(existing, 'tile');
                return;
            }
            const aspect = slot.aspectRatio || viewerAspect(slot.spec, slot);
            const frame = frameForMobileBand(slot.spec, aspect);
            const bandEl = document.createElement('div');
            bandEl.className = 'stream-mobile-band';
            const photoEl = document.createElement('div');
            photoEl.className = 'stream-mobile-photo';
            photoZoom.watch(photoEl);
            const small = document.createElement('img');
            small.alt = '';
            small.draggable = false;
            const shown = slot.spec && slot.spec.img;
            small.src = (shown && (shown.currentSrc || shown.src)) || slot.spec.src || '';
            const large = document.createElement('img');
            large.className = 'stream-mobile-large';
            large.alt = '';
            large.draggable = false;
            photoEl.append(small, large);
            photoEl.style.left = `${frame.frameLeft + frame.border}px`;
            photoEl.style.top = `${frame.border}px`;
            photoEl.style.width = `${frame.photoW}px`;
            photoEl.style.height = `${frame.photoH}px`;
            photoEl.style.boxShadow = `0 0 0 ${frame.border}px rgba(255,255,255,0)`;
            bandEl.append(photoEl);
            const rowTop = rowTopPx(slot.row);
            const bandTop = (slot.row + 1) * stridePx() + rowShift(slot.row);
            const scale = frame.photoW > 0 ? slot.width / frame.photoW : 1;
            const fromTransform = `translate(${Math.round(slot.x - (frame.frameLeft + frame.border))}px, ${Math.round(rowTop - (bandTop + frame.border))}px) scale(${scale})`;
            photoEl.style.transformOrigin = '0 0';
            photoEl.style.transform = still ? 'none' : fromTransform;
            section.append(bandEl);
            const copy = document.createElement('div');
            copy.className = 'stream-search-copy';
            fillSearchCopy(slot, copy);
            copy.style.left = `${Math.round(frame.frameLeft)}px`;
            copy.style.width = `${Math.round(frame.frameW)}px`;
            copy.style.top = `${frame.border * 2 + frame.photoH + MOBILE_SEARCH_COPY_GAP_PX}px`;
            copy.style.height = 'auto';
            copy.style.visibility = 'hidden';
            bandEl.append(copy);
            const copyH = Math.ceil(copy.getBoundingClientRect().height);
            copy.style.visibility = '';
            slot.copyEl = copy;
            slot.copyHeight = copyH;
            const height = frame.border * 2 + frame.photoH + MOBILE_SEARCH_COPY_GAP_PX + copyH;
            bandEl.style.height = `${height}px`;
            const band = {
                slot,
                row: slot.row,
                el: bandEl,
                photoEl,
                largeEl: large,
                spec: slot.spec,
                key,
                homeWidth: slot.width,
                photoW: frame.photoW,
                photoH: frame.photoH,
                border: frame.border,
                height,
                token: 1,
                closing: false,
                largeOn: false,
                largeLoading: false,
                stopLook: countPhoto(slot.spec.number, photoEl, atOnce),
            };
            galleryBands.push(band);
            slot.bandOpen = true;
            slot.paintedOpacity = 0;
            slot.el.style.opacity = '0';
            slot.el.setAttribute('aria-expanded', 'true');
            photoEl.addEventListener('click', (event) => {
                event.stopPropagation();
                if (isGhostClick()) return;
                closeGalleryBand(band, 'photo');
            });
            copy.style.opacity = '0';
            if (atOnce) {
                placeAllGalleryRows();
            } else {
                section.classList.add('is-band-slide');
                placeAllGalleryRows(MOBILE_SEARCH_SLIDE_MS, 'ease');
            }
            scrollOpenedBandIntoView(bandEl, rowGapPx, atOnce);
            syncBandLarges();
            window.setTimeout(() => {
                if (!galleryBands.includes(band) || band.closing) return;
                copy.style.opacity = '1';
                startSearchCopyReveal(slot);
            }, still ? 0 : MOBILE_SEARCH_SLIDE_MS);
            if (!still) {
                window.setTimeout(() => {
                    if (!galleryBands.includes(band) || band.closing) return;
                    photoEl.style.transition = 'transform 300ms ease, box-shadow 300ms ease';
                    photoEl.style.boxShadow = `0 0 0 ${frame.border}px #fff`;
                    photoEl.style.transform = 'none';
                }, 20);
            } else {
                photoEl.style.boxShadow = `0 0 0 ${frame.border}px #fff`;
            }
        };

        const createSearchSlot = (pos, index) => {
            const rowEl = ensureSearchRow(pos.row);
            const el = document.createElement('div');
            const img = document.createElement('img');
            img.alt = '';
            img.draggable = false;
            img.loading = index < 16 ? 'eager' : 'lazy';
            img.decoding = 'async';
            img.src = encodeURI(pos.hit.item.src);
            img.addEventListener('error', () => {
                img.src = encodeURI(pos.hit.item.srcSmall);
            }, { once: true });
            el.append(img);
            rowEl.append(el);
            const spec = {
                ...pos.hit.item,
                aspectRatio: pos.aspect,
                img,
            };
            const slot = {
                id: 90000 + index,
                el,
                row: pos.row,
                x: pos.x,
                width: pos.width,
                aspectRatio: pos.aspect,
                speed: 0,
                scale: 1,
                frozen: false,
                search: true,
                hit: pos.hit,
                spec,
            };
            bindSearchTile(slot);
            photoZoom.watch(el);
            slot.photoH = pos.photoH || itemHeight;
            slot.searchBorder = pos.border || 0;
            el.style.width = `${pos.width}px`;
            el.style.height = `${slot.photoH}px`;
            if (slot.searchBorder) {
                el.style.top = `${slot.searchBorder}px`;
                el.style.boxShadow = `0 0 0 ${slot.searchBorder}px #fff`;
                el.setAttribute('aria-label', 'Show details');
                el.setAttribute('aria-expanded', 'false');
                if (slot.spec && slot.spec.number != null) {
                    el.dataset.photo = String(slot.spec.number);
                }
            }
            paint(slot);
            return slot;
        };

        const showSearchEmpty = () => {
            searchBoard.classList.add('is-empty');
            const emptyEl = document.createElement('p');
            emptyEl.className = 'stream-search-empty';
            emptyEl.textContent = 'No photos found';
            emptyEl.style.opacity = '0';
            searchBoard.append(emptyEl);
            return emptyEl;
        };

        const revealSearchBoard = () => {
            searchBoard.hidden = false;
            searchBoard.removeAttribute('aria-hidden');
            searchBoard.style.visibility = '';
            searchBoard.style.pointerEvents = '';
        };

        const SEARCH_RELAYOUT_MIN_WIDTH_PX = 20;
        const currentSearchSize = () => ({ width: window.innerWidth, height: viewHeight() });
        let searchLayoutSize = currentSearchSize();
        let searchLayoutStale = false;
        const searchSizeChanged = () => (
            Math.abs(window.innerWidth - searchLayoutSize.width) > SEARCH_RELAYOUT_MIN_WIDTH_PX
            || Math.abs(viewHeight() - searchLayoutSize.height) >= 1
        );

        const buildSearchLayout = (hits) => {
            destroySearchBoard();
            revealSearchBoard();
            applyLayoutMetrics();
            cacheStreamOrigin();
            searchLayoutSize = currentSearchSize();
            searchLayoutStale = false;
            if (!hits.length) {
                const emptyEl = showSearchEmpty();
                syncSearchBoardHeight(0, true);
                return [emptyEl];
            }
            searchBoard.classList.remove('is-empty');
            const stacked = mobileSearchLayout();
            searchBoard.classList.toggle('is-stacked', stacked);
            const positions = stacked ? measureMobileSearchHits(hits) : measureSearchHits(hits);
            positions.forEach((pos, index) => {
                const slot = createSearchSlot(pos, index);
                slot.el.style.opacity = '0';
                searchPool.push(slot);
            });
            if (stacked) {
                layoutMobileSearch();
                if (!reducedMotion) searchBoard.classList.add('is-sliding');
            } else {
                const usedRows = searchPool.reduce((max, slot) => Math.max(max, slot.row + 1), 0);
                syncSearchBoardHeight(usedRows, false);
            }
            return searchPool.map((slot) => slot.el);
        };

        // Re-packs the existing result tiles for the current size. The
        // elements, their listeners and hover state are kept.
        const relayoutSearchBoard = () => {
            applyLayoutMetrics();
            cacheStreamOrigin();
            searchLayoutSize = currentSearchSize();
            searchLayoutStale = false;
            if (!searchPool.length) {
                if (searchBoard.classList.contains('is-empty')) syncSearchBoardHeight(0, true);
                return;
            }
            const stacked = mobileSearchLayout();
            searchBoard.classList.toggle('is-stacked', stacked);
            const hits = searchPool.map((slot) => slot.hit);
            const positions = stacked ? measureMobileSearchHits(hits) : measureSearchHits(hits);
            positions.forEach((pos, index) => {
                const slot = searchPool[index];
                const rowEl = ensureSearchRow(pos.row);
                if (slot.el.parentNode !== rowEl) rowEl.append(slot.el);
                if (slot.copyEl && slot.copyEl.parentNode !== rowEl) rowEl.append(slot.copyEl);
                slot.row = pos.row;
                slot.x = pos.x;
                slot.width = pos.width;
                slot.aspectRatio = pos.aspect;
                slot.photoH = pos.photoH || itemHeight;
                slot.searchBorder = pos.border || 0;
                slot.el.style.width = `${pos.width}px`;
                slot.el.style.height = `${slot.photoH}px`;
                slot.el.style.top = slot.searchBorder ? `${slot.searchBorder}px` : '';
                slot.el.style.boxShadow = slot.searchBorder
                    ? `0 0 0 ${slot.searchBorder}px #fff`
                    : '';
                slot.el.setAttribute('aria-label', slot.searchBorder ? 'Show details' : 'Open image');
                paint(slot);
            });
            const usedRows = positions.reduce((max, pos) => Math.max(max, pos.row + 1), 0);
            searchRows.splice(usedRows).forEach((rowEl) => {
                if (rowEl) rowEl.remove();
            });
            if (stacked) {
                dismissSearchBands();
                layoutMobileSearch();
            } else {
                searchRows.forEach((rowEl) => {
                    rowEl.style.height = `${itemHeight}px`;
                });
                clearSearchFlips();
                refitSearchBands();
                layoutSearchRows();
                syncSearchBoardHeight(usedRows, false);
            }
            cacheStreamOrigin();
            if (hoverSlot && hoverSlot.search) dropHover(true);
            if (fineHover) syncHover();
        };

        // Desktop search: a clicked result opens in a band under its row,
        // photo on the right and its text beside it, and the rows below slide
        // down to make room. Several can be open at once.
        const searchRowTopPx = (index) => index * stridePx() + searchRowShift(index);

        const placeSearchBands = () => {
            const nextTop = new Map();
            searchBands.forEach((band) => {
                if (band.closing) return;
                const top = nextTop.has(band.row)
                    ? nextTop.get(band.row)
                    : searchRowTopPx(band.row) + stridePx();
                band.top = Math.round(top);
                band.el.style.top = `${band.top}px`;
                nextTop.set(band.row, top + band.height + rowGapPx);
            });
        };

        const layoutSearchRows = () => {
            searchRows.forEach((rowEl, index) => {
                if (rowEl) rowEl.style.top = `${searchRowTopPx(index)}px`;
            });
            placeSearchBands();
        };

        const setSearchBandSlide = (ms, ease) => {
            if (reducedMotion) return;
            searchBoard.style.setProperty('--band-slide-ms', `${ms}ms`);
            searchBoard.style.setProperty('--band-slide-ease', ease);
            searchBoard.classList.add('is-band-slide');
        };

        const searchBandGeometry = (slot) => {
            const spec = slot.spec;
            const aspect = slot.aspectRatio || viewerAspect(spec, slot);
            const hasDesc = photoHasDescription(spec);
            const boardW = searchBoardWidth();
            const panelW = panelWidthPx();
            const sideCost = hasDesc ? panelW + GALLERY_PANEL_GAP_PX : 0;
            const desk = desktopViewerPhotoSize(aspect, hasDesc);
            const chromeH = Math.max(0, chromeBottomPx() + pageScroll());
            const maxTotalW = Math.max(80, boardW - VIEWER_GAP_PX * 2 - sideCost);
            const maxTotalH = Math.max(80, viewHeight() - chromeH - VIEWER_GAP_PX);
            const fit = (border) => fitInBox(
                aspect,
                Math.max(40, Math.min(desk.width, maxTotalW - border * 2)),
                Math.max(40, Math.min(desk.width / aspect, maxTotalH - border * 2))
            );
            let border = desk.border;
            let inner = fit(border);
            if (inner.width < desk.width - 0.5) {
                border = frameBorderForWidth(inner.width, aspect, hasDesc) || border;
                inner = fit(border);
            }
            const photoW = Math.max(1, Math.round(inner.width));
            const photoH = Math.max(1, Math.round(photoW / aspect));
            const totalW = photoW + border * 2;
            const totalH = photoH + border * 2;
            let frameLeft;
            let panelBox;
            if (hasDesc) {
                const groupLeft = Math.max(
                    VIEWER_GAP_PX,
                    Math.round((boardW - (totalW + sideCost)) / 2)
                );
                frameLeft = groupLeft + sideCost;
                panelBox = { compact: false, left: groupLeft, width: panelW };
            } else {
                frameLeft = Math.round((boardW - totalW) / 2);
                const maxWidth = Math.max(80, frameLeft - GALLERY_PANEL_GAP_PX - 8);
                panelBox = {
                    compact: true,
                    maxWidth,
                    left: Math.max(8, frameLeft - GALLERY_PANEL_GAP_PX - maxWidth),
                    width: maxWidth,
                };
            }
            return { boardW, border, photoW, photoH, totalW, totalH, frameLeft, panel: panelBox };
        };

        const buildSearchBandPanel = (spec) => {
            const info = photoLabelFor(spec);
            if (!info) return null;
            const el = document.createElement('div');
            el.className = 'stream-panel stream-band-panel';
            el.style.setProperty('--panel-out-ms', `${GALLERY_TEXT_OUT_MS}ms`);
            const inner = document.createElement('div');
            inner.className = 'stream-panel-inner';
            const copy = document.createElement('div');
            copy.className = 'stream-panel-copy';
            const title = document.createElement('i');
            title.className = 'stream-panel-title';
            const year = document.createElement('div');
            year.className = 'stream-panel-year';
            const details = document.createElement('div');
            details.className = 'stream-panel-details';
            const rule = document.createElement('div');
            rule.className = 'stream-panel-rule';
            const text = document.createElement('p');
            text.className = 'stream-panel-text';
            const links = document.createElement('div');
            links.className = 'stream-panel-links';
            copy.append(title, year, details);
            inner.append(copy, rule, text, links);
            el.append(inner);
            const detailText = String(info.details || '').trim();
            const description = String(info.description || '').trim();
            setMarkedText(title, info.title || '');
            year.textContent = info.year || '';
            year.hidden = !info.year;
            setMarkedText(details, detailText);
            details.hidden = !detailText;
            setDescriptionText(text, description);
            text.hidden = !description;
            rule.hidden = !description;
            (Array.isArray(info.links) ? info.links : []).forEach((link) => {
                if (!link || !link.url || !link.text) return;
                const anchor = document.createElement('a');
                anchor.className = 'stream-panel-link';
                anchor.href = link.url;
                anchor.target = '_blank';
                anchor.rel = 'noopener noreferrer';
                anchor.textContent = link.text;
                anchor.tabIndex = -1;
                anchor.addEventListener('click', (event) => {
                    event.stopPropagation();
                });
                links.append(anchor);
            });
            links.hidden = !links.childNodes.length;
            const fields = () => [title, year, details, text, ...links.querySelectorAll('a')];
            return { el, inner, copy, title, year, details, rule, fields };
        };

        const markBandLinksReady = (panelParts) => {
            panelParts.el.querySelectorAll('a').forEach((anchor) => {
                anchor.style.visibility = '';
                anchor.classList.add('is-ready');
                anchor.dataset.revealReady = '1';
                anchor.removeAttribute('tabindex');
            });
        };

        const clearSearchBandReveal = (band) => {
            if (!band.reveal || !band.panel) return;
            band.reveal.clear({
                container: band.panel.el,
                textEls: band.panel.fields(),
                ruleEl: band.panel.rule,
                innerEl: band.panel.inner,
            });
            band.reveal = null;
        };

        const startSearchBandReveal = (band) => {
            const parts = band.panel;
            if (!parts) return;
            clearSearchBandReveal(band);
            band.reveal = createTextReveal({
                sweepMs: GALLERY_SWEEP_MS,
                charMinMs: GALLERY_CHAR_MIN_MS,
                charExtraMs: GALLERY_CHAR_EXTRA_MS,
            });
            const started = band.reveal.start({
                container: parts.el,
                textEls: parts.fields().filter((el) => el && !el.hidden && el.textContent),
                ruleEl: parts.rule.hidden ? null : parts.rule,
                innerEl: parts.inner,
                reducedMotion,
                sweepWidth: panelWidthPx(),
            });
            if (!started || reducedMotion) markBandLinksReady(parts);
        };

        // Photo and panel inside the band, which sits at board x = 0.
        const applySearchBandGeometry = (band) => {
            const geo = band.geo;
            band.height = geo.totalH;
            band.el.style.height = `${geo.totalH}px`;
            const photo = band.photoEl;
            photo.style.left = `${geo.frameLeft + geo.border}px`;
            photo.style.top = `${geo.border}px`;
            photo.style.width = `${geo.photoW}px`;
            photo.style.height = `${geo.photoH}px`;
            const parts = band.panel;
            if (parts) {
                const box = geo.panel;
                const panelEl = parts.el;
                panelEl.classList.toggle('is-compact', !!box.compact);
                panelEl.style.top = '0px';
                panelEl.style.height = `${geo.totalH}px`;
                let { left, width } = box;
                if (box.compact) {
                    panelEl.style.paddingRight = '0px';
                    panelEl.style.width = `${Math.round(box.maxWidth)}px`;
                    const copyW = Math.ceil(Math.max(
                        parts.copy.getBoundingClientRect().width,
                        parts.title.getBoundingClientRect().width,
                        parts.year.hidden ? 0 : parts.year.getBoundingClientRect().width,
                        parts.details.hidden ? 0 : parts.details.getBoundingClientRect().width
                    ));
                    width = Math.min(box.maxWidth, Math.max(copyW, 1));
                    left = Math.max(8, Math.round(geo.frameLeft - GALLERY_PANEL_GAP_PX - width));
                }
                panelEl.style.paddingRight = `${PANEL_INK_PAD_PX}px`;
                panelEl.style.width = `${Math.round(width) + PANEL_INK_PAD_PX}px`;
                panelEl.style.left = `${Math.round(left)}px`;
            }
            band.cartEl.style.left = `${Math.round(Math.max(8, geo.frameLeft - CART_GAP_PX - CART_MARK_PX))}px`;
            band.cartEl.style.top = `${Math.round(geo.totalH - CART_MARK_PX)}px`;
            if (parts) {
                parts.el.style.height = `${heightAboveCart(geo.totalH, parts.inner.offsetHeight)}px`;
            }
        };

        // Transform that puts the band photo over its tile in the row.
        const searchBandTilePose = (band, extraY = 0) => {
            const { slot, geo } = band;
            const dx = slot.x - (geo.frameLeft + geo.border);
            const dy = searchRowTopPx(slot.row) - (band.top + geo.border) + extraY;
            const scale = geo.photoW > 0 ? slot.width / geo.photoW : 1;
            return `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${scale})`;
        };

        const SEARCH_OPEN_EASE = [0.4, 0, 0.2, 1];
        const SEARCH_OPEN_EASE_CSS = 'cubic-bezier(0.4, 0, 0.2, 1)';
        const searchOpenMs = (distance) => Math.min(
            810,
            Math.max(450, 405 + 0.36 * Math.abs(distance))
        );
        const roundDevicePx = (value) => {
            const dpr = window.devicePixelRatio || 1;
            return Math.round(value * dpr) / dpr;
        };

        let searchBandScroll = null;
        const cancelSearchBandScroll = () => {
            if (!searchBandScroll) return;
            if (searchBandScroll.raf) cancelAnimationFrame(searchBandScroll.raf);
            searchBandScroll = null;
        };
        const finishSearchBandScroll = () => {
            searchBandScroll = null;
            cacheStreamOrigin();
            if (fineHover) syncHover();
        };

        // Open slides on the compositor. Closing still transitions `top`.
        const searchFlipTimers = new WeakMap();
        const translateYOf = (el) => {
            const transform = getComputedStyle(el).transform;
            if (!transform || transform === 'none') return 0;
            return new DOMMatrix(transform).m42 || 0;
        };
        const clearSearchFlip = (el) => {
            if (!el) return;
            const timer = searchFlipTimers.get(el);
            if (timer) {
                window.clearTimeout(timer);
                searchFlipTimers.delete(el);
            }
            if (!el.dataset.flip) return;
            delete el.dataset.flip;
            el.style.transition = '';
            el.style.transform = '';
        };
        const clearSearchFlips = () => {
            searchRows.forEach(clearSearchFlip);
            searchBands.forEach((band) => clearSearchFlip(band.el));
        };
        const visualSearchTop = (el) => {
            if (!el) return null;
            const top = parseFloat(el.style.top);
            if (!Number.isFinite(top)) return null;
            return el.dataset.flip ? top + translateYOf(el) : top;
        };
        const armSearchFlip = (befores) => {
            if (reducedMotion) return [];
            const pending = [];
            befores.forEach(({ el, before }) => {
                if (!el || before == null) return;
                const after = parseFloat(el.style.top);
                if (!Number.isFinite(after) || Math.abs(before - after) < 0.5) {
                    if (el.dataset.flip) clearSearchFlip(el);
                    return;
                }
                const timer = searchFlipTimers.get(el);
                if (timer) window.clearTimeout(timer);
                el.dataset.flip = '1';
                el.style.transition = 'none';
                el.style.transform = `translateY(${before - after}px)`;
                pending.push(el);
            });
            return pending;
        };
        const runSearchFlip = (pending, ms) => {
            if (!pending.length) return;
            pending.forEach((el) => {
                el.style.transition = `transform ${ms}ms ${SEARCH_OPEN_EASE_CSS}`;
                el.style.transform = 'translateY(0)';
                searchFlipTimers.set(el, window.setTimeout(() => clearSearchFlip(el), ms + 50));
            });
        };

        // Center the band's white frame. The target and the clamps are the
        // same at every scroll position. A new open keeps the current
        // position and speed instead of starting the ease over.
        const scrollSearchBandIntoView = (band) => {
            cacheStreamOrigin();
            const frameCenter = viewOriginY + band.top + band.height / 2;
            const startY = pageScroll();
            const targetY = Math.max(
                0,
                Math.min(scrollLimit(), startY + frameCenter - viewHeight() / 2)
            );
            const distance = targetY - startY;
            const ms = searchOpenMs(distance);
            if (reducedMotion || Math.abs(distance) <= 1) {
                if (searchBandScroll) cancelSearchBandScroll();
                window.scrollTo(notch, roundDevicePx(targetY));
                finishSearchBandScroll();
                return ms;
            }
            const now = performance.now();
            if (searchBandScroll) {
                const state = searchBandScroll;
                state.startY = roundDevicePx(startY);
                state.targetY = roundDevicePx(targetY);
                state.v0 = state.velocity || 0;
                state.t0 = now;
                state.duration = ms;
                state.lastY = state.startY;
                state.lastT = now;
                return ms;
            }
            const state = {
                raf: 0,
                startY: roundDevicePx(startY),
                targetY: roundDevicePx(targetY),
                v0: 0,
                velocity: 0,
                t0: now,
                duration: ms,
                lastY: roundDevicePx(startY),
                lastT: now,
            };
            const step = (frameNow) => {
                if (searchBandScroll !== state) return;
                const raw = Math.min(1, (frameNow - state.t0) / state.duration);
                const delta = state.targetY - state.startY;
                let y;
                if (Math.abs(state.v0) > 0.02 && delta !== 0) {
                    let slope = state.v0 * state.duration;
                    if (delta > 0) slope = Math.min(Math.max(0, slope), delta * 3);
                    else slope = Math.max(Math.min(0, slope), delta * 3);
                    const u = raw;
                    const u2 = u * u;
                    const u3 = u2 * u;
                    y = (2 * u3 - 3 * u2 + 1) * state.startY
                        + (u3 - 2 * u2 + u) * slope
                        + (-2 * u3 + 3 * u2) * state.targetY;
                    y = Math.min(Math.max(y, Math.min(state.startY, state.targetY)), Math.max(state.startY, state.targetY));
                } else {
                    y = state.startY + delta * easeBezier(SEARCH_OPEN_EASE, raw);
                }
                y = roundDevicePx(y);
                window.scrollTo(notch, y);
                const dt = frameNow - state.lastT;
                if (dt > 0) state.velocity = (y - state.lastY) / dt;
                state.lastY = y;
                state.lastT = frameNow;
                if (raw < 1) state.raf = requestAnimationFrame(step);
                else finishSearchBandScroll();
            };
            searchBandScroll = state;
            state.raf = requestAnimationFrame(step);
            return ms;
        };

        const loadSearchBandLarge = (band) => {
            if (!band.spec?.srcFull) return;
            loadLarge(band.spec, { priority: 'high', reason: 'open' }).then((image) => {
                if (!image || band.closing || !searchBands.includes(band)) return;
                band.largeEl.src = image.src;
                band.largeEl.style.opacity = '1';
            });
        };

        const clearSearchBandTimers = (band) => {
            band.timers.forEach((id) => window.clearTimeout(id));
            band.timers = [];
        };

        const dropSearchBand = (band) => {
            clearSearchBandTimers(band);
            band.stopLook();
            clearSearchBandReveal(band);
            if (band.el.parentNode) band.el.remove();
            const index = searchBands.indexOf(band);
            if (index >= 0) searchBands.splice(index, 1);
            const slot = band.slot;
            if (slot?.el) {
                slot.el.setAttribute('aria-expanded', 'false');
                if (!searchBands.some((other) => other.slot === slot)) {
                    slot.paintedOpacity = 1;
                    slot.el.style.opacity = '1';
                }
            }
        };

        const finishSearchBandSlide = () => {
            if (searchBands.length) return;
            searchBoard.classList.remove('is-band-slide');
        };

        const dismissSearchBands = () => {
            if (!searchBands.length) return;
            clearSearchFlips();
            searchBands.slice().forEach(dropSearchBand);
            searchBoard.classList.remove('is-band-slide');
            layoutSearchRows();
            if (searchRows.length) syncSearchBoardHeight(searchRows.length, false);
        };

        const closeSearchBand = (band) => {
            if (!band || band.closing) return;
            clearSearchBandTimers(band);
            band.stopLook();
            band.closing = true;
            band.slot.el.setAttribute('aria-expanded', 'false');
            band.cartEl.classList.remove('is-visible');
            const parts = band.panel;
            const fadeText = !!parts && !reducedMotion;
            if (parts) {
                parts.el.style.transition = fadeText ? '' : 'none';
                parts.el.classList.add('is-leaving');
                parts.el.classList.remove('is-shown');
            }
            const fly = () => {
                clearSearchBandReveal(band);
                band.el.style.pointerEvents = 'none';
                if (reducedMotion) {
                    dropSearchBand(band);
                    layoutSearchRows();
                    syncSearchBoardHeight(searchRows.length, false);
                    return;
                }
                const ms = transitionMs;
                clearSearchFlips();
                setSearchBandSlide(ms, CLOSE_EASING);
                layoutSearchRows();
                const photo = band.photoEl;
                photo.style.transition = `transform ${ms}ms ${CLOSE_EASING}, box-shadow ${ms}ms ${CLOSE_EASING}`;
                photo.style.transform = searchBandTilePose(band);
                photo.style.boxShadow = `0 0 0 ${band.geo.border}px rgba(255,255,255,0)`;
                band.timers.push(window.setTimeout(() => {
                    dropSearchBand(band);
                    syncSearchBoardHeight(searchRows.length, false);
                    finishSearchBandSlide();
                }, ms + 20));
            };
            if (fadeText) band.timers.push(window.setTimeout(fly, GALLERY_TEXT_OUT_MS));
            else fly();
        };

        const openSearchBand = (slot) => {
            const geo = searchBandGeometry(slot);
            const bandEl = document.createElement('div');
            bandEl.className = 'stream-search-band';
            const photoEl = document.createElement('div');
            photoEl.className = 'stream-mobile-photo stream-band-photo';
            photoZoom.watch(photoEl);
            const small = document.createElement('img');
            small.alt = '';
            small.draggable = false;
            const shown = slot.spec.img;
            small.src = (shown && (shown.currentSrc || shown.src)) || slot.spec.src || '';
            const large = document.createElement('img');
            large.className = 'stream-mobile-large';
            large.alt = '';
            large.draggable = false;
            large.style.transition = `opacity ${LARGE_CROSSFADE_MS}ms ease`;
            photoEl.append(small, large);
            const panelParts = buildSearchBandPanel(slot.spec);
            const cart = createCartMark('is-in-band', () => (panelParts ? panelParts.fields() : []));
            cart.setPhoto(slot.spec, photoLabelFor(slot.spec)?.title);
            bandEl.append(photoEl, cart.el);
            if (panelParts) bandEl.append(panelParts.el);
            const band = {
                slot,
                spec: slot.spec,
                row: slot.row,
                el: bandEl,
                photoEl,
                largeEl: large,
                cartEl: cart.el,
                panel: panelParts,
                geo,
                height: geo.totalH,
                top: 0,
                closing: false,
                reveal: null,
                timers: [],
                stopLook: countPhoto(slot.spec.number, photoEl),
            };
            searchBoard.append(bandEl);
            applySearchBandGeometry(band);
            searchBands.push(band);
            if (hoverSlot === slot) dropHover(true);
            slot.paintedOpacity = 0;
            slot.el.style.opacity = '0';
            slot.el.setAttribute('aria-expanded', 'true');
            const befores = [];
            searchRows.forEach((el) => {
                if (el) befores.push({ el, before: visualSearchTop(el) });
            });
            searchBands.forEach((item) => {
                if (!item.closing && item.el) befores.push({ el: item.el, before: visualSearchTop(item.el) });
            });
            searchBoard.classList.remove('is-band-slide');
            layoutSearchRows();
            syncSearchBoardHeight(searchRows.length, false);
            photoEl.addEventListener('click', (event) => {
                event.stopPropagation();
                closeSearchBand(band);
            });
            const white = `0 0 0 ${geo.border}px #fff`;
            const pendingFlip = armSearchFlip(befores);
            let ms;
            if (reducedMotion) {
                photoEl.style.boxShadow = white;
                ms = scrollSearchBandIntoView(band);
            } else {
                const rowEl = searchRows[slot.row];
                const tileShift = rowEl && rowEl.dataset.flip ? translateYOf(rowEl) : 0;
                photoEl.style.transformOrigin = '0 0';
                photoEl.style.transition = 'none';
                photoEl.style.transform = searchBandTilePose(band, tileShift);
                photoEl.style.boxShadow = `0 0 0 ${geo.border}px rgba(255,255,255,0)`;
                void searchBoard.offsetWidth;
                ms = scrollSearchBandIntoView(band);
                runSearchFlip(pendingFlip, ms);
                photoEl.style.transition = `transform ${ms}ms ${SEARCH_OPEN_EASE_CSS}, box-shadow ${ms}ms ${SEARCH_OPEN_EASE_CSS}`;
                photoEl.style.transform = 'none';
                photoEl.style.boxShadow = white;
            }
            loadSearchBandLarge(band);
            const showText = () => {
                if (band.closing) return;
                band.cartEl.classList.add('is-visible');
                if (!band.panel) return;
                band.panel.el.classList.remove('is-leaving');
                band.panel.el.style.transition = 'none';
                band.panel.el.classList.add('is-shown');
                void band.panel.el.offsetWidth;
                band.panel.el.style.transition = '';
                startSearchBandReveal(band);
            };
            if (reducedMotion) showText();
            else band.timers.push(window.setTimeout(showText, ms));
        };

        const toggleSearchBand = (slot) => {
            if (!searchActive || !slot?.el || !slot.spec || mobileSearchLayout()) return;
            const existing = searchBands.find((band) => band.slot === slot);
            if (existing) {
                if (!existing.closing) closeSearchBand(existing);
                return;
            }
            openSearchBand(slot);
        };

        // After a resize the bands follow their tiles, which may have moved row.
        const refitSearchBands = () => {
            searchBands.slice().forEach((band) => {
                if (band.closing) {
                    dropSearchBand(band);
                    return;
                }
                band.row = band.slot.row;
                band.geo = searchBandGeometry(band.slot);
                applySearchBandGeometry(band);
                if (band.reveal) {
                    clearSearchBandReveal(band);
                    if (band.panel) markBandLinksReady(band.panel);
                }
            });
        };

        const closeLatestSearchBand = () => {
            for (let i = searchBands.length - 1; i >= 0; i -= 1) {
                if (!searchBands[i].closing) {
                    closeSearchBand(searchBands[i]);
                    return true;
                }
            }
            return false;
        };

        // Back from a search: the rows fill up and drift on, and then their photos
        // come back into view from left to right.
        const returnToGallery = () => {
            layoutHeld = false;
            gallerySearchFading = false;
            introSchedule.length = 0;
            introPlan.clear();
            stream.indexes().forEach(stream.stopEntering);
            mountRange(true);
            inView = true;
            play();
            const incoming = visibleGalleryEls();
            pool.forEach((slot) => {
                slot.paintedOpacity = 1;
                slot.el.style.transition = 'none';
                slot.el.style.opacity = '1';
            });
            incoming.forEach((el) => {
                el.style.opacity = '0';
            });
            return incoming;
        };

        const runSearch = async (rawQuery) => {
            if (!searchInput || viewer || searchBusy) return;
            if (galleryBands.length || closingBands.length) dismissGalleryBands('search');
            const query = String(rawQuery ?? queryFromInput()).trim();
            if (!query) {
                if (searchActive) await exitSearch();
                return;
            }
            const hits = searchPhotos(searchIndex, query);
            setSearchStatus(query, hits.length);
            syncSearchClear();
            searchBusy = true;
            searchReturnQueued = false;
            const gen = searchGen + 1;
            searchGen = gen;
            searchQuery = query;
            const replacing = searchActive;
            if (!replacing) gallerySearchFading = true;
            const outgoing = replacing
                ? [...searchBoard.querySelectorAll(searchOutgoingSelector)]
                : visibleGalleryEls();
            await wipeElements(outgoing, false);
            if (cancelled || searchGen !== gen) {
                searchBusy = false;
                if (!searchActive) gallerySearchFading = false;
                if (searchReturnQueued && searchActive) exitSearch();
                return;
            }
            if (!replacing) {
                hideGalleryForSearch();
                window.scrollTo(notch, 0);
            }
            const incoming = buildSearchLayout(hits);
            await wipeElements(incoming, true);
            if (cancelled || searchGen !== gen) {
                searchBusy = false;
                if (searchReturnQueued && searchActive) exitSearch();
                return;
            }
            incoming.forEach((el) => {
                el.style.transition = '';
            });
            searchPool.forEach((slot) => {
                slot.paintedOpacity = 1;
            });
            cacheStreamOrigin();
            searchBusy = false;
            if (searchReturnQueued || (searchActive && !queryFromInput())) {
                searchReturnQueued = false;
                exitSearch();
            }
        };

        const exitSearch = async () => {
            if (viewer) return;
            if (searchBusy) {
                searchReturnQueued = true;
                return;
            }
            if (!searchActive) {
                if (searchInput) searchInput.value = '';
                setSearchStatus('', 0);
                syncSearchClear();
                gallerySearchFading = false;
                return;
            }
            searchBusy = true;
            searchReturnQueued = false;
            const gen = searchGen + 1;
            searchGen = gen;
            searchQuery = '';
            if (searchInput) searchInput.value = '';
            setSearchStatus('', 0);
            syncSearchClear();
            const outgoing = [...searchBoard.querySelectorAll(searchOutgoingSelector)];
            await wipeElements(outgoing, false);
            if (cancelled || searchGen !== gen) {
                searchBusy = false;
                return;
            }
            destroySearchBoard();
            restoreGalleryAfterSearch();
            await wipeElements(returnToGallery(), true);
            if (cancelled || searchGen !== gen) {
                searchBusy = false;
                return;
            }
            pool.forEach((slot) => {
                slot.el.style.transition = '';
            });
            searchBusy = false;
            syncPlayback();
        };

        const onSearchSubmit = (event) => {
            event.preventDefault();
            runSearch(queryFromInput());
        };

        const onSearchInput = () => {
            syncSearchClear();
            const query = queryFromInput();
            const deletedLetter = searchActive && query.length < String(searchQuery || '').length;
            if (query && !deletedLetter) {
                searchReturnQueued = false;
                return;
            }
            if (!searchActive && !searchBusy) return;
            if (searchBusy) {
                searchReturnQueued = true;
                return;
            }
            exitSearch();
        };

        const onSearchClear = (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (searchActive) {
                exitSearch();
                return;
            }
            if (searchInput) searchInput.value = '';
            setSearchStatus('', 0);
            syncSearchClear();
            searchInput?.focus();
        };

        overlay.addEventListener('click', (event) => {
            if (!viewer) return;
            pointerX = event.clientX;
            pointerY = event.clientY;
            if (viewer.phase === 'open') {
                const slot = slotUnderPointer();
                if (slot && isFramingRow(slot.row) && (slot !== viewer.slot || viewer.tileGone)) {
                    switchTo(slot);
                    return;
                }
            }
            closeViewer();
        });
        closeBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            closeViewer();
        });
        // Acts like the overlay, except while text in it is selected.
        let panelTouchY = 0;
        let panelTouchMoved = false;
        panel.addEventListener('touchstart', (event) => {
            panelTouchMoved = false;
            panelTouchY = event.touches[0] ? event.touches[0].clientY : 0;
        }, { passive: true });
        panel.addEventListener('touchmove', (event) => {
            const y = event.touches[0] ? event.touches[0].clientY : panelTouchY;
            if (Math.abs(y - panelTouchY) > 8) panelTouchMoved = true;
        }, { passive: true });
        panel.addEventListener('click', (event) => {
            if (!viewer) return;
            if (panelTouchMoved) {
                panelTouchMoved = false;
                return;
            }
            if (event.target.closest('a')) return;
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed) return;
            closeViewer();
        });
        const onKeyDown = (event) => {
            if (
                searchBandScroll
                && !event.defaultPrevented
                && (
                    event.key === 'ArrowDown'
                    || event.key === 'ArrowUp'
                    || event.key === 'ArrowLeft'
                    || event.key === 'ArrowRight'
                    || event.key === 'PageDown'
                    || event.key === 'PageUp'
                    || event.key === 'Home'
                    || event.key === 'End'
                    || event.key === ' '
                )
            ) {
                cancelSearchBandScroll();
            }
            if (mobileOpenScroll) cancelMobileOpenScroll();
            if (
                mobileOpenScroll
                && (event.key === 'ArrowDown'
                    || event.key === 'ArrowUp'
                    || event.key === 'PageDown'
                    || event.key === 'PageUp'
                    || event.key === 'Home'
                    || event.key === 'End'
                    || event.key === ' ')
            ) {
                cancelMobileOpenScroll();
            }
            if (event.key === 'Escape') {
                if (viewer) {
                    closeViewer();
                    return;
                }
                if (searchActive && closeLatestSearchBand()) {
                    event.preventDefault();
                    return;
                }
                if (searchActive || (searchInput && searchInput.value)) {
                    event.preventDefault();
                    exitSearch();
                }
                return;
            }
            if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
                const target = event.target;
                const typing = target && (
                    target.tagName === 'INPUT'
                    || target.tagName === 'TEXTAREA'
                    || target.isContentEditable
                );
                if (typing || !searchInput || viewer) return;
                event.preventDefault();
                searchInput.focus();
            }
        };
        const swallowGhostClick = (event) => {
            if (!swallowNextClick) return;
            swallowNextClick = false;
            event.preventDefault();
            event.stopPropagation();
        };
        document.addEventListener('click', swallowGhostClick, true);
        document.addEventListener('keydown', onKeyDown);

        // Two fingers on an opened photo zoom that photo, never the page.
        const openedPhotoUnder = (touches) => {
            if (viewer) {
                if (viewer.phase !== 'open' || viewer.departures.length) return null;
                const box = activeFlyer.body.getBoundingClientRect();
                const inside = Array.from(touches).some((touch) => (
                    touch.clientX >= box.left
                    && touch.clientX <= box.right
                    && touch.clientY >= box.top
                    && touch.clientY <= box.bottom
                ));
                return inside ? { frame: activeFlyer.body, spec: viewer.spec } : null;
            }
            for (let i = 0; i < touches.length; i += 1) {
                const { target } = touches[i];
                const photoEl = target.closest && target.closest('.stream-mobile-photo');
                const band = photoEl
                    && [...galleryBands, ...searchBands].find((item) => item.photoEl === photoEl);
                if (band && !band.closing) return { frame: photoEl, spec: band.spec };
                const tile = target.closest
                    && target.closest('.stream-search-board.is-stacked .stream-item');
                const slot = tile && searchPool.find((item) => item.el === tile);
                if (slot) return { frame: tile, spec: slot.spec };
            }
            return null;
        };
        const photoZoom = createPhotoZoom({
            reducedMotion,
            findPhoto: openedPhotoUnder,
            loadSharp: (spec) => loadLarge(spec, { priority: 'high', reason: 'open' }),
            onOpen: () => {
                cancelMobileOpenScroll();
                cancelSearchBandScroll();
            },
        });
        photoZoom.watch(overlay);
        if (searchForm) {
            searchForm.addEventListener('submit', onSearchSubmit);
        }
        if (searchInput) {
            searchInput.addEventListener('input', onSearchInput);
        }
        if (searchClear) {
            searchClear.addEventListener('click', onSearchClear);
        }
        syncSearchClear();

        // The rows start at the edge of the screen, past the notch if there is
        // one. Everything else here stays where it was.
        fitPastNotch();
        applyLayoutMetrics();

        fitStream();

        const playIntro = !reducedMotion && !hasPlayedIntro();
        if (playIntro) {
            const { first, last } = visibleBounds();
            planIntro(Array.from({ length: last - first + 1 }, (_, i) => first + i));
        }
        running = !document.hidden;
        introLookedAt = performance.now();
        loader.run();
        mountRange();
        syncPlayback();

        const intersection = new IntersectionObserver(
            ([entry]) => {
                if (searchActive || viewer) {
                    inView = true;
                    syncPlayback();
                    return;
                }
                inView = entry.isIntersecting;
                syncPlayback();
            },
            { threshold: 0 }
        );
        intersection.observe(section);

        const onVisibility = () => {
            // The rows would drift on in a hidden tab and end up empty.
            if (document.hidden) rememberPhotos();
            syncPlayback();
        };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pagehide', rememberPhotos);

        let scrollFrame = 0;
        const onScroll = () => {
            if (searchActive) {
                if (searchBandScroll) return;
                cacheStreamOrigin();
                if (fineHover) syncHover();
                return;
            }
            if (suppressScroll || scrollLockY != null || pageIsZoomed()) return;
            if (viewer && viewer.phase === 'closing') return;
            const y = pageScroll();
            const t = performance.now();
            if (y > lastScrollY + 1) scrollDir = 1;
            else if (y < lastScrollY - 1) scrollDir = -1;
            if (lastScrollT) {
                scrollSpeed = (Math.abs(y - lastScrollY) / Math.max(1, t - lastScrollT)) * 1000;
            }
            lastScrollY = y;
            lastScrollT = t;
            if (scrollFrame) return;
            scrollFrame = requestAnimationFrame(() => {
                scrollFrame = 0;
                if (cancelled || suppressScroll || scrollLockY != null) return;
                if (viewer && viewer.phase === 'closing') return;
                syncBandLarges();
                if (rangeKey(visibleBounds(), visibleBounds(ROW_LINGER_PX)) !== mountedRange) {
                    mountRange();
                } else {
                    keepBuilding();
                }
                if (hoverSlot) syncHover();
            });
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        const interruptMobileOpenScroll = (event) => {
            if (!mobileOpenScroll) return;
            const touches = event && event.touches;
            const gestureId = mobileOpenScroll.touchId;
            if (touches && gestureId != null) {
                for (let i = 0; i < touches.length; i += 1) {
                    if (touches[i].identifier === gestureId) return;
                }
            }
            cancelMobileOpenScroll();
        };
        const interruptSearchBandScroll = () => {
            if (searchBandScroll) cancelSearchBandScroll();
        };
        window.addEventListener('wheel', interruptMobileOpenScroll, { passive: true });
        window.addEventListener('touchstart', interruptMobileOpenScroll, { passive: true });
        window.addEventListener('touchmove', interruptMobileOpenScroll, { passive: true });
        window.addEventListener('wheel', interruptSearchBandScroll, { passive: true });
        window.addEventListener('touchstart', interruptSearchBandScroll, { passive: true });
        window.addEventListener('touchmove', interruptSearchBandScroll, { passive: true });

        // The photo that is open on the screen, if there is one. Of several in an
        // upright page it is the one that shows most.
        const photoOnScreen = () => {
            if (viewer) return { spec: viewer.spec, slot: viewer.slot, row: viewer.homeRow };
            const height = Math.max(layoutHeight, window.innerHeight);
            let found = null;
            let most = 0;
            galleryBands.forEach((band) => {
                if (band.closing) return;
                const box = band.el.getBoundingClientRect();
                const shows = Math.min(box.bottom, height) - Math.max(box.top, 0);
                if (shows <= most) return;
                found = { spec: band.spec, slot: band.slot, row: band.row };
                most = shows;
            });
            return found;
        };

        // Opens it again after the page got a new size.
        const reopenPhoto = ({ spec, slot, row }) => {
            const inItsRow = slotIsLive(slot) && slot.spec === spec;
            const home = inItsRow ? slot : {
                spec,
                row,
                el: document.createElement('div'),
                strip: null,
                x: 0,
                width: itemHeight * viewerAspect(spec),
                aspectRatio: viewerAspect(spec),
            };
            growSection(row + lookaheadRows());
            if (window.innerWidth < MOBILE_BREAKPOINT_PX) {
                toggleGalleryBand(home, true);
                return;
            }
            // Its row has to be on the screen, so the photo can go home to it. On a
            // phone it goes to the middle, which leaves more room for the photo.
            cacheStreamOrigin();
            const top = rowTopInView(row);
            const inView = top >= 0 && top + itemHeight <= viewHeight();
            if (!inView || phoneIsSideways()) {
                const by = top + (itemHeight - viewHeight()) / 2;
                window.scrollTo(notch, Math.max(0, pageScroll() + by));
            }
            openViewer(home, true);
        };

        // Puts the opened photo and its text in their place for the new size.
        const relayoutViewer = () => {
            viewerMadeFor = pageSize();
            clipOverlayToHeader();
            viewer.layout = layoutViewer(viewer.spec, viewer.slot);
            viewer.hiddenRows = hiddenRowsFor(viewer.layout);
            viewer.to = { x: viewer.layout.endLeft, y: viewer.layout.endTop, scale: 1 };
            const resized = openTargetFor(viewer.layout);
            viewer.openTo = resized.pose;
            if (viewer.phase !== 'sliding') viewer.needsSlide = resized.slide;
            if (activeFlyer) sizeFlyer(activeFlyer, viewer.layout);
            placeCaption(viewer.layout);
            placePanel(viewer.layout);
            applyRows(viewer.rowMotion === 'hold' ? 1 : (viewer.rowAmount || 0));
            viewer.settled = false;
        };

        const relayoutPage = () => {
            resizeMissed = false;
            if (cancelled || pageIsZoomed()) return;
            if (viewer && viewer.phase === 'closing') {
                if (searchActive && searchSizeChanged()) searchLayoutStale = true;
                resizeMissed = !searchActive;
                return;
            }
            if (searchActive) {
                if (!searchSizeChanged()) return;
                if (!viewer) {
                    relayoutSearchBoard();
                    return;
                }
                searchLayoutStale = true;
                applyLayoutMetrics();
                cacheStreamOrigin();
                relayoutViewer();
                return;
            }
            // A phone that is turned with a photo open: the photo is taken down, the
            // rows get their new size, and it opens again in its new place. All of it
            // before anything is drawn.
            const turned = howHeld() !== rowsMadeFor;
            const open = turned || galleryBands.length ? photoOnScreen() : null;
            if (viewer && turned) finishViewer(true);
            if (layoutHeld) {
                resizeMissed = true;
                if (viewer && viewerMadeFor !== pageSize()) relayoutViewer();
                return;
            }
            dismissGalleryBands('resize');
            applyLayoutMetrics();
            allocatedRows = 0;
            if (hoverSlot) dropHover(true);
            fitStream();
            rows.forEach((row, index) => placeRow(index));
            if (open) reopenPhoto(open);
            mountRange(true);
            if (fineHover) syncHover();
            syncPlayback();
        };

        let resizeFrame = 0;
        const onResize = () => {
            if (pageIsZoomed()) return;
            fitPastNotch();
            // Turned sideways before every row had started: no more waiting.
            if (phoneIsSideways() && introSchedule.length) {
                startTogether();
            }
            const width = window.innerWidth;
            const widthChanged = Math.abs(width - layoutWidth) >= 1;
            if (width < MOBILE_BREAKPOINT_PX) {
                // Toolbar and keyboard can nudge the width by a few pixels.
                // Only a real rotation should recapture the layout size.
                if (Math.abs(width - layoutWidth) < 48) return;
                layoutWidth = width;
                layoutHeight = window.innerHeight;
            } else if (widthChanged) {
                layoutWidth = width;
            } else if (phoneIsSideways() && !viewer && !searchActive) {
                // Only the browser's bar came or went. The rows stay put, as
                // they do upright, and a taller view gets its extra row.
                onScroll();
                return;
            }
            if (resizeFrame) return;
            resizeFrame = requestAnimationFrame(() => {
                resizeFrame = 0;
                relayoutPage();
            });
        };
        window.addEventListener('resize', onResize);
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', onResize);
            window.visualViewport.addEventListener('scroll', onScroll);
        }

        return () => {
            rememberPhotos();
            cancelled = true;
            pause();
            loader.stop();
            intersection.disconnect();
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pagehide', rememberPhotos);
            document.removeEventListener('click', swallowGhostClick, true);
            document.removeEventListener('keydown', onKeyDown);
            if (searchForm) searchForm.removeEventListener('submit', onSearchSubmit);
            if (searchInput) searchInput.removeEventListener('input', onSearchInput);
            if (searchClear) searchClear.removeEventListener('click', onSearchClear);
            window.removeEventListener('resize', onResize);
            marks.stop();
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('wheel', interruptMobileOpenScroll);
            window.removeEventListener('touchstart', interruptMobileOpenScroll);
            window.removeEventListener('touchmove', interruptMobileOpenScroll);
            window.removeEventListener('wheel', interruptSearchBandScroll);
            window.removeEventListener('touchstart', interruptSearchBandScroll);
            window.removeEventListener('touchmove', interruptSearchBandScroll);
            cancelMobileOpenScroll();
            cancelSearchBandScroll();
            if (window.visualViewport) {
                window.visualViewport.removeEventListener('resize', onResize);
                window.visualViewport.removeEventListener('scroll', onScroll);
            }
            if (fineHover) {
                window.removeEventListener('pointermove', onHoverPointerMove);
                window.removeEventListener('pointerout', onHoverPointerOut);
            }
            if (resizeFrame) cancelAnimationFrame(resizeFrame);
            if (scrollFrame) cancelAnimationFrame(scrollFrame);
            if (postCloseFrame) cancelAnimationFrame(postCloseFrame);
            unlockScroll();
            photoZoom.destroy();
            section.replaceChildren();
            destroySearchBoard();
            if (menuEl) {
                menuEl.style.opacity = '';
                menuEl.style.pointerEvents = '';
            }
            overlay.remove();
            flyers.forEach((node) => node.root.remove());
            closeBtn.remove();
            cartMark.el.remove();
            caption.remove();
            clearPanelReveal();
            panel.remove();
            largeInflight.forEach((load) => load.controller.abort());
            largeInflight.clear();
            largeDecoded.forEach((loaded) => {
                if (loaded?.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
            });
            largeDecoded.clear();
            largeDecodedOrder.length = 0;
        };
    }, []);

    return (
        <div className="clothing-container bg-level-3">
            <div className="header-container">
                <div className="header-nav">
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
                <form
                    className="stream-search"
                    role="search"
                    action="#"
                    autoComplete="off"
                    onSubmit={(event) => event.preventDefault()}
                >
                    <div className="stream-search-field">
                        <img
                            className="stream-search-glass"
                            src={searchGlass}
                            alt=""
                            aria-hidden="true"
                        />
                        <input
                            className="stream-search-input"
                            type="search"
                            name="q"
                            placeholder="Search"
                            aria-label="Search photos"
                            autoComplete="off"
                            spellCheck="false"
                            enterKeyHint="search"
                        />
                        <button
                            type="button"
                            className="stream-search-clear"
                            aria-label="Clear search"
                            hidden
                        >
                            ×
                        </button>
                    </div>
                    <p className="stream-search-status" role="status" hidden />
                </form>
            </div>

            <section
                ref={sectionRef}
                className="floating-streams"
                aria-label="Floating image streams"
            />
            <section
                ref={searchBoardRef}
                className="floating-streams stream-search-board"
                aria-label="Search results"
                hidden
            />
        </div>
    );
}

export default Clothing; 
