import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DarkroomTimer from './DarkroomTimer';
import { clearCart, removeFromCart, useCart } from '../utils/cart';
import { createDarkroom } from '../utils/darkroomScene';
import { itemFor } from '../utils/storeItems';
import { getFile, tryCode } from '../utils/unlock';
import '../styles/Header.css';
import '../styles/Transitions.css';
import '../styles/Store.css';

const dollars = (amount) => (Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`);

// How long it takes from the pull at the plug until the white light comes on. The second one
// is for a timer that is further down the page: then only the light in the room flickers
// (Store.css, off-… and room-dips).
const OFF_LASTS = 1.75;
const OFF_LASTS_FAR = 0.91;

// With nothing in the cart one strip of paper comes in, from the other side, and says so.
const EMPTY = [{ id: 'empty', note: true }];

// With the light on: the file of a print, or why the code has none. A photo's file is on
// the site. The link to any other one is made when somebody clicks (api/download.mjs), or
// it came with the code already.
const WAIT = 'One moment';
const WHY_NOT = { 401: 'Reload the page', 403: 'Code has ended' };

function Download({ item, found, onGet }) {
  const { links, closed, taken, left } = found;
  const [says, setSays] = useState('Download');
  const none = (closed.includes(item.id) && 'Not in this code')
    || (left === 0 && !taken.includes(item.id) && 'No files left');
  if (none) return <div className="tape-get is-closed">{none}</div>;

  const file = item.download || (links[item.id] && { href: links[item.id], name: '' });
  if (file) {
    return (
      <a className="tape-get" href={file.href} download={file.name} onClick={() => onGet(item.id)}>
        Download
      </a>
    );
  }
  const onClick = async () => {
    if (says === WAIT) return;
    setSays(WAIT);
    const { status, href } = await onGet(item.id);
    if (href) window.location.assign(href);
    setSays(href ? 'Download' : WHY_NOT[status] || 'Try again');
  };
  return <button type="button" className="tape-get" onClick={onClick}>{says}</button>;
}

// The strip of tape on the lower edge of a print.
function Tape({ item, found, onGet, onRemove }) {
  const price = dollars(item.price);
  return (
    <li className="tape" data-good={item.id}>
      <div className="tape-words">
        {/* If a long name needs two lines, the price stays with its last word. */}
        <b>
          {item.title}{'\u00a0'}
          {item.crossedOut ? <s>{price}</s> : <em>{price}</em>}
        </b>
        <span>
          <small>{item.kind}</small>
          {found ? null : (
            <button type="button" aria-label={`Remove ${item.title}`} onClick={() => onRemove(item.id)}>×</button>
          )}
        </span>
        {found ? <Download item={item} found={found} onGet={onGet} /> : null}
      </div>
    </li>
  );
}

// The store is a darkroom. What is in the cart comes in as blank paper on the line
// and develops under the red light; the right code turns the white one on.
function Store() {
  const navigate = useNavigate();
  const ids = useCart();
  const goods = useMemo(() => ids.map(itemFor).filter(Boolean), [ids]);
  const some = goods.length > 0;
  // The timer stays on the wall. With nothing in the cart it is turned off, once
  // everything has fallen. 'before': it was when somebody came, 'seen' and 'far': its plug
  // was pulled, and whether that could be seen.
  const [off, setOff] = useState(some ? '' : 'before');
  if (some && off) setOff('');
  // What came with the right code. Then the light is on.
  const [found, setFound] = useState(null);
  const lit = Boolean(found);
  // The white light is on, but only because everything was cleared.
  const [bright, setBright] = useState(false);
  if (some && bright) setBright(false);
  const stageRef = useRef(null);
  const roomRef = useRef(null);

  useLayoutEffect(() => {
    const room = createDarkroom(stageRef.current, {
      still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      offLasts: (seen) => (seen ? OFF_LASTS : OFF_LASTS_FAR),
      onOff: (seen) => setOff(seen ? 'seen' : 'far'),
      onLight: () => setBright(true),
    });
    roomRef.current = room;
    room.start();
    return () => {
      room.destroy();
      roomRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    roomRef.current.setGoods(some ? goods.map(({ id, picture }) => ({
      id,
      src: picture.src,
      aspect: picture.width / picture.height,
    })) : EMPTY);
  }, [goods, some]);

  const onRemove = (id) => {
    roomRef.current.take(id);
    removeFromCart(id);
  };

  const onClear = () => {
    goods.forEach(({ id }) => roomRef.current.take(id));
    clearCart();
  };

  // Only the server knows the code.
  const onTry = async (code) => {
    const { result, ...answer } = await tryCode(code, goods.map((item) => item.id));
    if (result === 'right') {
      setFound(answer);
      roomRef.current?.turnOn();
    }
    return result;
  };

  // The server hears of every download, because some codes are for a number of files.
  const onGet = async (id) => {
    if (!found.pass) return {};
    const answer = await getFile(found.pass, id);
    if (Number.isInteger(answer.left)) {
      setFound((was) => ({
        ...was,
        left: answer.left,
        taken: answer.status === 200 ? [...was.taken, id] : was.taken,
      }));
    }
    return answer;
  };

  return (
    <div className={`page-transition store-page${lit || bright ? ' is-lit' : ''}`} ref={stageRef}>
      <div className="darkroom-wall" />
      <ul className="darkroom-goods" aria-label="Your cart">
        {/* in the order they hang: the first one added comes first */}
        {[...goods].reverse().map((item) => (
          <Tape key={item.id} item={item} found={found} onGet={onGet} onRemove={onRemove} />
        ))}
        {some ? null : (
          <li className="tape-note" data-good="empty">
            <div className="tape-words">You have nothing in your cart</div>
          </li>
        )}
      </ul>

      <div className="header-container">
        <div className="header-nav">
          <button
            className="header-button"
            onClick={() => navigate('/portfolio')}
          >
            Portfolio
          </button>
          <button className="header-button">Store</button>
        </div>
        <span
          className="header-logo"
          onClick={() => navigate('/')}
        >
          Return Home
        </span>
        <button
          type="button"
          className={`clear-cart${some ? '' : ' is-gone'}`}
          aria-label="Clear cart"
          disabled={!some}
          onClick={onClear}
        >
          <span>Clear</span>
          <span>cart</span>
          <i />
        </button>
      </div>

      <DarkroomTimer off={off} some={some} lit={lit} onTry={onTry} />
      <div className="darkroom-night" />
      <div className="darkroom-safe" />
      <div className={`darkroom-dip${off && off !== 'before' ? ` is-dipping is-${off}` : ''}`} />
    </div>
  );
}

export default Store;
