// Loads the small photos of the Photography page, a few at a time and without
// stopping: as soon as one is in, the next one is asked for. A photo that fails
// or hangs is asked for again later, the third time under its other address, and
// never keeps the others waiting.

// The pause after a first, a second and every further failure.
const PAUSES_MS = [700, 2500, 20000];

// A photo hangs when it takes this many times as long as the ones before it did,
// and at least this long. Until one has come in there is nothing to go by.
const HANGS_TIMES = 6;
const HANGS_MS = 4000;
const HANGS_FIRST_MS = 20000;
const CHECK_MS = 1000;
// After so many failures in a row the connection is gone. Then one photo at a
// time finds out when it is back, this often.
const FAILURES_IN_A_ROW = 12;
const LOST_PAUSE_MS = 1500;

// The picture is unpacked before it is used, so showing it takes no time.
const arrived = (img) => new Promise((resolve, reject) => {
    const settle = () => (img.naturalWidth > 0 ? resolve() : reject(new Error('No picture')));
    img.onload = () => {
        if (typeof img.decode === 'function') img.decode().then(settle, settle);
        else settle();
    };
    img.onerror = () => reject(new Error('Not loaded'));
});

// nextPhoto(test) gives the next photo that passes the test, or null.
// places() is how many may be on their way at once.
// onLoad() runs after each photo that came in.
export function createPhotoLoader({ nextPhoto, places, onLoad }) {
    const photos = new Map();
    const asked = new Map();
    const failures = new Map();
    const pausedUntil = new Map();
    let checkTimer = 0;
    let stopped = false;
    // How long a photo takes these days.
    let usualMs = 0;
    let failedInARow = 0;
    let quietUntil = 0;

    const isLost = () => failedInARow >= FAILURES_IN_A_ROW;
    const connectionIsBack = () => {
        if (isLost()) pausedUntil.clear();
        failedInARow = 0;
        quietUntil = 0;
    };

    const has = (number) => photos.has(number);
    const get = (number) => photos.get(number) || null;

    const ask = (item) => {
        const failed = failures.get(item.number) || 0;
        const img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        const entry = { img, at: performance.now(), patience: Math.min(3, 1 + failed) };
        asked.set(item.number, entry);

        entry.done = (came) => {
            if (asked.get(item.number) !== entry) return;
            asked.delete(item.number);
            img.onload = null;
            img.onerror = null;
            if (stopped) return;
            if (came) {
                const took = performance.now() - entry.at;
                usualMs = usualMs ? usualMs * 0.8 + took * 0.2 : took;
                connectionIsBack();
                failures.delete(item.number);
                // From now on it is drawn together with its row, not after it.
                img.decoding = 'sync';
                photos.set(item.number, {
                    ...item,
                    img,
                    aspectRatio: img.naturalWidth / img.naturalHeight,
                });
                onLoad();
            } else {
                img.removeAttribute('src');
                failedInARow += 1;
                failures.set(item.number, failed + 1);
                const pause = isLost()
                    ? LOST_PAUSE_MS
                    : PAUSES_MS[Math.min(failed, PAUSES_MS.length - 1)];
                pausedUntil.set(item.number, performance.now() + pause);
                if (isLost()) quietUntil = performance.now() + pause;
                window.setTimeout(run, pause + 20);
            }
            run();
        };

        arrived(img).then(() => entry.done(true), () => entry.done(false));
        img.src = encodeURI(failed % 3 === 2 ? item.srcSmall : item.src);
    };

    const check = () => {
        checkTimer = 0;
        const now = performance.now();
        const limit = usualMs ? Math.max(HANGS_MS, usualMs * HANGS_TIMES) : HANGS_FIRST_MS;
        [...asked.values()].forEach((entry) => {
            if (entry.img.complete && entry.img.naturalWidth > 0) entry.done(true);
            else if (now - entry.at > limit * entry.patience) entry.done(false);
        });
        run();
    };

    function run() {
        const now = performance.now();
        if (stopped || now < quietUntil) return;
        const wanted = (number) => (
            !photos.has(number)
            && !asked.has(number)
            && (pausedUntil.get(number) || 0) <= now
        );
        while (asked.size < (isLost() ? 1 : places())) {
            const item = nextPhoto(wanted);
            if (!item) break;
            ask(item);
        }
        if (asked.size && !checkTimer) checkTimer = window.setTimeout(check, CHECK_MS);
    }

    // Back online: no reason to wait any longer.
    const onOnline = () => {
        pausedUntil.clear();
        connectionIsBack();
        run();
    };
    window.addEventListener('online', onOnline);

    const stop = () => {
        stopped = true;
        window.removeEventListener('online', onOnline);
        window.clearTimeout(checkTimer);
        asked.forEach(({ img }) => {
            img.onload = null;
            img.onerror = null;
            img.removeAttribute('src');
        });
        asked.clear();
        photos.clear();
    };

    return {
        has,
        get,
        run,
        stop,
        loaded: () => photos.size,
        busy: () => asked.size > 0,
    };
}
