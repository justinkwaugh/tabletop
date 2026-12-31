import type { Point } from '@tabletop/common'
import { cardRules, type CoinPlace } from './cardRules.js'
import type { CoinFace } from './icons.js'
import { CARD_SHORT, squareness } from './geometry.js'
import { coinLook } from './coinLook.svelte.js'
import type { Footprint, Zone } from './slots.js'

// The coins a card shows where it is, as its title gives them, blanks filling out those with
// fewer powers.
export function coinSlots(
    cardId: number,
    place: CoinPlace = 'board'
): readonly (CoinFace | undefined)[] {
    return cardRules.coinFaces(cardId, place)
}

// A coin's radius on a card, tarot or square, on the table or in hand: large enough to read on a
// card drawn small, yet hiding little of the art, with room for three large pyramids beside a
// major arcana's coins even at the largest size (slots.spec.ts). The player may set them smaller
// or larger (coinLook, the view menu's Coin size).
export function coinRadius(size: number = coinLook.size): number {
    return CARD_SHORT * 0.1235 * size
}
// How far in from the card's edges a coin's centre stands, in coin radii: on a tarot card just
// in from the corner, its rim over the white margin and the black frame rather than the art; on a
// square tile, cut inside the frame, nearly at the edge; between the two on a card changing shape
// as it flies.
function insetOf(card: Upright): number {
    return 1.12 - 0.06 * squareness(card.width, card.height)
}
const STEP = 2.05
// From a coin's centre to its rim, which a pyramid's foot may come up to: the board draws the
// coins over the pyramids.
const CLEAR = 1

// How far a coin's edge (coinLook's thickness) reaches towards the viewer on the table, on a
// table tilted `tilt` (1 seen from above): as far on screen however far the table tilts.
export function coinEdge(tilt: number, size: number = coinLook.size): number {
    return (coinLook.thickness * coinRadius(size)) / tilt
}
// A card's coins run down the left edge of its art from the top corner, as in hand, however the
// card lies on the table, so the eye knows where to find them. A card lying across has its art
// turned a quarter left: the top of its art at its left end and the foot at its right, so its
// coins run along its near edge from the left, set in by their edges' depth so they show on the
// card. Pyramids keep off them (slots.ts), and the board draws them over the pyramids.

// The upright card, before it is turned to lie across.
type Upright = { readonly width: number; readonly height: number }

function liesAcross(card: Footprint): boolean {
    return card.across > card.deep
}

// Each coin's centre on the upright card, as an offset from its centre: x to the right, y down.
// On a card lying across, the art's left edge is the near edge, which the coins' edges, `edge`
// deep (coinEdge), reach towards.
export function coinSpots(card: Upright, count: number, edge = 0, across = false): Point[] {
    const inset = insetOf(card)
    return Array.from({ length: count }, (_, index) => ({
        x: -card.width / 2 + inset * coinRadius() + (across ? edge : 0),
        y: -card.height / 2 + (inset + index * STEP) * coinRadius()
    }))
}

// The corner of the card the coins take, as it lies on the table, at the size the pyramids keep
// clear of (coinLook's placedSize). On a card standing their edges, `edge` deep towards the
// viewer, take room below the column, where they would hide a pyramid's foot in front of them. On
// a card lying across the pyramids keep clear of them as of flat coins: the coins are set in by
// their edges' depth, and may stand over the foot of a pyramid behind them, as the board draws
// them over it.
export function coinZone(
    card: Footprint,
    count: number,
    edge = 0,
    size: number = coinLook.placedSize
): Zone {
    const inset = insetOf({ width: card.across, height: card.deep })
    const radius = coinRadius(size)
    const wide = (inset + CLEAR) * radius
    const long =
        (inset + Math.max(0, count - 1) * STEP + CLEAR) * radius + (liesAcross(card) ? 0 : edge)
    // Turned a quarter left, the art's left edge lies along the near edge of the card.
    return liesAcross(card)
        ? {
              left: -card.across / 2,
              right: -card.across / 2 + long,
              near: -card.deep / 2,
              far: -card.deep / 2 + wide
          }
        : {
              left: -card.across / 2,
              right: -card.across / 2 + wide,
              near: card.deep / 2 - long,
              far: card.deep / 2
          }
}
