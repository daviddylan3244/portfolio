import { randomScrambleChar, SCRAMBLE_START_INTERVAL_MS } from './decrypt';

// A short line beside the add to cart graphic. On an empty line the letters come
// by turns from above and from below and fade in on the way. On the line they all
// keep decrypting for a moment, then the right ones show in a wave, first to last.
const JOIN_EVERY_MS = 24;
const JOIN_MS = 420;
const FROM_EM = 1.35;
const DECRYPT_MS = 220;
const REVEAL_EVERY_MS = 36;
const STAY_MS = 1900;
// The way the words leave. When others take their place while they are still
// there, those come in with the same fade, this much later.
const FADE_MS = 300;
const NEXT_WORDS_MS = 240;

const ADDED = 'Added to cart';
const REMOVED = 'Removed from cart';

// The words stay this clear of others, and move this far for it at most.
const CLEAR_X_PX = 8;
const CLEAR_Y_PX = 4;
const FURTHEST_PX = 64;

// The words each line is showing, until they start to leave.
const showing = new WeakMap();

export const clearLine = (el) => {
    showing.delete(el);
    el.replaceChildren();
};

// Gives the time until all letters are the right ones.
const decryptIn = (words) => {
    const letters = [...words.querySelectorAll('.cart-line-letter')]
        .map((box, i) => ({
            box,
            char: box.textContent,
            start: i * JOIN_EVERY_MS,
            reveal: JOIN_MS + DECRYPT_MS + i * REVEAL_EVERY_MS,
            step: -1,
        }));
    // Each one keeps the room of its own letter, whatever it shows on the way.
    letters.map(({ box }) => getComputedStyle(box).width)
        .forEach((width, i) => { letters[i].box.style.width = width; });
    letters.forEach(({ box, start }, i) => {
        const time = { delay: start, duration: JOIN_MS, fill: 'backwards' };
        box.animate([{ opacity: 0 }, { opacity: 1, offset: 0.75 }, { opacity: 1 }], time);
        box.animate(
            [{ transform: `translateY(${i % 2 ? FROM_EM : -FROM_EM}em)` }, { transform: 'none' }],
            { ...time, easing: 'cubic-bezier(0.45, 0, 0.35, 1)' }
        );
    });
    const t0 = performance.now();
    let next = 0;
    const tick = (now) => {
        if (!words.isConnected) return;
        const at = now - t0;
        while (next < letters.length && at >= letters[next].reveal) {
            letters[next].box.textContent = letters[next].char;
            next += 1;
        }
        for (let i = next; i < letters.length; i += 1) {
            const letter = letters[i];
            const step = Math.floor((at - letter.start) / SCRAMBLE_START_INTERVAL_MS);
            if (step >= 0 && step !== letter.step) {
                letter.step = step;
                letter.box.textContent = randomScrambleChar();
            }
        }
        if (next < letters.length) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return letters[letters.length - 1].reveal;
};

const showLine = (el, text) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) clearLine(el);
    const inPlace = el.childElementCount > 0;
    showing.get(el)?.();

    const words = document.createElement('span');
    words.className = 'cart-line-words';
    text.split(' ').forEach((word, i) => {
        const whole = document.createElement('span');
        whole.className = 'cart-line-word';
        [...word].forEach((char) => {
            const box = document.createElement('span');
            box.className = 'cart-line-letter';
            box.textContent = char;
            whole.append(box);
        });
        words.append(i ? ' ' : '', whole);
    });
    el.append(words);

    let settled = 0;
    if (inPlace) {
        settled = NEXT_WORDS_MS + FADE_MS;
        words.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { delay: NEXT_WORDS_MS, duration: FADE_MS, fill: 'backwards' }
        );
    } else if (!still) {
        settled = decryptIn(words);
    }

    let timer = 0;
    const leave = () => {
        window.clearTimeout(timer);
        showing.delete(el);
        words.animate(
            [{ opacity: getComputedStyle(words).opacity }, { opacity: 0 }],
            { duration: FADE_MS, fill: 'forwards' }
        ).onfinish = () => words.remove();
    };
    timer = window.setTimeout(() => { if (words.isConnected) leave(); }, settled + STAY_MS);
    showing.set(el, leave);
};

// What can be seen of the text in here, line by line.
const linesOf = (node) => {
    let clip = null;
    for (let box = node.parentElement; box && !clip; box = box.parentElement) {
        if (getComputedStyle(box).overflowY !== 'visible') clip = box.getBoundingClientRect();
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()]
        .map(({ left, right, top, bottom }) => ({
            left,
            right,
            top: clip ? Math.max(top, clip.top) : top,
            bottom: clip ? Math.min(bottom, clip.bottom) : bottom,
        }))
        .filter((box) => box.right > box.left && box.bottom > box.top);
};

// The words go at the middle of the graphic. Where others are in the way they go
// to the nearest free height, the same one for both texts.
const makeWay = (el, nodes, added) => {
    el.style.removeProperty('--line-y');
    el.textContent = added.length > REMOVED.length ? added : REMOVED;
    const lines = linesOf(el);
    el.replaceChildren();
    if (!lines.length) return;
    const mine = {
        left: Math.min(...lines.map((line) => line.left)),
        right: Math.max(...lines.map((line) => line.right)),
        top: lines[0].top,
        bottom: lines[lines.length - 1].bottom,
    };
    const others = nodes.flatMap(linesOf).filter((box) => (
        box.right + CLEAR_X_PX > mine.left && box.left - CLEAR_X_PX < mine.right
    ));
    const isFree = (y) => others.every((box) => (
        box.bottom + CLEAR_Y_PX <= mine.top + y || box.top - CLEAR_Y_PX >= mine.bottom + y
    ));
    for (let far = 0; far <= FURTHEST_PX; far += 1) {
        const y = [far, -far].find(isFree);
        if (y !== undefined) {
            el.style.setProperty('--line-y', `${y}px`);
            return;
        }
    }
};

// wordsNear() gives the elements whose words must stay readable.
export const sayInCart = (el, on, wordsNear, added = ADDED) => {
    if (!el.childElementCount) makeWay(el, wordsNear(), added);
    showLine(el, on ? added : REMOVED);
};
