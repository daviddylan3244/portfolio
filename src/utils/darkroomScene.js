// Runs the darkroom: where everything hangs, the line coming in, the pictures
// developing, the light, and the mouse or a finger on a print. The page itself
// (labels, timer) is React's; here its labels only get moved along with the sheets.
import { bendAt, createLine, createSheet, shadeOf, turnOf, FULL_SIZE } from './darkroomLine';
import { createPaint, inFront, EYE } from './darkroomPaint';
import { createPlainPaint } from './darkroomPlain';
import { drawLabel } from './labelPicture';
import { notch } from './pastNotch';

const STEP = 1 / 240;
// Before the line comes in, and so far outside the first one starts, in parts of a print:
// it is at full speed by the time it can be seen.
const ENTER_WAIT = 0.12;
const RUN_UP = 0.6;
// So many px of bare rope are between the last empty clothespin and the words that the
// cart is empty.
const PINS_AHEAD = 160;
// So long after it is there everything hangs still.
const SWINGS = 8;
// After something was taken off: when the rest starts to move to its new places, and how
// long that takes.
const MOVE_WAIT = 0.3;
const MOVE_LASTS = 0.9;
const DEVELOP_WAIT = 0.1;
const DEVELOP_NEXT = 0.12;
const DEVELOP_LASTS = 2.4;
// On a phone a print has no label, only an × at its upper right corner: its middle is so far
// from both edges (px).
const CORNER = 9;
// How much of a print's white edge its label covers.
const STUCK = 0.8;
// The torn sides of a label (Store.css): how far down each corner is, every second one is
// 4 px further in.
const TORN = [0, 0.17, 0.34, 0.5, 0.67, 0.84, 1];
const LABEL_EDGE = [
    ...TORN.map((down, i) => [1, down, i % 2]),
    ...TORN.map((down, i) => [0, down, i % 2]).reverse(),
];
// So many hang on one line, and fewer where they would be smaller than this with their
// label, as on a phone. The rest gets lines of its own below.
const PER_LINE = 6;
const LEAST_WIDE = 158;
// A phone has a single line: with two prints on it upright, with four sideways. Upright the
// second one comes once the timer has left. More than two lines there are nowhere: the rest hangs
// further along on the same ones, and the lines are pulled on (turn). So long that takes.
const LINES = 2;
const COMES_LASTS = 1.15;
// On a phone the timer leaves once the light is on (Store.css). So high is the receipt that
// comes instead, and then the prints get the room.
const SLIP = 98;
const LEAVES_MS = 1150;
const TURN_LASTS = [1.35, 2.2];
// Beside the prints there is room for the arrows then.
const ARROWS = 44;
const ARROWS_WIDE = 62;
// Labels that have to be narrower than this get smaller words, so that most names still
// fit into one line with their price.
const LABEL_WIDE = 220;
// When the cart is cleared one thing follows the other: everything falls, and as the last
// ones reach the floor (so far down the window) the timer's plug is pulled, and the white
// light comes on. Then the line leaves, and the paper comes in that says the cart is empty. So long each one waits after
// the one before.
const FLOOR = 0.8;
const LIGHT_LASTS = 0.9;
const LINE_WAIT = 0.3;
const EMPTY_WAIT = 0.05;
// All of them let go at about the same time: so much later the last one than the first.
const LET_GO = 0.14;
const LET_GO_MOST = 0.7;
// How they fall (paperFall.js): a mix, in which the next one is always drawn from what is
// left of this.
const FALL_MIX = ['drop', 'drop', 'drop', 'swoop', 'swoop', 'swoop', 'flip'];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const smooth = (from, to, value) => {
    const x = clamp((value - from) / (to - from), 0, 1);
    return x * x * (3 - 2 * x);
};
const seedOf = (id) => [...id].reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) >>> 0, 7);

// The outside of a print whose paper covers size x size px: the picture with an even
// white edge around it.
const EDGE = 0.047;
const paperFor = ({ aspect, bare }, size) => {
    const edge = bare ? 0 : EDGE * size;
    const b = edge * (1 + aspect);
    const height = (Math.sqrt(b * b + aspect * (size * size - 4 * edge * edge)) - b) / aspect;
    return { width: height * aspect + 2 * edge, height: height + 2 * edge, edge };
};

// An old light that needs a moment: it flashes twice, then it stays on.
const FLICKER = [[0, 0], [0.05, 0.75], [0.1, 0.12], [0.2, 0.08], [0.25, 0.9], [0.32, 0.35], [0.52, 1]];
const flicker = (t) => {
    if (t >= 0.52) return 1;
    const i = FLICKER.findIndex(([at]) => at > t);
    const [[t0, a], [t1, b]] = [FLICKER[i - 1], FLICKER[i]];
    return a + (b - a) * ((t - t0) / (t1 - t0));
};

// The same things in another order, in which those next to each other are far apart.
const mixUp = (all) => {
    let best = all;
    let most = -1;
    for (let n = 0; n < 12; n += 1) {
        const mixed = all.map((one) => [Math.random(), one]).sort(([a], [b]) => a - b).map(([, one]) => one);
        const apart = all.slice(1).map((one, i) => Math.abs(mixed.indexOf(one) - mixed.indexOf(all[i])));
        // not from one side to the other either
        const score = Math.min(3, ...apart) + 0.01 * apart.reduce((sum, one) => sum + one, 0);
        if (score > most) [best, most] = [mixed, score];
    }
    return best;
};

