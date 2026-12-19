import type { Square } from '@tabletop/amazons'
import { round, type BoardView } from './view.js'

// Choice marks cast in gold or painted, lying on the board round each square's centre. Each is
// drawn in the board's plane, in board units round the centre with y running away from the near
// side, and squashed by the view's tilt as the squares are. A mark is a few layers, each one path
// over every square it marks, so many choices add a few elements, not a few per square.

// `nonzero` layers keep overlapping shapes whole; the rest fill even-odd, for bands.
export type Layer = { kind: string; d: string; dx?: number; dy?: number; rule?: 'nonzero' }

// Writes a point given round a square's centre in board units as a point on screen.
type Local = (x: number, y: number) => string

function each(view: BoardView, squares: Iterable<Square>, draw: (p: Local) => string): string {
    return [...squares]
        .map((square) => {
            const c = view.centre(square)
            return draw((x, y) => `${round(c.x + x)} ${round(c.y + y * view.tilt)}`)
        })
        .join(' ')
}

function circle(p: Local, tilt: number, r: number): string {
    const radii = `${round(r)} ${round(r * tilt)}`
    return `M${p(-r, 0)} A${radii} 0 1 0 ${p(r, 0)} A${radii} 0 1 0 ${p(-r, 0)} Z`
}

// A band between two radii; fill it with the even-odd rule.
function annulus(p: Local, tilt: number, inner: number, outer: number): string {
    return `${circle(p, tilt, outer)} ${circle(p, tilt, inner)}`
}

// --- Shapes as polygons in the board's plane, wound one way so overlaps fill whole ---

type Point = readonly [number, number]

// A closed polygon, turned to wind clockwise on screen so any two filled nonzero add up.
function polygon(p: Local, points: readonly Point[]): string {
    let area = 0
    points.forEach(([x0, y0], index) => {
        const [x1, y1] = points[(index + 1) % points.length]
        area += x0 * y1 - x1 * y0
    })
    const wound = area < 0 ? [...points].reverse() : points
    return `M${wound.map(([x, y]) => p(x, y)).join(' L')} Z`
}

function cubic(a: Point, b: Point, c: Point, d: Point, steps: number): Point[] {
    return Array.from({ length: steps }, (_, index) => {
        const t = (index + 1) / steps
        const u = 1 - t
        const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
        return [
            w[0] * a[0] + w[1] * b[0] + w[2] * c[0] + w[3] * d[0],
            w[0] * a[1] + w[1] * b[1] + w[2] * c[1] + w[3] * d[1]
        ] as const
    })
}

function disc(centre: Point, r: number, steps = 14): Point[] {
    return Array.from({ length: steps }, (_, index) => {
        const a = (index / steps) * Math.PI * 2
        return [centre[0] + r * Math.cos(a), centre[1] + r * Math.sin(a)] as const
    })
}

// --- Laurel: a circlet of gold leaves, two branches from the back meeting at the front ---

const LAUREL_RADIUS = 15.5
const LAUREL_PAIRS = 8
// The gap the branches' tips leave at the near side, in radians.
const LAUREL_GAP = 0.42
// Where the light comes from, on screen: the far left.
const LIGHT = { x: -0.6, y: -0.8 }

// A pointed leaf from `base` along `angle`: its outline, and its halves either side of the
// midrib, the one facing the light first.
function leaf(base: Point, angle: number, length: number, width: number, tilt: number) {
    const [x, y] = base
    const ux = Math.cos(angle)
    const uy = Math.sin(angle)
    const along = (t: number, s: number): Point => [
        x + ux * length * t - uy * width * s,
        y + uy * length * t + ux * width * s
    ]
    const tip = along(1, 0)
    const side = (s: number) => cubic(base, along(0.22, s * 1.05), along(0.62, s * 0.95), tip, 8)
    const half = (s: number) => [base, ...side(s)]
    const outline = [base, ...side(1), ...side(-1).reverse().slice(1)]
    // Which half faces the light: its outward side on screen, squashed by the tilt.
    const facing = -uy * LIGHT.x + ux * tilt * LIGHT.y > 0 ? 1 : -1
    return { outline, lit: half(facing), dim: half(-facing) }
}

type Wreath = {
    stems: Point[][]
    leaves: ReturnType<typeof leaf>[]
    berries: Point[]
}

