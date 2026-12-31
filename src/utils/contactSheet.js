// A contact sheet of everything in the cart: all the pictures on white paper, all of them
// equally high, nothing trimmed.

// More than this many are on several pages, with about so many on each.
export const ON_ONE = 12;
const ON_EACH = 8;
const MOST_PAGES = 5;

// px of the enlarged sheet
const MARGIN = 12;
const GAP = 6;
// the paper of the other prints, under the light (darkroomPaint.js)
const PAPER = '#fffdf8';

const shapeOf = ({ picture }) => picture.width / picture.height;

// The same numbers each time, so that the same cart always looks the same.
const numbersFrom = (seed) => {
    let n = seed;
    return () => {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
        return n / 4294967296;
    };
};

// So many rows that are as equally long as they can be, as lists of numbers.
const evenRows = (shapes, count) => {
    const random = numbersFrom(shapes.length * 7919 + count);
    const length = (row) => row.reduce((sum, i) => sum + shapes[i], 0);
    const off = (rows) => Math.max(...rows.map(length)) - Math.min(...rows.map(length));
    let best = Array.from({ length: count }, () => []);
    shapes.forEach((shape, i) => best[Math.floor((i * count) / shapes.length)].push(i));
    let least = off(best);
    for (let i = 0; i < 6000 && least > 0.02 && count > 1; i += 1) {
        const rows = best.map((row) => [...row]);
        // Two change places, or one moves over.
        const [a, b] = [Math.floor(random() * count), Math.floor(random() * count)];
        const [x, y] = [Math.floor(random() * rows[a].length), Math.floor(random() * rows[b].length)];
        if (a !== b && random() < 0.7) [rows[a][x], rows[b][y]] = [rows[b][y], rows[a][x]];
        else if (a !== b && rows[a].length > 1) rows[b].push(...rows[a].splice(x, 1));
        const now = off(rows);
        if (now <= least) [best, least] = [rows, now];
    }
    return best.map((row) => row.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
};

// Where everything goes if there is room for a sheet of width x height px: on so many pages of
// the same size, and all pictures equally high. The rows are about equally long on all of them,
// so that little paper stays empty.
// margin: around them. full: how much that counts against how large they are. shape: about how
// wide the sheet is for its height.
export const layOut = (items, count, width, height, { scale = 1, margin = MARGIN, full = 1, shape = 0 } = {}) => {
    const [m, gap] = [margin * scale, GAP * scale];
    const [wide, high] = [width - 2 * m, height - 2 * m];
    const shapes = items.map(shapeOf);
    const plans = [];
    for (let each = 1; each * count <= items.length; each += 1) {
        const rows = evenRows(shapes, each * count);
        const sums = rows.map((row) => row.reduce((sum, i) => sum + shapes[i], 0));
        const tall = Math.min((high - gap * (each - 1)) / each, ...rows.map((row, n) => (wide - gap * (row.length - 1)) / sums[n]));
        const lengths = rows.map((row, n) => sums[n] * tall + gap * (row.length - 1));
        const size = { width: Math.max(...lengths), height: each * (tall + gap) - gap };
        const filled = (tall * tall * sums.reduce((a, b) => a + b)) / (count * size.width * size.height);
        plans.push({ each, rows, tall, lengths, size, filled });
    }
    const most = Math.max(...plans.map(({ tall }) => tall));
    const scoreOf = ({ tall, filled, size: s }) => tall / most + full * filled - (shape ? 2 * Math.abs(Math.log(s.width / s.height / shape)) : 0);
    const [{ each, rows, tall, lengths, size }] = plans.sort((a, b) => scoreOf(b) - scoreOf(a));
    return {
        width: size.width + 2 * m,
        height: size.height + 2 * m,
        pages: Array.from({ length: count }, (_, p) => rows.slice(p * each, (p + 1) * each).flatMap((row, n) => {
            const missing = size.width - lengths[p * each + n];
            // Little that is missing goes between them, so that both edges stay straight.
            const more = row.length > 1 ? missing / (row.length - 1) : Infinity;
            const spread = more <= gap * 3 ? more : 0;
            let left = m + (spread || !missing ? 0 : missing / 2);
            return row.map((i) => {
                const frame = { item: items[i], left, top: m + n * (tall + gap), width: shapes[i] * tall, height: tall };
                left += frame.width + gap + spread;
                return frame;
            });
        })),
    };
};

// ---- the one on the line ----

const load = (src) => new Promise((resolve) => {
    const image = new Image();
    // Safari draws nothing of a picture that it has not unpacked yet.
    image.onload = () => image.decode().then(() => resolve(image), () => resolve(image));
    image.onerror = () => resolve(null);
    image.src = src;
});

// The first page.
const paintIt = async ({ width, height, pages: [frames] }) => {
    const pictures = await Promise.all(frames.map(({ item }) => load(item.picture.src)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const c = canvas.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.fillStyle = PAPER;
    c.fillRect(0, 0, canvas.width, canvas.height);
    frames.forEach((frame, i) => {
        if (pictures[i]) c.drawImage(pictures[i], frame.left, frame.top, frame.width, frame.height);
    });
    return canvas;
};

// Only the first page is seen: the paper is no wider than it needs to be for that one.
const trim = (plan) => {
    const left = Math.min(...plan.pages[0].map((frame) => frame.left)) - plan.pages[0][0].top;
    return {
        ...plan,
        width: plan.width - 2 * left,
        pages: plan.pages.map((frames) => frames.map((frame) => ({ ...frame, left: frame.left - left }))),
    };
};

// The good that hangs on the line. items: in the order they hang. pages: how many there are.
// behind: so many blank sheets are seen behind the first one there.
export const contactSheet = (items, upright) => {
    const pages = items.length > ON_ONE ? Math.min(MOST_PAGES, Math.ceil(items.length / ON_EACH)) : 1;
    const wanted = upright ? 0.95 : 1.25;
    const plan = trim(layOut(items, pages, 900 * Math.sqrt(wanted), 900 / Math.sqrt(wanted), { scale: 2.2, margin: 18, full: 4, shape: wanted }));
    let painted = null;
    return {
        id: 'contact-1',
        title: 'Contact sheet',
        key: `${upright} ${items.map(({ id }) => id).join(' ')}`,
        aspect: plan.width / plan.height,
        // its white edge is in the picture
        bare: true,
        behind: Math.min(pages - 1, 3),
        items,
        pages,
        paint: () => {
            painted = painted || paintIt(plan);
            return painted;
        },
    };
};
