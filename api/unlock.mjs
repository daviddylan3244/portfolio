// Checks the Store's access codes. It happens here, on the server, so that nobody finds a
// code in the page. A right one is answered with a pass, and the pass opens the files
// (api/download.mjs).
//
// There is the code everyone has, and there are codes for one person with limits
// (server/codes.mjs). Every try is written down for the dashboard.
//
// A setting of the project at Vercel, never in these files:
//   STORE_CODE   the code everyone has, six digits
import { randomBytes } from 'node:crypto';
import { loadCodes } from '../server/codes.mjs';
import { hasDatabase, run } from '../server/database.mjs';
import { FILES, linkTo } from '../server/files.mjs';
import { isOwn } from '../server/login.mjs';
import { writeNote } from '../server/notes.mjs';
import {
  answer, createLimit, deviceOf, isItem, placeOf, same, visitOf,
} from '../server/visitor.mjs';
import { covers, filesLeft, refusal } from '../src/utils/codeRules.mjs';

const HOUR_S = 60 * 60;
const PASS_LASTS_S = 12 * HOUR_S;
const MOST_ITEMS = 100;

// After ten wrong codes a visitor has to wait, so that nobody can try them all.
const wrongCodes = createLimit('code', 10, 10 * 60);

const linksTo = async (items) => Object.fromEntries(await Promise.all(
  items.map(async (item) => [item, await linkTo(item, PASS_LASTS_S * 1000)])
));

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const typed = String(body?.code ?? '').slice(0, 12);
  const cart = (Array.isArray(body?.cart) ? body.cart : []).filter(isItem).slice(0, MOST_ITEMS);
  if (!process.env.STORE_CODE) return answer(503);
  if (!cart.length) return answer(400);
  if (await wrongCodes.isReached(request)) return answer(429);

  const everyones = same(typed, process.env.STORE_CODE);
  const inStorage = cart.filter((item) => FILES[item]);
  let kept = null;
  try {
    if (hasDatabase()) kept = await loadCodes();
  } catch (error) {
    console.error('The codes could not be read:', error.message);
  }

  try {
    // Without the database only the code everyone has works, and nothing is written down.
    if (!kept) {
      if (everyones) return answer(200, { links: await linksTo(inStorage) });
      await wrongCodes.note(request);
      // It may be somebody's own code, which can't be looked up now.
      return answer(hasDatabase() ? 503 : 401);
    }

    const at = Date.now();
    const { visitor, from } = visitOf(body);
    const device = /^[a-z0-9]{8,24}$/.test(body.device) ? body.device : 'unknown';
    const where = { place: placeOf(request), on: deviceOf(request) };
    const own = await isOwn(request);
    const note = (code, ...more) => (
      own ? more.length && run(...more) : writeNote({ at, visitor, from, code: { cart, ...where, ...code } }, ...more)
    );

    const code = kept.codes.get(typed);
    if (!code && !everyones) {
      await wrongCodes.note(request);
      await note({ typed });
      return answer(401);
    }
    const which = code ? { code: typed } : { shared: true };
    const why = code ? refusal(code, cart, device) : !kept.shared && 'ended';
    if (why) {
      await note({ ...which, refused: why });
      return answer(403, { why });
    }

    // Asks for the links now, so that a click on Download doesn't have to wait.
    const opened = inStorage.filter((item) => !code || covers(code, item));
    await linksTo(opened);
    const pass = randomBytes(16).toString('hex');
    const ticket = randomBytes(4).toString('hex');
    await note(
      { ...which, ticket },
      ['SET', `pass:${pass}`, JSON.stringify({ ...which, ticket, visitor, from, ...where }), 'EX', PASS_LASTS_S],
      ...(code ? [['HSETNX', 'codes', `${typed} device ${device}`, JSON.stringify({ at, ...where })]] : [])
    );
    return answer(200, {
      pass,
      closed: code ? cart.filter((item) => !covers(code, item)) : [],
      left: code ? filesLeft(code) : null,
      taken: code ? Object.keys(code.taken) : [],
      links: {},
    });
  } catch (error) {
    console.error('The code was not checked:', error.message);
    return answer(503);
  }
}
