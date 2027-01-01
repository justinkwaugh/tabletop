import type { Point } from '@tabletop/common'
import { Facing, type Space } from '@tabletop/card-territory'
import { cardRules } from './cardRules.js'

// Table units are half millimetres, as the pyramids' (board/pyramid.ts): a tarot card is about
// 70 × 120 mm.
export const CARD_SHORT = 140
export const CARD_LONG = 240
export const SQUARE_SIDE = 172

// How far a card of this shape is from a tarot card's 7:12 towards a square tile, 0 to 1, lying
// either way: a card flying between the two changes shape on the way (animators/cardFlights),
// its art, coins and lettering moving between where each shape has them.
export function squareness(width: number, height: number): number {
    const long = Math.max(width, height) / Math.min(width, height)
    const tarot = cardRules.tallLong / CARD_SHORT
    return Math.min(1, Math.max(0, (tarot - long) / (tarot - 1)))
}

// A card's sides: tall cards lie in a basket weave, as in the rulebooks' pictures, every other
// space turned a quarter, the spaces a step of the cards' mean side apart, so neighbours never
// overlap. Square cards sit in a plain grid.
export type CardShape = { readonly short: number; readonly long: number }

export const TAROT_CARD: CardShape = { short: CARD_SHORT, long: CARD_LONG }
// A playing card's 2½ by 3½ inches, at a tarot card's width.
export const PLAYING_CARD: CardShape = { short: CARD_SHORT, long: 196 }
export const SQUARE_CARD: CardShape = { short: SQUARE_SIDE, long: SQUARE_SIDE }

// The title's tall card: a tarot card unless its deck is another shape (cardRules.tallLong).
export function tallCard(): CardShape {
    return { short: CARD_SHORT, long: cardRules.tallLong }
}

// Turned, the whole table is seen from its east side, a quarter round: the board's long way may
// then fit the screen better, as on a phone held upright.
export type CardLayout = {
    readonly shape: CardShape
    readonly square: boolean
    readonly turned: boolean
    readonly pitch: number
    // How large the pyramids are drawn: as large as lets three large pyramids share a card clear
    // of what it shows.
    readonly pieceScale: number
    // How far a pyramid alone on a card stands aside from what tells its face (board/dodge.ts), as
    // a share of its size.
    readonly dodge?: number
    // Whether the cards show their minimal faces, which name only the majors.
    readonly plain?: boolean
    // How much larger than settled the cards' numbers are, and whether the printed numerals are
    // drawn larger on the art.
    readonly numberSize?: number
    readonly largeNumerals?: boolean
    // And the aces and royalty numbered with them.
    readonly namedNumerals?: boolean
}

// The pyramids drawn at a size that fits three large ones on the card.
function pieceScaleOf(shape: CardShape): number {
    if (shape.short === shape.long) return 0.93
    return shape.long >= CARD_LONG ? 1.07 : 1
}

export function cardLayoutOf(shape: CardShape, turned = false): CardLayout {
    const square = shape.short === shape.long
    const pitch = (shape.long + shape.short) / 2 + cardRules.spaceGap
    return { shape, square, turned, pitch, pieceScale: pieceScaleOf(shape) }
}

// The tarot card's layout, or a square tile's.
export function cardLayout(square: boolean, turned = false): CardLayout {
    return cardLayoutOf(square ? SQUARE_CARD : tallCard(), turned)
}

// A space's centre on the table: x to the right, y away from the viewer. North is away, or to
// the right when the table is turned.
export function planCentre(layout: CardLayout, space: Space): Point {
    return layout.turned
        ? { x: -space.y * layout.pitch, y: -space.x * layout.pitch }
        : { x: space.x * layout.pitch, y: -space.y * layout.pitch }
}

// Which way a facing points on the table as it is seen: turned, north points right.
export function tableFacing(layout: CardLayout, facing: Facing): Facing {
    if (!layout.turned) return facing
    switch (facing) {
        case Facing.North:
            return Facing.East
        case Facing.East:
            return Facing.South
        case Facing.South:
            return Facing.West
        case Facing.West:
            return Facing.North
        default:
            return facing
    }
}

// Where the rulebook's weave lays a card across the table rather than along it.
export function liesAcross(layout: CardLayout, space: Space): boolean {
    return !layout.square && ((space.x + space.y) % 2 === 0) !== layout.turned
}

// A card's footprint: its extent across the table and away from the viewer.
export function cardFootprint(layout: CardLayout, space: Space): { across: number; deep: number } {
    const { short, long } = layout.shape
    return liesAcross(layout, space) ? { across: long, deep: short } : { across: short, deep: long }
}

// How a lying pyramid's tip is turned, in radians round from pointing away from the viewer.
export function headingOf(facing: Exclude<Facing, Facing.Up>): number {
    switch (facing) {
        case Facing.North:
            return 0
        case Facing.East:
            return Math.PI / 2
        case Facing.South:
            return Math.PI
        case Facing.West:
            return (3 * Math.PI) / 2
    }
}

// Upright pyramids stand turned a little, so two faces show rather than one flat triangle.
export const STANDING_YAW = 0.42
