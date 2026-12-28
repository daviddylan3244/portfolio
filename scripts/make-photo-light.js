// Makes the light copies of the photos that drift across the Photography page.
//   npm run photos:light
// Reads public/photos/Website digital/Photography/small, and writes the copies
// to the folder "light" beside it and their names to src/data/photo-light.json.
// The originals are never changed. A copy's name changes with its picture, so
// browsers may keep each one for good. A photo without a light copy still works:
// the page then uses the small one.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const PHOTOS = path.join(ROOT, 'public/photos/Website digital/Photography');
const SMALL = path.join(PHOTOS, 'small');
const LIGHT = path.join(PHOTOS, 'light');
const NAMES = path.join(ROOT, 'src/data/photo-light.json');
// Photos that are not on the page need no copy.
const LEFT_OUT = path.join(ROOT, 'src/data/photos-left-out.json');
// The size of the small files. Six of them (224 to 229) are 2000 px; their copies
// are as large as all the others.
const LONG_SIDE = 500;

const lightCopy = (file) => sharp(file)
    .rotate()
    .resize(LONG_SIDE, LONG_SIDE, { fit: 'inside', withoutEnlargement: true })
    // 95, and none of the tricks that make a file smaller still: they smooth away
    // the grain of the film. Every copy is over 40 dB, which is too close to its
    // original to tell them apart, also enlarged.
    // Not "progressive": those take a browser about twice as long to unpack.
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer();

async function main() {
    fs.mkdirSync(LIGHT, { recursive: true });
    const leftOut = new Set(JSON.parse(fs.readFileSync(LEFT_OUT, 'utf8')));
    const photos = fs.readdirSync(SMALL)
        .map((name) => ({ name, number: Number((name.match(/^small-photo-(\d+)\.jpe?g$/i) || [])[1]) }))
        .filter((photo) => photo.number && !leftOut.has(photo.number))
        .sort((a, b) => a.number - b.number);
    const names = {};
    let before = 0;
    let after = 0;
    let next = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
        while (next < photos.length) {
            const { name, number } = photos[next];
            next += 1;
            const file = path.join(SMALL, name);
            const copy = await lightCopy(file);
            const mark = crypto.createHash('sha256').update(copy).digest('hex').slice(0, 8);
            names[number] = `photo-${number}-${mark}.jpg`;
            before += fs.statSync(file).size;
            after += copy.length;
            const out = path.join(LIGHT, names[number]);
            if (!fs.existsSync(out)) fs.writeFileSync(out, copy);
        }
    }));
    const kept = new Set(Object.values(names));
    fs.readdirSync(LIGHT)
        .filter((name) => /^photo-\d+-[0-9a-f]{8}\.jpg$/.test(name) && !kept.has(name))
        .forEach((name) => fs.unlinkSync(path.join(LIGHT, name)));
    fs.writeFileSync(NAMES, `${JSON.stringify(names, null, 2)}\n`);
    const mb = (bytes) => (bytes / 1e6).toFixed(1);
    console.log(`${photos.length} photos: ${mb(before)} MB before, ${mb(after)} MB as light copies`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
