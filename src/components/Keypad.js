import React, { useEffect, useState } from 'react';
import uprightPicture from '../assets/timer-and-keys.webp';
import keysPicture from '../assets/timer-keys.webp';
import '../styles/Keypad.css';

// Where everything is on the two pictures: from the left, from above, width and height, all of
// them as a part of the picture. w and h: how large it is (in --unit).
const SETS = {
  upright: {
    w: 18.6,
    h: 15.12,
    display: [0.06452, 0.1843, 0.53763, 0.16205],
    button: [0.70591, 0.10847, 0.17419, 0.21001],
    tape: [0.06452, 0.07541, 0.53763, 0.09723],
    picture: `url(${uprightPicture})`,
    keys: [
      ['1', 0.06183, 0.37479, 0.27419, 0.12705],
      ['2', 0.3629, 0.37479, 0.27419, 0.12705],
      ['3', 0.66398, 0.37479, 0.27419, 0.12705],
      ['4', 0.06183, 0.52388, 0.27419, 0.12705],
      ['5', 0.3629, 0.52388, 0.27419, 0.12705],
      ['6', 0.66398, 0.52388, 0.27419, 0.12705],
      ['7', 0.06183, 0.67296, 0.27419, 0.12705],
      ['8', 0.3629, 0.67296, 0.27419, 0.12705],
      ['9', 0.66398, 0.67296, 0.27419, 0.12705],
      ['0', 0.06183, 0.82075, 0.57527, 0.09853],
      ['<', 0.66398, 0.82075, 0.27419, 0.09853],
    ],
  },
  sideways: {
    w: 13.40909,
    h: 7.86364,
    apart: true,
    picture: `url(${keysPicture})`,
    keys: [
      ['1', 0.09179, 0.11842, 0.18209, 0.22434],
      ['2', 0.30224, 0.11842, 0.18209, 0.22434],
      ['3', 0.51269, 0.11842, 0.18209, 0.22434],
      ['4', 0.09179, 0.37766, 0.18209, 0.22434],
      ['5', 0.30224, 0.37766, 0.18209, 0.22434],
      ['6', 0.51269, 0.37766, 0.18209, 0.22434],
      ['7', 0.09179, 0.63689, 0.18209, 0.22434],
      ['8', 0.30224, 0.63689, 0.18209, 0.22434],
      ['9', 0.51269, 0.63689, 0.18209, 0.22434],
      ['<', 0.7306, 0.11842, 0.18209, 0.22434],
      ['0', 0.7306, 0.37766, 0.18209, 0.48358],
    ],
  },
};
const LOW = '(orientation: landscape)';

export const placeOf = ([x, y, wide, high]) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${wide * 100}%`, height: `${high * 100}%` });

// On a phone the timer has ivory keys. Upright all of it is one piece, sideways the keys stand
// beside the timer.
export const useSet = () => {
  const [side, setSide] = useState(() => window.matchMedia(LOW).matches);
  useEffect(() => {
    const query = window.matchMedia(LOW);
    const look = () => setSide(query.matches);
    query.addEventListener('change', look);
    return () => query.removeEventListener('change', look);
  }, []);
  return side ? SETS.sideways : SETS.upright;
};

function Keypad({ set, onDigit, onBack, still }) {
  return (
    <div className={`keypad${set.apart ? ' is-apart' : ''}`} style={set.apart ? { '--w': set.w, '--h': set.h, backgroundImage: set.picture } : undefined} role="group" aria-label="Keys for the code">
      {set.keys.map(([key, ...place]) => {
        const [x, y, wide, high] = place;
        return (
          <button
            key={key}
            type="button"
            aria-label={key === '<' ? 'Delete the last number' : key}
            disabled={still}
            style={placeOf(place)}
            onClick={() => (key === '<' ? onBack() : onDigit(key))}
          >
            {/* the same picture once more, only this key: pressed, it goes in */}
            <i style={{ backgroundImage: set.picture, backgroundSize: `${100 / wide}% ${100 / high}%`, backgroundPosition: `${(x / (1 - wide)) * 100}% ${(y / (1 - high)) * 100}%` }} />
          </button>
        );
      })}
    </div>
  );
}

export default Keypad;
