// The board's pictures, lit by the same sun as the pieces: a castle floor of flagstones, pale
// limestone and dark slate, inside a carved border of grey stone, a crown of gold inlaid in the
// valley at its centre; and the board's shadow on the table. Each is drawn square to the screen,
// and every board is the same turned half round, so one picture serves either side's view.
// Only the /looks page runs this; rerun `pnpm run render-looks` after changing it.
import { CellShape, type Geometry } from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
import {
    cellular,
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    random,
    rasterOf,
    scale,
    smoothstep,
    type Raster,
    type Rgb
} from './noise.js'
import { SUN } from './light.js'
import { boardOutline, turnPoint } from '../view.js'

const STONE = {
    pale: linear('#c9c2b2'),
    paleDeep: linear('#ada593'),
    dark: linear('#5d6268'),
    darkDeep: linear('#474b51'),
    rim: linear('#8a8478'),
    rimDeep: linear('#6f6a60'),
    joint: linear('#2c2a26'),
    gold: linear('#d0a03a'),
    goldDeep: linear('#9c7224')
}
const WHITE: Rgb = [1, 1, 1]

const swell = fractal2(noise2(3), 5)
const grain = fractal2(noise2(17), 4)
const wobble = fractal2(noise2(41), 3)
const pits = cellular(57)

const JOINT = 0.024
const BEVEL = 0.07
const DEPTH = 0.03
const HEX_NORMALS: readonly Point[] = [0, 1, 2].map((k) => ({
    x: Math.cos((k * Math.PI) / 3),
    y: Math.sin((k * Math.PI) / 3)
}))

// The distance from a point to a polygon's edge, negative inside.
function polygonDistance(x: number, y: number, points: readonly Point[]): number {
    let d = Infinity
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i++) {
        const a = points[j]
        const b = points[i]
        const ex = b.x - a.x
        const ey = b.y - a.y
        const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey))
        d = Math.min(d, Math.hypot(x - a.x - ex * t, y - a.y - ey * t))
        if (a.y > y !== b.y > y && x < a.x + ((y - a.y) * ex) / ey) inside = !inside
    }
    return inside ? -d : d
}

type Spot =
    | { kind: 'cell'; cell: number; inside: number; height: number }
    | { kind: 'rim'; seed: number; inside: number; height: number }
    | { kind: 'off' }

// Where a point of the plan lies: on a cell, how far inside it, or on the border, how far in from
// the board's edge and how far out from the nearest cell.
export type Place =
    | { kind: 'cell'; cell: number; inside: number }
    | { kind: 'rim'; cell: number; inside: number; out: number }
    | { kind: 'off' }

// The board's plan, from the board's geometry: which cell a point lies on and how far inside it.
export class Floor {
    private readonly outline: Point[]

    constructor(readonly geometry: Geometry) {
        this.outline = boardOutline(geometry)
    }

    // The outline's bounds on screen, the plan turned round by `turn` degrees anticlockwise.
    bounds(turn = 0) {
        const corners = this.outline.map((p) => turnPoint(p, turn))
        const xs = corners.map((p) => p.x)
        const ys = corners.map((p) => p.y)
        return {
            left: Math.min(...xs),
            right: Math.max(...xs),
            bottom: Math.min(...ys),
            top: Math.max(...ys)
        }
    }

    edge(x: number, y: number): number {
        return polygonDistance(x, y, this.outline)
    }

    place(x: number, y: number): Place {
        const edge = this.edge(x, y)
        if (edge > 0) return { kind: 'off' }
        const { cell, inside } = this.nearest(x, y)
        if (inside >= 0) return { kind: 'cell', cell, inside }
        return { kind: 'rim', cell, inside: -edge, out: -inside }
    }

    // The cell nearest a point, and how far inside it the point lies, negative outside.
    nearest(x: number, y: number): { cell: number; inside: number } {
        let best = 0
        let near = Infinity
        this.geometry.cells.forEach((c, i) => {
            const d = (c.x - x) ** 2 + (c.y - y) ** 2
            if (d < near) {
                near = d
                best = i
            }
        })
        return { cell: best, inside: this.insideOf(best, x, y) }
    }

    // How far inside a cell a point lies, negative outside, measured square to its sides.
    insideOf(cell: number, x: number, y: number): number {
        const c = this.geometry.cells[cell]
        const dx = x - c.x
        const dy = y - c.y
        return this.geometry.shape === CellShape.Square
            ? 0.5 - Math.max(Math.abs(dx), Math.abs(dy))
            : 0.5 - Math.max(...HEX_NORMALS.map((n) => Math.abs(dx * n.x + dy * n.y)))
    }

