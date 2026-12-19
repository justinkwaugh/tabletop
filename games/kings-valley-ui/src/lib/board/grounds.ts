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

// The fords on the square boards are the ring of cells two steps from the valley, and, on the
// Labyrinth's larger board, the cells straight out from the ring's tips to the edge, so that each
// stream runs into the river a full cell wide.
export function tridentFords(geometry: Geometry): number[] {
    if (geometry.shape === CellShape.Square) {
        const mid = (geometry.size - 1) / 2
        return geometry.cells
            .map((_, cell) => cell)
            .filter((cell) => {
                const dc = Math.abs(geometry.columnOf(cell) - mid)
                const dr = Math.abs(geometry.rowOf(cell) - mid)
                return dc + dr === 2 || (Math.min(dc, dr) === 0 && dc + dr > 2)
            })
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
