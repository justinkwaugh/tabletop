// The tiles' pictures, drawn by the /looks page for scripts/render-looks.mjs to save: only
// they use this module and stoneTexture.ts. Rerun `pnpm run render-looks` after changing either.
import { Color } from '@tabletop/common'
import type { TileColor } from '@tabletop/ponte-del-diavolo'
import { BoardView, CELL, pathOf, type Point } from './view.js'
import { lightOf, type Vec } from './pieces.js'
import { TILE_FORM, tileOutline } from './tileSprite.js'

// Each colour's base, which the textures are drawn over, and how dark a side turned from the
// light is, as a share of it.
export const TILE_BASE: Record<TileColor, string> = {
    [Color.White]: '#ebe7dc',
    [Color.Red]: '#a84a34'
}
export const AMBIENT = 0.66

// The heights above the tile's top and below the water that the side's picture reaches.
const SIDE_REACH = { above: 0.06, below: 0.02 }

export type Affine = [number, number, number, number, number, number]

// The tile on the square at the board's near left corner, as one view shows it.
export type TileFrame = {
    // The side you see, its shading from left to right across `span`, as gradient stops.
    wall: string
    stops: { offset: number; color: string }[]
    span: { left: number; right: number }
    // Plan units on the top's plane, to the screen.
    top: Affine
    // The side facing you, for its texture: its outward direction and its direction left to
    // right in plan, the heights its picture spans, and the picture's unit square on screen.
    side: {
        normal: { x: number; y: number }
        along: { x: number; y: number }
        zTop: number
        zBottom: number
        matrix: Affine
    }
}

const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z

function unit(v: Vec): Vec {
    const length = Math.hypot(v.x, v.y, v.z)
    return { x: v.x / length, y: v.y / length, z: v.z / length }
}

// The direction towards the viewer, in plan and height.
function eyeOf(view: BoardView): Vec {
    const origin = view.at(0, 0)
    const towardX = (view.at(1, 0).y - origin.y) / (view.tilt * CELL)
    const towardY = (view.at(0, 1).y - origin.y) / (view.tilt * CELL)
    return unit({ x: towardX * view.rise, y: towardY * view.rise, z: view.tilt })
}

// A colour darkened by `k` below 1, or lightened towards white above it.
function shade(hex: string, k: number): string {
    const value = parseInt(hex.slice(1), 16)
    const rgb = [value >> 16, (value >> 8) & 255, value & 255]
    const out = rgb.map((c) => Math.round(k <= 1 ? c * k : c + (255 - c) * Math.min(1, k - 1)))
    return `rgb(${out[0]} ${out[1]} ${out[2]})`
}

function affine(o: Point, x: Point, y: Point): Affine {
    return [x.x - o.x, x.y - o.y, y.x - o.x, y.y - o.y, o.x, o.y]
}

export function tileFrame(view: BoardView, color: TileColor): TileFrame {
    const form = TILE_FORM
    const base = TILE_BASE[color]
    const sun = lightOf(view)
    const eye = eyeOf(view)
    const outline = tileOutline({ column: 0, row: 0 })
    const cx = 0.5
    const cy = 0.5
    const ground = outline.map((p) => view.at(p.x, p.y, 0))
    const raised = outline.map((p) => view.at(p.x, p.y, form.height))
    const xs = ground.map((p) => p.x)
    const left = Math.min(...xs)
    const right = Math.max(...xs)
    // Each point of the outline that faces you, shaded by the way it faces: a straight side
    // faces square on, a rounded corner turns.
    const straight = 0.5 - form.gap - form.corner
    const facing = outline
        .map((p, index) => {
            const dx = p.x - cx
            const dy = p.y - cy
            const onCorner = Math.abs(dx) > straight + 1e-9 && Math.abs(dy) > straight + 1e-9
            const n = onCorner
                ? unit({
                      x: dx - Math.sign(dx) * straight,
                      y: dy - Math.sign(dy) * straight,
                      z: 0
                  })
                : Math.abs(dx) > Math.abs(dy)
                  ? { x: Math.sign(dx), y: 0, z: 0 }
                  : { x: 0, y: Math.sign(dy), z: 0 }
            return { n, x: ground[index].x }
        })
        .filter(({ n }) => dot(n, eye) > 0.01)
        .sort((a, b) => a.x - b.x)
    const lit = (n: Vec) => AMBIENT + (1 - AMBIENT) * (Math.max(0, dot(n, sun)) / sun.z)
    const stops = facing.map(({ n, x }) => ({
        offset: Math.round(((x - left) / (right - left || 1)) * 1000) / 1000,
        color: shade(base, lit(n))
    }))

    // The side nearest you, and the way along it from your left.
    const sides = [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 }
    ]
    const normal = sides.reduce((best, n) =>
        n.x * eye.x + n.y * eye.y > best.x * eye.x + best.y * eye.y ? n : best
    )
    let along = { x: -normal.y, y: normal.x }
    if (view.at(cx + along.x, cy + along.y).x < view.at(cx - along.x, cy - along.y).x) {
        along = { x: -along.x, y: -along.y }
    }
    const length = 1 - 2 * form.gap
    const zTop = form.height + SIDE_REACH.above
    const zBottom = -SIDE_REACH.below
    const sideAt = (s: number, t: number) =>
        view.at(
            cx + normal.x * (0.5 - form.gap) + along.x * (s - 0.5) * length,
            cy + normal.y * (0.5 - form.gap) + along.y * (s - 0.5) * length,
            zTop - t * (zTop - zBottom)
        )
    return {
        wall: pathOf(hull([...ground, ...raised])),
        stops,
        span: { left, right },
        top: affine(
            view.at(0, 0, form.height),
            view.at(1, 0, form.height),
            view.at(0, 1, form.height)
        ),
        side: {
            normal,
            along,
            zTop,
            zBottom,
            matrix: affine(sideAt(0, 0), sideAt(1, 0), sideAt(0, 1))
        }
    }
}

function hull(points: readonly Point[]): Point[] {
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

// A small seeded generator, so each look comes out the same every time.
export function seeded(seed: number): () => number {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}
