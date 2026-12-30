// The color versions of the dashboard. How they look is at the top of Dashboard.css. Which one
// is picked is kept in the browser, so a phone can have another one than a computer.
import React, { useEffect, useRef, useState } from 'react';

const SORTS = [['Dark', ['amber', 'darkroom', 'night']], ['Light', ['paper', 'folder', 'mint']]];
const LOOKS = SORTS.flatMap(([, looks]) => looks);
const KEY = 'dash-look';

const readKept = () => {
    try {
        return window.localStorage.getItem(KEY);
    } catch {
        return null;
    }
};

export const useLook = () => {
    const [look, setLook] = useState(() => LOOKS.find((one) => one === readKept()) || LOOKS[0]);
    useEffect(() => {
        // The bar of a phone's browser has the color of the page.
        const bar = document.querySelector('meta[name="theme-color"]');
        if (!bar) return undefined;
        const before = bar.content;
        bar.content = getComputedStyle(document.documentElement).getPropertyValue('--ground').trim();
        return () => { bar.content = before; };
    }, [look]);
    const pick = (one) => {
        setLook(one);
        try {
            window.localStorage.setItem(KEY, one);
        } catch {
            // Private windows may keep nothing; it then lasts as long as the page.
        }
    };
    return [look, pick];
};

function Colors({ look, onPick }) {
    const [isOpen, setOpen] = useState(false);
    const ref = useRef(null);
    useEffect(() => {
        if (!isOpen) return undefined;
        const onPress = ({ target }) => { if (!ref.current.contains(target)) setOpen(false); };
        const onKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            // Only this closes, and not what is open beside the page as well.
            event.stopPropagation();
            setOpen(false);
            ref.current.firstChild.focus();
        };
        document.addEventListener('pointerdown', onPress);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('pointerdown', onPress);
            document.removeEventListener('keydown', onKeyDown, true);
        };
    }, [isOpen]);

    return (
        <div className="looks" ref={ref}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
                <i data-look={look} />Colors
            </button>
            {isOpen ? (
                <div role="group" aria-label="Colors">
                    {SORTS.map(([name, looks]) => (
                        <div key={name}>
                            <small>{name}</small>
                            {looks.map((one) => (
                                <button key={one} type="button" aria-pressed={one === look} onClick={() => onPick(one)}>
                                    <i data-look={one} />{one}
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

export default Colors;
