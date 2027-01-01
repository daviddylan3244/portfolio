import React, { useState } from 'react';
import Ais from './Ais';
import {
    Bars, Figures, Nothing, OverTime, Picks, Picture, Tick, useDash,
} from './parts';
import Visits from './Visits';
import { nameOf, plural } from './words';

const PHOTOS_SHOWN = [6, 6, 12];
const RANKS = ['Most opened', 'Longest look'];
const PAGES = ['Photography', 'Design Work', 'Resume', 'Store'];

const lookOf = ({ seconds, opened }) => Math.round(seconds / opened);
export const rankPhotos = (photos, byLook) => {
    const much = byLook ? lookOf : ({ opened }) => opened;
    return photos.map((photo) => ({ ...photo, much: much(photo) }))
        .filter((photo) => photo.much > 0)
        .sort((one, other) => other.much - one.much || other.opened - one.opened);
};

function Stats() {
    const {
        data, numbers, size, period, goTo, open,
    } = useDash();
    const [rank, setRank] = useState(0);
    const visitors = numbers.visitors(period);
    const opened = numbers.opened(period);
    const photos = rankPhotos(numbers.photos(period), rank === 1).slice(0, PHOTOS_SHOWN[size]);
    const pages = numbers.pages(period);
    const store = [
        [numbers.inCarts(period).much, 'put in carts', 1],
        [numbers.codesTyped(period).much, 'codes typed', 2],
        [numbers.downloads(period).much, 'downloads', 1],
    ];

    return (
        <div className="page stats">
            <Figures
                list={[
                    [data.here, 'on the site now'],
                    [visitors.much, 'visitors', visitors.than],
                    [opened.much, 'photos opened', opened.than],
                ]}
            />
            <div className="top-photos">
                <div className="row">
                    <h3>Top photos</h3>
                    <Picks names={RANKS} on={rank} onPick={setRank} label="Top photos by" />
                </div>
                {photos.length ? (
                    <div className="photos">
                        {photos.map(({ number, much }, i) => (
                            <button key={number} type="button" onClick={() => open({ kind: 'thing', id: `photo-${number}` })}>
                                <Picture id={`photo-${number}`} />
                                <span>
                                    {nameOf(`photo-${number}`)}
                                    {i ? null : <Tick />}
                                    <b>{much}{rank ? ' sec' : 'x'}</b>
                                </span>
                            </button>
                        ))}
                    </div>
                ) : <Nothing>No photo was opened yet.</Nothing>}
            </div>
            <div className="in-store">
                <h3>Store</h3>
                <div className="figures store">
                    {store.map(([much, words, tab]) => (
                        <button key={words} type="button" onClick={() => goTo(tab)}>
                            <b>{much}</b>
                            <span>{words} ›</span>
                        </button>
                    ))}
                </div>
            </div>
            <div className="time">
                <h3>Visitors per {numbers.columns(period).per}</h3>
                <OverTime bars={numbers.visitorsOverTime(period)} words={(much) => plural(much, 'visitor')} />
            </div>
            <div className="two">
                <div>
                    <h3>Where they come from</h3>
                    <Bars list={numbers.from(period)} />
                </div>
                <div>
                    <h3>What they open</h3>
                    <Bars list={PAGES.filter((name) => pages[name]).map((name) => [name, pages[name]])} />
                </div>
            </div>
            <Visits />
            <Ais />
        </div>
    );
}

export default Stats;
