const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const LONG_EDGE = 900;
const JPEG_QUALITY = 82;
const POLAROID_WIDTH = 340;

const root = path.join(__dirname, '..');
const publicDir = path.join(root, 'public');
const stacksPath = path.join(root, 'src', 'data', 'design-stacks.json');

// Keep in sync with pageSrc in GraffitiGallery.js.
const pageSrc = (src) => src
  .replace(/^\/Product-design\//, '/Product-design/pages/')
  .replace(/\.[^./]+$/, '.jpg');

// Keep in sync with polaroidSrc in GraffitiGallery.js.
const polaroidSrc = (src) => pageSrc(src).replace('/Product-design/pages/', '/Product-design/polaroids/');

const toDisk = (src) => path.join(publicDir, ...src.split('/').filter(Boolean));

function listSources() {
  const stacks = JSON.parse(fs.readFileSync(stacksPath, 'utf8'));
  const sources = new Set();
  stacks.forEach((stack) => {
    stack.items.forEach((item) => {
      const listed = Array.isArray(item.images) && item.images.length
        ? item.images.map((image) => image.src)
        : [item.src];
      listed.forEach((src) => {
        if (item.type !== 'image' || !src) return;
        if (!src.startsWith('/Product-design/')) {
          throw new Error(`Design image outside /Product-design/: ${src}`);
        }
        sources.add(src);
      });
    });
  });
  return [...sources];
}

// Designs that follow each other under one title lie on one page as polaroids. Thin
// lines come out dotted when a big picture is drawn that small, so they get their own.
function listPolaroids() {
  const stacks = JSON.parse(fs.readFileSync(stacksPath, 'utf8'));
  return stacks.flatMap(({ items }) => items
    .filter((item, i) => item.type === 'image' && item.title
      && [items[i - 1], items[i + 1]].some((next) => next?.type === 'image' && next.title === item.title))
    .map((item) => item.src));
}

function isFresh(input, output) {
  return fs.existsSync(output) && fs.statSync(output).mtimeMs >= fs.statSync(input).mtimeMs;
}

async function main() {
  const sources = listSources();
  let written = 0;
  let bytes = 0;
  for (const src of sources) {
    const input = toDisk(src);
    const output = toDisk(pageSrc(src));
    if (!isFresh(input, output)) {
      fs.mkdirSync(path.dirname(output), { recursive: true });
      await sharp(input)
        .rotate()
        .resize({
          width: LONG_EDGE,
          height: LONG_EDGE,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
        .toFile(output);
      written += 1;
    }
    bytes += fs.statSync(output).size;
  }
  for (const src of listPolaroids()) {
    const input = toDisk(src);
    const output = toDisk(polaroidSrc(src));
    if (!isFresh(input, output)) {
      fs.mkdirSync(path.dirname(output), { recursive: true });
      await sharp(input)
        .flatten({ background: '#ffffff' })
        .resize({ width: POLAROID_WIDTH })
        .jpeg({ quality: 88, chromaSubsampling: '4:4:4' })
        .toFile(output);
    }
  }
  console.log(
    `design pages: ${written} written, ${sources.length - written} reused, `
    + `${(bytes / 1024).toFixed(1)} KB total`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
