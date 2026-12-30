import React, { useRef } from 'react';
import { write } from '../utils/handwriting';

// So long it takes to wipe the old words off (Store.css, tape-wiped).
const WIPE = 0.3;

function Words({ text, id, written }) {
  return write(text).map(({ word, wide, lefts, strokes }, n) => (
    <svg key={word} viewBox={`0 -107 ${wide} 150`} style={{ width: `${wide / 100}em` }}>
      {written ? (
        <mask id={`${id}-${n}`} maskUnits="userSpaceOnUse" x="-40" y="-120" width={wide + 100} height="180">
          {strokes.map(({ line, at, lasts }) => (
            <path key={line} d={line} pathLength="1" style={{ animationDelay: `${WIPE + at}s`, animationDuration: `${lasts}s` }} />
          ))}
        </mask>
      ) : null}
      <text x={lefts.join(' ')} mask={written ? `url(#${id}-${n})` : undefined}>{word}</text>
    </svg>
  ));
}

// Ways to underline it, each one a little different.
const LINES = ['M2 6C22 3.6 58 7.6 98 3.4', 'M4 7.6C30 5.4 62 7 95 5.2', 'M1 5C26 7.4 66 3.4 99 6.2'];

// The timer's name on a piece of tape. If it has to say something else, the old words are
// wiped off, and the new ones are written on it by hand. times: how often it said that in a
// row. From the second time on it is underlined, over a line that may still be there.
function HandwrittenTape({ text, times }) {
  const now = useRef({ text, before: null, count: 0 });
  if (now.current.text !== text) now.current = { text, before: now.current.text, count: now.current.count + 1 };
  const { before, count } = now.current;
  const size = count ? (text.split(' ').length > 2 && 'is-long') || 'is-short' : undefined;
  return (
    <div className="timer-tape" aria-hidden="true">
      {before ? <div key={`old-${count}`} className="is-wiped"><Words text={before} /></div> : null}
      <div key={count} className={size}><Words text={text} id={`ink-${count}`} written={count > 0} /></div>
      {[times - 1, times].filter((n) => n > 1).map((n) => (
        <svg key={`${count}-${n}`} className="tape-line" viewBox="0 0 100 11"><path d={LINES[n % LINES.length]} pathLength="1" /></svg>
      ))}
    </div>
  );
}

export default HandwrittenTape;
