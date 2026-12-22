import type { Point } from '@tabletop/common'
import {
    BoardShape,
    gridOf,
    hexCellName,
    hexCellOf,
    hexSizeOf,
    Side,
    TOP_CORNER
} from '@tabletop/game-of-y'
import { POINT_PLAN, SHORTEST_LINE } from './pointPlan.js'

// The board seen from the near side of the table: at its middle, the plan's depth shortened by
// TILT and heights shown at RISE, and in perspective from PERSPECTIVE_DISTANCE away. Seen top-down,
// from straight above, the tilt is 1, heights do not show and nothing is nearer than anything else.
export const TILT = 0.75
export const FLAT = 1
// How far off the eye is, in board units: Kadon's far rim shows about 93.5% as wide as its near one,
// as a board seen about 10° in perspective does.
export const PERSPECTIVE_DISTANCE = 6900

export function riseOf(tilt: number): number {
    return Math.sqrt(1 - tilt ** 2)
}

// Stones as large as the closest pair of points allows, a hair apart.
export const STONE_RADIUS = Math.floor(SHORTEST_LINE / 2 - 0.5)
// A go stone's thickness through its middle, both faces domed alike: Kuroki Goishiten's size 44
// clamshell stones, 12.6 mm thick and 21.9 mm across.
export const STONE_THICKNESS = STONE_RADIUS * 1.15

// A hex board's cells, centre to centre: a stone sits in its hexagon with a little room round it.
export const HEX_SPACING = 52
// A hex board's wood reaches as far past its outer cells on every side, the corners well rounded.
const HEX_MARGIN = 62
const HEX_CORNER_ROUNDING = 70
// Between a hex board's label and the hexagon beside it, more than beside a bare stone.
const HEX_LABEL_GAP = 6

// The wood reaches past the outer lines, furthest at the corners, which are rounded, with room
// on it for the coordinates beside the stones on the outer points.
const SIDE_MARGIN = 64
// The bottom side's letters are short and stand clear of no dome, so it reaches out less.
const BOTTOM_MARGIN = 52
const CORNER_MARGIN = 58
// The top corner reaches further, giving the labels on the upper sides room above their stones.
const TOP_CORNER_MARGIN = 76
const CORNER_ROUNDING = 34
// A solid slab, its edge showing on the near side.
export const BOARD_THICKNESS = 30
export const LABEL_SIZE = 17
// Between a label and a stone on the point it names.
const LABEL_GAP = 1.5
// How much a label's distance from its point may change from one label to the next along a side.
const LABEL_TAPER = 2
// How much of a stone's dome a label above it keeps clear of.
const DOME_CLEARANCE = 0.55

function labelHalfWidth(text: string): number {
    return text.length * LABEL_SIZE * 0.31
}
// Room round everything drawn, for the zoom bar and the toggles.
const FRAME_MARGIN = 6

// Each side runs between two corners, through its middle point.
const SIDES: readonly { side: Side; from: string; middle: string; to: string }[] = [
    { side: Side.Left, from: TOP_CORNER, middle: 'A5', to: 'A1' },
    { side: Side.Bottom, from: 'A1', middle: 'E1', to: 'I1' },
    { side: Side.Right, from: 'I1', middle: 'M5', to: TOP_CORNER }
]

// A label on the rim: the point it stands beside, the way out to it on screen, and how much
// further than a stone on that point needs it stands, room a loose stone may lean into.
export type Label = {
    key: string
    text: string
    at: Point
    point: string
    going: Point
    spare: number
}
export type Box = { x: number; y: number; width: number; height: number }

// Where a point lies on its board, seen from above, in board units: Kadon's as laid out by
// scripts/layout-points.mjs, a hex board's cells in rows, the triangle centred on the origin.
export function planOf(shape: BoardShape, point: string): Point {
    const size = hexSizeOf(shape)
    if (size === undefined) return POINT_PLAN[point]
    const { row, column } = hexCellOf(point)
    const height = (HEX_SPACING * Math.sqrt(3)) / 2
    return {
        x: (column + row / 2 - (size - 1) / 2) * HEX_SPACING,
        y: ((size - 1) / 3 - row) * height
    }
}

