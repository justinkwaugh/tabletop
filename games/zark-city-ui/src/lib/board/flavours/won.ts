import type { Point } from '@tabletop/common'
import { sameSpace } from '@tabletop/card-territory'
import {
    asPyramidColor,
    type BoardView,
    type CardLayout,
    type PyramidColor,
    screenCentre
} from '@tabletop/card-territory-ui'
import type { HydratedZarkCityGameState } from '@tabletop/zark-city'

// A card of a power block as it lies, and which row and column of the screen it is in.
export type BlockCard = { at: Point; cell: Point }

// A power block that won, as it lies on the board, and the middles of the cards that did not.
export type Won = {
    cards: readonly (BlockCard & { cardId: number })[]
    rest: readonly Point[]
    // A space's step across the table, and a card's side.
    pitch: number
    side: number
    color: PyramidColor
}

// The power block that won `state`, as it lies on the board.
export function wonIn(
    state: HydratedZarkCityGameState,
    layout: CardLayout,
    view: BoardView
): Won | undefined {
    if (!state.win) return undefined
    const { block, factionId } = state.win
    const { pitch } = layout
    const cards = state.board.territories.map(({ x, y, cardId }) => {
        const at = screenCentre(layout, view, { x, y })
        const cell = { x: Math.round(at.x / pitch), y: Math.round(at.y / (pitch * view.tilt)) }
        return { at, cell, cardId, won: block.some((space) => sameSpace(space, { x, y })) }
    })
    return {
        cards: cards.filter(({ won }) => won),
        rest: cards.filter(({ won }) => !won).map(({ at }) => at),
        pitch,
        side: layout.shape.short,
        color: asPyramidColor(state.faction(factionId).color)
    }
}

// The way round the three cards together, clockwise from a corner, `grow` out from the gap between
// them and their neighbours.
export function around({ cards, pitch }: Won, view: BoardView, grow: number): Point[] {
    const first = cards[0]
    if (!first) return []
    const has = (x: number, y: number) => cards.some(({ cell }) => cell.x === x && cell.y === y)
    type Side = { from: Point; to: Point; out: Point }
    const sides = cards.flatMap(({ cell: { x, y } }): Side[] => [
        ...(has(x, y - 1) ? [] : [{ from: { x, y }, to: { x: x + 1, y }, out: { x: 0, y: -1 } }]),
        ...(has(x + 1, y)
            ? []
            : [{ from: { x: x + 1, y }, to: { x: x + 1, y: y + 1 }, out: { x: 1, y: 0 } }]),
        ...(has(x, y + 1)
            ? []
            : [{ from: { x: x + 1, y: y + 1 }, to: { x, y: y + 1 }, out: { x: 0, y: 1 } }]),
        ...(has(x - 1, y) ? [] : [{ from: { x, y: y + 1 }, to: { x, y }, out: { x: -1, y: 0 } }])
    ])
    const corners: Point[] = []
    let side = sides[0]
    for (let count = 0; side && count < sides.length; count++) {
        const { to, out } = side
        const next: Side | undefined = sides.find(({ from }) => from.x === to.x && from.y === to.y)
        if (!next) break
        if (next.out.x !== out.x || next.out.y !== out.y) {
            corners.push({
                x: first.at.x + (to.x - first.cell.x - 0.5) * pitch + (out.x + next.out.x) * grow,
                y:
                    first.at.y +
                    ((to.y - first.cell.y - 0.5) * pitch + (out.y + next.out.y) * grow) * view.tilt
            })
        }
        side = next
    }
    return corners
}
