// The codes of the Store. Every person can have their own one, with limits; they are kept
// in the database, in one list called "codes":
//   "604118"                     { name, made, opens, files, ends, devices, off }
//   "604118 file photo-142"      { at }              one of its files was downloaded
//   "604118 device 3kf9a2…"      { at, place, on }   it was typed on this device
//   "shared"                     "off" while the code everyone has opens nothing
//
// What the parts mean is in src/utils/codeRules.mjs.
import { run } from './database.mjs';
import './photos.mjs';

export const readCodes = (list) => {
  const codes = new Map();
  let shared = true;
  for (let i = 0; i < list.length; i += 2) {
    const [code, kind, name] = list[i].split(' ');
    if (code === 'shared') {
      shared = list[i + 1] !== 'off';
      continue;
    }
    if (!codes.has(code)) codes.set(code, { code, taken: {}, usedOn: {} });
    const one = codes.get(code);
    const value = JSON.parse(list[i + 1]);
    if (kind === 'file') one.taken[name] = value;
    else if (kind === 'device') one.usedOn[name] = value;
    else Object.assign(one, value);
  }
  return { codes, shared };
};

export const loadCodes = async () => readCodes((await run(['HGETALL', 'codes']))[0] || []);
