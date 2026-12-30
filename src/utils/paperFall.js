// How a print falls once its clothespin lets go of it: a stiff sheet of photo paper in the
// air. It hangs on its edge, so at first nothing holds it and it drops. Whatever little it
// leans, the air turns further: it pushes at right angles to the paper, and in front of its
// middle. Lengths are in px of a sheet of 280 px (10 inches), times in seconds. Everything
// is as it really is, only SLOWER.

const SLOWER = 2.7;
const INCH = 28;
const GRAVITY = (386 * INCH) / (SLOWER * SLOWER);
// so fast it sinks while it lies flat on the air
const SINKS = (52 * INCH) / SLOWER;
const PUSH_AT = 0.25;       // how far in front of the middle the air pushes
const HEAVIER = 1.1;        // the air it takes along makes it slower to turn
const TILT = 0.3;           // seen from a little above, as it is below the eyes

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const smooth = (from, to, value) => {
    const x = clamp((value - from) / (to - from), 0, 1);
    return x * x * (3 - 2 * x);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// What the clothespin gives a sheet as it lets go, the only thing that differs from one to
// the next. kick: how it starts to turn: its lower edge towards the viewer, one side
// towards the viewer, and leaning on the wall's plane. calm: how soon the air stops that.
const FALLS = {
    drop: { kick: [[0.2, 0.7], [-0.4, 0.5], [-0.2, 0.55]], calm: 1.2 },
    swoop: { kick: [[0.5, 1.3], [1.5, 2.6], [0.6, 1.3]], calm: 0.3 },
    flip: { kick: [[3.6, 5.2], [-0.8, 1.2], [-0.2, 0.8]], calm: 0.1 },
};

const turnBy = (R, w, dt) => {
    const angle = Math.hypot(...w) * dt;
    if (angle < 1e-7) return R;
    const [x, y, z] = w.map((part) => (part * dt) / angle);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const k = 1 - c;
    const M = [
        [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
        [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
        [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
    ];
    const out = [0, 1, 2].flatMap((i) => M.map((row) => dot(row, R.slice(3 * i, 3 * i + 3))));
    // Many small turns add up to small mistakes.
    const a = out.slice(0, 3);
    const la = Math.hypot(...a);
    const ax = a.map((part) => part / la);
    let b = out.slice(3, 6);
    const ab = dot(ax, b);
    b = b.map((part, i) => part - ab * ax[i]);
    const lb = Math.hypot(...b);
    b = b.map((part) => part / lb);
    return [...ax, ...b, ...cross(ax, b)];
};

// pose: how the sheet is turned right now (turnOf). way: to which side it goes.
export const startFall = (sheet, { style, pose, way, unit }) => {
    const { kick, calm } = FALLS[style];
    const some = ([low, high]) => low + (high - low) * Math.random();
    const { width, height, clip, hold } = sheet;
    const c = [-clip, hold + height / 2, 0];
    const at = [0, 1, 2].map((i) => pose[i] * c[0] + pose[3 + i] * c[1]);
    const [tips, turns, leans] = kick.map(some);
    return {
        calm, unit,
        time: 0,
        R: [...pose],
        // where its middle is, how fast it moves and how fast it turns
        p: [sheet.x + at[0], sheet.y + at[1], at[2]],
        v: [way * some([10, 60]), 0, some([20, 60])],
        w: [tips, -way * turns, -way * leans],
        W: width / unit,
        H: height / unit,
        load: 0,
        sway: some([0, 6]),
    };
};

export const moveFall = (f, dt) => {
    const { W, H, unit, calm } = f;
    f.time += dt;
    const tilt = TILT * smooth(0, 0.5, f.time);
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    const down = [0, cos, -sin];
    const near = [0, sin, cos];
    const [X, Y, N] = [f.R.slice(0, 3), f.R.slice(3, 6), f.R.slice(6, 9)];
    const push = GRAVITY / (SINKS * SINKS);
    const { v, w } = f;
    const speed = Math.hypot(...v) + 1e-6;
    const through = dot(v, N);
    const along = v.map((part, i) => part - through * N[i]);
    const lift = -push * speed * through;
    f.load += (clamp(lift / GRAVITY, -2.2, 2.2) - f.load) * Math.min(1, dt * 16);
    const spun = cross(w, v);
    f.v = v.map((part, i) => part + dt * (
        GRAVITY * down[i] + lift * N[i] - (push / 22) * speed * along[i] + 0.12 * spun[i]
    ));

    // turning
    const [ahead, below] = [(PUSH_AT * W * dot(along, X)) / speed, (PUSH_AT * H * dot(along, Y)) / speed];
    const [ix, iy] = [((H * H) / 12) * (1 + HEAVIER), ((W * W) / 12) * (1 + HEAVIER)];
    const wb = [dot(w, X), dot(w, Y), dot(w, N)];
    // The faster it goes, the more the air slows its turning down.
    const slow = calm + (1.6 * speed) / SINKS;
    const t = [(below * lift) / ix - slow * wb[0], (-ahead * lift) / iy - slow * wb[1], -0.5 * wb[2]];
    f.w = w.map((part, i) => part + dt * clamp(t[0] * X[i] + t[1] * Y[i] + t[2] * N[i], -160, 160));
    f.R = turnBy(f.R, f.w, dt);

    const depth = dot(f.v, near);
    f.p[0] += f.v[0] * unit * dt;
    f.p[1] += (dot(f.v, down) + 0.12 * depth) * unit * dt;
    // It stays between the wall and the timer.
    f.p[2] += (0.35 * depth * unit - 1.5 * (f.p[2] - 40 * unit)) * dt;
};
