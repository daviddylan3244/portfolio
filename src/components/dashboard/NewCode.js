import React, {
    useEffect, useId, useMemo, useRef, useState,
} from 'react';
import { covers } from '../../utils/codeRules.mjs';
import { daysAfter } from '../../utils/days.mjs';
import { isGroup } from '../../utils/photoGroups.mjs';
import { countOf } from './groups';
import { Picture, useDash } from './parts';
import { findThings, thingFor } from './things';
import { sentence } from './words';

const OPENS = [['any', 'Anything'], ['photos', 'Photography'], ['design', 'Design Work'], ['software', 'Software']];
const FILES = [[1, '1'], [3, '3'], [5, '5'], [0, 'No limit']];
// The last button of that line is for picking the things themselves.
const PICK = 'pick';
const PICK_NAMES = { photos: 'Pick photos', design: 'Pick designs' };
// Out of a group, or all there are.
const SOME = [1, 3, 5];
const LASTS = [[1, '1 day'], [7, '7 days'], [30, '30 days'], [0, 'No end']];
const DEVICES = [[1, '1'], [2, '2'], [0, 'Any']];
const MOST_PICKED = 20;
const MOST_FOUND = 40;

const Choice = ({ options, on, onPick, even = true, label }) => (
    <div className={`choice${even ? ' even' : ''}`} role="group" aria-label={label}>
        {options.map(([value, words]) => (
            <button key={value} type="button" aria-pressed={value === on} onClick={() => onPick(value)}>{words}</button>
        ))}
    </div>
);

