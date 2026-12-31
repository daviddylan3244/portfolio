import React, { useEffect, useRef, useState } from 'react';
import HandwrittenTape from './HandwrittenTape';
import Keypad, { placeOf, useSet } from './Keypad';
import { yankCable } from '../utils/cableYank';

// The code has six digits. Which ones, only the server knows (api/unlock.mjs).
const LENGTH = 6;
const BLINK_MS = 850;

// When the light stays off: the timer's label, and the same for a screen reader. The later
// ones are about a code with limits (utils/codeRules.mjs).
const SAYS = {
  wrong: ['Try again', 'That code doesn’t match. Try again.'],
  later: ['Try again later', 'Too many wrong codes. Try again in ten minutes.'],
  failed: ['Try again', 'The code could not be checked. Try again.'],
  ended: ['Code has ended', 'This code has ended.'],
  used: ['Code was used', 'This code has already been used.'],
  devices: ['Too many devices', 'This code is already used on other devices.'],
  software: ['Only for the app', 'This code is only for Photo Sorter.'],
  photos: ['Only for photos', 'This code is only for photos.'],
  design: ['Only for designs', 'This code is only for Design Work.'],
  other: ['Not for these', 'This code is for other things.'],
};
// With these the code stays in, so that it can be tried again.
const STAYS = ['later', 'failed'];

// The seven parts of a digit, and which of them are lit.
export const PARTS = {
  a: '6,2 34,2 28,9 12,9',
  b: '36,4 36,34 30,30 30,11',
  c: '36,38 36,68 30,61 30,42',
  d: '6,70 34,70 28,63 12,63',
  e: '4,38 4,68 10,61 10,42',
  f: '4,4 4,34 10,30 10,11',
  g: '7,36 12,32.5 28,32.5 33,36 28,39.5 12,39.5',
};
export const LIT = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

function Digit({ value, next }) {
  const lit = value === undefined ? '' : LIT[value];
  return (
    <svg className={`timer-digit${value === undefined ? ' is-open' : ''}${next ? ' is-next' : ''}`} viewBox="0 0 40 72" aria-hidden="true">
      {Object.entries(PARTS).map(([name, points]) => (
        <polygon key={name} className={`is-${name}${lit.includes(name) ? ' is-lit' : ''}`} points={points} />
      ))}
    </svg>
  );
}

// Only a finger needs a real field, for the phone's own keys. Password managers put their
// button on every field that looks like one for a code, so with a keyboard there is none,
// and the others are told to stay away.
const NOT_FOR_MANAGERS = {
  autoComplete: 'off',
  'data-1p-ignore': 'true',
  'data-lpignore': 'true',
  'data-bwignore': 'true',
  'data-protonpass-ignore': 'true',
  'data-form-type': 'other',
};

// The darkroom's timer: the access code goes in, the button turns on the light.
// off: there is nothing in the cart, so it is unplugged ('before': since the page was opened).
// A phone would put its own keyboard over half of the page: there the timer has keys of its own.
// (The same sizes as in darkroomScene.js.)
const PHONE = '(max-width: 639px) and (orientation: portrait), (max-height: 499px) and (orientation: landscape)';
const usePhone = () => {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const look = () => setPhone(query.matches);
    query.addEventListener('change', look);
    return () => query.removeEventListener('change', look);
  }, []);
  return phone;
};

