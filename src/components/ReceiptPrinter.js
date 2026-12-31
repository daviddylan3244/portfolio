import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { downloadAll } from '../utils/downloadAll';
import machine from '../assets/receipt-printer.webp';
import '../styles/ReceiptPrinter.css';

const ZIP = 'daviddylan-digital.zip';
// The light flickers on first (Store.css), then it prints.
const WAITS_MS = 950;
// In a narrower window it has to wait until the timer is out of the way (Store.css).
const NARROW = '(max-width: 1100px)';
const WAITS_NARROW_MS = 1900;
const LINE_MS = 115;
// The prints may still be moving in: it looks again until they hang still, but not for ever.
const LOOKS_MS = 160;
const LOOKS = 22;
// So much stays free above the receipt.
const AIR = 16;
const MOST = 470;

const dollars = (amount) => (Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`);
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// Things with the same name are one line, with x2 after the name. Only an app for both
// computers is two lines, and each says for which one it is.
const linesOf = (goods) => {
  const lines = new Map();
  goods.forEach((item) => {
    const twice = !item.download && goods.some((other) => other.title === item.title && other.kind !== item.kind);
    const name = twice ? `${item.title} (${item.kind})` : item.title;
    const line = lines.get(name) || { name, times: 0, price: 0, crossedOut: true };
    line.times += 1;
    line.price += item.price;
    line.crossedOut = line.crossedOut && Boolean(item.crossedOut);
    lines.set(name, line);
  });
  return [...lines.values()];
};

const Price = ({ amount, crossedOut }) => (crossedOut ? <s>{dollars(amount)}</s> : <em>{dollars(amount)}</em>);

// It goes up line by line, with a short stop after each, like a real one.
const printIt = (paper, line) => {
  const all = paper.offsetHeight + 8;
  const steps = Math.max(5, Math.round(all / line));
  const frames = [{ transform: `translateY(${all}px)`, offset: 0 }];
  for (let i = 1; i <= steps; i += 1) {
    const y = `translateY(${all * (1 - i / steps)}px)`;
    frames.push({ transform: y, offset: (i - 0.45) / steps }, { transform: y, offset: i / steps });
  }
  return paper.animate(frames, { duration: Math.min(steps * LINE_MS, 2600), fill: 'backwards' });
};

// A receipt printer below the edge of the page: with the right code it prints what is in
// the cart, and "Download all" on it saves everything at once.
// fileOf(item): the file of a thing, { href, name }, from the Store.
function ReceiptPrinter({ goods, lit, fileOf }) {
  const [out, setOut] = useState(false);
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('Download all');
  // How many files the code opened, if it was not all of them.
  const [only, setOnly] = useState(null);
  const printerRef = useRef(null);
  const wayRef = useRef(null);
  const paperRef = useRef(null);
  const lines = useMemo(() => linesOf(goods), [goods]);
  const ready = lit && goods.length > 0;

  useEffect(() => {
    if (!ready) {
      setOut(false);
      setSays('Download all');
      setOnly(null);
      return undefined;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const waits = window.matchMedia(NARROW).matches ? WAITS_NARROW_MS : WAITS_MS;
    const timer = setTimeout(() => setOut(true), still ? 0 : waits);
    return () => clearTimeout(timer);
  }, [ready]);

  // Something was taken out of the cart: what it says is about what is left.
  useEffect(() => {
    setSays('Download all');
    setOnly(null);
  }, [goods]);

  // How much room there is between the printer and the prints above it.
  useLayoutEffect(() => {
    if (!out) return undefined;
    const roomNow = () => {
      const slot = wayRef.current.getBoundingClientRect();
      let above = 0;
      const page = printerRef.current.parentElement;
      // On a computer it is always whole, and may hang in front of a print.
      if (!page.hasAttribute('data-phone')) {
        const head = page.querySelector('.header-container').getBoundingClientRect();
        return Math.round(slot.bottom - head.bottom - AIR);
      }
      page.querySelectorAll('.tape').forEach((tape) => {
        const box = tape.getBoundingClientRect();
        // Those on another page will hang above it too, once the lines are pulled along.
        const middle = (box.left + box.right) / 2;
        const seen = ((middle % page.clientWidth) + page.clientWidth) % page.clientWidth;
        const half = box.width / 2 + 8;
        if (seen + half > slot.left && seen - half < slot.right) above = Math.max(above, box.bottom);
      });
      if (!above) above = page.getBoundingClientRect().top + 110;
      return Math.round(Math.min(MOST, slot.bottom - above - AIR));
    };
    let timer;
    const look = (before, left) => {
      const now = roomNow();
      if (left && Math.abs(now - before) > 2) timer = setTimeout(look, LOOKS_MS, now, left - 1);
      else setRoom(now);
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(look, 350, NaN, 0);
    };
    timer = setTimeout(look, LOOKS_MS, roomNow(), LOOKS);
    window.addEventListener('resize', later);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', later);
    };
  }, [out, goods]);

  const shown = out && room !== null;
  useLayoutEffect(() => {
    if (!shown || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const paper = paperRef.current;
    const printer = printerRef.current;
    const printing = printIt(paper, parseFloat(getComputedStyle(paper).lineHeight));
    printer.classList.add('is-printing');
    printing.onfinish = () => printer.classList.remove('is-printing');
    printer.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return () => {
      printing.cancel();
      printer.classList.remove('is-printing');
    };
  }, [shown]);

  const named = async (item) => {
    const file = await fileOf(item);
    return file && { href: file.href, name: file.name || `${item.title} for ${item.kind}.zip` };
  };

  const onGet = async () => {
    if (busy) return;
    setBusy(true);
    const all = goods.length;
    // In the order of the receipt.
    const say = (done) => setSays(all > 1 ? `Packing ${Math.min(done + 1, all)} of ${all}` : 'One moment');
    say(0);
    try {
      const saved = await downloadAll([...goods].reverse(), named, ZIP, say);
      setOnly(saved < all ? saved : null);
      setSays(saved ? 'Download again' : 'Try again');
    } catch {
      setSays('Try again');
    }
    setBusy(false);
  };

  // What fits: first the total and the button, then the lines, then the head.
  const line = room !== null && printerRef.current ? parseFloat(getComputedStyle(printerRef.current).lineHeight) : 15;
  const free = (room || 0) - line * 6.9;
  const fits = Math.floor(free / line);
  const list = [...lines].reverse();
  // On a phone it is always the short one.
  const phone = printerRef.current?.parentElement.hasAttribute('data-phone');
  const some = !phone && fits >= Math.min(3, list.length) ? list.slice(0, list.length > fits ? fits - 1 : fits) : [];
  const more = list.slice(some.length).reduce((sum, one) => sum + one.times, 0);
  const head = some.length > 0 && !more && free - some.length * line > line * 3.4;
  const total = goods.reduce((sum, item) => sum + item.price, 0);
  const files = count(goods.length, 'file');

  return (
    <div className="printer" ref={printerRef}>
      <img className="printer-box" src={machine} alt="" />
      <div className="receipt-way" ref={wayRef}>
        {shown ? (
          <div className="receipt" ref={paperRef}>
            <div className="receipt-paper">
              {head ? (
                <div className="receipt-head">
                  <b>daviddylan.digital</b>
                  <small>{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</small>
                </div>
              ) : null}
              {some.length ? (
                <ul>
                  {some.map(({ name, times, price, crossedOut }) => (
                    <li key={name}>
                      <span>{name}</span>
                      {times > 1 ? <b>x{times}</b> : null}
                      <Price amount={price} crossedOut={crossedOut} />
                    </li>
                  ))}
                  {more ? <li><span>and {more} more</span></li> : null}
                </ul>
              ) : null}
              <div className="receipt-total">
                <span>{some.length ? 'Total' : count(goods.length, 'item')}</span>
                <Price amount={total} crossedOut={goods.every((item) => item.crossedOut)} />
              </div>
              <button type="button" className="receipt-get" aria-busy={busy} onClick={onGet}>{says}</button>
              <small className="receipt-how">{(only !== null && `${only} of ${goods.length} in this code`) || (goods.length > 1 ? `${files} in one zip` : files)}</small>
            </div>
          </div>
        ) : null}
      </div>
      {/* the same picture once more, only what is in front of the paper */}
      <img className="printer-box is-front" src={machine} alt="" />
      <span className="timer-says" role="status">{busy || says !== 'Download all' ? says : ''}</span>
    </div>
  );
}

export default ReceiptPrinter;
