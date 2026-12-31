import { TOWN, type Cell, type CornerId, type EdgeId } from '@tabletop/streetcar-suburb'
import type { Point } from '@tabletop/common'
import { pathOf, perimeterLoop, round, type BoardView } from './view.js'

// Where a tap chooses this edge: a diamond from its ends to a little way into each space beside
// it, or out over the verge on the board's rim.
export function edgeTarget(view: BoardView, edge: EdgeId, reach = 0.5): string {
    const side = TOWN.sides[edge]
    const [a, b] = side.corners.map((corner) => TOWN.corners[corner].at)
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const towards = side.cells.map((cell) => TOWN.cells[cell].at)
    if (towards.length === 1) {
        const inside = towards[0]
        towards.push({ x: 2 * middle.x - inside.x, y: 2 * middle.y - inside.y })
    }
    const [p, q] = towards.map((c) => ({
        x: middle.x + (c.x - middle.x) * reach,
        y: middle.y + (c.y - middle.y) * reach
    }))
    return pathOf([view.at(a.x, a.y), view.at(p.x, p.y), view.at(b.x, b.y), view.at(q.x, q.y)])
}

// The outline in dashes `dash` long and about `gap` apart, one bent round every corner, so that a
// lot's shape shows whole however long its sides are.
export function dashedOutline(points: readonly Point[], dash: number, gap: number): string {
    return points
        .map((corner, k) => {
            const before = points[(k + points.length - 1) % points.length]
            const after = points[(k + 1) % points.length]
            const towards = (end: Point, by: number) => {
                const share = by / Math.hypot(end.x - corner.x, end.y - corner.y)
                return `${round(corner.x + (end.x - corner.x) * share)} ${round(corner.y + (end.y - corner.y) * share)}`
            }
            // Between the arms of two corners, the side's own dashes, its gaps stretched to fit.
            const side = Math.hypot(after.x - corner.x, after.y - corner.y)
            const open = side - dash
            const count = Math.max(0, Math.round((open - gap) / (dash + gap)))
            const space = (open - count * dash) / (count + 1)
            const along = Array.from({ length: count }, (_, n) => {
                const start = dash / 2 + space + n * (dash + space)
                return `M${towards(after, start)} L${towards(after, start + dash)}`
            })
            const bend = `M${towards(before, dash / 2)} L${round(corner.x)} ${round(corner.y)} L${towards(after, dash / 2)}`
            return [bend, ...along].join(' ')
        })
        .join(' ')
}

const RIM = perimeterLoop()

// The outline with each corner rounded off, starting `share` of the way along the edges at it.
function roundedPathOf(points: readonly Point[], share: number): string {
    const along = (a: Point, b: Point) =>
        `${round(a.x + (b.x - a.x) * share)} ${round(a.y + (b.y - a.y) * share)}`
    const corners = points.map((p, k) => {
        const before = points[(k + points.length - 1) % points.length]
        const after = points[(k + 1) % points.length]
        return `${along(p, before)} Q${round(p.x)} ${round(p.y)} ${along(p, after)}`
    })
    return `M${corners.join(' L')} Z`
}

// The board's rim, anticlockwise on the plan, a street's near half outside its outer spaces: round
// a corner that juts out, square into one that does not.
function rimPoints(half: number): Point[] {
    return RIM.flatMap((corner, k) => {
        const at = (n: number) => TOWN.corners[RIM[(n + RIM.length) % RIM.length]].at
        const here = at(k)
        const out = [
            [at(k - 1), here],
            [here, at(k + 1)]
        ].map(([a, b]) => Math.atan2(a.x - b.x, b.y - a.y))
        const turn = Math.atan2(Math.sin(out[1] - out[0]), Math.cos(out[1] - out[0]))
        const from = (angle: number, reach: number): Point => ({
            x: here.x + reach * Math.cos(angle),
            y: here.y + reach * Math.sin(angle)
        })
        if (turn < 0) return [from(out[0] + turn / 2, half / Math.cos(turn / 2))]
        const steps = 6
        return Array.from({ length: steps + 1 }, (_, n) => from(out[0] + (turn * n) / steps, half))
    })
}