// The circlet in the board's plane round a square's centre, its leaves in the order they are
// laid on, from the back round to the tips at the front.
function wreath(tilt: number): Wreath {
    const start = -Math.PI / 2
    const span = Math.PI - LAUREL_GAP / 2
    const at = (a: number, r = LAUREL_RADIUS): Point => [r * Math.cos(a), r * Math.sin(a)]
    const stems: Point[][] = []
    const leaves: Wreath['leaves'] = []
    const berries: Point[] = []
    for (const turn of [1, -1]) {
        // The stem runs from just past the back to the last pair, under the tip leaf.
        const from = start + turn * 0.1
        const to = start + turn * span * 0.94
        const arc = (r: number) =>
            Array.from({ length: 24 }, (_, index) => at(from + ((to - from) * index) / 23, r))
        stems.push([...arc(LAUREL_RADIUS + 0.45), ...arc(LAUREL_RADIUS - 0.45).reverse()])
    }
    for (let index = 0; index < LAUREL_PAIRS; index++) {
        const share = (index + 0.15) / LAUREL_PAIRS
        const scale = 1 - 0.4 * share
        for (const turn of [1, -1]) {
            const a = start + turn * span * share
            // The way the branch grows here; the leaves lean forward off it, the outer longer.
            const growth = a + (turn * Math.PI) / 2
            leaves.push(leaf(at(a), growth + turn * 0.62, 6.6 * scale, 1.45 * scale, tilt))
            leaves.push(leaf(at(a), growth - turn * 0.62, 8.2 * scale, 1.75 * scale, tilt))
            if (index % 2 === 1)
                berries.push(at(a + (turn * span) / LAUREL_PAIRS / 2, LAUREL_RADIUS + 2.4))
        }
    }
    for (const turn of [1, -1]) {
        const end = start + turn * span
        const a = start + turn * span * 0.94
        leaves.push(leaf(at(a), end + (turn * Math.PI) / 2, 5.2, 1.25, tilt))
    }
    return { stems, leaves, berries }
}

// Draws a shape at every place a mark goes, as one path.
type Place = (draw: (p: Local) => string) => string

export function laurels(view: BoardView, squares: Iterable<Square>, chosen = false): Layer[] {
    return laurelLayers(view.tilt, (draw) => each(view, squares, draw), chosen)
}

// One circlet off the board, seen from straight above, round the origin in board units: about
// 25 units out from its centre.
export function laurelBadge(): Layer[] {
    return laurelLayers(1, (draw) => draw((x, y) => `${round(x)} ${round(y)}`), false)
}

function laurelLayers(t: number, place: Place, chosen: boolean): Layer[] {
    const { stems, leaves, berries } = wreath(t)
    const all = (shapes: readonly (readonly Point[])[]) =>
        place((p) => shapes.map((shape) => polygon(p, shape)).join(' '))
    const berryDiscs = berries.map((centre) => disc(centre, 1.1))
    const whole = all([...stems, ...leaves.map((l) => l.outline), ...berryDiscs])
    const layer = (kind: string, d: string, dx?: number, dy?: number): Layer => ({
        kind,
        d,
        dx,
        dy,
        rule: 'nonzero'
    })
    return [
        ...(chosen
            ? [
                  layer('chosen-halo', all([disc([0, 0], LAUREL_RADIUS + 4.5, 40)])),
                  layer('chosen-glow', all([disc([0, 0], LAUREL_RADIUS, 40)]))
              ]
            : []),
        layer('brass-cast', whole, 1.3, 2),
        layer('brass-shade', all(stems), 0.4, 0.6),
        layer('brass-face', all(stems)),
        // Each leaf laid over the ones before it: its dark edge, its lit edge, then its halves.
        ...leaves.flatMap((l) => [
            layer('leaf-edge', all([l.outline]), 0.35, 0.55),
            layer('leaf-rim', all([l.outline]), -0.25, -0.4),
            layer('leaf-dim', all([l.dim])),
            layer('leaf-lit', all([l.lit]))
        ]),
        layer('leaf-edge', all(berryDiscs), 0.3, 0.45),
        layer('brass-round', all(berryDiscs)),
        layer('brass-gleam', all(berries.map(([x, y]) => disc([x - 0.35, y - 0.45], 0.42, 8))))
    ]
}

// --- Where a chosen amazon may go: a gold medallion, thick as a coin, domed in its rim ---

