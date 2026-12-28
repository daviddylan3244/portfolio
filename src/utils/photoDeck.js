// Decides which photo comes next on the Photography page.
//
// Every photo is in the deck once, by its number. The next one comes from the
// top. A photo that has been on the screen goes back near the bottom, so it only
// returns once most of the others have had their turn. One that was made ready
// but never seen goes back near the top. The order is kept for the next visit, on
// the visitor's own device, so that visit carries on where this one ended.

const STORAGE_KEY = 'photography-order';

// Photos from the same place with numbers this close were taken one after the
// other and look alike. They are kept away from each other: out of the same row
// first, then out of the rows beside it. Up to LOOK_DOWN photos down the deck are
// compared, and each step down counts a little against a photo.
const ALIKE_NUMBERS = 3;
const SAME_SHOOT_NUMBERS = 8;
const LOOK_DOWN = 45;
const STEP_DOWN = 0.012;

// Where a photo goes back: a seen one somewhere in the last quarter, an unseen
// one somewhere in the first fifth.
const BOTTOM_PART = 0.25;
const TOP_PART = 0.2;

// How far a photo may move from its place when a new visit starts.
const LOOSEN_BY = 30;

const shuffled = (list) => {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

const inOrder = (placed) => placed.sort((a, b) => a.at - b.at).map((entry) => entry.number);

const readOrder = (key) => {
    try {
        const saved = JSON.parse(window.localStorage.getItem(key));
        return Array.isArray(saved) ? saved : [];
    } catch (err) {
        return [];
    }
};

const writeOrder = (key, numbers) => {
    try {
        window.localStorage.setItem(key, JSON.stringify(numbers));
    } catch (err) {
        // Without storage every visit simply starts with a new order.
    }
};

// placeOf(number) gives { place, region }, such as "Paris, France" and "France".
export function createPhotoDeck(numbers, placeOf, key = STORAGE_KEY) {
    // The photos of each region spread evenly over the deck, so there is never a
    // long stretch from one city.
    const spread = () => {
        const regions = new Map();
        shuffled(numbers).forEach((number) => {
            const { region } = placeOf(number);
            if (!regions.has(region)) regions.set(region, []);
            regions.get(region).push(number);
        });
        const placed = [];
        regions.forEach((list) => {
            const start = Math.random();
            list.forEach((number, index) => {
                placed.push({ number, at: (index + start + (Math.random() - 0.5) * 0.6) / list.length });
            });
        });
        return inOrder(placed);
    };

    const carryOn = (saved) => {
        const missing = new Set(numbers);
        const kept = saved.filter((number) => missing.delete(number));
        if (kept.length < numbers.length / 2) return spread();
        const placed = kept.map((number, index) => ({
            number,
            at: index + (Math.random() * 2 - 1) * LOOSEN_BY,
        }));
        // Photos added since the last visit come early.
        missing.forEach((number) => placed.push({ number, at: Math.random() * kept.length * 0.4 }));
        return inOrder(placed);
    };

    const deck = carryOn(readOrder(key));

    const alike = (a, b) => {
        const apart = Math.abs(a - b);
        if (apart > SAME_SHOOT_NUMBERS || placeOf(a).place !== placeOf(b).place) return 0;
        return apart <= ALIKE_NUMBERS ? 1 : 0.35;
    };

    // 0 = nothing like it hangs nearby. The row starts with the photo right
    // beside the new one, which is better from another place altogether.
    const likeness = (number, row, beside) => {
        let score = 0;
        row.forEach((other) => { score += alike(number, other); });
        beside.forEach((other) => { score += alike(number, other) * 0.5; });
        if (row.length && placeOf(row[0]).place === placeOf(number).place) score += 0.4;
        return score;
    };

    // The next photo isReady() agrees to, or null. Row and beside are the
    // photos already in that row and in the two next to it. The ones seen last,
    // at the bottom, are left alone unless anything will do.
    const take = (isReady, { row = [], beside = [], anything = false } = {}) => {
        const end = anything ? deck.length : Math.ceil(deck.length * (1 - BOTTOM_PART));
        let best = -1;
        let bestScore = Infinity;
        let looked = 0;
        for (let i = 0; i < end && looked < LOOK_DOWN; i += 1) {
            if (!isReady(deck[i])) continue;
            const found = likeness(deck[i], row, beside);
            const score = found + looked * STEP_DOWN;
            looked += 1;
            if (score < bestScore) {
                best = i;
                bestScore = score;
            }
            if (!found) break;
        }
        return best < 0 ? null : deck.splice(best, 1)[0];
    };

    const putBack = (number, seen) => {
        const { length } = deck;
        const at = seen
            ? length - Math.floor(Math.random() * (length * BOTTOM_PART + 1))
            : Math.floor(Math.random() * (length * TOP_PART + 1));
        deck.splice(at, 0, number);
    };

    // The first one down the deck that passes the test, for loading ahead.
    const first = (test, within = deck.length) => {
        const end = Math.min(within, deck.length);
        for (let i = 0; i < end; i += 1) {
            if (test(deck[i])) return deck[i];
        }
        return null;
    };

    const count = (test, most = deck.length) => {
        let found = 0;
        for (let i = 0; i < deck.length && found < most; i += 1) {
            if (test(deck[i])) found += 1;
        }
        return found;
    };

    // Photos that are out: the unseen ones come first next time, the seen last.
    const remember = (unseen, seen) => writeOrder(key, [...unseen, ...deck, ...seen]);

    return { take, putBack, first, count, remember };
}
