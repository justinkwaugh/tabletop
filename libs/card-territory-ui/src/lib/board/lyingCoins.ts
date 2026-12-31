import type { Point } from '@tabletop/common'
import type { Space } from '@tabletop/card-territory'
import { coinLook } from './coinLook.svelte.js'
import { coinEdge, coinRadius, coinSlots, coinSpots } from './coins.js'
import { type CardLayout, planCentre } from './geometry.js'
import { cardBox, screenCentre } from './placement.js'
import type { BoardView } from './view.js'

export type Box = { left: number; right: number; top: number; bottom: number }

// A coin of a card on the board: where it is on the upright card, that card's middle on screen and
// its turn; its depth, its centre's on the table; and the box it shows in.
export type LyingCoin = {
    kind: ReturnType<typeof coinSlots>[number]
    at: Point
    centre: Point
    turn: number
    depth: number
    box: Box
}

// Where a card's coins stand on it, before it is turned to lie on the table.
export function coinsOnCard(
    layout: CardLayout,
    view: BoardView,
    card: { cardId: number } & Space
): Point[] {
    const box = cardBox(layout, card)
    const count = coinSlots(card.cardId).length
    return coinSpots(box, count, coinEdge(view.tilt), box.turn !== 0)
}

export function lyingCoins(
    layout: CardLayout,
    view: BoardView,
    card: { cardId: number } & Space
): LyingCoin[] {
    const { turn } = cardBox(layout, card)
    const angle = (turn * Math.PI) / 180
    const centre = screenCentre(layout, view, card)
    const away = planCentre(layout, card).y
    const spots = coinsOnCard(layout, view, card)
    const reach = coinRadius() * 1.05
    return coinSlots(card.cardId).map((kind, index) => {
        const at = spots[index] ?? { x: 0, y: 0 }
        const across = at.x * Math.cos(angle) - at.y * Math.sin(angle)
        // Down the upright card, turned as the card lies: towards the viewer.
        const near = at.x * Math.sin(angle) + at.y * Math.cos(angle)
        const x = centre.x + across
        const y = centre.y + view.tilt * near
        return {
            kind,
            at,
            centre,
            turn,
            depth: away - near,
            box: {
                left: x - reach,
                right: x + reach,
                top: y - reach * view.tilt,
                bottom: y + reach * view.tilt + coinLook.thickness * coinRadius()
            }
        }
    })
}

export function overlap(a: Box, b: Box): boolean {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}
