import React, { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { layOut } from '../utils/contactSheet';
import { behind, createPile, PILED, placesFor } from '../utils/contactPile';
import '../styles/ContactSheet.css';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(0.22, 0.9, 0.3, 1)';
const GROWS = 420;

// It comes from where it was seen: from = { x, y, width, tilt } on the screen.
const growFrom = (element, from) => {
  if (!from || calm()) return null;
  const box = element.getBoundingClientRect();
  const x = from.x - (box.left + box.right) / 2;
  const y = from.y - (box.top + box.bottom) / 2;
  return element.animate([
    { transform: `translate(${x}px, ${y}px) rotate(${from.tilt || 0}deg) scale(${from.width / element.offsetWidth})` },
    { transform: 'none' },
  ], { duration: GROWS, easing: EASE });
};

// So much of the window is free for the sheet: the × has a place beside it, or above it.
// view: tells how much of the window's edge a phone keeps for itself (ContactSheet.css).
const roomNow = (view) => {
  const [width, height] = [window.innerWidth, window.innerHeight];
  if (height > width) return { width: Math.min(width - 20, 900), height: height - 76, stacked: true };
  const style = view && getComputedStyle(view);
  const notch = style ? Math.max(parseFloat(style.scrollPaddingLeft) || 0, parseFloat(style.scrollPaddingRight) || 0) : 0;
  return { width: width - 2 * notch - (height < 500 ? 104 : 136), height: height - (height < 500 ? 14 : 40), stacked: false };
};

const planFor = (items, pages, { width, height }) => layOut(items, pages, width, height, { scale: Math.min(width, height) > 600 ? 1.4 : 1 });

// A page, whose pictures can be enlarged. first: the number of its first picture. open: they can
// be reached. onChoose: it is one of several, and a tap makes it large.
const Page = forwardRef(({ frames, first, open, hidden, label, style, number, onPick, onChoose }, ref) => (
  <div className={`contact-page${number ? ' is-card' : ''}`} data-page={number} style={style} ref={ref} aria-hidden={hidden || undefined}>
    {frames.map((frame, i) => (
      <button
        key={frame.item.id}
        type="button"
        tabIndex={open ? 0 : -1}
        aria-hidden={open ? undefined : true}
        aria-label={`Enlarge ${frame.item.title}`}
        style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
        onClick={(event) => {
          event.stopPropagation();
          onPick(event, first + i);
        }}
      >
        <img src={frame.item.picture.src} alt="" draggable="false" />
      </button>
    ))}
    {onChoose ? (
      <button
        type="button"
        className="contact-pick"
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          onChoose();
        }}
      />
    ) : null}
  </div>
));

