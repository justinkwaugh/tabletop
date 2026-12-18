import {
    CellShape,
    geometryOf,
    type BoardStyle,
    type Geometry,
    type Layout
} from '@tabletop/kings-valley'

// How high each cell's ground lies, in cells, against the board's top: the pieces stand there. On
// the hex Trident the valley and the three forks running out of it lie under the water, which
// stands this far below the meadows.
export const TRIDENT_FORD_LEVEL = -0.05

// The Trident's fords: on the hex board the cells running out from the valley at a third of a
// turn apart, its three forks; on the square board the ring of cells two steps from the valley,
// where the castle board had its dark slate.
export function tridentFords(geometry: Geometry): number[] {
    if (geometry.shape === CellShape.Square) {
        const mid = (geometry.size - 1) / 2
        return geometry.cells
            .map((_, cell) => cell)
            .filter(
                (cell) =>
                    Math.abs(geometry.columnOf(cell) - mid) +
                        Math.abs(geometry.rowOf(cell) - mid) ===
                    2
            )
    }
    const ways = [0, 120, 240].map((degrees) => {
        const r = (degrees * Math.PI) / 180
        return { x: Math.cos(r), y: Math.sin(r) }
    })
    return geometry.cells
        .map((_, cell) => cell)
        .filter((cell) => {
            const c = geometry.cells[cell]
            return ways.some(
                (w) => c.x * w.x + c.y * w.y > 0.5 && Math.abs(c.x * w.y - c.y * w.x) < 0.1
            )
        })
}

export function cellGrounds(layout: Layout, style: BoardStyle | undefined): number[] {
    const geometry = geometryOf(layout)
    const grounds = geometry.cells.map(() => 0)
    if (style === 'trident') {
        for (const cell of [geometry.valley, ...tridentFords(geometry)]) {
            grounds[cell] = TRIDENT_FORD_LEVEL
        }
    }
    return grounds
}
