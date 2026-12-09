import type { Point } from '@tabletop/common'

// The outline a flat stone stands on, in the units its look was rendered in (a round stone 62
// across), from the signed distances scripts/looks/pieceLight.mjs renders it with: x right, y
// away from the viewer, the long side of a shaped stone near.
export type StoneShape = 'square' | 'trapezoid' | 'd'

function box(x: number, y: number, bx: number, by: number): number {
    const qx = Math.abs(x) - bx
    const qy = Math.abs(y) - by
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0)
}

function trapezoid(x: number, y: number, r1: number, r2: number, he: number): number {
    const k2x = r2 - r1
    const k2y = 2 * he
    const px = Math.abs(x)
    const cax = px - Math.min(px, y < 0 ? r1 : r2)
    const cay = Math.abs(y) - he
    const t = Math.min(Math.max(((r2 - px) * k2x + (he - y) * k2y) / (k2x ** 2 + k2y ** 2), 0), 1)
    const cbx = px - r2 + k2x * t
    const cby = y - he + k2y * t
    const sign = cbx < 0 && cay < 0 ? -1 : 1
    return sign * Math.sqrt(Math.min(cax ** 2 + cay ** 2, cbx ** 2 + cby ** 2))
}

function cutDisk(x: number, y: number, r: number, h: number): number {
    const w = Math.sqrt(r * r - h * h)
    const px = Math.abs(x)
    const s = Math.max((h - r) * px * px + w * w * (h + r - 2 * y), h * px - w * y)
    if (s < 0) return Math.hypot(px, y) - r
    if (px < w) return h - y
    return Math.hypot(px - w, y - h)
}

// The shaped stones keep their own proportions, scaled so their widest is the square stones' 58,
// as scripts/looks/pieceLight.mjs renders them.
const SHAPED_SCALE = { trapezoid: 58 / 66, d: 58 / 62 }

// How deep each stone is, near side to far: how tall it stands as a wall, on its near side
// (scripts/looks/pieceLight.mjs `halfDepth`, twice).
export const STONE_DEPTH: Record<StoneShape, number> = {
    square: 58,
    trapezoid: 50 * SHAPED_SCALE.trapezoid,
    d: 49.6 * SHAPED_SCALE.d
}

function scaled(plan: (x: number, y: number) => number, scale: number) {
    return (x: number, y: number) => plan(x / scale, y / scale) * scale
}

const PLANS: Record<StoneShape, (x: number, y: number) => number> = {
    square: (x, y) => box(x, y, 25, 25) - 4,
    trapezoid: scaled((x, y) => trapezoid(x, y, 29.5, 18.5, 21.5) - 3.5, SHAPED_SCALE.trapezoid),
    d: scaled((x, y) => {
        const r = 31
        const cut = 0.6 * r
        const centre = -(r + cut) / 2 + cut
        return cutDisk(x, y - centre, r - 3, -(cut - 3)) - 3
    }, SHAPED_SCALE.d)
}

const OUTLINES = new Map<string, Point[]>()

// Points round the outline, by bisection along rays from the centre.
function outline(shape: StoneShape, samples = 72): Point[] {
    const key = `${shape}-${samples}`
    let points = OUTLINES.get(key)
    if (points === undefined) {
        const plan = PLANS[shape]
        points = Array.from({ length: samples }, (_, index) => {
            const angle = (index * Math.PI * 2) / samples
            const dx = Math.cos(angle)
            const dy = Math.sin(angle)
            let inside = 0
            let outside = 60
            for (let step = 0; step < 24; step++) {
                const r = (inside + outside) / 2
                if (plan(r * dx, r * dy) < 0) inside = r
                else outside = r
            }
            return { x: inside * dx, y: inside * dy }
        })
        OUTLINES.set(key, points)
    }
    return points
}

// The top face of a flat stone turned `rotation` (anticlockwise seen from above) and seen at
// `tilt`, round its centre, in the units its look was rendered in.
export function faceOutline(shape: StoneShape, rotation: number, tilt: number): string {
    const c = Math.cos(rotation)
    const s = Math.sin(rotation)
    const face = outline(shape).map(({ x, y }) => ({
        x: x * c - y * s,
        y: -(x * s + y * c) * tilt
    }))
    return `M ${face.map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ')} Z`
}

// Seen straight down, the strip `depth` deep along the near edge of a stone's face, round its
// near corners, on the stone under it: where the two meet. `edge` is how near that edge comes.
export function nearBand(
    shape: StoneShape,
    rotation: number,
    depth: number
): { d: string; edge: number } {
    const c = Math.cos(rotation)
    const s = Math.sin(rotation)
    const face = outline(shape, 720).map(({ x, y }) => ({ x: x * c - y * s, y: -(x * s + y * c) }))
    const edge = Math.max(...face.map((point) => point.y))
    const near = face.filter((point) => point.y >= edge * 0.75).toSorted((a, b) => a.x - b.x)
    const below = near.map(({ x, y }) => ({ x, y: y + depth })).reverse()
    const d = `M ${[...near, ...below].map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ')} Z`
    return { d, edge }
}
