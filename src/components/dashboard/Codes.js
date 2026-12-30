import React, { useEffect, useId, useRef, useState } from 'react';
import { filesLeft } from '../../utils/codeRules.mjs';
import { isGroup } from '../../utils/photoGroups.mjs';
import { MONTH } from './numbers';
import {
    Digits, Figures, No, Nothing, Picks, Picture, Yes, hasWorked, useDash,
} from './parts';
import { thingFor } from './things';
import {
    REFUSED, capital, messageFor, nameOf, opensWords, spaced, stateOf, timeLeft, untilWords, when,
} from './words';

const COPIED_MS = 1600;

const takenBy = (key) => Object.keys(key.taken).length;
const wasUsed = (key) => Object.keys(key.usedOn).length > 0;

const Forever = () => (
    <svg viewBox="0 0 22 16">
        <path d="M11 8C9 5 7.500 3.800 5.500 3.800a4.200 4.200 0 0 0 0 8.400C7.500 12.200 9 11 11 8s3.500-4.200 5.500-4.200a4.200 4.200 0 0 1 0 8.400C14.500 12.200 13 11 11 8z" />
    </svg>
);

// A small frame of film for every file it is good for, up to five.
const FRAMES = 5;
function Frames({ left, of }) {
    return (
        <span className="frames" aria-hidden="true">
            {of ? Array.from({ length: Math.min(of, FRAMES) }, (_, i) => (
                <i key={i} className={i < left ? 'left' : undefined} />
            )) : <Forever />}
        </span>
    );
}

function KeyRow({ code: key }) {
    const { data, open } = useDash();
    const state = stateOf(key);
    const works = state === 'working';
    const taken = takenBy(key);
    const left = filesLeft(key);
    const files = (!works && (key.files ? `${taken} of ${key.files} taken` : `${taken} taken`))
        || (!wasUsed(key) && 'not used yet')
        || (!taken && 'no download yet')
        || (key.files ? `${left} of ${key.files} left` : 'no limit');
    return (
        <li>
            <button type="button" onClick={() => open({ kind: 'key', code: key.code })}>
                <Frames left={works ? left : 0} of={key.files} />
                <span className="who"><b>{key.name}</b><small>{opensWords(key)} · {files}</small></span>
                <span className="end"><b>{spaced(key.code)}</b><small>{works ? timeLeft(key, data.day) : state}</small></span>
            </button>
        </li>
    );
}

function Codes() {
    const { data, numbers, act } = useDash();
    const [finished, setFinished] = useState(0);
    const keys = [...data.codes].sort((one, other) => other.made - one.made);
    const working = keys.filter((key) => stateOf(key) === 'working');
    const over = keys.filter((key) => stateOf(key) !== 'working');
    const shown = finished ? over : working;
    const uses = numbers.codes(MONTH).filter((one) => one.shared && hasWorked(one)).length;
    return (
        <div className="page codes">
            <Figures
                list={[
                    [working.length, 'working'],
                    [working.filter((key) => !wasUsed(key)).length, 'not used yet'],
                    [over.length, 'finished'],
                ]}
            />
            <div className="row">
                <h3>Your codes</h3>
                <Picks names={['Working', 'Finished']} on={finished} onPick={setFinished} label="Which codes" />
            </div>
            <div className="grow keys">
                {shown.length ? (
                    <ul className="list">{shown.map((key) => <KeyRow key={key.code} code={key} />)}</ul>
                ) : <Nothing>{finished ? 'No code is finished.' : 'No code yet. "New code" makes one for somebody.'}</Nothing>}
            </div>
            <div className="row shared">
                <span>
                    <h3>The code everyone has</h3>
                    <small>
                        {data.shared
                            ? `No name and no limits, used ${uses === 1 ? 'once' : `${uses} times`} in 30 days`
                            : 'Switched off, it opens nothing now'}
                    </small>
                </span>
                <button
                    type="button"
                    className="switch"
                    role="switch"
                    aria-checked={data.shared}
                    aria-label="The code everyone has"
                    onClick={() => act({ do: 'switch', code: 'shared', on: !data.shared })}
                />
            </div>
        </div>
    );
}

function CopyButton({ className, words, name, onFail }) {
    const [says, setSays] = useState('');
    useEffect(() => {
        if (!says) return undefined;
        const timer = setTimeout(() => setSays(''), COPIED_MS);
        return () => clearTimeout(timer);
    }, [says]);
    const onCopy = async () => {
        try {
            await navigator.clipboard.writeText(words());
            setSays('Copied');
        } catch {
            setSays(onFail?.() || 'Not copied');
        }
    };
    return <button type="button" className={className} onClick={onCopy}>{says || name}</button>;
}