export function center(shape: BoardShape, point: string, tilt: number): Point {
    const { x, y } = planOf(shape, point)
    return { x, y: y * tilt }
}

// A point of the board's top, or `height` above it, as the eye sees it from `distance` away: nearer
// points stand larger, by `scale`. From infinitely far, a straight projection.
type Projected = Point & { scale: number }
function projector(tilt: number, distance: number) {
    const rise = riseOf(tilt)
    const project = ({ x, y }: Point, height = 0): Projected => {
        const scale = Number.isFinite(distance)
            ? distance / (distance - y * rise - height * tilt)
            : 1
        return { x: x * scale, y: (y * tilt - height * rise) * scale, scale }
    }
    // How much larger a mark on the board's top shows at `screenY` than at its middle.
    const scaleAt = (screenY: number) => {
        if (!Number.isFinite(distance)) return 1
        const y = (screenY * distance) / (tilt * distance + screenY * rise)
        return distance / (distance - y * rise)
    }
    return { project, scaleAt }
}

const add = (a: Point, b: Point, scale = 1): Point => ({
    x: a.x + b.x * scale,
    y: a.y + b.y * scale
})
const unit = ({ x, y }: Point): Point => {
    const length = Math.hypot(x, y)
    return { x: x / length, y: y / length }
}

// The circle through three points, as its centre and radius.
function circleThrough(a: Point, b: Point, c: Point): { center: Point; radius: number } {
    const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
    const square = (p: Point) => p.x * p.x + p.y * p.y
    const center = {
        x: (square(a) * (b.y - c.y) + square(b) * (c.y - a.y) + square(c) * (a.y - b.y)) / d,
        y: (square(a) * (c.x - b.x) + square(b) * (a.x - c.x) + square(c) * (b.x - a.x)) / d
    }
    return { center, radius: Math.hypot(a.x - center.x, a.y - center.y) }
}

// Points along the arc from `from` through `through` to `to`.
function arcPoints(from: Point, through: Point, to: Point, count: number): Point[] {
    const { center, radius } = circleThrough(from, through, to)
    const angle = (p: Point) => Math.atan2(p.y - center.y, p.x - center.x)
    const start = angle(from)
    const turn = (p: Point) => {
        let sweep = angle(p) - start
        while (sweep <= -Math.PI) sweep += 2 * Math.PI
        while (sweep > Math.PI) sweep -= 2 * Math.PI
        return sweep
    }
    const sweep = turn(to)
    return Array.from({ length: count + 1 }, (_, index) => {
        const at = start + (sweep * index) / count
        return { x: center.x + radius * Math.cos(at), y: center.y + radius * Math.sin(at) }
    })
}

// Kadon's outline in plan: each side an arc a margin outside its outer line, the corners further
// out and rounded.
function kadonOutline(): Point[] {
    const plan = (point: string) => POINT_PLAN[point]
    const outward = (point: string) => unit(plan(point))
    const arcs = SIDES.map(({ from, middle, to }) =>
        arcPoints(
            add(plan(from), outward(from), cornerMargin(from)),
            add(plan(middle), outward(middle), middle === 'E1' ? BOTTOM_MARGIN : SIDE_MARGIN),
            add(plan(to), outward(to), cornerMargin(to)),
            48
        )
    )
    return roundedCorners(arcs, CORNER_ROUNDING)
}

