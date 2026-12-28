// How the polaroids of a page lie. Everything is measured in widths of their
// pile, so the small page and the enlarged one are the same picture. The places
// are fixed: a page looks the same on every visit, and no two pages are alike.

export const PILE_ASPECT = 0.82;
const PILE_TALL = 1 / PILE_ASPECT;

// The white around a picture, for one as big as a square that is 1 wide.
const SIDE = 0.058;
const ABOVE = 0.067;
const BELOW = 0.29;

// The room they have where they lie. The page number is in the top right corner.
const ROOM = { left: -0.07, right: 1.07, top: -0.065, bottom: 1.195 };
const CORNER = { left: 0.915, bottom: 0.11 };

// One that is picked is straight and bigger, but it doesn't take up the page: it
// moves only a part of the way to the middle, and the others show behind it. A
// phone is small, so there it gets a little bigger.
const UP = { wide: 0.78, tall: 0.88 };
const UP_ON_PHONE = { wide: 0.92, tall: 1.02 };
const TO_THE_MIDDLE = 0.3;
const UP_ROOM = { left: -0.05, right: 1.05, top: -0.045, bottom: 1.19 };

// How much of the page one of them covers, by how many there are.
const SHARE = { 2: 0.36, 3: 0.34, 4: 0.335 };

// Per number of polaroids, an arrangement for every page with as many. For each
// polaroid: how far right and how far down in the room it has (0 to 1), and how
// it is turned. Then which one is on top of which, the top one last.
const ARRANGEMENTS = {
    2: [
        { at: [[0, 0, -7], [1, 1, 5]], order: [0, 1] },
        { at: [[1, 0.04, 8], [0, 1, -4]], order: [1, 0] },
        { at: [[0.26, 0, -6], [0.9, 1, 9]], order: [1, 0] },
    ],
    3: [
        { at: [[0, 0, -20], [0.45, 0.4, -3], [1, 1, -9]], order: [0, 2, 1] },
    ],
    4: [
        { at: [[0, 0, -17], [0.63, 0.29, 4], [0.11, 0.97, 7], [0.94, 1, -8]], order: [2, 3, 1, 0] },
    ],
};

// More polaroids than that go from the top to the bottom, left and right.
const manyPlaces = (count) => ({
    at: Array.from({ length: count }, (_, i) => [
        [0, 1, 0.3, 0.8][i % 4],
        i / (count - 1),
        [-8, 6, 9, -5][i % 4],
    ]),
});

// The next page of its kind has the next arrangement. After the last one they
// come again mirrored.
const arrangementFor = (count, nth) => {
    const all = ARRANGEMENTS[count] || [manyPlaces(count)];
    const { at, order } = all[nth % all.length];
    const mirrored = Math.floor(nth / all.length) % 2 === 1;
    return {
        at: mirrored ? at.map(([x, y, turn]) => [1 - x, y, -turn]) : at,
        order: order || at.map((_, i) => i),
    };
};

const turnedSize = (w, h, turn) => {
    const angle = (Math.abs(turn) * Math.PI) / 180;
    return [
        w * Math.cos(angle) + h * Math.sin(angle),
        w * Math.sin(angle) + h * Math.cos(angle),
    ];
};

