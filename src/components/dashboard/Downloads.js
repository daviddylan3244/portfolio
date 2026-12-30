import React, { useState } from 'react';
import { kindOf } from '../../utils/codeRules.mjs';
import {
    FileRows, Figures, Nothing, OverTime, Picture, SeeAll, useDash,
} from './parts';
import {
    isApp, listed, nameOf, plural, systemOf,
} from './words';

// So many files and things of the Store, for every size of the page.
const SHOWN = [[7, 5], [8, 10], [12, 16]];
const COLUMNS = [['cart', 'in cart'], ['tried', 'tried'], ['got', 'got it']];

const sorted = (list, by) => [...list].sort((one, other) => (
    other[by] - one[by] || other.cart - one.cart || other.tried - one.tried || other.got - one.got
));

function ThingRows({ list, long }) {
    const { open } = useDash();
    return (
        <tbody>
            {list.map((one) => (
                <tr key={one.id}>
                    <td>
                        <button type="button" onClick={() => open({ kind: 'thing', id: one.id })}>
                            <Picture id={one.id} />
                            {long && isApp(one.id)
                                ? <span>Photo Sorter<small>for {systemOf(one.id)}</small></span>
                                : <span>{nameOf(one.id)}</span>}
                        </button>
                    </td>
                    {COLUMNS.map(([key]) => <td key={key} className={one[key] ? undefined : 'none'}>{one[key]}</td>)}
                </tr>
            ))}
        </tbody>
    );
}

// Everything they want, on a page of its own.
export function Wanted() {
    const { numbers, period } = useDash();
    const [by, setBy] = useState('cart');
    return (
        <table className="goods all">
            <thead>
                <tr>
                    <th>Everything they want</th>
                    {COLUMNS.map(([key, name]) => (
                        <th key={key} aria-sort={key === by ? 'descending' : undefined}>
                            <button type="button" onClick={() => setBy(key)}>{name}</button>
                        </th>
                    ))}
                </tr>
            </thead>
            <ThingRows list={sorted(numbers.wanted(period), by)} long />
        </table>
    );
}

export function AllFiles() {
    const { numbers, period } = useDash();
    const files = numbers.files(period);
    return (
        <div>
            <h3>Everything downloaded</h3>
            {files.length ? <FileRows list={files} /> : <Nothing>Nothing was downloaded.</Nothing>}
        </div>
    );
}

// What a month has for free, in MB. Photo Sorter comes from the locked storage, which has its own.
// Photos are files of the site, so they take from what the whole site has; a large one is about
// so big.
const SITE_FREE = 100 * 1000;
const PHOTO_MB = 1.1;

const Level = ({ name, mb, free }) => (
    <div>
        <div className="row">
            <h3>{name}</h3>
            <span className="dim">
                {mb < 100 ? `${Math.round(mb)} MB` : (mb / 1000).toFixed(1)} of {free / 1000} GB used
            </span>
        </div>
        <div className="level"><u style={{ width: mb ? `clamp(4px, ${(mb / free) * 100}%, 100%)` : 0 }} /></div>
    </div>
);

const KINDS = [['photos', 'photos'], ['design', 'designs'], ['software', 'software']];

// What a part of the chart is: "Photo 142, Photo 14, Photo 29 and 5 more"
const NAMED = 3;
const tell = (kind, files) => {
    const items = [...new Set(files.map(({ item }) => item))];
    if (kind === 'software') return `Photo Sorter for ${listed(items.map(systemOf))}`;
    const rest = items.length - NAMED;
    const names = items.slice(0, rest > 0 ? NAMED : undefined).map(nameOf);
    return listed(rest > 0 ? [...names, `${rest} more`] : names);
};

function Downloads() {
    const {
        data, numbers, size, period, open,
    } = useDash();
    const files = numbers.files(period);
    const bars = numbers.split(period, files, ({ item }) => kindOf(item)).map((sorts) => (
        KINDS.flatMap(([kind, name]) => sorts.filter(([one]) => kindOf(one.item) === kind).map((some) => ({
            kind,
            much: some.length,
            name: `${name[0].toUpperCase()}${name.slice(1)}: ${some.length}`,
            says: tell(kind, some),
        })))
    ));
    const wanted = sorted(numbers.wanted(period), 'cart');
    const { mb, free } = data.storage;
    const [filesShown, thingsShown] = SHOWN[size];
    return (
        <div className="page downloads">
            <Figures
                even
                list={KINDS.map(([kind, name]) => {
                    const { much, than } = numbers.downloads(period, kind);
                    return [much, name, than, kind];
                })}
            />
            <div className="time">
                <h3>Downloads per {numbers.columns(period).per}</h3>
                <OverTime bars={bars} words={(much) => plural(much, 'download')} />
            </div>
            <div className="grow everything">
                <h3>Everything downloaded</h3>
                {files.length ? <FileRows list={files.slice(0, filesShown)} /> : <Nothing>Nothing was downloaded.</Nothing>}
                <SeeAll count={files.length} shown={filesShown} onOpen={() => open({ kind: 'files' })} />
            </div>
            <div className="wanted">
                {wanted.length ? (
                    <table className="goods">
                        <thead>
                            <tr>
                                <th>What they want from the Store</th>
                                {COLUMNS.map(([key, name]) => <th key={key}>{name}</th>)}
                            </tr>
                        </thead>
                        <ThingRows list={wanted.slice(0, thingsShown)} />
                    </table>
                ) : (
                    <>
                        <h3>What they want from the Store</h3>
                        <Nothing>Nobody put anything in the cart.</Nothing>
                    </>
                )}
                <SeeAll count={wanted.length} shown={thingsShown} onOpen={() => open({ kind: 'wanted' })} />
            </div>
            <div className="free">
                <Level name="Photo Sorter downloads this month" mb={mb} free={free} />
                <Level name="Photo downloads this month" mb={numbers.photosThisMonth * PHOTO_MB} free={SITE_FREE} />
            </div>
        </div>
    );
}

export default Downloads;
