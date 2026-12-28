import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { PILE_ASPECT, fromTop, pushPile } from '../utils/pileLayout';
import '../styles/FolderPages.css';

// Two kinds of pages a folder has besides its single designs: an index on the
// first left page, and a project with its pictures as polaroids. All of it is
// sized by the page, so that the small page and the enlarged one are the same
// picture, and one grows straight into the other.

export const pileSize = (areaW, areaH) => {
    const w = Math.min(areaW, areaH * PILE_ASPECT);
    return { w, h: w / PILE_ASPECT };
};

// Puts a picture on show once it can be drawn at once, without a white blink.
export const whenDrawable = (event, show) => {
    const decoding = event.currentTarget.decode?.();
    if (decoding) decoding.then(show, show);
    else show();
};

// Which polaroid lies on which, the top one last. The one that was up last
// stays on top, in the small folder and in the enlarged one.
const orders = new Map();
const watchers = new Set();
const watchOrders = (tell) => {
    watchers.add(tell);
    return () => watchers.delete(tell);
};
const putOnTop = (name, order, index) => {
    if (order[order.length - 1] === index) return;
    orders.set(name, [...order.filter((i) => i !== index), index]);
    watchers.forEach((tell) => tell());
};

// Under the full picture lies the one of the small folder, which is there at
// once, and over that a sharper one as soon as it has come.
function PolaroidPhoto({ print, big, load, moving }) {
    const [ready, setReady] = useState(false);
    const under = big && print.page ? [print.page, print.small] : [print.small];
    return (
        <span className="design-pola-photo" style={{ backgroundImage: under.map((src) => `url("${src}")`).join(', ') }}>
            {load ? (
                <img
                    className={ready && !moving ? 'is-ready' : undefined}
                    src={print.src}
                    alt={print.alt}
                    draggable={false}
                    decoding="async"
                    onLoad={(event) => whenDrawable(event, () => setReady(true))}
                />
            ) : null}
        </span>
    );
}

const percent = (part) => `${Math.round(part * 10000) / 100}%`;

