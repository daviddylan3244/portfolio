import React from 'react';
import { Bars, OverTime, useDash } from './parts';
import { rankPhotos } from './Stats';
import { bigPictureOf, isApp, nameOf } from './words';

const often = (much) => ({ 0: 'not once', 1: 'once' }[much] || `${much} times`);

// One photo or one thing of the Store.
function Thing({ id }) {
    const { numbers, period } = useDash();
    const number = id.split('-')[1];
    const photos = rankPhotos(numbers.photos(period));
    const photo = photos.find((one) => one.number === number);
    const wanted = numbers.wanted(period).find((one) => one.id === id) || { cart: 0, tried: 0, got: 0 };
    const over = isApp(id) ? numbers.over(period, 'carts', id) : numbers.over(period, 'photos', number);
    const facts = [
        ...(isApp(id) ? [] : [
            [photo?.opened || 0, 'times opened'],
            [photo ? `1 in ${Math.max(Math.round(photo.seen / photo.by), 1)}` : 'nobody', 'who saw it opened it'],
            [photo ? `${Math.round(photo.seconds / photo.opened)} sec` : '0 sec', 'average look'],
        ]),
        [wanted.cart, 'put it in the cart'],
        [wanted.tried, 'tried a code for it'],
        [wanted.got, 'got the file'],
    ];
    return (
        <div className="grow spread">
            <img className="big-photo" src={encodeURI(bigPictureOf(id))} alt="" />
            <div className="name">
                <h3>{nameOf(id)}</h3>
                <span className="dim">{photo ? `number ${photos.indexOf(photo) + 1} of all your photos` : ''}</span>
            </div>
            <ul className="facts">
                {facts.map(([much, words]) => <li key={words}><b>{much}</b>{words}</li>)}
            </ul>
            <div>
                <h3>{isApp(id) ? 'Put in the cart' : 'Opened'} per {numbers.columns(period).per}</h3>
                <OverTime bars={over.time} words={(much) => `${isApp(id) ? 'Put in the cart' : 'Opened'} ${often(much)}`} />
            </div>
            <div>
                <h3>Where these people came from</h3>
                <Bars list={over.from} />
            </div>
        </div>
    );
}

export default Thing;
