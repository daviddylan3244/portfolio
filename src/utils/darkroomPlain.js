// The darkroom for a browser without WebGL 2, or with its graphics turned off: the
// same things in the same places, drawn flat. The paper can't bend here, but it hangs,
// swings and develops like the other one (darkroomPaint.js).
import { shadeOf, turnOf } from './darkroomLine';
import { drawPin, inFront, PIN, WALL, behindOf } from './darkroomPaint';

// One soft dark square, stretched to whatever throws the shadow. Its middle part is as
// big as the thing itself.
const SOFT = { size: 128, inner: 88 };
const drawSoft = () => {
    const canvas = document.createElement('canvas');
    canvas.width = SOFT.size;
    canvas.height = SOFT.size;
    const c = canvas.getContext('2d');
    const rim = (SOFT.size - SOFT.inner) / 2;
    c.shadowColor = '#000';
    c.shadowBlur = 15;
    c.shadowOffsetX = 400;
    c.fillRect(rim - 400, rim, SOFT.inner, SOFT.inner);
    return canvas;
};

export const createPlainPaint = (canvas) => {
    const c = canvas.getContext('2d');
    if (!c) return null;
    const pin = drawPin();
    const soft = drawSoft();
    const pictures = new Map();
    const tapes = new Map();
    const stage = { width: 1, height: 1, sharp: 1 };

    // From here on the paper lies straight, with its clip at 0, 0.
    const lie = (sheet, x = 0, y = 0) => {
        const turn = turnOf(sheet);
        c.setTransform(stage.sharp, 0, 0, stage.sharp, 0, 0);
        c.transform(turn[0], turn[1], turn[3], turn[4], sheet.x + x, sheet.y + y);
        return turn;
    };
    const shadow = (left, top, width, height, dark) => {
        const more = (SOFT.size / SOFT.inner - 1) / 2;
        c.globalAlpha = dark;
        c.drawImage(soft, left - more * width, top - more * height, width * (1 + 2 * more), height * (1 + 2 * more));
        c.globalAlpha = 1;
    };

    const drawShadow = (sheet) => {
        // What falls is further away from the wall.
        const far = WALL + (sheet.falling ? Math.max(0, sheet.z) : 0);
        lie(sheet, 0.1 * far, 0.36 * far);
        shadow(-sheet.width / 2 - sheet.clip, sheet.hold, sheet.width, sheet.height, 0.5);
    };

    const drawSheet = (sheet, big, light, pinned = true) => {
        behindOf(sheet).forEach((other) => drawSheet(other, big, light, false));
        const turn = lie(sheet);
        const [left, top] = [-sheet.width / 2 - sheet.clip, sheet.hold];
        const back = turn[8] < 0;
        c.fillStyle = back ? '#ede9e2' : '#fffdf8';
        c.fillRect(left, top, sheet.width, sheet.height);
        const picture = pictures.get(sheet.id);
        if (picture && sheet.shown && !back) {
            const [l, t, r, b] = sheet.white;
            c.globalAlpha = sheet.shown * sheet.shown * (3 - 2 * sheet.shown);
            c.drawImage(picture, left + l, top + t, sheet.width - l - r, sheet.height - t - b);
            c.globalAlpha = 1;
        }
        const facing = back ? turn.slice(6).map((part) => -part) : turn.slice(6);
        const dark = 1 - Math.min(1, shadeOf(facing) * (0.86 + 0.14 * light));
        c.fillStyle = `rgba(0, 0, 0, ${dark.toFixed(3)})`;
        c.fillRect(left, top, sheet.width, sheet.height);

        // The label of a sheet that falls, or is about to.
        const tape = tapes.get(sheet.id);
        if (tape) {
            c.translate(left + tape.left, top + tape.top);
            c.rotate(tape.tilt);
            c.drawImage(tape.canvas, 0, 0, tape.width, tape.height);
            if (back) {
                c.fillStyle = '#d3c6a9';
                c.fillRect(0, 0, tape.width, tape.height);
            }
        }
        if (sheet.falling || !pinned) return;
        lie({ ...sheet, askew: sheet.askew + sheet.pinLean, yaw: sheet.yaw * 0.6 });
        shadow(-4 * big, 10 * big, 11 * big, 27 * big, 0.35);
        if (sheet.pinFlip) c.scale(-1, 1);
        c.drawImage(pin, (-PIN.width / 2) * big, PIN.top * big, PIN.width * big, PIN.height * big);
    };

    const drawEmptyPins = (line) => line.bare.forEach((one) => {
        const { x, y, lean = one.lean } = line.pinAt(one);
        const big = line.pinSize;
        const put = (right, down) => {
            c.setTransform(stage.sharp, 0, 0, stage.sharp, 0, 0);
            c.translate(x + right, y + down);
            c.rotate(-lean);
        };
        put(0.1 * WALL, 0.36 * WALL);
        shadow(-5 * big, -16 * big, 10 * big, 48 * big, 0.42);
        put(0, 0);
        if (one.flip) c.scale(-1, 1);
        c.drawImage(pin, (-PIN.width / 2) * big, PIN.top * big, PIN.width * big, PIN.height * big);
    });

    const drawRope = (line) => {
        const { thick, loose } = line;
        c.setTransform(stage.sharp, 0, 0, stage.sharp, 0, 0);
        const path = new Path2D();
        if (loose) loose.x.forEach((x, i) => path.lineTo(x, loose.y[i]));
        else for (let x = -10; x < stage.width + 10; x += 6) path.lineTo(x, line.ropeAt(x).y);
        c.save();
        c.translate(0.1 * WALL, 0.36 * WALL);
        [[8, 0.1], [4, 0.13], [1, 0.16]].forEach(([wider, dark]) => {
            c.lineWidth = thick + wider;
            c.strokeStyle = `rgba(0, 0, 0, ${dark})`;
            c.stroke(path);
        });
        c.restore();
        c.lineWidth = thick;
        c.strokeStyle = '#c9bb99';
        c.stroke(path);
        c.setLineDash([thick * 0.5, thick * 1.05]);
        c.lineDashOffset = -line.wayAt(0);
        c.strokeStyle = 'rgba(74, 58, 34, 0.42)';
        c.stroke(path);
        c.setLineDash([]);
    };

    // The label under the canvas is seen through it here.
    const cut = ({ hole }) => {
        if (!hole) return;
        c.setTransform(stage.sharp, 0, 0, stage.sharp, 0, 0);
        c.globalCompositeOperation = 'destination-out';
        c.fillStyle = '#000';
        c.beginPath();
        hole.forEach(([x, y]) => c.lineTo(x, y));
        c.fill();
        c.globalCompositeOperation = 'source-over';
    };

    return {
        resize({ width, height, sharp }) {
            // Without a graphics chip every pixel counts.
            Object.assign(stage, { width, height, sharp: Math.min(sharp, 1.5) });
            const [w, h] = [Math.round(width * stage.sharp), Math.round(height * stage.sharp)];
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
        },
        setPicture: (id, picture) => pictures.set(id, picture),
        hasPicture: (id) => pictures.has(id),
        setTape: (id, picture, where) => tapes.set(id, { canvas: picture, ...where }),
        forget(id) {
            pictures.delete(id);
            tapes.delete(id);
        },
        draw(lines, { light }) {
            c.setTransform(1, 0, 0, 1, 0, 0);
            c.clearRect(0, 0, canvas.width, canvas.height);
            const drawAll = (line, sheets, rope) => {
                sheets.forEach(drawShadow);
                if (rope) {
                    drawRope(line);
                    drawEmptyPins(line);
                }
                sheets.forEach((sheet) => drawSheet(sheet, line.pinSize, light));
            };
            lines.forEach((line) => drawAll(line, line.sheets.filter((sheet) => !sheet.falling && !sheet.front), true));
            lines.forEach((line) => line.sheets.forEach((sheet) => sheet.front || sheet.falling || cut(sheet)));
            lines.forEach((line) => drawAll(line, line.sheets.filter((sheet) => sheet.falling), false));
            const front = inFront(lines);
            front.forEach(([sheet, big]) => {
                drawShadow(sheet);
                drawSheet(sheet, big, light);
                cut(sheet);
            });
        },
        isLost: () => false,
        destroy() {
            pictures.clear();
            tapes.clear();
        },
    };
};