const MEDALLION_RADIUS = 5

export function medallions(view: BoardView, squares: Iterable<Square>): Layer[] {
    const t = view.tilt
    const r = MEDALLION_RADIUS
    const height = view.lift(0.035)
    // The face stands on the coin's edge, raised by its height.
    const raised = (shape: (p: Local) => string, dx = 0, dy = 0) =>
        each(view, squares, (p) => shape((x, y) => p(x + dx, y + dy - height / t)))
    const face = (radius: number, dx = 0, dy = 0) => raised((p) => circle(p, t, radius), dx, dy)
    return [
        {
            kind: 'brass-cast',
            d: each(view, squares, (p) => circle(p, t, r + 0.3)),
            dx: 1.2,
            dy: 1.7
        },
        {
            kind: 'coin-edge',
            d: each(view, squares, (p) => drum((x, y) => p(x, y - height / t), t, r, height))
        },
        { kind: 'brass-light', d: face(r), dx: -0.3, dy: -0.45 },
        { kind: 'brass-face', d: face(r) },
        { kind: 'coin-well', d: face(r * 0.74) },
        { kind: 'brass-face', d: face(r * 0.66, -0.15, -0.2) },
        { kind: 'brass-round', d: face(r * 0.5, -0.5, -0.6) },
        { kind: 'brass-gleam', d: face(r * 0.18, -1.4, -1.7) }
    ]
}

// --- Where an arrow may land ---

const TARGET_RADIUS = 8

// A cylinder's side, standing `height` units high on screen under a disc of radius `r`: the hull
// of the disc and the disc dropped by `height`.
function drum(p: Local, tilt: number, r: number, height: number): string {
    const radii = `${round(r)} ${round(r * tilt)}`
    const down = (x: number) => p(x, height / tilt)
    return `M${p(-r, 0)} L${down(-r)} A${radii} 0 0 0 ${down(r)} L${p(r, 0)} A${radii} 0 0 1 ${p(-r, 0)} Z`
}

// A straw boss laid on the board: its bound straw edge, then a painted face of cream and red
// rings with a gold heart, a fine dark line round each ring.
export function archeryTargets(view: BoardView, squares: Iterable<Square>): Layer[] {
    const t = view.tilt
    const r = TARGET_RADIUS
    const height = view.lift(0.05)
    // The face stands on the side, so it is drawn raised by the side's height.
    const raised = (draw: (p: Local) => string) =>
        each(view, squares, (p) => draw((x, y) => p(x, y - height / t)))
    const disc = (radius: number) => raised((p) => circle(p, t, radius))
    const ring = (inner: number, outer: number) => raised((p) => annulus(p, t, inner, outer))
    // The straw's bindings: short dark ticks round the rim.
    const bindings = raised((p) =>
        Array.from({ length: 16 }, (_, index) => {
            const a = (index / 16) * Math.PI * 2
            const c = Math.cos(a)
            const s = Math.sin(a)
            const w = 0.35
            const at = (radius: number, side: number) =>
                p(radius * c - s * w * side, radius * s + c * w * side)
            return `M${at(r * 0.8, 1)} L${at(r, 1)} L${at(r, -1)} L${at(r * 0.8, -1)} Z`
        }).join(' ')
    )
    return [
        {
            kind: 'target-cast',
            d: each(view, squares, (p) => circle(p, t, r + 0.4)),
            dx: 1.2,
            dy: 1.6
        },
        {
            kind: 'target-side',
            d: each(view, squares, (p) => drum((x, y) => p(x, y - height / t), t, r, height))
        },
        { kind: 'target-straw', d: disc(r) },
        { kind: 'target-binding', d: bindings },
        { kind: 'target-line', d: disc(r * 0.8) },
        { kind: 'target-cream', d: disc(r * 0.78) },
        { kind: 'target-line', d: disc(r * 0.62) },
        { kind: 'target-red', d: disc(r * 0.6) },
        { kind: 'target-line', d: disc(r * 0.44) },
        { kind: 'target-cream', d: disc(r * 0.42) },
        { kind: 'target-line', d: disc(r * 0.27) },
        { kind: 'target-red', d: disc(r * 0.25) },
        { kind: 'target-gold', d: disc(r * 0.12) },
        { kind: 'target-sheen', d: ring(r * 0.62, r * 0.78), dx: -0.3, dy: -0.4 }
    ]
}
