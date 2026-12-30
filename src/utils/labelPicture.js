// A label (Store.js, Tape) as a picture, so that it can fall and bend with its paper: the
// same words in the same places, read from the page.
const TORN = [0, 0.17, 0.34, 0.5, 0.67, 0.84, 1];

export const drawLabel = (label, sharp) => {
    const { transform, filter } = label.style;
    label.style.transform = 'none';
    label.style.filter = 'none';
    const box = label.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.width * sharp);
    canvas.height = Math.ceil(box.height * sharp);
    const c = canvas.getContext('2d');
    c.scale(canvas.width / box.width, canvas.height / box.height);
    const [w, h] = [box.width, box.height];
    c.beginPath();
    TORN.forEach((down, i) => c.lineTo(w - (i % 2 ? 4 : 0), down * h));
    [...TORN].reverse().forEach((down, i) => c.lineTo(i % 2 ? 4 : 0, down * h));
    c.closePath();
    c.fillStyle = '#efe3c3';
    c.fill();
    const light = c.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    light.addColorStop(1, 'rgba(120, 90, 40, 0.08)');
    c.fillStyle = light;
    c.fill();

    const words = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (words.nextNode()) {
        const node = words.currentNode;
        const style = getComputedStyle(node.parentElement);
        c.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        c.fillStyle = style.color;
        c.textBaseline = 'alphabetic';
        const under = node.parentElement.closest('.tape-get:not(.is-closed)');
        for (const { index, 0: word } of node.data.matchAll(/\S+/g)) {
            range.setStart(node, index);
            range.setEnd(node, index + word.length);
            const at = range.getBoundingClientRect();
            if (!at.width) continue;
            const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: low } = c.measureText(word);
            const [x, y] = [at.left - box.left, at.top - box.top + (at.height - up - low) / 2 + up];
            c.fillText(word, x, y);
            const size = parseFloat(style.fontSize);
            if (node.parentElement.closest('s')) c.fillRect(x, y - size * 0.27, at.width, 1);
            if (under) c.fillRect(x, y + size * 0.18, at.width, 1);
        }
    }
    label.style.transform = transform;
    label.style.filter = filter;
    return { canvas, width: w, height: h };
};