    spot(x: number, y: number): Spot {
        const out = this.edge(x, y)
        if (out > 0) return { kind: 'off' }
        const { cell: best, inside } = this.nearest(x, y)
        if (inside > 0) {
            return {
                kind: 'cell',
                cell: best,
                inside,
                height: this.stone(x, y, inside, best * 31 + 7)
            }
        }
        // The border: blocks a cell long round the outline.
        const rimInside = -out
        const around = Math.atan2(y, x) * 3 + Math.hypot(x, y) * 0.5
        const seed = 500 + Math.floor(around * 2)
        let height = this.stone(x, y, Math.min(rimInside, -inside + 0.02), seed)
        height -= 0.04 * smoothstep(0.08, 0, rimInside) ** 2
        // A groove round the border, a little in from its edge.
        const groove = 1 - Math.abs(rimInside - 0.1) / 0.012
        if (groove > 0) height -= 0.008 * groove
        return { kind: 'rim', seed, inside: rimInside, height }
    }

    // A worn flagstone: a bevel up from the joint, a gentle swell of its own, grain and pits.
    private stone(x: number, y: number, inside: number, seed: number): number {
        const joint = JOINT + (wobble(x * 3, y * 3) - 0.5) * 0.014
        if (inside < joint) return 0
        const bevel = smoothstep(joint, joint + BEVEL, inside)
        const pit = pits(x * 7 + seed, y * 7)
        const dent = (1 - smoothstep(0, 0.16, pit.near)) * 0.005
        return (
            DEPTH * bevel +
            (swell(x * 1.4 + seed, y * 1.4) - 0.5) * 0.01 * bevel +
            (grain(x * 18, y * 18) - 0.5) * 0.003 -
            dent * bevel
        )
    }
}

// A crown inlaid in the valley, seen from above: a circlet with eight points standing out round
// it, a pearl at each point and a red stone between, the same from either side of the board. Its
// height above the stone, and how much of it is gold (1) or stone set in it (0.3).
export function crownInlay(x: number, y: number): { height: number; gold: number } {
    const r = Math.hypot(x, y) / 0.42
    const angle = Math.atan2(y, x)
    const points = 8
    const phase = (angle / (2 * Math.PI)) * points + points
    const across = Math.abs(((phase + 0.5) % 1) - 0.5) * 2
    const band = r > 0.42 && r < 0.6 ? 1 : 0
    const point = r >= 0.6 && r < 0.6 + 0.32 * Math.max(0, 1 - across * 2.2) ? 1 : 0
    const pearl = across < 0.18 && Math.abs(r - 0.95) < 0.07 ? 1 : 0
    const gem = Math.abs((phase % 1) - 0.5) < 0.1 && Math.abs(r - 0.51) < 0.06 ? 1 : 0
    const gold = Math.max(band, point, pearl)
    return { height: gold * 0.012 - gem * 0.004, gold: gem ? 0.3 : gold }
}

export function lit(color: Rgb, nx: number, ny: number, occluded: number): Rgb {
    const length = Math.hypot(nx, ny, 1)
    // The plan's y runs away from the viewer; the light's y runs towards them.
    const facing = (nx * SUN.x - ny * SUN.y + SUN.z) / length
    const s = facing / SUN.z - 1 - occluded
    return s >= 0
        ? mix(color, WHITE, Math.min(0.45, s * 0.55))
        : mix(color, scale(color, 0.32), Math.min(1, -s * 1.1))
}

function heightAt(floor: Floor, x: number, y: number): number {
    const spot = floor.spot(x, y)
    if (spot.kind === 'off') return -0.05
    // The brass strip stands level with the stones' faces, a little proud of the joints.
    if (onOutline(floor.geometry, x, y)) return Math.max(spot.height, DEPTH * 0.8)
    if (spot.kind === 'cell' && spot.cell === floor.geometry.valley) {
        return spot.height + crownInlay(x, y).height
    }
    return spot.height
}

// Which cells are dark slate, as Logy Games' boards mark them: on the square boards a ring of
// eight round the valley, every cell two steps from it, the kings' first cells among them; on the
// hex board two stripes down the files either side of the valley's, B2–B4 and D2–D4. Either way
// a board turned half round shows the same.
export function isDark(geometry: Geometry, cell: number): boolean {
    const mid = (geometry.size - 1) / 2
    const dc = Math.abs(geometry.columnOf(cell) - mid)
    const dr = Math.abs(geometry.rowOf(cell) - mid)
    if (geometry.shape === CellShape.Hex) return dc === 1 && dr <= 1
    return dc + dr === 2
}

// The Labyrinth's boards outline the classic board's 5×5 in their middle with a strip of brass
// inlaid in the joints round it.
const CLASSIC_HALF = 2.5
function onOutline(geometry: Geometry, x: number, y: number): boolean {
    return outlineDistance(geometry, x, y) < 0.028
}

