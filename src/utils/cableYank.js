import cable from '../assets/stands/cable.webp';

// The picture of the timer's cable is 120 x 146, with the plug at the top. Its middle in
// there, from the end of the plug down.
const WIDE = 120;
const TALL = 146;
const PLUG = 44;
const MIDDLE = [[44, 56], [67, 50.5], [97, 49], [127, 50], [146, 52]];
// When it is pulled tight, lets go a little, is ripped out, and is gone, in seconds.
// Keep in sync with off-cable in Store.css, which moves the whole of it.
const TIGHT = 0.15;
const TRIED = 0.29;
const RIPPED = 0.55;
const GONE = 0.86;

const smooth = (from, to, value) => {
    const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return x * x * (3 - 2 * x);
};
const middleAt = (y) => {
    const i = Math.min(MIDDLE.length - 2, Math.max(0, MIDDLE.findIndex(([at]) => at > y) - 1));
    const [[y0, x0], [y1, x1]] = [MIDDLE[i], MIDDLE[i + 1]];
    return x0 + (x1 - x0) * Math.min(1, (y - y0) / (y1 - y0));
};

// How far to the side the cable is at a height, against the picture.
const bendAt = (y, t) => {
    if (y < PLUG) return 0;
    const far = (y - PLUG) / (TALL - PLUG);
    const straight = 57 - middleAt(y);
    const tight = smooth(0, TIGHT, t) - 0.75 * smooth(TRIED, TRIED + 0.08, t) + 0.75 * smooth(0.49, RIPPED, t);
    // It trembles while it is held tight, and whips once nothing holds it anymore.
    const held = t < TRIED || t > 0.49 ? tight : 0;
    const tremble = held * 0.8 * Math.sin(t * 95) * Math.sin(Math.PI * far);
    const free = Math.max(0, t - RIPPED);
    const whip = 13 * smooth(0, 0.1, free) * far * Math.sin(5.2 * far - 24 * free);
    return straight * tight + tremble + whip;
};

// Bends the cable while Store.css moves it. Returns how to stop that.
export const yankCable = (element) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = document.createElement('canvas');
    const pen = canvas.getContext('2d');
    if (still || !pen || !element) return undefined;
    const picture = new Image();
    let request = 0;
    let since = 0;
    const stop = () => {
        cancelAnimationFrame(request);
        picture.onload = null;
        canvas.remove();
        element.classList.remove('is-bent');
    };
    const draw = (at) => {
        const t = (at - since) / 1000;
        if (t > GONE) {
            stop();
            return;
        }
        const step = picture.naturalHeight / canvas.height;
        const scale = canvas.width / WIDE;
        pen.clearRect(0, 0, canvas.width, canvas.height);
        for (let y = 0; y < canvas.height; y += 2) {
            const rows = Math.min(2, canvas.height - y);
            pen.drawImage(
                picture, 0, y * step, picture.naturalWidth, rows * step,
                bendAt(y / scale, t) * scale, y, canvas.width, rows,
            );
        }
        if (!canvas.isConnected) {
            element.append(canvas);
            element.classList.add('is-bent');
        }
        request = requestAnimationFrame(draw);
    };
    picture.onload = () => {
        const dense = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(element.offsetWidth * dense);
        canvas.height = Math.round(element.offsetHeight * dense);
        if (canvas.width && canvas.height) request = requestAnimationFrame(draw);
    };
    since = performance.now();
    picture.src = cable;
    return stop;
};