// A lot on the board's plane, `half` a street in from its space's edges, its corners rounded by
// `rounded`.
export function lotPath(view: BoardView, cell: Cell, half: number, rounded: number): string {
    const { at } = TOWN.cells[cell]
    const reach = (1 - 2 * half) / Math.sqrt(3)
    const corners = Array.from({ length: 6 }, (_, k) => {
        const angle = Math.PI / 6 + (k * Math.PI) / 3
        return view.plan(at.x + reach * Math.cos(angle), at.y + reach * Math.sin(angle))
    })
    if (rounded === 0) return pathOf(corners)
    // A hexagon's corner of radius r starts r × tan 30° along its edge.
    return roundedPathOf(corners, rounded / 2 / (0.5 - half))
}

// Every street of the board as one shape, `half` a width to either side of the spaces' edges, for
// filling by the even-odd rule: what lies inside the rim, less the lots, their corners rounded by
// `round`.
export function streetsPath(view: BoardView, half: number, rounded: number): string {
    const lots = [...TOWN.cells.keys()].map((cell) => lotPath(view, cell, half, rounded))
    return [pathOf(rimPoints(half).map(({ x, y }) => view.plan(x, y))), ...lots].join(' ')
}

// Where on the board the closed streets lie, for clipping `streetsPath` to them; `half` and `rounded`
// are as there. Three streets meet at a corner, and two alike, closed or not, bend past the third at
// a kerb as round as a lot's corner, where the third stops. A line going on alone runs over its
// corner's ground, which is all closed. Two streets meet at a corner of the rim, and an open one
// and a closed one part there evenly.
export function closedPath(
    view: BoardView,
    closed: readonly EdgeId[],
    isOpen: (edge: EdgeId) => boolean,
    half: number,
    rounded: number
): string {
    const shut = new Set(closed)
    // A little wider than a street and its rounded corners, so that their own edges show.
    const wide = half + rounded + 0.02
    // A corner's share of each street lies between the lines from it to the spaces beside, which
    // are `wide` apart so far along.
    const share = wide / Math.sqrt(3)
    // How far along a street the other two streets' kerbs meet, and where its own run straight.
    const kerb = (2 * half) / Math.sqrt(3)
    const straight = (half + rounded) / Math.sqrt(3)
    // Neighbours overlap a hair, so that no line shows between them.
    const OVERLAP = -0.004
    const BEND_STEPS = 6

    const goingOn = (corner: CornerId) =>
        TOWN.corners[corner].edges.filter((edge) => !shut.has(edge))
    // The open street that two closed ones bend past.
    const bentPast = (corner: CornerId): EdgeId | undefined => {
        const [last, ...others] = goingOn(corner)
        const alone = last !== undefined && others.length === 0 && isOpen(last)
        return alone && TOWN.corners[corner].edges.length === 3 ? last : undefined
    }
    // The open street that a closed one parts from on the rim.
    const partedFrom = (corner: CornerId): EdgeId | undefined =>
        TOWN.corners[corner].edges.length === 2 ? goingOn(corner).find(isOpen) : undefined

    const stretches = closed.map((edge) =>
        TOWN.edgeCorners(edge).flatMap((corner) => {
            const along = directionOf(corner, edge)
            const at = placer(corner, along)
            const sideOf = (other: EdgeId): 1 | -1 => {
                const { x, y } = directionOf(corner, other)
                return along.x * y - along.y * x > 0 ? 1 : -1
            }
            const parted = partedFrom(corner)
            if (parted !== undefined) return halfOf(at, sideOf(parted))
            const past = bentPast(corner)
            if (past !== undefined) return bending(at, sideOf(past))
            return goingOn(corner).length > 1 ? upToKerb(at) : whole(at)
        })
    )
    // The rest of the corners' ground that is closed.
    const corners = new Set(closed.flatMap((edge) => [...TOWN.edgeCorners(edge)]))
    const grounds = [...corners].flatMap((corner) => {
        const on = goingOn(corner)
        if (on.length > 1 || partedFrom(corner) !== undefined) return []
        const past = bentPast(corner)
        if (past !== undefined) {
            return [upToKerb(placer(corner, directionOf(corner, past))).toReversed()]
        }
        const ways = TOWN.corners[corner].edges.map((edge) => directionOf(corner, edge))
        // The ground outside a corner of the rim.
        const outside =
            ways.length === 2 ? [{ x: -ways[0].x - ways[1].x, y: -ways[0].y - ways[1].y }] : []
        return [...on.map((edge) => directionOf(corner, edge)), ...outside].map((along) =>
            whole(placer(corner, along))
        )
    })
    return [...stretches, ...grounds].map(pathOf).join(' ')

    // A place so far along a way out of a corner, and so far to its left.
    type Place = (ahead: number, aside: number) => Point
    function placer(corner: CornerId, along: Point): Place {
        const from = TOWN.corners[corner].at
        return (ahead, aside) =>
            view.plan(
                from.x + along.x * ahead - along.y * aside,
                from.y + along.y * ahead + along.x * aside
            )
    }

    // The ends of a way out of a corner, each from its left to its right. First its whole share of
    // the corner.
    function whole(at: Place): Point[] {
        return [at(share, wide), at(OVERLAP, 0), at(share, -wide)]
    }
    // Up to the round kerb of the two that bend past it.
    function upToKerb(at: Place): Point[] {
        const middle = (2 * (half - rounded)) / Math.sqrt(3)
        const round = Array.from({ length: BEND_STEPS + 1 }, (_, k) => {
            const angle = (Math.PI / 3) * (0.5 - k / BEND_STEPS)
            return at(middle + rounded * Math.cos(angle), rounded * Math.sin(angle))
        })
        return [at(kerb - share, wide), ...round, at(kerb - share, -wide)]
    }
    // Its share as it bends past a third on its `side`, no wider there than its kerb.
    function bending(at: Place, side: 1 | -1): Point[] {
        const points = [
            at(straight, side * wide),
            at(straight, side * half),
            at(0, side * half),
            at(OVERLAP, 0),
            at(share, -side * wide)
        ]
        return side === 1 ? points : points.toReversed()
    }
    // Half of a corner of the rim, the other half's street on its `side`.
    function halfOf(at: Place, side: 1 | -1): Point[] {
        return [at(side * share, wide), at(OVERLAP, 0), at(-side * share, -wide)]
    }
}

