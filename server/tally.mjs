// The numbers of one day, from the notes that were written down during it.
//
// A note is { at, visitor, from } with what happened, and since January 2027 also with the
// place (the city of the visitor), with the device it was on, and { left } when the page was left.
//   seen: [142, 29]            photos that came onto the screen
//   did: [['page', 'Resume']]  opened a page
//        [['open', 142]]       opened a photo
//        [['look', 142, 14]]   looked at it for so many seconds
//        [['cart', 'photo-142']]
//   code: { … }                typed a code (api/unlock.mjs)
//   file: { … }                downloaded something (api/download.mjs), again doesn't count
// or { at, ai, page }: an AI opened a page (api/ai.mjs), which makes it no visitor.
import { hourOf } from '../src/utils/days.mjs';

// When each AI came is kept for the last ones of a day or a month. The others are only counted.
const AIS_A_DAY = 100;
const AIS_A_MONTH = 300;
// The same for the visits, each with what was done in it and when. Whoever does nothing for
// half an hour and then goes on has come back.
const VISITS_A_DAY = 100;
const VISITS_A_MONTH = 300;
const STEPS_A_VISIT = 150;
const BREAK_MS = 30 * 60 * 1000;

const add = (list, name, much = 1) => {
  list[name] = (list[name] || 0) + much;
};

const nothingYet = () => ({
  visitors: 0, hours: {}, from: {}, pages: {}, photos: {}, carts: {}, codes: [], files: [], ais: {}, aiVisits: [], visits: [],
});

export const createTally = () => {
  const day = nothingYet();
  // What a visitor has done before counts once a day.
  const before = new Set();
  const isNew = (...what) => {
    const key = what.join(' ');
    if (before.has(key)) return false;
    before.add(key);
    return true;
  };
  const photo = (number) => {
    day.photos[number] ||= {};
    return day.photos[number];
  };
  const saw = (visitor, number) => {
    if (isNew(visitor, 'saw', number)) add(photo(number), 'seen');
  };

  // { at, last, visitor, from, place, on, did: [[at, 'open', 142, 14]] }, 14 are seconds. again:
  // the visitor was here before on this day.
  const visits = new Map();
  const visitOf = (note, isQuiet) => {
    const { at, visitor, from } = note;
    let one = visits.get(visitor);
    if (!one || at - one.last > BREAK_MS) {
      if (isQuiet) return null;
      one = { at, visitor, from, did: [], ...(one ? { again: 1 } : {}) };
      visits.set(visitor, one);
      day.visits.push(one);
      if (day.visits.length > VISITS_A_DAY) day.visits.shift();
    }
    one.last = at;
    one.place ||= note.place || note.code?.place;
    one.on ||= note.on || note.code?.on;
    return one;
  };
  const addStep = (visit, at, [kind, what, seconds]) => {
    if (kind === 'look') {
      const photoStep = visit.did.findLast(([, other, number]) => other === 'open' && number === what);
      if (photoStep) photoStep[3] = (photoStep[3] || 0) + seconds;
    } else if (visit.did.length < STEPS_A_VISIT) visit.did.push([at, kind, what]);
    else visit.more = (visit.more || 0) + 1;
  };

  const DOES = {
    page: ({ visitor }, name) => {
      if (isNew(visitor, 'page', name)) add(day.pages, name);
    },
    open: ({ visitor, from, at }, number) => {
      saw(visitor, number);
      const one = photo(number);
      add(one, 'opened');
      add(one.from ||= {}, from);
      add(one.hours ||= {}, hourOf(at));
      if (isNew(visitor, 'open', number)) add(one, 'by');
    },
    look: (note, number, seconds) => {
      add(photo(number), 'seconds', seconds);
    },
    cart: ({ visitor, from, at }, item) => {
      if (!isNew(visitor, 'cart', item)) return;
      day.carts[item] ||= { count: 0, from: {}, hours: {} };
      const one = day.carts[item];
      one.count += 1;
      add(one.from, from);
      add(one.hours, hourOf(at));
    },
  };

  return {
    day,
    add: (note) => {
      const {
        at, visitor, from, ai, page,
      } = note;
      if (ai) {
        add(day.ais[ai] ||= {}, page);
        day.aiVisits.push([at, ai, page]);
        if (day.aiVisits.length > AIS_A_DAY) day.aiVisits.shift();
        return;
      }
      const { seen = [], did = [] } = note;
      // Nothing new was done, somebody only stayed until now.
      const isQuiet = !seen.length && !note.code && !note.file && did.every(([kind]) => kind === 'look');
      const visit = visitor && visitOf(note, isQuiet);
      if (isQuiet && !did.length) return;
      if (visit) did.forEach((what) => addStep(visit, at, what));
      if (visitor && isNew(visitor, 'came')) {
        day.visitors += 1;
        add(day.hours, hourOf(at));
        add(day.from, from);
      }
      seen.forEach((number) => saw(visitor, number));
      did.forEach(([kind, ...what]) => DOES[kind]?.(note, ...what));
      if (note.code) day.codes.push({ at, visitor, from, ...note.code });
      if (note.file && isNew(note.file.ticket, 'file', note.file.item)) {
        day.files.push({ at, visitor, from, ...note.file });
      }
    },
  };
};

const addAll = (to, list = {}) => Object.entries(list).forEach(([name, much]) => add(to, name, much));

// Several days as one. The hours are left out, they are only for the day it is.
export const together = (days) => {
  const all = nothingYet();
  days.forEach((day) => {
    all.visitors += day.visitors;
    ['from', 'pages'].forEach((name) => addAll(all[name], day[name]));
    ['photos', 'carts'].forEach((name) => {
      Object.entries(day[name]).forEach(([id, { from, hours, ...counts }]) => {
        const one = all[name][id] ||= {};
        addAll(one, counts);
        if (from) addAll(one.from ||= {}, from);
      });
    });
    all.codes.push(...day.codes);
    all.files.push(...day.files);
    Object.entries(day.ais || {}).forEach(([ai, pages]) => addAll(all.ais[ai] ||= {}, pages));
    all.aiVisits.push(...(day.aiVisits || []));
    all.visits.push(...(day.visits || []));
  });
  all.aiVisits = all.aiVisits.slice(-AIS_A_MONTH);
  all.visits = all.visits.slice(-VISITS_A_MONTH);
  return all;
};
