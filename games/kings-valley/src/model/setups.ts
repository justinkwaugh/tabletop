import { geometryOf, Layout, MOON_PILLAR_STARTS, SIDES, type Side } from './layouts.js'
import { otherSide, type Piece, type Pillar } from './board.js'

export enum Setup {
    // Each king in the middle of its own first row.
    Standard = 'Standard',
    // Retrieve the King: the kings trade places, each in the middle of the other side's first row.
    RetrieveTheKing = 'RetrieveTheKing'
}

function kingCell(layout: Layout, side: Side) {
    const home = geometryOf(layout).homes[side]
    return home[(home.length - 1) / 2]
}

// Each side's king first, then its soldiers along its first row from the left.
export function startingPieces(layout: Layout, setup: Setup): Piece[] {
    const geometry = geometryOf(layout)
    const perSide = geometry.size
    return SIDES.flatMap((side, index) => {
        const king = kingCell(layout, setup === Setup.Standard ? side : otherSide(side))
        const soldiers = geometry.homes[side].filter((cell) => cell !== kingCell(layout, side))
        return [king, ...soldiers].map((cell, n) => ({ id: index * perSide + n, cell }))
    })
}

export function startingPillars(layout: Layout): Pillar[] {
    if (layout !== Layout.MoonLabyrinth) return []
    const geometry = geometryOf(layout)
    return MOON_PILLAR_STARTS.map((name, id) => ({ id, cell: geometry.cellNamed(name) }))
}