// A new code with a message to send.
export function ReadyCode({ code }) {
    const { data, open } = useDash();
    const id = useId();
    const messageRef = useRef(null);
    const key = data.codes.find((one) => one.code === code);
    if (!key) return <Nothing>This code is gone.</Nothing>;
    const rules = [
        opensWords(key),
        key.files ? `${key.files} ${key.files === 1 ? 'file' : 'files'}` : 'no limit',
        untilWords(key) || 'no end',
        key.devices ? `${key.devices} ${key.devices === 1 ? 'device' : 'devices'}` : 'any device',
    ];
    const gets = {
        any: <li>Anything in their cart</li>,
        photos: <li>Any photo in their cart</li>,
        design: <li>Any design in their cart</li>,
    }[key.opens] || (key.opens === 'software' ? ['photo-sorter'] : key.opens).map((one) => (
        <li key={one}><Picture id={one} /><span>{thingFor(one).title}<small>{thingFor(one).small}</small></span></li>
    ));
    return (
        <div className="grow ready">
            <h3 className="title">{key.name}'s code</h3>
            <Digits code={code} />
            <p className="rules">{rules.join(' · ')}</p>
            <h3><label htmlFor={`${id}message`}>Message to send</label></h3>
            <textarea ref={messageRef} id={`${id}message`} defaultValue={messageFor(key)} />
            <div className="buttons">
                <CopyButton
                    className="main"
                    name="Copy message"
                    words={() => messageRef.current.value}
                    onFail={() => {
                        messageRef.current.select();
                        return 'Press Ctrl+C';
                    }}
                />
                <CopyButton className="plain" name="Copy code" words={() => code} />
            </div>
            <h3>What they can get</h3>
            <ul className="cart">{gets}</ul>
            <button type="button" className="link" onClick={() => open({ kind: 'key', code })}>Open this code ›</button>
        </div>
    );
}

const deviceWords = (on) => {
    const device = on.split(',')[0];
    return { Mac: 'a Mac', iPhone: 'an iPhone', iPad: 'an iPad' }[device] || device;
};

// What happened with a code, newest first. Of the time before the last 30 days only the
// first use on every device and every file are known.
const eventsOf = (key, numbers) => {
    const dot = <i className="dot" />;
    const typed = numbers.codes(MONTH).filter((one) => one.code === key.code);
    const files = numbers.files(MONTH).filter((one) => one.code === key.code);
    const typedLine = ({ at, place, on, refused }) => [
        at,
        `${refused ? 'Refused' : 'Typed'} in ${place}, on ${deviceWords(on)}${refused ? `: ${REFUSED[refused]?.[0]}` : ''}`,
        refused ? <No /> : <Yes />,
    ];
    const isOld = ({ at }) => at < Math.min(...[...typed, ...files].map((one) => one.at));
    return [
        [key.made, 'You made it', dot],
        ...(key.off ? [[key.off, 'You switched it off', dot]] : []),
        ...typed.map(typedLine),
        ...files.map(({ at, item }) => [at, `Downloaded ${nameOf(item)}`, dot]),
        ...Object.values(key.usedOn).filter(isOld).map(typedLine),
        ...Object.entries(key.taken).filter(([, one]) => isOld(one)).map(([item, { at }]) => [at, `Downloaded ${nameOf(item)}`, dot]),
    ].sort((one, other) => other[0] - one[0]);
};

export function OneCode({ code }) {
    const { data, numbers, act } = useDash();
    const key = data.codes.find((one) => one.code === code);
    if (!key) return <Nothing>This code is gone.</Nothing>;
    const state = stateOf(key);
    const works = state === 'working';
    const devices = Object.keys(key.usedOn).length;
    const add = (what, much) => () => act({ do: 'add', code, what, much });
    const limits = [
        ['Opens', opensWords(key, Infinity)],
        [
            'Files',
            key.files ? `${filesLeft(key)} of ${key.files} left` : 'no limit',
            key.files && (!Array.isArray(key.opens) || key.opens.some(isGroup)) && ['+ 1 file', add('files', 1)],
        ],
        [
            'Time',
            state.startsWith('ended') ? state : [timeLeft(key, data.day), untilWords(key)].filter(Boolean).join(', '),
            key.ends && ['+ 7 days', add('days', 7)],
        ],
        [
            'Devices',
            key.devices ? `${devices} of ${key.devices} used` : 'any',
            key.devices && ['+ 1 device', add('devices', 1)],
        ],
    ];
    return (
        <div className="grow key">
            <div className="name">
                <h3>{key.name}</h3>
                <span className={`state${works ? '' : ' out'}`}>{capital(state)}</span>
            </div>
            <Digits code={code} out={!works} />
            <dl className="limits">
                {limits.map(([name, words, more]) => (
                    <div key={name}>
                        <dt>{name}</dt>
                        <dd>{words}</dd>
                        {more ? <button type="button" onClick={more[1]}>{more[0]}</button> : null}
                    </div>
                ))}
            </dl>
            <h3>What happened</h3>
            <ul className="events">
                {eventsOf(key, numbers).map(([at, words, icon]) => (
                    <li key={`${at} ${words}`}>{icon}<span>{words}</span><small>{when(at, data.day)}</small></li>
                ))}
            </ul>
            <button type="button" className="plain" onClick={() => act({ do: 'switch', code, on: Boolean(key.off) })}>
                {key.off ? 'Switch it back on' : 'Switch this code off'}
            </button>
        </div>
    );
}

export default Codes;
