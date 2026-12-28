import React, { useEffect, useRef, useState } from 'react';

// The code has six digits. Which ones, only the server knows (api/unlock.mjs).
const LENGTH = 6;
const BLINK_MS = 850;

// When the light stays off: the timer's label, and the same for a screen reader.
const SAYS = {
  wrong: ['Try again', 'That code doesn’t match. Try again.'],
  later: ['Try again later', 'Too many wrong codes. Try again in ten minutes.'],
  failed: ['Try again', 'The code could not be checked. Try again.'],
};

// The seven parts of a digit, and which of them are lit.
const PARTS = {
  a: '6,2 34,2 28,9 12,9',
  b: '36,4 36,34 30,30 30,11',
  c: '36,38 36,68 30,61 30,42',
  d: '6,70 34,70 28,63 12,63',
  e: '4,38 4,68 10,61 10,42',
  f: '4,4 4,34 10,30 10,11',
  g: '7,36 12,32.5 28,32.5 33,36 28,39.5 12,39.5',
};
const LIT = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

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

// The darkroom's timer: the access code goes in, the red button turns on the light.
function DarkroomTimer({ lit, gone, onTry }) {
  const [digits, setDigits] = useState('');
  const [asking, setAsking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [again, setAgain] = useState(null);
  const [typing, setTyping] = useState(false);
  const fieldRef = useRef(null);

  // The wrong code blinks for a moment, then it is gone.
  useEffect(() => {
    if (!wrong) return undefined;
    const timer = setTimeout(() => {
      setWrong(false);
      setDigits('');
    }, BLINK_MS);
    return () => clearTimeout(timer);
  }, [wrong]);

  // A number typed anywhere on the page is meant for the timer.
  useEffect(() => {
    if (lit) return undefined;
    const onKey = (event) => {
      if (!/^\d$/.test(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.('input')) return;
      fieldRef.current?.focus({ preventScroll: true });
      // At once: the browser itself jumps to the field with the first number, but only
      // so far that the timer would be cut off.
      fieldRef.current?.form.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lit]);

  const full = digits.length === LENGTH && !wrong;
  const onSubmit = async (event) => {
    event.preventDefault();
    if (lit || wrong || asking) return;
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
    setWrong(result === 'wrong');
  };

  const onChange = (event) => {
    const typed = event.target.value.replace(/\D/g, '');
    // While the wrong code still blinks, the next number starts a new one.
    setDigits((wrong ? typed.slice(digits.length) : typed).slice(0, LENGTH));
    setWrong(false);
    setAgain(null);
  };

  return (
    <form
      className={`timer${lit ? ' is-on' : ''}${asking ? ' is-asking' : ''}${gone ? ' is-gone' : ''}`}
      onSubmit={onSubmit}
      noValidate
    >
      <label htmlFor="access-code">{again ? again[0] : 'Access code'}</label>
      <div className={`timer-display${wrong ? ' is-wrong' : ''}${typing ? ' is-typing' : ''}`}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <Digit
            key={i}
            value={digits[i] === undefined ? undefined : Number(digits[i])}
            next={typing && !lit && i === digits.length}
          />
        ))}
        <input
          id="access-code"
          ref={fieldRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="go"
          aria-label="Access code"
          aria-invalid={Boolean(again)}
          value={digits}
          readOnly={lit || asking}
          onChange={onChange}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          onSelect={(event) => {
            // Always at the end, like a real display.
            const { value } = event.target;
            if (event.target.selectionStart !== value.length) event.target.setSelectionRange(value.length, value.length);
          }}
        />
      </div>
      <button
        type="submit"
        className={`timer-button${full ? ' is-ready' : ''}`}
        aria-label="Turn on the light"
        aria-pressed={lit}
      >
        <i />
      </button>
      <span className="timer-says" role="status">
        {lit ? 'The light is on. Everything can be downloaded now.' : ''}
        {again ? again[1] : ''}
      </span>
    </form>
  );
}

export default DarkroomTimer;
