import type { Point } from '@tabletop/common'
import { pieceSize } from '@tabletop/homeworlds'
import type { SystemPlacement, TableLayout } from './layout.js'
import { onTable, type BoardView } from './view.js'

// A lane's route on the table: a gentle curve from one system's ring to the other's, bowed round
// the systems between them and away from the lanes beside it.
export type LaneRoute = { points: Point[] }

type Obstacle = { outline: readonly Point[]; centre: Point; radius: number }
type End = { x: number; y: number; outline: readonly Point[] }

const SAMPLES = 24
// How far the curve's middle may stand off the straight line, as a share of the lane's length.
const BOWS = [0, 0.06, -0.06, 0.12, -0.12, 0.18, -0.18, 0.24, -0.24, 0.3, -0.3]
// Table units a lane keeps clear of other systems and of other lanes.
const CLEAR = 22
const SPREAD = 20

export function inside(outline: readonly Point[], point: Point): boolean {
    let result = false
    for (let index = 0, last = outline.length - 1; index < outline.length; last = index++) {
        const a = outline[index]!
        const b = outline[last]!
        if (
            a.y > point.y !== b.y > point.y &&
            point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
        ) {
            result = !result
        }
    }
    return result
}

function distanceToOutline(outline: readonly Point[], point: Point): number {
    let best = Infinity
    for (let index = 0, last = outline.length - 1; index < outline.length; last = index++) {
        const a = outline[last]!
        const b = outline[index]!
        const dx = b.x - a.x
        const dy = b.y - a.y
        const length = dx * dx + dy * dy
        const t =
            length === 0
                ? 0
                : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length))
        best = Math.min(best, Math.hypot(a.x + dx * t - point.x, a.y + dy * t - point.y))
    }
    return best
}

function obstacle(outline: readonly Point[]): Obstacle {
    const centre = {
        x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
        y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length
    }
    const radius = Math.max(
        ...outline.map((point) => Math.hypot(point.x - centre.x, point.y - centre.y))
    )
    return { outline, centre, radius }
}

function curve(from: Point, to: Point, bow: number): (t: number) => Point {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const normal =
        length === 0
            ? { x: 0, y: 0 }
            : { x: -(to.y - from.y) / length, y: (to.x - from.x) / length }
    // The control point stands twice as far off as the curve's middle does.
    const control = {
        x: (from.x + to.x) / 2 + normal.x * bow * length * 2,
        y: (from.y + to.y) / 2 + normal.y * bow * length * 2
    }
    return (t) => {
        const s = 1 - t
        return {
            x: s * s * from.x + 2 * s * t * control.x + t * t * to.x,
            y: s * s * from.y + 2 * s * t * control.y + t * t * to.y
        }
    }
}

// Where the curve leaves a ring, found by halving between a point inside it and one outside.
function edge(at: (t: number) => Point, outline: readonly Point[], within: number, beyond: number) {
    let low = within
    let high = beyond
    if (!inside(outline, at(low))) return low
    for (let step = 0; step < 14; step++) {
        const middle = (low + high) / 2
        if (inside(outline, at(middle))) low = middle
        else high = middle
    }
    return high
}

function route(from: End, to: End, bow: number): Point[] {
    const at = curve(from, to, bow)
    const start = edge(at, from.outline, 0, 0.5)
    const end = edge(at, to.outline, 1, 0.5)
    if (end <= start) return []
    return Array.from({ length: SAMPLES + 1 }, (_, index) =>
        at(start + ((end - start) * index) / SAMPLES)
    )
}

// The points of the lanes already placed, filed by square so a lane looks only at those near it.
class Placed {
    private readonly cells = new Map<string, Point[]>()

    add(points: readonly Point[]) {
        for (const point of points) {
            const key = `${Math.floor(point.x / SPREAD)},${Math.floor(point.y / SPREAD)}`
            const cell = this.cells.get(key)
            if (cell) cell.push(point)
            else this.cells.set(key, [point])
        }
    }

