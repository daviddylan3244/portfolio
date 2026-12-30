// Fetches the dashboard's numbers (api/dashboard.mjs) and keeps them up to date.
import { useCallback, useEffect, useRef, useState } from 'react';

const ADDRESS = '/api/dashboard';
// The month before last is there to compare with. The months of a year are only fetched when
// they are asked for.
const TWO_MONTHS = 60;
// Often while somebody looks at it, less often while it is only open beside other things.
const SOON_MS = 15 * 1000;
const LATER_MS = 60 * 1000;
const LOOKS_AT_IT_MS = 5 * 60 * 1000;
const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];

const read = async (answer) => ({ status: answer.status, ...(await answer.json()) });
const ask = (days, year) => fetch(`${ADDRESS}?days=${days}${year ? '&year' : ''}`).then(read).catch(() => ({ status: 0 }));
const tell = (body) => fetch(ADDRESS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
}).then(read).catch(() => ({ status: 0 }));

// state: "loading", "login", "not set up", "away" or "ready"
export const useDashboard = () => {
    const [state, setState] = useState('loading');
    const [isLive, setLive] = useState(false);
    const [data, setData] = useState(null);
    const known = useRef(null);
    const loading = useRef(null);
    const wantsYear = useRef(false);

    const load = useCallback(async () => {
        const before = known.current;
        let { status, why, ...found } = await ask(before ? 1 : TWO_MONTHS, wantsYear.current && !before?.months);
        // A new day has begun, so yesterday is complete now.
        if (status === 200 && before && found.day !== before.day) {
            ({ status, why, ...found } = await ask(TWO_MONTHS, wantsYear.current));
        }
        setLive(status === 200);
        if (status === 200) {
            known.current = { months: before?.months, ...found, days: { ...before?.days, ...found.days } };
            setData(known.current);
            setState('ready');
        } else if (status === 401) {
            known.current = null;
            setState('login');
        } else if (why === 'not set up') setState('not set up');
        else if (!known.current) setState('away');
    }, []);

    // One at a time; who asks in the meantime gets the next one.
    const refresh = useCallback(async () => {
        while (loading.current) await loading.current; // eslint-disable-line no-await-in-loop
        loading.current = load();
        await loading.current;
        loading.current = null;
    }, [load]);

    const needsLogin = state === 'login';
    useEffect(() => {
        if (needsLogin) return undefined;
        let timer = 0;
        let isOver = false;
        let touchedAt = Date.now();
        const next = async () => {
            clearTimeout(timer);
            await refresh();
            if (isOver || document.hidden) return;
            timer = setTimeout(next, Date.now() - touchedAt < LOOKS_AT_IT_MS ? SOON_MS : LATER_MS);
        };
        const onShown = () => {
            clearTimeout(timer);
            if (!document.hidden) next();
        };
        const onTouch = () => { touchedAt = Date.now(); };
        next();
        document.addEventListener('visibilitychange', onShown);
        TOUCHES.forEach((name) => window.addEventListener(name, onTouch, { passive: true }));
        return () => {
            isOver = true;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onShown);
            TOUCHES.forEach((name) => window.removeEventListener(name, onTouch));
        };
    }, [needsLogin, refresh]);

    // Does something and shows what came of it.
    const act = useCallback(async (body) => {
        const answer = await tell(body);
        await refresh();
        return answer;
    }, [refresh]);

    const loadYear = useCallback(async () => {
        wantsYear.current = true;
        if (!known.current?.months) await refresh();
    }, [refresh]);

    return {
        state, isLive, data, act, loadYear,
    };
};
