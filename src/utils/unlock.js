// The Store asks the server about an access code (api/unlock.mjs), and for the files the
// right one opens (api/download.mjs).
import { currentVisit, thisDevice } from './counter';

const PATIENCE_MS = 15000;

const ask = async (address, body) => {
    const patience = new AbortController();
    const timer = setTimeout(() => patience.abort(), PATIENCE_MS);
    try {
        const answer = await fetch(address, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: patience.signal,
            keepalive: true,
        });
        return { status: answer.status, ...(await answer.json()) };
    } catch {
        return { status: 0 };
    } finally {
        clearTimeout(timer);
    }
};

const RESULTS = { 200: 'right', 401: 'wrong', 429: 'later' };

// The result is 'right', 'wrong', 'later' after too many wrong codes, 'failed' if there was
// no answer, or why a right one opens nothing here (src/utils/codeRules.mjs). With the right
// one come the pass, what it doesn't open, how many files are left and which were taken.
export const tryCode = async (code, cart) => {
    const { visitor, from } = currentVisit();
    const { status, why, ...found } = await ask('/api/unlock', {
        code, cart, visitor, from, device: thisDevice(),
    });
    return { closed: [], taken: [], left: null, links: {}, ...found, result: why || RESULTS[status] || 'failed' };
};

// A click on Download: { status, href, left }. The link is only there for a file that is not
// on the site.
export const getFile = (pass, item) => ask('/api/download', { pass, item });
