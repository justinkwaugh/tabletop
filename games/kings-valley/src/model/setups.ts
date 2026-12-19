import { geometryOf, MOON_PILLAR_STARTS, otherSide, SIDES, type Side } from './layouts.js'
import { Layout, Setup } from './variants.js'
import type { Piece, Pillar } from './board.js'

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
