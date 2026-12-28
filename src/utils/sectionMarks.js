// The marks on the photos of the first row, and its title in the same pencil.

import { SECTIONS } from './photoSections';
import { phoneIsSideways } from './pastNotch';
import { drawMark, goesAround, pickMark } from './pencilMarks';

// So many marks are remembered, so the same one doesn't come back soon.
const REMEMBERED = 8;
// This much of the marks is small, the others go all the way around.
const SMALL_SHARE = 0.35;
// After a marked photo one stays empty, and this often two.
const TWO_EMPTY = 0.35;
// A photo this wide has room for most of the title.
const ROOMY_PX = 115;
// Next to one narrower than this the title needs the space above the next photo.
const TIGHT_PX = 135;
// Phones have no marks and no title, their screen is small enough.
const PHONE_BELOW_PX = 768;
const onPhone = () => window.innerWidth < PHONE_BELOW_PX || phoneIsSideways();
// How far a mark grows upwards under the mouse.
const UP_PX = 5;
const LIFT = { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' };

// How far up and down a mark goes, in px from the top of its photo.
const reachOf = (mark, height) => {
    const boxes = [...mark.querySelectorAll('path')].map((path) => path.getBBox());
    const scale = height / mark.viewBox.baseVal.height;
    return {
        top: Math.min(...boxes.map((box) => box.y)) * scale,
        bottom: Math.max(...boxes.map((box) => box.y + box.height)) * scale,
    };
};

export function createSectionMarks() {
    // A mark is drawn once the middle of its photo is a quarter into the page.
    const watcher = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.querySelectorAll('.pencil, .pencil-title').forEach((part) => part.classList.add('is-drawn'));
            watcher.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px 0px -25%', threshold: 0.5 });

    // Marks that lie over the white border of the photo under the mouse.
    const lifted = new Map();

    const putBack = (tile) => {
        const lift = lifted.get(tile);
        if (!lift) return;
        lifted.delete(tile);
        lift.grows[0].onfinish = null;
        lift.grows.forEach((grow) => grow.cancel());
        lift.stream.getOff(lift);
        lift.drawn.forEach((el) => { el.style.visibility = ''; });
    };

    // Takes the mark off a photo that nobody has seen yet.
    const clear = (tile) => {
        const mark = tile.el.querySelector('.pencil:not(.is-drawn)');
        if (!mark || tile.el.querySelector('.pencil-title')) return;
        watcher.unobserve(tile.el);
        mark.remove();
    };

    return {
        // A new strip of photos gets its marks, from the photos that are already
        // there outwards. The title is on the very first photo, and then so often
        // that the next one is written before the last one has left the page.
        join: (strip) => {
            const { strips, index } = strip.lane;
            strip.ends = null;
            if (index !== 0 || onPhone()) return;
            const toLeft = strips[0] === strip;
            const beside = strips.length > 1 ? strips[toLeft ? 1 : strips.length - 2] : null;
            // Where the last title is, the kinds used last and how many photos
            // stay empty from here.
            const end = beside && beside.ends ? { ...beside.ends[toLeft ? 'left' : 'right'] } : { title: null, kinds: [], empty: 0, small: Math.random() };
            end.kinds = [...end.kinds];
            // Kept from the start of its strip, as strips are laid down anew when a
            // row stops.
            if (end.title !== null) end.title += beside.base;
            const start = { title: null };
            const page = document.documentElement.clientWidth;
            const apart = page * 0.75 - 140;
            const order = toLeft ? strip.tiles.slice().reverse() : strip.tiles;
            // The photo to the right of the one at hand.
            let right = toLeft && beside ? beside.tiles[0] : null;
            order.forEach((tile, i) => {
                const place = strip.base + tile.at;
                const height = tile.width / tile.aspectRatio;
                const since = end.title === null ? Infinity : Math.abs(end.title - place);
                // How far it is to the next photo, or may be if that isn't there yet.
                const next = order[i + 1];
                const step = next ? Math.abs(next.at - tile.at) : height * 2.2;
                const titled = since + step > apart
                    || (since > apart * 0.7 && tile.width > ROOMY_PX);
                if (titled) {
                    end.title = place;
                    if (start.title === null) start.title = place;
                    if (toLeft && right && tile.width < TIGHT_PX) clear(right);
                    const title = document.createElement('span');
                    title.className = 'pencil-title';
                    title.textContent = SECTIONS[0].pencil;
                    tile.el.append(title);
                }
                if (titled || end.empty <= 0) {
                    // Small ones come evenly scattered between the others.
                    end.small += SMALL_SHARE;
                    const small = end.small >= 1;
                    if (small) end.small -= 1;
                    const kind = pickMark(end.kinds, small, titled);
                    end.kinds = [...end.kinds, kind].slice(-REMEMBERED);
                    end.empty = Math.random() < TWO_EMPTY ? 2 : 1;
                    const mark = drawMark(kind, tile.width, height);
                    tile.el.append(mark);
                    if (titled && goesAround(kind)) tile.el.querySelector('.pencil-title').classList.add('is-above');
                } else {
                    end.empty -= 1;
                }
                // The photo is watched, not what is drawn on it.
                if (titled || tile.el.querySelector('.pencil')) watcher.observe(tile.el);
                right = tile;
            });
            // The other side goes on from its own title.
            const other = { ...end, title: start.title === null ? end.title : start.title };
            [end, other].forEach((side) => {
                if (side.title !== null) side.title -= strip.base;
            });
            strip.ends = toLeft ? { left: end, right: other } : { left: other, right: end };
        },
        // The mark grows until it goes around the border, which is this wide, and
        // rides along with its photo on top of it.
        lift: (tile, border, stream) => {
            if (tile.search || tile.row !== 0) return;
            putBack(tile);
            const drawn = [...tile.el.querySelectorAll('.pencil, .pencil-title')];
            if (!drawn.length) return;
            const el = document.createElement('div');
            el.className = 'pencil-lift';
            el.style.width = `${tile.width}px`;
            const copies = drawn.map((part) => part.cloneNode(true));
            copies.forEach((copy) => {
                const holder = document.createElement('div');
                holder.append(copy);
                el.append(holder);
            });
            // One that wasn't drawn yet is drawn now.
            const fresh = !drawn[0].classList.contains('is-drawn');
            el.classList.toggle('is-fresh', fresh);
            const height = tile.width / tile.aspectRatio;
            const out = border * 1.15;
            const wide = (tile.width + out * 2) / tile.width;
            // How the mark grows: over the border on all sides, but below only as
            // far as its edge, where the name of the photo begins, and above not
            // into the top bar.
            const grown = (part) => {
                if (part.classList.contains('pencil-title')) {
                    const up = part.classList.contains('is-above') ? UP_PX : border;
                    return `translate(${-out}px, ${-up}px) scale(1.04)`;
                }
                const { top, bottom } = reachOf(part, height);
                const lowest = height + border + 1;
                const tall = top < 0 ? (lowest - Math.min(top - UP_PX, -border - 2)) / (bottom - top) : 1;
                return `translate(${-out}px, ${lowest - bottom * tall}px) scale(${wide}, ${tall})`;
            };
            const lift = { el, stream, drawn };
            stream.ride(tile, lift);
            if (fresh) el.getBoundingClientRect();
            [...copies, ...drawn].forEach((part) => part.classList.add('is-drawn'));
            watcher.unobserve(tile.el);
            drawn.forEach((part) => { part.style.visibility = 'hidden'; });
            lift.grows = copies.map((copy, i) => copy.parentElement.animate(
                [{ transform: 'translate(0, 0) scale(1, 1)' }, { transform: grown(drawn[i]) }],
                LIFT
            ));
            lifted.set(tile, lift);
        },
        drop: (tile, atOnce = false) => {
            const lift = lifted.get(tile);
            if (!lift) return;
            if (atOnce) {
                putBack(tile);
                return;
            }
            lift.grows[0].onfinish = () => putBack(tile);
            lift.grows.forEach((grow) => grow.reverse());
        },
        leave: (tile) => {
            putBack(tile);
            watcher.unobserve(tile.el);
        },
        stop: () => {
            watcher.disconnect();
            [...lifted.keys()].forEach(putBack);
        },
    };
}
