// The rows at the top of the Photography page that hold a section of their own.
//
// A section has its own deck, so its photos only hang in its row, and the other
// rows go on with all the rest.

import { createPhotoDeck } from './photoDeck';

export const SECTIONS = [
    {
        id: 'best-2026',
        title: 'Best Photography of 2026',
        pencil: 'best of 2026',
        photos: [
            29, 33, 112, 115, 116, 117, 118, 120, 122, 123, 127, 130, 131, 134,
            139, 142, 144, 148, 149, 150, 157, 169, 170, 185, 191, 193, 218, 221,
            231, 235, 240, 245, 253, 257, 260, 275, 276, 279, 283, 284, 286,
        ],
    },
];

export const hasSection = (row) => row >= 0 && row < SECTIONS.length;

// Works like one deck. Row says who is asking.
export function createSectionDecks(numbers, placeOf) {
    const known = new Set(numbers);
    const owner = new Map();
    const sections = SECTIONS.map(({ id, photos }, index) => {
        const own = photos.filter((number) => known.has(number) && !owner.has(number));
        own.forEach((number) => owner.set(number, index));
        return createPhotoDeck(own, placeOf, `photography-order-${id}`);
    });
    const rest = createPhotoDeck(
        numbers.filter((number) => !owner.has(number)),
        placeOf,
        'photography-order-rest'
    );
    const deckOf = (number) => (owner.has(number) ? sections[owner.get(number)] : rest);
    const deckFor = (row) => (hasSection(row) ? sections[row] : rest);

    return {
        take: (row, isReady, wish) => deckFor(row).take(isReady, wish),
        putBack: (number, seen) => deckOf(number).putBack(number, seen),
        // The photos of the first rows are loaded first.
        first: (test, within) => {
            for (const deck of sections) {
                const number = deck.first(test);
                if (number !== null) return number;
            }
            return rest.first(test, within);
        },
        count: (test, most, row = SECTIONS.length) => deckFor(row).count(test, most),
        remember: (unseen, seen) => {
            [...sections, rest].forEach((deck) => {
                const own = (number) => deckOf(number) === deck;
                deck.remember(unseen.filter(own), seen.filter(own));
            });
        },
    };
}
