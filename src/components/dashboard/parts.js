// The pieces the dashboard is made of.
import React, {
    createContext, useContext, useId, useLayoutEffect, useRef,
} from 'react';
import { isGroup } from '../../utils/photoGroups.mjs';
import { photoId } from '../../utils/storeItems';
import { LIT, PARTS } from '../DarkroomTimer';
import { groupOf } from './groups';
import { PERIODS } from './numbers';
import { REFUSED, nameOf, pictureOf, spaced, when } from './words';

// { data, numbers, size, period, picked, setPeriod, folds, setFold(name, isOpen), open(view),
// goTo(tab), act(body) }
export const DashContext = createContext(null);
export const useDash = () => useContext(DashContext);

// A group of photos is a small pile of prints.
const PRINTS = 3;
export const Picture = ({ id, big }) => (isGroup(id) ? (
    <i className="pile">
        {groupOf(id).numbers.slice(0, PRINTS).map((number) => <Picture key={number} id={photoId(number)} />)}
    </i>
) : (
    <img className={big ? 'big-photo' : undefined} src={encodeURI(pictureOf(id))} alt="" />
));

// The large numbers at the top. Each is [how much, of what, { words, up }, kind], and the
// kind says which color it has in the chart. The first one is the largest, unless all are even.
export const Figures = ({ list, even }) => (
    <div className={`figures${even ? ' even' : ''}`}>
        {list.map(([much, words, than, kind], i) => (
            <div key={words}>
                <b className={i || even ? undefined : 'big'}>{much}</b>
                <span className={kind ? `swatch is-${kind}` : undefined}>{words}</span>
                <small className={than?.up ? 'up' : undefined}>{than?.words}</small>
            </div>
        ))}
    </div>
);

export const Picks = ({ names, on, onPick, label }) => (
    <div className="pick" role="group" aria-label={label}>
        {names.map((name, i) => (
            <button key={name} type="button" aria-pressed={i === on} onClick={() => onPick(i)}>{name}</button>
        ))}
    </div>
);

export const PeriodPicks = () => {
    const { picked, setPeriod } = useDash();
    return <Picks names={PERIODS} on={picked} onPick={setPeriod} label="Which days" />;
};

export const Nothing = ({ children }) => <p className="nothing">{children}</p>;

// The longest ones; what doesn't fit is one bar together.
const MOST_BARS = [4, 4, 6];
export const Bars = ({ list }) => {
    const { size } = useDash();
    if (!list.length) return <Nothing>Nobody yet</Nothing>;
    const most = MOST_BARS[size];
    const rest = list.slice(most - 1);
    const shown = list.length > most
        ? [...list.slice(0, most - 1), ['Other', rest.reduce((sum, [, much]) => sum + much, 0)]]
        : list;
    const top = Math.max(...shown.map(([, much]) => much));
    return (
        <ul className="bars">
            {shown.map(([name, much]) => (
                <li key={name}>
                    <span>{name}</span>
                    <b>{much}</b>
                    <u style={{ width: `${(much / top) * 100}%` }} />
                </li>
            ))}
        </ul>
    );
};

const STEPS = [1, 2, 5, 10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000, 2500, 5000];
const FEW_COLUMNS = 12;
// A chart of the period that is picked. bars has the parts of every bar, from below: { much },
// and if they are not all the same { kind } for the color and { name, says } for what the mouse
// is told on it (data-tip, Dashboard.js). words(much) says what a whole column is.
export const OverTime = ({ bars, words }) => {
    const { data, numbers, period } = useDash();
    const { names, labels, ends } = numbers.columns(period);
    const now = period ? names.length - 1 : data.hour;
    const isFew = names.length <= FEW_COLUMNS;
    const sums = bars.map((parts) => parts.reduce((sum, { much }) => sum + much, 0));
    const top = Math.max(...sums, 1);
    const step = STEPS.find((size) => size * 2 >= top * 0.9) || top;
    const share = (much) => `${(much / Math.max(top, step * 2)) * 100}%`;
    const most = sums.indexOf(top);
    const isTold = (i) => i === now || (isFew ? sums[i] > 0 : i === most);
    return (
        <div className={`chart${isFew ? ' few' : ''}`}>
            <div className="plot">
                {[2, 1, 0].map((n) => (
                    <u key={n} data-n={n * step} style={{ bottom: share(n * step) }} />
                ))}
                <div className="cols">
                    {names.map((column, i) => (
                        <i key={column} data-tip={`${words(sums[i])}\n${column}`}>
                            <s style={{ height: share(sums[i]) }}>
                                {isTold(i) ? <span>{sums[i]}</span> : null}
                                {bars[i].map(({ much, kind = i === now ? 'now' : 'plain', name, says }) => (
                                    <u
                                        key={`${kind} ${name}`}
                                        className={`is-${kind}`}
                                        style={{ flexGrow: much }}
                                        data-tip={name && `${name}\n${column}: ${says}`}
                                    />
                                ))}
                            </s>
                        </i>
                    ))}
                </div>
            </div>
            <div className="under">
                {(labels || ends).map((words) => <span key={words}>{words}</span>)}
            </div>
        </div>
    );
};