// A hex board's outline in plan: straight sides a margin outside its outer cells.
function hexOutline(shape: BoardShape): Point[] {
    const size = hexSizeOf(shape) ?? 0
    const last = size - 1
    const corners = [
        { row: last, column: 0 },
        { row: 0, column: 0 },
        { row: 0, column: last }
    ].map(({ row, column }) => {
        const at = planOf(shape, hexCellName({ row, column }))
        // A corner of a triangle moves out twice as far as its sides.
        return add(at, unit(at), HEX_MARGIN * 2)
    })
    const sides = corners.map((from, index) => {
        const to = corners[(index + 1) % corners.length]
        return Array.from({ length: 49 }, (_, step) => ({
            x: from.x + ((to.x - from.x) * step) / 48,
            y: from.y + ((to.y - from.y) * step) / 48
        }))
    })
    return roundedCorners(sides, HEX_CORNER_ROUNDING)
}

// Sides meeting at corners, each corner cut back by `rounding` along both sides and curved.
function roundedCorners(arcs: Point[][], rounding: number): Point[] {
    const trimmed = arcs.map((arc) => {
        const length = (points: Point[]) =>
            points
                .slice(1)
                .reduce(
                    (sum, p, index) =>
                        sum + Math.hypot(p.x - points[index].x, p.y - points[index].y),
                    0
                )
        const step = length(arc) / (arc.length - 1)
        const cut = Math.round(rounding / step)
        return arc.slice(cut, arc.length - cut)
    })
    return trimmed.flatMap((arc, index) => {
        const next = trimmed[(index + 1) % trimmed.length]
        const corner = arcs[index].at(-1)
        if (corner === undefined) throw Error('An arc has points')
        const end = arc.at(-1)
        if (end === undefined) throw Error('A trimmed arc has points')
        const rounding = Array.from({ length: 12 }, (_, step) => {
            const t = (step + 1) / 13
            return {
                x: (1 - t) ** 2 * end.x + 2 * (1 - t) * t * corner.x + t * t * next[0].x,
                y: (1 - t) ** 2 * end.y + 2 * (1 - t) * t * corner.y + t * t * next[0].y
            }
        })
        return [...arc, ...rounding]
    })
}

function cornerMargin(corner: string): number {
    return corner === TOP_CORNER ? TOP_CORNER_MARGIN : CORNER_MARGIN
}

function pathOf(points: readonly Point[]): string {
    return `M ${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')} Z`
}

// How far out from its point a label must stand, going `going` on screen: clear of the footprint
// of a stone on the point (and of its cell, on a hex board), and above a stone most of its dome.
function labelRoom(text: string, going: Point, tilt: number, hex = false): number {
    const stone = Math.hypot(STONE_RADIUS * going.x, STONE_RADIUS * tilt * going.y)
    const cell = hex
        ? Math.max(
              ...Array.from({ length: 6 }, (_, step) => {
                  const angle = ((step * 60 - 90) * Math.PI) / 180
                  const corner = HEX_SPACING / Math.sqrt(3)
                  return corner * (Math.cos(angle) * going.x + Math.sin(angle) * tilt * going.y)
              })
          )
        : 0
    // Labels beside hexagons stand a little further off, clear of the lines round the cell.
    const footprint = hex ? cell + HEX_LABEL_GAP : stone
    const dome = going.y < 0 ? -going.y * STONE_THICKNESS * riseOf(tilt) * DOME_CLEARANCE : 0
    return footprint + dome + LABEL_GAP + labelExtent(text, going)
}

// Each label on the rim beside the point it names, square to that side as the board shows it, as
// far out as it needs, with the distance changing only a little from one label to the next, so a
// side's labels still run alongside it. A hex board's labels instead stand on the line each names,
// `along` it outward (seen from above), and keep clear of the cells when they are drawn.
function labelsAlong(
    shape: BoardShape,
    side: Side,
    named: (point: string) => string,
    tilt: number,
    along?: Point,
    clearCells = false
): Label[] {
    const grid = gridOf(shape)
    const points = grid.points.filter((point) => grid.sidesOf(point).includes(side))
    const placed = points.map((point) => ({
        point,
        text: named(point),
        going: along
            ? unit({ x: along.x, y: along.y * tilt })
            : outwardOnScreen(shape, points, point, tilt)
    }))
    const needed = placed.map(({ text, going }) => labelRoom(text, going, tilt, clearCells))
    const reach = needed.map((_, index) =>
        Math.max(...needed.map((need, other) => need - LABEL_TAPER * Math.abs(index - other)))
    )
    return placed.map(({ point, text, going }, index) => ({
        key: `${side}-${point}`,
        text,
        at: add(center(shape, point, tilt), going, reach[index]),
        point,
        going,
        spare: reach[index] - needed[index]
    }))
}

