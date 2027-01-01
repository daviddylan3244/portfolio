// What happens on the site is written down in one list a day, a note at a time
// (tally.mjs). When a day is over its numbers are kept instead of the notes, and when a month
// is over those of all its days together.
import { run } from './database.mjs';
import { dayOf, daysAfter, daysFrom } from '../src/utils/days.mjs';
import { createTally, together } from './tally.mjs';

// More than this in one day is no visitors, and it would use up the database's month.
const MOST_A_DAY = 20000;
const NOTES_STAY_S = 7 * 24 * 60 * 60;
const NUMBERS_STAY_S = 400 * 24 * 60 * 60;
const AT_ONCE = 10;
// AIs come as often as they like, and they are not to use up the day of the visitors.
const MOST_AIS_A_DAY = 1000;
const THEIR_COUNT_STAYS_S = 2 * 24 * 60 * 60;

let hasBegun = false;
let fullDay = '';
let dayFullOfAis = '';

export const isFull = (at) => dayOf(at) === fullDay;

export const writeNote = async (note, ...more) => {
  const day = dayOf(note.at);
  if (isFull(note.at)) {
    if (more.length) await run(...more);
    return;
  }
  const begin = hasBegun ? [] : [['SET', 'since', day, 'NX']];
  const [length] = await run(['RPUSH', `log:${day}`, JSON.stringify(note)], ...more, ...begin);
  hasBegun = true;
  if (length >= MOST_A_DAY) fullDay = day;
};

export const writeAi = async (note) => {
  const day = dayOf(note.at);
  if (day === dayFullOfAis) return;
  const key = `ais:${day}`;
  const [count] = await run(['INCR', key], ['EXPIRE', key, THEIR_COUNT_STAYS_S]);
  if (count > MOST_AIS_A_DAY) dayFullOfAis = day;
  else await writeNote(note);
};

// Today's numbers go on from what this server has read before.
let current = null;
export const today = async (now, ...more) => {
  const day = dayOf(now);
  if (current?.day !== day) current = { day, read: 0, tally: createTally() };
  const { read, tally } = current;
  const [notes, ...rest] = await run(['LRANGE', `log:${day}`, read, -1], ...more);
  // Somebody else may have asked in the meantime.
  if (current.tally === tally && current.read === read) {
    notes.forEach((note) => tally.add(JSON.parse(note)));
    current.read += notes.length;
  }
  return [tally.day, ...rest];
};

export const pastDays = async (first, last) => {
  const days = daysFrom(first, last);
  if (!days.length) return {};
  const [kept] = await run(['MGET', ...days.map((day) => `sum:${day}`)]);
  const numbers = Object.fromEntries(days.map((day, i) => [day, kept[i] && JSON.parse(kept[i])]));
  // Days that were counted before the visits were listed are counted again, while their notes
  // are still there.
  const open = days.filter((day) => !numbers[day]?.visits);
  for (let i = 0; i < open.length; i += AT_ONCE) {
    const some = open.slice(i, i + AT_ONCE);
    // eslint-disable-next-line no-await-in-loop
    const logs = await run(...some.map((day) => ['LRANGE', `log:${day}`, 0, -1]));
    some.forEach((day, n) => {
      if (numbers[day] && !logs[n].length) {
        numbers[day].visits = [];
        return;
      }
      const tally = createTally();
      logs[n].forEach((note) => tally.add(JSON.parse(note)));
      numbers[day] = tally.day;
    });
    // eslint-disable-next-line no-await-in-loop
    await run(...some.flatMap((day) => [
      ['SET', `sum:${day}`, JSON.stringify(numbers[day]), 'EX', NUMBERS_STAY_S],
      ['EXPIRE', `log:${day}`, NOTES_STAY_S],
    ]));
  }
  return numbers;
};

// Whole months that are over, since the first day that was counted.
export const pastMonths = async (months, since) => {
  const known = months.filter((month) => month >= since.slice(0, 7));
  if (!known.length) return {};
  const [kept] = await run(['MGET', ...known.map((month) => `sum:${month}`)]);
  const numbers = {};
  for (let i = 0; i < known.length; i += 1) {
    const month = known[i];
    const before = kept[i] && JSON.parse(kept[i]);
    if (before?.visits) numbers[month] = before;
    else {
      const first = `${month}-01`;
      const last = daysAfter(`${daysAfter(first, 31).slice(0, 7)}-01`, -1);
      // eslint-disable-next-line no-await-in-loop
      numbers[month] = together(Object.values(await pastDays([first, since].sort().at(-1), last)));
      // eslint-disable-next-line no-await-in-loop
      await run(['SET', `sum:${month}`, JSON.stringify(numbers[month]), 'EX', NUMBERS_STAY_S]);
    }
  }
  return numbers;
};