// A field to search in, with what was found below it.
function Finder({ kind, picked, onPick, onClose }) {
    const id = useId();
    const [query, setQuery] = useState('');
    const [moved, setMoved] = useState(-1);
    const fieldRef = useRef(null);
    const listRef = useRef(null);
    const found = useMemo(() => (
        findThings(query, kind).filter((one) => !picked.includes(one.id)).slice(0, MOST_FOUND)
    ), [query, kind, picked]);
    const on = moved < 0 ? found.findIndex((one) => one.id) : moved;

    useEffect(() => { fieldRef.current.focus(); }, []);
    useEffect(() => { setMoved(-1); }, [query, kind]);
    useEffect(() => {
        if (moved >= 0) listRef.current?.children[moved]?.scrollIntoView({ block: 'nearest' });
    }, [moved]);

    const onKeyDown = (event) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step && found.length) {
            event.preventDefault();
            setMoved((on + step + found.length) % found.length);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (found[on]?.id) onPick(found[on].id);
        } else if (event.key === 'Escape' && onClose) {
            event.stopPropagation();
            onClose();
        }
    };

    return (
        <div className="finder">
            <input
                ref={fieldRef}
                className="field"
                type="search"
                placeholder={kind === 'photos' ? 'Search by name, number, place or film' : 'Search by name'}
                aria-label="Search for something specific"
                role="combobox"
                aria-expanded={found.length > 0}
                aria-controls={`${id}found`}
                aria-activedescendant={found[on] ? `${id}${on}` : undefined}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKeyDown}
            />
            {found.length ? (
                <ul ref={listRef} className="found" id={`${id}found`} role="listbox" aria-label="Found">
                    {found.map((one, i) => (
                        // The keys are handled in the field.
                        // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                        <li
                            key={one.id || one.title}
                            id={`${id}${i}`}
                            role="option"
                            aria-selected={i === on}
                            aria-disabled={!one.id}
                            className={i && isGroup(one.id) !== isGroup(found[i - 1].id) ? 'apart' : undefined}
                            onClick={() => one.id && onPick(one.id)}
                        >
                            {one.id ? <Picture id={one.id} /> : <i />}
                            <span><b>{one.title}</b><small>{one.small}</small></span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="nothing" role="status">{query.trim() ? 'Nothing is called that.' : 'Type a place, film, a name or a number.'}</p>
            )}
        </div>
    );
}

// The things that were picked, and a plus for one more.
function Picked({ kind, ids, onChange }) {
    const [isAdding, setAdding] = useState(!ids.length);
    const add = (id) => { onChange([...ids, id]); setAdding(false); };
    return (
        <div className="picked">
            {ids.length ? (
                <ul>
                    {ids.map((id) => {
                        const { title, small } = thingFor(id);
                        return (
                            <li key={id}>
                                <Picture id={id} />
                                <span><b>{title}</b><small>{small}</small></span>
                                <button type="button" aria-label={`Take ${title} out`} onClick={() => onChange(ids.filter((one) => one !== id))}>×</button>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
            {isAdding || !ids.length ? (
                <Finder kind={kind} picked={ids} onPick={add} onClose={ids.length ? () => setAdding(false) : undefined} />
            ) : ids.length < MOST_PICKED && (
                <button type="button" className="plus" onClick={() => setAdding(true)}><i aria-hidden="true">+</i>Add another</button>
            )}
        </div>
    );
}

function NewCode({ onMade }) {
    const { data, act } = useDash();
    const id = useId();
    const [draft, setDraft] = useState({
        name: '', opens: 'any', files: 1, picked: [], much: 0, days: 7, devices: 2,
    });
    const [state, setState] = useState('');
    const nameRef = useRef(null);
    const pickedRef = useRef(null);
    const set = (name) => (value) => setDraft((old) => ({ ...old, [name]: value }));

    const picks = draft.files === PICK;
    const picked = useMemo(() => draft.picked.filter((one) => covers(draft, one)), [draft]);
    const hasGroup = picked.some(isGroup);
    const all = countOf(picked);
    const much = draft.much < all ? draft.much : 0;
    const picksFiles = hasGroup ? much : picked.length;
    const key = {
        name: draft.name.trim(),
        opens: picks ? picked : draft.opens,
        files: picks ? picksFiles : draft.files,
        days: draft.days,
        devices: draft.devices,
    };
    const ends = key.days ? daysAfter(data.day, key.days) : '';

    useEffect(() => { nameRef.current.focus(); }, []);

    const onSubmit = async (event) => {
        event.preventDefault();
        if (state === 'busy') return;
        if (!key.name) { nameRef.current.focus(); return; }
        if (picks && !picked.length) { pickedRef.current.querySelector('input')?.focus(); return; }
        setState('busy');
        const { code } = await act({ do: 'make', ...key });
        if (code) onMade(code);
        else setState('failed');
    };

    return (
        <form className="grow new" onSubmit={onSubmit} noValidate>
            <h3 className="title">New code</h3>
            <div>
                <h3><label htmlFor={`${id}who`}>Who is it for?</label></h3>
                <input ref={nameRef} className="field" id={`${id}who`} maxLength={24} placeholder="Their name" autoComplete="off" value={draft.name} onChange={(event) => set('name')(event.target.value)} />
            </div>
            <div>
                <h3>What it opens</h3>
                <Choice options={OPENS} on={draft.opens} onPick={set('opens')} even={false} label="What it opens" />
                {draft.opens === 'design' ? <p className="hint">No design can be downloaded yet.</p> : null}
            </div>
            <div>
                <h3>How many files<small>the same file again doesn't count</small></h3>
                <Choice options={[...FILES, [PICK, PICK_NAMES[draft.opens] || 'Something specific']]} on={draft.files} onPick={set('files')} even={false} label="How many files" />
                {picks ? (
                    <div ref={pickedRef}>
                        <Picked key={draft.opens} kind={draft.opens} ids={picked} onChange={set('picked')} />
                        {hasGroup ? (
                            <div className="how-many">
                                <h3>How many of them</h3>
                                <Choice
                                    options={[...SOME.filter((one) => one < all).map((one) => [one, one]), [0, `All ${all}`]]}
                                    on={much}
                                    onPick={set('much')}
                                    label="How many of them"
                                />
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>
            <div>
                <h3>How long it works</h3>
                <Choice options={LASTS} on={draft.days} onPick={set('days')} label="How long it works" />
            </div>
            <div>
                <h3>On how many devices<small>so it's harder to pass on</small></h3>
                <Choice options={DEVICES} on={draft.devices} onPick={set('devices')} label="On how many devices" />
            </div>
            <p className="sentence" aria-live="polite">{sentence({ ...key, ends })}</p>
            <button type="submit" className="main">{state === 'failed' ? 'That didn\'t work, try again' : 'Make code'}</button>
        </form>
    );
}

export default NewCode;
