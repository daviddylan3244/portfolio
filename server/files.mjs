// The files of the Store that are not on the site. They lie in a private storage (Vercel
// Blob) and open only with a link that is made here.
//
// A setting of the project at Vercel, never in these files:
//   BLOB_READ_WRITE_TOKEN   the key to the storage
import { issueSignedToken, presignUrl } from '@vercel/blob';

// By the id of their item in src/data/store-items.json, with their size.
export const FILES = {
  'photo-sorter': { name: 'Photo-Sorter.zip', mb: 40 },
  'photo-sorter-mac': { name: 'Photo-Sorter-for-Mac.zip', mb: 80 },
};
const PASS_LASTS_MS = 24 * 60 * 60 * 1000;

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

export const linkTo = async (item, lastsMs) => {
  const pathname = FILES[item].name;
  const validUntil = Date.now() + lastsMs;
  const pass = await passFor(pathname, validUntil);
  const { presignedUrl } = await presignUrl(pass, {
    operation: 'get', pathname, access: 'private', validUntil,
  });
  return presignedUrl;
};
