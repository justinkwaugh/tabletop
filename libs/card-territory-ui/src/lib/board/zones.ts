import type { Footprint, Zone } from './slots.js'

// The banner along the foot of a tarot card's art that carries its name.
export const NAME_BAND = 23

function liesAcross(card: Footprint): boolean {
    return card.across > card.deep
}

// Where a card's name banner lies on the table: along the foot of its art, or, on a card lying
// across with its art turned a quarter left, along its right end.
export function nameZone(card: Footprint): Zone {
    const whole = { left: -card.across / 2, right: card.across / 2 }
    return liesAcross(card)
        ? {
              left: card.across / 2 - NAME_BAND,
              right: card.across / 2,
              near: -card.deep / 2,
              far: card.deep / 2
          }
        : { ...whole, near: -card.deep / 2, far: -card.deep / 2 + NAME_BAND }
}

// A part of the upright card's face, y down from its centre, where it lies on the table: as is,
// or turned a quarter left on a card lying across, the top of its art at its left end.
export function faceZone(
    card: Footprint,
    box: { left: number; right: number; top: number; bottom: number }
): Zone {
    return liesAcross(card)
        ? { left: box.top, right: box.bottom, near: box.left, far: box.right }
        : { left: box.left, right: box.right, near: -box.bottom, far: -box.top }
}
