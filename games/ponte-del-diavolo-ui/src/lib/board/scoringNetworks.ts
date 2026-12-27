import {
    DARK,
    ISLAND_SIZE,
    LIGHT,
    triangular,
    type HydratedPonteBoard,
    type TileColor
} from '@tabletop/ponte-del-diavolo'

type Spot = { column: number; row: number }

export type ScoringNetwork = {
    key: string
    color: TileColor
    squares: ReadonlySet<string>
    islands: number
    points: number
    // The middle of the island nearest the network's middle, where its points stand.
    labelAt: Spot
}

// Every network that scores, white's first.
export function scoringNetworks(board: HydratedPonteBoard): ScoringNetwork[] {
    return [LIGHT, DARK].flatMap((color) =>
        board.networks(color).flatMap((network) => {
            const islands = network.filter((group) => group.length === ISLAND_SIZE)
            if (islands.length === 0) return []
            const middles = islands.map((island) => middleOf(board, island))
            const squares = network.flat()
            return [
                {
                    key: `${color}-${[...squares].sort()[0]}`,
                    color,
                    squares: new Set(squares),
                    islands: islands.length,
                    points: triangular(islands.length),
                    labelAt: nearest(middles, middleOfSpots(middles))
                }
            ]
        })
    )
}

function middleOf(board: HydratedPonteBoard, squares: string[]): Spot {
    return middleOfSpots(squares.map((square) => board.grid.squareOf(square)))
}

function middleOfSpots(spots: Spot[]): Spot {
    return {
        column: spots.reduce((sum, spot) => sum + spot.column, 0) / spots.length,
        row: spots.reduce((sum, spot) => sum + spot.row, 0) / spots.length
    }
}

function nearest(spots: Spot[], to: Spot): Spot {
    const distance = (spot: Spot) => Math.hypot(spot.column - to.column, spot.row - to.row)
    return spots.reduce((best, spot) => (distance(spot) < distance(best) ? spot : best))
}
