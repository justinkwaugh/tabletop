import type { Point } from '@tabletop/common'
import { TOWN, type CornerId, type EdgeId } from '@tabletop/streetcar-suburb'
import { CELL, pathOf, round, type BoardView } from './view.js'

// Sizes as shares of a space's width.
export const DISC_RADIUS = 0.31
export const DISC_HEIGHT = 0.07
export const CUBE = 0.3
// The abstract cubes turn a little on the board, so two of their sides show from the table's edge.
const CUBE_TURN = (25 * Math.PI) / 180
// Seen straight down, each cube of a stack shows up and to the left of the one below.
const STACK_STEP = 0.06

export type Face = { path: string; shade: number }

// Light from the upper left, towards the board's far side.
const LIGHT = { x: -0.5, y: 0.55, z: 0.67 }

function shadeOf(normal: { x: number; y: number; z: number }): number {
    const length = Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z)
    const facing = (normal.x * LIGHT.x + normal.y * LIGHT.y + normal.z * LIGHT.z) / length
    return 0.55 + 0.45 * Math.max(0, facing)
}

// A stack of `height` cubes standing on `at` (plan units), as its faces, bottom cube first. Seen
// straight down, each cube is its top square, stepped up and left.
export function cubeStack(view: BoardView, at: Point, height: number): Face[][] {
    const half = CUBE / 2
    const corners = [0, 1, 2, 3].map((k) => {
        const angle = CUBE_TURN + (k * Math.PI) / 2 + Math.PI / 4
        return { x: Math.SQRT2 * half * Math.cos(angle), y: Math.SQRT2 * half * Math.sin(angle) }
    })
    return Array.from({ length: height }, (_, level) => {
        if (view.topDown) {
            const step = level * STACK_STEP
            const top = corners.map((c) => view.at(at.x + c.x - step, at.y + c.y + step))
            const rim = corners.map((c) =>
                view.at(at.x + c.x - step + STACK_STEP * 0.6, at.y + c.y + step - STACK_STEP * 0.6)
            )
            return [
                { path: pathOf(rim), shade: 0.5 },
                { path: pathOf(top), shade: 1 }
            ]
        }
        const bottom = level * CUBE
        const top = bottom + CUBE * 0.92
        const sides: Face[] = []
        corners.forEach((a, k) => {
            const b = corners[(k + 1) % 4]
            const normal = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            // Facing the viewer: away from the board's far side.
            if (normal.y >= 0) return
            const length = Math.hypot(normal.x, normal.y)
            sides.push({
                path: pathOf([
                    view.at(at.x + a.x, at.y + a.y, bottom),
                    view.at(at.x + b.x, at.y + b.y, bottom),
                    view.at(at.x + b.x, at.y + b.y, top),
                    view.at(at.x + a.x, at.y + a.y, top)
                ]),
                shade: shadeOf({ x: normal.x / length, y: normal.y / length, z: 0 })
            })
        })
        const lid = corners.map((c) => view.at(at.x + c.x, at.y + c.y, top))
        return [...sides, { path: pathOf(lid), shade: shadeOf({ x: 0, y: 0, z: 1 }) }]
    })
}

export type Disc = { top: string; side: string; centre: Point; rx: number; ry: number }

// A flat disc on `at`: its top ellipse and, seen from the side, the band of its edge.
export function disc(view: BoardView, at: Point, radius = DISC_RADIUS): Disc {
    const centre = view.at(at.x, at.y, DISC_HEIGHT)
    const base = view.at(at.x, at.y)
    const rx = radius * CELL
    const ry = radius * CELL * view.tilt
    const r = (v: number) => round(v)
    const side = view.topDown
        ? ''
        : `M${r(base.x - rx)} ${r(centre.y)} L${r(base.x - rx)} ${r(base.y)} A${r(rx)} ${r(ry)} 0 0 0 ${r(base.x + rx)} ${r(base.y)} L${r(base.x + rx)} ${r(centre.y)} Z`
    const top = `M${r(centre.x - rx)} ${r(centre.y)} A${r(rx)} ${r(ry)} 0 1 0 ${r(centre.x + rx)} ${r(centre.y)} A${r(rx)} ${r(ry)} 0 1 0 ${r(centre.x - rx)} ${r(centre.y)} Z`
    return { top, side, centre, rx, ry }
}

// The designer's house mark, drawn on a disc's top, flattened by the view's tilt.
export function houseMark(view: BoardView, centre: Point, size: number): string {
    const s = size * CELL
    const t = view.tilt
    const p = (x: number, y: number) => `${round(centre.x + x * s)} ${round(centre.y + y * s * t)}`
    return [
        `M${p(-0.62, 0.02)} L${p(0, -0.55)} L${p(0.62, 0.02)}`,
        `M${p(-0.42, -0.14)} L${p(-0.42, 0.55)} L${p(0.42, 0.55)} L${p(0.42, -0.14)}`,
        `M${p(-0.13, 0.55)} L${p(-0.13, 0.18)} L${p(0.13, 0.18)} L${p(0.13, 0.55)}`,
        `M${p(0.24, -0.33)} L${p(0.24, -0.5)} L${p(0.36, -0.5)} L${p(0.36, -0.22)}`
    ].join(' ')
}

// A strip `width` wide along the edge, in plan units, as a polygon on the board.
export function edgeStrip(view: BoardView, edge: EdgeId, width: number, trim = 0): string {
    const [a, b] = TOWN.edgeCorners(edge).map((corner) => TOWN.corners[corner].at)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    const ux = dx / length
    const uy = dy / length
    const nx = -uy * (width / 2)
    const ny = ux * (width / 2)
    const from = { x: a.x + ux * trim, y: a.y + uy * trim }
    const to = { x: b.x - ux * trim, y: b.y - uy * trim }
    return pathOf([
        view.at(from.x + nx, from.y + ny),
        view.at(to.x + nx, to.y + ny),
        view.at(to.x - nx, to.y - ny),
        view.at(from.x - nx, from.y - ny)
    ])
}

// The edge's centre line, `offset` to one side, as two points on the board.
export function edgeLine(view: BoardView, edge: EdgeId, offset = 0, trim = 0): [Point, Point] {
    const [a, b] = TOWN.edgeCorners(edge).map((corner) => TOWN.corners[corner].at)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    const ux = dx / length
    const uy = dy / length
    const nx = -uy * offset
    const ny = ux * offset
    return [
        view.at(a.x + ux * trim + nx, a.y + uy * trim + ny),
        view.at(b.x - ux * trim + nx, b.y - uy * trim + ny)
    ]
}

// A round patch on a corner, flattened by the tilt.
export function cornerPatch(view: BoardView, corner: CornerId, radius: number): string {
    const c = view.corner(corner)
    const rx = radius * CELL
    const ry = radius * CELL * view.tilt
    return `M${round(c.x - rx)} ${round(c.y)} A${round(rx)} ${round(ry)} 0 1 0 ${round(c.x + rx)} ${round(c.y)} A${round(rx)} ${round(ry)} 0 1 0 ${round(c.x - rx)} ${round(c.y)} Z`
}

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
