// The Painted Table on Dragonstone: a map carved in wood and painted. The land stands proud of the
// sea that runs round the border, its coast cut in a bevel; the cells are ruled in ink across the
// land; mountains stand where the castle board's dark cells lie; King's Landing, walled, sits in
// the valley. Paint is worn through to the wood on the high places, and a compass rose sits at
// two corners. The same turned half round. Only the /looks page runs this.
import type { Geometry } from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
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
    type Rgb
} from './noise.js'
import { Floor, isDark, outlineDistance } from './boardLight.js'
import { paintBoard, type Ground } from './surface.js'
import { boardOutline } from '../view.js'

const COLOR = {
    wood: linear('#6e4a2c'),
    woodDeep: linear('#4a2f1b'),
    sea: linear('#3d6a70'),
    seaDeep: linear('#2c5157'),
    foam: linear('#b9c7b8'),
    land: linear('#a3a66e'),
    landDry: linear('#c4ad73'),
    ink: linear('#3a2a1c'),
    rock: linear('#8b7a64'),
    rockDeep: linear('#5f5244'),
    snow: linear('#e8e2d2'),
    wall: linear('#c2b69c'),
    roof: linear('#9a3d2b'),
    roofDeep: linear('#6e2a1f'),
    paving: linear('#b3a58a'),
    forest: linear('#4b5e2c'),
    gold: linear('#c99a3c'),
    goldDeep: linear('#7d5a1e')
}

const grain = fractal2(noise2(3), 3)
const regions = fractal2(noise2(17), 4)
const coastline = fractal2(noise2(29), 4)
const ridges = fractal2(noise2(37), 5)
const scuffs = fractal2(noise2(53), 4)
const waves = cellular(61)
const houses = cellular(71)
const trees = cellular(89)
const peaks = noise2(97)

const LAND = 0.022
const SEA = 0.004
const LINE = 0.024

// Bare wood, its grain running across the board.
function wood(x: number, y: number): Rgb {
    const g = grain(x * 1.5, y * 28)
    const ring = Math.abs(Math.sin(y * 40 + grain(x * 0.6, y * 3) * 18))
    return scale(mix(COLOR.wood, COLOR.woodDeep, g), 0.85 + 0.25 * ring)
}

// Paint, thinned where hands have worn it on the high places.
function painted(paint: Rgb, x: number, y: number, height: number): Rgb {
    const worn = clamp(smoothstep(0.7, 0.85, scuffs(x * 6, y * 6)) * 0.5 + (height - LAND) * 12)
    return mix(mix(paint, wood(x, y), 0.1), wood(x, y), worn * 0.6)
}

// An eight-pointed compass rose, `size` across its long points, the points split light and dark
// as a chart draws them. Its height and colour, if the point lies on it.
function rose(dx: number, dy: number, size: number): Ground | undefined {
    const r = Math.hypot(dx, dy) / size
    if (r > 1) return undefined
    const angle = Math.atan2(dy, dx)
    const sector = (angle / (Math.PI / 4) + 8) % 1
    const major = Math.round(angle / (Math.PI / 4) + 8) % 2 === 0
    const reach = major ? 1 : 0.62
    const along = Math.abs(sector - 0.5) * 2
    // Each point a narrow kite: wide at the hub, sharp at its tip.
    const edge = reach * (1 - (1 - along) * 0.88)
    if (r > edge && r > 0.14) {
        return Math.abs(r - 0.42) < 0.03 ? { height: SEA + 0.004, color: COLOR.ink } : undefined
    }
    const side = sector < 0.5 ? 0 : 1
    const color = side === 0 ? COLOR.gold : COLOR.goldDeep
    return { height: SEA + 0.006 * (1 - r), color: r < 0.1 ? COLOR.ink : color, gloss: 0.2 }
}

// King's Landing on its hill, walled, red roofs crowding inside, a square open at its heart where
// the king will stand.
function city(dx: number, dy: number): { height: number; color: Rgb } | undefined {
    const r = Math.hypot(dx, dy)
    const angle = Math.atan2(dy, dx)
    const towers = 8
    const k = Math.round((angle / (2 * Math.PI)) * towers)
    const tower = Math.hypot(
        dx - 0.38 * Math.cos((k * 2 * Math.PI) / towers),
        dy - 0.38 * Math.sin((k * 2 * Math.PI) / towers)
    )
    if (tower < 0.045) return { height: LAND + 0.02, color: COLOR.wall }
    if (Math.abs(r - 0.38) < 0.024) return { height: LAND + 0.014, color: COLOR.wall }
    if (r > 0.405) return undefined
    if (r < 0.13) return { height: LAND + 0.004, color: COLOR.paving }
    const house = houses(dx * 26, dy * 26)
    if (house.edge < 0.12) return { height: LAND + 0.003, color: COLOR.ink }
    const roof = mix(COLOR.roofDeep, COLOR.roof, house.id)
    return { height: LAND + 0.008 + smoothstep(0.12, 0.4, house.edge) * 0.004, color: roof }
}

class PaintedTable {
    readonly floor: Floor
    private readonly roses: Point[]

