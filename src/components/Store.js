import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DarkroomTimer from './DarkroomTimer';
import { clearCart, removeFromCart, useCart } from '../utils/cart';
import { createDarkroom } from '../utils/darkroomScene';
import { itemFor } from '../utils/storeItems';
import { askForLinks } from '../utils/unlock';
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

// The strip of tape on the lower edge of a print. A photo's file is on the site, the
// link to any other one comes with the right code.
function Tape({ item, link, lit, onRemove }) {
  const price = dollars(item.price);
  const file = item.download || (link && { href: link, name: '' });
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
          {lit ? null : (
            <button type="button" aria-label={`Remove ${item.title}`} onClick={() => onRemove(item.id)}>×</button>
          )}
        </span>
        {lit && file ? (
          <a className="tape-get" href={file.href} download={file.name}>
            Download
          </a>
        ) : null}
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
  const [lit, setLit] = useState(false);
  // The white light is on, but only because everything was cleared.
  const [bright, setBright] = useState(false);
  if (some && bright) setBright(false);
  const [links, setLinks] = useState({});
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
    const notOnSite = goods.filter((item) => !item.download).map((item) => item.id);
    const { result, links: found } = await askForLinks(code, notOnSite);
    if (result === 'right') {
      setLinks(found);
      setLit(true);
      roomRef.current?.turnOn();
    }
    return result;
  };

  return (
    <div className={`page-transition store-page${lit || bright ? ' is-lit' : ''}`} ref={stageRef}>
      <div className="darkroom-wall" />
      <ul className="darkroom-goods" aria-label="Your cart">
        {/* in the order they hang: the first one added comes first */}
        {[...goods].reverse().map((item) => (
          <Tape key={item.id} item={item} link={links[item.id]} lit={lit} onRemove={onRemove} />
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
