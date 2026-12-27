import {
    BuildingType,
    piecesIn,
    squareKey,
    type HydratedEstate,
    type Placement,
    type Square,
    type StorageSize
} from '@tabletop/antiquity'

export type StorageSpot = { placement: Placement; size: StorageSize }

export function storageBetween(a: Square, b: Square): StorageSpot {
    const size = { width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 }
    return {
        placement: { cityId: a.cityId, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), turn: 0 },
        size
    }
}

export function storageCorners(estate: HydratedEstate, first: Square, left: number): Square[] {
    const free = new Set(estate.emptySquares().map(squareKey))
    return estate.allSquares().filter((second) => {
        if (second.cityId !== first.cityId) return false
        const { placement, size } = storageBetween(first, second)
        const area = size.width * size.height
        if (area % 2 !== 0 || piecesIn({ type: BuildingType.Storage, size }) > left) return false
        return Array.from({ length: area }, (_unused, index) => ({
            cityId: first.cityId,
            x: placement.x + (index % size.width),
            y: placement.y + Math.floor(index / size.width)
        })).every((square) => free.has(squareKey(square)))
    })
}