// How far a point lies from the line round the Labyrinth boards' middle 5×5; on other boards,
// always far.
export function outlineDistance(geometry: Geometry, x: number, y: number): number {
    if (geometry.shape !== CellShape.Square || geometry.size <= 5) return Infinity
    const out = Math.max(Math.abs(x), Math.abs(y))
    const along = Math.min(Math.abs(x), Math.abs(y))
    return Math.max(Math.abs(out - CLASSIC_HALF), along - CLASSIC_HALF)
}

function colorAt(floor: Floor, x: number, y: number, spot: Exclude<Spot, { kind: 'off' }>): Rgb {
    const joint = JOINT + (wobble(x * 3, y * 3) - 0.5) * 0.014
    if (onOutline(floor.geometry, x, y))
        return mix(STONE.goldDeep, STONE.gold, grain(x * 40, y * 40))
    if (spot.inside < joint) return STONE.joint
    if (spot.kind === 'rim') {
        const base = mix(STONE.rim, STONE.rimDeep, swell(x * 2 + 40, y * 2))
        return scale(base, 0.9 + grain(x * 30, y * 30) * 0.2 + (random(spot.seed, 3) - 0.5) * 0.08)
    }
    const dark = isDark(floor.geometry, spot.cell)
    const seed = spot.cell * 31 + 7
    const base = dark
        ? mix(STONE.dark, STONE.darkDeep, swell(x * 1.3 + seed, y * 1.3) * 0.7)
        : mix(STONE.pale, STONE.paleDeep, swell(x * 1.3 + seed, y * 1.3) * 0.7)
    let color = scale(base, 0.9 + grain(x * 30, y * 30) * 0.2 + (random(seed, 3) - 0.5) * 0.08)
    if (spot.cell === floor.geometry.valley) {
        const crown = crownInlay(x, y)
        if (crown.gold > 0) {
            color = mix(STONE.goldDeep, STONE.gold, grain(x * 40, y * 40))
            if (crown.gold < 0.9) color = linear('#8e1a20')
        }
    }
    return color
}

// The board's top, the border included, square to the screen, `pixels` to a cell: x to the right
// and y down the screen, from the top left of the board's outline, the plan turned round by
// `turn` degrees anticlockwise. The light stays where it is on screen.
export function drawBoardTop(geometry: Geometry, pixels: number, turn = 0): Raster {
    const floor = new Floor(geometry)
    const { left, right, bottom, top } = floor.bounds(turn)
    const width = Math.round((right - left) * pixels)
    const height = Math.round((top - bottom) * pixels)
    const e = 0.5 / pixels
    const plan = (x: number, y: number) => turnPoint({ x, y }, -turn)
    const heightOnScreen = (x: number, y: number) => {
        const p = plan(x, y)
        return heightAt(floor, p.x, p.y)
    }
    return rasterOf(width, height, 0, 0, (i, j) => {
        const p = plan(left + (i + 0.5) / pixels, top - (j + 0.5) / pixels)
        const spot = floor.spot(p.x, p.y)
        if (spot.kind === 'off') {
            // Anti-alias the outline's edge.
            return [STONE.rimDeep, 0]
        }
        const x = left + (i + 0.5) / pixels
        const y = top - (j + 0.5) / pixels
        const dx = (heightOnScreen(x + e, y) - heightOnScreen(x - e, y)) / (2 * e)
        const dy = (heightOnScreen(x, y + e) - heightOnScreen(x, y - e)) / (2 * e)
        const occluded = clamp((DEPTH - spot.height) / DEPTH) * 0.3
        const cover = clamp(-floor.edge(p.x, p.y) * pixels + 0.5)
        return [lit(colorAt(floor, p.x, p.y, spot), -dx, -dy, occluded), cover]
    })
}

// The board's shadow on the table, cast away from the sun, a picture of the plan with room round
// it.
export const SHADOW_ROOM = 1
export function drawBoardShadow(geometry: Geometry, pixels: number, turn = 0): Raster {
    const floor = new Floor(geometry)
    const { left, right, bottom, top } = floor.bounds(turn)
    const width = Math.round((right - left + 2 * SHADOW_ROOM) * pixels)
    const height = Math.round((top - bottom + 2 * SHADOW_ROOM) * pixels)
    const shift = { x: 0.2, y: -0.26 }
    return rasterOf(width, height, 0, 0, (i, j) => {
        const x = left - SHADOW_ROOM + (i + 0.5) / pixels - shift.x
        const y = top + SHADOW_ROOM - (j + 0.5) / pixels - shift.y
        const p = turnPoint({ x, y }, -turn)
        const outside = Math.max(0, floor.edge(p.x, p.y))
        return [linear('#0a0806'), 0.6 * (1 - smoothstep(0, 0.8, outside))]
    })
}
