import { BuildingType, type Offset } from '@tabletop/antiquity'
import { pieceSize, type PieceLook } from './pieceShape.js'

// Where a man stands on each building, in squares of the unturned piece, clear of its name.
const SPOTS: Partial<Record<BuildingType, Offset>> = {
    [BuildingType.CartShop]: { x: 0.48, y: 1.3 },
    [BuildingType.Market]: { x: 1, y: 1.5 },
    [BuildingType.Explorer]: { x: 1.5, y: 0.26 },
    [BuildingType.Harbour]: { x: 2.1, y: 1.24 },
    [BuildingType.University]: { x: 1, y: 1.1 },
    [BuildingType.Hospital]: { x: 1.5, y: 0.34 },
    [BuildingType.Stables]: { x: 1, y: 0.92 },
    [BuildingType.Dump]: { x: 1.5, y: 1.5 },
    [BuildingType.ForcedLabour]: { x: 0.5, y: 2.5 },
    [BuildingType.Theology]: { x: 1.5, y: 2.5 },
    [BuildingType.Philosophy]: { x: 0.5, y: 1.45 },
    [BuildingType.Biology]: { x: 0.5, y: 0.5 },
    [BuildingType.Alchemy]: { x: 1.55, y: 0.5 }
}

export function manSpot(piece: PieceLook): Offset {
    const { width, height } = pieceSize(piece)
    if (piece.type === BuildingType.Storage) return { x: width - 0.27, y: height - 0.27 }
    const spot = SPOTS[piece.type] ?? { x: 0.5, y: 0.5 }
    switch (piece.turn) {
        case 0:
            return spot
        case 1:
            return { x: width - spot.y, y: spot.x }
        case 2:
            return { x: width - spot.x, y: height - spot.y }
        case 3:
            return { x: spot.y, y: height - spot.x }
    }
}
