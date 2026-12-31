import { TOWN, type CornerId, type EdgeId } from '@tabletop/streetcar-suburb'
import type { Point } from '@tabletop/common'
import { pathOf, round, type BoardView } from './view.js'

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

// The streets along `edges`, `width` wide in plan units, for painting over: stretches that meet
// share the corner between them, and one that comes to a corner where two other streets go on
// stops at their near kerb, leaving those streets whole.
export function streetShape(edges: readonly EdgeId[], width: number): Point[][] {
    const painted = new Set(edges)
    // Three streets meet at 120 degrees: how far from the corner two streets' kerbs meet, measured
    // along the third street, and how far from it that lies along either of the two.
    const kerb = width / Math.sqrt(3)
    const mitre = kerb / 2
    return edges.map((edge) => {
        const ends = TOWN.edgeCorners(edge)
        return ends.flatMap((corner, k) => {
            const from = TOWN.corners[corner].at
            const to = TOWN.corners[ends[1 - k]].at
            const length = Math.hypot(to.x - from.x, to.y - from.y)
            const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
            const at = (ahead: number, aside: number): Point => ({
                x: from.x + along.x * ahead - along.y * aside,
                y: from.y + along.y * ahead + along.x * aside
            })
            const others = TOWN.corners[corner].edges.filter((other) => other !== edge)
            // On the board's rim one side has no street, and the corner's outside is this one's
            // to share.
            const side = (hand: 1 | -1) => {
                const met = others.some((other) => {
                    const [a, b] = TOWN.edgeCorners(other)
                    const end = TOWN.corners[a === corner ? b : a].at
                    const aside = along.x * (end.y - from.y) - along.y * (end.x - from.x)
                    return aside * hand > 0
                })
                return at(met ? mitre : -mitre, (hand * width) / 2)
            }
            const goOn = others.length === 2 && others.every((other) => !painted.has(other))
            return [side(1), at(goOn ? kerb : 0, 0), side(-1)]
        })
    })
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
