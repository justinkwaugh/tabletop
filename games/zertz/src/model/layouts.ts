import { HexOrientation, hexSpiralPattern, type AxialCoordinates } from '@tabletop/common'
import { BoardLayout } from '../definition/config.js'

const BASE_RADIUS = 3
// ZÈRTZ+24: a full hexagon of five rings a side.
const LARGE_RADIUS = 4

// Rulebook section G, diagram 6: the 11 rings added along three edges of the 37-ring board.
const TOURNAMENT_ADDITIONS: readonly AxialCoordinates[] = [
    { q: -3, r: 4 },
    { q: -2, r: 4 },
    { q: -1, r: 4 },
    { q: 0, r: 4 },
    { q: 1, r: 3 },
    { q: 2, r: 2 },
    { q: 3, r: 1 },
    { q: 4, r: 0 },
    { q: 4, r: -1 },
    { q: 4, r: -2 },
    { q: 4, r: -3 }
]

function hexagon(radius: number): AxialCoordinates[] {
    return Array.from(hexSpiralPattern({ radius, orientation: HexOrientation.Flat })())
}

export function layoutCoordinates(layout: BoardLayout): AxialCoordinates[] {
    switch (layout) {
        case BoardLayout.Rings37:
            return hexagon(BASE_RADIUS)
        case BoardLayout.Rings48:
            return [...hexagon(BASE_RADIUS), ...TOURNAMENT_ADDITIONS]
        case BoardLayout.Rings61:
            return hexagon(LARGE_RADIUS)
    }
}
