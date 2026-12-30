// The drifting rows of the Photography page.
//
// A row is a chain of strips, and a strip is a few photos that stay together.
// The browser moves each strip as one picture, all by itself, so the photos keep
// drifting evenly while this code is busy or idle. New strips are made out of
// sight on the left and taken away once they have left on the right. Nothing in
// a strip changes in between.
//
// All places are in px from the left side of the page. Beside a notch the screen
// starts a little before that, at -notch.

export const CAN_GLIDE = typeof document !== 'undefined'
    && !!document.timeline
    && typeof Element.prototype.animate === 'function';

// How wide a strip gets: this much of the screen, within these limits.
const STRIP_OF_SCREEN = 0.4;
const STRIP_MIN_PX = 480;
const STRIP_MAX_PX = 640;
const STRIP_MAX_PHOTOS = 5;
// A strip with fewer photos than this waits for more to load, unless it is
// needed right away.
const STRIP_FEW = 3;

// The next strip is made when the last one is this close to coming in.
const READY_PX = 260;
// This close it can't wait any longer.
const URGENT_PX = 60;
// A row that waits off screen reaches this far past the left side. It gets its
// next strip once it is on the screen, so few photos are out that nobody sees.
const WAITING_PX = 140;
// A glide ends this far past the screen.
const PAST_PX = 80;
// After a longer stop than this, such as a laptop that slept, the rows carry on
// from where they were instead of catching up.
const CATCH_UP_MS = 4000;

// Two rows look like one when the spaces between their photos line up. A row
// that starts tries this many places and takes the best one.
const PLACES_TRIED = 12;
const LINED_UP_PX = 60;

const move = (x) => `translate3d(${x}px, 0, 0)`;

