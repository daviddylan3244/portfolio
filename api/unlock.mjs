// Checks the Store's access code. It happens here, on the server, so that nobody
// finds the code in the page. The right one is answered with links to the files that
// are not on the site: they lie in a private storage (Vercel Blob) and open only with
// such a link.
//
// Two settings of the project at Vercel, never in these files:
//   STORE_CODE              the access code, six digits
//   BLOB_READ_WRITE_TOKEN   the key to the storage
import { createHash, timingSafeEqual } from 'node:crypto';
import { issueSignedToken, presignUrl } from '@vercel/blob';

// The files, by the id of their item in src/data/store-items.json.
const FILES = {
  'photo-sorter': 'Photo-Sorter.zip',
  'photo-sorter-mac': 'Photo-Sorter-for-Mac.zip',
};
const HOUR_MS = 60 * 60 * 1000;
const LINK_LASTS_MS = 12 * HOUR_MS;
const PASS_LASTS_MS = 24 * HOUR_MS;

// After ten wrong codes a visitor has to wait, so that nobody can try them all.
const MOST_WRONG = 10;
const WAIT_MS = 10 * 60 * 1000;
const wrongTimes = new Map();

const visitorOf = (request) => {
  const address = request.headers.get('x-real-ip') || '';
  // Whoever has one of the long addresses has a whole range of them.
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
};

const same = (one, other) => {
  const [a, b] = [one, other].map((text) => createHash('sha256').update(text).digest());
  return timingSafeEqual(a, b);
};

// The storage gives out a pass for a file, and a link is made from it here. Asking for
// one takes a moment, so it is used for as many links as it can make.
const passes = new Map();
const passFor = async (pathname, linkEnds) => {
  const kept = passes.get(pathname);
  if (kept?.validUntil >= linkEnds) return kept;
  const pass = await issueSignedToken({
    pathname,
    operations: ['get'],
    validUntil: Date.now() + PASS_LASTS_MS,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  passes.set(pathname, pass);
  return pass;
};

const linkTo = async (pathname) => {
  const validUntil = Date.now() + LINK_LASTS_MS;
  const pass = await passFor(pathname, validUntil);
  const { presignedUrl } = await presignUrl(pass, {
    operation: 'get', pathname, access: 'private', validUntil,
  });
  return presignedUrl;
};

const answer = (status, body = {}) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

export async function POST(request) {
  const code = process.env.STORE_CODE;
  if (!code) return answer(503);
  const body = await request.json().catch(() => null);
  const typed = String(body?.code ?? '');

  const now = Date.now();
  wrongTimes.forEach((times, visitor) => {
    const recent = times.filter((time) => now - time < WAIT_MS);
    if (recent.length) wrongTimes.set(visitor, recent);
    else wrongTimes.delete(visitor);
  });
  const visitor = visitorOf(request);
  const wrong = wrongTimes.get(visitor) || [];
  if (wrong.length >= MOST_WRONG) return answer(429);
  if (!same(typed, code)) {
    wrongTimes.set(visitor, [...wrong, now]);
    return answer(401);
  }
  wrongTimes.delete(visitor);

  try {
    const wanted = Object.keys(FILES).filter((id) => body.items?.includes?.(id));
    const links = await Promise.all(wanted.map(async (id) => [id, await linkTo(FILES[id])]));
    return answer(200, { links: Object.fromEntries(links) });
  } catch (error) {
    console.error('The storage gave no link:', error.message);
    return answer(503);
  }
}