// In the enlarged folder a mouse brings up the polaroid it is on, and in a small
// one it only puts it on top of the others. While the description is up they lie
// still, until a click on one puts that away and brings the polaroid up. A
// finger, or a click on a phone, brings one up, and the next one lets it down
// again, or brings up another one that shows behind it.
// big: in the enlarged folder. tap: on a phone. still: on its way up or down,
// when nothing on it reacts. away: its page is not on show. picked: in the
// enlarged folder, what lets the picked one down. floor: how far down there is
// room above the description, while that is up. onPicked hears that a click or a
// finger brought one up, and onHold whether the mouse is on one of them.
export function Pile({ name, prints, layout, style, big = false, tap = false, load = false, still = false, closing = false, away = false, picked, floor, onPicked, onHold }) {
    const order = useSyncExternalStore(watchOrders, () => orders.get(name)) || layout.order;
    const isPushed = floor !== undefined;
    const lying = useMemo(() => pushPile(layout, floor, tap), [layout, floor, tap]);
    const [up, setUp] = useState(-1);
    const [isPicked, setPicked] = useState(false);
    const downRef = useRef(null);
    const pileRef = useRef(null);
    // Where the mouse was when the enlarged page last changed under it. That alone
    // brings none up: the mouse has to move.
    const restRef = useRef(null);

    useLayoutEffect(() => {
        restRef.current = big ? {} : null;
    }, [big, still, away, isPushed]);

    const isResting = useCallback(({ clientX: x, clientY: y }) => {
        const at = restRef.current;
        if (!at) return false;
        if (at.x === undefined) Object.assign(at, { x, y });
        if (Math.hypot(x - at.x, y - at.y) < 4) return true;
        restRef.current = null;
        return false;
    }, []);

    const letDown = useCallback(() => {
        setUp(-1);
        setPicked(false);
        if (picked?.current === letDown) picked.current = null;
    }, [picked]);

    const bringUp = (index) => {
        setUp(index);
        putOnTop(name, order, index);
    };

    const onMouse = (index) => (event) => {
        if (tap || isPushed || event.pointerType !== 'mouse' || isResting(event)) return;
        if (big) bringUp(index);
        else putOnTop(name, order, index);
        onHold?.(true);
    };

    const onLeave = (event) => {
        if (tap || event.pointerType !== 'mouse' || isResting(event)) return;
        letDown();
        onHold?.(false);
    };

    useEffect(() => {
        if (closing || away || isPushed) letDown();
    }, [closing, away, isPushed, letDown]);

    // The one a click brought up may have gone from under the mouse. It goes down
    // when the mouse moves beside them.
    useEffect(() => {
        if (tap || isPicked || up < 0) return undefined;
        const onMove = (event) => {
            if (event.pointerType !== 'mouse' || pileRef.current.contains(event.target)) return;
            if (!isResting(event)) letDown();
        };
        document.addEventListener('pointermove', onMove);
        return () => document.removeEventListener('pointermove', onMove);
    }, [tap, isPicked, up, isResting, letDown]);

    const onPick = (index) => (event) => {
        event.stopPropagation();
        // A finger that comes down right beside a polaroid still means it: the
        // browser sends the click here, with a place of its own, and on some
        // phones without the touch. So a drag is what the finger itself did.
        const { touch = true, dragged = false } = downRef.current || {};
        downRef.current = null;
        const byKey = event.detail === 0;
        if (!byKey && dragged) return;
        const byMouse = !tap && !touch && !byKey;
        if (byMouse && !isPushed) return;
        if (up === index && (byKey || isPicked)) {
            letDown();
            return;
        }
        picked.current?.();
        bringUp(index);
        if (!byMouse) {
            setPicked(true);
            picked.current = letDown;
        }
        onPicked?.();
    };

    const Zone = big ? 'button' : 'span';
    return (
        <span
            ref={pileRef}
            className={[
                'design-pile',
                big ? 'is-big' : '',
                still ? 'is-still' : '',
                isPicked ? 'is-picked' : '',
                isPushed ? 'is-pushed' : '',
            ].filter(Boolean).join(' ')}
            style={style}
            onPointerDown={(event) => {
                downRef.current = { x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' };
            }}
            onPointerUp={(event) => {
                const down = downRef.current;
                if (down) down.dragged = Math.hypot(event.clientX - down.x, event.clientY - down.y) > 10;
            }}
            onPointerLeave={onLeave}
        >
            {prints.map((print, index) => {
                const { ratio, unit, up: toUp, upOnPhone } = layout.prints[index];
                const top = tap ? upOnPhone : toUp;
                const { x, y, w, turn } = lying[index];
                return (
                    <span
                        key={print.src}
                        className={`design-pola${up === index ? ' is-up' : ''}`}
                        style={{
                            top: `${fromTop(top.y).toFixed(2)}%`,
                            left: percent(top.x),
                            width: percent(top.w),
                            aspectRatio: ratio.toFixed(4),
                            '--unit': `${(unit * 100).toFixed(3)}cqw`,
                            '--shape': print.aspect.toFixed(4),
                            '--dx': percent((x - top.x) / top.w),
                            '--dy': percent((y - top.y) / top.h),
                            '--turn': `${turn}deg`,
                            '--rest': (w / top.w).toFixed(4),
                            // Over the spots of the others, so only what still shows
                            // of them brings another one up.
                            zIndex: up === index ? 60 : order.indexOf(index) + 1,
                        }}
                        onClick={big ? onPick(index) : undefined}
                    >
                        <PolaroidPhoto print={print} big={big} load={big && load} moving={still && !closing} />
                        {print.title ? <span className="design-pola-words">{print.title}</span> : null}
                    </span>
                );
            })}
            {prints.map((print, index) => {
                const { ratio, x, y, w, turn } = lying[index];
                return (
                    <Zone
                        key={print.src}
                        {...(big ? {
                            type: 'button',
                            'aria-label': `Enlarge ${print.alt}`,
                            'aria-pressed': up === index,
                            tabIndex: still || away ? -1 : undefined,
                            onClick: onPick(index),
                        } : null)}
                        className="design-pile-zone"
                        style={{
                            left: percent(x),
                            top: `${fromTop(y).toFixed(2)}%`,
                            width: percent(w),
                            aspectRatio: ratio.toFixed(4),
                            '--turn': `${turn}deg`,
                            zIndex: 30 + order.indexOf(index),
                        }}
                        onPointerEnter={onMouse(index)}
                        onPointerMove={onMouse(index)}
                    />
                );
            })}
        </span>
    );
}

const INDEX_ROWS = 6;
// Stamped by hand, so never quite straight. A page and its row in the index
// have the same stamp.
const STAMP_TURNS = [5, -6, 4, -3];
const stampTurn = (page) => ({ '--turn': `${STAMP_TURNS[(page - 1) % STAMP_TURNS.length]}deg` });

// The number in the top right corner of a page. A click on it leads back to the
// index. onBack: in the enlarged folder, where it is a button. onHold: in the
// small one, where the folder itself looks whether it was clicked.
export function PageNumber({ page, onBack, onHold, hidden = false }) {
    const Tag = onBack ? 'button' : 'span';
    return (
        <Tag
            className={`design-page-no${onBack || onHold ? ' is-back' : ''}`}
            style={stampTurn(page)}
            {...(onBack ? {
                type: 'button',
                'aria-label': `Page ${page}, back to the index`,
                tabIndex: hidden ? -1 : undefined,
                onClick: (event) => {
                    event.stopPropagation();
                    onBack();
                },
            } : { 'aria-hidden': true })}
            onPointerEnter={(event) => event.pointerType === 'mouse' && onHold?.(true)}
            onPointerLeave={(event) => event.pointerType === 'mouse' && onHold?.(false)}
        >
            {page}
        </Tag>
    );
}

// rows: { goTo, title, page }. onPick: in the enlarged folder, where a row is a
// button. In the small one the folder itself looks at which row was clicked.
export function IndexPage({ rows, onPick, still = false, onHold }) {
    const Row = onPick ? 'button' : 'span';
    const blank = Math.max(0, INDEX_ROWS - rows.length);
    return (
        <span className={`design-index${still ? ' is-still' : ''}`}>
            <PageNumber page={1} />
            <span className="design-index-title">Index</span>
            <span
                className="design-index-board"
                onPointerEnter={(event) => event.pointerType === 'mouse' && onHold?.(true)}
                onPointerLeave={(event) => event.pointerType === 'mouse' && onHold?.(false)}
            >
                <span className="design-index-row is-head">
                    <span>No.</span>
                    <span>Design</span>
                    <span>Page</span>
                </span>
                {rows.map(({ goTo, title, page }, index) => (
                    <Row
                        key={title}
                        className="design-index-row is-entry"
                        data-goto={goTo}
                        {...(onPick ? {
                            type: 'button',
                            'aria-label': `${title}, page ${page}`,
                            onClick: (event) => {
                                event.stopPropagation();
                                onPick(goTo);
                            },
                        } : null)}
                    >
                        <span>{index + 1}</span>
                        <span className="design-index-name"><span>{title}</span></span>
                        <span>
                            <span className="design-index-stamp" style={stampTurn(page)}>{page}</span>
                        </span>
                    </Row>
                ))}
                {Array.from({ length: blank }, (_, index) => (
                    <span key={index} className="design-index-row"><span /><span /><span /></span>
                ))}
            </span>
        </span>
    );
}
