// Chrome on an iPhone held sideways keeps every page clear of the notch and
// paints the strip beside it in the body's plain color. Since iOS 26 a page
// shows in that strip once it is scrolled there. So the page is made wider by
// the strip and stays scrolled past it: 0 is still where the page starts, and
// the edge of the screen is at -notch (App.css, is-past-notch).
// Safari shows the whole page and has no such strip.

// A phone held sideways: wide, but very short. The styles have the same rule.
export const SIDEWAYS_PHONE = '(orientation: landscape) and (max-width: 1024px) and (max-height: 500px)';
export const phoneIsSideways = () => window.matchMedia(SIDEWAYS_PHONE).matches;

// How far the page shows past the notch. Whoever imports this always reads the
// current value.
export let notch = 0;

const REFUSED_AFTER_MS = 500;
let refused = false;
let refusedTimer = 0;
let viewportRule = '';

const stripWidth = () => {
    if (!phoneIsSideways() || !/iPhone/.test(navigator.userAgent)) return 0;
    const longSide = Math.max(window.screen.width, window.screen.height);
    const strip = (longSide - window.innerWidth) / 2;
    return strip >= 20 && strip <= 100 ? strip : 0;
};

const pageIsZoomed = () => Math.abs((window.visualViewport?.scale || 1) - 1) > 0.01;

const goToEdge = () => {
    if (Math.abs(window.scrollX - notch) > 1) window.scrollTo(notch, window.scrollY);
};

const setNotch = (width) => {
    if (width === notch) return;
    notch = width;
    const root = document.documentElement;
    root.classList.toggle('is-past-notch', notch > 0);
    if (notch) root.style.setProperty('--notch', `${notch}px`);
    else root.style.removeProperty('--notch');
    // Without this the wider page could be pinched smaller than the screen.
    const viewportTag = document.querySelector('meta[name="viewport"]');
    if (viewportTag) {
        viewportRule = viewportRule || viewportTag.content;
        viewportTag.content = notch ? `${viewportRule}, minimum-scale=1` : viewportRule;
    }
    goToEdge();
};

export const fitPastNotch = () => {
    if (pageIsZoomed()) return;
    const strip = stripWidth();
    document.documentElement.classList.toggle('has-notch', strip > 0);
    const past = !refused && window.CSS?.supports?.('animation-timeline', 'scroll()') ? strip : 0;
    if (past === notch) return;
    setNotch(past);
    window.clearTimeout(refusedTimer);
    if (!past) return;
    // A browser that won't stay scrolled there gets the plain page back.
    refusedTimer = window.setTimeout(() => {
        if (!notch || (Math.abs(window.scrollX - notch) <= 1 && !pageIsZoomed())) return;
        refused = true;
        setNotch(0);
        window.dispatchEvent(new Event('resize'));
    }, REFUSED_AFTER_MS);
};

// Runs for as long as the site is open. Returns what ends it.
export const keepPastNotch = () => {
    const root = document.documentElement;
    const onScroll = () => {
        if (notch && !pageIsZoomed()) goToEdge();
    };
    const onZoom = () => {
        root.classList.toggle('is-zoomed', notch > 0 && pageIsZoomed());
        onScroll();
    };
    fitPastNotch();
    window.addEventListener('resize', fitPastNotch);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.visualViewport?.addEventListener('resize', onZoom);
    return () => {
        window.removeEventListener('resize', fitPastNotch);
        window.removeEventListener('scroll', onScroll);
        window.visualViewport?.removeEventListener('resize', onZoom);
        window.clearTimeout(refusedTimer);
        setNotch(0);
        root.classList.remove('has-notch', 'is-zoomed');
    };
};
