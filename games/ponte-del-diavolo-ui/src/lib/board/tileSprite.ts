import type { Square, TileColor } from '@tabletop/ponte-del-diavolo'
import { BoardView, pathOf, TILE_HEIGHT, WATER_LEVEL, type Box, type Point } from './view.js'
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
    const h = TILE_HEIGHT - WATER_LEVEL
    const outline = tileOutline(square)
    return pathOf(
        hull(
            outline.flatMap((p) => [
                view.at(p.x, p.y, WATER_LEVEL),
                view.at(p.x - (light.x / light.z) * h, p.y - (light.y / light.z) * h, WATER_LEVEL)
            ])
        )
    )
}

// The tile's outline pushed `by` out over the water, its corners rounder to match.
function outlineOut(view: BoardView, { column, row }: Square, by: number): Point[] {
    const { gap, corner } = TILE_FORM
    const r = corner + by
    const x0 = column + gap + corner
    const x1 = column + 1 - gap - corner
    const y0 = row + gap + corner
    const y1 = row + 1 - gap - corner
    const centres: [number, number, number][] = [
        [x1, y0, -Math.PI / 2],
        [x1, y1, 0],
        [x0, y1, Math.PI / 2],
        [x0, y0, Math.PI]
    ]
    const points: Point[] = []
    for (const [cx, cy, start] of centres) {
        for (let k = 0; k <= 6; k += 1) {
            const angle = start + (Math.PI / 2) * (k / 6)
            points.push(view.at(cx + r * Math.cos(angle), cy + r * Math.sin(angle), WATER_LEVEL))
        }
    }
    return points
}

// The meniscus round each tile: the water curves up to meet it, steepest against it, so it
// shines most there and fades fast as the curve flattens out. Rings from the outermost in, each
// laid over the last in white, so the shine at d out from the tile is PEAK * exp(-d / FALL).
const MENISCUS = { peak: 0.5, fall: 0.03, reach: 0.12, steps: 8 }
const MENISCUS_RINGS: readonly { by: number; alpha: number }[] = (() => {
    const { peak, fall, reach, steps } = MENISCUS
    const rings: { by: number; alpha: number }[] = []
    let outside = 0
    for (let k = steps; k >= 1; k -= 1) {
        const by = (reach * k) / steps
        const want = peak * Math.exp(-(by - reach / steps / 2) / fall)
        rings.push({ by, alpha: 1 - (1 - want) / (1 - outside) })
        outside = want
    }
    return rings
})()

// The meniscus round the tile on the square at the board's near left corner, as its picture
// (the /looks page) draws it: the rings in place, and the box the picture fills.
export function meniscusRings(view: BoardView): { d: string; alpha: number }[] {
    const square = { column: 0, row: 0 }
    return MENISCUS_RINGS.map(({ by, alpha }) => ({
        d: pathOf(outlineOut(view, square, by)),
        alpha
    }))
}

export function meniscusBox(view: BoardView): Box {
    const points = outlineOut(view, { column: 0, row: 0 }, MENISCUS.reach)
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const x = Math.floor(Math.min(...xs) - 1)
    const y = Math.floor(Math.min(...ys) - 1)
    return {
        x,
        y,
        width: Math.ceil(Math.max(...xs) + 1) - x,
        height: Math.ceil(Math.max(...ys) + 1) - y
    }
}

// The meniscus picture's box on `square`. Where two tiles stand close, their menisci overlap and
// the water between them shines brighter, as it rises higher there.
export function meniscusAt(view: BoardView, square: Square): Box {
    const box = meniscusBox(view)
    const origin = view.at(0, 0)
    const here = view.at(square.column, square.row)
    return { ...box, x: box.x + here.x - origin.x, y: box.y + here.y - origin.y }
}

// The same whichever way the board is turned.
export function meniscusName(view: BoardView): string {
    return `meniscus-${view.flat ? 'flat' : 'tilt'}`
}

// The foot of the tile on the square at the board's near left corner, below and just above the
// water line, drawn into its picture: the side facing you under the water, seen through it; a
// wet band above it; and the meniscus rings again over the side under the water, which the
// picture covers on the board. Each runs round the side facing you, from the tile's left edge
// on screen to its right.
export const FOOT = { under: 'rgb(92 148 142 / 0.9)', wet: 'rgb(36 44 32 / 0.5)', wetHeight: 0.035 }
export function tileFoot(view: BoardView) {
    const square = { column: 0, row: 0 }
    return {
        under: tileFront(view, square, 0, WATER_LEVEL),
        wet: tileFront(view, square, WATER_LEVEL, WATER_LEVEL + FOOT.wetHeight),
        rings: MENISCUS_RINGS.map(({ by, alpha }) => ({
            d: pathOf(outlineOut(view, square, by)),
            alpha
        }))
    }
}

// The band of the tile's sides facing you between two heights, from its left edge on screen to
// its right.
export function tileFront(view: BoardView, square: Square, from: number, to: number): string {
    const outline = tileOutline(square)
    const flat = outline.map((p) => view.at(p.x, p.y))
    let left = 0
    let right = 0
    flat.forEach((p, i) => {
        if (p.x < flat[left].x) left = i
        if (p.x > flat[right].x) right = i
    })
    // The chain from the left to the right that runs along the bottom on screen.
    const chain = (step: number) => {
        const indices = [left]
        for (let i = left; i !== right;) {
            i = (i + step + outline.length) % outline.length
            indices.push(i)
        }
        return indices
    }
    const forward = chain(1)
    const backward = chain(-1)
    const lowest = (indices: number[]) =>
        indices.reduce((sum, i) => sum + flat[i].y, 0) / indices.length
    const front = lowest(forward) > lowest(backward) ? forward : backward
    const at = (h: number) => front.map((i) => view.at(outline[i].x, outline[i].y, h))
    return pathOf([...at(from), ...at(to).toReversed()])
}

// What a tile shows of itself between two heights: its outline at both, and its sides between.
export function tileSlab(view: BoardView, square: Square, from: number, to: number): string {
    const outline = tileOutline(square)
    return pathOf(hull(outline.flatMap((p) => [view.at(p.x, p.y, from), view.at(p.x, p.y, to)])))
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
