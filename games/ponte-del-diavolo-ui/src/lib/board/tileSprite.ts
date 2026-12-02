import type { Square, TileColor } from '@tabletop/ponte-del-diavolo'
import { BoardView, pathOf, TILE_HEIGHT, type Box, type Point } from './view.js'
import { lightOf } from './pieces.js'

// A tile as the board shows it: a block of Istrian stone or herringbone brick, its corners
// rounded and its top rolling over into its sides, pre-rendered for each way the board is seen
// (scripts/render-looks.mjs, from the /looks page). The view's projection is the same on every
// square, so one picture of a tile serves every square, moved into place.

// The tile `gap` in from its square's sides, its corners rounded to `corner`, its top rolling
// over through a quarter round `round` across, `height` above the water.
export const TILE_FORM = { gap: 0.04, corner: 0.09, round: 0.07, height: TILE_HEIGHT }

// Each colour comes in this many looks, so neighbours differ; a tile keeps its own.
export const TILE_VARIANTS = 8

// Pixels per board unit in the pictures: 2.5 times the most the board is ever drawn at.
export const SPRITE_PIXELS = 6.25

type Plan = { x: number; y: number }

// The tile's outline in plan, round from its near right corner.
export function tileOutline({ column, row }: Square): Plan[] {
    const { gap, corner: r } = TILE_FORM
    const x0 = column + gap + r
    const x1 = column + 1 - gap - r
    const y0 = row + gap + r
    const y1 = row + 1 - gap - r
    const centres: [number, number, number][] = [
        [x1, y0, -Math.PI / 2],
        [x1, y1, 0],
        [x0, y1, Math.PI / 2],
        [x0, y0, Math.PI]
    ]
    const steps = 6
    const points: Plan[] = []
    for (const [cx, cy, start] of centres) {
        for (let k = 0; k <= steps; k += 1) {
            const angle = start + (Math.PI / 2) * (k / steps)
            points.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) })
        }
    }
    return points
}

// The tile's outline on screen, `height` above the water, for marks and targets on its top.
export function tileOutlinePath(view: BoardView, square: Square, height = TILE_HEIGHT): string {
    return pathOf(tileOutline(square).map((p) => view.at(p.x, p.y, height)))
}

// The whole tile on screen, top and side, for a target over it.
export function tileSilhouette(view: BoardView, square: Square): string {
    const outline = tileOutline(square)
    return pathOf(
        hull(outline.flatMap((p) => [view.at(p.x, p.y, 0), view.at(p.x, p.y, TILE_HEIGHT)]))
    )
}

// The shadow a tile casts on the water round it.
export function tileShadow(view: BoardView, square: Square): string {
    const light = lightOf(view)
    const h = TILE_HEIGHT
    const outline = tileOutline(square)
    return pathOf(
        hull(
            outline.flatMap((p) => [
                view.at(p.x, p.y, 0),
                view.at(p.x - (light.x / light.z) * h, p.y - (light.y / light.z) * h, 0)
            ])
        )
    )
}

// The box the tile's picture fills on the square at the board's near left corner, in board
// units: the tile with a little room round it.
export function spriteBox(view: BoardView): Box {
    const outline = tileOutline({ column: 0, row: 0 })
    const points = outline.flatMap((p) => [view.at(p.x, p.y, 0), view.at(p.x, p.y, TILE_HEIGHT)])
    const room = 1
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const x = Math.floor(Math.min(...xs) - room)
    const y = Math.floor(Math.min(...ys) - room)
    return {
        x,
        y,
        width: Math.ceil(Math.max(...xs) + room) - x,
        height: Math.ceil(Math.max(...ys) + room) - y
    }
}

// The picture's box on `square`.
export function spriteAt(view: BoardView, square: Square): Box {
    const box = spriteBox(view)
    const origin = view.at(0, 0)
    const here = view.at(square.column, square.row)
    return { ...box, x: box.x + here.x - origin.x, y: box.y + here.y - origin.y }
}

export function viewKey(view: BoardView): string {
    return `${view.flat ? 'flat' : 'tilt'}${view.quarterTurns}`
}

export function spriteName(color: TileColor, variant: number, view: BoardView): string {
    return `tile-${color}-${variant}-${viewKey(view)}`
}

// A tile's look among its colour's, from its id, so it never changes.
export function variantOf(id: number): number {
    let hash = Math.imul(id + 1, 2654435761) >>> 0
    hash ^= hash >>> 15
    hash = Math.imul(hash, 2246822519) >>> 0
    hash ^= hash >>> 13
    return (hash >>> 0) % TILE_VARIANTS
}

// The convex hull of points on screen.
export function hull(points: readonly Point[]): Point[] {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
    const cross = (o: Point, a: Point, b: Point) =>
        (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
    const lower: Point[] = []
    for (const p of sorted) {
        while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop()
        lower.push(p)
    }
    const upper: Point[] = []
    for (const p of sorted.toReversed()) {
        while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop()
        upper.push(p)
    }
    return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

// The part of a convex polygon on screen inside another, `within` (Sutherland and Hodgman).
function clip(polygon: readonly Point[], within: readonly Point[]): Point[] {
    const area = within.reduce((sum, p, i) => {
        const q = within[(i + 1) % within.length]
        return sum + p.x * q.y - q.x * p.y
    }, 0)
    const sign = Math.sign(area)
    let out: Point[] = [...polygon]
    for (let i = 0; i < within.length && out.length > 0; i += 1) {
        const a = within[i]
        const b = within[(i + 1) % within.length]
        const side = (p: Point) => sign * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
        const input = out
        out = []
        for (let j = 0; j < input.length; j += 1) {
            const p = input[j]
            const q = input[(j + 1) % input.length]
            const sp = side(p)
            const sq = side(q)
            if (sp >= 0) out.push(p)
            if (sp >= 0 !== sq >= 0) {
                const t = sp / (sp - sq)
                out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
            }
        }
    }
    return out
}

// Shadows lying on a tile's top: the parts of `pieces`, convex shapes at the level of the
// tiles' tops, within its outline there.
export function shadowOnTile(
    view: BoardView,
    square: Square,
    pieces: readonly (readonly Point[])[]
): string {
    const top = tileOutline(square).map((p) => view.at(p.x, p.y, TILE_HEIGHT))
    return pieces
        .map((piece) => clip(piece, top))
        .filter((piece) => piece.length >= 3)
        .map((piece) => pathOf(piece))
        .join(' ')
}
