// Marks in red grease pencil, the way photos get picked on a contact sheet. Each
// one is drawn anew for its photo, so no two are quite the same.

const SVG = 'http://www.w3.org/2000/svg';

const about = (value, by = 2.5) => value + (Math.random() * 2 - 1) * by;
const point = (x, y, by) => `${about(x, by).toFixed(1)} ${about(y, by).toFixed(1)}`;
const line = (...points) => `M${points.map(([x, y]) => point(x, y)).join(' L')}`;

// A soft line through all the points.
const curve = (points) => {
    const places = points.map(([x, y]) => [about(x), about(y)]);
    let d = `M${places[0].map((n) => n.toFixed(1)).join(' ')}`;
    for (let i = 1; i < places.length - 1; i += 1) {
        const [x, y] = places[i];
        const [nextX, nextY] = places[i + 1];
        d += ` Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nextX) / 2).toFixed(1)} ${((y + nextY) / 2).toFixed(1)}`;
    }
    return d;
};

// Around the photo this many times. Square is 2 for an oval and more for a frame.
const around = (width, height, turns, square, out) => {
    const start = Math.PI * (1.1 + Math.random() * 0.35);
    const steps = Math.round(turns * 22);
    const bend = (n) => Math.sign(n) * Math.abs(n) ** (2 / square);
    return curve(Array.from({ length: steps + 1 }, (_, i) => {
        const angle = start + (i / steps) * turns * Math.PI * 2;
        const reach = out + (i / steps) * 5 - 2;
        return [
            width / 2 + (width / 2 + reach) * bend(Math.cos(angle)),
            height / 2 + (height / 2 + reach) * bend(Math.sin(angle)),
        ];
    }));
};

const MARKS = {
    circle: (w, h) => [around(w, h, 1.12, 2.5, 10)],
    loops: (w, h) => [around(w, h, 2.15, 2.6, 9)],
    frame: (w, h) => [around(w, h, 1.15, 9, 8)],
    box: (w, h) => [
        line([-12, -7], [w + 11, -6]),
        line([w + 7, -13], [w + 8, h + 12]),
        line([w + 13, h + 8], [-10, h + 9]),
        line([-7, h + 14], [-8, -12]),
    ],
    corners: (w, h) => [
        line([-8, 20], [-8, -8], [24, -8]),
        line([w - 24, -8], [w + 8, -8], [w + 8, 20]),
        line([w + 8, h - 20], [w + 8, h + 8], [w - 24, h + 8]),
        line([24, h + 8], [-8, h + 8], [-8, h - 20]),
    ],
    brackets: (w, h) => [
        curve([[-2, -9], [-15, h * 0.2], [-17, h * 0.5], [-14, h * 0.8], [-1, h + 9]]),
        curve([[w + 2, -9], [w + 15, h * 0.2], [w + 17, h * 0.5], [w + 14, h * 0.8], [w + 1, h + 9]]),
    ],
    lines: (w, h) => [
        curve([[2, h + 10], [w * 0.35, h + 7], [w * 0.7, h + 11], [w - 2, h + 8]]),
        curve([[w * 0.12, h + 18], [w * 0.4, h + 15], [w * 0.7, h + 19], [w * 0.9, h + 16]]),
    ],
    tick: (w, h) => [line([w - 34, h - 12], [w - 18, h + 10], [w + 14, h - 38])],
};

// The ones that go all the way around a photo, and the small ones.
const AROUND = ['circle', 'loops', 'frame', 'box'];
const SMALL = ['corners', 'brackets', 'lines', 'tick'];
// The only ones that go with the title.
const TITLED = ['circle', 'box', 'tick'];

export const goesAround = (kind) => AROUND.includes(kind);

// One of those that were used the longest ago. Used has the last ones, newest last.
export const pickMark = (used, small, titled) => {
    const kinds = (small ? SMALL : AROUND).filter((kind) => !titled || TITLED.includes(kind));
    const order = kinds
        .map((kind) => ({ kind, at: used.lastIndexOf(kind) + Math.random() }))
        .sort((one, other) => one.at - other.at);
    return order[Math.floor(Math.random() * Math.ceil(order.length / 2))].kind;
};

export const drawMark = (kind, width, height) => {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'pencil');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const strokes = MARKS[kind](width, height);
    svg.style.setProperty('--stroke-ms', `${strokes.length > 1 ? 300 : 850}ms`);
    strokes.forEach((d, index) => {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', d);
        path.setAttribute('pathLength', '1');
        path.style.setProperty('--turn', index);
        svg.append(path);
    });
    return svg;
};
