import { Major, minorCard, rankOf, Suit, suitOf } from '@tabletop/card-territory'
import { cardRules, drawnAsMajor } from './cardRules.js'
import type { FaceBox } from './emblems.js'
import { squareness } from './geometry.js'
import {
    indexMark,
    INDEX_INKS,
    INDEX_NUMERAL_SCALE,
    isPip,
    roman,
    settledIndexSize
} from './indexFigures.js'

// The numeral the tarot art prints at the top of a major or a pip, two to ten, drawn larger over it.

// What a card is numbered at its top: as the art prints it on a major, a title's card drawn as one,
// or a pip; or, if `named`, what an ace or royalty, which the art names alone, is worth (indexMark).
export function centreMark(cardId: number, named = true): string | undefined {
    if (!drawnAsMajor(cardId)) {
        return named || isPip(cardId) ? indexMark(cardId, 'numerals') : undefined
    }
    return cardRules.extraCard(cardId)?.mark ?? roman(cardId)
}

// Measures in the art's pixels, 400 across.
const ART_ACROSS = 400
// The art's numerals: the middle of their capitals from its top, and their size.
const PRINTED = { middle: 30, font: 38 }
// A numeral's top on a square tile, whose cut leaves the printed one out.
const SQUARE_TOP = 9
// The capitals' height as a share of the lettering's size.
const CAPITALS = 0.7
// Between a numeral and the coin beside it, or the card's edge.
const GAP = 8
const EDGE = 20

// A numeral at most `wanted` large and `share` wide for its size, centred on 0 or as near to it as
// keeps it between `left` and `right`, and no larger than fits there.
export function numeralSpot(
    wanted: number,
    share: number,
    { left, right }: { left: number; right: number }
): { x: number; font: number } {
    const font = Math.min(wanted, (right - left) / share)
    const half = (share * font) / 2
    return { x: Math.min(Math.max(0, left + half), right - half), font }
}

// A numeral's size, as large as the corner numbers' numerals on a card of this shape.
function numeralFont(shape: number, scale: number): number {
    return settledIndexSize(shape) * INDEX_NUMERAL_SCALE * scale
}

export type NumeralPlace = {
    x: number
    middle: number
    font: number
    // How wide the numeral is.
    across: number
}

// Where a numeral `share` wide for its size goes on a card `width` by `height`, centred on 0,0:
// centred along its top, or as near to it as clears the coin whose right edge is at `coinRight`,
// and no larger than fits beside it.
export function numeralPlace(
    { width, height }: { width: number; height: number },
    scale: number,
    share: number,
    coinRight: number
): NumeralPlace {
    const px = width / ART_ACROSS
    const shape = squareness(width, height)
    const { x, font } = numeralSpot(numeralFont(shape, scale), share, {
        left: coinRight + GAP * px,
        right: width / 2 - EDGE * px
    })
    const capitals = font * CAPITALS
    const printedTop = PRINTED.middle - (PRINTED.font * CAPITALS) / 2
    const top = -height / 2 + (printedTop + (SQUARE_TOP - printedTop) * shape) * px
    return {
        x,
        middle: top + capitals / 2,
        font,
        across: share * font
    }
}

// The art's colour round its printed numeral, which fills the gaps between the letters of one drawn
// over it, so none of the printed one shows there. Measured from the art's pixels.
const PIP_GROUNDS: Record<Suit, readonly string[]> = {
    [Suit.Cups]: [
        '#a5d2e6',
        '#a0d3e6',
        '#71bbd3',
        '#b09e97',
        '#c3dfe9',
        '#95cfe6',
        '#67969f',
        '#f8eb57',
        '#a3cfde'
    ],
    [Suit.Coins]: [
        '#c5e0e7',
        '#cfc8c5',
        '#dad3d0',
        '#f5e65a',
        '#d2c6c2',
        '#dbd3d0',
        '#d9d2d1',
        '#f2dd4f',
        '#cec8c6'
    ],
    [Suit.Swords]: [
        '#7facb7',
        '#d2c7c4',
        '#cec5c3',
        '#a2cfdf',
        '#d1c8c4',
        '#f9ec64',
        '#dfdcdc',
        '#030303',
        '#010101'
    ],
    [Suit.Rods]: [
        '#d2c8c3',
        '#e2d27d',
        '#f5eb7b',
        '#80c7e0',
        '#afd8e9',
        '#7ec6e0',
        '#afdaea',
        '#7ec4db',
        '#92cde6'
    ]
}
const MAJOR_GROUNDS: Partial<Record<number, string>> = {
    [Major.Fool]: '#f7eb68',
    [Major.Magician]: '#f3e659',
    [Major.HighPriestess]: '#89c8df',
    [Major.Empress]: '#f9ed6f',
    [Major.Emperor]: '#d2552a',
    [Major.Hierophant]: '#d4d0cf',
    [Major.Lovers]: '#faf17f',
    [Major.Chariot]: '#f4e771',
    [Major.Strength]: '#f6eb68',
    [Major.Hermit]: '#5c868b',
    [Major.WheelOfFortune]: '#89c8df',
    [Major.Justice]: '#f7eb6f',
    [Major.HangedMan]: '#d4d0ce',
    [Major.Death]: '#020101',
    [Major.Temperance]: '#cfc7c5',
    [Major.Devil]: '#010101',
    [Major.Tower]: '#d0c5c5',
    [Major.Star]: '#7ec1d3',
    [Major.Moon]: '#96d0e7',
    [Major.Sun]: '#9fd0de',
    [Major.Judgement]: '#95cfe8',
    [Major.World]: '#a0d3e5'
}