    crowding(point: Point): number {
        let total = 0
        const column = Math.floor(point.x / SPREAD)
        const row = Math.floor(point.y / SPREAD)
        for (let x = column - 1; x <= column + 1; x++) {
            for (let y = row - 1; y <= row + 1; y++) {
                for (const near of this.cells.get(`${x},${y}`) ?? []) {
                    const gap = Math.hypot(point.x - near.x, point.y - near.y)
                    if (gap < SPREAD) total += (SPREAD - gap) / SPREAD
                }
            }
        }
        return total
    }
}

function cost(points: Point[], obstacles: Obstacle[], placed: Placed, bow: number): number {
    let total = Math.abs(bow) * 4
    for (const point of points) {
        for (const other of obstacles) {
            const fromCentre = Math.hypot(point.x - other.centre.x, point.y - other.centre.y)
            if (fromCentre > other.radius + CLEAR) continue
            if (inside(other.outline, point)) {
                total += 50
                continue
            }
            const gap = distanceToOutline(other.outline, point)
            if (gap < CLEAR) total += (CLEAR - gap) / CLEAR
        }
        total += placed.crowding(point) * 0.5
    }
    return total
}

// Routes for each pair of joined systems, shortest first so the short lanes run straight and the
// long ones bow round them. `others` are rings no lane should cross, such as the Bank's board.
export function laneRoutes(
    systems: readonly (End & { id: number })[],
    pairs: readonly [number, number][],
    others: readonly (readonly Point[])[] = []
): LaneRoute[] {
    const byId = new Map(systems.map((system) => [system.id, system]))
    const rings = new Map(systems.map((system) => [system.id, obstacle(system.outline)]))
    const extra = others.map(obstacle)
    const order = pairs
        .map((pair, index) => {
            const from = byId.get(pair[0])!
            const to = byId.get(pair[1])!
            return { index, from, to, length: Math.hypot(to.x - from.x, to.y - from.y) }
        })
        .sort((a, b) => a.length - b.length)
    const routes: LaneRoute[] = pairs.map(() => ({ points: [] }))
    const placed = new Placed()
    for (const { index, from, to } of order) {
        const obstacles = [
            ...systems
                .filter((system) => system.id !== from.id && system.id !== to.id)
                .map((system) => rings.get(system.id)!),
            ...extra
        ]
        let best: { points: Point[]; score: number } | undefined
        for (const bow of BOWS) {
            const points = route(from, to, bow)
            if (points.length === 0) continue
            const score = cost(points, obstacles, placed, bow)
            if (best === undefined || score < best.score - 1e-6) best = { points, score }
        }
        if (best === undefined) continue
        routes[index] = { points: best.points }
        placed.add(best.points)
    }
    return routes
}

// A wormhole between two systems on the table, keyed and run from the lower system id, so the
// same lane matches between tables laid out in different orders.
export type Lane = { key: string; from: SystemPlacement; to: SystemPlacement; points: Point[] }

// Systems joined by a wormhole: no star of one the size of a star of the other.
export function lanesOf(layout: TableLayout): Lane[] {
    const sizes = (system: SystemPlacement) =>
        new Set(system.stars.map((star) => pieceSize(star.piece)))
    const joined: { key: string; from: SystemPlacement; to: SystemPlacement }[] = []
    layout.systems.forEach((one, index) => {
        for (const other of layout.systems.slice(index + 1)) {
            const theirs = sizes(other)
            if ([...sizes(one)].every((size) => !theirs.has(size))) {
                const [from, to] = one.id < other.id ? [one, other] : [other, one]
                joined.push({ key: `${from.id}-${to.id}`, from, to })
            }
        }
    })
    const routes = laneRoutes(
        layout.systems,
        joined.map(({ from, to }) => [from.id, to.id]),
        [layout.bank.outline]
    )
    return joined.map((lane, index) => ({ ...lane, points: routes[index]?.points ?? [] }))
}

// A lane's route on screen, as an SVG path.
export function lanePath(view: BoardView, points: readonly Point[]): string {
    return points
        .map((point, index) => {
            const seen = onTable(view, point.x, point.y)
            return `${index === 0 ? 'M' : 'L'}${seen.x.toFixed(1)} ${seen.y.toFixed(1)}`
        })
        .join(' ')
}
