import { isMajor, minorCard, rankOf, Suit, SUITS } from '@tabletop/card-territory'
import { cardRules } from './cardRules.js'

// The corner numbers on the tarot art's minor cards: lettered as the banners are, in IM Fell English SC,
// and placed by their ink, not their type, as the minimal faces' (MinimalFace) bold sans figures
// are set. Each figure's ink is as far in from the card's side as the sans figure's, and centred
// on it up and down, so the old-style figures, some short, some rising or falling from the line,
// stand in the corners as the lining figures do.

// The corner numbers as the player picks them: figures, or Roman numerals as the art numbers its
// majors.
export type CornerNumbers = 'figures' | 'numerals'

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

export function roman(value: number): string {
    return value === 0 ? '0' : ['', 'X', 'XX'][Math.floor(value / 10)] + (ROMAN[value % 10] ?? '')
}

// Whether the art numbers a minor card, two to ten, rather than naming it.
export function isPip(cardId: number): boolean {
    const rank = rankOf(cardId) ?? 0
    return rank >= 2 && rank <= 10
}

// A minor card's number: a pip's, two to ten, or what an ace or royalty is worth where its title
// says (namedValue). The majors have their names and numerals printed on the art.
export function indexMark(cardId: number, numbers: CornerNumbers = 'figures'): string | undefined {
    const rank = rankOf(cardId)
    if (isMajor(cardId) || rank === undefined) return undefined
    const value = isPip(cardId) ? rank : cardRules.namedValue?.(cardId)
    if (value === undefined) return undefined
    return numbers === 'numerals' ? roman(value) : String(value)
}

// The figures are black with a thin paper edge; white with a black edge in a corner whose art is
// dark; and with a wider edge in one whose art would break up either. A square tile, cut from the
// middle of the art, has other art in its corners than a tarot card. Chosen by how dark and how
// broken the art round each figure and numeral is, as drawn, then by eye.
export const INDEX_INKS = { dark: '#1c1512', light: '#fbf6ea' }
export type IndexCorner = 'top' | 'foot'
type Pips = Partial<Record<Suit, readonly number[]>>
const cardsOf = (pips: Pips) =>
    new Set(SUITS.flatMap((suit) => (pips[suit] ?? []).map((rank) => minorCard(suit, rank))))
const NIGHT: Record<'tarot' | 'square', Record<IndexCorner, ReadonlySet<number>>> = {
    tarot: {
        top: cardsOf({ [Suit.Cups]: [4], [Suit.Coins]: [5, 13], [Suit.Swords]: [9, 10] }),
        foot: cardsOf({ [Suit.Cups]: [4, 7], [Suit.Coins]: [3, 10], [Suit.Swords]: [6, 8, 9, 10] })
    },
    square: {
        top: cardsOf({
            [Suit.Cups]: [2, 8, 13],
            [Suit.Coins]: [5, 9, 13],
            [Suit.Swords]: [6, 9, 10],
            [Suit.Rods]: [5]
        }),
        foot: cardsOf({
            [Suit.Cups]: [2, 4, 7, 8, 9],
            [Suit.Coins]: [3, 5, 10],
            [Suit.Swords]: [2, 4, 5, 6, 9, 10],
            [Suit.Rods]: [2, 4, 5, 6]
        })
    }
}
const BUSY: typeof NIGHT = {
    tarot: {
        top: cardsOf({
            [Suit.Cups]: [7],
            [Suit.Coins]: [8, 13],
            [Suit.Swords]: [11, 12],
            [Suit.Rods]: [10, 14]
        }),
        foot: cardsOf({
            [Suit.Cups]: [4, 5, 6, 7, 8],
            [Suit.Coins]: [3, 6, 7, 8, 9],
            [Suit.Swords]: [4, 5],
            [Suit.Rods]: [2, 3, 5, 6, 7, 8, 10]
        })
    },
    square: {
        top: cardsOf({
            [Suit.Cups]: [2, 6, 7, 13],
            [Suit.Coins]: [3, 6, 8, 10, 13],
            [Suit.Swords]: [4, 6, 10, 11, 12],
            [Suit.Rods]: [4, 6, 8, 10, 14]
        }),
        foot: cardsOf({
            [Suit.Cups]: [2, 5, 6, 7],
            [Suit.Coins]: [7, 8, 9],
            [Suit.Swords]: [6, 7, 8],
            [Suit.Rods]: [8, 9]
        })
    }
}

// A corner's figure's ink, and its edge, `width` each side of it as a share of its size.
export function indexLook(
    cardId: number,
    corner: IndexCorner,
    square: boolean
): { ink: string; edge: string; width: number } {
    const shape = square ? 'square' : 'tarot'
    const night = NIGHT[shape][corner].has(cardId)
    return {
        ink: night ? INDEX_INKS.light : INDEX_INKS.dark,
        edge: night ? INDEX_INKS.dark : INDEX_INKS.light,
        width: BUSY[shape][corner].has(cardId) ? 0.075 : 0.035
    }
}

