// What a code can be for, to be found by its name.
import designStacks from '../../data/design-stacks.json';
import photoInfo from '../../data/photo-info.json';
import photoManifest from '../../data/photo-manifest.json';
import photosLeftOut from '../../data/photos-left-out.json';
import { buildPhotoSearchIndex, searchPhotos } from '../../utils/photoSearch';
import { itemFor } from '../../utils/storeItems';
import { isApp } from './words';

const PHOTOS = buildPhotoSearchIndex(photoManifest, photoInfo, photosLeftOut)
    .filter(({ number }) => itemFor(`photo-${number}`));
const SOFTWARE = [{ id: 'photo-sorter', kind: 'software', title: 'Photo Sorter', small: 'for Windows or Mac' }];
// None of the designs can be downloaded yet, so they have no id.
const DESIGNS = [...new Set(designStacks.flatMap(({ items }) => items).filter(({ cart }) => !cart).map(({ title }) => title))]
    .map((title) => ({ kind: 'design', title, small: 'no download yet' }));

// { id, kind, title, small }
export const thingFor = (id) => {
    if (isApp(id)) return SOFTWARE[0];
    const number = id.split('-')[1];
    const { title = '', details = '' } = photoInfo[number] || {};
    const place = details.split(' · ')[0];
    const isNamed = title && !/^untitled/i.test(title);
    return {
        id,
        kind: 'photos',
        title: isNamed ? title : `Photo ${number}`,
        small: [isNamed && `Photo ${number}`, place].filter(Boolean).join(' · '),
    };
};

const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const isNamed = (title, words) => {
    const own = wordsOf(title);
    return words.every((word) => own.some((one) => one.startsWith(word)));
};

// [those that are called so, those that only have to do with it]
const findPhotos = (query, words) => {
    // "142" and "photo 142"
    const number = /^\s*(?:photo\s*)?(\d+)\s*$/i.exec(query)?.[1];
    const found = (number && PHOTOS.filter((one) => `${one.number}`.startsWith(number)))
        || (words.length ? searchPhotos(PHOTOS, query) : []);
    const things = found.map((one) => thingFor(`photo-${one.number}`));
    return number ? [things, []] : [
        things.filter(({ title }) => isNamed(title, words)),
        things.filter(({ title }) => !isNamed(title, words)),
    ];
};

// Before anything is typed there is only what is always asked for.
export const findThings = (query, kind) => {
    const words = wordsOf(query);
    const called = (list) => list.filter(({ title }) => isNamed(title, words));
    const [named, others] = findPhotos(query, words);
    const found = words.length ? [...called(SOFTWARE), ...named, ...called(DESIGNS), ...others] : SOFTWARE;
    return found.filter((one) => kind === 'any' || one.kind === kind);
};
