// Who may see the dashboard: whoever has typed its password in this browser. The browser
// gets a long random word for it, and the database knows only its fingerprint:
//   login:<fingerprint>   it may see the dashboard
//   own:<fingerprint>     it is the owner's, so nothing that is done in it is counted. It
//                         stays that when the owner logs out.
import { createHash, randomBytes } from 'node:crypto';
import { run } from './database.mjs';

const DAY_S = 24 * 60 * 60;
const LOGIN_STAYS_S = 90 * DAY_S;
// No browser keeps a word for longer.
const OWN_STAYS_S = 400 * DAY_S;
const TRUST_MS = 5 * 60 * 1000;

const wordOf = (request) => /(?:^|;\s*)dashboard=([a-f0-9]{64})/.exec(request.headers.get('cookie') || '')?.[1];
const keyOf = (kind, word) => `${kind}:${createHash('sha256').update(word).digest('hex')}`;
const newWord = () => randomBytes(32).toString('hex');
const own = (word) => ['SET', keyOf('own', word), 1, 'EX', OWN_STAYS_S];
const cookie = (word) => ({
  'Set-Cookie': `dashboard=${word}; Path=/api; Max-Age=${OWN_STAYS_S}; HttpOnly; Secure; SameSite=Strict`,
});

// Asked for every few seconds, so the database is only asked now and then.
const trusted = new Map();
const isKnown = async (kind, request) => {
  const word = wordOf(request);
  if (!word) return false;
  const key = keyOf(kind, word);
  if (trusted.get(key) > Date.now()) return true;
  const [found] = await run(['GET', key]);
  if (found) trusted.set(key, Date.now() + TRUST_MS);
  else trusted.delete(key);
  return Boolean(found);
};

export const isLoggedIn = (request) => isKnown('login', request);

// The owner's own visits, codes and downloads are not counted. COUNT_OWN is only set
// where the dashboard is tried out.
export const isOwn = async (request) => !process.env.COUNT_OWN && isKnown('own', request);

export const logIn = async () => {
  const word = newWord();
  await run(['SET', keyOf('login', word), 1, 'EX', LOGIN_STAYS_S], own(word));
  return cookie(word);
};

export const stayLoggedIn = async (request) => {
  const word = wordOf(request);
  await run(['EXPIRE', keyOf('login', word), LOGIN_STAYS_S], own(word));
  return cookie(word);
};

// The browser gets another word, with which it is only the owner's.
export const logOut = async (request) => {
  if (!(await isLoggedIn(request))) return {};
  const [word, next] = [wordOf(request), newWord()];
  trusted.delete(keyOf('login', word));
  await run(['DEL', keyOf('login', word), keyOf('own', word)], own(next));
  return cookie(next);
};
