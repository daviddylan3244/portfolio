// What a request says about who sent it. No name and no address is kept, only the city
// and the sort of device: a visitor is a random word that the page makes up anew every day.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { hasDatabase, run } from './database.mjs';
import { aiOf } from '../src/utils/ais.mjs';

export const answer = (status, body = {}, headers = {}) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', ...headers },
});

export const same = (one, other) => {
  const [a, b] = [one, other].map((text) => createHash('sha256').update(text).digest());
  return timingSafeEqual(a, b);
};

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|python/i;
export const isBot = ({ headers }) => BOT.test(headers.get('user-agent') || 'bot') || Boolean(aiOf(headers));

const BROWSERS = [
  [/Instagram/, 'Instagram'], [/FBAN|FBAV/, 'Facebook'], [/LinkedInApp/, 'LinkedIn'],
  [/EdgA?\/|EdgiOS/, 'Edge'], [/OPR\/|OPiOS/, 'Opera'], [/SamsungBrowser/, 'Samsung'],
  [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
];
const DEVICES = [
  [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'],
  [/CrOS/, 'Chromebook'], [/Macintosh/, 'Mac'], [/Linux/, 'Linux'],
];
const named = (list, words, or) => list.find(([look]) => look.test(words))?.[1] || or;

// "Windows, Chrome"
export const deviceOf = (request) => {
  const words = request.headers.get('user-agent') || '';
  return `${named(DEVICES, words, 'Other device')}, ${named(BROWSERS, words, 'other browser')}`;
};

// "Boston, MA" or "Stockholm, Sweden": Vercel's guess from the internet connection.
const COUNTRIES = new Intl.DisplayNames(['en'], { type: 'region' });
export const placeOf = (request) => {
  const header = (name) => request.headers.get(`x-vercel-ip-${name}`) || '';
  const country = header('country');
  try {
    const land = country && country !== 'US' ? COUNTRIES.of(country) : header('country-region');
    return [decodeURIComponent(header('city')), land].filter(Boolean).join(', ') || 'Unknown place';
  } catch {
    return country || 'Unknown place';
  }
};

// What the page says about its visitor, or nothing if it makes no sense.
const word = (value, look) => (look.test(value) ? value : '');
export const visitOf = (body) => ({
  visitor: word(body?.visitor, /^[a-z0-9]{8,24}$/),
  from: word(body?.from, /^[\w .&'-]{1,40}$/) || 'Direct link',
});

// The things of the Store: photo-142, photo-sorter, photo-sorter-mac.
const ITEM = /^photo-(\d{1,4}|sorter|sorter-mac)$/;
export const isItem = (item) => ITEM.test(item);

const addressOf = (request) => {
  const address = request.headers.get('x-real-ip') || '';
  // Whoever has one of the long addresses has a whole range of them.
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
};

// Allows so many tries in so many seconds. They are kept here and, as there can be more
// than one of these servers, in the database: under a word made from the address, which
// can't be turned back, and only until the time is over.
export const createLimit = (name, most, seconds) => {
  const times = new Map();
  const recent = (address) => {
    const now = Date.now();
    times.forEach((list, who) => {
      const left = list.filter((time) => now - time < seconds * 1000);
      if (left.length) times.set(who, left);
      else times.delete(who);
    });
    return times.get(address) || [];
  };
  const keyFor = (address) => (
    `tries:${name}:${createHmac('sha256', process.env.KV_REST_API_TOKEN).update(address).digest('hex').slice(0, 24)}`
  );
  const ask = async (...commands) => {
    if (!hasDatabase()) return [];
    return run(...commands).catch((error) => {
      console.error('The tries could not be counted:', error.message);
      return [];
    });
  };
  return {
    isReached: async (request) => {
      const address = addressOf(request);
      if (recent(address).length >= most) return true;
      const [count] = await ask(['GET', keyFor(address)]);
      return Number(count) >= most;
    },
    note: async (request) => {
      const address = addressOf(request);
      times.set(address, [...recent(address), Date.now()]);
      const key = hasDatabase() && keyFor(address);
      await ask(['SET', key, 0, 'EX', seconds, 'NX'], ['INCR', key]);
    },
  };
};
