// How the letters on the timer's tape are written (its words are set in 'Rock Salt'): the
// way of the pen through each of them, stroke by stroke. In hundredths of the type's size,
// from the left end of the letter and up from the line it stands on.
const LETTERS = {
    a: { wide: 71.9, strokes: [[36, 74, 26, 52, 12, 22, -5, -1], [36, 74, 44, 42, 51, 15, 58, 7, 73, 7], [10, 17, 40, 17, 64, 21]] },
    c: { wide: 72.5, strokes: [[53, 53, 55, 59, 45, 61, 28, 57, 10, 46, 5, 32, 10, 19, 25, 11, 45, 10, 62, 12, 74, 17]] },
    d: { wide: 69.9, strokes: [[14, 62, 13, 38, 11, 17, 17, 9, 23, 7], [-5, 59, 15, 65, 35, 67, 52, 62, 62, 48, 56, 33, 40, 16, 22, 6]] },
    e: { wide: 57.1, strokes: [[62, 63, 35, 62, 12, 57, 8, 49, 6, 25, 6, 8, 13, -4, 25, -5, 37, 4, 43, 19], [8, 34, 25, 35, 47, 39]] },
    g: { wide: 73.5, strokes: [[41, 69, 25, 62, 10, 44, 4, 29, 9, 15, 23, 10, 50, 11], [23, 34, 50, 45, 75, 52, 102, 55], [51, 44, 53, 23, 58, 10, 65, -4]] },
    i: { wide: 30.4, strokes: [[12, 62, 11, 38, 11, 21, 16, 13, 21, 14]] },
    l: { wide: 52.5, strokes: [[11, 66, 12, 45, 9, 24, 13, 12, 22, 11, 54, 24]] },
    n: { wide: 74, strokes: [[12, -9, 4, -6, 6, 15, 12, 40, 13, 64], [13, 63, 19, 36, 30, 17, 43, 2, 52, 0, 59, 12, 60, 30, 56, 64, 64, 65]] },
    o: { wide: 68.6, strokes: [[47, 66, 30, 58, 12, 42, 2, 24, 8, 10, 22, 8, 40, 15, 54, 33, 58, 53, 54, 62, 44, 65]] },
    r: { wide: 97.2, strokes: [[17, 54, 17, 30, 19, 12, 27, -4], [-1, 49, 20, 59, 45, 63, 68, 64, 77, 58, 70, 42, 54, 26, 42, 17, 46, 10, 62, 10, 80, 12]] },
    s: { wide: 57.4, strokes: [[36, 69, 30, 60, 16, 52, 2, 38, 6, 29, 25, 24, 42, 19, 47, 11, 40, 3, 27, -1, 14, -3]] },
    t: { wide: 70.4, strokes: [[-4, 50, 30, 53, 66, 58], [26, 52, 26, 30, 27, 13, 32, 8, 38, 19]] },
    y: { wide: 53.4, strokes: [[3, 67, 3, 48, 10, 37, 20, 36, 34, 43], [50, 75, 42, 52, 35, 32, 33, 16, 44, 0]] },
};

// So much more or less room there is between these two, so that they can be told apart.
const BETWEEN = { tr: 9, ry: -11 };

// So fast the pen goes, in px a second for a type of 100 px, and so long it takes from one
// stroke to the next.
const PEN_SPEED = 1150;
const PEN_LIFT = 0.035;

// A soft line through all the points.
const lineThrough = (points, left) => {
    const at = (i) => {
        const n = Math.min(points.length / 2 - 1, Math.max(0, i));
        return [left + points[2 * n], -points[2 * n + 1]];
    };
    let line = `M${at(0)}`;
    let long = 0;
    for (let i = 0; i < points.length / 2 - 1; i += 1) {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        const near = (from, to, by) => [0, 1].map((k) => (b[k] * by + c[k] * (1 - by) + (to[k] - from[k]) / 6).toFixed(1));
        line += `C${near(a, c, 1)} ${near(d, b, 0)} ${c}`;
        long += Math.hypot(c[0] - b[0], c[1] - b[1]);
    }
    return { line, long };
};

// The words of a text: how wide each one is, where its letters stand, and every stroke with
// when it starts and how long it takes, in seconds.
export const write = (text) => {
    let time = 0;
    return text.toLowerCase().split(' ').map((word) => {
        let wide = 0;
        const lefts = [];
        const strokes = [];
        [...word].forEach((letter, i) => {
            wide += BETWEEN[word[i - 1] + letter] || 0;
            const { wide: more, strokes: its } = LETTERS[letter];
            lefts.push(wide);
            its.forEach((points) => {
                const { line, long } = lineThrough(points, wide);
                const lasts = long / PEN_SPEED;
                strokes.push({ line, at: time, lasts });
                time += lasts + PEN_LIFT;
            });
            wide += more;
        });
        time += PEN_LIFT;
        return { word, wide, lefts, strokes };
    });
};
