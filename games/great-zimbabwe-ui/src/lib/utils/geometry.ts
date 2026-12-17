import type { BoundingBox, Point } from '@tabletop/common'
import { TILE_SIZE, cellPoint, type CellId } from '@tabletop/great-zimbabwe'

// The tile art is drawn for a map square of this many board units.
export const SQUARE = 88
export const TILE = SQUARE * TILE_SIZE
export const MARGIN = 28

export function squareOrigin(cell: CellId): Point {
    const point = cellPoint(cell)
    return { x: MARGIN + point.x * SQUARE, y: MARGIN + point.y * SQUARE }
}

export function squareCentre(cell: CellId): Point {
    const origin = squareOrigin(cell)
    return { x: origin.x + SQUARE / 2, y: origin.y + SQUARE / 2 }
}

export function boxOf(cells: readonly CellId[]): BoundingBox {
    const origins = cells.map(squareOrigin)
    const x = Math.min(...origins.map((origin) => origin.x))
    const y = Math.min(...origins.map((origin) => origin.y))
    return {
        x,
        y,
        width: Math.max(...origins.map((origin) => origin.x)) - x + SQUARE,
        height: Math.max(...origins.map((origin) => origin.y)) - y + SQUARE
    }
}

export function grow(box: BoundingBox, by: number): BoundingBox {
    return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 }
}
