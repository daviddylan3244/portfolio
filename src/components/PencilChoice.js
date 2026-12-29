import React, { useEffect, useRef, useState } from 'react';
import { drawMark } from '../utils/pencilMarks';

// The first circle is drawn once the words can be seen.
const FIRST_AFTER_MS = 500;
const DRAW_MS = 520;
const FADE_MS = 200;

function PencilWord({ word, picked, circled, tabIndex, onPick }) {
    const ref = useRef(null);

    useEffect(() => {
        if (!circled) return undefined;
        const circle = drawMark('circle', ref.current.offsetWidth, ref.current.offsetHeight);
        circle.style.setProperty('--stroke-ms', `${DRAW_MS}ms`);
        ref.current.append(circle);
        void circle.getBoundingClientRect();
        circle.classList.add('is-drawn');
        return () => {
            circle.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' })
                .onfinish = () => circle.remove();
        };
    }, [circled]);

    return (
        <button
            type="button"
            className="pencil-word"
            ref={ref}
            aria-pressed={picked}
            tabIndex={tabIndex}
            onClick={(event) => {
                event.stopPropagation();
                onPick(word);
            }}
        >
            {word}
        </button>
    );
}

// A few words to pick one from. The picked one is circled in red grease pencil,
// drawn anew each time.
function PencilChoice({ label, words, picked, onPick, tabIndex }) {
    const [begun, setBegun] = useState(false);
    const canBeSeen = tabIndex !== -1;

    useEffect(() => {
        if (!canBeSeen) return undefined;
        const timer = window.setTimeout(() => setBegun(true), FIRST_AFTER_MS);
        return () => window.clearTimeout(timer);
    }, [canBeSeen]);

    return (
        <span className="pencil-choice" role="group" aria-label={label}>
            {words.map((word) => (
                <PencilWord
                    key={word}
                    word={word}
                    picked={word === picked}
                    circled={begun && word === picked}
                    tabIndex={tabIndex}
                    onPick={onPick}
                />
            ))}
        </span>
    );
}

export default PencilChoice;
