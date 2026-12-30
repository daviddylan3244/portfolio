// The groups of photos a code of the Store can be for: "group:place:Mexico",
// "group:film:35mm film", "group:tag:Dogs", or what is in both of two groups,
// "group:place:Mexico + film:Film".
//
// Which photos are in a group follows from what src/data/photo-info.json says about them, so
// one that is added to the site later is in its groups as well.
import { BEST_OF_2026 } from './bestPhotos.mjs';

const START = 'group:';
const AND = ' + ';
export const REGIONS = {
  DR: ['Dominican Republic'],
  MA: ['Massachusetts'],
  ME: ['Maine'],
  NY: ['New York'],
  NYC: ['New York City', 'New York'],
  PR: ['Puerto Rico'],
};
const TAKEN = {
  '35mm': ['Film', '35mm film'],
  '120 film': ['Film', '120 film'],
};

export const isGroup = (id) => typeof id === 'string' && /^group:[a-z]+:.{1,90}$/.test(id);
export const groupId = (...parts) => START + parts.map(({ kind, name }) => `${kind}:${name}`).join(AND);
// [{ kind, name }], one or two
export const partsOf = (id) => id.slice(START.length).split(AND).map((part) => {
  const [, kind, name] = /^([a-z]+):(.*)$/.exec(part) || [];
  return { kind, name };
});

// The page and the server read the file in their own ways, and each says here how.
let read = () => ({});
let photos = null;
export const readPhotosWith = (way) => {
  read = way;
  photos = null;
};

// All groups a photo is in. where is the place around a place.
export const groupsOf = (number) => {
  photos ||= read();
  const { details = '', year, tags = [] } = photos[number] || {};
  if (!details) return [];
  const [place, taken = ''] = details.split(' · ');
  const parts = place.split(', ');
  const region = parts.pop();
  const places = [...parts, ...(REGIONS[region] || [region])];
  return [
    ...places.map((name, i) => ({ kind: 'place', name, where: places[i + 1] })),
    ...(TAKEN[taken] || [taken]).map((name) => ({ kind: 'film', name })),
    { kind: 'look', name: tags.some((tag) => /^b&w/i.test(tag)) ? 'Black and white' : 'Color' },
    ...(year ? [{ kind: 'year', name: String(year) }] : []),
    ...(BEST_OF_2026.includes(number) ? [{ kind: 'best', name: 'Best of 2026' }] : []),
    ...tags.map((name) => ({ kind: 'tag', name })),
  ].filter(({ name }) => name);
};

export const isInGroup = (item, id) => {
  const number = /^photo-(\d+)$/.exec(item)?.[1];
  if (!number || !isGroup(id)) return false;
  const own = groupsOf(Number(number)).map((one) => groupId(one).toLowerCase());
  return partsOf(id).every((part) => own.includes(groupId(part).toLowerCase()));
};
