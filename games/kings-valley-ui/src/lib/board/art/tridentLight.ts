// The Trident: the board as the riverlands where Robert met Rhaegar. Each cell is a patch of
// meadow, trodden dirt tracks run between them, the river runs round the border, and shallow
// fords lie where the castle board's dark cells lie, joined into streams. The valley is the Ruby
// Ford, a gravel shallow with rubies strewn round it. Lit by the pieces' sun, the same turned half
// round. Only the /looks page runs this; rerun `pnpm run render-looks` after changing it.
import type { Geometry } from '@tabletop/kings-valley'
import {
    cellular,
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    scale,
    smoothstep,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import { Floor, isDark, outlineDistance } from './boardLight.js'
import { smin } from './pieceLight.js'
import { paintBoard, type Ground, type Water } from './surface.js'

const COLOR = {
    grass: linear('#4c6428'),
    grassLush: linear('#647d31'),
    grassDry: linear('#7b7a45'),
    flower: linear('#e9e2b8'),
    dirt: linear('#7a5b3b'),
    dirtDeep: linear('#5d442d'),
    grit: linear('#958671'),
    mud: linear('#3f3123'),
    gravel: linear('#a08a64'),
    gravelDeep: linear('#76674f'),
    gravelGap: linear('#3a3128'),
    riverBed: linear('#3a3226'),
    ford: linear('#2b6c74'),
    river: linear('#173a46'),
    sky: linear('#c9d8e6'),
    cobble: linear('#8d897f'),
    cobbleDeep: linear('#69655d'),
    ruby: linear('#9c0f1e'),
    rubyDeep: linear('#4a0610')
}

// Heights in cell widths, the tracks at 0.
const TURF = 0.026
const FORD_LEVEL = -0.008
const FORD_BED = -0.024
const RIVER_LEVEL = -0.016
const RIVER_BED = -0.06
const FORD: Water = { level: FORD_LEVEL, tint: COLOR.ford, density: 95 }
const RIVER: Water = { level: RIVER_LEVEL, tint: COLOR.river, density: 60 }
// Half a track's width, inside each cell's edge.
const TRACK = 0.05
// How far a ford's pool stands in from its cell's edges, and a stream's half width.
const POOL_INSET = 0.09
const STREAM = 0.2

const patches = fractal2(noise2(5), 4)
const blades = fractal2(noise2(23), 3)
const lumps = fractal2(noise2(47), 4)
const wobble = fractal2(noise2(61), 3)
const ripples = fractal2(noise2(73), 4)
const flowers = cellular(83)
const stones = cellular(97)
const grit = cellular(101)
const cobbles = cellular(113)

// The distance from a point to a segment.
function segmentDistance(x: number, y: number, a: Vec, b: Vec): number {
    const ex = b.x - a.x
    const ey = b.y - a.y
    const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey))
    return Math.hypot(x - a.x - ex * t, y - a.y - ey * t)
}

class Riverlands {
    readonly floor: Floor
    private readonly fords: number[]
    private readonly streams: [Vec, Vec][] = []