// How far a label's box reaches from its middle toward its point.
function labelExtent(text: string, going: Point): number {
    return Math.abs(going.x) * labelHalfWidth(text) + Math.abs(going.y) * LABEL_SIZE * 0.36
}

// Kadon's board names its points along every side, as BoardSpace does: the bottom side by letter,
// the other two by full name, the top corner once, above it.
function kadonLabels(tilt: number): Label[] {
    const shape = BoardShape.Kadon
    const rowNamed = (point: string) => point
    const up = { x: 0, y: -1 }
    return [
        ...labelsAlong(shape, Side.Bottom, (point) => point[0], tilt),
        ...labelsAlong(shape, Side.Left, rowNamed, tilt).filter(({ text }) => text !== TOP_CORNER),
        ...labelsAlong(shape, Side.Right, rowNamed, tilt).filter(({ text }) => text !== TOP_CORNER),
        {
            key: 'top',
            text: TOP_CORNER,
            at: add(center(shape, TOP_CORNER, tilt), up, labelRoom(TOP_CORNER, up, tilt)),
            point: TOP_CORNER,
            going: up,
            spare: 0
        }
    ]
}

// A hex board names its lines of cells as a Hex board does, each label standing on the line it
// names, beyond the side the line meets: a letter below the bottom side, on the line rising to the
// right, and a number beyond the left side, on the line rising to the left.
function hexLabels(shape: BoardShape, tilt: number, clearCells: boolean): Label[] {
    const slope = Math.sqrt(3) / 2
    const number = (point: string) => String(hexCellOf(point).row + 1)
    return [
        ...labelsAlong(
            shape,
            Side.Bottom,
            (point) => point[0],
            tilt,
            { x: -0.5, y: slope },
            clearCells
        ),
        ...labelsAlong(shape, Side.Left, number, tilt, { x: -0.5, y: -slope }, clearCells)
    ]
}

// Out from the board, square to the side through `point` as it shows on screen.
function outwardOnScreen(
    shape: BoardShape,
    side: readonly string[],
    point: string,
    tilt: number
): Point {
    const index = side.indexOf(point)
    const before = center(shape, side[Math.max(0, index - 1)], tilt)
    const after = center(shape, side[Math.min(side.length - 1, index + 1)], tilt)
    const tangent = unit({ x: after.x - before.x, y: after.y - before.y })
    const normal = { x: tangent.y, y: -tangent.x }
    // Kadon's middle point; a hex board is centred on the origin.
    const middle = shape === BoardShape.Kadon ? center(shape, 'G5', tilt) : { x: 0, y: 0 }
    const own = center(shape, point, tilt)
    const away = normal.x * (own.x - middle.x) + normal.y * (own.y - middle.y)
    return away > 0 ? normal : { x: -normal.x, y: -normal.y }
}

