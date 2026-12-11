import type { Square } from '@tabletop/amazons'
import { CELL, pathOf, round, type BoardView } from './view.js'

// Each kind of mark is one path over all its squares, so a position with many choices adds a few
// elements, not one per square.

// The squares' faces, each inset `inset` of a square.
export function squaresPath(view: BoardView, squares: Iterable<Square>, inset = 0): string {
    return [...squares].map((square) => pathOf(view.squareCorners(square, inset))).join(' ')
}

// An ellipse lying on the board round each square's centre, `radius` squares across the board.
export function ellipsesPath(view: BoardView, squares: Iterable<Square>, radius: number): string {
    const rx = round(radius * CELL)
    const ry = round(radius * CELL * view.tilt)
    return [...squares]
        .map((square) => {
            const { x, y } = view.centre(square)
            return `M${round(x - rx)} ${round(y)} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`
        })
        .join(' ')
}

// A four-pointed star lying on each square, where an arrow may land.
export function targetsPath(view: BoardView, squares: Iterable<Square>, size: number): string {
    const long = size * CELL
    const short = long * 0.3
    return [...squares]
        .map((square) => {
            const c = view.centre(square)
            const point = (dx: number, dy: number) => ({ x: c.x + dx, y: c.y + dy * view.tilt })
            return pathOf([
                point(0, -long),
                point(short, -short),
                point(long, 0),
                point(short, short),
                point(0, long),
                point(-short, short),
                point(-long, 0),
                point(-short, -short)
            ])
        })
        .join(' ')
}
