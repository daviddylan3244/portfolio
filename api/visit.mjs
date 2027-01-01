// Writes down for the dashboard what a visitor opens. The page sends it (src/utils/counter.js).
import { hasDatabase, run } from '../server/database.mjs';
import { isOwn } from '../server/login.mjs';
import { isFull, writeNote } from '../server/notes.mjs';
import {
  answer, deviceOf, isBot, isItem, placeOf, visitOf,
} from '../server/visitor.mjs';

const MOST_LETTERS = 12000;
const PAGES = ['Home', 'Portfolio', 'Photography', 'Design Work', 'Resume', 'Store'];
const LONGEST_LOOK_S = 300;

const isPhoto = (number) => Number.isInteger(number) && number > 0 && number < 10000;
const MAKES_SENSE = {
  page: (name) => PAGES.includes(name),
  open: isPhoto,
  look: (number, seconds) => isPhoto(number) && seconds > 0 && seconds <= LONGEST_LOOK_S,
  cart: isItem,
};
const list = (value) => (Array.isArray(value) ? value : []);

export async function POST(request) {
  const at = Date.now();
  if (!hasDatabase() || isBot(request) || isFull(at)) return answer(200);
  const text = await request.text();
  if (text.length > MOST_LETTERS) return answer(413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return answer(400);
  }
  const { visitor, from } = visitOf(body);
  if (!visitor) return answer(400);

  const seen = list(body.seen).filter(isPhoto);
  const did = list(body.did).filter((one) => {
    const [kind, ...what] = list(one);
    return Object.hasOwn(MAKES_SENSE, kind) && MAKES_SENSE[kind](...what);
  });
  // Who is on the site now: everyone whose page has said so lately.
  const here = body.here ? [['ZADD', 'now', at, visitor]] : body.left ? [['ZREM', 'now', visitor]] : [];
  try {
    if (await isOwn(request)) return answer(200);
    if (seen.length || did.length || body.left) {
      const note = {
        at, visitor, from, place: placeOf(request), on: deviceOf(request), seen, did,
      };
      // Until when somebody was here.
      if (body.left) note.left = 1;
      await writeNote(note, ...here);
    }
    else if (here.length) await run(...here);
    return answer(200);
  } catch (error) {
    console.error('A visit was not written down:', error.message);
    return answer(503);
  }
}
