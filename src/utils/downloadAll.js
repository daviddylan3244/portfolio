// Everything in the cart as one file: a zip, made here in the browser. Photos don't get
// smaller by packing, so they are only put one after the other, as they are.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
});

const PART = 1 << 22;
const breathe = () => new Promise((resolve) => { setTimeout(resolve); });

// The check number every file in a zip needs. A large one is done in parts, so that the
// page goes on moving.
const checkOf = async (bytes) => {
    let c = 0xffffffff;
    for (let from = 0; from < bytes.length; from += PART) {
        const to = Math.min(bytes.length, from + PART);
        for (let i = from; i < to; i += 1) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
        if (to < bytes.length) await breathe();
    }
    return (c ^ 0xffffffff) >>> 0;
};

const numbers = (list) => {
    const view = new DataView(new ArrayBuffer(list.reduce((sum, [size]) => sum + size, 0)));
    let at = 0;
    list.forEach(([size, value]) => {
        if (size === 2) view.setUint16(at, value, true);
        else view.setUint32(at, value, true);
        at += size;
    });
    return view.buffer;
};

const zipOf = (files) => {
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const body = [];
    const index = [];
    let at = 0;
    files.forEach(({ name, data, size, check }) => {
        const words = new TextEncoder().encode(name);
        // 2048: the name is in UTF-8. 0: not packed.
        const facts = [[2, 20], [2, 2048], [2, 0], [2, time], [2, day], [4, check], [4, size], [4, size], [2, words.length], [2, 0]];
        body.push(numbers([[4, 0x04034b50], ...facts]), words, data);
        index.push(numbers([[4, 0x02014b50], [2, 20], ...facts, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), words);
        at += 30 + words.length + size;
    });
    const long = index.reduce((sum, one) => sum + one.byteLength, 0);
    const end = numbers([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, long], [4, at], [2, 0]]);
    return new Blob([...body, ...index, end], { type: 'application/zip' });
};

const click = (href, name) => {
    const link = document.createElement('a');
    link.href = href;
    if (name) link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
};

const save = (blob, name) => {
    const href = URL.createObjectURL(blob);
    click(href, name);
    // Some phones only start to read it after a question.
    setTimeout(() => URL.revokeObjectURL(href), 120000);
};

// Two with the same name: the second one gets a number, or it would replace the first.
const apart = () => {
    const used = new Set();
    return (name) => {
        const [, stem, kind] = /^(.*?)(\.[^.]*)?$/.exec(name);
        let own = name;
        for (let n = 2; used.has(own.toLowerCase()); n += 1) own = `${stem} (${n})${kind || ''}`;
        used.add(own.toLowerCase());
        return own;
    };
};

const AT_ONCE = 4;
const PAUSE_MS = 1200;

// fileOf(item) gives { href, name }, or null if the code doesn't open it: then it is left
// out. It is asked for one thing after the other, because the server counts the files of a
// code. onStep hears how many are done, and the answer is how many were saved. One thing
// alone is saved as it is, without a zip.
export const downloadAll = async (goods, fileOf, zipName, onStep) => {
    const found = [];
    const alone = [];
    let done = 0;
    let failed = false;
    let asked = Promise.resolve();
    const ask = (item) => {
        asked = asked.then(() => (failed ? null : fileOf(item)));
        return asked;
    };
    const fetchOne = async (file, n) => {
        const elsewhere = new URL(file.href, window.location.href).origin !== window.location.origin;
        try {
            const answer = await fetch(file.href);
            if (!answer.ok) throw new Error(`${answer.status} for ${file.name}`);
            const bytes = new Uint8Array(await answer.arrayBuffer());
            found.push({ n, name: file.name, size: bytes.length, check: await checkOf(bytes), data: new Blob([bytes]) });
        } catch (error) {
            // A file from the storage that may not be read here can still be opened.
            if (!elsewhere || !(error instanceof TypeError)) throw error;
            alone.push(file);
        }
    };
    const waiting = goods.map((item, n) => ({ item, n }));
    const work = async () => {
        while (waiting.length && !failed) {
            const { item, n } = waiting.shift();
            const file = await ask(item);
            if (file) await fetchOne(file, n);
            done += 1;
            if (!failed) onStep(done);
        }
    };
    try {
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, goods.length) }, work));
    } catch (error) {
        failed = true;
        throw error;
    }

    const own = apart();
    const files = found.sort((a, b) => a.n - b.n).map((file) => ({ ...file, name: own(file.name) }));
    if (files.length === 1) save(files[0].data, files[0].name);
    else if (files.length) save(zipOf(files), zipName);
    for (const [i, file] of alone.entries()) {
        if (i || files.length) await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
        click(file.href);
    }
    return files.length + alone.length;
};
