// How the line in the darkroom moves: a rope that is drawn in in one go, and the sheets
// of paper clipped to it. Lengths are CSS pixels (y down, z towards the viewer), times
// are seconds. It knows nothing about the page or the drawing.
import { moveFall, startFall } from './paperFall';
import { createLoose } from './ropeFall';

const NODES = 97;
// For a sheet of 280 px, which stands for a print of 8 x 10 inches. Smaller sheets
// get less of it in pixels, so on a phone they swing just as calmly.
const GRAVITY = 9000;
export const FULL_SIZE = 280;

// The rope comes in in one go, everything on it at the same speed: a soft start, then
// evenly on, then slower and slower. START and STOP are parts of the whole time.
const START = 0.14;
const STOP = 0.5;

// Nothing gets wild: a print only swings so far (an angle), and it only tugs at the rope
// so hard (in parts of gravity).
const SWUNG = 0.28;
const TUGGED = 0.15;

// A hand pulls at a print like a spring: how strong it is, how much it calms down what it
// holds, and from how many px away it doesn't get much stronger any more.
const GRIP = 900;
const EASE = 36;
const REACH = 60;
// How far it can turn a print on its clip and lift it (angles), pull its clothespin along
// the rope and pull the rope itself down (px, for a sheet of 280 px): from the first number
// on it gets harder, further than the second it doesn't go.
const TURNS = [0.34, 0.62];
const LIFTS = [0.75, 1.05];
const SLIDES = [22, 50];
const DENTS = [6, 18];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// What is left of a pull on something that is already so far out.
const yielding = (pull, is, [from, to]) => {
    if (pull * is <= 0) return pull;
    const x = clamp((Math.abs(is) - from) / (to - from), 0, 1);
    return pull * (1 - x * x * (3 - 2 * x));
};

