import type { Point } from '@tabletop/common'
import { gridOf, type BoardShape, type Stone } from '@tabletop/game-of-y'
import { boardView, planOf, STONE_RADIUS, type Label } from './geometry.js'
import { seededRandom } from './random.js'
import { stoneKey, type StoneKey } from './stoneKey.js'

// A board's labels as both views and both looks place them, so a stone lies in the same place
// whichever is shown.
function labelsByPoint(shape: BoardShape): Map<string, (Label & { tilt: number })[]> {
    return Map.groupBy(
        [false, true].flatMap((flat) => {
            const view = boardView(shape, flat)
            return [...view.labels, ...view.cellLabels].map((label) => ({
                ...label,
                tilt: view.tilt
            }))
        }),
        (label) => label.point
    )
}

// The least space left between two stones on neighbouring points.
const GAP = 0.3
// How much of the room toward an empty point a stone may take, leaving the stone that comes later
// some room of its own, so it is not held on its point.
const EMPTY_SHARE = 0.75

// A limit on where a stone may lie: no further than `room` along `toward`.
type Bound = { toward: Point; room: number }

// The point nearest `wanted` within every bound and `reach` of the stone's point, by Dykstra's
// alternating projections. The stone's own point is always within them, so a stone held back one way
// still slides off its point the others, rather than staying on it.
function nearestWithin(wanted: Point, bounds: readonly Bound[], reach: number): Point {
    const project = (index: number, p: Point): Point => {
        if (index === bounds.length) {
            const length = Math.hypot(p.x, p.y)
            return length <= reach ? p : { x: (p.x * reach) / length, y: (p.y * reach) / length }
        }
        const { toward, room } = bounds[index]!
        const over = p.x * toward.x + p.y * toward.y - room
        return over <= 0 ? p : { x: p.x - over * toward.x, y: p.y - over * toward.y }
    }
    const corrections = Array.from({ length: bounds.length + 1 }, () => ({ x: 0, y: 0 }))
    let at = wanted
    for (let round = 0; round < 60; round++) {
        corrections.forEach((correction, index) => {
            const before = { x: at.x + correction.x, y: at.y + correction.y }
            at = project(index, before)
            corrections[index] = { x: before.x - at.x, y: before.y - at.y }
        })
    }
    // Any hair still over a bound is taken back toward the point.
    let scale = 1
    for (const { toward, room } of bounds) {
        const leaning = at.x * toward.x + at.y * toward.y
        if (leaning > room) scale = Math.min(scale, room / leaning)
    }
    return { x: at.x * scale, y: at.y * scale }
}

// Stones set down by hand sit a little off their points. Each stone's offset, seen from above, is
// its own (seeded by its id, so every viewer sees the same board) and never changes once it is
// down: it reaches at most `reach` units, however long the lines round its point, and toward a
// neighbouring point only as far as leaves a stone there room. Toward an empty point a stone may
// take most of the space between the two stones; toward an earlier stone it takes what that stone
// left. A stone on a side leans toward its
// label only into the room the label leaves beyond a stone on the point, labels shown or not, so a
// stone stays put when they are toggled.
export function stoneOffsets(
    shape: BoardShape,
    stones: readonly Stone[],
    reach: number
): Map<StoneKey, Point> {
    const grid = gridOf(shape)
    const plan = (point: string) => planOf(shape, point)
    const labels = labelsByPoint(shape)
    const offsets = new Map<StoneKey, Point>()
    const byPoint = new Map<string, Point>()
    for (const stone of stones.toSorted((a, b) => a.id - b.id)) {
        const random = seededRandom(stone.id * 7919 + 17)
        const angle = random() * Math.PI * 2
        const length = reach * Math.sqrt(random())
        const wanted = { x: Math.cos(angle) * length, y: Math.sin(angle) * length }
        const at = plan(stone.point)
        const bounds: Bound[] = []
        for (const neighbor of grid.neighborsOf(stone.point)) {
            const there = plan(neighbor)
            const distance = Math.hypot(there.x - at.x, there.y - at.y)
            const toward = { x: (there.x - at.x) / distance, y: (there.y - at.y) / distance }
            const room = distance - 2 * STONE_RADIUS - GAP
            const other = byPoint.get(neighbor)
            // How far this stone may lean toward the neighbouring point.
            const allowed =
                other === undefined
                    ? room * EMPTY_SHARE
                    : room + (other.x * toward.x + other.y * toward.y)
            bounds.push({ toward, room: Math.max(0, allowed) })
        }
        for (const { going, spare, tilt } of labels.get(stone.point) ?? []) {
            // The label's way out on screen, as a direction seen from above.
            const out = { x: going.x, y: going.y * tilt }
            const length = Math.hypot(out.x, out.y)
            bounds.push({
                toward: { x: out.x / length, y: out.y / length },
                room: Math.max(0, spare) / length
            })
        }
        const offset = nearestWithin(wanted, bounds, reach)
        offsets.set(stoneKey(stone), offset)
        byPoint.set(stone.point, offset)
    }
    return offsets
}
