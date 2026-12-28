// Asks the server about an access code (api/unlock.mjs), and for the links to the given
// items, whose files are not on the site. The result is 'right', 'wrong', 'later' after
// too many wrong codes, or 'failed' if there was no answer.
const PATIENCE_MS = 15000;

export const askForLinks = async (code, items) => {
    const patience = new AbortController();
    const timer = setTimeout(() => patience.abort(), PATIENCE_MS);
    try {
        const answer = await fetch('/api/unlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, items }),
            signal: patience.signal,
        });
        if (answer.ok) return { result: 'right', links: (await answer.json()).links };
        return { result: { 401: 'wrong', 429: 'later' }[answer.status] || 'failed' };
    } catch {
        return { result: 'failed' };
    } finally {
        clearTimeout(timer);
    }
};