// onOff: called when the timer's plug has to be pulled, offLasts seconds before the white
// light comes on. Both are told whether the timer can be seen. onLight: called when it does.
export const createDarkroom = (stage, { still, onOff, offLasts, onLight, onOpen }) => {
    const list = stage.querySelector('.darkroom-goods');
    const covers = [...stage.querySelectorAll('.darkroom-night, .darkroom-safe')];
    // the label of the print in somebody's hand is in here, above the canvas
    const loose = document.createElement('div');
    loose.className = 'darkroom-loose';
    loose.setAttribute('aria-hidden', 'true');
    list.after(loose);
    // as tall as the window, however tall the page is
    const pane = document.createElement('div');
    pane.className = 'darkroom-pane';
    pane.setAttribute('aria-hidden', 'true');
    stage.append(pane);

    let goods = [];
    let lines = [];
    // Which of the pages can be seen, how many there are, how many things are on one, and
    // how far the lines have been pulled along for it (px).
    let page = 0;
    let pages = 1;
    let perPage = 1;
    // With the light on: which row of an upright phone is the first one. It is the one that
    // was seen then, so that it can stay where it is.
    let first = 0;
    let aim = 0;
    let room = null;
    let afterwards = null;
    let falls = [];
    let untied = [];
    let mix_ = [];
    let started = false;
    let ended = false;
    let now = 0;
    const shown = new Map();
    const images = new Map();
    // empty: it is on because the cart was cleared, not because of the right code
    const light = { on: false, empty: false, since: 0, value: 0, color: 0 };

    // ---- the canvas ----

    let canvas = null;
    let paint = null;
    let losses = 0;

    const setUp = () => {
        const ways = losses > 2 ? [createPlainPaint] : [createPaint, createPlainPaint];
        ways.some((create) => {
            canvas?.removeEventListener('webglcontextlost', onLost);
            canvas?.remove();
            canvas = document.createElement('canvas');
            canvas.className = 'darkroom-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            canvas.addEventListener('webglcontextlost', onLost);
            stage.querySelector('.darkroom-wall').after(canvas);
            paint = create(canvas);
            return paint;
        });
    };

    const fit = () => {
        const sharp = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(5.5e6 / (room.width * room.height)));
        paint.resize({ ...room, sharp });
    };

    // A browser may take the graphics memory back from a page that was in the background
    // for long. Then everything goes onto a new canvas.
    const renew = () => {
        losses += 1;
        setUp();
        if (!started) return;
        fit();
        images.forEach((image, id) => {
            if (image.canvas) paint.setPicture(id, image.canvas);
            else if (image.complete && image.naturalWidth) paint.setPicture(id, image);
        });
        wake();
    };

    function onLost() {
        if (!ended && !document.hidden) renew();
    }

    setUp();

    // ---- where everything hangs ----

    const labelOf = (id) => [...list.children].find((el) => el.dataset.good === id) || null;

    const measure = () => {
        const [width, screen] = [stage.clientWidth, pane.clientHeight];
        const head = stage.querySelector('.header-container');
        const menu = head.querySelector('.header-nav');
        const low = screen < 500 && width > screen;
        return {
            width,
            screen,
            low,
            narrow: width < 640 && screen > width,
            phone: low || (width < 640 && screen > width),
            // Where every pixel counts the line starts right under the menu.
            top: low && menu.offsetHeight ? menu.offsetTop + menu.offsetHeight + 1 : head.offsetTop + head.offsetHeight,
            side: Math.max(width * 0.03, notch ? notch + 10 : 14),
        };
    };

    const unitOf = (size) => size / FULL_SIZE;
    const pinSizeOf = (unit) => 0.4 + 0.6 * unit;
    const sagOf = (unit) => 34 * unit;
    const sumOf = (numbers) => numbers.reduce((sum, one) => sum + one, 0);

    const timerGone = () => light.on && !light.empty && !goods[0]?.note;

    // First come, first hung: from left to right, then on the next line, then on the next page.
    const rowsOf = (here) => {
        const { width, narrow, phone } = here;
        const least = phone ? 12 : 22;
        const mostIn = (space) => (phone
            ? (narrow ? 2 : 4)
            : clamp(Math.floor((space + least) / (LEAST_WIDE + least)), 2, PER_LINE));
        const atOnce = phone && (!narrow || !timerGone()) ? 1 : LINES;
        if (goods.length > mostIn(width - 2 * here.side) * atOnce) {
            here.side = Math.max(here.side, phone ? here.side + ARROWS - 14 : ARROWS_WIDE);
        }
        const space = width - 2 * here.side;
        const most = mostIn(space);
        const inOrder = [...goods].reverse();
        const rows = [];
        // On a line the last one comes first: it hangs on the right and is in front.
        for (let i = 0; i < inOrder.length; i += most) rows.push(inOrder.slice(i, i + most).reverse());
        const count = Math.min(atOnce, rows.length);
        if (narrow && count > 1) rows.push(...rows.splice(0, first % rows.length));
        return { rows, space, least, most, count };
    };

    // How far apart they are at least: the prints more than their labels, which may be
    // wider. (cells: whichever of both is wider)
    const gapsOf = (papers, cells, unit, least) => cells.slice(1).map((cell, i) => Math.max(
        least,
        (papers[i] + papers[i + 1] - cells[i] - cell) / 2 + 56 * unit,
    ));

    // The prints are as big as the window allows. Before they get too small the page gets
    // taller.
    const choose = () => {
        const { width, screen, top, narrow, low, phone } = room;
        const { rows, space, least, most, count } = rowsOf(room);
        const onLine = (r) => rows.filter((_, i) => i % count === r);
        const about = { rows, count, pages: Math.ceil(rows.length / count), perPage: most * count };
        stage.toggleAttribute('data-phone', phone);
        const cell = (space - (rows[0].length - 1) * least) / rows[0].length;
        stage.style.setProperty('--tape-most', `${Math.floor(phone ? Math.min(width / 2 - 6, 200) : Math.min(cell, 248))}px`);
        // Where the words of a label don't fit beside each other, they may take more lines.
        // (Attributes, because the classes are React's.)
        stage.removeAttribute('data-tight');
        const tight = !phone && (cell < LABEL_WIDE
            || [...list.children].some((el) => el.scrollWidth > el.clientWidth + 1));
        stage.toggleAttribute('data-tight', tight);

        // Nothing in the cart: one line of words on a strip of paper, in the middle.
        if (goods[0].note) {
            // (The timer stays as big as it was.)
            const size = low ? 150 : (narrow ? 170 : 230);
            const unit = unitOf(size);
            const above = sagOf(unit) + 9 * pinSizeOf(unit) + labelOf(goods[0].id).offsetHeight / 2;
            return { ...about, size, starts: [screen / 2 - above], middle: 0, grown: false, height: screen };
        }

        const plan = (full) => {
            stage.toggleAttribute('data-full', full);
            const timer = stage.querySelector('.timer');
            const foot = phone && timerGone()
                ? SLIP + 10
                : (timer ? stage.clientHeight - Math.min(timer.offsetTop, stage.querySelector('.keypad.is-apart')?.offsetTop ?? Infinity) : 14) + (phone ? 2 : 12);
            const labels = new Map(goods.map((good) => {
                const el = labelOf(good.id);
                return [good.id, { width: (!phone && el?.offsetWidth) || 0, height: (!phone && el?.offsetHeight) || 0 }];
            }));
            const needs = (size) => Math.max(...rows.map((row) => {
                const [papers, cells] = [
                    row.map((good) => paperFor(good, size).width),
                    row.map((good) => Math.max(paperFor(good, size).width, labels.get(good.id).width)),
                ];
                return sumOf(cells) + sumOf(gapsOf(papers, cells, unitOf(size), least));
            }));
            // From one line to the next: room for the clothespins, and what hangs there.
            const lead = (i) => (i ? (narrow || low ? 20 : 26) : (low ? 4 : 8));
            const hangs = (size) => Array.from({ length: count }, (_, r) => (
                sagOf(unitOf(size)) + 9 * pinSizeOf(unitOf(size)) + (low ? 2 : 6)
                + Math.max(...onLine(r).flat().map((good) => {
                    const { height, edge } = paperFor(good, size);
                    return height + Math.max(0, labels.get(good.id).height - STUCK * edge);
                }))
            ));
            const tall = (size) => sumOf(hangs(size).map((one, i) => one + lead(i)));
            const biggest = (from, fits) => {
                let size = from;
                while (size > 40 && !fits(size)) size *= 0.985;
                return size;
            };
            const room_ = screen - top - foot;
            const wide = biggest(
                low ? 0.24 * width : Math.min(narrow ? 0.66 * width : 0.2 * width, 0.32 * Math.max(screen, 440)),
                (size) => needs(size) <= space,
            );
            const fitting = biggest(wide, (size) => tall(size) <= room_);
            const small = Math.min(wide, phone ? 58 : (low ? 100 : (narrow ? 130 : 150)));
            // A little less is fine. And once the page is taller it stays so for a while, or
            // its own scrollbar could make it change back and forth. If it has to be taller
            // anyway, the prints don't have to be small.
            const grown = fitting < small * (room.grown ? 0.97 : 0.93);
            const size = grown ? Math.min(wide, phone ? small : (low ? 100 : (narrow ? 146 : 188))) : fitting;
            const spare = grown ? 16 * (count + 1) : room_ - tall(size);
            const first = Math.min(100, spare * (count === 1 ? 0.6 : 1 / (count + 1)));
            const others = count > 1 ? Math.min(60, (spare - first) / count) : 0;
            const starts = [];
            const end = hangs(size).reduce((y, one, i) => {
                starts.push(y + lead(i) + (i ? others : first));
                return starts[i] + one;
            }, top);
            return {
                ...about, starts, size, grown,
                // above the lower rope, or beside the prints of the only one
                middle: count > 1 ? starts[1] - 34 : (starts[0] + end) / 2,
                cramped: size < 0.93 * wide,
                height: grown ? Math.ceil(top + tall(size) + spare + foot) : screen,
            };
        };
        const best = plan(count > 1);
        return best.cramped && count === 1 && !phone ? plan(true) : best;
    };

    // How many pages away one is. waits: the line still comes in from the left, and the others
    // are behind those that will be seen.
    const awayOf = (sheet, waits) => {
        const away = sheet.page - page;
        return waits && away > 0 ? away - pages : away;
    };

    // Side by side around the middle, with the same space between all of them.
    const spread = (line, one, waits) => {
        const { width, side } = room;
        const kept = line.sheets.filter((sheet) => sheet.page === one);
        if (!kept.length) return;
        const beside = awayOf(kept[0], waits) * width;
        const cells = kept.map((sheet) => Math.max(sheet.width, sheet.labelWidth));
        const least = gapsOf(kept.map((sheet) => sheet.width), cells, line.unit, 0);
        const spare = width - 2 * side - sumOf(cells) - sumOf(least);
        const more = clamp(spare / Math.max(kept.length - 0.2, 1), 0, 94 * line.unit);
        const gaps = least.map((gap) => gap + more);
        let right = (width + sumOf(cells) + sumOf(gaps)) / 2;
        cells.forEach((cell, i) => {
            kept[i].goal = right - cell / 2 + beside;
            right -= cell + (gaps[i] || 0);
        });
    };

    // A line further down the page waits until someone gets there. Those that come in
    // together also develop together.
    const wakeSeen = () => {
        if (lines.every((line) => line.awake)) return;
        const bottom = window.innerHeight - stage.getBoundingClientRect().top;
        const woken = lines.filter((line) => !line.awake && line.seenAt < bottom);
        const until = Math.max(...woken.map((line) => line.hauledAt));
        woken.forEach((line) => Object.assign(line, { awake: true, until }));
    };

    // ---- moving to other places ----

    // After something was taken off, the rest goes to where it belongs now: along its own
    // line by itself (darkroomLine.js), to another line or another size in this way. A line
    // that isn't needed any more joins the one above it.
    let change = null;
    const mix = (a, b, part) => a + (b - a) * part;
    const lastsNow = () => change.lasts || MOVE_LASTS;
    const partOf = () => (now - change.since - MOVE_WAIT) / lastsNow();
    // How much of the way is still to go: 1 … 0.
    const leftNow = () => (change ? 1 - smooth(0, 1, partOf()) : 0);

    const seenRope = (line, left) => {
        const { before, ropeAt } = line;
        if (!left || !before) return ropeAt;
        return (x) => {
            const [a, b] = [ropeAt(x), before(x)];
            return { y: mix(a.y, b.y, left), slope: mix(a.slope, b.slope, left) };
        };
    };

    const seenSheet = (sheet, left) => {
        const { from } = sheet;
        if (!left || !from) return sheet;
        const grow = mix(1, from.grow, left);
        const x = sheet.x + from.x * left;
        const more = { ...sheet, x, y: mix(sheet.y, from.ropeAt(x).y + from.y, left) };
        ['width', 'height', 'hold', 'clip', 'unit'].forEach((key) => {
            more[key] = sheet[key] * grow;
        });
        more.white = sheet.white.map((edge) => edge * grow);
        return more;
    };

    const carry = () => {
        if (!change) return;
        const part = partOf();
        const over = part >= 1;
        const push = part <= 0 || over ? 0 : (12 * part - 6) / (lastsNow() * lastsNow());
        lines.forEach((line) => {
            if (over) line.before = null;
            line.sheets.forEach((sheet) => {
                if (!sheet.from) return;
                sheet.carried = sheet.from.x * push;
                if (over) Object.assign(sheet, { from: null, free: false });
            });
        });
        if (over) change = null;
    };

    // enter: everything comes in from the left. keep: something was added or taken off,
    // and the rest moves to its new place. Otherwise the window has changed.
    const build = (enter, keep = false) => {
        const was = lines.filter((line) => !line.loose);
        falls = [];
        untied = [];
        const left = leftNow();
        const ropes = new Map(was.map((line) => [line, seenRope(line, left)]));
        const at = new Map();
        was.forEach((line) => line.sheets.forEach((sheet) => {
            if (!sheet.falling) at.set(sheet.id, { line, sheet, seen: seenSheet(sheet, left) });
        }));
        const timer = keep || (enter && lines.length) ? stage.querySelector('.timer') : null;
        const timerWas = timer?.getBoundingClientRect();
        const scrolled = window.scrollY;
        drag.id = null;

        // A taller page may bring a scrollbar, and then there is a little less room.
        let plan;
        for (let i = 0; i < 2; i += 1) {
            room = { ...measure(), grown: room?.grown };
            plan = choose();
            room.grown = plan.grown;
            stage.style.setProperty('--tall', plan.grown ? `${plan.height}px` : '0px');
            if (stage.clientWidth === room.width) break;
        }
        const wasOn = page;
        if (enter) {
            page = 0;
            first = 0;
        } else if (!keep || plan.perPage !== perPage) page = Math.floor((page * perPage) / plan.perPage);
        pages = plan.pages;
        perPage = plan.perPage;
        page = clamp(page, 0, pages - 1);
        aim = 0;
        swipe.id = null;
        stage.toggleAttribute('data-paged', pages > 1);
        stage.toggleAttribute('data-grown', plan.grown);
        stage.style.setProperty('--arrows', `${Math.round(plan.middle)}px`);
        Object.assign(room, { height: plan.height, eyeX: room.width / 2, eyeY: plan.height * 0.42 });
        // The timer has left, and there is room for a second line.
        const second = keep && room.narrow && timerGone() && was.length === 1 && plan.starts.length === 2;
        const unit = unitOf(plan.size);
        const pinSize = pinSizeOf(unit);
        const beyond = 200 * unit;
        if (!keep && !enter) loose.replaceChildren();
        fit();

        lines = plan.starts.map((y, r) => {
            // The last page comes first, as the last one on each of them does.
            const row = plan.rows.map((all, i) => all.map((good, n) => ({ good, n, line: i % plan.count, page: Math.floor(i / plan.count) })))
                .filter(([one]) => one.line === r).reverse().flat();
            const line = createLine({
                from: -beyond,
                to: room.width + beyond,
                y,
                endY: y - 12 * unit,
                unit,
                sag: sagOf(unit),
                load: Math.max(2.4, Math.min(row.filter((one) => one.page === page).length, 6)) * 1.1,
                eye: { x: room.eyeX, y: room.eyeY, far: EYE },
            });
            // Things that nobody has seen yet still wait. Those that are just coming in go on
            // from the same moment.
            const sources = row.map(({ good }) => at.get(good.id)?.line).filter(Boolean);
            const source = sources.find(({ awake }) => awake) || sources[0];
            const waits = enter || (source && !source.awake);
            const goesOn = !waits && !(second && r) && source?.hauledAt > 0
                && source.time < source.hauledAt + (keep ? 0 : SWINGS);
            Object.assign(line, {
                pinSize,
                thick: 4.6 * (0.45 + 0.55 * unit),
                seenAt: y + 0.6 * plan.size,
                source,
                goesOn,
                awake: !waits,
                until: 0,
                before: null,
                loop: pages > 1 ? pages * room.width : 0,
                wide: room.width,
            });
            row.forEach(({ good, n: i, page: one }) => {
                const label = labelOf(good.id);
                const paper = good.note
                    ? { width: label.offsetWidth, height: label.offsetHeight, edge: 0 }
                    : paperFor(good, plan.size);
                const side = at.get(good.id)?.sheet.side || ((i + r) % 2 ? 1 : -1);
                const sheet = createSheet({
                    id: good.id,
                    seed: seedOf(good.id),
                    width: paper.width,
                    height: paper.height,
                    unit,
                    hold: 9 * pinSize,
                    side,
                });
                Object.assign(sheet, {
                    side,
                    page: one,
                    note: good.note,
                    white: [paper.edge, paper.edge, paper.edge, paper.edge],
                    label,
                    labelWidth: (!room.phone && label?.offsetWidth) || 0,
                    corner: room.phone && !good.note,
                    stuck: good.note ? 0 : STUCK * EDGE * plan.size,
                    labelShift: good.note || room.phone ? '-50%' : `${-STUCK * EDGE * plan.size}px`,
                    behind: good.behind || 0,
                    tilt: good.note || room.phone ? 0 : (seedOf(good.id) % 100) / 33 - 1.5,
                    order: r + i * plan.count,
                    // (Those on the second line come in as finished prints.)
                    shown: good.note || (second && r && paint.hasPicture(good.id)) ? 1 : shown.get(good.id) || 0,
                    from: null,
                    front: 0,
                });
                line.sheets.push(sheet);
            });
            for (let one = 0; one < pages; one += 1) spread(line, one, waits || goesOn);
            line.sheets.sort((a, b) => b.goal - a.goal);
            line.sheets.forEach((sheet) => {
                sheet.place = sheet.goal;
                // What nobody could see doesn't have to move: it is there, or comes from the side.
                const old = at.get(sheet.id);
                if (!old || !keep || (second && r)) return;
                // (Half of it on both sides: what waits right beside the window can't be seen.)
                if (Math.abs(old.seen.x - room.width / 2) < (room.width + old.seen.width) / 2 + 4) return;
                const edge = sheet.width / 2 + 24;
                const side = page < wasOn ? -edge : room.width + edge;
                const from = sheet.page === page ? side : sheet.goal;
                old.seen = { ...old.seen, x: from };
            });
            return line;
        });

        // From the left, all the lines in the window as one: at the same time, at the same
        // speed. Only the line that says the cart is empty comes from the right.
        const bottom = window.innerHeight - stage.getBoundingClientRect().top;
        const farOf = ({ sheets }) => {
            const first = sheets.find((sheet) => sheet.page === page);
            // The last page may have nothing on the lower line.
            if (!first) return 0;
            return (first.note ? room.width - first.goal : first.goal) + first.width / 2 + 40 + RUN_UP * plan.size;
        };
        // The empty clothespins leave with the rope as the new things come in on it.
        const pins = enter ? was.flatMap((line) => line.pins.map((pin) => ({ ...pin, x: pin.x + line.rope.u, before: ropes.get(line) })))
            .filter((pin) => pin.x > -60 && pin.x < room.width + 60) : [];
        // The last of them is gone before the words come into the picture.
        const [{ sheets: [note] }] = lines;
        const until = note.note ? room.width - note.goal + note.width / 2 + PINS_AHEAD : 0;
        const farthest = Math.max(
            ...lines.filter((line) => line.seenAt < bottom).map(farOf),
            ...pins.map((pin) => pin.x + 40 + until),
        );
        lines.forEach((line, r) => {
            const { source, goesOn } = line;
            if (!line.awake || goesOn) {
                const far = line.seenAt < bottom ? farthest : farOf(line);
                line.haulIn(far, ENTER_WAIT, line.sheets[0].note ? 1 : -1);
                if (!r) {
                    line.leaving = pins;
                    line.leavingFrom = line.rope.u;
                }
                for (let t = 0; goesOn && t < source.time; t += STEP) line.move(STEP);
                if (goesOn) line.until = line.hauledAt;
                return;
            }
            if (second && r) {
                line.rest();
                line.sheets.forEach((sheet, i) => { sheet.rollV = i % 2 ? -0.9 : 0.8; });
                return;
            }
            // What stays on its line starts where it is.
            const goals = line.sheets.map((sheet) => sheet.goal);
            const stays = line.sheets.map((sheet) => keep && was[r] && at.get(sheet.id)?.line === was[r]);
            line.sheets.forEach((sheet, i) => {
                if (stays[i]) sheet.goal = at.get(sheet.id).seen.x;
            });
            line.rest();
            line.sheets.forEach((sheet, i) => {
                sheet.goal = goals[i];
                sheet.wait = MOVE_WAIT;
                const old = keep && at.get(sheet.id)?.sheet;
                if (!old) return;
                ['roll', 'rollV', 'yaw', 'yawV', 'pitch', 'pitchV', 'wavePhase', 'loose', 'grip', 'front'].forEach((key) => {
                    sheet[key] = old[key];
                });
                ['curl', 'curlV', 'lag', 'lagV', 'twist', 'twistV', 'wave'].forEach((key) => {
                    sheet[key] = (old[key] * unit) / old.unit;
                });
            });
            if (source?.until) line.until = source.until - source.time;
        });

        // The page may have become shorter while someone was further down.
        const jump = scrolled - window.scrollY;
        const lifted = (ropeAt) => (x) => {
            const rope = ropeAt(x);
            return { y: rope.y - jump, slope: rope.slope };
        };
        const leaving = was.slice(lines.length).map((line) => ({ before: lifted(ropes.get(line)) }));
        // What falls goes on falling.
        const goOn = () => was.forEach((line) => line.sheets.forEach((sheet) => {
            if (!sheet.falling) return;
            sheet.y -= jump;
            lines[0].sheets.push(sheet);
        }));
        // The timer goes from where it was to where it is now.
        const moveTimer = () => {
            if (!timerWas?.width) return;
            const is = timer.getBoundingClientRect();
            const [x, y] = [
                timerWas.left + timerWas.width / 2 - is.left - is.width / 2,
                timerWas.top + timerWas.height / 2 - is.top - is.height / 2,
            ];
            const grow = timerWas.width / is.width;
            if (Math.hypot(x, y) < 0.5 && Math.abs(timerWas.width - is.width) < 0.5) return;
            // Around the middle of the timer, so that its cable and its top go along.
            const on = timer.parentElement.getBoundingClientRect();
            const middle = `${is.left + is.width / 2 - on.left}px ${is.top + is.height / 2 - on.top}px`;
            stage.querySelectorAll('.timer-stand').forEach((stand) => {
                stand.style.transformOrigin = middle;
                stand.animate?.([
                    { transform: `translate(${x}px, ${y}px) scale(${grow})` },
                    { transform: 'none' },
                ], {
                    delay: MOVE_WAIT * 1000,
                    duration: MOVE_LASTS * 1000,
                    easing: 'cubic-bezier(0.45, 0, 0.55, 1)',
                    fill: 'backwards',
                });
            });
        };
        if (!keep) {
            change = null;
            if (enter && was.length) {
                // The bare rope moves to its new height, with whatever comes in on it.
                lines.forEach((line, r) => {
                    const ropeAt = lifted(ropes.get(was[Math.min(r, was.length - 1)]));
                    line.before = ropeAt;
                    line.sheets.forEach((sheet) => {
                        sheet.from = { ropeAt, x: 0, y: 0, grow: 1 };
                    });
                });
                change = { since: now - MOVE_WAIT, leaving };
                goOn();
            }
            moveTimer();
            if (!enter) show();
            return;
        }
        // The second line comes up from below the window, where the timer went.
        const comeIn = (line) => {
            line.before = () => ({ y: room.height + 30, slope: 0 });
            line.sheets.forEach((sheet) => { sheet.from = { ropeAt: line.before, x: 0, y: 0, grow: 1 }; });
        };
        lines.forEach((line, r) => {
            if (second && r) {
                comeIn(line);
                return;
            }
            if (was[r]) line.before = lifted(ropes.get(was[r]));
            line.sheets.forEach((sheet) => {
                const old = at.get(sheet.id);
                if (!old || !line.awake) return;
                const { seen } = old;
                const ropeAt = lifted(ropes.get(old.line));
                const free = old.line !== was[r] || Boolean(line.goesOn);
                Object.assign(sheet, {
                    free,
                    from: {
                        ropeAt,
                        x: free ? seen.x - sheet.x : 0,
                        y: seen.y - jump - ropeAt(seen.x).y,
                        grow: seen.width / sheet.width,
                    },
                });
            });
        });
        change = {
            since: change ? Math.max(change.since, now - MOVE_WAIT) : now,
            lasts: second ? COMES_LASTS : MOVE_LASTS,
            leaving,
        };
        goOn();
        moveTimer();
        show();
    };

    // ---- pulling the lines along ----

    // way: 1 the next ones, -1 those before.
    const turn = (way) => {
        if (pages < 2 || afterwards || !lines.length || lines.some((line) => line.time < line.hauledAt - 0.35)) return;
        page = (((page + way) % pages) + pages) % pages;
        aim -= way * room.width;
        if (still) build(false);
        else lines.forEach((line) => line.turnTo(aim, clamp(0.8 + (0.32 * room.width) / (390 * line.unit), ...TURN_LASTS) + 0.35 * (Math.abs(way) - 1)));
        setNear(null);
        wake();
    };

    // The label of the one under the mouse, or that was tapped, shows its ×. On a phone the
    // label itself is only there then.
    let near = null;
    function setNear(id) {
        if (near === id) return;
        near = id;
        [...list.children].forEach((el) => el.toggleAttribute('data-near', el.dataset.good === id));
    }

    // ---- the pictures ----

    const isSeen = (sheet) => sheet.x > -sheet.width * 0.4 && sheet.x < room.width + sheet.width * 0.4;

    const fetchPicture = (good) => {
        if (good.paint && !images.has(good.id)) {
            // It is drawn here (contactSheet.js).
            const own = {};
            images.set(good.id, own);
            good.paint().then((canvas_) => {
                if (ended || images.get(good.id) !== own) return;
                own.canvas = canvas_;
                paint.setPicture(good.id, canvas_);
                wake();
            }, () => { own.failed = true; });
            return;
        }
        if (!good.src || images.has(good.id)) return;
        const image = new Image();
        images.set(good.id, image);
        image.decoding = 'async';
        const ready = () => {
            if (ended || images.get(good.id) !== image) return;
            paint.setPicture(good.id, image);
            wake();
        };
        image.onload = () => (image.decode ? image.decode().then(ready, ready) : ready());
        image.onerror = () => {
            // Once more a little later: a lost connection often comes back. If not, the
            // paper stays blank, but it still gets its label.
            image.failed = Boolean(image.again);
            image.again = true;
            if (image.failed) wake();
            else if (!ended) window.setTimeout(() => { image.src = good.src; }, 1500);
        };
        image.src = good.src;
    };

    const develop = (dt) => {
        let busy = false;
        lines.filter((line) => line.awake).forEach((line) => line.sheets.forEach((sheet) => {
            if (sheet.shown >= 1 || sheet.falling) return;
            const ready = paint.hasPicture(sheet.id) || images.get(sheet.id)?.failed;
            const good = goods.find(({ id }) => id === sheet.id);
            if (!ready && good && sheet.x > -room.width && sheet.x < 2 * room.width) fetchPicture(good);
            if (!isSeen(sheet)) return;
            const turn = line.until ? line.until + DEVELOP_WAIT + Math.min(sheet.order, 5) * DEVELOP_NEXT : 0;
            if (line.time < turn && !light.on) {
                busy = true;
                return;
            }
            if (!ready || line.time < line.until) return;
            busy = true;
            sheet.shown = Math.min(1, sheet.shown + dt / (still || light.on ? 0.9 : DEVELOP_LASTS));
            shown.set(sheet.id, sheet.shown);
        }));
        return busy;
    };

    // ---- the light ----

    const shine = () => {
        if (!light.on || light.color >= 1) return false;
        const t = now - light.since;
        light.value = still ? clamp(t / 0.6, 0, 1) : flicker(t);
        light.color = still ? light.value : smooth(0.3, 1.5, t);
        covers.forEach((el) => {
            el.style.opacity = 1 - light.value;
        });
        return true;
    };

    const lightUp = (empty) => {
        if (light.on) return;
        Object.assign(light, { on: true, empty, since: now });
        wake();
    };
    // Something new has to develop under the red light.
    const lightDown = () => {
        Object.assign(light, { on: false, empty: false, value: 0, color: 0 });
        covers.forEach((el) => {
            el.style.opacity = '';
        });
    };

    // ---- labels ----

    // Where a label sticks: the directions of its lines, down along it and out of it, and its
    // place. seen: the same sheet as it is seen while it moves to another place.
    const tapeOn = (sheet, seen) => {
        const turn = turnOf(seen);
        const u = sheet.corner ? 1 - CORNER / seen.width : 0.5;
        const v = (sheet.corner && CORNER / seen.height) || (sheet.note ? 0.5 : 1);
        const E = 0.05;
        const across = (bendAt(sheet, u + E, v) - bendAt(sheet, u - E, v)) / (2 * E * seen.width);
        const down = (bendAt(sheet, u, v) - bendAt(sheet, u, v - E)) / (E * seen.height);
        const put = (x, y, z) => [
            turn[0] * x + turn[3] * y + turn[6] * z,
            turn[1] * x + turn[4] * y + turn[7] * z,
            turn[2] * x + turn[5] * y + turn[8] * z,
        ];
        const unitLong = (a) => {
            const long = Math.hypot(...a);
            return a.map((part) => part / long);
        };
        const a = unitLong(put(1, 0, across));
        const b = unitLong(put(0, 1, down));
        const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const p = put((u - 0.5) * seen.width - seen.clip, seen.hold + v * seen.height, bendAt(sheet, u, v) + 1);
        return [a, b, c, [p[0] + seen.x, p[1] + seen.y, p[2]]];
    };

    const hang = (label, sheet, [a, b, c, p]) => {
        if (label.style.visibility !== 'visible') label.style.visibility = 'visible';
        // Seen by the same eye as the canvas. (Not by a perspective on their list, or the
        // canvas could not be between two of them.)
        const matrix = [[...a, 0], [...b, 0], [...c, 0], [...p, 1]].flatMap(([x, y, z, w]) => {
            const less = -z / EYE;
            return [x + room.eyeX * less, y + room.eyeY * less, z, w + less];
        }).map((part) => part.toFixed(7)).join(',');
        label.style.transform = `matrix3d(${matrix}) translate(-50%, ${sheet.labelShift}) rotate(${sheet.tilt.toFixed(2)}deg)`;
        // The tape gets as much light as the paper it sticks to.
        const shade = shadeOf(c);
        if (Math.abs(shade - (sheet.labelShade ?? 1)) > 0.004) {
            sheet.labelShade = shade;
            label.style.filter = `brightness(${shade.toFixed(3)})`;
        }
    };

    // The outline of a label on the screen, half a pixel inside of its edges.
    const outlineOf = ({ tilt, labelShift }, [a, b, , p], [width, height]) => {
        const turn = (tilt * Math.PI) / 180;
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        return LABEL_EDGE.map(([right, down, torn]) => {
            const x = right ? width - 0.5 - 4 * torn : 0.5 + 4 * torn;
            const y = clamp(down * height, 0.5, height - 0.5);
            const across = x * cos - y * sin - width / 2;
            const along = x * sin + y * cos + parseFloat(labelShift);
            const near = 1 - (p[2] + a[2] * across + b[2] * along) / EYE;
            return [
                room.eyeX + (p[0] + a[0] * across + b[0] * along - room.eyeX) / near,
                room.eyeY + (p[1] + a[1] * across + b[1] * along - room.eyeY) / near,
            ];
        });
    };

    function show() {
        const left = leftNow();
        const seen = left ? lines.map((line) => ({
            sheets: line.sheets.map((sheet) => seenSheet(sheet, left)),
            ropeAt: seenRope(line, left),
            wayAt: line.wayAt,
            loose: line.loose,
            thick: line.thick,
            unit: line.unit,
            pinSize: line.pinSize,
        })) : lines;
        // clothespins whose print is gone
        lines.forEach((line, r) => {
            const old = (line.leaving || []).map((pin) => {
                const x = pin.x + line.rope.u - line.leavingFrom;
                return { ...pin, at: { x, y: mix(line.ropeAt(x).y, pin.before(x).y, left) } };
            }).filter(({ at }) => at.x > -40);
            seen[r].bare = line.loose ? line.loose.pins : [...line.pins, ...old];
            seen[r].pinAt = line.loose ? line.loose.pinAt : (pin) => pin.at || { x: pin.x + line.rope.u, y: seen[r].ropeAt(pin.x + line.rope.u).y };
        });
        const last = lines[lines.length - 1];
        const leaving = left ? change.leaving.map(({ before }) => ({
            ...seen[seen.length - 1],
            sheets: [],
            bare: [],
            ropeAt: seenRope({ ropeAt: last.ropeAt, before }, left),
        })) : [];
        // The one in somebody's hand is in front of all the others and their labels: then the
        // canvas is above the labels, with a hole for each, and only this one's label is on top.
        const front = inFront(lines);
        const [top] = front[front.length - 1] || [];
        const sizes = new Map();
        const falling = lines.some((line) => line.sheets.some((sheet) => sheet.falling || sheet.took));
        stage.toggleAttribute('data-falling', falling);
        if (top || falling) {
            lines.forEach((line) => line.sheets.forEach(({ label }) => {
                if (label) sizes.set(label, [label.offsetWidth, label.offsetHeight]);
            }));
        }
        stage.toggleAttribute('data-held', Boolean(top));
        lines.forEach((line, r) => line.sheets.forEach((sheet, i) => {
            const [one, { label }] = [seen[r].sheets[i], sheet];
            one.hole = null;
            if (!label) return;
            const tape = tapeOn(sheet, one);
            hang(label, sheet, tape);
            if (sheet.falling) return;
            if ((top || falling) && sheet !== top && !sheet.corner) one.hole = outlineOf(sheet, tape, sizes.get(label));
            const layer = sheet === top ? '3' : (sheet.front ? '1' : '');
            if (label.style.zIndex !== layer) label.style.zIndex = layer;
        }));
        paint.draw([...leaving, ...seen], { light: light.value, color: light.color });
    }

    // ---- what is taken off ----

    // From where it is seen right now.
    const fall = (line, sheet) => {
        Object.assign(sheet, seenSheet(sheet, leftNow()), { from: null, free: false, carried: 0, front: 0 });
        // To either side, but not out of the picture.
        const off = (sheet.x - room.width / 2) / room.width;
        const way = Math.abs(off) > 0.24 ? -Math.sign(off) : Math.sign(Math.random() - 0.5);
        if (!mix_.length) mix_ = [...FALL_MIX];
        const [style] = mix_.splice(Math.floor(Math.random() * mix_.length), 1);
        line.drop(sheet, style, way);
    };

    const isTimerSeen = () => {
        const { top, height } = stage.querySelector('.timer').getBoundingClientRect();
        return top + height * 0.6 < window.innerHeight && top + height > 0;
    };

    const forget = (line, sheet) => {
        sheet.label?.remove();
        paint.forget(sheet.id);
        line.sheets.splice(line.sheets.indexOf(sheet), 1);
    };

    // Returns how far it is: 2 everything is gone, 1 the last ones are at the floor.
    const goOnFalling = () => {
        falls = falls.filter(({ line, sheet, at }) => {
            if (now < at) return true;
            fall(line, sheet);
            return false;
        });
        const bottom = window.innerHeight - stage.getBoundingClientRect().top;
        const zipping = untied.some(({ loose: rope }) => !rope.done && rope.isSeen(room.width, bottom));
        const falling = lines.flatMap((line) => line.sheets.filter((sheet) => sheet.falling).map((sheet) => [line, sheet]));
        if (!falling.length) return falls.length || zipping ? 0 : 2;
        // Gone is what is below everything that can be seen, also on a taller page.
        const low = Math.min(room.height, bottom);
        const down = falling.every(([, sheet]) => sheet.falling.y > low * FLOOR);
        falling.forEach(([line, sheet]) => {
            const long = Math.hypot(sheet.width, sheet.height) / 2 + (sheet.took || 0);
            if (sheet.falling.y > low + long * 0.6 || sheet.falling.lasts > 12) forget(line, sheet);
        });
        return down && !falls.length ? 1 : 0;
    };

    // ---- the clock ----

    let request = 0;
    let last = 0;
    let calm = 0;
    // when the last one of the things that come afterwards began
    let went = 0;

    const frame = (at) => {
        request = 0;
        const dt = clamp((at - last) / 1000, 0.001, 0.05);
        last = at;
        now += dt;
        const steps = still ? 0 : Math.max(1, Math.round(dt / STEP));
        wakeSeen();
        carry();
        lines.filter((line) => line.awake).forEach((line) => {
            for (let i = 0; i < steps; i += 1) line.move(dt / steps);
            line.sheets.forEach((sheet) => {
                if (!sheet.held && !sheet.loose) sheet.front = 0;
            });
        });
        const [next] = afterwards || [];
        const down = goOnFalling();
        if (next && (down === 2 || (down && next.atFloor))) {
            next.at = next.at || Math.max(now, (next.since ? went : now) + next.wait);
            if (now >= next.at) {
                afterwards = afterwards.length > 1 ? afterwards.slice(1) : null;
                went = now;
                next.go();
            }
        }
        const developing = develop(dt);
        const shining = shine();
        show();
        const lively = !still && lines.some((line) => line.awake && line.liveliness > 2.5);
        calm = lively || developing || shining || change || afterwards ? 0 : calm + 1;
        if (calm < 12) request = requestAnimationFrame(frame);
    };

    function wake() {
        calm = 0;
        if (request || ended || !started) return;
        last = performance.now() - 1000 / 60;
        request = requestAnimationFrame(frame);
    }

    // ---- mouse and finger ----

    // Somebody takes a print by hand. Only that one moves, in front of the others, and when
    // it is let go it swings back to its place.
    const drag = { id: null, line: null, sheet: null, x: 0, y: 0, across: 0, down: 0, moved: false };
    let grabs = 0;
    const mouse = { x: 0, y: 0, at: 0 };
    const spotOf = (event) => {
        const box = stage.getBoundingClientRect();
        return [event.clientX - box.left, event.clientY - box.top];
    };
    // A finger on a phone, or anywhere where there are more pages: it pulls the lines along.
    const swipe = { id: null };
    const swipes = (event) => pages > 1 && (event.pointerType === 'touch' || room.phone);

    const isControl = (target) => target.closest('a, button, input, .timer, .header-container');

    // How far a point is from a sheet's clip, across the paper and down along it.
    const fromClip = (sheet, x, y) => {
        const roll = sheet.roll + sheet.askew;
        const [dx, dy] = [x - sheet.x, y - sheet.y];
        return [dx * Math.cos(roll) - dy * Math.sin(roll), dx * Math.sin(roll) + dy * Math.cos(roll)];
    };
    // Where that is on the paper: across -1 … 1, down 0 … 1.
    const onPaper = (sheet, across, down) => [
        (2 * (across + sheet.clip)) / sheet.width,
        (down - sheet.hold) / sheet.height,
    ];

    // The print at a point: its paper, its clothespin or its label. Those in front first.
    const printAt = (target, x, y) => {
        const name = target.closest('[data-good]')?.dataset.good;
        const all = lines.flatMap((line) => line.sheets.filter((sheet) => !sheet.falling).map((sheet) => {
            const [across, down] = fromClip(sheet, x, y);
            const [u, v] = onPaper(sheet, across, down);
            const pin = Math.abs(across) < 10 * line.pinSize && down > -20 * line.pinSize && v < 0;
            return [{ line, sheet, across, down }, pin || (Math.abs(u) <= 1 && v >= 0 && v <= 1)];
        })).sort(([a], [b]) => b.sheet.front - a.sheet.front);
        const [print] = all.find(([{ sheet }, hit]) => hit && sheet.front)
            || all.find(([{ sheet }]) => sheet.id === name)
            || all.find(([, hit]) => hit)
            || [];
        return print;
    };

    const onDown = (event) => {
        if (event.button || drag.id !== null || !lines.length || still || isControl(event.target)) return;
        const [x, y] = spotOf(event);
        const print = printAt(event.target, x, y);
        if (swipes(event)) {
            Object.assign(swipe, { id: event.pointerId, x, y, print, moved: '', far: 0, speed: 0, at: event.timeStamp });
            return;
        }
        if (print) Object.assign(drag, print, { id: event.pointerId, x, y, moved: false });
    };

    // While things move to other places a print is seen somewhere else than where it is.
    const holdAt = (x, y) => {
        const { line, sheet } = drag;
        const seen = seenSheet(sheet, leftNow());
        line.pull(sheet, x - seen.x + sheet.x, y - seen.y + sheet.y);
    };

    const onMove = (event) => {
        const [x, y] = spotOf(event);
        if (event.pointerId === swipe.id) {
            const [dx, dy] = [x - swipe.x, y - swipe.y];
            if (!swipe.moved) {
                if (Math.hypot(dx, dy) < 7) return;
                swipe.moved = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
                stage.setPointerCapture?.(event.pointerId);
            }
            const far = swipe.moved === 'x' ? dx : 1.4 * dy;
            const past = Math.max(1, event.timeStamp - swipe.at);
            swipe.speed += ((far - swipe.far) / past - swipe.speed) * Math.min(1, past / 45);
            Object.assign(swipe, { far, at: event.timeStamp });
            const [most] = [room.width * 0.98];
            lines.forEach((line) => line.followTo(aim + clamp(far, -most, most)));
            wake();
            return;
        }
        if (event.pointerId === drag.id) {
            if (!drag.moved) {
                // A finger that goes up or down moves the page.
                const way = event.pointerType === 'mouse' ? Math.hypot(x - drag.x, y - drag.y) : Math.abs(x - drag.x);
                if (way < (event.pointerType === 'mouse' ? 3 : 6)) return;
                drag.moved = true;
                grabs += 1;
                drag.sheet.front = grabs;
                drag.line.grab(drag.sheet, drag.across, drag.down);
                stage.setPointerCapture?.(event.pointerId);
            }
            holdAt(x, y);
            wake();
            return;
        }
        if (event.pointerType !== 'mouse') return;
        // Where its label is, the print under the mouse isn't blown about, or nobody would hit the ×.
        let aimed = null;
        if (!room?.phone && lines.length) {
            const print = printAt(event.target, x, y);
            setNear(print?.sheet.id || null);
            if (print && (event.target.closest('[data-good]') || onPaper(print.sheet, print.across, print.down)[1] > 0.55)) aimed = print.sheet;
            lines.forEach((line) => line.sheets.forEach((sheet) => {
                sheet.quiet = sheet === aimed;
            }));
        }
        if (still) return;
        const past = event.timeStamp - mouse.at;
        const [dx, dy] = [x - mouse.x, y - mouse.y];
        Object.assign(mouse, { x, y, at: event.timeStamp });
        if (past <= 0 || past > 90) return;
        const speed = Math.hypot(dx, dy) / past;
        const strong = clamp((speed - 0.25) / 1.4, 0, 1.2);
        if (!strong) return;
        lines.forEach((line) => line.sheets.forEach((sheet) => {
            if (sheet.falling || sheet === aimed) return;
            const [across, down] = onPaper(sheet, ...fromClip(sheet, x, y));
            const away = Math.hypot(
                Math.max(0, Math.abs(across) - 1) * sheet.width * 0.5,
                Math.max(0, -down, down - 1) * sheet.height,
            ) / (46 * line.unit + 12);
            if (away > 2) return;
            line.blow(sheet, clamp(across, -1, 1), (dx + Math.sign(dx) * Math.abs(dy) * 0.4) * strong * Math.exp(-away * away));
            wake();
        }));
    };

    // The contact sheet: large, from where it hangs.
    const open = (id) => {
        const sheet = lines.flatMap((line) => line.sheets).find((one) => one.id === id);
        if (!sheet) return;
        const seen = seenSheet(sheet, leftNow());
        const box = stage.getBoundingClientRect();
        onOpen(id, {
            x: box.left + seen.x,
            y: box.top + seen.y + sheet.hold + sheet.height / 2,
            width: sheet.width,
            tilt: (-(sheet.roll + sheet.askew) * 180) / Math.PI,
        });
    };

    const tapped = ({ line, sheet, across: a, down: d }) => {
        if (goods.find(({ id }) => id === sheet.id)?.paint) {
            open(sheet.id);
            return;
        }
        const [across, down] = onPaper(sheet, a, d);
        line.poke(sheet, clamp(across, -1, 1), clamp(down, 0, 1));
    };

    const onUp = (event) => {
        if (event.pointerId === swipe.id) {
            swipe.id = null;
            const { far, speed, moved, print, at } = swipe;
            const fast = event.timeStamp - at < 90 ? speed : 0;
            if (!moved) {
                if (event.type !== 'pointercancel' && print) tapped(print);
                else setNear(null);
            } else if (Math.abs(far) > (moved === 'x' ? 0.24 * room.width : 70) || (Math.abs(fast) > 0.3 && fast * far > 0)) turn(-Math.sign(far));
            else lines.forEach((line) => line.turnTo(aim, 0.6));
            wake();
            return;
        }
        if (event.pointerId !== drag.id) {
            if (room?.phone && !isControl(event.target)) setNear(null);
            return;
        }
        const { line, sheet, moved } = drag;
        drag.id = null;
        if (moved) line.letGo(sheet);
        else if (event.type !== 'pointercancel') {
            tapped(drag);
        }
        wake();
    };

    // The browser moves the page to whatever the keyboard gets to. Sideways it must not.
    const onFocus = (event) => {
        stage.scrollLeft = 0;
        const id = event.target.closest('[data-good]')?.dataset.good;
        const sheet = lines.flatMap((line) => line.sheets).find((one) => one.id === id);
        if (sheet && sheet.page !== page) turn(sheet.page - page);
    };

    // A mouse wheel or two fingers: one page for each push, however long it goes on.
    const wheel = { at: 0, since: 0, sum: 0, done: false };
    const onWheel = (event) => {
        if (pages < 2 || event.ctrlKey) return;
        const { deltaX: x, deltaY: y } = event;
        const sideways = Math.abs(x) > Math.abs(y);
        // Where the page itself can be scrolled, up and down belongs to it.
        if (!sideways && room.height > room.screen + 2) return;
        event.preventDefault();
        const t = event.timeStamp;
        if (t - wheel.at > 160 || t - wheel.since > 1100) Object.assign(wheel, { since: t, sum: 0, done: false });
        wheel.at = t;
        wheel.sum += sideways ? x : y;
        if (wheel.done || Math.abs(wheel.sum) < 24) return;
        wheel.done = true;
        turn(Math.sign(wheel.sum));
    };

    const onKey = ({ key, target, altKey, metaKey, ctrlKey }) => {
        if (altKey || metaKey || ctrlKey || (target.closest?.('input') && target.value)) return;
        if (key === 'ArrowRight') turn(1);
        if (key === 'ArrowLeft') turn(-1);
    };

    const onLeave = () => {
        if (!room?.phone) setNear(null);
    };

    const onScroll = () => {
        if (lines.some((line) => !line.awake)) wake();
    };

    const onVisible = () => {
        if (document.hidden) return;
        if (paint.isLost()) renew();
        wake();
    };

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('focusin', onFocus);
    stage.addEventListener('pointerleave', onLeave);
    stage.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisible);

    let resized = 0;
    const onResize = () => {
        resized = 0;
        if (!started || ended) return;
        const same = stage.clientWidth === room.width;
        if (same && pane.clientHeight === room.screen) return;
        // On some phones the keyboard makes the window lower. That is not another room.
        if (same && document.activeElement?.matches('.timer input')) return;
        // In the middle of clearing the cart: then everything is as it is afterwards, only the
        // light still has to come on.
        if (afterwards) {
            if (afterwards[0].atFloor) {
                went = now;
                afterwards[0].go();
            }
            const left = afterwards.filter((one) => one.isLight);
            afterwards = left.length ? left : null;
        }
        build(false);
        wake();
    };
    // In the next frame, because this changes the size of what is being watched.
    const resizes = new ResizeObserver(() => {
        resized = resized || requestAnimationFrame(onResize);
    });
    resizes.observe(stage);
    resizes.observe(pane);

    return {
        // What hangs on the line, the newest first.
        setGoods(next) {
            const before = goods;
            goods = next;
            if (ended) return;
            if (!started) {
                // More than one line needs the smaller timer, and that right away.
                stage.toggleAttribute('data-full', rowsOf(measure()).rows.length > 1);
                return;
            }
            const [had, has] = [before, next].map((all) => all.map(({ id }) => id));
            const added = has.filter((id) => !had.includes(id));
            const gone = had.filter((id) => !has.includes(id));
            const fresh = gone.length === had.length;
            // The same contact sheet with something else on it: drawn once more.
            const other = next.filter(({ id, key }) => key && before.some((one) => one.id === id && one.key !== key));
            other.forEach((good) => {
                images.delete(good.id);
                fetchPicture(good);
            });
            gone.forEach((id) => {
                images.delete(id);
                shown.delete(id);
            });
            if (!added.length && !gone.length) {
                if (other.length) {
                    build(false);
                    wake();
                }
                return;
            }
            if (light.empty && !goods[0].note) lightDown();
            // All at about the same time, in no order: neighbors not right after each other.
            const all = lines.flatMap((line) => line.sheets).filter((sheet) => !sheet.falling);
            const order = mixUp(all);
            const lasts = Math.min(LET_GO_MOST, LET_GO * all.length);
            const waitOf = (sheet) => (lasts * (order.indexOf(sheet) + 0.8 * Math.random())) / all.length;
            lines.forEach((line) => [...line.sheets].forEach((sheet) => {
                if (has.includes(sheet.id) || sheet.falling) return;
                sheet.label = null;
                if (!line.awake) forget(line, sheet);
                else if (fresh && order.length > 1 && !still) falls.push({ line, sheet, at: now + 0.06 + waitOf(sheet) });
                else fall(line, sheet);
            }));
            // Nothing is left of what was here: the new things come in once it is gone.
            // One that comes from another window of the site is simply there.
            const seen = isTimerSeen();
            const comeOn = () => {
                lightUp(true);
                onLight();
            };
            if (fresh && !still) {
                afterwards = goods[0].note ? [
                    { atFloor: true, wait: 0, go: () => onOff(seen) },
                    { since: true, isLight: true, wait: offLasts(seen), go: comeOn },
                    {
                        since: true,
                        wait: LIGHT_LASTS + (lines.length > 1 ? LINE_WAIT : 0),
                        // One line is enough for the paper: any other one leaves.
                        go: () => {
                            untied = lines.slice(0, -1);
                            untied.forEach((line) => line.letGoOfRope());
                        },
                    },
                    { wait: EMPTY_WAIT, go: () => build(true) },
                ] : [{ wait: 0.1, go: () => build(true) }];
            } else {
                build(false, !still);
                if (goods[0].note) {
                    onOff(seen);
                    comeOn();
                }
            }
            // At once, or the labels would be gone for a moment.
            show();
            wake();
        },

        // Called before a label is gone: the falling sheet takes a picture of it along.
        take(id) {
            const sheet = lines.flatMap((line) => line.sheets).find((one) => one.id === id);
            if (!sheet?.label || still) return;
            if (sheet.corner) {
                sheet.label = null;
                return;
            }
            const picture = drawLabel(sheet.label, 2 * Math.min(window.devicePixelRatio || 1, 2));
            paint.setTape(id, picture.canvas, {
                left: (sheet.width - picture.width) / 2,
                top: sheet.height - sheet.stuck,
                width: picture.width,
                height: picture.height,
                tilt: (sheet.tilt * Math.PI) / 180,
            });
            sheet.took = picture.height;
            sheet.label = null;
        },

        open,

        turnOn() {
            lightUp(false);
            if (!room?.phone) return;
            window.setTimeout(() => {
                if (ended || !timerGone() || !room.phone) return;
                if (room.narrow) [first, page] = [page, 0];
                build(false, !still);
                show();
                wake();
            }, still ? 0 : LEAVES_MS);
        },

        // The next ones (1) or those before (-1).
        turn,

        async start() {
            // The labels' width depends on the site's own type.
            const fonts = document.fonts?.load?.("16px 'Special Elite'") || Promise.resolve();
            await Promise.race([fonts.catch(() => {}), new Promise((go) => { window.setTimeout(go, 700); })]);
            if (ended) return;
            started = true;
            goods.slice(-12).reverse().forEach(fetchPicture);
            build(!still);
            wake();
        },

        destroy() {
            ended = true;
            cancelAnimationFrame(request);
            cancelAnimationFrame(resized);
            resizes.disconnect();
            document.removeEventListener('visibilitychange', onVisible);
            stage.removeEventListener('pointerdown', onDown);
            stage.removeEventListener('pointermove', onMove);
            stage.removeEventListener('pointerup', onUp);
            stage.removeEventListener('pointercancel', onUp);
            stage.removeEventListener('focusin', onFocus);
            stage.removeEventListener('pointerleave', onLeave);
            stage.removeEventListener('wheel', onWheel);
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', onScroll);
            images.forEach((image) => {
                image.onload = null;
                image.onerror = null;
            });
            paint.destroy();
            canvas.remove();
            loose.remove();
            pane.remove();
        },
    };
};
