// The dashboard's numbers, and the codes that are made there. Only for whoever is logged
// in (server/login.mjs).
//
// A setting of the project at Vercel, never in these files:
//   DASHBOARD_PASSWORD
import { randomInt } from 'node:crypto';
import { readCodes } from '../server/codes.mjs';
import { hasDatabase, run } from '../server/database.mjs';
import {
  dayOf, daysAfter, hourOf, monthOf, yearTo,
} from '../src/utils/days.mjs';
import { isGroup } from '../src/utils/photoGroups.mjs';
import { isLoggedIn, logIn, logOut, stayLoggedIn } from '../server/login.mjs';
import { pastDays, pastMonths, today } from '../server/notes.mjs';
import {
  answer, createLimit, isItem, same,
} from '../server/visitor.mjs';

const MOST_DAYS = 60;
const MOST_PICKED = 20;
// A page that is open says so once a minute (src/utils/counter.js).
const HERE_MS = 90 * 1000;
const FREE_MB = 10 * 1000;

const wrongPasswords = createLimit('login', 5, 15 * 60);
const isReady = () => hasDatabase() && Boolean(process.env.DASHBOARD_PASSWORD);

const numbers = async (now, days, withYear) => {
  const day = dayOf(now);
  const [tally, here, list, mb, since] = await today(
    now,
    ['ZCOUNT', 'now', now - HERE_MS, '+inf'],
    ['HGETALL', 'codes'],
    ['GET', `mb:${monthOf(now)}`],
    ['GET', 'since']
  );
  const { codes, shared } = readCodes(list || []);
  const first = [daysAfter(day, 1 - days), since || day].sort().at(-1);
  return {
    day,
    hour: hourOf(now),
    here,
    since: since || day,
    days: { ...(await pastDays(first, daysAfter(day, -1))), [day]: tally },
    ...(withYear ? { months: await pastMonths(yearTo(day).slice(0, -1), since || day) } : {}),
    codes: [...codes.values()],
    shared,
    storage: { mb: Number(mb) || 0, free: FREE_MB },
  };
};

export async function GET(request) {
  if (!isReady()) return answer(503, { why: 'not set up' });
  try {
    if (!(await isLoggedIn(request))) return answer(401);
    const asked = new URL(request.url).searchParams;
    const days = Math.min(Math.max(Number(asked.get('days')) || 1, 1), MOST_DAYS);
    const now = Date.now();
    // More than today is asked for when the page opens.
    const cookie = days > 1 ? await stayLoggedIn(request) : {};
    if (days > 1) await run(['ZREMRANGEBYSCORE', 'now', 0, now - HERE_MS]);
    return answer(200, await numbers(now, days, asked.has('year')), cookie);
  } catch (error) {
    console.error('The dashboard has no numbers:', error.message);
    return answer(503);
  }
}

const isWhole = (number, most) => Number.isInteger(number) && number >= 0 && number <= most;
const readWish = ({ name, opens, files, days, devices }) => {
  const picked = Array.isArray(opens) ? [...new Set(opens)].filter((one) => isItem(one) || isGroup(one)) : null;
  const wish = {
    name: String(name ?? '').trim().slice(0, 24),
    opens: picked || opens,
    // Out of a group they take as many as the code is good for.
    files: picked && !picked.some(isGroup) ? picked.length : files,
    days,
    devices,
  };
  const makesSense = wish.name
    && (picked ? picked.length > 0 && picked.length <= MOST_PICKED : ['any', 'photos', 'design', 'software'].includes(opens))
    && isWhole(wish.files, 99) && isWhole(days, 366) && isWhole(devices, 99);
  return makesSense ? wish : null;
};

const save = (code, { code: _, taken, usedOn, ...rest }) => ['HSET', 'codes', code, JSON.stringify(rest)];

const DOES = {
  make: async (body, codes) => {
    const wish = readWish(body);
    if (!wish) return answer(400);
    let code;
    do code = String(randomInt(100000, 1000000));
    while (codes.has(code) || same(code, process.env.STORE_CODE || ''));
    const { days, ...rest } = wish;
    const made = Date.now();
    await run(save(code, { ...rest, made, ends: days ? daysAfter(dayOf(made), days) : '' }));
    return answer(200, { code });
  },
  // One more file or device, or more days, for a code that has such a limit.
  add: async ({ code, what, much }, codes) => {
    const one = codes.get(code);
    if (!one || !isWhole(much, 31) || !['files', 'days', 'devices'].includes(what)) return answer(400);
    if (what === 'days') {
      if (one.ends) one.ends = daysAfter([one.ends, dayOf(Date.now())].sort().at(-1), much);
    } else if (one[what]) one[what] += much;
    await run(save(code, one));
    return answer(200);
  },
  switch: async ({ code, on }, codes) => {
    if (code === 'shared') {
      await run(['HSET', 'codes', 'shared', on ? 'on' : 'off']);
      return answer(200);
    }
    const one = codes.get(code);
    if (!one) return answer(400);
    one.off = on ? undefined : Date.now();
    await run(save(code, one));
    return answer(200);
  },
};

export async function POST(request) {
  if (!isReady()) return answer(503);
  const body = await request.json().catch(() => null);
  try {
    if (body?.do === 'log in') {
      if (await wrongPasswords.isReached(request)) return answer(429);
      if (!same(String(body.password ?? ''), process.env.DASHBOARD_PASSWORD)) {
        await wrongPasswords.note(request);
        return answer(401);
      }
      return answer(200, {}, await logIn());
    }
    if (body?.do === 'log out') return answer(200, {}, await logOut(request));
    if (!(await isLoggedIn(request))) return answer(401);
    if (!Object.hasOwn(DOES, body?.do)) return answer(400);
    const [list] = await run(['HGETALL', 'codes']);
    return await DOES[body.do](body, readCodes(list || []).codes);
  } catch (error) {
    console.error('The dashboard could not do it:', error.message);
    return answer(503);
  }
}