function DarkroomTimer({ off, some, lit, onTry }) {
  const phone = usePhone();
  const set = useSet();
  // Upright the timer and its keys are one piece, sideways they stand beside each other.
  const one = phone && !set.apart;
  const [digits, setDigits] = useState('');
  const [asking, setAsking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [again, setAgain] = useState(null);
  // What the tape says stays on it. The same once more: it gets underlined.
  const [sign, setSign] = useState({ text: 'Access code', times: 1 });
  const [typing, setTyping] = useState(false);
  const [touched, setTouched] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const fieldRef = useRef(null);
  const formRef = useRef(null);
  const cableRef = useRef(null);
  const pulled = Boolean(off) && off !== 'before';
  useEffect(() => (pulled ? yankCable(cableRef.current) : undefined), [pulled]);

  // What was typed in is gone with everything else.
  useEffect(() => {
    if (some) return;
    setDigits('');
    setAgain(null);
    setWrong(false);
  }, [some]);

  // The wrong code blinks for a moment, then it is gone.
  useEffect(() => {
    if (!wrong) return undefined;
    const timer = setTimeout(() => {
      setWrong(false);
      setDigits('');
    }, BLINK_MS);
    return () => clearTimeout(timer);
  }, [wrong]);

  const full = digits.length === LENGTH && !wrong;
  const onSubmit = async (event) => {
    event.preventDefault();
    if (lit || wrong || asking || !some) return;
    fieldRef.current?.focus({ preventScroll: true });
    if (!digits) return;
    setAgain(null);
    setAsking(true);
    // Too few digits can't be right, so nobody has to be asked.
    const result = full ? await onTry(digits) : 'wrong';
    setAsking(false);
    if (result === 'right') {
      fieldRef.current?.blur();
      return;
    }
    setAgain(SAYS[result]);
    const [text] = SAYS[result];
    setSign((was) => ({ text, times: was.text === text ? was.times + 1 : 1 }));
    setWrong(!STAYS.includes(result));
  };

  const change = (value) => {
    if (lit || asking || !some) return;
    const typed = value.replace(/\D/g, '');
    // While the wrong code still blinks, the next number starts a new one.
    setDigits((wrong ? typed.slice(digits.length) : typed).slice(0, LENGTH));
    setWrong(false);
    setAgain(null);
  };

  // A number typed anywhere on the page is meant for the timer.
  const onKey = (event) => {
    if (lit || !some || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.('input')) return;
    const here = event.target === fieldRef.current;
    if (/^\d$/.test(event.key)) {
      if (!here) {
        fieldRef.current?.focus({ preventScroll: true });
        // At once: the browser itself jumps to a field with the first number, but only so
        // far that the timer would be cut off.
        formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
      if (!touched || phone) change(digits + event.key);
    } else if (here && event.key === 'Backspace') {
      event.preventDefault();
      change(wrong ? digits : digits.slice(0, -1));
    } else if (here && event.key === 'Enter') {
      formRef.current?.requestSubmit();
    }
  };
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    const listen = (event) => onKeyRef.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const stand = `timer-stand${off ? ' is-off' : ''}${pulled ? ' goes-off' : ''}${lit ? ' is-on' : ''}${asking ? ' is-asking' : ''}`;
  const keys = phone ? (
    <Keypad
      set={set}
      onDigit={(key) => change(digits + key)}
      onBack={() => change(wrong ? digits : digits.slice(0, -1))}
      still={lit || asking || !some}
    />
  ) : null;
  const field = {
    ref: fieldRef,
    className: 'timer-field',
    'aria-label': 'Access code',
    'aria-invalid': Boolean(again),
    onFocus: () => setTyping(true),
    onBlur: () => setTyping(false),
  };

  return (
    <>
      <div className={stand}>
        <i className="timer-cable" ref={cableRef} />
        <i className="timer-top" />
        <form
          ref={formRef}
          className={`timer${one ? ' is-set' : ''}`}
          style={one ? { '--w': set.w, '--h': set.h, '--picture': set.picture } : undefined}
          onSubmit={onSubmit}
          noValidate
        >
          {one ? keys : null}
          <div className="timer-sign" style={one ? placeOf(set.tape) : undefined}>
            <HandwrittenTape text={sign.text} times={sign.times} />
          </div>
          <div
            style={one ? placeOf(set.display) : undefined}
            className={`timer-display${wrong ? ' is-wrong' : ''}${typing ? ' is-typing' : ''}`}
            onPointerDown={(event) => setTouched(event.pointerType === 'touch')}
            data-pad={phone || undefined}
          >
            {Array.from({ length: LENGTH }, (_, i) => (
              <Digit
                key={i}
                value={digits[i] === undefined ? undefined : Number(digits[i])}
                next={typing && !lit && i === digits.length}
              />
            ))}
            {touched && !phone ? (
              <input
                {...field}
                {...NOT_FOR_MANAGERS}
                type="text"
                inputMode="numeric"
                enterKeyHint="go"
                value={digits}
                readOnly={lit || asking}
                disabled={!some}
                onChange={(event) => change(event.target.value)}
                onSelect={(event) => {
                  // Always at the end, like a real display.
                  const { value } = event.target;
                  if (event.target.selectionStart !== value.length) event.target.setSelectionRange(value.length, value.length);
                }}
              />
            ) : (
              <div
                {...field}
                role="textbox"
                tabIndex={some ? 0 : -1}
                aria-readonly={lit || asking}
                aria-disabled={!some}
                onPaste={(event) => change(digits + event.clipboardData.getData('text'))}
              >
                {digits}
              </div>
            )}
          </div>
          <button
            type="submit"
            style={one ? placeOf(set.button) : undefined}
            className={`timer-button${full ? ' is-ready' : ''}`}
            aria-label="Turn on the light"
            aria-pressed={lit}
            disabled={!some}
          >
            <i />
          </button>
          <span className="timer-says" role="status">
            {lit ? 'The light is on. You can download now.' : ''}
            {again ? again[1] : ''}
          </span>
        </form>
        {phone && !one ? keys : null}
      </div>
    </>
  );
}

export default DarkroomTimer;
