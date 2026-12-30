// The AIs that opened a page of the site (api/ai.mjs), by the name each gives itself.
import React from 'react';
import { ASKED, nameOfAi, whyItCame } from '../../utils/ais.mjs';
import { SIGNS } from './aiSigns';
import {
    Bars, Fold, Nothing, SeeAll, useDash,
} from './parts';
import { when } from './words';

const TITLE = 'AIs that opened the site';
const SHOWN = 12;
const nobody = <Nothing>No AI yet</Nothing>;

const Bug = () => (
    <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 6.300c2.200 0 3.400 1.400 3.400 3.500 0 2.600-1.400 4.500-3.400 4.500s-3.400-1.900-3.400-4.500c0-2.100 1.200-3.500 3.400-3.500zM8 8.600v5.500M5.900 6.500c-.1-1.700.7-2.700 2.100-2.700s2.200 1 2.100 2.700M6.700 3.900L5.600 2.200M9.300 3.900l1.100-1.700M4.900 8.300L2.500 7M4.600 10.600H1.900M5.300 12.600l-2.200 1.500M11.100 8.300L13.500 7M11.400 10.600h2.700M10.700 12.600l2.200 1.500" />
    </svg>
);

const Rows = ({ list }) => {
    const { data } = useDash();
    return (
        <ul className="list">
            {list.map(({ at, who, page }) => (
                <li key={`${at} ${who} ${page}`} className="ai">
                    <svg className={whyItCame(who) === ASKED ? 'asked' : undefined} viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[nameOfAi(who)]} /></svg>
                    <span className="who">
                        <b>{nameOfAi(who)}</b>
                        <small>{whyItCame(who)}</small>
                    </span>
                    <span className="end">
                        <small>{when(at, data.day)}</small>
                        <small>opened {page}</small>
                    </span>
                </li>
            ))}
        </ul>
    );
};

export function AllAis() {
    const { numbers, period } = useDash();
    const { much, visits } = numbers.ais(period);
    const more = much - visits.length;
    return (
        <div>
            <h3>{TITLE}</h3>
            {much ? <Rows list={visits} /> : nobody}
            {more ? <Nothing>And {more} more, too many to list.</Nothing> : null}
        </div>
    );
}

function Ais() {
    const { numbers, period, open } = useDash();
    const { much, counts, visits } = numbers.ais(period);
    return (
        <Fold name={TITLE} sign={<Bug />} count={much} glides>
            {much ? (
                <>
                    <div className="two three">
                        <div>
                            <h3>Which AI</h3>
                            <Bars list={numbers.countBy(counts, ({ who }) => nameOfAi(who))} />
                        </div>
                        <div>
                            <h3>Why it came</h3>
                            <Bars list={numbers.countBy(counts, ({ who }) => whyItCame(who))} />
                        </div>
                        <div>
                            <h3>What it opened</h3>
                            <Bars list={numbers.countBy(counts, ({ page }) => page)} />
                        </div>
                    </div>
                    <Rows list={visits.slice(0, SHOWN)} />
                    <SeeAll count={much} shown={SHOWN} onOpen={() => open({ kind: 'ais' })} />
                </>
            ) : nobody}
        </Fold>
    );
}

export default Ais;
