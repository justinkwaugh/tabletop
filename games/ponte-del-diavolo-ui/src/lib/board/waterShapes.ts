import type { Square } from '@tabletop/ponte-del-diavolo'
import { pathOf, TILE_HEIGHT, WATER_LEVEL, type BoardView } from './view.js'
import { TILE_FORM } from './tileSprite.js'

// The water round a tile rising out of the lagoon: the film on its top, the water running off
// its sides, foam at its foot and ripples spreading from it, in board units on screen.

type Plan = { x: number; y: number }

const STEPS = 6

// The tile's outline in plan pushed out `by` (in, if negative), its corners rounder to match,
// round from its near right corner.
export function outlineBy({ column, row }: Square, by: number): Plan[] {
    const { gap, corner } = TILE_FORM
    const r = Math.max(0, corner + by)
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
    const points: Plan[] = []
    for (const [cx, cy, start] of centres) {
        for (let k = 0; k <= STEPS; k += 1) {
            const angle = start + (Math.PI / 2) * (k / STEPS)
            points.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) })
        }
    }
    return points
}

// The part of an outline facing you, from its left end on screen to its right.
function frontOf(view: BoardView, outline: readonly Plan[]): Plan[] {
    const flat = outline.map((p) => view.at(p.x, p.y))
    let left = 0
    let right = 0
    flat.forEach((p, i) => {
        if (p.x < flat[left].x) left = i
        if (p.x > flat[right].x) right = i
    })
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
    return (lowest(forward) > lowest(backward) ? forward : backward).map((i) => outline[i])
}

// A band over the sides facing you, `by` out from them, between two heights: water running down
// them.
export function sideWater(
    view: BoardView,
    square: Square,
    by: number,
    low: number,
    high: number
): string {
    if (high - low < 0.002) return 'M0 0Z'
    const chain = frontOf(view, outlineBy(square, by))
    const at = (h: number) => chain.map((p) => view.at(p.x, p.y, h))
    return pathOf([...at(low), ...at(high).toReversed()])
}

// The top edge of that band: the lip the water pours over.
export function sideLip(view: BoardView, square: Square, by: number, height: number): string {
    const chain = frontOf(view, outlineBy(square, by)).map((p) => view.at(p.x, p.y, height))
    return `M${chain.map((p) => `${p.x} ${p.y}`).join(' L')}`
}

// The film of water on the tile's top, at its resting height, a little in from its edge; a
// gradient dries it from the middle out.
export function topFilm(view: BoardView, square: Square): string {
    return pathOf(outlineBy(square, -0.01).map((p) => view.at(p.x, p.y, TILE_HEIGHT)))
}

// A ring on the water `by` out from the tile's foot.
export function waterRing(view: BoardView, square: Square, by: number): string {
    return pathOf(outlineBy(square, by).map((p) => view.at(p.x, p.y, WATER_LEVEL)))
}

// Foam on the water round the tile's foot, from `from` out to `to`.
export function footFoam(view: BoardView, square: Square, from: number, to: number): string {
    const outer = outlineBy(square, to).map((p) => view.at(p.x, p.y, WATER_LEVEL))
    const inner = outlineBy(square, from)
        .map((p) => view.at(p.x, p.y, WATER_LEVEL))
        .toReversed()
    return `${pathOf(outer)} ${pathOf(inner)}`
}