// takePhoto(row, urgent, taken) gives a loaded photo or null, returnPhoto(photo,
// seen) takes it back. onNewRow(element) runs once for each new row element,
// onSeen(photo) when a photo comes onto the screen, onLeave(tile) before it leaves its row.
export function createPhotoRows({ section, takePhoto, returnPhoto, onNewRow, onStrip, onSeen, onLeave }) {
    // The element of every row by its number, for the code that places them.
    const rows = [];
    const lanes = new Map();
    // Every photo in the rows.
    const tiles = [];
    const spareRows = [];
    const spareStrips = [];
    const spareTiles = [];
    const tileOfElement = new WeakMap();

    const size = { width: 0, height: 0, gap: 0, notch: 0, speed: 0 };
    let pixels = 1;
    let tendedAt = 0;

    // Widths and places in a strip are whole screen pixels, so everything drawn
    // on top of a photo lines up with it exactly.
    const snap = (value) => Math.round(value * pixels) / pixels;
    const clock = () => (
        CAN_GLIDE && document.timeline.currentTime !== null
            ? document.timeline.currentTime
            : performance.now()
    );

    // A lane is one row: its element, its strips from left to right and since
    // when it drifts (null = it stands still).
    const travelled = (lane, now = clock()) => (
        lane.since === null ? 0 : (size.speed * (now - lane.since)) / 1000
    );
    const placeOf = (mover) => mover.base + travelled(mover.lane);
    const lastOf = (lane) => lane.strips[lane.strips.length - 1];
    const leftOf = (lane) => (lane.strips.length ? placeOf(lane.strips[0]) : Infinity);
    const rightOf = (lane) => (
        lane.strips.length ? placeOf(lastOf(lane)) + lastOf(lane).width : -Infinity
    );
    const screenLeft = () => -size.notch - size.gap;

    // Movers are the strips, and whatever rides along with a photo.
    const layDown = (mover) => {
        if (mover.glide) {
            mover.glide.animation.cancel();
            mover.glide = null;
        }
        mover.el.style.transform = move(mover.base);
        if (mover.onRest) mover.onRest();
    };

    const setOff = (mover) => {
        if (!CAN_GLIDE) return;
        const now = clock();
        const from = mover.base + travelled(mover.lane, now);
        const seconds = Math.max(1, (size.width + PAST_PX - from) / size.speed);
        const to = from + size.speed * seconds;
        if (mover.glide) mover.glide.animation.cancel();
        mover.el.style.transform = move(from);
        const animation = mover.el.animate(
            [{ transform: move(from) }, { transform: move(to) }],
            { duration: seconds * 1000, easing: 'linear', fill: 'forwards' }
        );
        // Everything runs on the same clock, so a row never drifts apart.
        animation.startTime = now;
        mover.glide = { animation, from, to, seconds };
        if (mover.onGlide) mover.onGlide();
    };

    const eachMover = (lane, fn) => {
        lane.strips.forEach(fn);
        lane.riders.forEach(fn);
    };

    const startLane = (lane) => {
        if (lane.since !== null) return;
        lane.since = clock();
        eachMover(lane, setOff);
    };

    const stopLane = (lane) => {
        if (lane.since === null) return;
        const gone = travelled(lane);
        lane.since = null;
        eachMover(lane, (mover) => {
            mover.base += gone;
            layDown(mover);
        });
    };

    const makeTile = () => {
        const el = document.createElement('div');
        el.className = 'stream-item';
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', 'Open image');
        const tile = {
            el,
            spec: null,
            strip: null,
            at: 0,
            width: 0,
            aspectRatio: 1,
            seen: false,
            paintedOpacity: 1,
            get row() {
                return this.strip ? this.strip.lane.index : -1;
            },
            get x() {
                return this.strip ? placeOf(this.strip) + this.at : 0;
            },
        };
        tileOfElement.set(el, tile);
        return tile;
    };

    const makeStrip = () => {
        const el = document.createElement('div');
        el.className = 'stream-strip';
        return { el, lane: null, tiles: [], base: 0, width: 0, glide: null, allSeen: false };
    };

    const fitTile = (tile, at) => {
        tile.at = at;
        tile.width = snap(size.height * tile.aspectRatio);
        tile.el.style.left = `${at}px`;
        tile.el.style.width = `${tile.width}px`;
    };

    const stripWidth = () => Math.min(
        STRIP_MAX_PX,
        Math.max(STRIP_MIN_PX, size.width * STRIP_OF_SCREEN)
    );

    const gather = (lane, urgent, most) => {
        const photos = [];
        const enough = Math.min(most, stripWidth() - size.height * 0.8);
        let width = 0;
        while (photos.length < STRIP_MAX_PHOTOS && width < enough) {
            const photo = takePhoto(lane.index, urgent, photos);
            if (!photo) break;
            photos.push(photo);
            width += size.height * photo.aspectRatio + size.gap;
        }
        if (!urgent && photos.length < STRIP_FEW && width < enough) {
            photos.forEach((photo) => returnPhoto(photo, false));
            return [];
        }
        // The first one taken goes beside the photos that are already there.
        return photos;
    };

    // edge is where the first strip of a row ends, most how wide a strip has to be
    // at most.
    const addStrip = (lane, side, urgent, { edge = 0, most = Infinity } = {}) => {
        const photos = gather(lane, urgent, most);
        if (!photos.length) return null;
        if (side === 'left') photos.reverse();
        const strip = spareStrips.pop() || makeStrip();
        strip.lane = lane;
        strip.allSeen = false;
        let at = 0;
        photos.forEach((photo) => {
            const tile = spareTiles.pop() || makeTile();
            tile.spec = photo;
            tile.strip = strip;
            tile.seen = false;
            tile.aspectRatio = photo.aspectRatio;
            fitTile(tile, at);
            at = snap(at + tile.width + size.gap);
            tile.el.replaceChildren(photo.img);
            strip.el.append(tile.el);
            strip.tiles.push(tile);
            tiles.push(tile);
        });
        strip.width = at - size.gap;
        strip.el.style.width = `${strip.width}px`;

        const moved = travelled(lane);
        const first = lane.strips[0];
        if (side === 'right') {
            strip.base = lastOf(lane).base + lastOf(lane).width + size.gap;
            lane.strips.push(strip);
        } else {
            let right = first ? first.base - size.gap : edge - moved;
            // Too late to join up: it comes in from the side like any other,
            // rather than popping up on the screen.
            if (first && lane.shown && lane.since !== null) right = Math.min(right, -size.notch - moved);
            strip.base = right - strip.width;
            lane.strips.unshift(strip);
        }
        onStrip(strip);
        lane.el.append(strip.el);
        if (lane.since === null || !CAN_GLIDE) layDown(strip);
        else setOff(strip);
        return strip;
    };

    const removeStrip = (strip) => {
        const { lane } = strip;
        lane.strips.splice(lane.strips.indexOf(strip), 1);
        if (strip.glide) strip.glide.animation.cancel();
        strip.glide = null;
        strip.el.remove();
        strip.tiles.forEach((tile) => {
            onLeave(tile);
            tiles.splice(tiles.indexOf(tile), 1);
            const { spec, seen } = tile;
            tile.strip = null;
            tile.spec = null;
            tile.el.remove();
            tile.el.replaceChildren();
            // A photo that is still open below its row keeps this one to itself.
            if (!tile.bandOpen) {
                tile.el.removeAttribute('style');
                tile.el.removeAttribute('aria-expanded');
                tile.paintedOpacity = 1;
                spareTiles.push(tile);
            }
            returnPhoto(spec, seen);
        });
        strip.tiles.length = 0;
        strip.lane = null;
        spareStrips.push(strip);
    };

    // Which photos of a row that is on the screen have been seen by now.
    const noteSeen = (lane) => {
        const moved = travelled(lane);
        lane.strips.forEach((strip) => {
            if (strip.allSeen) return;
            strip.allSeen = true;
            strip.tiles.forEach((tile) => {
                if (tile.seen) return;
                const x = strip.base + moved + tile.at;
                if (x + tile.width > -size.notch && x < size.width) {
                    tile.seen = true;
                    onSeen(tile.spec);
                } else strip.allSeen = false;
            });
        });
    };

    const gapsOf = (lane) => {
        const list = [];
        if (!lane) return list;
        lane.strips.forEach((strip) => {
            const x = placeOf(strip);
            strip.tiles.forEach((tile) => list.push(x + tile.at - size.gap / 2));
        });
        return list;
    };

    // Moves a row that nobody has seen yet a little to the right, to where its
    // photos line up least with those in the rows above and below.
    const stagger = (lane) => {
        const room = Math.min(
            screenLeft() - URGENT_PX - leftOf(lane),
            size.height * 1.4 + size.gap
        );
        if (!(room > 1)) return;
        const mine = gapsOf(lane);
        const theirs = [
            ...gapsOf(lanes.get(lane.index - 1)),
            ...gapsOf(lanes.get(lane.index + 1)),
        ];
        let best = 0;
        let bestScore = Infinity;
        for (let i = 0; i < PLACES_TRIED && bestScore > 0; i += 1) {
            const shift = Math.random() * room;
            let score = 0;
            mine.forEach((x) => {
                theirs.forEach((other) => {
                    const apart = Math.abs(x + shift - other);
                    if (apart < LINED_UP_PX) score += 1 - apart / LINED_UP_PX;
                });
            });
            if (score < bestScore) {
                bestScore = score;
                best = shift;
            }
        }
        lane.strips.forEach((strip) => {
            strip.base += best;
            if (lane.since === null) layDown(strip);
            else setOff(strip);
        });
    };

    // Lets an element ride along with a photo.
    const ride = (tile, rider) => {
        rider.lane = tile.strip.lane;
        rider.base = tile.strip.base + tile.at;
        rider.glide = null;
        rider.lane.riders.add(rider);
        rider.lane.el.append(rider.el);
        if (rider.lane.since === null || !CAN_GLIDE) layDown(rider);
        else setOff(rider);
    };

    const getOff = (rider) => {
        if (!rider.lane) return;
        rider.lane.riders.delete(rider);
        if (rider.glide) rider.glide.animation.cancel();
        rider.glide = null;
        rider.el.remove();
        rider.lane = null;
    };

    // Once a row has reached the right side it always does.
    const covers = (lane) => (
        leftOf(lane) <= screenLeft() && (lane.whole || rightOf(lane) >= size.width)
    );

    const open = (index) => {
        if (lanes.has(index)) return;
        let el = spareRows.pop();
        if (!el) {
            el = document.createElement('div');
            el.className = 'floating-streams-row';
            onNewRow(el);
        }
        el.dataset.rowIndex = String(index);
        el.style.visibility = 'hidden';
        section.append(el);
        rows[index] = el;
        lanes.set(index, {
            index,
            el,
            strips: [],
            riders: new Set(),
            since: null,
            shown: false,
            whole: false,
            entering: false,
            madeAt: performance.now(),
        });
    };

    const close = (index) => {
        const lane = lanes.get(index);
        if (!lane) return;
        const { el } = lane;
        // Out of the page first: the rest is then done out of its sight.
        el.remove();
        lane.riders.forEach(getOff);
        while (lane.strips.length) removeStrip(lastOf(lane));
        lanes.delete(index);
        rows[index] = null;
        el.removeAttribute('style');
        el.removeAttribute('data-row-index');
        el.removeAttribute('data-blocked');
        el.removeAttribute('data-opacity');
        spareRows.push(el);
    };

    // A row stays out of sight until it reaches from one side to the other.
    const uncover = (lane) => {
        if (!covers(lane)) return;
        lane.whole = true;
        lane.el.style.visibility = '';
    };

    // Adds one strip to a row that needs it: 'grew'. Gives 'ready' when it needs
    // nothing and 'short' when there were no photos for it.
    const grow = (index, urgent = false) => {
        const lane = lanes.get(index);
        if (!lane || lane.entering) return 'ready';
        let added = null;
        if (!lane.whole && lane.strips.length && rightOf(lane) < size.width) {
            added = addStrip(lane, 'right', urgent);
        } else if (leftOf(lane) > screenLeft() - WAITING_PX) {
            // A row is built from right to left, the way it grows from then on.
            added = addStrip(lane, 'left', urgent, lane.strips.length
                ? { most: leftOf(lane) - screenLeft() + WAITING_PX }
                : { edge: size.width + Math.random() * size.height });
        } else {
            uncover(lane);
            return 'ready';
        }
        uncover(lane);
        return added ? 'grew' : 'short';
    };

    // Fills a row far enough for the screen, all at once.
    const fill = (index) => {
        const lane = lanes.get(index);
        if (!lane) return false;
        if (lane.entering) return true;
        let result = 'grew';
        while (result === 'grew' && !covers(lane)) result = grow(index, true);
        uncover(lane);
        return covers(lane);
    };

    // Starts a row from the side of the screen, or a little before it.
    const enter = (index, before = 0) => {
        const lane = lanes.get(index);
        if (!lane || lane.strips.length) return false;
        if (!addStrip(lane, 'left', true, { edge: -size.notch - before })) return false;
        lane.entering = true;
        lane.shown = true;
        lane.el.style.visibility = '';
        return true;
    };

    // A row that was still coming in gets filled like any other from now on.
    const stopEntering = (index) => {
        const lane = lanes.get(index);
        if (lane) lane.entering = false;
    };

    const show = (index) => {
        const lane = lanes.get(index);
        if (!lane || lane.shown) return;
        if (lane.since === null) stagger(lane);
        lane.shown = true;
        noteSeen(lane);
    };

    // Rows from first to last drift, and so do the ones still coming in. The
    // others wait where they are.
    const drift = (first, last) => {
        lanes.forEach((lane) => {
            const drifts = lane.entering || (lane.index >= first && lane.index <= last);
            if (!drifts) {
                stopLane(lane);
                return;
            }
            // A row that isn't ready yet gets its place first.
            if (lane.since !== null || !(lane.entering || lane.shown || covers(lane))) return;
            if (!lane.shown) stagger(lane);
            startLane(lane);
        });
    };

    const rest = () => lanes.forEach(stopLane);

    // Takes away what has left and makes what is about to come in, up to this
    // many strips. Gives false when photos were missing.
    const tend = (most) => {
        const now = clock();
        const missed = now - tendedAt;
        tendedAt = now;
        if (missed > CATCH_UP_MS) {
            lanes.forEach((lane) => {
                if (lane.since === null) return;
                lane.since = Math.min(now, lane.since + missed);
                eachMover(lane, setOff);
            });
        }
        const waiting = [];
        let made = 0;
        let enough = true;
        lanes.forEach((lane) => {
            if (lane.since === null) return;
            if (!CAN_GLIDE) {
                eachMover(lane, (mover) => { mover.el.style.transform = move(placeOf(mover)); });
            }
            if (lane.shown) noteSeen(lane);
            while (lane.strips.length > 1) {
                const last = lastOf(lane);
                if (placeOf(last) < size.width + size.gap) break;
                removeStrip(last);
            }
            if (lane.entering && rightOf(lane) >= size.width) {
                lane.entering = false;
                lane.whole = true;
            }
            if (!lane.whole && !lane.entering) return;
            const room = leftOf(lane) - screenLeft();
            if (room > -READY_PX) waiting.push({ lane, room });
        });
        waiting.sort((a, b) => b.room - a.room);
        waiting.forEach(({ lane, room }) => {
            const urgent = lane.shown && room > -URGENT_PX;
            if (made >= most && !urgent) return;
            if (addStrip(lane, 'left', urgent)) made += 1;
            else enough = false;
        });
        return enough;
    };

    const tileAt = (index, x) => {
        const lane = lanes.get(index);
        if (!lane || lane.el.style.visibility === 'hidden') return null;
        for (let i = 0; i < lane.strips.length; i += 1) {
            const strip = lane.strips[i];
            const inside = x - placeOf(strip);
            if (inside >= 0 && inside < strip.width) {
                return strip.tiles.find((tile) => (
                    inside >= tile.at && inside < tile.at + tile.width
                )) || null;
            }
        }
        return null;
    };

    // In how many ms the edge of a photo comes past this place in a row.
    const nextEdgeIn = (index, x) => {
        const lane = lanes.get(index);
        if (!lane || lane.since === null) return Infinity;
        let nearest = Infinity;
        lane.strips.forEach((strip) => {
            const inside = x - placeOf(strip);
            strip.tiles.forEach((tile) => {
                [tile.at, tile.at + tile.width].forEach((edge) => {
                    if (inside >= edge) nearest = Math.min(nearest, inside - edge);
                });
            });
        });
        return (nearest / size.speed) * 1000;
    };

    // The numbers of the photos in a row, the one beside the next strip first,
    // and of those in the rows above and below.
    const neighbors = (index) => {
        const numbers = (lane) => (
            lane ? lane.strips.flatMap((strip) => strip.tiles.map((tile) => tile.spec.number)) : []
        );
        return {
            row: numbers(lanes.get(index)),
            beside: [...numbers(lanes.get(index - 1)), ...numbers(lanes.get(index + 1))],
        };
    };

    // A new size of the photos or the screen. The photos stay where they are, as
    // far as that goes.
    const setSize = (next) => {
        const nextPixels = window.devicePixelRatio || 1;
        const same = nextPixels === pixels && Object.keys(size).every((key) => size[key] === next[key]);
        if (same) return false;
        rest();
        const ratio = size.height > 0 ? next.height / size.height : 1;
        Object.assign(size, next);
        pixels = nextPixels;
        lanes.forEach((lane) => {
            // The screen may be wider now.
            lane.whole = false;
            if (!lane.strips.length) return;
            let edge = lane.strips[0].base * ratio;
            lane.strips.forEach((strip) => {
                let at = 0;
                strip.tiles.forEach((tile) => {
                    fitTile(tile, at);
                    at = snap(at + tile.width + size.gap);
                });
                strip.width = at - size.gap;
                strip.el.style.width = `${strip.width}px`;
                strip.base = edge;
                layDown(strip);
                edge += strip.width + size.gap;
            });
        });
        return true;
    };

    const isCovered = (index) => {
        const lane = lanes.get(index);
        return !!lane && (lane.entering || covers(lane));
    };

    return {
        rows,
        tiles,
        setSize,
        open,
        close,
        grow,
        fill,
        enter,
        stopEntering,
        show,
        drift,
        rest,
        tend,
        ride,
        getOff,
        neighbors,
        tileAt,
        nextEdgeIn,
        isCovered,
        has: (index) => lanes.has(index),
        isShown: (index) => !!lanes.get(index)?.shown,
        isEntering: (index) => !!lanes.get(index)?.entering,
        anyEntering: () => [...lanes.values()].some((lane) => lane.entering),
        madeAt: (index) => lanes.get(index)?.madeAt || 0,
        indexes: () => [...lanes.keys()],
        tileOf: (el) => tileOfElement.get(el) || null,
        // How much of a waiting row lies outside the screen, on average.
        spareWidth: () => WAITING_PX + size.height * 1.5,
    };
}
