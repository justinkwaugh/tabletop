import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { PyramidColor, PyramidSize, PYRAMID_SIZES } from '@tabletop/homeworlds'
import {
    drawPyramid,
    pyramidSlots,
    solid,
    type Pip,
    type PyramidPose,
    type RestingPose
} from './pyramid.js'
import { project, TILTED_VIEW, TOP_DOWN_VIEW, type BoardView } from './view.js'

const TALL = Math.PI / 6
const WIDE = TALL + Math.PI / 4
const RESTING: RestingPose[] = [
    ...[TALL, TALL + Math.PI, WIDE, WIDE + Math.PI].map((heading): RestingPose => ({
        kind: 'ship',
        heading
    })),
    ...[0, 0.1, 0.3, 0.6].map((yaw): RestingPose => ({ kind: 'star', yaw, lift: 0 }))
]

const TEARDROP_TIP = 2.4

function axesOf(pip: Pip): { across: Point; point: Point } {
    const [a, b, c, d] = pip.axes.slice('matrix('.length, -1).split(' ').map(Number)
    return { across: { x: a!, y: b! }, point: { x: c!, y: d! } }
}

function toScreen(pip: Pip, local: Point): Point {
    const { across, point } = axesOf(pip)
    return {
        x: pip.x + across.x * local.x + point.x * local.y,
        y: pip.y + across.y * local.x + point.y * local.y
    }
}

function outlineOf(pip: Pip): Point[] {
    const roundEnd = Array.from({ length: 72 }, (_, index) => {
        const turn = (index / 72) * Math.PI * 2
        return toScreen(pip, { x: Math.cos(turn), y: Math.sin(turn) })
    })
    return [...roundEnd, toScreen(pip, { x: 0, y: TEARDROP_TIP })]
}

function holds(pip: Pip, at: Point): boolean {
    const { across, point } = axesOf(pip)
    const det = across.x * point.y - across.y * point.x
    const dx = at.x - pip.x
    const dy = at.y - pip.y
    const x = (point.y * dx - point.x * dy) / det
    const y = (-across.y * dx + across.x * dy) / det
    if (x * x + y * y <= 1) return true
    const tangentY = 1 / TEARDROP_TIP
    const tangentX = Math.sqrt(1 - tangentY * tangentY)
    return inTriangle({ x, y }, [
        { x: 0, y: TEARDROP_TIP },
        { x: tangentX, y: tangentY },
        { x: -tangentX, y: tangentY }
    ])
}

function angleBetween(u: Point, v: Point): number {
    return Math.abs(Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y))
}

function inTriangle(p: Point, [a, b, c]: Point[]): boolean {
    const side = (u: Point, v: Point) => (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x)
    const signs = [side(a!, b!), side(b!, c!), side(c!, a!)]
    return signs.every((s) => s >= 0) || signs.every((s) => s <= 0)
}

// How far a point lies outside a convex outline, below 0 inside it.
function outsideBy(outline: Point[], p: Point): number {
    const middle = {
        x: outline.reduce((sum, { x }) => sum + x, 0) / outline.length,
        y: outline.reduce((sum, { y }) => sum + y, 0) / outline.length
    }
    return Math.max(
        ...outline.map((a, index) => {
            const b = outline[(index + 1) % outline.length]!
            const off = (q: Point) =>
                ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) /
                Math.hypot(b.x - a.x, b.y - a.y)
            return -off(p) * Math.sign(off(middle))
        })
    )
}

