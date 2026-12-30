// A rope that was let go of on the right and is drawn out of the picture to the left: a
// chain of points that keep their distance, with its empty clothespins on it.
const EVERY = 13;
const TIMES = 14;
const LASTS = 4;

export const createLoose = ({ ropeAt, from, to, along, unit, pins }) => {
    const gravity = 2900 * unit;
    const count = Math.round((to - from) / EVERY) + 1;
    const step = (to - from) / (count - 1);
    // The first point is where it is still held.
    const x = Float64Array.from({ length: count }, (_, i) => from + i * step);
    const y = x.map((at) => ropeAt(at).y);
    const [px, py] = [x.slice(), y.slice()];
    const long = Array.from({ length: count - 1 }, (_, i) => Math.hypot(x[i + 1] - x[i], y[i + 1] - y[i]));
    let time = 0;
    let speed = 0;
    let before = 0;

    // It was tight: the free end jumps back a little and up.
    const kick = 1 / 240;
    for (let i = 0; i < count; i += 1) {
        const near = Math.max(0, 1 - (count - 1 - i) / 34);
        px[i] += near * near * 700 * unit * kick;
        py[i] += near * near * 260 * unit * kick;
    }
    const held = pins.map((pin) => ({
        ...pin,
        at: Math.min(count - 1.001, Math.max(0, (pin.x + along - from) / step)),
    }));

    return {
        x, y, along, pins: held,
        done: false,
        move(dt) {
            if (this.done) return;
            time += dt;
            speed = Math.min(speed + 9500 * unit * dt, 3300 * unit);
            x[0] -= speed * dt;
            px[0] = x[0];
            const slower = 1 - 0.9 * dt;
            const again = before ? dt / before : 1;
            before = dt;
            for (let i = 1; i < count; i += 1) {
                const [vx, vy] = [(x[i] - px[i]) * again * slower, (y[i] - py[i]) * again * slower];
                px[i] = x[i];
                py[i] = y[i];
                x[i] += vx;
                y[i] += vy + gravity * dt * dt;
            }
            for (let n = 0; n < TIMES; n += 1) {
                for (let i = 0; i < count - 1; i += 1) {
                    const [dx, dy] = [x[i + 1] - x[i], y[i + 1] - y[i]];
                    const d = Math.hypot(dx, dy) || 1;
                    const off = (d - long[i]) / d;
                    const share = i ? 0.5 : 1;
                    if (i) {
                        x[i] += dx * off * 0.5;
                        y[i] += dy * off * 0.5;
                    }
                    x[i + 1] -= dx * off * share;
                    y[i + 1] -= dy * off * share;
                }
            }
            held.forEach((pin) => {
                const goal = pin.rest + 0.5 * Math.sin(9 * time + pin.at);
                pin.leanV += (-190 * (pin.lean - goal) - 7 * pin.leanV) * dt;
                pin.lean += pin.leanV * dt;
            });
            if (time > LASTS) this.done = true;
        },
        // Whether anything of it can still be seen in a window of this size.
        isSeen(width, bottom) {
            for (let i = 0; i < count; i += 1) if (x[i] > -30 && x[i] < width + 30 && y[i] < bottom + 30) return true;
            return false;
        },
        pinAt(pin) {
            const i = Math.floor(pin.at);
            const t = pin.at - i;
            const angle = Math.atan2(y[i + 1] - y[i], x[i + 1] - x[i]);
            return { x: x[i] + (x[i + 1] - x[i]) * t, y: y[i] + (y[i + 1] - y[i]) * t, lean: pin.lean - angle };
        },
    };
};
