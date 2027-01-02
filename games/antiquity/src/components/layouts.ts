import {
    addAxial,
    assertExists,
    distanceAxial,
    scaleAxial,
    type AxialCoordinates
} from '@tabletop/common'
import { TILE_RADIUS } from './tiles.js'

type TileRow = { from: number; count: number }

const NEXT_IN_ROW: AxialCoordinates = { q: 9, r: -4 }
const NEXT_ROW: AxialCoordinates = { q: -5, r: 9 }

// Rulebook figure 9, from the top row down, counted from the left tile of the middle row.
const ROWS: Record<number, readonly [TileRow, TileRow, TileRow]> = {
    2: [
        { from: 0, count: 1 },
        { from: 0, count: 2 },
        { from: 1, count: 1 }
    ],
    3: [
        { from: 0, count: 1 },
        { from: 0, count: 2 },
        { from: 0, count: 3 }
    ],
    4: [
        { from: -1, count: 3 },
        { from: 0, count: 2 },
        { from: 0, count: 3 }
    ]
}

export function tileCenters(playerCount: number): AxialCoordinates[] {
    const rows = ROWS[playerCount]
    assertExists(rows, `Antiquity has no map for ${playerCount} players`)
    return rows.flatMap(({ from, count }, index) => {
        const row = scaleAxial(NEXT_ROW, index - 1)
        return Array.from({ length: count }, (_, place) =>
            addAxial(row, scaleAxial(NEXT_IN_ROW, from + place))
        )
    })
}

// The tiles figure 9 letters to start on are the corners, which touch only two others.
export function cornerTiles(centers: readonly AxialCoordinates[]): number[] {
    return centers.flatMap((center, tile) => {
        const touching = centers.filter(
            (other) => distanceAxial(center, other) === 2 * TILE_RADIUS + 1
        )
        return touching.length === 2 ? [tile] : []
    })
}