// The IM Fell figures are set this much larger than the sans, so the tall 6 and 8 stand as high.
export const INDEX_FIGURE_SCALE = 1.17
// The numerals, all capitals and some four wide, this much larger than the sans: their capitals a
// little taller than the art's own numerals at the top of its cards, and as heavy as the figures.
export const INDEX_NUMERAL_SCALE = 0.84

// A figure's or numeral's ink, per em of its size: in IM Fell, its left and right from where the text starts,
// and its top above the baseline and bottom below; in the minimal faces' bold sans (Helvetica, or
// Arial or Liberation Sans in its place), set to end at a point, how far its right falls short of
// it, its top and its bottom. Measured from the pixels of each set as SVG text at 1000
// units in Chromium, on the faces as the game loads them.
const FELL: Record<string, readonly [left: number, right: number, top: number, bottom: number]> = {
    '2': [0.044, 0.434, 0.387, 0.009],
    '3': [0.023, 0.311, 0.407, 0.228],
    '4': [0.02, 0.482, 0.422, 0.234],
    '5': [0.047, 0.335, 0.448, 0.214],
    '6': [0.049, 0.436, 0.566, -0.005],
    '7': [0.038, 0.412, 0.399, 0.235],
    '8': [0.056, 0.338, 0.591, 0.004],
    '9': [-0.012, 0.387, 0.432, 0.118],
    '10': [0.043, 0.802, 0.417, 0.005],
    '1': [0.043, 0.325, 0.417, 0.005],
    '11': [0.043, 0.693, 0.417, 0.005],
    I: [0.033, 0.401, 0.686, 0],
    XI: [0.018, 1.21, 0.686, 0.015],
    II: [0.033, 0.831, 0.686, 0],
    III: [0.033, 1.261, 0.686, 0],
    IV: [0.033, 1.112, 0.711, 0.028],
    V: [-0.003, 0.682, 0.711, 0.028],
    VI: [-0.003, 1.057, 0.711, 0.028],
    VII: [-0.003, 1.487, 0.711, 0.028],
    VIII: [-0.003, 1.917, 0.711, 0.028],
    IX: [0.033, 1.23, 0.686, 0.015],
    X: [0.018, 0.8, 0.682, 0.015]
}
const SANS: Record<string, readonly [short: number, top: number, bottom: number]> = {
    '2': [0.04, 0.698, 0],
    '3': [0.036, 0.698, 0.011],
    '4': [0.005, 0.688, 0],
    '5': [0.028, 0.688, 0.01],
    '6': [0.036, 0.698, 0.01],
    '7': [0.044, 0.688, 0],
    '8': [0.031, 0.698, 0.01],
    '9': [0.037, 0.698, 0.01],
    '10': [0.041, 0.698, 0.01],
    '1': [0.041, 0.698, 0.01],
    '11': [0.041, 0.698, 0.01]
}
// Where the minimal faces' text puts its baseline, below the point it is set at, per em.
const SANS_DROP = 0.36
// How tall they stand.
const SANS_TOP = 0.698

// The size the minimal faces' numbers are set at, which every face's are measured by, on a tarot
// card and on a square tile, and between on a card changing shape (`shape`, squareness).
export function settledIndexSize(shape: number): number {
    return 19.5 + (17 - 19.5) * shape
}

// How far below the card's top the number's middle stands, `settled` at its settled size `size`,
// drawn `scale` larger: its top stays where it is, and it grows down.
export function grownMiddle(settled: number, size: number, scale: number): number {
    return settled + (scale - 1) * size * (SANS_TOP - SANS_DROP)
}

export type IndexPlace = {
    // The middle of the figure's ink in the top right corner; the bottom left's is across the
    // card's middle from it, turned.
    x: number
    y: number
    // Where the text starts and its baseline, from the middle of its ink.
    textX: number
    textY: number
    font: number
}

// Where a figure goes, for a minimal face's number set at `size`, its right end at `right` and
// its middle at `middle`; the IM Fell ink thickened by `thicken` of its size all round.
export function indexPlace(
    mark: string,
    size: number,
    right: number,
    middle: number,
    thicken: number
): IndexPlace {
    const fell = FELL[mark] ?? FELL['10']
    // A numeral ends where the widest figure, 10, does.
    const sans = SANS[mark] ?? SANS['10']
    const font = size * (mark in SANS ? INDEX_FIGURE_SCALE : INDEX_NUMERAL_SCALE)
    // The sans figure's ink: set to end at `right`, its baseline below `middle`.
    const sansRight = right - sans[0] * size
    const sansMiddle = middle + SANS_DROP * size + ((sans[2] - sans[1]) / 2) * size
    const [left, inkRight, top, bottom] = fell
    return {
        x: sansRight - thicken * font - ((inkRight - left) / 2) * font,
        y: sansMiddle,
        textX: -((left + inkRight) / 2) * font,
        textY: ((top - bottom) / 2) * font,
        font
    }
}