// Whether a polaroid with its middle at x, y reaches into the number's corner.
const isOnNumber = (x, y, w, h, turn) => {
    const angle = (turn * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const covers = (px, py) => (
        Math.abs((px - x) * cos + (py - y) * sin) < w / 2
        && Math.abs((py - y) * cos - (px - x) * sin) < h / 2
    );
    const tipX = x + (w / 2) * cos + (h / 2) * sin;
    const tipY = y + (w / 2) * sin - (h / 2) * cos;
    return covers(CORNER.left, CORNER.bottom) || (tipX > CORNER.left && tipY < CORNER.bottom);
};

// The two of a pair always lie over each other, also when they are low.
const roomFor = (heights) => {
    const { top, bottom } = ROOM;
    if (heights.length !== 2) return { top, bottom };
    const needed = heights[0] + heights[1] - 0.2 * Math.min(...heights);
    const spare = Math.max(0, bottom - top - needed) / 2;
    return { top: top + spare, bottom: bottom - spare };
};

const between = (value, low, high) => Math.min(Math.max(value, low), high);

// Where one goes that lies at x, y, and how big it gets there.
const upFor = ({ wide, tall }, ratio, x, y) => {
    const h = Math.min(tall, wide / ratio);
    const w = h * ratio;
    const towards = (from, middle) => from + (middle - from) * TO_THE_MIDDLE;
    let atX = between(towards(x, 0.5), UP_ROOM.left + w / 2, UP_ROOM.right - w / 2);
    let atY = between(towards(y, PILE_TALL / 2), UP_ROOM.top + h / 2, UP_ROOM.bottom - h / 2);
    // Off the page number, whichever way is shorter.
    const right = atX + w / 2 - CORNER.left;
    const above = CORNER.bottom - (atY - h / 2);
    if (right > 0 && above > 0) {
        if (right < above) atX -= right;
        else atY += above;
    }
    return { w, h, x: atX, y: atY };
};

// aspects: of the pictures, width by height. nth: which page this is of those
// with as many pictures.
export const layPile = (aspects, nth) => {
    const count = aspects.length;
    const { at, order } = arrangementFor(count, nth);
    const across = ROOM.right - ROOM.left;
    const down = ROOM.bottom - ROOM.top;
    const lying = aspects.map((aspect, i) => {
        const wide = Math.sqrt(aspect);
        const outer = [wide + 2 * SIDE, 1 / wide + ABOVE + BELOW];
        const ratio = outer[0] / outer[1];
        const turn = at[i][2];
        const w = Math.sqrt((SHARE[count] || 1.3 / count) * ratio);
        const [boxW, boxH] = turnedSize(w, w / ratio, turn);
        const fits = Math.min(1, across / boxW, down / boxH);
        return { ratio, unit: 1 / outer[0], turn, w: w * fits, boxW: boxW * fits, boxH: boxH * fits };
    });
    const room = roomFor(lying.map(({ boxH }) => boxH));
    const prints = lying.map(({ ratio, unit, turn, w, boxW, boxH }, i) => {
        const x = ROOM.left + boxW / 2 + at[i][0] * (across - boxW);
        const lowest = ROOM.bottom - boxH / 2;
        let y = room.top + boxH / 2 + at[i][1] * (room.bottom - room.top - boxH);
        while (y < lowest && isOnNumber(x, y, w, w / ratio, turn)) y = Math.min(lowest, y + 0.01);
        return {
            ratio,
            unit,
            turn,
            x,
            y,
            w,
            up: upFor(UP, ratio, x, y),
            upOnPhone: upFor(UP_ON_PHONE, ratio, x, y),
        };
    });
    return { order, prints };
};

// A card that comes up from below pushes the polaroids ahead of it, like the ones
// in a real folder: the low ones go up with its edge and straighten against it,
// the high ones hardly move, and they lie over each other more. As close as they
// get, the lowest is still a little lower than the highest, and side by side they
// have the whole width.
const STILL_LOWER = 0.09;
const turnWhenClose = (turn, depth) => turn * (1.15 - 0.55 * depth);
// When that is not enough on a phone, their lower ends go under the card, the
// white and hardly any of the picture. Only what is still missing then makes them
// smaller.
const LOWER_END = 0.3;

const closePlaces = (prints) => {
    const ys = prints.map(({ y }) => y);
    const highest = Math.min(...ys);
    const depths = ys.map((y) => (y - highest) / Math.max(0.01, Math.max(...ys) - highest));
    const leftToRight = prints.map((_, i) => i).sort((i, j) => prints[i].x - prints[j].x);
    return prints.map(({ ratio, w, y }, i) => {
        const turn = turnWhenClose(prints[i].turn, depths[i]);
        const [boxW] = turnedSize(w, w / ratio, turn);
        const x = ROOM.left + boxW / 2
            + (leftToRight.indexOf(i) / Math.max(1, prints.length - 1)) * (ROOM.right - ROOM.left - boxW);
        let high = Math.min(y, highest + STILL_LOWER * depths[i]);
        while (high < y && isOnNumber(x, high, w, w / ratio, turn)) high = Math.min(y, high + 0.01);
        return { x, y: high, turn };
    });
};

const lowEnd = ({ y, w, ratio, turn }) => y + turnedSize(w, w / ratio, turn)[1] / 2;

// floor: how far down there is room for them, without one: as far as they need.
export const pushPile = ({ prints }, floor = Infinity, onPhone = false) => {
    const lying = prints.map(({ ratio, x, y, w, turn }) => ({ ratio, x, y, w, turn }));
    if (Math.max(...lying.map(lowEnd)) <= floor) return lying;
    const close = closePlaces(prints);
    const pushed = (part) => lying.map((print, i) => ({
        ...print,
        x: print.x + (close[i].x - print.x) * part,
        y: print.y + (close[i].y - print.y) * part,
        turn: print.turn + (close[i].turn - print.turn) * part,
    }));
    const lowest = (part) => Math.max(...pushed(part).map(lowEnd));
    let part = 1;
    if (lowest(1) < floor) {
        let less = 0;
        for (let i = 0; i < 14; i += 1) {
            const half = (less + part) / 2;
            if (lowest(half) > floor) less = half;
            else part = half;
        }
    }
    const under = onPhone ? LOWER_END * Math.min(...lying.map(({ w, ratio }) => w / ratio)) : 0;
    const size = Math.min(1, (floor - ROOM.top) / (lowest(part) - under - ROOM.top));
    return pushed(part).map((print) => ({
        ...print,
        x: 0.5 + (print.x - 0.5) * size,
        y: ROOM.top + (print.y - ROOM.top) * size,
        w: print.w * size,
    }));
};

// In % of the pile, for the page itself.
export const fromTop = (y) => (y / PILE_TALL) * 100;