    constructor(readonly geometry: Geometry) {
        this.floor = new Floor(geometry)
        this.fords = geometry.cells.map((_, cell) => cell).filter((cell) => isDark(geometry, cell))
        // Fords next to each other, straight or corner to corner, joined by a stream.
        const point = (cell: number): Vec => ({ ...geometry.cells[cell], z: 0 })
        for (const a of this.fords) {
            for (const b of this.fords) {
                if (b <= a) continue
                const pa = geometry.cells[a]
                const pb = geometry.cells[b]
                if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < 1.5) {
                    this.streams.push([point(a), point(b)])
                }
            }
        }
    }

    // How far outside the fords and their streams a point lies, negative in the water.
    fordDistance(x: number, y: number): number {
        // smin of Infinity is NaN.
        let d = 1e3
        for (const cell of this.fords) {
            d = smin(d, POOL_INSET - this.floor.insideOf(cell, x, y), 0.08)
        }
        for (const [a, b] of this.streams) {
            d = smin(d, segmentDistance(x, y, a, b) - STREAM, 0.1)
        }
        return d + (wobble(x * 4, y * 4) - 0.5) * 0.05
    }

    valleyDistance(x: number, y: number): number {
        const inside = this.floor.insideOf(this.geometry.valley, x, y)
        return POOL_INSET + 0.02 - inside + (wobble(x * 4 + 9, y * 4) - 0.5) * 0.04
    }

    // The ground, before any water over it: its height and colour.
    ground(x: number, y: number): Ground {
        const place = this.floor.place(x, y)
        if (place.kind === 'off') return { height: 0, color: COLOR.mud }
        if (place.kind === 'rim') return this.river(x, y, place.inside, place.out)
        const lane = outlineDistance(this.geometry, x, y)
        if (lane < 0.07) return this.cobbles(x, y, lane)
        const meadow = this.meadow(x, y, place.inside)
        const valley = place.cell === this.geometry.valley
        const wet = valley ? this.valleyDistance(x, y) : this.fordDistance(x, y)
        if (wet > 0.05) return meadow
        const bed = valley ? this.rubyBed(x, y) : this.gravel(x, y)
        const under = smoothstep(0.05, -0.06, wet)
        const bank = smoothstep(0.05, 0, wet) * (1 - under)
        return {
            height: meadow.height + (bed.height - meadow.height) * under,
            color: mix(mix(meadow.color, COLOR.mud, bank * 0.8), bed.color, under),
            water: FORD
        }
    }

    // Turf, a little proud of the tracks, its edges trodden; dirt tracks between.
    private meadow(x: number, y: number, inside: number): { height: number; color: Rgb } {
        const edge = TRACK + (wobble(x * 6, y * 6) - 0.5) * 0.03
        const turf = smoothstep(edge, edge + 0.05, inside)
        const lump = (lumps(x * 5, y * 5) - 0.5) * 0.008
        const blade = blades(x * 70, y * 70)
        const height = TURF * turf + lump * turf + (blade - 0.5) * 0.003 * turf
        const speck = grit(x * 30, y * 30)
        let dirt = mix(COLOR.dirt, COLOR.dirtDeep, lumps(x * 3 + 20, y * 3))
        if (speck.near < 0.12) dirt = mix(dirt, COLOR.grit, 0.6)
        let grass = mix(COLOR.grass, COLOR.grassLush, patches(x * 1.6, y * 1.6))
        grass = mix(grass, COLOR.grassDry, smoothstep(edge + 0.12, edge, inside) * 0.6)
        grass = scale(grass, 0.8 + blade * 0.4)
        const flower = flowers(x * 9, y * 9)
        if (flower.near < 0.03 && flower.id < 0.12) grass = COLOR.flower
        return { height, color: mix(dirt, grass, turf) }
    }

    // A ford's bed: pebbles, wet and dark between.
    private gravel(x: number, y: number): { height: number; color: Rgb } {
        const pebble = stones(x * 30, y * 30)
        const rise = smoothstep(0, 0.12, pebble.edge)
        const color = mix(
            mix(COLOR.gravelGap, COLOR.gravelDeep, 0.5),
            mix(COLOR.gravelDeep, COLOR.gravel, pebble.id),
            smoothstep(0, 0.08, pebble.edge)
        )
        return { height: FORD_BED + rise * 0.006, color }
    }

    // The Ruby Ford: gravel, and rubies strewn round where the king will stand, the same from
    // either side of the board.
    private rubyBed(x: number, y: number): { height: number; color: Rgb } {
        const bed = this.gravel(x, y)
        const c = this.geometry.cells[this.geometry.valley]
        const dx = x - c.x
        const dy = y - c.y
        const r = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx)
        const rings = [
            { radius: 0.3, count: 8, phase: Math.PI / 8, size: 0.045 },
            { radius: 0.2, count: 4, phase: 0, size: 0.028 }
        ]
        for (const ring of rings) {
            const step = (2 * Math.PI) / ring.count
            const k = Math.round((angle - ring.phase) / step)
            const at = ring.phase + k * step
            const ox = dx - ring.radius * Math.cos(at)
            const oy = dy - ring.radius * Math.sin(at)
            const d = Math.hypot(ox, oy) / ring.size
            if (d < 1 && Math.abs(r - ring.radius) < ring.size) {
                const facet = Math.floor(((Math.atan2(oy, ox) + Math.PI) / (2 * Math.PI)) * 6)
                const shade = 0.55 + 0.45 * (((facet * 5 + k) % 6) / 5)
                return {
                    height: FORD_LEVEL + 0.006 + Math.sqrt(1 - d * d) * 0.01,
                    color: mix(COLOR.rubyDeep, COLOR.ruby, shade * (1.2 - d * 0.4))
                }
            }
        }
        return bed
    }

    // The river round the board: a muddy bank down from the tracks, deep water, and a grassy lip
    // at the board's edge.
    private river(x: number, y: number, inside: number, out: number) {
        const bank = TRACK + (wobble(x * 5 + 3, y * 5) - 0.5) * 0.04
        const lip = 0.06 + (wobble(x * 5, y * 5 + 7) - 0.5) * 0.03
        const shore = Math.min(
            1,
            smoothstep(bank + 0.12, bank, out) + smoothstep(lip + 0.1, lip, inside)
        )
        const rock = stones(x * 9, y * 9)
        const bed = mix(COLOR.riverBed, COLOR.gravelDeep, smoothstep(0.05, 0.2, rock.edge) * 0.5)
        const height = RIVER_BED + (0.004 - RIVER_BED) * shore ** 1.5
        const grassy = smoothstep(lip, lip * 0.4, inside)
        const color = mix(mix(bed, COLOR.mud, shore), COLOR.grass, grassy)
        return { height: height + grassy * TURF * 0.6, color, water: RIVER }
    }

    private cobbles(x: number, y: number, lane: number) {
        const stone = cobbles(x * 26, y * 26)
        const round = smoothstep(0, 0.14, stone.edge)
        const fade = smoothstep(0.07, 0.04, lane)
        return {
            height: (0.004 + round * 0.012) * fade,
            color: mix(COLOR.gravelGap, mix(COLOR.cobbleDeep, COLOR.cobble, stone.id), round)
        }
    }
}

// The water's face: streaks drawn out along the river's flow down each side, and a fine chop.
function rippleHeight(x: number, y: number): number {
    const sideways = Math.abs(x) > Math.abs(y)
    const along = sideways ? y : x
    const across = sideways ? Math.abs(x) : Math.abs(y)
    return ripples(along * 3, across * 18) * 0.008 + ripples(x * 18, y * 18) * 0.005
}

export function drawTridentTop(geometry: Geometry, pixels: number, turn: number): Raster {
    const land = new Riverlands(geometry)
    return paintBoard(
        geometry,
        pixels,
        { ground: (x, y) => land.ground(x, y), ripple: rippleHeight },
        turn
    )
}
