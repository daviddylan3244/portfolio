// One click on Download in the Store. The pass from the right code (api/unlock.mjs) says
// what it may open. For a file that is not on the site the answer has a link to it.
import { readCodes } from '../server/codes.mjs';
import { run } from '../server/database.mjs';
import { monthOf } from '../src/utils/days.mjs';
import { FILES, linkTo } from '../server/files.mjs';
import { isOwn } from '../server/login.mjs';
import { writeNote } from '../server/notes.mjs';
import { answer, isItem } from '../server/visitor.mjs';
import { filesLeft, hasEnded, mayTake } from '../src/utils/codeRules.mjs';

// Long enough for a slow connection that has to start again.
const LINK_LASTS_MS = 60 * 60 * 1000;
const MONTH_STAYS_S = 70 * 24 * 60 * 60;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const item = isItem(body?.item) && body.item;
  if (!item || !/^[a-f0-9]{32}$/.test(body.pass)) return answer(400);
  try {
    const [kept, list] = await run(['GET', `pass:${body.pass}`], ['HGETALL', 'codes']);
    if (!kept) return answer(401);
    const at = Date.now();
    const { visitor, from, ...pass } = JSON.parse(kept);
    const { codes, shared } = readCodes(list || []);
    const code = codes.get(pass.code);
    if (code ? hasEnded(code) : !shared) return answer(403, { why: 'ended' });
    if (code && !mayTake(code, item)) return answer(403, { why: 'used', left: filesLeft(code) });

    const file = FILES[item];
    const href = file && await linkTo(item, LINK_LASTS_MS);
    const more = [];
    if (code && !code.taken[item]) {
      code.taken[item] = { at };
      more.push(['HSETNX', 'codes', `${pass.code} file ${item}`, JSON.stringify({ at })]);
    }
    if (file) {
      const month = `mb:${monthOf(at)}`;
      more.push(['INCRBY', month, file.mb], ['EXPIRE', month, MONTH_STAYS_S]);
    }
    if (!(await isOwn(request))) await writeNote({ at, visitor, from, file: { item, ...pass } }, ...more);
    else if (more.length) await run(...more);
    return answer(200, { href, left: code ? filesLeft(code) : null });
  } catch (error) {
    console.error('The download did not start:', error.message);
    return answer(503);
  }
}
