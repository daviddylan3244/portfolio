// Moves the pages of the contact sheet: each one is pulled to its place as by a spring, so it can
// be taken by hand at any moment. A place: x and y of its middle (from the middle of the paper),
// turn in degrees, big, and dark from 0 to 1.
const KEYS = ['x', 'y', 'turn', 'big', 'dark'];
const STEP = 1 / 240;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const createPile = (still) => {
    let cards = [];
    let frame = 0;
    let last = 0;
    let now = 0;
    let onMoves = () => {};

    const show = () => cards.forEach(({ element, at, z }) => {
        if (!element) return;
        element.style.transform = `translate3d(${at.x.toFixed(2)}px, ${at.y.toFixed(2)}px, 0) rotate(${at.turn.toFixed(3)}deg) scale(${at.big.toFixed(4)})`;
        element.style.filter = at.dark > 0.004 ? `brightness(${(1 - at.dark).toFixed(3)})` : '';
        element.style.zIndex = z;
    });

    const step = (time) => {
        const dt = clamp((time - (last || time)) / 1000, 0, 0.034);
        last = time;
        now += dt;
        let busy = false;
        cards.forEach((card) => {
            const { at, speed, held } = card;
            if (now < card.waits) {
                busy = true;
                return;
            }
            const to = card.by ? card.by.to : card.to;
            const [pull, brake] = held ? [900, 60] : [135, 19.5];
            for (let i = Math.round(dt / STEP); i > 0; i -= 1) {
                KEYS.forEach((key) => {
                    speed[key] += (pull * (to[key] - at[key]) - brake * speed[key]) * STEP;
                    at[key] += speed[key] * STEP;
                });
            }
            // Out at the side first, and only then behind the others.
            if (card.by && (now > card.by.until || Math.abs(at.x - to.x) < 0.42 * Math.abs(to.x))) {
                card.z = card.by.z;
                card.by = null;
            }
            const calm = !card.by && KEYS.every((key) => {
                const unit = key === 'big' || key === 'dark' ? 0.0008 : 0.12;
                return Math.abs(to[key] - at[key]) < unit && Math.abs(speed[key]) < unit * 12;
            });
            if (calm) {
                Object.assign(at, to);
                KEYS.forEach((key) => { speed[key] = 0; });
            } else busy = true;
        });
        show();
        if (busy) frame = requestAnimationFrame(step);
        else {
            frame = 0;
            onMoves(false);
        }
    };
    const wake = () => {
        if (still) {
            cards.forEach((card) => {
                if (card.by) card.z = card.by.z;
                card.by = null;
                Object.assign(card.at, card.to);
            });
            show();
            return;
        }
        if (frame) return;
        last = 0;
        onMoves(true);
        frame = requestAnimationFrame(step);
    };

    return {
        get cards() { return cards; },
        // elements: the pages. places: where they are at first.
        start(elements, places, moves) {
            onMoves = moves;
            cards = elements.map((element, i) => ({
                element,
                at: { dark: 0, ...places[i] },
                to: { dark: 0, ...places[i] },
                speed: { x: 0, y: 0, turn: 0, big: 0, dark: 0 },
                z: elements.length - i,
                waits: 0,
                by: null,
                held: false,
            }));
            show();
        },
        // by: { to, z }: over there first, then to its place.
        send(i, to, { z, by, waits = 0 } = {}) {
            const card = cards[i];
            card.to = { dark: 0, ...to };
            card.by = by ? { to: { dark: 0, ...by.to }, z: by.z, until: now + 0.32 } : null;
            if (!by && z !== undefined) card.z = z;
            if (waits) card.waits = now + waits;
        },
        // Everything is where it belongs, at once.
        settle() {
            cards.forEach((card) => {
                if (card.by) card.z = card.by.z;
                Object.assign(card, { by: null, waits: 0, held: false });
                Object.assign(card.at, card.to);
                KEYS.forEach((key) => { card.speed[key] = 0; });
            });
            show();
        },
        wake,
        stop() {
            cancelAnimationFrame(frame);
            frame = 0;
        },
    };
};

// ---- where the pages are while one of them is chosen ----

const RADIANS = Math.PI / 180;

// So large that all of them are in the window, with the middle of all in its middle.
const fitted = (places, { width, height }, room, most) => {
    const corners = places.flatMap(({ x, y, turn }) => {
        const [c, s] = [Math.cos(turn * RADIANS), Math.sin(turn * RADIANS)];
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [
            x + (a * width * c - b * height * s) / 2,
            y + (a * width * s + b * height * c) / 2,
        ]);
    });
    const [left, right] = [Math.min, Math.max].map((pick) => pick(...corners.map(([x]) => x)));
    const [top, bottom] = [Math.min, Math.max].map((pick) => pick(...corners.map(([, y]) => y)));
    const big = Math.min(room.width / (right - left), room.height / (bottom - top), most);
    return places.map(({ x, y, turn }) => ({
        x: (x - (left + right) / 2) * big,
        y: (y - (top + bottom) / 2) * big,
        turn,
        big,
    }));
};

// Loose on a table, the first page on top. size: of a page.
const onTable = (count, { width, height }, { stacked }) => Array.from({ length: count }, (_, i) => {
    const angle = (count === 2 ? 205 : 222) + (i * 360) / count;
    return {
        x: Math.cos(angle * RADIANS) * (stacked ? 0.36 : 0.5) * width,
        y: Math.sin(angle * RADIANS) * (stacked ? 0.36 : 0.3) * height,
        turn: [-7, 5.5, -3, 9, -5][i % 5],
    };
});

export const placesFor = (count, size, room) => fitted(onTable(count, size, room), size, { width: room.width - 6, height: room.height - 6 }, 0.8);

// How they hang on the line: a pile, each one turned a little differently (darkroomPaint.js).
export const PILED = [0, -4, 3.2, -1.7, 2.2];

// The others while one is large: right behind it. deep: how far.
export const behind = (deep, { width, height }) => ({
    x: 0.011 * width * deep,
    y: 0.007 * height * deep,
    turn: [0, 1.2, -1.1, 0.7, -0.6][deep % 5],
    big: 0.988,
    dark: 0.13 * Math.min(deep, 3),
});
