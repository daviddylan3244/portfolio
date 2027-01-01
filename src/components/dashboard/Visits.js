// Everyone who visited the site, one line for every visit, and what was done in one of them.
import React from 'react';
import { clockOf } from '../../utils/days.mjs';
import { photoId } from '../../utils/storeItems';
import { MONTH } from './numbers';
import {
    Nothing, Picture, SeeAll, hasWorked, ownerOf, useDash,
} from './parts';
import { nameOf, plural, when } from './words';

const TITLE = 'Who visited';
const SHOWN = 12;
const MINUTE_MS = 60 * 1000;
const NO_PLACE = 'City not saved';

const isIn = (visit, { at, visitor }) => visitor === visit.visitor && at >= visit.at && at <= visit.last;
const opened = ({ did }) => did.filter(([, kind]) => kind === 'open').length;
const stayed = ({ at, last }) => {
    const minutes = Math.round((last - at) / MINUTE_MS);
    return minutes ? plural(minutes, 'minute') : 'under a minute';
};
// Only who typed a code of their own has a name.
const nameIn = (data, codes, { visitor }) => {
    const typed = codes.find((one) => one.visitor === visitor && hasWorked(one) && ownerOf(data.codes, one));
    return typed && ownerOf(data.codes, typed);
};

const Rows = ({ list }) => {
    const {
        data, numbers, period, open,
    } = useDash();
    const codes = numbers.codes(period);
    return (
        <ul className="list">
            {list.map((one) => {
                const name = nameIn(data, codes, one);
                const place = one.place || NO_PLACE;
                const photos = opened(one);
                return (
                    <li key={`${one.at} ${one.visitor}`}>
                        <button type="button" onClick={() => open({ kind: 'visit', at: one.at, visitor: one.visitor })}>
                            <span className="who">
                                <b>{name || place}</b>
                                <small>{[name && place, one.on?.split(',')[0], one.from].filter(Boolean).join(' · ')}</small>
                            </span>
                            <span className="end">
                                <small>{when(one.at, data.day)}</small>
                                <small>{[stayed(one), photos && plural(photos, 'photo')].filter(Boolean).join(' · ')}</small>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
};

export function AllVisits() {
    const { numbers, period } = useDash();
    const visits = numbers.visits(period);
    const listed = visits.filter(({ again }) => !again).length;
    const more = numbers.visitors(period).much - listed;
    return (
        <div>
            <h3>{TITLE}</h3>
            {visits.length ? <Rows list={visits} /> : <Nothing>Nobody yet</Nothing>}
            {more > 0 ? <Nothing>And {more} more, who were only counted.</Nothing> : null}
        </div>
    );
}

const PAGE_WORDS = { Home: 'Opened the home page' };
const SAYS = {
    page: (name) => ({ words: PAGE_WORDS[name] || `Opened ${name}` }),
    open: (number, seconds) => ({
        words: `Opened ${nameOf(photoId(number))}`, more: seconds && `looked at it for ${seconds} sec`, id: photoId(number),
    }),
    cart: (id) => ({ words: `Put ${nameOf(id)} in the cart`, id }),
};

// One visit, step by step.
export function Visit({ at, visitor }) {
    const { data, numbers, period } = useDash();
    const known = Math.max(period, MONTH);
    const one = numbers.visits(known).find((other) => other.at === at && other.visitor === visitor);
    if (!one) return <Nothing>This is longer ago. Pick Year to see it.</Nothing>;

    const codes = numbers.codes(known);
    const name = nameIn(data, codes, one);
    const facts = [
        ['Where', one.place || NO_PLACE],
        ['Came', when(one.at, data.day)],
        ['Stayed', `${stayed(one)}, until ${clockOf(one.last)}`],
        ['On', one.on || 'not saved'],
        ['Came from', one.from],
    ];
    const steps = [
        ...one.did.map(([time, kind, what, seconds]) => ({ time, ...SAYS[kind](what, seconds) })),
        ...codes.filter((code) => isIn(one, code)).map((code) => ({
            time: code.at, words: hasWorked(code) ? 'Typed a code that worked' : 'Typed a code that didn\'t work',
        })),
        ...numbers.files(known).filter((file) => isIn(one, file)).map(({ at: time, item }) => ({
            time, words: `Downloaded ${nameOf(item)}`, id: item,
        })),
    ].sort((first, second) => first.time - second.time);

    return (
        <div className="grow person">
            <h3 className="title">{name || one.place || NO_PLACE}</h3>
            <dl>
                {facts.map(([what, words]) => <div key={what}><dt>{what}</dt><dd>{words}</dd></div>)}
            </dl>
            <h3>What they did</h3>
            <ul className="steps">
                {steps.map(({
                    time, words, more, id,
                }, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <li key={i}>
                        <small>{clockOf(time)}</small>
                        <span>{words}{more ? <small>{more}</small> : null}</span>
                        {id ? <Picture id={id} /> : null}
                    </li>
                ))}
            </ul>
            {one.more ? <Nothing>And {one.more} more.</Nothing> : null}
            {one.again ? <p className="note">They were here before on the same day.</p> : null}
            <p className="note">The city is a guess from their internet connection.</p>
        </div>
    );
}

function Visits() {
    const { numbers, period, open } = useDash();
    const visits = numbers.visits(period);
    return (
        <section className="visits">
            <h3>{TITLE}</h3>
            {visits.length ? <Rows list={visits.slice(0, SHOWN)} /> : <Nothing>Nobody yet</Nothing>}
            <SeeAll count={visits.length} shown={SHOWN} onOpen={() => open({ kind: 'visits' })} />
        </section>
    );
}

export default Visits;
