import { Color } from '@tabletop/common'
import {
    geometryOf,
    MOON_PILLAR_STARTS,
    otherSide,
    SIDES,
    type Cell,
    type Side
} from './layouts.js'
import { Layout, Lineup, Setup } from './variants.js'
import type { Piece, Pillar } from './board.js'

// On King's Valley Hex the corners lineup stands each king in its side's wide corner, with two
// soldiers flanking him along each edge, the dark side the light side's turned half round.
const CORNERS: Record<Side, { king: string; soldiers: string[] }> = {
    [Color.White]: { king: 'A1', soldiers: ['A3', 'A2', 'B1', 'C1'] },
    [Color.Black]: { king: 'E5', soldiers: ['E3', 'E4', 'D5', 'C5'] }
}

// Where a side's king and soldiers start: along its first row, the king in the middle, unless the
// hex board is lined up in the corners.
function lineupOf(layout: Layout, lineup: Lineup, side: Side): { king: Cell; soldiers: Cell[] } {
    const geometry = geometryOf(layout)
    if (layout === Layout.Hex && lineup === Lineup.Corners) {
        const { king, soldiers } = CORNERS[side]
        return {
            king: geometry.cellNamed(king),
            soldiers: soldiers.map((name) => geometry.cellNamed(name))
        }
    }
    const home = geometry.homes[side]
    const king = home[(home.length - 1) / 2]
    return { king, soldiers: home.filter((cell) => cell !== king) }
}

// Retrieve the King swaps the kings: each starts where the other side's would.
export function startingPieces(layout: Layout, setup: Setup, lineup: Lineup): Piece[] {
    const perSide = geometryOf(layout).size
    return SIDES.flatMap((side, index) => {
        const kingSide = setup === Setup.Standard ? side : otherSide(side)
        const king = lineupOf(layout, lineup, kingSide).king
        const soldiers = lineupOf(layout, lineup, side).soldiers
        return [king, ...soldiers].map((cell, n) => ({ id: index * perSide + n, cell }))
    })
}

export function startingPillars(layout: Layout): Pillar[] {
    if (layout !== Layout.MoonLabyrinth) return []
    const geometry = geometryOf(layout)
    return MOON_PILLAR_STARTS.map((name, id) => ({ id, cell: geometry.cellNamed(name) }))
}
