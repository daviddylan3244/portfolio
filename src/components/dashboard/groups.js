// The groups of photos a code can be for (src/utils/photoGroups.mjs), to be found by a word.
import photoInfo from '../../data/photo-info.json';
import photoManifest from '../../data/photo-manifest.json';
import photosLeftOut from '../../data/photos-left-out.json';
import { BEST_OF_2026 } from '../../utils/bestPhotos.mjs';
import {
    REGIONS, groupId, groupsOf, isGroup, partsOf, readPhotosWith,
} from '../../utils/photoGroups.mjs';
import { buildPhotoSearchIndex } from '../../utils/photoSearch';
import { itemFor, photoId } from '../../utils/storeItems';

readPhotosWith(() => photoInfo);

export const PHOTOS = buildPhotoSearchIndex(photoManifest, photoInfo, photosLeftOut)
    .filter(({ number }) => itemFor(photoId(number)));

// "B&W" is one word, and "loiza" finds Loíza.
export const wordsOf = (text) => text.normalize('NFD').replace(/[\u0300-\u036f&]/g, '').toLowerCase()
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Every group with its photos, those of the best of 2026 first.
const singles = new Map();
const isBest = ({ number }) => BEST_OF_2026.includes(number);
const keyOf = (part) => groupId(part).toLowerCase();
[...PHOTOS].sort((one, other) => isBest(other) - isBest(one)).forEach(({ number }) => {
    groupsOf(number).forEach((part) => {
        const key = keyOf(part);
        if (!singles.has(key)) singles.set(key, { ...part, numbers: new Set() });
        singles.get(key).numbers.add(number);
    });
});

const PHRASES = {
    place: (name) => `from ${name}`,
    film: (name) => (name === 'Digital' ? 'taken digitally' : `on ${name.toLowerCase()}`),
    look: (name) => `in ${name.toLowerCase()}`,
    year: (name) => `from ${name}`,
    best: (name) => `from the ${name.toLowerCase()}`,
    tag: (name) => `tagged ${name}`,
};
// "from Mexico", or of two groups "from Mexico on film" and "from Mexico in 2026"
export const phraseOf = (id) => partsOf(id).map(({ kind, name }) => PHRASES[kind]?.(name) || '')
    .map((phrase, i) => (i ? phrase.replace(/^from /, 'in ') : phrase)).join(' ');

// Other words for them.
const ALSO = {
    'Black and white': 'B&W monochrome', Color: 'colour', '35mm film': '35 mm', '120 film': 'medium format',
};
const shortFor = (name) => Object.keys(REGIONS).filter((short) => REGIONS[short].includes(name));

export const groupOf = (id) => {
    const [one, other] = partsOf(id).map((part) => singles.get(keyOf(part)) || { ...part, numbers: new Set() });
    const { kind, name, where = '' } = one;
    const names = wordsOf([name, ALSO[name], ...(kind === 'place' ? shortFor(name) : [])].join(' '));
    return {
        id,
        kind,
        title: other ? phraseOf(id).replace(/^from /, '') : name,
        // New York City says it itself.
        where: other || name.startsWith(where) ? '' : where,
        numbers: [...one.numbers].filter((number) => !other || other.numbers.has(number)),
        names,
        words: [...names, ...wordsOf(where)],
    };
};

const FEWEST = 2;
const isEnough = ({ numbers }) => numbers.length >= FEWEST;
// These tags say what other groups say.
const SAME = /^(film|35mm film|120 film|medium format|digital|b&w|color)( photography)?$/i;
const GROUPS = [...singles.values()].map((part) => groupOf(groupId(part))).filter(isEnough);
const PLACES = GROUPS.filter(({ kind }) => kind === 'place');
const isExtra = ({ kind, title }) => kind === 'tag' && !SAME.test(title)
    && !(title in REGIONS) && !PLACES.some((place) => place.title.toLowerCase() === title.toLowerCase());
const FOUND_BY_WORD = GROUPS.filter((group) => group.kind !== 'tag' || isExtra(group));
const OTHERS = GROUPS.filter(({ kind }) => !['place', 'tag'].includes(kind));

const MOST_FOUND = 4;
export const findGroups = (query) => {
    const words = wordsOf(query);
    if (!words.length) return [];
    const has = (group, word) => group.words.some((one) => one.startsWith(word));
    const found = FOUND_BY_WORD.filter((group) => words.every((word) => has(group, word)));
    // "mexico film" is what two groups have in common.
    const pairs = found.length ? [] : PLACES.filter((place) => words.some((word) => has(place, word))).flatMap((place) => (
        OTHERS
            .filter((other) => words.every((word) => has(place, word) || has(other, word)))
            .map((other) => groupOf(groupId(...partsOf(place.id), ...partsOf(other.id))))
            .filter(isEnough)
    ));
    const isCalled = ({ names }) => names[0].startsWith(words[0]) || names.includes(words[0]);
    const seen = new Set();
    return [...found, ...pairs]
        .sort((one, other) => isCalled(other) - isCalled(one) || other.numbers.length - one.numbers.length)
        // Two with the very same photos are one.
        .filter(({ numbers }) => !seen.has(`${numbers}`) && seen.add(`${numbers}`))
        .slice(0, MOST_FOUND);
};

// How many different things these are.
export const countOf = (ids) => new Set(
    ids.flatMap((id) => (isGroup(id) ? groupOf(id).numbers.map(photoId) : [id]))
).size;
