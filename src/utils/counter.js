// Tells the server what visitors open, for the dashboard (api/visit.mjs). A visitor is a
// random word, made up anew every day, and nothing says who it is.
//
// It only takes notes while the page is busy; they are sent together every now and then,
// and when the page is left.
import { dayOf } from './days.mjs';

const ADDRESS = '/api/visit';
const FIRST_AFTER_MS = 1500;
const SEND_AFTER_MS = 10 * 1000;
// An open page says once a minute that somebody is here, but not for hours if nothing
// happens on it.
const HERE_EVERY_MS = 60 * 1000;
const MOST_TIMES_HERE = 30;
const LONGEST_LOOK_MS = 5 * 60 * 1000;

const PAGES = {
    '/': 'Home',
    '/portfolio': 'Portfolio',
    '/photography': 'Photography',
    '/design-work': 'Design Work',
    '/resume': 'Resume',
    '/store': 'Store',
};

const IS_BOT = navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent);
// Only the real site counts. countEverything is set where the dashboard is tried out.
const COUNTS = !IS_BOT && (
    window.countEverything === true || /(^|\.)daviddylan\.digital$/.test(window.location.hostname)
);

const readKept = (key) => {
    try {
        return JSON.parse(window.localStorage.getItem(key));
    } catch {
        return null;
    }
};
const keep = (key, value) => {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Private windows may keep nothing; it then lasts as long as the page.
    }
};
const newWord = () => [...window.crypto.getRandomValues(new Uint8Array(8))]
    .map((byte) => byte.toString(16).padStart(2, '0')).join('');

// Where somebody comes from: what the link says, the site it was on, or the app that shows
// the page.
const SOURCES = [
    [/instagram|^ig(_|$)/i, 'Instagram'], [/facebook|^fb|fban|fbav/i, 'Facebook'], [/linkedin|^lnkd/i, 'LinkedIn'],
    [/google/i, 'Google'], [/^bing/i, 'Bing'], [/duckduckgo/i, 'DuckDuckGo'], [/^(t\.co|twitter|x)(\.com)?$/i, 'X'],
    [/tiktok/i, 'TikTok'], [/youtu/i, 'YouTube'], [/reddit/i, 'Reddit'], [/pinterest/i, 'Pinterest'], [/chatgpt/i, 'ChatGPT'],
];
const findSource = () => {
    const link = new URLSearchParams(window.location.search);
    let site = '';
    try {
        const { hostname } = new URL(document.referrer);
        if (hostname !== window.location.hostname) site = hostname.replace(/^www\./, '');
    } catch {
        // It wasn't on a site.
    }
    const app = /Instagram|FBAN|FBAV|LinkedInApp/.exec(navigator.userAgent)?.[0];
    const clue = link.get('utm_source') || (link.has('igsh') && 'instagram') || site || app || '';
    return (SOURCES.find(([look]) => look.test(clue))?.[1] || clue || 'Direct link').slice(0, 40);
};
// At once, before another page of the site changes the address.
const source = findSource();

// This visitor today: { day, visitor, from }.
let visit = null;
const toldSeen = new Set();
export const currentVisit = () => {
    const day = dayOf(Date.now());
    if (visit?.day === day) return visit;
    const kept = readKept('visit');
    visit = kept?.day === day ? kept : { day, visitor: newWord(), from: source };
    toldSeen.clear();
    keep('visit', visit);
    return visit;
};

// A code can be for a number of devices, so a browser on which one is typed gets a name.
let device = '';
export const thisDevice = () => {
    device = device || readKept('device') || newWord();
    keep('device', device);
    return device;
};

let did = [];
const seen = new Set();
let timer = 0;
let hasBegun = false;
let isGone = false;
let hereAt = 0;
let timesHere = 0;

const send = (hasLeft) => {
    window.clearTimeout(timer);
    timer = 0;
    const { visitor, from } = currentVisit();
    const now = Date.now();
    const says = { visitor, from, did, seen: [...seen] };
    if (hasLeft) {
        says.left = 1;
        hereAt = 0;
    } else if (!document.hidden && now - hereAt > HERE_EVERY_MS * 0.8) {
        says.here = 1;
        hereAt = now;
    } else if (!did.length && !seen.size) return;
    did = [];
    seen.forEach((number) => toldSeen.add(number));
    seen.clear();
    navigator.sendBeacon?.(ADDRESS, JSON.stringify(says));
};

const note = (...what) => {
    did.push(what);
    timesHere = 0;
    timer = timer || window.setTimeout(() => send(), hasBegun ? SEND_AFTER_MS : FIRST_AFTER_MS);
    hasBegun = true;
};

// The photos that are open now, and for how long each has been looked at.
const looks = new Set();
const go = (look) => {
    if (!look.since && look.isShown && !document.hidden) look.since = performance.now();
};
const rest = (look) => {
    if (!look.since) return;
    look.ms = Math.min(look.ms + performance.now() - look.since, LONGEST_LOOK_MS);
    look.since = 0;
    const seconds = Math.round(look.ms / 1000) - look.told;
    if (seconds <= 0) return;
    look.told += seconds;
    note('look', look.number, seconds);
};
const end = (look) => {
    if (!looks.delete(look)) return;
    rest(look);
    look.watcher?.disconnect();
};

// A photo is opened. Gives back what to call when it closes. With an element only the time
// counts in which that is on the screen. Again: it was open already, only in another size.
export const countPhoto = (number, element = null, again = false) => {
    if (!COUNTS) return () => {};
    if (!again) note('open', number);
    const look = { number, ms: 0, told: 0, since: 0, isShown: !element, watcher: null };
    looks.add(look);
    if (element && window.IntersectionObserver) {
        look.watcher = new IntersectionObserver((entries) => {
            look.isShown = entries[entries.length - 1].isIntersecting;
            if (look.isShown) go(look);
            else rest(look);
        }, { threshold: 0.5 });
        look.watcher.observe(element);
    } else {
        look.isShown = true;
        go(look);
    }
    return () => end(look);
};

// A photo came onto the screen.
export const countSeen = (number) => {
    if (COUNTS && !toldSeen.has(number)) seen.add(number);
};

export const countInCart = (item) => {
    if (COUNTS) note('cart', item);
};

export const countPage = (path) => {
    looks.forEach(end);
    const name = PAGES[path.replace(/(.)\/+$/, '$1')];
    if (COUNTS && name) note('page', name);
};

const onLeave = () => {
    if (isGone || !hasBegun) return;
    isGone = true;
    looks.forEach(rest);
    send(true);
};
const onBack = () => {
    if (!isGone) return;
    isGone = false;
    timesHere = 0;
    looks.forEach(go);
    send();
};

if (COUNTS) {
    document.addEventListener('visibilitychange', () => (document.hidden ? onLeave() : onBack()));
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('pageshow', onBack);
    window.setInterval(() => {
        if (document.hidden || !hasBegun || timesHere >= MOST_TIMES_HERE) return;
        timesHere += 1;
        send();
    }, HERE_EVERY_MS);
}
