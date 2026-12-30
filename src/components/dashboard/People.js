import React from 'react';
import { clockOf } from '../../utils/days.mjs';
import { MONTH } from './numbers';
import {
    Bars, Figures, Fold, Nothing, OverTime, Picture, SeeAll, TypedRows, filesOf, hasWorked, ownerOf, titleOf, useDash,
} from './parts';
import {
    REFUSED, nameOf, plural, spaced, when,
} from './words';

const SHOWN = 12;
const MINUTE_MS = 60 * 1000;

export function AllCodes() {
    const { numbers, period } = useDash();
    const codes = numbers.codes(period);
    return (
        <div>
            <h3>Everyone who typed a code</h3>
            {codes.length ? <TypedRows list={codes} /> : <Nothing>Nobody typed a code.</Nothing>}
        </div>
    );
}

// One try with a code, found by its download or by who typed it when.
export function Person({ ticket, at, visitor }) {
    const {
        data, numbers, period, open,
    } = useDash();
    const known = Math.max(period, MONTH);
    const codes = numbers.codes(known);
    const one = codes.find((other) => (ticket ? other.ticket === ticket : other.at === at && other.visitor === visitor));
    if (!one) return <Nothing>This is longer ago. Pick Year to see it.</Nothing>;

    const got = filesOf(numbers.files(known), one);
    // Newest first, so the last one of those after it came next.
    const later = codes.filter((other) => (
        other.visitor && other.visitor === one.visitor && other.at > one.at && hasWorked(other)
    )).at(-1);
    const code = one.code ? (
        <button type="button" className="link" onClick={() => open({ kind: 'key', code: one.code })}>{spaced(one.code)} ›</button>
    ) : (one.typed && spaced(one.typed)) || 'the one everyone has';
    const facts = [
        ['Where', one.place],
        ['When', when(one.at, data.day)],
        ['On', one.on],
        ['Came from', one.from],
        [one.typed ? 'They typed' : 'Code', code],
    ];
    const minutes = later && Math.max(Math.round((later.at - one.at) / MINUTE_MS), 1);
    const note = (one.refused && `Nothing opened. ${REFUSED[one.refused]?.[1]}`)
        || (one.typed && (later
            ? `The same visitor got it right ${minutes === 1 ? 'a minute' : `${minutes} minutes`} later.`
            : 'They haven\'t typed a right one, so they may still want it.'))
        || (!got.length && 'The code was right, but they haven\'t downloaded anything yet.');

    return (
        <div className="grow person">
            <h3 className="title">{titleOf(data.codes, one)}</h3>
            <dl>
                {facts.map(([name, words]) => <div key={name}><dt>{name}</dt><dd>{words}</dd></div>)}
            </dl>
            <h3>In their cart</h3>
            <ul className="cart">
                {one.cart.map((id) => {
                    const file = got.find(({ item }) => item === id);
                    return (
                        <li key={id}>
                            <Picture id={id} />
                            <span>{nameOf(id)}<small>{file ? `downloaded at ${clockOf(file.at)}` : 'not downloaded'}</small></span>
                        </li>
                    );
                })}
            </ul>
            {note ? <p className="note">{note}</p> : null}
            {later && !hasWorked(one) ? (
                <button type="button" className="link" onClick={() => open({ kind: 'person', at: later.at, visitor: later.visitor })}>
                    Open {titleOf(data.codes, later)} ›
                </button>
            ) : null}
            <p className="note">The city is a guess from their internet connection.</p>
        </div>
    );
}

const whyNot = (one) => (one.typed ? 'wrong code' : REFUSED[one.refused]?.[0] || 'other reason');
const placeOf = ({ place }) => place;

// What a part of the chart is: the codes that were typed in one place.
const tell = (codes, some) => {
    const [one, ...more] = some;
    if (more.length) return `${some.length} codes ${hasWorked(one) ? 'worked' : 'didn\'t work'}`;
    if (one.typed) return 'wrong code';
    const name = ownerOf(codes, one);
    const code = name ? `${name}'s code` : 'shared code';
    return hasWorked(one) ? `${code} worked` : `${code} didn't work (${whyNot(one)})`;
};
// More places than these in one column are one part together.
const MOST_PLACES = 9;
const partsOf = (codes, kind, places) => {
    const rest = places.slice(MOST_PLACES - 1);
    const [shown, others] = rest.length > 1 ? [places.slice(0, MOST_PLACES - 1), rest] : [places, []];
    const part = (name, some) => ({
        kind, name, much: some.length, says: tell(codes, some),
    });
    return [
        ...shown.map((some) => part(some[0].place, some)),
        ...(others.length ? [part(`${others.length} other places`, others.flat())] : []),
    ];
};

function People() {
    const {
        data, numbers, period, open,
    } = useDash();
    const codes = numbers.codes(period);
    const right = codes.filter(hasWorked);
    const failed = codes.filter((one) => !hasWorked(one));
    const reasons = numbers.countBy(failed, whyNot);
    const failedPlaces = numbers.split(period, failed, placeOf);
    const bars = numbers.split(period, right, placeOf).map((places, i) => [
        ...partsOf(data.codes, 'worked', places),
        ...partsOf(data.codes, 'failed', failedPlaces[i]),
    ]);
    return (
        <div className="page people">
            <Figures
                list={[
                    [codes.length, codes.length === 1 ? 'code typed' : 'codes typed', numbers.codesTyped(period).than],
                    [right.length, 'worked', null, 'worked'],
                    [failed.length, 'didn\'t work', null, 'failed'],
                ]}
            />
            <div className="time">
                <h3>Codes typed per {numbers.columns(period).per}</h3>
                <OverTime bars={bars} words={(much) => `${plural(much, 'code')} typed`} />
            </div>
            <div className="two three">
                <div>
                    <h3>Where they were</h3>
                    <Bars list={numbers.peopleBy(codes, placeOf)} />
                </div>
                <div>
                    <h3>What they used</h3>
                    <Bars list={numbers.peopleBy(codes, ({ on }) => on.split(',')[0])} />
                </div>
                <div>
                    <h3>Why it didn't work</h3>
                    {reasons.length ? <Bars list={reasons} /> : <Nothing>Every code worked</Nothing>}
                </div>
            </div>
            <Fold name="Who typed a code, and where" count={codes.length}>
                {codes.length ? <TypedRows list={codes.slice(0, SHOWN)} /> : <Nothing>Nobody typed a code.</Nothing>}
                <SeeAll count={codes.length} shown={SHOWN} onOpen={() => open({ kind: 'codes' })} />
            </Fold>
        </div>
    );
}

export default People;