// The face turned to the viewer that holds a point on screen: its base there, and the line across it
// at right angles to the base, towards the apex.
function faceAt(
    view: BoardView,
    size: PyramidSize,
    pose: RestingPose,
    at: Point
): { index: number; from: Point; to: Point; up: Point } {
    const { base, apex } = solid(size, pose)
    const tip = project(view, apex)
    for (const [index, from] of base.entries()) {
        const to = base[(index + 1) % base.length]!
        const corners = [project(view, from), project(view, to), tip]
        const middle = from.map((value, axis) => (value + to[axis]!) / 2)
        const edge = from.map((value, axis) => to[axis]! - value)
        const toApex = apex.map((value, axis) => value - middle[axis]!)
        const normal = [
            edge[1]! * toApex[2]! - edge[2]! * toApex[1]!,
            edge[2]! * toApex[0]! - edge[0]! * toApex[2]!,
            edge[0]! * toApex[1]! - edge[1]! * toApex[0]!
        ]
        const centre = [0, 1, 2].map(
            (axis) => base.reduce((sum, corner) => sum + corner[axis]!, 0) / base.length
        )
        const outward = normal.reduce(
            (sum, value, axis) => sum + value * (middle[axis]! - centre[axis]!),
            0
        )
        const facing = normal.reduce((sum, value, axis) => sum + value * view.toViewer[axis]!, 0)
        if (Math.sign(outward) !== Math.sign(facing) || !inTriangle(at, corners)) continue
        const edgeLength = Math.hypot(...edge)
        const along = edge.map((value) => value / edgeLength)
        const dot = toApex.reduce((sum, value, axis) => sum + value * along[axis]!, 0)
        const perpendicular = toApex.map((value, axis) => value - dot * along[axis]!)
        const p = project(view, [middle[0]!, middle[1]!, middle[2]!])
        const q = project(view, [
            middle[0]! + perpendicular[0]!,
            middle[1]! + perpendicular[1]!,
            middle[2]! + perpendicular[2]!
        ])
        return { index, from: corners[0]!, to: corners[1]!, up: { x: q.x - p.x, y: q.y - p.y } }
    }
    throw Error('A pip lies on no face')
}

