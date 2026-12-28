// The white border and the title of the photo under the mouse.
//
// They lie on a card of their own over the photo and move along with it, so
// nothing in the rows has to be drawn again. Cards that are fading out ride on
// until they are gone.

const FADE = { duration: 150, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' };

const makeCard = () => {
    const el = document.createElement('div');
    el.className = 'stream-hover';
    el.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'stream-label';
    const title = document.createElement('i');
    title.className = 'stream-label-title';
    const year = document.createElement('span');
    year.className = 'stream-label-year';
    label.append(title, year);
    el.append(label);
    return { el, label, title, year, slot: null, labelWidth: 0, fade: null, hold: null };
};

// stream = the drifting rows. rowOfResult(slot) is the row element of a search
// result, which stands still. outlineOf(slot) is how wide the border is,
// titleOf(slot) gives { title, year } or null, and edges() tells between which
// two places a title has to stay.
export function createPhotoHover({ stream, rowOfResult, outlineOf, titleOf, edges }) {
    const spare = [];
    let card = null;

    // Where its photo would carry a title off the screen, the title stands still
    // and the photo moves on above it. The browser runs both moves on the same
    // clock, so a title that stands still doesn't tremble.
    const alignTitle = (item) => {
        if (item.hold) item.hold.cancel();
        item.hold = null;
        if (!(item.labelWidth > 0)) return;
        const { left, right } = edges();
        const last = Math.max(left, right - item.labelWidth);
        const shiftAt = (x) => Math.min(last, Math.max(left, x)) - x;
        const { glide } = item;
        if (!glide) {
            const shift = shiftAt(item.slot.x);
            item.label.style.transform = shift ? `translateX(${shift}px)` : '';
            return;
        }
        const { from, to, seconds } = glide;
        item.label.style.transform = '';
        item.hold = item.label.animate(
            [from, left, last, to].filter((x) => x >= from && x <= to).map((x) => ({
                transform: `translateX(${shiftAt(x)}px)`,
                offset: (x - from) / (to - from),
            })),
            { duration: seconds * 1000, fill: 'both' }
        );
        item.hold.startTime = glide.animation.startTime;
    };

    const putAway = (item) => {
        if (!item.slot) return;
        if (item.fade) {
            item.fade.onfinish = null;
            item.fade.cancel();
        }
        if (item.hold) item.hold.cancel();
        item.fade = null;
        item.hold = null;
        item.labelWidth = 0;
        item.slot = null;
        stream.getOff(item);
        item.el.remove();
        spare.push(item);
    };

    const hide = (atOnce = false) => {
        const item = card;
        card = null;
        if (!item) return;
        if (atOnce || !item.fade) {
            putAway(item);
            return;
        }
        item.fade.onfinish = () => putAway(item);
        item.fade.reverse();
    };

    const show = (slot) => {
        hide();
        const item = spare.pop() || makeCard();
        item.slot = slot;
        item.onGlide = () => alignTitle(item);
        item.onRest = () => alignTitle(item);
        const info = titleOf(slot);
        item.title.textContent = info ? info.title : '';
        item.year.textContent = info && info.year ? `, ${info.year}` : '';
        item.label.style.transform = '';
        item.el.style.width = `${slot.width}px`;
        item.el.style.setProperty('--stream-outline', `${outlineOf(slot)}px`);
        if (slot.search) {
            item.glide = null;
            item.el.style.transform = `translate3d(${slot.x}px, 0, 0)`;
            rowOfResult(slot).append(item.el);
        } else {
            stream.ride(slot, item);
        }
        // Its width is known once it is in the page.
        item.labelWidth = info ? item.label.offsetWidth : 0;
        alignTitle(item);
        if (typeof item.el.animate === 'function') {
            item.fade = item.el.animate([{ opacity: 0 }, { opacity: 1 }], FADE);
        }
        card = item;
    };

    return { show, hide };
}