export function numeralGround(cardId: number): string | undefined {
    const suit = suitOf(cardId)
    if (suit !== undefined) return PIP_GROUNDS[suit][(rankOf(cardId) ?? 0) - 2]
    return cardRules.extraCard(cardId)?.numeralGround ?? MAJOR_GROUNDS[cardId]
}

// The printed numerals that reach past one drawn over them at the settled size, as the art's
// pixels they lie in: left, top, right and bottom.
const PRINTED_PAST: Partial<Record<number, readonly [number, number, number, number]>> = {
    [Major.Magician]: [179, 18, 206, 48],
    [Major.Hierophant]: [176, 19, 224, 47],
    [Major.Strength]: [165, 25, 233, 52],
    [Major.Temperance]: [149, 19, 212, 43],
    [minorCard(Suit.Cups, 2)]: [188, 21, 225, 48],
    [minorCard(Suit.Cups, 4)]: [169, 25, 210, 51],
    [minorCard(Suit.Cups, 5)]: [184, 27, 214, 53],
    [minorCard(Suit.Cups, 8)]: [162, 28, 222, 60],
    [minorCard(Suit.Cups, 9)]: [169, 30, 216, 55],
    [minorCard(Suit.Coins, 4)]: [168, 23, 230, 50],
    [minorCard(Suit.Coins, 5)]: [179, 16, 216, 43],
    [minorCard(Suit.Coins, 6)]: [173, 16, 229, 41],
    [minorCard(Suit.Coins, 7)]: [151, 18, 220, 45],
    [minorCard(Suit.Coins, 10)]: [181, 25, 224, 52],
    [minorCard(Suit.Swords, 2)]: [173, 22, 218, 49],
    [minorCard(Suit.Swords, 5)]: [170, 17, 215, 44],
    [minorCard(Suit.Swords, 7)]: [168, 31, 237, 56],
    [minorCard(Suit.Rods, 4)]: [182, 21, 235, 43],
    [minorCard(Suit.Rods, 5)]: [184, 23, 219, 50],
    [minorCard(Suit.Rods, 6)]: [166, 23, 224, 52]
}

// What is filled with the art's ground under a numeral placed on a card `width` by `height`: the
// numeral's own box, and the printed one's where it reaches past it.
export function groundBoxes(
    cardId: number,
    at: NumeralPlace,
    { width, height }: { width: number; height: number }
): { x: number; y: number; width: number; height: number }[] {
    const tall = at.font * CAPITALS
    const own = { x: at.x - at.across / 2, y: at.middle - tall / 2, width: at.across, height: tall }
    const printed = PRINTED_PAST[cardId]
    if (!printed) return [own]
    const px = width / ART_ACROSS
    const [left, top, right, bottom] = printed
    return [
        own,
        {
            x: left * px - width / 2,
            y: top * px - height / 2,
            width: (right - left) * px,
            height: (bottom - top) * px
        }
    ]
}

// The cards whose art is dark where the numeral stands, as the art's own are white there.
const NIGHT: ReadonlySet<number> = new Set([
    Major.Death,
    Major.Devil,
    minorCard(Suit.Swords, 9),
    minorCard(Suit.Swords, 10)
])

export function numeralInks(cardId: number): { ink: string; edge: string } {
    return NIGHT.has(cardId)
        ? { ink: INDEX_INKS.light, edge: INDEX_INKS.dark }
        : { ink: INDEX_INKS.dark, edge: INDEX_INKS.light }
}

// What a lone pyramid keeps off for a numeral drawn larger to be read, weighed as the minimal
// faces' are (emblemBoxes).
export function numeralBox(width: number, height: number, scale: number): FaceBox {
    const size = numeralFont(squareness(width, height), scale)
    const margin = (2 * EDGE * width) / ART_ACROSS
    return {
        left: -size,
        right: size,
        top: -height / 2,
        bottom: -height / 2 + size * CAPITALS + margin,
        weight: 1.5
    }
}
