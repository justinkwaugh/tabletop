import type { Cell } from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
import { CELL, pathOf, round, type BoardView } from './view.js'

// Each kind of mark is one path over all its cells, so a position with many choices adds a few
// elements, not one per cell.

export function cellsPath(view: BoardView, cells: Iterable<Cell>, inset = 0): string {
    return [...cells].map((cell) => pathOf(view.cellCorners(cell, inset))).join(' ')
}

// A dash bent round each corner, so no corner falls in a gap whatever the side's length.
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

export function studsPath(
    view: BoardView,
    cells: Iterable<Cell>,
    radius: number,
    size: number,
    line: Point,
    count: number
): string {
    return [...cells]
        .flatMap((cell) => studs(view, view.centre(cell), radius, size, line, count))
        .map((stud) => stud.d)
        .join(' ')
}

function studs(
    view: BoardView,
    c: Point,
    radius: number,
    size: number,
    line: Point,
    count: number
): { d: string; near: boolean }[] {
    return Array.from({ length: count }, (_, k) => {
        const turn = (2 * Math.PI * k) / count
        const cos = Math.cos(turn)
        const sin = Math.sin(turn)
        const way = { x: line.x * cos - line.y * sin, y: line.x * sin + line.y * cos }
        const out = { x: way.x, y: way.y * view.tilt }
        return {
            d: lozenge(
                { x: c.x + out.x * radius * CELL, y: c.y + out.y * radius * CELL },
                size * CELL,
                Math.atan2(-out.x, out.y)
            ),
            near: out.y > -1e-6
        }
    })
}

export type HoverRing = { ring: string; studs: string }

// A ring hung round a tall piece at a height, split so the half beyond its middle is drawn behind
// the piece and the near half over it. Seen from straight above, all of it lies over the piece.
export function hoverRing(
    view: BoardView,
    cell: Cell,
    radius: number,
    height: number,
    size: number,
    line: Point,
    count: number
): { back: HoverRing; front: HoverRing } {
    const c = view.centre(cell, height)
    const rx = round(radius * CELL)
    const ry = round(radius * CELL * view.tilt)
    const left = `M${round(c.x - rx)} ${round(c.y)}`
    const arc = (sweep: number, dx: number) =>
        `A${rx} ${ry} 0 0 ${sweep} ${round(c.x + dx)} ${round(c.y)}`
    const all = studs(view, c, radius, size, line, count)
    const studsOf = (near: boolean) =>
        all
            .filter((stud) => view.flat || stud.near === near)
            .map((stud) => stud.d)
            .join(' ')
    if (view.flat) {
        return {
            back: { ring: '', studs: '' },
            front: { ring: `${left} ${arc(1, rx)} ${arc(1, -rx)}`, studs: studsOf(true) }
        }
    }
    return {
        back: { ring: `${left} ${arc(1, rx)}`, studs: studsOf(false) },
        front: { ring: `${left} ${arc(0, rx)}`, studs: studsOf(true) }
    }
}

// The studs stand proud of the ring, so they keep their shape on the tilted board.
function lozenge(at: Point, half: number, turn: number): string {
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    const point = (along: number, across: number) => ({
        x: at.x + (across * cos - along * sin) * half,
        y: at.y + (across * sin + along * cos) * half
    })
    return pathOf([point(1, 0), point(0, 0.55), point(-1, 0), point(0, -0.55)])
}
