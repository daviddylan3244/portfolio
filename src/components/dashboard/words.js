// How the dashboard says things.
import photoInfo from '../../data/photo-info.json';
import photoLight from '../../data/photo-light.json';
import { filesLeft, hasEnded } from '../../utils/codeRules.mjs';
import { clockOf, dateOf, dayOf, daysAfter } from '../../utils/days.mjs';
import { isGroup } from '../../utils/photoGroups.mjs';
import { groupOf, phraseOf } from './groups';

const PHOTOS = '/photos/Website digital/Photography';
const APPS = { 'photo-sorter': 'Windows', 'photo-sorter-mac': 'Mac' };

export const isApp = (id) => id in APPS;
export const nameOf = (id) => (isApp(id) ? `Photo Sorter, ${APPS[id]}` : `Photo ${id.split('-')[1]}`);
export const systemOf = (id) => APPS[id];
export const pictureOf = (id) => {
    if (isApp(id)) return '/Product-design/photo-sorter/app-s.jpg';
    const number = id.split('-')[1];
    return photoLight[number] ? `${PHOTOS}/light/${photoLight[number]}` : `${PHOTOS}/small/small-photo-${number}.jpg`;
};
export const bigPictureOf = (id) => (
    isApp(id) ? '/Product-design/photo-sorter/app.jpg' : `${PHOTOS}/small/small-photo-${id.split('-')[1]}.jpg`
);

// "Today, 2:14 PM"
export const when = (at, today) => {
    const day = dayOf(at);
    const name = { [today]: 'Today', [daysAfter(today, -1)]: 'Yesterday' }[day] || dateOf(day);
    return `${name}, ${clockOf(at)}`;
};
export const hourName = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
// "No codes", "1 code", "3 codes"
export const plural = (much, one, more = `${one}s`) => `${much || 'No'} ${much === 1 ? one : more}`;
export const listed = (words) => (
    words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : `${words[0]}`
);

// The codes. 604118 is easier to read as 604 118.
export const spaced = (code) => code.replace(/^(\d{3})(\d{3})$/, '$1 $2');

const daysTo = (last, today) => Math.round((Date.parse(last) - Date.parse(today)) / 864e5);
export const stateOf = (key) => {
    if (key.off) return 'switched off';
    if (hasEnded(key)) return `ended ${dateOf(key.ends)}`;
    return filesLeft(key) === 0 ? 'used up' : 'working';
};
export const timeLeft = (key, today) => {
    if (!key.ends) return 'no end';
    const days = daysTo(key.ends, today);
    return { 0: 'last day', 1: '1 day left' }[days] || `${days} days left`;
};
// One of the things a code is for: “Serenity”, Photo 142, Photo Sorter or photos from Mexico.
const called = (id) => {
    if (isApp(id)) return 'Photo Sorter';
    if (isGroup(id)) return `photos ${phraseOf(id)}`;
    const title = photoInfo[id.split('-')[1]]?.title;
    return title && !/^untitled/i.test(title) ? `“${title}”` : nameOf(id);
};
const FEW = 2;
export const capital = (words) => `${words[0].toUpperCase()}${words.slice(1)}`;
export const opensWords = ({ opens }, most = FEW) => (
    { any: 'Anything', photos: 'Photography', design: 'Design Work', software: 'Software' }[opens]
    || (opens.length > most ? `${opens.length} things` : capital(opens.map(called).join(', ')))
);
export const untilWords = ({ ends }) => (ends ? `until ${dateOf(ends)}` : '');
const deviceWords = ({ devices }) => {
    if (!devices) return '';
    return devices === 1 ? 'on one device' : `on up to ${devices} devices`;
};
// “Serenity” and any photos from Mexico
const pickedWords = (ids, which) => (
    ids.length ? listed(ids.map((id) => (isGroup(id) ? `${which} ${called(id)}` : called(id)))) : 'what you pick'
);
// Out of a group they may take only some.
const takesWords = (ids, files) => {
    const much = files === 1 ? 'any one' : `any ${files}`;
    if (!ids.some(isGroup)) return pickedWords(ids);
    if (ids.length > 1) return files ? `${much} out of ${pickedWords(ids, 'the')}` : pickedWords(ids, 'all');
    const { numbers } = groupOf(ids[0]);
    return `${files ? much : `all ${numbers.length}`} ${files === 1 ? 'photo' : 'photos'} ${phraseOf(ids[0])}`;
};

// What a new code will do, before it is made.
export const sentence = (key) => {
    const { files, name, opens } = key;
    const what = {
        any: files === 1 ? 'any one thing' : files ? `any ${files} things` : 'anything',
        design: files === 1 ? 'any one design' : files ? `any ${files} designs` : 'any design',
        software: `Photo Sorter${{ 0: '', 1: ' once' }[files] ?? ` ${files} times`}`,
        photos: files === 1 ? 'any one photo' : files ? `any ${files} photos` : 'any photos',
    }[opens] || takesWords(opens, files);
    return `${name || 'They'} can download ${[what, untilWords(key) || 'any time', deviceWords(key)].filter(Boolean).join(', ')}.`;
};

// What to send to the person it is for.
export const messageFor = (key) => {
    const { code, files, name, opens } = key;
    const what = {
        any: 'what you want', photos: 'your photos', design: 'your designs', software: 'Photo Sorter',
    }[opens] || pickedWords(opens, 'any');
    const limits = [
        files && `for ${files === 1 ? 'one download' : `${files} downloads`}`,
        untilWords(key),
        deviceWords(key),
    ].filter(Boolean);
    return [
        `Hi ${name}, your code is ${spaced(code)}.`,
        `Add ${what} to your cart on daviddylan.digital, open the Store, type the code and press the red button.`,
        limits.length && `It works ${limits.join(', ')}.`,
    ].filter(Boolean).join('\n\n');
};

// Why a right code opened nothing (src/utils/codeRules.mjs).
export const REFUSED = {
    ended: ['has ended', 'Its time was over, or it was switched off.'],
    used: ['already used', 'All its files had been downloaded before.'],
    devices: ['other device', 'It had been used on as many devices as it allows.'],
    software: ['only Photo Sorter', 'It is for Photo Sorter, and that wasn\'t in the cart.'],
    photos: ['only photos', 'It is for photos, and there was none in the cart.'],
    design: ['only designs', 'It is for designs, and there was none in the cart.'],
    other: ['other things', 'It is for other things than the ones in the cart.'],
};
