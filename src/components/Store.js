import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ContactSheet from './ContactSheet';
import DarkroomTimer from './DarkroomTimer';
import PrintX from './PrintX';
import ReceiptPrinter from './ReceiptPrinter';
import { clearCart, removeFromCart, useCart } from '../utils/cart';
import { contactSheet } from '../utils/contactSheet';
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

const UPRIGHT = '(orientation: portrait)';
// A list, because with one thing in the cart there is none.
const sheetsFor = (goods, upright) => (goods.length > 1 ? [contactSheet([...goods].reverse(), upright)] : []);

// The strip of tape on the lower edge of a print. Only an app says what it is for. On a phone
// there is no room for it, only an × at the corner.
function Tape({ item, onRemove }) {
  const price = dollars(item.price);
  return (
    <li className="tape" data-good={item.id}>
      <div className="tape-words">
        {/* If a long name needs two lines, the price stays with its last word. */}
        <b>
          {item.title}{'\u00a0'}
          {item.crossedOut ? <s>{price}</s> : <em>{price}</em>}
        </b>
        {item.download ? null : <span><small>{item.kind}</small></span>}
      </div>
      <button type="button" className="tape-x" aria-label={`Remove ${item.title}`} onClick={() => onRemove(item.id)}>
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1 9 9M9 1 1 9" /></svg>
      </button>
      <PrintX title={item.title} onRemove={() => onRemove(item.id)} />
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
  const [upright, setUpright] = useState(() => window.matchMedia(UPRIGHT).matches);
  useEffect(() => {
    const query = window.matchMedia(UPRIGHT);
    const look = () => setUpright(query.matches);
    query.addEventListener('change', look);
    return () => query.removeEventListener('change', look);
  }, []);
  const sheets = useMemo(() => sheetsFor(goods, upright), [goods, upright]);
  // the contact sheet that was enlarged, and from where
  const [open, setOpen] = useState(null);
  const opened = open && sheets.find(({ id }) => id === open.id);
  const onClose = useCallback(() => setOpen(null), []);
  const stageRef = useRef(null);
  const roomRef = useRef(null);

  useLayoutEffect(() => {
    const room = createDarkroom(stageRef.current, {
      still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      offLasts: (seen) => (seen ? OFF_LASTS : OFF_LASTS_FAR),
      onOff: (seen) => setOff(seen ? 'seen' : 'far'),
      onLight: () => setBright(true),
      onOpen: (id, from) => setOpen({ id, from }),
    });
    roomRef.current = room;
    room.start();
    return () => {
      room.destroy();
      roomRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const prints = goods.map(({ id, picture }) => ({
      id,
      src: picture.src,
      aspect: picture.width / picture.height,
    }));
    // The newest is the first one here, and hangs last. The contact sheet is before all of them.
    roomRef.current.setGoods(some ? [...prints, ...sheets] : EMPTY);
  }, [goods, some, sheets]);

  const onRemove = (id) => {
    roomRef.current.take(id);
    // With only one thing left there is no contact sheet.
    if (goods.length === 2) sheets.forEach((sheet) => roomRef.current.take(sheet.id));
    removeFromCart(id);
  };

  const onClear = () => {
    [...goods, ...sheets].forEach(({ id }) => roomRef.current.take(id));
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

  // For the receipt. null: the code doesn't open it, or has no files left.
  const fileOf = async (item) => {
    const { links, closed, pass } = found;
    if (closed.includes(item.id)) return null;
    const file = item.download || (links[item.id] && { href: links[item.id], name: '' });
    if (!pass) return file || null;
    const { status, href } = await onGet(item.id);
    // No answer at all, or a server in trouble, is not a no.
    if (status !== 200 && status !== 403) throw new Error(`${status} for ${item.id}`);
    if (status !== 200) return null;
    return file || (href ? { href, name: '' } : null);
  };

  const labels = sheets.map(({ id, title }) => (
    <li key={id} className="tape is-sheet" data-good={id}>
      <div className="tape-words">
        <b>{title}</b>
      </div>
      <button type="button" className="tape-open" aria-label={`Enlarge ${title}`} onClick={() => roomRef.current.open(id)} />
    </li>
  ));

  return (
    <div className={`page-transition store-page${lit || bright ? ' is-lit' : ''}${lit && some ? ' is-open' : ''}`} ref={stageRef}>
      <div className="darkroom-wall" />
      <ul className="darkroom-goods" aria-label="Your cart">
        {/* in the order they hang: the first one added comes first */}
        {labels}
        {[...goods].reverse().map((item) => (
          <Tape key={item.id} item={item} onRemove={onRemove} />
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

      {/* More than fits: the lines are pulled along (darkroomScene.js). */}
      <button type="button" className={`line-arrow is-back${some ? '' : ' is-gone'}`} aria-label="Previous prints" onClick={() => roomRef.current.turn(-1)}>‹</button>
      <button type="button" className={`line-arrow${some ? '' : ' is-gone'}`} aria-label="Next prints" onClick={() => roomRef.current.turn(1)}>›</button>

      <DarkroomTimer off={off} some={some} lit={lit} onTry={onTry} />
      <ReceiptPrinter goods={goods} lit={lit} fileOf={fileOf} />
      {opened ? <ContactSheet key={open.id} sheet={opened} from={open.from} onClose={onClose} /> : null}
      <div className="darkroom-night" />
      <div className="darkroom-safe" />
      <div className={`darkroom-dip${off && off !== 'before' ? ` is-dipping is-${off}` : ''}`} />
    </div>
  );
}

export default Store;
