import { Major, minorCard, Suit } from '@tabletop/card-territory'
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
        font
    }
}

// A numeral as the art prints it: where its ink lies, in the art's pixels (left, top, right and
// bottom), and the art's colour round it, which hides it under one drawn larger.
export type PrintedNumeral = {
    ground: string
    box: readonly [left: number, top: number, right: number, bottom: number]
}

// Measured from the art's pixels.
const PRINTED_NUMERALS: Partial<Record<number, PrintedNumeral>> = {
    [Major.Fool]: { ground: '#f7eb68', box: [182, 30, 207, 54] },
    [Major.Magician]: { ground: '#f3e659', box: [178, 19, 204, 47] },
    [Major.HighPriestess]: { ground: '#89c8df', box: [183, 15, 213, 36] },
    [Major.Empress]: { ground: '#f9ed6f', box: [182, 21, 221, 48] },
    [Major.Emperor]: { ground: '#d2552a', box: [166, 20, 224, 53] },
    [Major.Hierophant]: { ground: '#d4d0cf', box: [177, 19, 223, 45] },
    [Major.Lovers]: { ground: '#faf17f', box: [172, 23, 215, 51] },
    [Major.Chariot]: { ground: '#f4e771', box: [167, 21, 230, 47] },
    [Major.Strength]: { ground: '#f6eb68', box: [167, 25, 231, 53] },
    [Major.Hermit]: { ground: '#5c868b', box: [171, 20, 229, 52] },
    [Major.WheelOfFortune]: { ground: '#89c8df', box: [177, 19, 219, 49] },
    [Major.Justice]: { ground: '#f7eb6f', box: [167, 21, 219, 49] },
    [Major.HangedMan]: { ground: '#d4d0ce', box: [170, 15, 233, 38] },
    [Major.Death]: { ground: '#020101', box: [173, 23, 226, 47] },
    [Major.Temperance]: { ground: '#cfc7c5', box: [149, 19, 210, 44] },
    [Major.Devil]: { ground: '#010101', box: [168, 17, 220, 40] },
    [Major.Tower]: { ground: '#d0c5c5', box: [171, 23, 237, 50] },
    [Major.Star]: { ground: '#7ec1d3', box: [169, 18, 245, 41] },
    [Major.Moon]: { ground: '#96d0e7', box: [164, 17, 239, 40] },
    [Major.Sun]: { ground: '#9fd0de', box: [163, 15, 238, 38] },
    [Major.Judgement]: { ground: '#95cfe8', box: [168, 19, 226, 39] },
    [Major.World]: { ground: '#a0d3e5', box: [162, 15, 223, 41] },
    [minorCard(Suit.Cups, 2)]: { ground: '#a5d2e6', box: [188, 21, 225, 48] },
    [minorCard(Suit.Cups, 3)]: { ground: '#a0d3e6', box: [178, 18, 221, 45] },
    [minorCard(Suit.Cups, 4)]: { ground: '#71bbd3', box: [171, 27, 210, 50] },
    [minorCard(Suit.Cups, 5)]: { ground: '#b09e97', box: [184, 27, 214, 53] },
    [minorCard(Suit.Cups, 6)]: { ground: '#c3dfe9', box: [175, 21, 222, 48] },
    [minorCard(Suit.Cups, 7)]: { ground: '#95cfe6', box: [169, 23, 224, 51] },
    [minorCard(Suit.Cups, 8)]: { ground: '#67969f', box: [162, 28, 222, 60] },
    [minorCard(Suit.Cups, 9)]: { ground: '#f8eb57', box: [169, 30, 216, 55] },
    [minorCard(Suit.Cups, 10)]: { ground: '#a3cfde', box: [181, 18, 211, 46] },
    [minorCard(Suit.Coins, 2)]: { ground: '#c5e0e7', box: [185, 21, 221, 50] },
    [minorCard(Suit.Coins, 3)]: { ground: '#cfc8c5', box: [185, 24, 212, 41] },
    [minorCard(Suit.Coins, 4)]: { ground: '#dad3d0', box: [168, 23, 230, 50] },
    [minorCard(Suit.Coins, 5)]: { ground: '#f5e65a', box: [177, 16, 216, 38] },
    [minorCard(Suit.Coins, 6)]: { ground: '#d2c6c2', box: [174, 17, 228, 40] },
    [minorCard(Suit.Coins, 7)]: { ground: '#dbd3d0', box: [151, 18, 220, 45] },
    [minorCard(Suit.Coins, 8)]: { ground: '#d9d2d1', box: [159, 21, 230, 48] },
    [minorCard(Suit.Coins, 9)]: { ground: '#f2dd4f', box: [175, 22, 225, 49] },
    [minorCard(Suit.Coins, 10)]: { ground: '#cec8c6', box: [181, 25, 224, 52] },
    [minorCard(Suit.Swords, 2)]: { ground: '#7facb7', box: [173, 22, 218, 49] },
    [minorCard(Suit.Swords, 3)]: { ground: '#d2c7c4', box: [174, 22, 218, 50] },
    [minorCard(Suit.Swords, 4)]: { ground: '#cec5c3', box: [177, 24, 227, 47] },
    [minorCard(Suit.Swords, 5)]: { ground: '#a2cfdf', box: [170, 17, 215, 44] },
    [minorCard(Suit.Swords, 6)]: { ground: '#d1c8c4', box: [175, 22, 225, 51] },
    [minorCard(Suit.Swords, 7)]: { ground: '#f9ec64', box: [168, 31, 237, 56] },
    [minorCard(Suit.Swords, 8)]: { ground: '#dfdcdc', box: [167, 19, 227, 45] },
    [minorCard(Suit.Swords, 9)]: { ground: '#030303', box: [179, 18, 229, 48] },
    [minorCard(Suit.Swords, 10)]: { ground: '#010101', box: [185, 22, 214, 43] },
    [minorCard(Suit.Rods, 2)]: { ground: '#d2c8c3', box: [178, 25, 216, 51] },
    [minorCard(Suit.Rods, 3)]: { ground: '#e2d27d', box: [173, 22, 209, 47] },
    [minorCard(Suit.Rods, 4)]: { ground: '#f5eb7b', box: [182, 21, 235, 43] },
    [minorCard(Suit.Rods, 5)]: { ground: '#80c7e0', box: [184, 23, 219, 50] },
    [minorCard(Suit.Rods, 6)]: { ground: '#afd8e9', box: [166, 23, 224, 52] },
    [minorCard(Suit.Rods, 7)]: { ground: '#7ec6e0', box: [170, 24, 226, 52] },
    [minorCard(Suit.Rods, 8)]: { ground: '#afdaea', box: [172, 18, 234, 46] },
    [minorCard(Suit.Rods, 9)]: { ground: '#7ec4db', box: [177, 25, 224, 48] },
    [minorCard(Suit.Rods, 10)]: { ground: '#92cde6', box: [180, 22, 219, 50] }
}

// What hides the numeral the art prints, wherever the art lies on the card (cardArt): none on a
// card with none printed.
export function printedCover(
    cardId: number,
    art: { x: number; y: number; width: number }
): { x: number; y: number; width: number; height: number; fill: string } | undefined {
    const printed = cardRules.extraCard(cardId)?.printed ?? PRINTED_NUMERALS[cardId]
    if (!printed) return undefined
    const px = art.width / ART_ACROSS
    const [left, top, right, bottom] = printed.box
    return {
        x: art.x + left * px,
        y: art.y + top * px,
        width: (right - left) * px,
        height: (bottom - top) * px,
        fill: printed.ground
    }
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