    constructor(readonly geometry: Geometry) {
        this.floor = new Floor(geometry)
        // Roses in the sea at the near left corner and the far right, set in from the corner.
        const corners = boardOutline(geometry)
        this.roses = [corners[0], corners[2]].map((corner) => {
            const toward = Math.hypot(corner.x, corner.y)
            const inset = 0.42
            return { x: corner.x * (1 - inset / toward), y: corner.y * (1 - inset / toward) }
        })
    }

    ground(x: number, y: number): Ground {
        const place = this.floor.place(x, y)
        if (place.kind === 'off') return { height: 0, color: COLOR.woodDeep }
        // The land reaches a little past the cells, its coast wandering.
        const coast =
            (place.kind === 'cell' ? place.inside : -place.out) +
            0.1 +
            (coastline(x * 2.2, y * 2.2) - 0.5) * 0.1
        if (place.kind === 'rim' && place.inside < 0.06) {
            // The table's bare edge, raised as a frame round the sea.
            return { height: LAND * 0.8, color: wood(x, y), gloss: 0.15 }
        }
        if (coast < 0) return this.sea(x, y, -coast)
        const rise = smoothstep(0, 0.05, coast)
        const lane = outlineDistance(this.geometry, x, y)
        if (place.kind === 'cell') {
            if (place.cell === this.geometry.valley) {
                const c = this.geometry.cells[place.cell]
                const town = city(x - c.x, y - c.y)
                if (town)
                    return { height: town.height, color: painted(town.color, x, y, town.height) }
            }
            if (isDark(this.geometry, place.cell)) {
                const mountain = this.mountain(x, y, place.inside)
                if (mountain) return mountain
            }
        }
        const landPaint = mix(
            COLOR.land,
            COLOR.landDry,
            smoothstep(0.35, 0.7, regions(x * 0.9, y * 0.9))
        )
        const height = SEA + (LAND - SEA) * rise
        let color = painted(landPaint, x, y, height)
        // Woods painted as clusters of little trees.
        const tree = trees(x * 16, y * 16)
        if (regions(x * 1.3 + 40, y * 1.3) > 0.58 && tree.near < 0.2 && rise > 0.9) {
            color = mix(color, COLOR.forest, 0.85 * smoothstep(0.2, 0.12, tree.near))
        }
        // The coast inked, and the cells ruled across the land; a heavier line round the
        // Labyrinths' middle.
        if (coast < 0.012) color = mix(color, COLOR.ink, 0.8)
        else if (place.kind === 'cell' && place.inside < LINE / 2)
            color = mix(color, COLOR.ink, 0.75)
        else if (lane < 0.014) color = mix(color, COLOR.ink, 0.85)
        return { height, color }
    }

    private sea(x: number, y: number, out: number): Ground {
        for (const centre of this.roses) {
            const mark = rose(x - centre.x, y - centre.y, 0.2)
            if (mark) return { ...mark, color: painted(mark.color, x, y, mark.height) }
        }
        let paint = mix(COLOR.sea, COLOR.seaDeep, smoothstep(0.02, 0.2, out))
        // Waves drawn as little arcs, as a chart's sea.
        const wave = waves(x * 7, y * 7)
        const arc = Math.abs(wave.near - 0.16)
        if (arc < 0.025 && wave.id < 0.6 && out > 0.06) paint = mix(paint, COLOR.foam, 0.7)
        // The coast's foam line, painted just off the shore.
        if (Math.abs(out - 0.035) < 0.008) paint = mix(paint, COLOR.foam, 0.6)
        return { height: SEA, color: painted(paint, x, y, SEA), gloss: 0.15 }
    }

    // Mountains carved in the land: sharp ridges, lit on their sunward faces, snow on the
    // highest; low enough to stand a piece among.
    private mountain(x: number, y: number, inside: number): Ground | undefined {
        const edge = smoothstep(0.03, 0.16, inside)
        if (edge <= 0) return undefined
        const height = range(x * 3.2, y * 3.2) * edge
        // The foothills painted as the land round them, the rock rising out of them.
        if (height < 0.3) return undefined
        const rise = smoothstep(0.3, 0.4, height)
        const rock = mix(COLOR.rockDeep, COLOR.rock, ridges(x * 8, y * 8))
        const paint = mix(rock, COLOR.snow, smoothstep(0.7, 0.8, height))
        return { height: LAND + (height - 0.3) * 0.1 * rise, color: painted(paint, x, y, LAND) }
    }
}

// Ridged noise: sharp crests where a noise crosses its middle, finer ridges on the larger.
function range(x: number, y: number): number {
    let sum = 0
    let weight = 0.6
    let f = 1
    for (let octave = 0; octave < 4; octave++) {
        const n = 1 - Math.abs(peaks(x * f + octave * 13.7, y * f) * 2 - 1)
        sum += n * n * weight
        weight *= 0.45
        f *= 2.1
    }
    return clamp(sum * 0.95)
}

export function drawTableTop(geometry: Geometry, pixels: number, turn: number): Raster {
    const table = new PaintedTable(geometry)
    return paintBoard(geometry, pixels, { ground: (x, y) => table.ground(x, y) }, turn)
}