// Which way the edge leaves the corner, one long.
function directionOf(corner: CornerId, edge: EdgeId): Point {
    const [a, b] = TOWN.edgeCorners(edge)
    const from = TOWN.corners[corner].at
    const to = TOWN.corners[corner === a ? b : a].at
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

// The edges as runs of corners, each run going on through a corner where it can, so joins are
// drawn as joins: runs start at the ends of lines, then any loops left.
export function runs(edges: readonly EdgeId[]): CornerId[][] {
    const left = new Set(edges)
    const at = new Map<CornerId, EdgeId[]>()
    for (const edge of edges) {
        for (const corner of TOWN.edgeCorners(edge))
            at.set(corner, [...(at.get(corner) ?? []), edge])
    }
    const walk = (start: CornerId): CornerId[] => {
        const run = [start]
        let corner = start
        for (;;) {
            const next = (at.get(corner) ?? []).find((edge) => left.has(edge))
            if (next === undefined) return run
            left.delete(next)
            const [a, b] = TOWN.edgeCorners(next)
            corner = corner === a ? b : a
            run.push(corner)
        }
    }
    const found: CornerId[][] = []
    const ends = [...at.entries()].filter(([, touching]) => touching.length % 2 === 1)
    for (const [corner] of ends) {
        if ((at.get(corner) ?? []).some((edge) => left.has(edge))) found.push(walk(corner))
    }
    for (const edge of edges) {
        if (left.has(edge)) found.push(walk(TOWN.edgeCorners(edge)[0]))
    }
    return found
}
