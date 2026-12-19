import type { Cell } from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
import { CELL, pathOf, round, type BoardView } from './view.js'

// Each kind of mark is one path over all its cells, so a position with many choices adds a few
// elements, not one per cell.

// The cells' faces, each inset `inset` of a cell.
export function cellsPath(view: BoardView, cells: Iterable<Cell>, inset = 0): string {
    return [...cells].map((cell) => pathOf(view.cellCorners(cell, inset))).join(' ')
}

// The cells' outlines in dashes, `dash` long with `gap` between, a dash bent round each corner
// and each side's dashes spread evenly between them, so no corner falls in a gap whatever the
// side's length.
export function dashedCellsPath(
    view: BoardView,
    cells: Iterable<Cell>,
    inset: number,
    dash: number,
    gap: number
): string {
    const share = dash / (dash + gap)
    const along = (a: Point, b: Point, t: number) => ({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t
    })
    const line = (points: Point[]) =>
        `M${points.map((p) => `${round(p.x)} ${round(p.y)}`).join(' L')}`
    return [...cells]
        .flatMap((cell) => {
            const corners = view.cellCorners(cell, inset)
            const sides = corners.map((a, i) => {
                const b = corners[(i + 1) % corners.length]
                const count = Math.max(
                    1,
                    Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (dash + gap))
                )
                return { a, b, count, half: share / count / 2 }
            })
            return sides.flatMap((side, i) => {
                const { a, b, count, half } = side
                const next = sides[(i + 1) % sides.length]
                const between = Array.from({ length: count - 1 }, (_, k) => {
                    const t = (k + 1) / count
                    return line([along(a, b, t - half), along(a, b, t + half)])
                })
                return [
                    ...between,
                    line([along(a, b, 1 - half), b, along(next.a, next.b, next.half)])
                ]
            })
        })
        .join(' ')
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

// Four small lozenges round each cell's ring of `radius`, at its left and right and its far and
// near points, each pointing out from the centre: the studs set in a choice's ring.
export function studsPath(
    view: BoardView,
    cells: Iterable<Cell>,
    radius: number,
    size: number
): string {
    const points = [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 0, y: -1 }
    ]
    return [...cells]
        .flatMap((cell) => {
            const c = view.centre(cell)
            return points.map((way) =>
                lozenge(
                    view,
                    {
                        x: c.x + way.x * radius * CELL,
                        y: c.y + way.y * radius * CELL * view.tilt
                    },
                    size * CELL,
                    way.x === 0 ? 0 : Math.PI / 2
                )
            )
        })
        .join(' ')
}

// A lozenge lying on the board round `at`, `half` from its centre to its two long points, which
// lie along the board's depth turned by `turn`; its short points are half as far.
function lozenge(view: BoardView, at: Point, half: number, turn: number): string {
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    const point = (along: number, across: number) => ({
        x: at.x + (across * cos - along * sin) * half,
        y: at.y + (across * sin + along * cos) * half * view.tilt
    })
    return pathOf([point(1, 0), point(0, 0.55), point(-1, 0), point(0, -0.55)])
}