// The contact sheet from the line, large. Several pages lie over each other: one takes them,
// and chooses the one to look at. A picture can be enlarged too.
function ContactSheet({ sheet, from, onClose }) {
  const viewRef = useRef(null);
  const paperRef = useRef(null);
  const printRef = useRef(null);
  const cards = useRef([]);
  // The tap that opened it ends in a click, which would already hit what is under the finger.
  const pressed = useRef(false);
  const { items, pages, title } = sheet;
  const many = pages > 1;
  const [one, setOne] = useState(null);
  const [start, setStart] = useState(null);
  // the page that is large, null while one is chosen
  const [at, setAt] = useState(many ? null : 0);
  const [room, setRoom] = useState(roomNow);
  useLayoutEffect(() => {
    const measure = () => setRoom((was) => {
      const now = roomNow(viewRef.current);
      return was.width === now.width && was.height === now.height && was.stacked === now.stacked ? was : now;
    });
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const plan = useMemo(() => planFor(items, pages, room), [items, pages, room]);
  const frames = useMemo(() => plan.pages.flat(), [plan]);
  const firsts = useMemo(() => plan.pages.map((_, i) => plan.pages.slice(0, i).flat().length), [plan]);

  // ---- the pages, moving ----

  const [pile] = useState(() => createPile(calm()));
  const places = useMemo(() => (many ? placesFor(pages, plan, room) : []), [many, pages, plan, room]);
  // Where somebody put one on the table, and in which order they lie: the first one is on top.
  const table = useRef({});
  const order = useRef(Array.from({ length: pages }, (_, i) => i));
  const atRef = useRef(at);
  atRef.current = at;

  const homeOf = useCallback((i) => ({ ...places[i], ...table.current[i] }), [places]);
  const lay = useCallback((now, { waits = 0, out = 0 } = {}) => {
    const top = order.current;
    top.forEach((i, deep) => {
      const z = pages - deep;
      // The one that was large goes behind the others.
      const by = out && deep === pages - 1 ? { to: { x: -0.78 * out * plan.width, y: 0.015 * plan.height, turn: -4.5 * out, big: 0.95 }, z } : null;
      pile.send(i, now === null ? homeOf(i) : (deep ? behind(deep, plan) : { x: 0, y: 0, turn: 0, big: 1 }), { z: out && !by ? z + 1 : z, by, waits: waits * deep });
      if (by) pile.cards[i].z = pages + 5;
    });
    pile.wake();
  }, [pile, pages, plan, homeOf]);

  // They come off the line as they hang there.
  const layRef = useRef(lay);
  layRef.current = lay;
  useLayoutEffect(() => {
    if (!many) {
      const grows = growFrom(paperRef.current, from);
      return () => grows?.cancel();
    }
    const box = paperRef.current.getBoundingClientRect();
    const seen = from || { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, width: 0.4 * box.width, tilt: 0 };
    pile.start(cards.current.slice(0, pages), Array.from({ length: pages }, (_, i) => ({
      x: seen.x - (box.left + box.right) / 2,
      y: seen.y - (box.top + box.bottom) / 2,
      turn: (seen.tilt || 0) + PILED[i % PILED.length],
      big: seen.width / box.width,
    })), (moves) => viewRef.current?.toggleAttribute('data-moving', moves));
    layRef.current(null, { waits: 0.045 });
    return () => pile.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pile, many, pages, from]);

  // The window has another size.
  const measured = useRef(plan);
  useLayoutEffect(() => {
    if (!many || measured.current === plan) return;
    measured.current = plan;
    table.current = {};
    lay(atRef.current);
    pile.settle();
  }, [many, plan, lay, pile]);

  // A picture that goes out of sight can't keep the keyboard.
  const freeFocus = () => viewRef.current.focus({ preventScroll: true });
  // Makes a page large, or shows all of them (null). to: which way the one before goes.
  const go = useCallback((next, to = 0) => {
    const was = atRef.current;
    if (next === was) {
      lay(was);
      return;
    }
    freeFocus();
    if (next !== null) order.current = [next, ...order.current.filter((i) => i !== next && i !== was), ...(was === null ? [] : [was])];
    lay(next, { out: was === null || next === null ? 0 : to || Math.sign(next - was) });
    setAt(next);
  }, [lay]);
  const turn = useCallback((by) => go((atRef.current + by + pages) % pages, by), [go, pages]);

  useLayoutEffect(() => {
    if (start && printRef.current) growFrom(printRef.current, start);
  }, [start]);

  // ---- mouse and finger ----

  const grab = useRef(null);
  const over = useRef(null);
  const lift = (i) => {
    if (over.current === i) return;
    [over.current, i].forEach((card) => {
      if (card === null || card === undefined || atRef.current !== null) return;
      const home = homeOf(card);
      pile.send(card, card === i ? { ...home, big: home.big * 1.035 } : home, {});
    });
    over.current = i;
    pile.wake();
  };
  const onPointer = useRef(null);
  onPointer.current = (event) => {
    const { type } = event;
    const page = event.target.closest?.('.contact-page');
    const card = page ? Number(page.dataset.page) - 1 : null;
    if (type === 'pointerdown') {
      pressed.current = true;
      grab.current = many && one === null && event.isPrimary && !event.button && card !== null && (at === null || card === at)
        ? { id: event.pointerId, card, x: event.clientX, y: event.clientY, from: { ...pile.cards[card].at }, speed: 0, at: event.timeStamp, far: 0 }
        : null;
      return;
    }
    const now = grab.current;
    if (!now || event.pointerId !== now.id) {
      if (type === 'pointermove' && many && one === null && event.pointerType === 'mouse' && at === null) lift(card);
      return;
    }
    const [x, y] = [event.clientX - now.x, event.clientY - now.y];
    const held = pile.cards[now.card];
    if (type === 'pointermove') {
      if (!now.moved) {
        if (Math.hypot(x, y) < 8) return;
        // From here on it isn't a click anymore.
        now.moved = true;
        pressed.current = false;
        viewRef.current.setPointerCapture?.(event.pointerId);
        held.held = true;
        held.by = null;
        held.waits = 0;
        if (at === null) held.z = pages + 5;
        viewRef.current.setAttribute('data-held', '');
      }
      const passed = Math.max(1, event.timeStamp - now.at);
      now.speed = 0.6 * now.speed + (0.4 * (x - now.far)) / passed;
      Object.assign(now, { far: x, at: event.timeStamp });
      const swing = Math.max(-7, Math.min(7, 5 * now.speed));
      held.to = at === null
        ? { x: now.from.x + x, y: now.from.y + y, turn: 0.45 * now.from.turn + swing, big: homeOf(now.card).big * 1.05, dark: 0 }
        : { x, y: 0.12 * y, turn: (4 * x) / plan.width, big: 1, dark: 0 };
      pile.wake();
      return;
    }
    grab.current = null;
    if (!now.moved) return;
    held.held = false;
    viewRef.current.removeAttribute('data-held');
    over.current = null;
    if (at !== null) {
      const fast = event.timeStamp - now.at < 90 && Math.abs(now.speed) > 0.35 && now.speed * x > 0;
      if (type !== 'pointercancel' && (fast || Math.abs(x) > 0.2 * plan.width)) turn(-Math.sign(x));
      else lay(at);
      return;
    }
    // It stays where it was put, but in the window.
    const [wide, high] = [window.innerWidth / 2 - 60, window.innerHeight / 2 - 60];
    const { turn: was } = homeOf(now.card);
    table.current[now.card] = {
      x: Math.max(-wide, Math.min(wide, now.from.x + x)),
      y: Math.max(-high, Math.min(high, now.from.y + y)),
      turn: 0.6 * was + Math.max(-4, Math.min(4, 4 * now.speed)),
    };
    order.current = [now.card, ...order.current.filter((i) => i !== now.card)];
    lay(null);
  };

  // The line behind it must not move along.
  useEffect(() => {
    const view = viewRef.current;
    const back = document.activeElement;
    view.focus({ preventScroll: true });
    const stop = (event) => {
      if (event.type !== 'wheel') onPointer.current(event);
      event.stopPropagation();
    };
    const kinds = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'];
    kinds.forEach((kind) => view.addEventListener(kind, stop, { passive: true }));
    return () => {
      kinds.forEach((kind) => view.removeEventListener(kind, stop));
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, []);

  // One step back: from a picture to its page, to all pages, to the line.
  const back = () => {
    if (one !== null) setOne(null);
    else if (many && at !== null) go(null);
    else onClose();
  };

  useEffect(() => {
    // From picture to picture. The page behind it is the one it is on.
    const step = (by) => {
      const next = (one + by + frames.length) % frames.length;
      setOne(next);
      const on = plan.pages.findIndex((page, i) => next < firsts[i] + page.length);
      if (!many || on === at) return;
      go(on);
      pile.settle();
    };
    // The keyboard stays in here.
    const tab = (event) => {
      const all = [...viewRef.current.querySelectorAll(one === null ? 'button:not([tabindex="-1"])' : '.contact-close')];
      const on = all.indexOf(document.activeElement);
      const next = all[(on + (event.shiftKey ? -1 : 1) + all.length + (on < 0 && event.shiftKey ? 1 : 0)) % all.length];
      event.preventDefault();
      next.focus({ preventScroll: true });
    };
    const onKey = (event) => {
      if (event.key === 'Tab') {
        event.stopPropagation();
        tab(event);
        return;
      }
      const next = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (event.key !== 'Escape' && !next) return;
      event.stopPropagation();
      if (!next) back();
      else if (one !== null) step(next);
      else if (many && at !== null) turn(next);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const enlarge = (event, i) => {
    const box = event.currentTarget.getBoundingClientRect();
    setStart({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, width: box.width });
    setOne(i);
  };

  const item = one === null ? null : frames[one].item;
  const size = { width: plan.width, height: plan.height };
  return (
    <div
      className="contact-view"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      ref={viewRef}
      data-at={at === null ? 'all' : at + 1}
      onClick={back}
      onClickCapture={(event) => { if (event.detail && !pressed.current) event.stopPropagation(); }}
    >
      <div className={`contact-paper${many ? ' is-pile' : ''}`} style={size} ref={paperRef}>
        {plan.pages.map((page, i) => (
          <Page
            key={i}
            number={many ? i + 1 : undefined}
            frames={page}
            first={firsts[i]}
            open={at === i}
            hidden={at !== null && at !== i}
            label={`Page ${i + 1} of ${pages}`}
            style={size}
            onPick={enlarge}
            onChoose={many && at === null ? () => go(i) : undefined}
            ref={(element) => { cards.current[i] = element; }}
          />
        ))}
      </div>
      {many && at !== null ? (
        <div className="contact-turn" onClick={(event) => event.stopPropagation()}>
          <button type="button" className="contact-all" aria-label="All pages" onClick={() => go(null)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.5 4.2 19.6 5.6 18.2 17" />
              <path d="M4.5 7H15.5V20H4.5Z" />
            </svg>
          </button>
          {plan.pages.map((_, i) => (
            <button
              key={i}
              type="button"
              className="contact-tab"
              data-page={i + 1}
              aria-label={`Page ${i + 1}`}
              aria-current={at === i}
              onClick={() => go(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      ) : null}
      <div className={`contact-veil${item ? ' is-on' : ''}`} />
      {item ? (
        <div
          className="contact-one"
          onClick={(event) => {
            event.stopPropagation();
            setOne(null);
          }}
        >
          <figure style={{ '--shape': item.picture.width / item.picture.height }} ref={printRef}>
            <img src={item.picture.src} alt={item.title} />
            <figcaption>{item.title}</figcaption>
          </figure>
        </div>
      ) : null}
      <button type="button" className="contact-close" aria-label="Close" onClick={(event) => { event.stopPropagation(); if (item) setOne(null); else onClose(); }}>
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1 9 9M9 1 1 9" /></svg>
      </button>
    </div>
  );
}

export default ContactSheet;