// Moves the page until all of a part can be seen, or its beginning if it is higher than the
// window. Whoever scrolls in the meantime takes over.
const GLIDE_MS = 700;
const LATE_MS = 34;
const TAKES_OVER = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
const glideTo = (part, from) => {
    const bar = document.querySelector('.dash header') || document.querySelector('.dash .tabs');
    const last = document.documentElement.scrollHeight - window.innerHeight;
    // Chrome goes back by itself, in one jump, to where the page was when this was open before.
    window.scrollTo(0, from);
    const way = Math.min(part.getBoundingClientRect().top - bar.offsetHeight, last - from);
    if (way <= 0) return;
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let before = 0;
    let passed = 0;
    const stop = () => {
        cancelAnimationFrame(frame);
        TAKES_OVER.forEach((name) => window.removeEventListener(name, stop));
    };
    const step = (now) => {
        // A frame that comes late makes it take longer, and not jump.
        if (before) passed += Math.min(now - before, LATE_MS);
        before = now;
        const done = isStill ? 1 : Math.min(passed / GLIDE_MS, 1);
        window.scrollTo(0, from + way * (0.5 - Math.cos(Math.PI * done) / 2));
        if (done < 1) frame = requestAnimationFrame(step);
        else stop();
    };
    TAKES_OVER.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    frame = requestAnimationFrame(step);
};

// Something that is only there when it is wanted. It stays open while the dashboard is. One that
// glides comes up as soon as it is opened.
export const Fold = ({
    name, sign, count, glides, children,
}) => {
    const { folds, setFold } = useDash();
    const id = useId();
    const isOpen = Boolean(folds[name]);
    const ref = useRef(null);
    const clickedAt = useRef(null);
    useLayoutEffect(() => {
        if (glides && isOpen && clickedAt.current !== null) glideTo(ref.current, clickedAt.current);
        clickedAt.current = null;
    }, [glides, isOpen]);
    const onClick = () => {
        clickedAt.current = window.scrollY;
        setFold(name, !isOpen);
    };
    return (
        <section className={`fold${isOpen ? ' is-open' : ''}`} ref={ref}>
            <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={onClick}>
                <h3>{name}{sign}</h3>
                <small>{count}</small>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.500 6l4.500 4.500L12.500 6" /></svg>
            </button>
            <div id={id} hidden={!isOpen}>{isOpen ? children : null}</div>
        </section>
    );
};

export const Yes = () => (
    <svg className="mark yes" viewBox="0 0 16 16" role="img" aria-label="Worked"><path d="M3 8.7l3.3 3.5L13 4.3" /></svg>
);
export const No = () => (
    <svg className="mark no" viewBox="0 0 16 16" role="img" aria-label="Did not work"><path d="M4 4l8 8M12 4l-8 8" /></svg>
);

// The check mark of the red grease pencil, with the rough edge it has everywhere (index.html).
export const Tick = () => (
    <svg className="tick" viewBox="0 0 48 48" aria-hidden="true">
        <path filter="url(#pencil-edge)" d="M4 27C9 31 14 37 17.500 44C23 30 33 14 45 4" />
    </svg>
);

// A code in the red digits of the Store.
export const Digits = ({ code, out }) => (
    <div className={`digits${out ? ' out' : ''}`} role="img" aria-label={spaced(code)}>
        {[...code].map((digit, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <svg key={i} viewBox="0 0 40 72">
                {Object.entries(PARTS).map(([name, points]) => (
                    <polygon key={name} points={points} className={LIT[digit].includes(name) ? 'lit' : undefined} />
                ))}
            </svg>
        ))}
    </div>
);

export const SeeAll = ({ count, shown, onOpen }) => (count > shown ? (
    <button type="button" className="link" onClick={onOpen}>See all {count} ›</button>
) : null);

// Everyone's code has no name.
export const ownerOf = (codes, one) => codes.find(({ code }) => code === one.code)?.name;

export const FileRows = ({ list }) => {
    const { data, open } = useDash();
    return (
        <ul className="list">
            {list.map((one) => (
                <li key={`${one.ticket} ${one.item}`}>
                    <button type="button" onClick={() => open({ kind: 'person', ticket: one.ticket })}>
                        <Picture id={one.item} />
                        <span className="who">
                            <b>{nameOf(one.item)}</b>
                            <small>{ownerOf(data.codes, one) || 'Someone'} in {one.place}</small>
                        </span>
                        <small className="end">{when(one.at, data.day)}</small>
                    </button>
                </li>
            ))}
        </ul>
    );
};

export const titleOf = (codes, one) => {
    const name = ownerOf(codes, one);
    if (one.typed) return 'Wrong code';
    if (!name) return 'Shared code';
    return one.refused ? `${name}'s code` : name;
};
export const hasWorked = (one) => !one.typed && !one.refused;
export const filesOf = (files, one) => files.filter(({ ticket }) => ticket && ticket === one.ticket);

const resultOf = (one, got) => {
    if (one.typed) return `typed ${spaced(one.typed)}`;
    if (one.refused) return REFUSED[one.refused]?.[0];
    if (got.length > 1) return `got ${got.length} files`;
    return got.length ? `got ${nameOf(got[0].item).split(',')[0]}` : 'no download yet';
};

export const TypedRows = ({ list }) => {
    const { data, numbers, period, open } = useDash();
    const files = numbers.files(period);
    return (
        <ul className="list">
            {list.map((one) => (
                <li key={`${one.at} ${one.visitor}`}>
                    <button type="button" onClick={() => open({ kind: 'person', at: one.at, visitor: one.visitor })}>
                        {hasWorked(one) ? <Yes /> : <No />}
                        <span className={`who${ownerOf(data.codes, one) ? '' : ' unknown'}`}>
                            <b>{titleOf(data.codes, one)}</b>
                            <small>{one.place} · {one.on.split(',')[0]}</small>
                        </span>
                        <span className="end">
                            <small>{when(one.at, data.day)}</small>
                            <small>{resultOf(one, filesOf(files, one))}</small>
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
};
