import type { Cell } from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
import { CELL, pathOf, round, type BoardView } from './view.js'

// Each kind of mark is one path over all its cells, so a position with many choices adds a few
// elements, not one per cell.

// The cells' faces, each inset `inset` of a cell.
export function cellsPath(view: BoardView, cells: Iterable<Cell>, inset = 0): string {
    return [...cells].map((cell) => pathOf(view.cellCorners(cell, inset))).join(' ')
}

// An ellipse lying on the board round each cell's centre, `radius` cells across the board.
export function ellipsesPath(view: BoardView, cells: Iterable<Cell>, radius: number): string {
    const rx = round(radius * CELL)
    const ry = round(radius * CELL * view.tilt)
    return [...cells]
        .map((cell) => {
            const { x, y } = view.centre(cell)
            return `M${round(x - rx)} ${round(y)} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`
        })
        .join(' ')
}

// The line each slide runs along, lying on the board from the piece's cell to where it stops.
export function slidesPath(view: BoardView, from: Cell, ends: Iterable<Cell>): string {
    const start = view.centre(from)
    return [...ends]
        .map((end) => {
            const stop = view.centre(end)
            const heading = view.heading(from, end)
            // Clear of the piece itself, and short of the stop's dot.
            const clear = (offset: number): Point => ({
                x: heading.x * offset * CELL,
                y: heading.y * offset * CELL * view.tilt
            })
            const a = clear(0.42)
            const b = clear(0.16)
            return `M${round(start.x + a.x)} ${round(start.y + a.y)} L${round(stop.x - b.x)} ${round(stop.y - b.y)}`
        })
        .join(' ')
}

// A chevron lying on the board at each cell, pointing the way given, where a pillar may go.
export function chevronsPath(
    view: BoardView,
    steps: Iterable<{ cell: Cell; heading: Point }>,
    size: number
): string {
    const long = size * CELL
    return [...steps]
        .map(({ cell, heading }) => {
            const c = view.centre(cell)
            const across = { x: -heading.y, y: heading.x }
            const point = (along: number, side: number) => ({
                x: c.x + (heading.x * along + across.x * side) * long,
                y: c.y + (heading.y * along + across.y * side) * long * view.tilt
            })
            return pathOf([point(0.55, 0), point(-0.25, 0.6), point(-0.05, 0), point(-0.25, -0.6)])
        })
        .join(' ')
}
