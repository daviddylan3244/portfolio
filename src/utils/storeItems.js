import shop from '../data/store-items.json';
import photoInfo from '../data/photo-info.json';
import photoManifest from '../data/photo-manifest.json';

const PHOTOS = '/photos/Website digital/Photography';
const sizes = new Map(photoManifest.map((photo) => [photo.number, photo]));

export const photoId = (number) => `photo-${number}`;

// What the store needs to know about one thing in the cart. Every photo of the site
// can be in it; the rest is listed in store-items.json, and its files are not on the
// site: the server gives out the links to them (api/unlock.mjs).
export const itemFor = (id) => {
    const item = shop.items.find((one) => one.id === id);
    if (item) return item;
    const number = Number(/^photo-(\d+)$/.exec(id)?.[1]);
    const size = sizes.get(number);
    const info = photoInfo[number];
    if (!size || !info) return null;
    return {
        ...shop.photo,
        id,
        title: info.title,
        picture: {
            src: `${PHOTOS}/small/small-photo-${number}.jpg`,
            width: size.displayWidth,
            height: size.displayHeight,
        },
        download: {
            href: `${PHOTOS}/Large/Large-photo-${number}.jpg`,
            name: `${info.title.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.jpg`,
        },
    };
};
