// What a code of the Store with limits allows. The server decides with this
// (api/unlock.mjs, api/download.mjs), and the dashboard shows it.
//
// opens is "any", one kind of things ("photos", "design" or "software"), or a list of the
// things themselves and of groups of photos, like ["photo-142", "photo-sorter",
// "group:place:Mexico"]. ends is the last day. Without a limit files and devices are 0 and ends
// is "". taken has the files that were downloaded with it, usedOn the devices it was typed on.
import { dayOf } from './days.mjs';
import { isGroup, isInGroup } from './photoGroups.mjs';

export const kindOf = (item) => {
  if (/^photo-\d+$/.test(item) || isGroup(item)) return 'photos';
  return item.startsWith('photo-sorter') ? 'software' : 'design';
};
// Photo Sorter for Windows and for Mac are one thing.
const thingOf = (item) => (kindOf(item) === 'software' ? 'photo-sorter' : item);
export const covers = ({ opens }, item) => (
  opens === 'any' || opens === kindOf(item)
  || (Array.isArray(opens) && opens.some((one) => one === thingOf(item) || isInGroup(item, one)))
);

export const hasEnded = (code, now = Date.now()) => Boolean(code.off || (code.ends && dayOf(now) > code.ends));
export const filesLeft = (code) => (
  code.files ? Math.max(code.files - Object.keys(code.taken).length, 0) : null
);
// The same file again doesn't count.
export const mayTake = (code, item) => (
  covers(code, item) && (Boolean(code.taken[item]) || filesLeft(code) !== 0)
);

// Why a code opens nothing for this cart on this device, or "" if it does.
export const refusal = (code, cart, device) => {
  if (hasEnded(code)) return 'ended';
  if (!cart.some((item) => covers(code, item))) return Array.isArray(code.opens) ? 'other' : code.opens;
  if (!cart.some((item) => mayTake(code, item))) return 'used';
  const isNew = !code.usedOn[device];
  return code.devices && isNew && Object.keys(code.usedOn).length >= code.devices ? 'devices' : '';
};