describe('pips', () => {
    it('point up their face, at right angles to its base, in every resting pose', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const size of PYRAMID_SIZES) {
                for (const pose of RESTING) {
                    for (const pip of drawPyramid(view, PyramidColor.Red, size, pose).pips) {
                        const want = faceAt(view, size, pose, pip).up
                        expect(angleBetween(axesOf(pip).point, want)).toBeLessThan(0.005)
                    }
                }
            }
        }
    })

    it('keep inside their face, clear of its base, in every resting pose', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const size of PYRAMID_SIZES) {
                for (const pose of RESTING) {
                    const tip = project(view, solid(size, pose).apex)
                    for (const pip of drawPyramid(view, PyramidColor.Red, size, pose).pips) {
                        const { from, to, up } = faceAt(view, size, pose, pip)
                        const side = (p: Point) =>
                            Math.sign((to.x - from.x) * up.y - (to.y - from.y) * up.x) *
                            ((to.x - from.x) * (p.y - from.y) - (to.y - from.y) * (p.x - from.x))
                        for (const point of outlineOf(pip)) {
                            expect(side(point)).toBeGreaterThan(0)
                            expect(inTriangle(point, [from, to, tip])).toBe(true)
                        }
                    }
                }
            }
        }
    })

    it("stand off the edges between a star's faces, from above", () => {
        for (const size of PYRAMID_SIZES) {
            for (const pose of RESTING.filter(({ kind }) => kind === 'star')) {
                const tip = project(TOP_DOWN_VIEW, solid(size, pose).apex)
                for (const pip of drawPyramid(TOP_DOWN_VIEW, PyramidColor.Red, size, pose).pips) {
                    const { from, to } = faceAt(TOP_DOWN_VIEW, size, pose, pip)
                    for (const corner of [from, to]) {
                        const edge = { x: tip.x - corner.x, y: tip.y - corner.y }
                        for (const point of outlineOf(pip)) {
                            const away =
                                edge.x * (point.y - corner.y) - edge.y * (point.x - corner.x)
                            expect(Math.abs(away) / Math.hypot(edge.x, edge.y)).toBeGreaterThan(1.4)
                        }
                    }
                }
            }
        }
    })

    it('show on both sides of a ship pointing away, one seen nearly edge on', () => {
        for (const size of PYRAMID_SIZES) {
            const away: RestingPose = { kind: 'ship', heading: TALL }
            const { pips } = drawPyramid(TILTED_VIEW, PyramidColor.Blue, size, away)
            expect(pips).toHaveLength(2 * size)
        }
    })

    it('stand off the top edge of a ship pointing away', () => {
        for (const size of PYRAMID_SIZES) {
            const away: RestingPose = { kind: 'ship', heading: TALL }
            const { pips } = drawPyramid(TILTED_VIEW, PyramidColor.Blue, size, away)
            const { base, apex } = solid(size, away)
            const [start, tip] = [project(TILTED_VIEW, base[1]), project(TILTED_VIEW, apex)]
            const edge = { x: tip.x - start.x, y: tip.y - start.y }
            for (const point of pips.flatMap(outlineOf)) {
                const away = edge.x * (point.y - start.y) - edge.y * (point.x - start.x)
                expect(Math.abs(away) / Math.hypot(edge.x, edge.y)).toBeGreaterThan(0.5)
            }
        }
    })

    it('never run into their neighbours, in every resting pose', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const size of [PyramidSize.Medium, PyramidSize.Large]) {
                for (const pose of RESTING) {
                    const pips = drawPyramid(view, PyramidColor.Red, size, pose).pips
                    for (let start = 0; start < pips.length; start += size) {
                        const row = pips.slice(start, start + size)
                        row.slice(1).forEach((pip, index) => {
                            const before = row[index]!
                            expect(outlineOf(pip).some((point) => holds(before, point))).toBe(false)
                            expect(outlineOf(before).some((point) => holds(pip, point))).toBe(false)
                        })
                    }
                }
            }
        }
    })

    it('take the same share of the base on every face, but a larger one where seen steeply', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const size of PYRAMID_SIZES) {
                const shares = RESTING.flatMap((pose) =>
                    drawPyramid(view, PyramidColor.Red, size, pose).pips.map((pip) => {
                        const { from, to } = faceAt(view, size, pose, pip)
                        const { across } = axesOf(pip)
                        const base = { x: to.x - from.x, y: to.y - from.y }
                        expect(angleBetween(across, base)).toBeLessThan(0.01)
                        const share = Math.hypot(across.x, across.y) / Math.hypot(base.x, base.y)
                        return pip.steepness > 0 ? share / 1.2 : share
                    })
                )
                for (const share of shares) expect(share).toBeCloseTo(shares[0]!, 2)
            }
        }
    })

    it('are one size on every pyramid', () => {
        const square: RestingPose = { kind: 'star', yaw: 0, lift: 0 }
        const widths = PYRAMID_SIZES.map((size) => {
            const nearest = drawPyramid(TILTED_VIEW, PyramidColor.Blue, size, square)
                .pips.toSorted((a, b) => b.y - a.y)
                .at(0)!
            return Math.hypot(axesOf(nearest).across.x, axesOf(nearest).across.y)
        })
        for (const width of widths) expect(width).toBeCloseTo(widths[0]!, 1)
    })

    it("sit as in Looney Labs' drawings: a Small's centred, a row from the left to the middle", () => {
        const square: RestingPose = { kind: 'star', yaw: 0, lift: 0 }
        for (const size of PYRAMID_SIZES) {
            const { pips } = drawPyramid(TILTED_VIEW, PyramidColor.Green, size, square)
            const lowest = Math.max(...pips.map((pip) => pip.y))
            const row = pips
                .filter((pip) => Math.abs(pip.y - lowest) < 0.5)
                .map((pip) => pip.x)
                .toSorted((a, b) => a - b)
            expect(row).toHaveLength(size)
            if (size === PyramidSize.Small) expect(row[0]).toBeCloseTo(0, 1)
            else {
                expect(row[0]).toBeLessThan(-8)
                expect(Math.abs(row.at(-1)!)).toBeLessThan(5)
            }
        }
    })

    it("leave the same share of a Medium's and a Large's face empty on the right", () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const size of [PyramidSize.Medium, PyramidSize.Large]) {
                for (const pose of RESTING) {
                    const { pips } = drawPyramid(view, PyramidColor.Red, size, pose)
                    for (let last = size - 1; last < pips.length; last += size) {
                        const pip = pips[last]!
                        const { from, to, up } = faceAt(view, size, pose, pip)
                        const across = (point: Point) =>
                            (point.x - from.x) * up.y - (point.y - from.y) * up.x
                        const end = across(toScreen(pip, { x: 1, y: 0 })) / across(to)
                        expect(end).toBeGreaterThan(0.54)
                        expect(end).toBeLessThan(view.flat || pip.steepness > 0 ? 0.72 : 0.63)
                    }
                }
            }
        }
    })

    it('are larger only on the top of a ship pointing away in the tilted view', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const pose of RESTING) {
                const { pips } = drawPyramid(view, PyramidColor.Blue, PyramidSize.Small, pose)
                const away = view === TILTED_VIEW && pose.kind === 'ship' && pose.heading === TALL
                expect(pips.filter((pip) => pip.steepness > 0)).toHaveLength(away ? 1 : 0)
                expect(pips.filter((pip) => pip.steepness === 1)).toHaveLength(away ? 1 : 0)
            }
        }
    })

    it('are lit about the round end on ships, and on every piece from above', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            for (const pose of RESTING.filter(({ kind }) => view.flat || kind === 'ship')) {
                const { pips } = drawPyramid(view, PyramidColor.Green, PyramidSize.Small, pose)
                for (const pip of pips.filter(({ steepness }) => steepness === 0))
                    expect(pip.lightward.y).toBeGreaterThan(0.85)
            }
        }
    })

    it('are lit about the round end on the sides of a standing piece too', () => {
        for (const yaw of [0.1, 0.3, 0.55]) {
            const star: RestingPose = { kind: 'star', yaw, lift: 0 }
            const { pips } = drawPyramid(TILTED_VIEW, PyramidColor.Blue, PyramidSize.Small, star)
            const front = pips.toSorted((a, b) => b.y - a.y).at(0)
            const sides = pips.filter((pip) => pip !== front)
            expect(sides.length).toBeGreaterThan(0)
            for (const pip of sides) expect(pip.lightward.y).toBeGreaterThan(0.85)
        }
    })

    it('grow and shrink smoothly as a piece turns to point away', () => {
        const from: RestingPose = { kind: 'star', yaw: 0.3, lift: 0 }
        const to: RestingPose = { kind: 'ship', heading: TALL }
        const steepest = Array.from({ length: 501 }, (_, step) => {
            const pose: PyramidPose = { kind: 'turning', from, to, t: step / 500 }
            const { pips } = drawPyramid(TILTED_VIEW, PyramidColor.Blue, PyramidSize.Small, pose)
            return Math.max(...pips.map((pip) => pip.steepness))
        })
        expect(steepest.at(-1)).toBe(1)
        steepest.slice(1).forEach((steepness, index) => {
            expect(Math.abs(steepness - steepest[index]!)).toBeLessThan(0.1)
        })
    })

    it('keep inside a piece turning from any resting pose to any other', () => {
        for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
            // One way of each pair: turning back passes through the same poses.
            for (const [index, from] of RESTING.entries()) {
                for (const to of RESTING.slice(index + 1)) {
                    for (let step = 0; step <= 40; step++) {
                        const { pips, outline } = drawPyramid(
                            view,
                            PyramidColor.Red,
                            PyramidSize.Large,
                            { kind: 'turning', from, to, t: step / 40 }
                        )
                        const corners = outline.split(' ').map((corner) => {
                            const [x, y] = corner.split(',').map(Number)
                            return { x: x!, y: y! }
                        })
                        const off = pips
                            .flatMap(outlineOf)
                            .map((point) => outsideBy(corners, point))
                        expect(Math.max(...off)).toBeLessThan(0.3)
                    }
                }
            }
        }
    })

    it('keep a turning piece to the same elements in every pose', () => {
        const counts = RESTING.map(
            (pose) =>
                pyramidSlots(
                    drawPyramid(TILTED_VIEW, PyramidColor.Yellow, PyramidSize.Large, pose),
                    PyramidColor.Yellow,
                    true
                ).length
        )
        expect(new Set(counts).size).toBe(1)
    })
})