function boxOf(points: readonly Point[]): Box {
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const x = Math.min(...xs)
    const y = Math.min(...ys)
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

// A board as one view shows it: everything the board draws, in screen units.
export type BoardView = {
    readonly shape: BoardShape
    readonly tilt: number
    readonly rise: number
    readonly flat: boolean
    readonly points: readonly string[]
    readonly outline: string
    // The top and its edge together: the far half of the top's outline and the near half lowered
    // by the board's thickness.
    readonly slab: string
    // What the edge's grain covers: from the top's widest points down to the slab's lowest.
    readonly edgeBox: Box
    readonly labels: Label[]
    // Labels clear of the hexagons, on a hex board drawn as hexagons.
    readonly cellLabels: Label[]
    readonly frame: Box
    readonly viewBox: string
    readonly woodBox: Box
    // The lines joining neighbouring points as they are printed on the board, `width` wide in
    // plan, one filled path; on a hex board with `cells`, the cells' hexagons printed alike.
    printed(width: number, cells: boolean): string
    // How far the eye is, in board units: infinite for a straight projection.
    readonly distance: number
    center(point: string): Point
    // Where a point of the board's top, given in plan, shows.
    project(plan: Point): Point
    // How much larger a mark on the board's top shows at `screenY`.
    scaleAt(screenY: number): number
}

function makeBoardView(shape: BoardShape, tilt: number, distance = Infinity): BoardView {
    const rise = riseOf(tilt)
    const { project, scaleAt } = projector(tilt, distance)
    const plan = (point: string) => planOf(shape, point)
    const hex = hexSizeOf(shape) !== undefined
    const plain = hex ? hexOutline(shape) : kadonOutline()
    const screen = plain.map((p) => project(p))
    const slab = slabOutline(screen, (index) => project(plain[index], -BOARD_THICKNESS))
    const sides = [
        screen.reduce((a, b) => (b.x < a.x ? b : a)),
        screen.reduce((a, b) => (b.x > a.x ? b : a))
    ]
    const slabBox = boxOf(slab)
    const edgeTop = Math.min(...sides.map((p) => p.y))
    // Labels are placed in the straight projection, then carried to where that spot of the top shows.
    const carry = (labels: Label[]): Label[] =>
        Number.isFinite(distance)
            ? labels.map((label) => ({
                  ...label,
                  at: project({ x: label.at.x, y: label.at.y / tilt })
              }))
            : labels
    const labels = carry(hex ? hexLabels(shape, tilt, false) : kadonLabels(tilt))
    const all = boxOf([...screen, ...slab])
    const printed = new Map<string, string>()
    const frame = {
        x: all.x - FRAME_MARGIN,
        y: all.y - FRAME_MARGIN,
        width: all.width + FRAME_MARGIN * 2,
        height: all.height + FRAME_MARGIN * 2
    }
    return {
        shape,
        tilt,
        rise,
        flat: tilt === FLAT,
        points: gridOf(shape).points,
        outline: pathOf(screen),
        slab: pathOf(slab),
        edgeBox: {
            x: slabBox.x,
            y: edgeTop,
            width: slabBox.width,
            height: slabBox.y + slabBox.height - edgeTop
        },
        labels,
        cellLabels: hex ? carry(hexLabels(shape, tilt, true)) : labels,
        frame,
        viewBox: `${frame.x} ${frame.y} ${frame.width} ${frame.height}`,
        woodBox: boxOf(screen),
        printed: (width, cells) => {
            const key = `${width}-${cells && hex}`
            let path = printed.get(key)
            if (path === undefined) {
                path =
                    cells && hex ? hexCells(shape, project, width) : linesOf(shape, project, width)
                printed.set(key, path)
            }
            return path
        },
        distance,
        center: (point) => project(plan(point)),
        project: (point) => project(point),
        scaleAt
    }
}

const VIEWS = new Map<string, BoardView>()

// Each board seen from the near side of the table, or flat; made once, when first shown.
export function boardView(shape: BoardShape, flat: boolean): BoardView {
    const key = `${shape}-${flat}`
    let view = VIEWS.get(key)
    if (view === undefined) {
        view = flat ? makeBoardView(shape, FLAT) : makeBoardView(shape, TILT, PERSPECTIVE_DISTANCE)
        VIEWS.set(key, view)
    }
    return view
}

// A convex outline and its underside: the far chain between its leftmost and rightmost points stays,
// the near chain is taken from the underside, `lowered` giving each point there.
function slabOutline(outline: readonly Point[], lowered: (index: number) => Point): Point[] {
    const left = outline.reduce((best, p, index) => (p.x < outline[best].x ? index : best), 0)
    const right = outline.reduce((best, p, index) => (p.x > outline[best].x ? index : best), 0)
    const walk = (from: number, to: number) => {
        const indices: number[] = []
        for (let index = from; ; index = (index + 1) % outline.length) {
            indices.push(index)
            if (index === to) return indices
        }
    }
    const first = walk(left, right)
    const second = walk(right, left)
    const meanY = (indices: number[]) =>
        indices.reduce((sum, index) => sum + outline[index].y, 0) / indices.length
    const [far, near] = meanY(first) < meanY(second) ? [first, second] : [second, first]
    return [...far.map((index) => outline[index]), ...near.map(lowered)]
}

// Lines as ink on the board's top: each a thin strip, and a round dot at each of `joints`, laid out
// in plan and projected, so a line across the view shows thinner and a far one smaller.
function inkOf(
    lines: readonly [Point, Point][],
    joints: readonly Point[],
    project: (plan: Point) => Point,
    width: number
): string {
    const half = width / 2
    // All wound one way, so where strips and dots overlap they fill rather than cancel.
    const polygon = (points: Point[]) => {
        const area = points.reduce((sum, p, index) => {
            const q = points[(index + 1) % points.length]
            return sum + p.x * q.y - q.x * p.y
        }, 0)
        return (
            'M ' +
            (area < 0 ? points.toReversed() : points)
                .map((p) => project(p))
                .map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                .join(' L ') +
            ' Z'
        )
    }
    const strips = lines.map(([a, b]) => {
        const across = unit({ x: a.y - b.y, y: b.x - a.x })
        return polygon([
            add(a, across, half),
            add(b, across, half),
            add(b, across, -half),
            add(a, across, -half)
        ])
    })
    const dots = joints.map((c) =>
        polygon(
            Array.from({ length: 10 }, (_, step) => {
                const angle = (step / 10) * 2 * Math.PI
                return { x: c.x + Math.cos(angle) * half, y: c.y + Math.sin(angle) * half }
            })
        )
    )
    return [...strips, ...dots].join(' ')
}

// The lines joining neighbouring points, meeting in the points.
function linesOf(shape: BoardShape, project: (plan: Point) => Point, width: number): string {
    const grid = gridOf(shape)
    const order = new Map(grid.points.map((point, index) => [point, index]))
    const lines = grid.points.flatMap((point) =>
        grid
            .neighborsOf(point)
            .filter((other) => (order.get(other) ?? 0) > (order.get(point) ?? 0))
            .map((other): [Point, Point] => [planOf(shape, point), planOf(shape, other)])
    )
    return inkOf(
        lines,
        grid.points.map((point) => planOf(shape, point)),
        project,
        width
    )
}

// Every cell's hexagon, pointed at the top and bottom, each edge printed once.
function hexCells(shape: BoardShape, project: (plan: Point) => Point, width: number): string {
    const corner = HEX_SPACING / Math.sqrt(3)
    const named = (p: Point) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`
    const edges = new Map<string, [Point, Point]>()
    const corners = new Map<string, Point>()
    for (const point of gridOf(shape).points) {
        const { x, y } = planOf(shape, point)
        const around = Array.from({ length: 6 }, (_, step) => {
            const angle = ((step * 60 - 90) * Math.PI) / 180
            return { x: x + corner * Math.cos(angle), y: y + corner * Math.sin(angle) }
        })
        around.forEach((from, step) => {
            const to = around[(step + 1) % 6]
            corners.set(named(from), from)
            const key = [named(from), named(to)].toSorted().join('|')
            if (!edges.has(key)) edges.set(key, [from, to])
        })
    }
    return inkOf([...edges.values()], [...corners.values()], project, width)
}