// The same numbers for the same seed, so a sheet always hangs the same way.
export const seeded = (seed) => {
    let state = (Math.imul(seed, 2654435761) ^ 0x9e3779b9) >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = Math.imul(state ^ (state >>> 15), state | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
};

// How far along it is after a part of the time. Both 0 to 1.
const along = (part) => {
    const x = clamp(part, 0, 1);
    // what a speed that rises (or falls) smoothly adds up to
    const sum = (s) => s * s * s - (s * s * s * s) / 2;
    const all = 1 - (START + STOP) / 2;
    if (x < START) return (START * sum(x / START)) / all;
    if (x <= 1 - STOP) return (x - START / 2) / all;
    const s = (x - 1 + STOP) / STOP;
    return (1 - STOP - START / 2 + STOP * (s - sum(s))) / all;
};

export const createSheet = ({ id, seed, width, height, unit, hold, side }) => {
    const random = seeded(seed);
    const some = (low, high) => low + (high - low) * random();
    // It is never clipped exactly in the middle, so it hangs a little askew.
    const askew = side * some(0.018, 0.042);
    const down = height / 2 + hold;
    const arm = Math.hypot(down, Math.tan(askew) * down);
    const spread = (width * width + height * height) / 12;
    return {
        id, width, height, hold, askew, unit, seed,
        clip: Math.tan(askew) * down,
        arm,
        inertia: spread + arm * arm,
        length: (spread + arm * arm) / arm,
        pitchInertia: (height * height) / 12 + down * down,
        pitchLength: ((height * height) / 12 + down * down) / down,
        // where it is on the rope, and where it should be
        place: 0, placeV: 0, goal: 0, wait: 0,
        x: 0, y: 0, vx: 0, ax: 0,
        // swinging along the rope, turning on its clip, swinging out of the rope's plane
        roll: 0, rollV: 0,
        yaw: 0, yawV: 0, yawRest: -side * some(0.035, 0.1),
        pitch: 0, pitchV: 0, pitchRest: some(-0.02, 0.03),
        // how the paper itself is bent, in px
        curl: 0, curlV: 0, curlRest: some(9, 16) * unit,
        lag: 0, lagV: 0, lagRest: some(-3, 7) * unit,
        twist: 0, twistV: 0, twistRest: some(-7, 7) * unit,
        cornerLeft: some(4, 20) * unit, cornerRight: some(4, 20) * unit,
        wave: 0, wavePhase: some(0, 6),
        pinLean: some(-0.07, 0.07), pinFlip: random() > 0.5,
        turn: some(0.7, 1.15) * (random() > 0.5 ? 1 : -1),
        sway: [some(0, 6), some(0, 6), some(0, 6), some(0, 6)],
        load: 0,
        falling: null,
        // In somebody's hand: where it is held, and where to. How far that has pulled its
        // clothespin along the rope. And 1 in the hand, then less and less until it hangs
        // like the others again.
        held: null, grip: 0, off: 0, offV: 0, loose: 0,
        // carried to another place by the scene: how that speeds it up, and that it
        // passes the others without touching them
        carried: 0, free: false, quiet: false,
    };
};

// It hangs still, as if it had been there for a while.
export const settle = (sheet) => {
    sheet.roll = 0;
    sheet.yaw = sheet.yawRest;
    sheet.pitch = sheet.pitchRest;
    sheet.curl = sheet.curlRest;
    sheet.lag = sheet.lagRest;
    sheet.twist = sheet.twistRest;
    sheet.wave = 0;
    sheet.off = 0;
    sheet.loose = 0;
    sheet.held = null;
    ['placeV', 'offV', 'vx', 'ax', 'rollV', 'yawV', 'pitchV', 'curlV', 'lagV', 'twistV'].forEach((key) => {
        sheet[key] = 0;
    });
};

// How far the paper stands out at u (0 left, 1 right) and v (0 top, 1 bottom).
// Keep in sync with bend() in darkroomPaint.js.
export const bendAt = (sheet, u, v) => {
    const across = 2 * u - 1;
    const left = Math.max(-across, 0);
    const right = Math.max(across, 0);
    const low = v * v * v * v;
    return sheet.curl * (across * across - 0.33) * (0.6 + 0.4 * v)
        + sheet.lag * v * v
        + sheet.twist * across * v
        + sheet.wave * (0.65 - 0.35 * across) * v * Math.sin(3.4 * across + 1.6 * v + sheet.wavePhase)
        + (sheet.cornerLeft * left * left * left + sheet.cornerRight * right * right * right) * low;
};

// How a sheet is turned, as the three columns of a matrix.
export const turnOf = (sheet) => {
    if (sheet.pose) return sheet.pose;
    const roll = sheet.roll + sheet.askew;
    const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
    const [cy, sy] = [Math.cos(sheet.yaw), Math.sin(sheet.yaw)];
    const [cp, sp] = [Math.cos(sheet.pitch), Math.sin(sheet.pitch)];
    return [
        cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, -sy * cp,
        cp * sr, cp * cr, sp,
        sy * cr - cy * sp * sr, -sy * sr - cy * sp * cr, cy * cp,
    ];
};

// How much light falls on something that faces this way: 1 from the front.
export const shadeOf = ([x, y, z]) => clamp(1 + ((Math.max(-0.3 * x - 0.5 * y + 0.81 * z, 0) / 0.81) - 1) * 1.65, 0.42, 1.16);

// from, to: where the rope goes over its pulleys, outside of the screen. eye: from where
// all of it is seen (x, y, and how far in front of the rope).
export const createLine = ({ from, to, y, endY, unit, sag, load, eye }) => {
    const gravity = GRAVITY * unit;
    const span = to - from;
    const step = span / (NODES - 1);
    const tight = (load * gravity * span) / (8 * sag);
    const ropeMass = 0.4 / (NODES - 1);
    // how far each point of the rope hangs below the straight line, and how it moves
    const h = new Float64Array(NODES);
    const hv = new Float64Array(NODES);
    const ha = new Float64Array(NODES);
    const mass = new Float64Array(NODES);
    const force = new Float64Array(NODES);
    const upper = new Float64Array(NODES);
    const solved = new Float64Array(NODES);

    const sheets = [];
    const pins = [];
    let time = 0;
    // how it comes in: from how far, on which side (-1 left, 1 right), since when
    let coming = null;
    const rope = { u: 0, v: 0, a: 0 };
    // Where it is pulled along to once it is there: from one place to the next, since when.
    let slide = { from: 0, to: 0, at: 0, lasts: 0 };
    const slid = () => (slide.lasts
        ? slide.from + (slide.to - slide.from) * along((time - slide.at) / slide.lasts)
        : slide.to);

    // How far it still has to come in.
    const toGo = () => {
        if (!coming) return 0;
        const { far, side, at, lasts } = coming;
        return side * far * (1 - along((time - at) / lasts));
    };

    const moveRopeAlong = (dt) => {
        const pace = 17;
        const most = 1.3 * gravity;
        rope.a = clamp(pace * pace * (toGo() + slid() - rope.u) - 2 * 0.66 * pace * rope.v, -most, most);
        rope.v += rope.a * dt;
        rope.u += rope.v * dt;
    };

    const straight = (x) => y + (endY - y) * ((x - from) / span);

    // Where a hand pulls at a sheet the rope gives way, but only up to the next ones on
    // both sides: those stay exactly where they are.
    let dents = [];
    const moveDents = (dt) => {
        dents = dents.filter((dent) => {
            const { sheet } = dent;
            if (!sheet.falling) {
                const next = (way, end) => {
                    let i = sheets.indexOf(sheet) + way;
                    while (sheets[i]?.falling) i += way;
                    return sheets[i] ? sheets[i].x : end;
                };
                // newest first, so the next one in the list hangs on the left
                Object.assign(dent, { x: sheet.x, left: next(1, from), right: next(-1, to) });
            }
            const pull = sheet.held ? yielding(0.5 * dent.pull, dent.deep / unit, DENTS) : 0;
            dent.speed += (pull - 900 * dent.deep - (sheet.held ? 40 : 18) * dent.speed) * dt;
            dent.deep += dent.speed * dt;
            return sheet.held || Math.abs(dent.deep) > 0.02 || Math.abs(dent.speed) > 0.5;
        });
    };

    // The height of the rope and its slope, smooth between its points.
    const ropeAt = (x) => {
        const at = clamp((x - from) / step, 0, NODES - 1.0001);
        const i = Math.floor(at);
        const t = at - i;
        const p1 = h[i];
        const p2 = h[i + 1];
        const m1 = (p2 - (i ? h[i - 1] : -p2)) / 2;
        const m2 = ((i + 2 < NODES ? h[i + 2] : -p1) - p1) / 2;
        const c = 3 * (p2 - p1) - 2 * m1 - m2;
        const d = 2 * (p1 - p2) + m1 + m2;
        const seen = {
            y: straight(x) + p1 + t * (m1 + t * (c + t * d)),
            slope: (endY - y) / span + (m1 + t * (2 * c + 3 * t * d)) / step,
            a: ha[i] + (ha[i + 1] - ha[i]) * t,
        };
        dents.forEach((dent) => {
            const side = x < dent.x ? dent.left : dent.right;
            const u = (x - dent.x) / (side - dent.x);
            if (!(u >= 0 && u < 1)) return;
            seen.y += dent.deep * (1 - u) * (1 - u) * (1 + u);
            if (u) seen.slope -= (dent.deep * (1 - u) * (1 + 3 * u)) / (side - dent.x);
        });
        return seen;
    };

    // One step of the whole rope at once (Newmark), which stays calm however tight
    // the rope is.
    const BETA = 0.3025;
    const GAMMA = 0.6;
    const moveRope = (dt) => {
        const pulled = clamp(1 + 0.2 * (rope.a / gravity), 0.8, 1.3);
        const stiff = (tight * pulled) / step;
        for (let i = 0; i < NODES; i += 1) {
            mass[i] = ropeMass;
            force[i] = ropeMass * gravity;
        }
        sheets.forEach((sheet) => {
            const at = (sheet.x - sheet.off - from) / step;
            if (sheet.falling || at <= 0 || at >= NODES - 1) return;
            const i = Math.floor(at);
            const t = at - i;
            mass[i] += 1.1 * (1 - t);
            mass[i + 1] += 1.1 * t;
            force[i] += (1.1 * gravity + sheet.load) * (1 - t);
            force[i + 1] += (1.1 * gravity + sheet.load) * t;
        });
        const drag = 10;
        // forward: what each point needs to be in balance, given its neighbor
        for (let i = 1; i < NODES - 1; i += 1) {
            h[i] += dt * hv[i] + dt * dt * (0.5 - BETA) * ha[i];
            hv[i] += dt * (1 - GAMMA) * ha[i];
        }
        const off = -BETA * dt * dt * stiff;
        for (let i = 1; i < NODES - 1; i += 1) {
            const self = mass[i] * (1 + GAMMA * dt * drag) + 2 * BETA * dt * dt * stiff;
            const rest = force[i] - mass[i] * drag * hv[i] - stiff * (2 * h[i] - h[i - 1] - h[i + 1]);
            const left = i > 1 ? off : 0;
            const pivot = self - left * (i > 1 ? upper[i - 1] : 0);
            upper[i] = off / pivot;
            solved[i] = (rest - left * (i > 1 ? solved[i - 1] : 0)) / pivot;
        }
        for (let i = NODES - 2; i > 0; i -= 1) {
            ha[i] = solved[i] - upper[i] * ha[i + 1];
        }
        for (let i = 1; i < NODES - 1; i += 1) {
            h[i] += dt * dt * BETA * ha[i];
            hv[i] += dt * GAMMA * ha[i];
        }
    };

    // What a hand does to the sheet it holds: the pull, and the way from the clip to where
    // it is held (across and down on the screen).
    const NO_HAND = { x: 0, y: 0, across: 0, down: 0 };
    const pullOn = (sheet, dt) => {
        const { held } = sheet;
        if (!held) return NO_HAND;
        // a little smoother than a mouse reports it
        const pace = 90;
        held.vx += (pace * pace * (held.toX - held.x) - 2 * pace * held.vx) * dt;
        held.vy += (pace * pace * (held.toY - held.y) - 2 * pace * held.vy) * dt;
        held.x += held.vx * dt;
        held.y += held.vy * dt;

        const roll = sheet.roll + sheet.askew;
        const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
        const long = held.down * Math.cos(sheet.pitch);
        const forward = held.down * Math.sin(sheet.pitch);
        const across = held.across * cos + long * sin;
        const down = long * cos - held.across * sin;
        // What comes towards the viewer is seen further away from the middle.
        const near = 1 - forward / eye.far;
        const x = GRIP * (eye.x + (held.x - eye.x) * near - sheet.x - across)
            + EASE * (held.vx - sheet.vx - down * sheet.rollV + forward * sin * sheet.pitchV);
        const y = GRIP * (eye.y + (held.y - eye.y) * near - sheet.y - down)
            + EASE * (held.vy - held.dent.speed + across * sheet.rollV + forward * cos * sheet.pitchV);
        const weaker = 1 / (1 + Math.hypot(x, y) / (GRIP * REACH * unit));
        held.dent.pull = y * weaker;
        return { x: x * weaker, y: y * weaker, across, down };
    };

    const moveSheet = (sheet, dt) => {
        if (sheet.wait > 0) sheet.wait -= dt;
        let slideA = 0;
        if (sheet.place !== sheet.goal && sheet.wait <= 0) {
            slideA = clamp(30 * clamp(sheet.goal - sheet.place, -150 * unit, 150 * unit) - 10 * sheet.placeV, -0.5 * gravity, 0.5 * gravity);
            sheet.placeV += slideA * dt;
            sheet.place += sheet.placeV * dt;
            if (Math.abs(sheet.goal - sheet.place) < 0.02 && Math.abs(sheet.placeV) < 0.5) {
                sheet.place = sheet.goal;
                sheet.placeV = 0;
            }
        }
        const { held } = sheet;
        const hand = pullOn(sheet, dt);
        if (held) sheet.loose = 1;
        else sheet.loose = sheet.loose < 0.01 ? 0 : sheet.loose * Math.exp(-dt / 0.5);
        const { loose } = sheet;
        if (loose) {
            const offA = yielding(0.5 * hand.x, sheet.off / unit, SLIDES) - 60 * sheet.off - 15 * sheet.offV;
            sheet.offV += offA * dt;
            sheet.off += sheet.offV * dt;
            slideA = clamp(slideA + offA, -0.6 * gravity, 0.6 * gravity);
        } else {
            sheet.off = 0;
            sheet.offV = 0;
        }
        sheet.x = sheet.place + rope.u + sheet.off;
        sheet.vx = sheet.placeV + rope.v + sheet.offV;
        sheet.ax = slideA + rope.a + sheet.carried;
        const rope_ = ropeAt(sheet.x);
        sheet.y = rope_.y;
        const lift = clamp(rope_.a, -0.3 * gravity, 0.3 * gravity);

        // Air: what counts is how fast the paper itself goes through it.
        const through = (sheet.vx + sheet.arm * sheet.rollV * Math.cos(sheet.roll)) / (850 * unit);
        const air = Math.min(through * through, 1);
        const wind = Math.sign(through) * air;
        const drift = (k, a1, a2, a3) => Math.sin(a1 * time + sheet.sway[k])
            + 0.6 * Math.sin(a2 * time + sheet.sway[(k + 1) % 4] * 1.7)
            + 0.4 * Math.sin(a3 * time + sheet.sway[(k + 2) % 4] * 2.3);

        // along the rope: a pendulum whose clip is being moved
        const sin = Math.sin(sheet.roll);
        const cos = Math.cos(sheet.roll);
        const most = SWUNG + (TURNS[1] - SWUNG) * loose;
        const tooFar = Math.sign(sheet.roll) * Math.max(0, Math.abs(sheet.roll) - most);
        const rollA = -((gravity - lift) * sin + 0.68 * sheet.ax * cos + 0.1 * gravity * wind * cos) / sheet.length
            - 6 * sheet.roll
            - (held ? 10 : 1.4 + 4.6 * loose) * sheet.rollV
            - 0.16 * Math.abs(sheet.rollV) * sheet.rollV
            - 170 * tooFar - 60 * Math.abs(tooFar) * sheet.rollV
            + yielding((hand.x * hand.down - hand.y * hand.across) / sheet.inertia, sheet.roll, TURNS);
        sheet.rollV += rollA * dt;
        sheet.roll += sheet.rollV * dt;
        // the pull of the swinging paper on the rope, and so on all the others; not of one
        // that somebody plays with
        sheet.load = loose ? 0 : clamp(
            sheet.arm * (sheet.rollV * sheet.rollV * cos + rollA * sin),
            -TUGGED * gravity,
            TUGGED * gravity,
        );

        // on its clip, like a door in the wind
        // Lifted by hand, the side where it is held comes forward.
        const lifted = loose * Math.max(sheet.pitch, 0);
        const YAW = 30;
        const yawA = -YAW * (sheet.yaw - sheet.yawRest + 0.35 * sheet.grip * lifted) - (1.5 + 3 * loose) * sheet.yawV
            + YAW * air * (0.13 * sheet.turn + 0.05 * drift(0, 3.1, 5.3, 8.9))
            - YAW * 0.16 * sheet.turn * clamp(sheet.ax / gravity, -1, 1);
        sheet.yawV += yawA * dt;
        sheet.yaw += sheet.yawV * dt;

        // to the viewer and back
        const swing = gravity / sheet.pitchLength;
        const pitchA = -swing * Math.sin(sheet.pitch - sheet.pitchRest - 0.06 * loose) - (held ? 12 : 0.95 + 5 * loose) * sheet.pitchV
            + swing * (0.18 * wind * Math.sin(sheet.yaw) + 0.04 * air * drift(1, 4.3, 6.7, 9.7));
        sheet.pitchV += pitchA * dt;
        if (held) {
            // Pushed up, it comes towards the viewer. Pulled down, it hangs straight again.
            const roll = sheet.roll + sheet.askew;
            const up = -held.down * (hand.x * Math.sin(roll) + hand.y * Math.cos(roll));
            const lever = Math.max(Math.sin(sheet.pitch), up > 0 ? 0.35 : 0);
            sheet.pitchV += yielding((up * lever) / sheet.pitchInertia, sheet.pitch, LIFTS) * dt;
        }
        // Behind it is the wall.
        if (loose && sheet.pitch < -0.1) sheet.pitchV -= (2500 * (sheet.pitch + 0.1) + 60 * sheet.pitchV) * dt;
        sheet.pitch += sheet.pitchV * dt;
        // Somebody wants to press something on it: it soon hangs still.
        if (sheet.quiet && !held) {
            const less = Math.exp(-13 * dt);
            ['rollV', 'yawV', 'pitchV'].forEach((key) => {
                sheet[key] *= less;
            });
        }

        // The paper is stiff, but its free parts come a little later than the clip.
        const curlA = -620 * (sheet.curl - sheet.curlRest - 6 * unit * air * drift(2, 7.3, 11.9, 17.1)) - 6.5 * sheet.curlV;
        sheet.curlV += curlA * dt;
        sheet.curl += sheet.curlV * dt;
        const lagA = -430 * (sheet.lag - sheet.lagRest + 40 * unit * lifted) - (5.5 + 12 * loose) * sheet.lagV
            - 0.8 * sheet.height * pitchA;
        sheet.lagV += lagA * dt;
        sheet.lag += sheet.lagV * dt;
        const twistA = -500 * (sheet.twist - sheet.twistRest - 30 * unit * sheet.grip * lifted) - 6 * sheet.twistV
            + 0.5 * sheet.width * yawA;
        sheet.twistV += twistA * dt;
        sheet.twist += sheet.twistV * dt;
        sheet.wave += (7.5 * unit * Math.min(air, 1.1) - sheet.wave) * Math.min(1, dt / 0.11);
        sheet.wavePhase += dt * (4 + 15 * Math.min(Math.abs(through), 1.4)) * (through < 0 ? -1 : 1);
    };

    // Neighbors that swing into each other push each other away, softly. One that somebody
    // plays with passes in front of them.
    const keepApart = (dt) => {
        for (let i = 1; i < sheets.length; i += 1) {
            // newest first, so this one hangs on the left of the one before it
            const right = sheets[i - 1];
            const left = sheets[i];
            if ([right, left].some((sheet) => sheet.falling || sheet.free || sheet.loose)) continue;
            const reach = Math.min(left.height + left.hold, right.height + right.hold);
            const a = left.roll + left.askew;
            const b = right.roll + right.askew;
            const gap = right.x + reach * Math.sin(b) - (right.width / 2 + right.clip) * Math.cos(right.yaw)
                - left.x - reach * Math.sin(a) - (left.width / 2 - left.clip) * Math.cos(left.yaw);
            if (gap > 0) continue;
            const nearing = left.vx + reach * left.rollV - right.vx - reach * right.rollV;
            const push = clamp(-gap * 420 + nearing * 12, 0, (34 * left.inertia) / reach);
            left.rollV -= ((push * reach) / left.inertia) * dt;
            right.rollV += ((push * reach) / right.inertia) * dt;
        }
    };

    // A sheet that was taken off. How the air carries it is in paperFall.js; here the paper
    // bends in it.
    const follow = (sheet, key, goal, pace, dt) => {
        sheet[`${key}V`] += (pace * pace * (goal - sheet[key]) - 0.9 * pace * sheet[`${key}V`]) * dt;
        sheet[key] += sheet[`${key}V`] * dt;
    };
    const letFall = (sheet) => {
        const f = sheet.falling;
        pins.push({ x: sheet.x - rope.u, lean: sheet.askew + sheet.roll * 0.15 + sheet.pinLean, leanV: -1.6 * f.way, rest: sheet.pinLean, flip: sheet.pinFlip });
        f.paper = startFall(sheet, { style: f.style, pose: turnOf(sheet), way: f.way, unit });
        sheet.pose = f.paper.R;
        sheet.z = 0;
    };
    const moveFalling = (sheet, dt) => {
        const f = sheet.falling;
        const { paper } = f;
        f.lasts += dt;
        moveFall(paper, dt);
        sheet.pose = paper.R;
        const middle = [-sheet.clip, sheet.hold + sheet.height / 2];
        [sheet.x, sheet.y, sheet.z] = [0, 1, 2].map((i) => paper.p[i] - paper.R[i] * middle[0] - paper.R[3 + i] * middle[1]);
        [f.x, f.y] = paper.p;
        const on = clamp(paper.time / 0.4, 0, 1);
        follow(sheet, 'curl', sheet.curlRest * (1 - 0.5 * on) + 15 * unit * on * paper.load, 19, dt);
        follow(sheet, 'lag', sheet.lagRest + 13 * unit * on * paper.load * Math.sin(2.3 * paper.time + paper.sway), 13, dt);
        follow(sheet, 'twist', sheet.twistRest + 11 * unit * on * Math.sin(3.1 * paper.time + 2 * paper.sway), 11, dt);
        sheet.wave += (2.4 * unit * on * Math.min(1.4, Math.abs(paper.load)) - sheet.wave) * Math.min(1, dt / 0.12);
        sheet.wavePhase += 9 * dt;
    };
    // An empty clothespin on the rope, which nods a little after the paper is gone.
    const movePin = (pin, dt) => {
        pin.leanV += (-190 * (pin.lean - pin.rest) - 5 * pin.leanV) * dt;
        pin.lean += pin.leanV * dt;
    };

    // The line goes around: what has left on one side comes back on the other. loop: how
    // long all of it is, in the middle of it are the ones that can be seen.
    const goAround = () => {
        const { loop, wide } = line;
        if (!loop || time < line.hauledAt) return;
        let went = false;
        sheets.forEach((sheet) => {
            if (sheet.falling || sheet.held) return;
            const x = sheet.place + rope.u - wide / 2;
            if (Math.abs(x) <= loop / 2) return;
            sheet.place -= Math.sign(x) * loop;
            sheet.goal -= Math.sign(x) * loop;
            went = true;
        });
        if (went) sheets.sort((a, b) => b.place - a.place);
    };

    const line = {
        loop: 0,
        wide: 0,
        sheets,
        pins,
        rope,
        from,
        to,
        unit,
        ropeAt,
        loose: null,
        // How far the rope has moved along.
        wayAt: () => rope.u,

        move(dt) {
            time += dt;
            moveRopeAlong(dt);
            goAround();
            moveRope(dt);
            moveDents(dt);
            sheets.forEach((sheet) => (sheet.falling ? moveFalling(sheet, dt) : moveSheet(sheet, dt)));
            keepApart(dt);
            pins.forEach((pin) => movePin(pin, dt));
            line.loose?.move(dt);
        },

        // The rope itself is let go of (ropeFall.js), with its empty clothespins on it.
        letGoOfRope() {
            line.loose = createLoose({ ropeAt, from, to, along: rope.u, unit, pins });
        },

        // Brings everything in from so far away, on the left (-1) or on the right (1).
        haulIn(far, wait, side) {
            coming = { far, side, at: time + wait, lasts: clamp(0.95 + (0.31 * far) / (390 * unit), 1.4, side > 0 ? 3.6 : 2.5) };
            Object.assign(rope, { u: side * far, v: 0, a: 0 });
            sheets.forEach((sheet) => {
                settle(sheet);
                sheet.x = sheet.place + rope.u;
                sheet.y = ropeAt(sheet.x).y;
            });
        },

        // Pulls it on to there, or lets it follow a finger.
        turnTo(to, lasts) {
            slide = { from: slid(), to, at: time, lasts };
        },
        followTo(to) {
            slide = { from: to, to, at: time, lasts: 0 };
        },

        // When it is there.
        get hauledAt() {
            return coming ? coming.at + coming.lasts : 0;
        },

        get time() {
            return time;
        },

        // Everything hangs where it belongs, and nothing moves.
        rest() {
            coming = null;
            slide = { from: 0, to: 0, at: 0, lasts: 0 };
            dents = [];
            Object.assign(rope, { u: 0, v: 0, a: 0 });
            sheets.forEach((sheet) => {
                if (sheet.falling) return;
                settle(sheet);
                sheet.place = sheet.goal;
                sheet.x = sheet.place + rope.u;
                sheet.load = 0;
            });
            // The rope finds its shape by itself: long, very damped steps.
            for (let i = 0; i < 60; i += 1) {
                moveRope(0.05);
                hv.fill(0);
                ha.fill(0);
            }
            sheets.forEach((sheet) => {
                if (!sheet.falling) sheet.y = ropeAt(sheet.x).y;
            });
        },

        // The air a mouse moves as it goes by. across: -1 the sheet's left edge … 1 its
        // right one. way: how far it went, less if it was slow or not near.
        blow(sheet, across, way) {
            const much = clamp(way / unit, -90, 90);
            if (sheet.rollV * Math.sign(much) < 1.2) sheet.rollV += 0.0012 * much;
            sheet.yawV += 0.0017 * across * Math.abs(much) + 0.0009 * sheet.turn * much;
            sheet.pitchV -= 0.0009 * Math.abs(much);
        },

        // A finger that taps it. down: 0 at the clip … 1 at the lower edge.
        poke(sheet, across, down) {
            sheet.pitchV -= 0.5 + 0.8 * down;
            sheet.yawV += 1.7 * across;
            sheet.rollV -= 0.3 * across * down;
        },

        // A hand takes it: so far across from its clip, and so far down from the rope.
        grab(sheet, across, down) {
            const roll = sheet.roll + sheet.askew;
            const long = down * Math.cos(sheet.pitch);
            const near = 1 - (down * Math.sin(sheet.pitch)) / eye.far;
            const x = eye.x + (sheet.x + across * Math.cos(roll) + long * Math.sin(roll) - eye.x) / near;
            const y_ = eye.y + (sheet.y + long * Math.cos(roll) - across * Math.sin(roll) - eye.y) / near;
            let dent = dents.find((one) => one.sheet === sheet);
            if (!dent) {
                dent = { sheet, x: sheet.x, left: from, right: to, deep: 0, speed: 0, pull: 0 };
                dents.push(dent);
            }
            sheet.grip = clamp((2 * (across + sheet.clip)) / sheet.width, -1, 1);
            sheet.held = { across, down, dent, x, y: y_, vx: 0, vy: 0, toX: x, toY: y_ };
        },

        // Where the hand is now.
        pull(sheet, x, y_) {
            if (sheet.held) Object.assign(sheet.held, { toX: x, toY: y_ });
        },

        letGo(sheet) {
            sheet.held = null;
            [['rollV', 3], ['pitchV', 3], ['yawV', 3], ['offV', 300 * unit]].forEach(([key, most]) => {
                sheet[key] = clamp(sheet[key], -most, most);
            });
        },

        // style: how it falls (paperFall.js). way: to which side first, -1 or 1.
        drop(sheet, style, way) {
            sheet.falling = { style, way, lasts: 0, x: sheet.x, y: sheet.y };
            Object.assign(sheet, { load: 0, held: null, loose: 0 });
            letFall(sheet);
        },

        // The fastest thing on the line, in px a second.
        get liveliness() {
            let most = Math.max(Math.abs(rope.v), Math.abs(toGo() + slid() - rope.u) * 4);
            for (let i = 0; i < NODES; i += 1) most = Math.max(most, Math.abs(hv[i]));
            dents.forEach(({ speed }) => {
                most = Math.max(most, Math.abs(speed));
            });
            sheets.forEach((sheet) => {
                most = Math.max(
                    most,
                    sheet.falling || (sheet.loose && !sheet.held) ? 1000 : 0,
                    sheet.held ? Math.hypot(sheet.held.vx, sheet.held.vy) : 0,
                    Math.abs(sheet.offV),
                    Math.abs(sheet.placeV),
                    Math.abs(sheet.goal - sheet.place),
                    Math.abs(sheet.rollV) * sheet.height,
                    Math.abs(sheet.yawV) * sheet.width * 0.5,
                    Math.abs(sheet.pitchV) * sheet.height * 0.4,
                    Math.abs(sheet.curlV) * 0.4,
                );
            });
            return time < Math.max(line.hauledAt, slide.at + slide.lasts) ? 1000 : most;
        },
    };
    return line;
};
