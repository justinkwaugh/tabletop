// The Trident: the board as the riverlands where Robert met Rhaegar. Each cell is a patch of
// meadow; narrow dirt tracks run between them, and river stones line every bank. The river runs
// round the board, under a grassy bank rolling down from its edge. On the hex board its three forks
// meet in the valley; on the square board the castle board's dark cells lie as a ring of fords
// round it, corner to corner, with a stream out from each side. Each cell in the water is a shoal
// of gravel, and each fork opens out into the river. In the valley Robert's hammer and Rhaegar's
// sword lie crosswise in water clouded with blood, carried off downstream. Lit by the pieces'
// sun, in warm late-summer light. Only the /looks page runs this; rerun `pnpm run render-looks`
// after changing it.
import type { Point } from '@tabletop/common'
import { CellShape, type Geometry } from '@tabletop/kings-valley'
import {
    cellular,
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    random,
    scale,
    smoothstep,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import { Floor } from './boardLight.js'
import { tridentFords } from '../grounds.js'
import { smin } from './pieceLight.js'
import type { Ground, Water } from './surface.js'
import { paintSeenBoard } from './seenSurface.js'
import { weapons } from './weapons.js'

// Half the dirt track's width between meadows, and how far the stones reach up from the water.
const TRACK = 0.04
const BAND = 0.1
// The late-summer light's warmth.
const GRADE: Rgb = [1.06, 1.01, 0.9]

const COLOR = {
    grass: linear('#5d6d28'),
    grassLush: linear('#6d7e2c'),
    grassCool: linear('#56692d'),
    grassDry: linear('#a08f4a'),
    straw: linear('#b8a368'),
    soil: linear('#46331f'),
    flower: linear('#ddd6b0'),
    dirt: linear('#7d5a36'),
    dirtDeep: linear('#654628'),
    dirtLight: linear('#9a7650'),
    sand: linear('#8f7650'),
    sandWet: linear('#4a3b2a'),
    gravel: linear('#9c8460'),
    gravelDeep: linear('#6b5a44'),
    mud: linear('#2e251c'),
    ford: linear('#3a6250'),
    foam: linear('#eef2ea'),
    river: linear('#24433f'),
    riverBed: linear('#3a3023'),
    blood: linear('#4e0608'),
    moss: linear('#4b5e2a'),
    lichen: linear('#ada27a'),
    quartz: linear('#d9d4c8'),
    weed: linear('#4f5a26'),
    weedLight: linear('#6e6c33'),
    shoalSand: linear('#9c8458')
}
// River stones: grey granite, buff sandstone, blue slate, rusty ironstone, pale quartzite, dark
// basalt.
const STONES: Rgb[] = [
    '#8c8274',
    '#a48c66',
    '#6e6a64',
    '#86644a',
    '#aea08a',
    '#56504a',
    '#8c7a5c'
].map(linear)

const TURF = 0.014
const FORD_LEVEL = -0.05
const FORD_BED = -0.11
// Where the weapons lie in the valley, a little over the forks' water.
const WEAPONS_LIE = FORD_LEVEL + 0.002
// The rings round a point looked over for the weapons, for the foam round them.
const WEAPON_RIM = [0.008, 0.016, 0.026]
const RIVER_LEVEL = -0.09
const RIVER_BED = -0.2
const POOL_INSET = 0.09
const STREAM = 0.2
// How far out from the cells the river round the board begins.
const RIVER_EDGE = 0.15

const patches = fractal2(noise2(5), 4)
const tufts = fractal2(noise2(23), 3)
const lumps = fractal2(noise2(47), 4)
const wobble = fractal2(noise2(61), 3)
const ripples = fractal2(noise2(73), 4)
const clouds = fractal2(noise2(97), 5)
const mottle = fractal2(noise2(109), 4)
const rag = fractal2(noise2(127), 3)
const clumps = cellular(83)
const flowers = cellular(87)
const pebbles = cellular(97)
const grit = cellular(101)

type Surface = { height: number; color: Rgb; gloss?: number }

// A stone in one of the layers: where, how big, which way its long axis lies, what it is.
type Stone = {
    x: number
    y: number
    rx: number
    ry: number
    cos: number
    sin: number
    seed: number
    base: number
}

const LAYERS = [
    { spacing: 0.064, small: 0.022, large: 0.04, seed: 11 },
    { spacing: 0.032, small: 0.01, large: 0.019, seed: 29 },
    { spacing: 0.016, small: 0.004, large: 0.008, seed: 53 }
]

class Riverlands {
    readonly floor: Floor
    private readonly fords: number[]
    private readonly ways: Point[]
    private readonly meadows: number[]
    private readonly streams: [Vec, Vec][] = []
    private readonly stoneCache = new Map<string, Stone | null>()

    constructor(readonly geometry: Geometry) {
        this.floor = new Floor(geometry)
        const square = geometry.shape === CellShape.Square
        // The ways the water runs out to the river: the hex board's three forks from the valley,
        // or the square board's four streams out from the middle of each side.
        this.ways = (square ? [0, 90, 180, 270] : [0, 120, 240]).map((degrees) => {
            const r = (degrees * Math.PI) / 180
            return { x: Math.cos(r), y: Math.sin(r) }
        })
        const cells = geometry.cells.map((_, cell) => cell)
        this.fords = tridentFords(geometry)
        this.meadows = cells.filter(
            (cell) => cell !== geometry.valley && !this.fords.includes(cell)
        )
        const point = (cell: number) => ({ ...geometry.cells[cell], z: 0 })
        if (square) {
            // The square board's fords make a ring round the valley, corner to corner, with a
            // stream out to the river from each one at the middle of a side.
            for (const a of this.fords) {
                for (const b of this.fords) {
                    const pa = geometry.cells[a]
                    const pb = geometry.cells[b]
                    if (b > a && Math.hypot(pa.x - pb.x, pa.y - pb.y) < 1.5)
                        this.streams.push([point(a), point(b)])
                }
                const c = geometry.cells[a]
                const w = this.ways.find((way) => c.x * way.x + c.y * way.y > 1.5)
                if (w) this.streams.push([point(a), { x: w.x * 3.4, y: w.y * 3.4, z: 0 }])
            }
        } else {
            for (const w of this.ways)
                this.streams.push([
                    { x: 0, y: 0, z: 0 },
                    { x: w.x * 3.4, y: w.y * 3.4, z: 0 }
                ])
        }
    }

    // How far a point lies from the forks' water, negative in it.
    forkDistance(x: number, y: number): number {
        let d = POOL_INSET + 0.02 - this.floor.insideOf(this.geometry.valley, x, y)
        for (const cell of this.fords)
            d = smin(d, POOL_INSET - this.floor.insideOf(cell, x, y), 0.08)
        for (const [a, b] of this.streams)
            d = smin(d, Riverlands.segmentDistance(x, y, a, b) - STREAM, 0.1)
        // Past its last cell each fork opens into the river: all water there but the meadows'
        // banks, so the islands' stones end where the islands do.
        for (const way of this.ways) {
            const along = x * way.x + y * way.y
            if (along < 1.6) continue
            const across = Math.abs(x * way.y - y * way.x)
            if (across > 1.6) continue
            const mouth = Math.max(2.2 - along, this.meadowInside(x, y) + RIVER_EDGE)
            d = smin(d, mouth, 0.12)
        }
        return d + (wobble(x * 4, y * 4) - 0.5) * 0.04
    }

    // How far inside the nearest meadow cell a point lies, negative outside them all.
    private meadowInside(x: number, y: number): number {
        let best = -Infinity
        for (const cell of this.meadows) {
            const c = this.geometry.cells[cell]
            if (Math.abs(c.x - x) > 1.4 || Math.abs(c.y - y) > 1.4) continue
            best = Math.max(best, this.floor.insideOf(cell, x, y))
        }
        return best === -Infinity ? -1 : best
    }

    riverDistance(x: number, y: number, cellInside: number): number {
        return RIVER_EDGE + cellInside + (wobble(x * 5 + 3, y * 5) - 0.5) * 0.04
    }

    // How far a point lies from any water, negative in it, and which water is nearer.
    wet(x: number, y: number) {
        const inside = this.floor.nearest(x, y).inside
        const fork = this.forkDistance(x, y)
        const river = this.riverDistance(x, y, inside)
        // The forks' water and the river's run together, rounding off the land between.
        // How much the water here is the forks' rather than the river's: eased across where they
        // meet up the forks, and out of each mouth a plume of it drifting into the river.
        const plume = this.plume(x, y)
        const forkness =
            smoothstep(-0.08, 0.08, river - fork) * (1 - plume.reach) + plume.share * plume.reach
        return { d: smin(fork, river, 0.22), fork: fork < river, forkness, inside }
    }

    // Where the bank meets the water: a little under the forks' level or the river's.
    private footAt(x: number, y: number, forkness: number): number {
        const toRiver = 1 - (1 - this.mouth(x, y)) * forkness
        return FORD_LEVEL + (RIVER_LEVEL - FORD_LEVEL) * toRiver - 0.004
    }

    // The forks' water carried out into the river: widening as it goes, fading, its edges broken
    // by the current. `reach` is how far into a mouth the point lies, where the plume takes over.
    private plume(x: number, y: number): { share: number; reach: number } {
        let share = 0
        let reach = 0
        for (const way of this.ways) {
            const along = x * way.x + y * way.y
            const side = x * way.y - y * way.x
            if (along < 1.8 || Math.abs(side) > 1.8) continue
            const out = Math.max(0, along - 2.2)
            const width = 0.34 + out * 0.6
            const torn = (clouds(along * 1.6 + 13, side * 5) - 0.5) * (0.12 + out * 0.5)
            const strength = 1 - 0.45 * smoothstep(2.4, 3.6, along)
            share = Math.max(
                share,
                smoothstep(width, width * 0.25, Math.abs(side) + torn) * strength
            )
            reach = Math.max(
                reach,
                smoothstep(2.05, 2.45, along) * smoothstep(1.8, 1.4, Math.abs(side))
            )
        }
        return { share, reach }
    }

    // How far into a fork's mouth a point lies: 0 up the fork, 1 where it meets the river.
    mouth(x: number, y: number): number {
        let m = 0
        for (const way of this.ways) m = Math.max(m, smoothstep(2.45, 3.3, x * way.x + y * way.y))
        return m
    }

    // How far a point has come past the last cell of a fork or stream, near its line: where its
    // shoal spills out over the mouth, sloping away into the river.
    private spill(x: number, y: number): number {
        let s = 0
        for (const way of this.ways) {
            const along = x * way.x + y * way.y
            const across = Math.abs(x * way.y - y * way.x)
            s = Math.max(s, smoothstep(2.1, 2.55, along) * smoothstep(0.65, 0.3, across))
        }
        return s
    }

    ground(x: number, y: number): Ground {
        const place = this.floor.place(x, y)
        if (place.kind === 'off') return { height: 0, color: COLOR.mud }
        const wet = this.wet(x, y)
        const band = BAND
        let surface: Surface & { water?: Water }
        if (wet.d < 0) {
            // Out through a fork's mouth, and where its water meets the river's, its bed and
            // water become the river's.
            const toRiver = 1 - (1 - this.mouth(x, y)) * wet.forkness
            if (toRiver >= 1) {
                surface = this.riverBed(x, y, wet.d)
                surface.water = RIVER_WATER
            } else {
                surface = this.forkBed(x, y, wet.d)
                const water = this.fordWater(x, y)
                if (toRiver > 0) {
                    const river = this.riverBed(x, y, wet.d)
                    surface = {
                        height: surface.height + (river.height - surface.height) * toRiver,
                        color: mix(surface.color, river.color, toRiver)
                    }
                }
                surface.water = Riverlands.mixWater(water, RIVER_WATER, 1 - wet.forkness)
            }
        } else {
            // The bank: dirt sloping down to the water's edge under the stones.
            const fall = smoothstep(band, 0, wet.d)
            const ground = this.dirt(x, y)
            surface = {
                height: this.footAt(x, y, wet.forkness) * fall,
                color: mix(ground.color, COLOR.sandWet, fall * fall * 0.7)
            }
            if (place.kind === 'cell') {
                const meadow = this.meadow(x, y, place.inside, wet.d)
                if (meadow) surface = meadow
            }
        }
        // The board's edge: a grassy lip.
        // The board's edge: a grassy hill rolling down into the river, wet earth at the
        // waterline and the slope running on under the water.
        if (place.kind === 'rim') {
            const crest = 0.11 + (wobble(x * 5, y * 5 + 7) - 0.5) * 0.04
            const run = 0.2 + (wobble(x * 3 + 5, y * 3) - 0.5) * 0.05
            const t = clamp((place.inside - crest) / run)
            // Rounded over the top and easing out at the foot.
            const fall = (1 - Math.cos(t * Math.PI)) / 2
            const hill =
                TURF + (RIVER_BED - TURF) * fall + (lumps(x * 7, y * 7) - 0.5) * 0.006 * (1 - t)
            if (hill > surface.height) {
                const level = surface.water?.level ?? RIVER_LEVEL
                const above = hill - level
                const grassy = smoothstep(0.004, 0.022, above)
                const earth = mix(
                    COLOR.sandWet,
                    this.dirt(x, y).color,
                    smoothstep(-0.004, 0.01, above)
                )
                surface = {
                    height: hill,
                    color: mix(earth, this.grass(x, y), grassy),
                    water: above < 0 ? (surface.water ?? RIVER_WATER) : undefined
                }
            }
        }
        const stone = this.stoneAt(x, y)
        if (stone && stone.height > surface.height) {
            surface = {
                ...stone,
                water:
                    surface.water ??
                    Riverlands.mixWater(this.fordWater(x, y), RIVER_WATER, 1 - wet.forkness)
            }
        }
        // The weapons lying flat on the valley's bar, out of the water, their ends over the
        // stones round it: wet, and a little dulled with the river's silt.
        const weapon = Math.hypot(x, y) < 0.75 ? weapons(x, y) : undefined
        if (weapon && WEAPONS_LIE + weapon.height > surface.height) {
            return {
                height: WEAPONS_LIE + weapon.height,
                color: mix(scale(weapon.color, 0.94), COLOR.gravelDeep, 0.04),
                gloss: weapon.gloss * 0.9,
                water: surface.water
            }
        }
        // Pale foam in the shallows round them, the water thinning over it so it shows.
        const water = surface.water
        if (!weapon && water && surface.height < water.level && Math.hypot(x, y) < 0.78) {
            const rim = this.weaponRim(x, y) * 0.85
            if (rim > 0) {
                return {
                    ...surface,
                    color: mix(surface.color, COLOR.foam, rim),
                    water: { ...water, density: water.density * (1 - rim) }
                }
            }
        }
        return surface
    }

    // How much of a thin ring round a point the weapons cover, for a pale rim of foam round them
    // where the water laps at their sides: 0 well away from them, more the closer.
    private weaponRim(x: number, y: number): number {
        // Each ring nearer in counting for more, so the foam fades outward.
        let rim = 0
        WEAPON_RIM.forEach((reach, ring) => {
            let hits = 0
            for (let k = 0; k < 12; k++) {
                const a = (k / 12) * 2 * Math.PI + reach * 40
                if (weapons(x + Math.cos(a) * reach, y + Math.sin(a) * reach)) hits++
            }
            const weight = 1 - ring / WEAPON_RIM.length
            rim = Math.max(rim, smoothstep(0, 0.35, hits / 12) * weight)
        })
        return rim
    }

    // Turf over the cells, ending raggedly at the track and short of the stones.
    private meadow(x: number, y: number, inside: number, wet: number): Surface | undefined {
        const ragged = (rag(x * 22, y * 22) - 0.5) * 0.016 + (wobble(x * 6, y * 6) - 0.5) * 0.01
        const edge = TRACK + ragged
        const keep = Math.min(inside - edge, wet - BAND - 0.008 + ragged)
        if (keep < 0) return undefined
        const rise = smoothstep(0, 0.012, keep)
        const grass = this.grass(x, y)
        const clump = clumps(x * 34, y * 34)
        const bump = (1 - smoothstep(0, 0.45, clump.near)) * 0.004
        const height = TURF * rise + bump * rise + (lumps(x * 5, y * 5) - 0.5) * 0.006
        // Bare soil showing at the turf's cut edge.
        return { height, color: mix(COLOR.soil, grass, smoothstep(0, 0.01, keep)) }
    }

    // Meadow grass: greens and dry straw in drifts, clumps darker between, a few flowers.
    private grass(x: number, y: number): Rgb {
        let grass = mix(COLOR.grass, COLOR.grassLush, patches(x * 1.4, y * 1.4))
        grass = mix(
            grass,
            COLOR.grassCool,
            smoothstep(0.45, 0.75, patches(x * 3 + 11, y * 3)) * 0.6
        )
        grass = mix(
            grass,
            COLOR.grassDry,
            smoothstep(0.55, 0.85, patches(x * 2.2 - 7, y * 2.2)) * 0.55
        )
        const tuft = tufts(x * 140, y * 60)
        grass = scale(grass, 0.78 + tuft * 0.44)
        const fine = tufts(x * 260 + 5, y * 260)
        if (fine > 0.72) grass = mix(grass, COLOR.straw, (fine - 0.72) * 1.6)
        const clump = clumps(x * 34, y * 34)
        grass = scale(grass, 0.82 + 0.18 * (1 - smoothstep(0.1, 0.6, clump.near)))
        const flower = flowers(x * 14, y * 14)
        if (flower.near < 0.06 && flower.id < 0.05) grass = mix(grass, COLOR.flower, 0.85)
        return grass
    }

    // The track between meadows: trodden earth, ruts and small stones.
    private dirt(x: number, y: number): Surface {
        let color = mix(COLOR.dirt, COLOR.dirtDeep, lumps(x * 3 + 20, y * 3))
        color = mix(color, COLOR.dirtLight, smoothstep(0.55, 0.8, mottle(x * 12, y * 12)) * 0.5)
        const speck = grit(x * 70, y * 70)
        if (speck.near < 0.2 && speck.id < 0.5) color = mix(color, COLOR.gravel, 0.5)
        return { height: (mottle(x * 30, y * 30) - 0.5) * 0.003, color }
    }

    // The forks' bed: fine gravel, shallowing to a bar in the valley where the weapons lie.
    private forkBed(x: number, y: number, wet: number): Surface & { water?: Water } {
        const r = Math.hypot(x, y)
        // The bar reaches out under the weapons' ends, so they lie their whole length out of
        // the water.
        const shallow = smoothstep(0.62, 0.42, r)
        const slope = smoothstep(0, -0.12, wet)
        // Each cell in the forks a shoal of gravel under shallow water, deeper channels between,
        // so the cells show through the water as the tracks show them on land.
        const near = this.floor.nearest(x, y)
        // Past the last cell the shoal spills out in a fan, thinning as it sinks into the river.
        const spill = this.spill(x, y)
        const shoal =
            smoothstep(0.03 - 0.4 * spill, 0.08, near.inside) *
            (1 - this.mouth(x, y)) ** (1 + spill)
        const shoalTop =
            FORD_LEVEL - 0.008 + (lumps(x * 9, y * 9) - 0.5) * 0.004 + this.sandRipple(x, y)
        const foot = FORD_LEVEL - 0.004
        const deep =
            foot + (FORD_BED - foot) * slope + (RIVER_BED - FORD_BED) * this.mouth(x, y) * slope
        const floor = deep + (Math.max(deep, shoalTop) - deep) * Math.max(shoal, shallow) * slope
        const bed = this.gravel(x, y)
        const color = mix(COLOR.sandWet, bed.color, slope)
        const top = Math.max(shoal, shallow) * slope
        if (top <= 0) return { height: floor + bed.height, color }
        const face = this.shoalFace(x, y)
        return {
            height: floor + bed.height + face.height * top,
            color: mix(color, face.color, top)
        }
    }

    // Sand ripples across the water's flow down whichever fork a point lies in.
    private sandRipple(x: number, y: number): number {
        let way = this.ways[0]
        for (const w of this.ways) if (x * w.x + y * w.y > x * way.x + y * way.y) way = w
        const along = x * way.x + y * way.y
        return Math.sin(along * 70 + wobble(x * 6, y * 6) * 9) * 0.0012
    }

    // A shoal's face: sand and gravel in drifts, weed streaming in patches.
    private shoalFace(x: number, y: number): Surface {
        const bed = this.gravel(x, y)
        const drift = smoothstep(0.35, 0.65, mottle(x * 5 + 40, y * 5))
        let color = mix(
            bed.color,
            mix(COLOR.shoalSand, COLOR.sand, mottle(x * 20, y * 20)),
            drift * 0.7
        )
        const weed = smoothstep(0.6, 0.74, patches(x * 4.5 + 3, y * 4.5))
        let height = 0
        if (weed > 0) {
            const strand = tufts(x * 90, y * 90)
            color = mix(
                color,
                mix(COLOR.weed, COLOR.weedLight, strand),
                weed * (0.5 + strand * 0.5)
            )
            height = weed * strand * 0.003
        }
        return { height, color }
    }

    private riverBed(x: number, y: number, wet: number): Surface {
        const slope = smoothstep(0, -0.16, wet)
        const bed = this.gravel(x, y)
        return {
            height: RIVER_LEVEL - 0.004 + (RIVER_BED - RIVER_LEVEL + 0.004) * slope + bed.height,
            color: mix(mix(COLOR.sandWet, bed.color, 0.5), COLOR.riverBed, slope)
        }
    }

    private gravel(x: number, y: number): Surface {
        const pebble = pebbles(x * 60, y * 60)
        const dome = Math.sqrt(clamp(1 - (pebble.near / 0.5) ** 2))
        const kind = STONES[Math.floor(pebble.id * STONES.length) % STONES.length]
        const color = mix(COLOR.gravelDeep, mix(kind, COLOR.gravel, 0.5), smoothstep(0, 0.4, dome))
        return { height: dome * 0.003, color }
    }

    // The tallest stone over a point, if any: each stone whole, laid where its middle lies on the
    // bank, from a little under the water up to the band's top; and a ring of them under the
    // water round each cell in the forks.
    private stoneAt(x: number, y: number): Surface | undefined {
        let best: Surface | undefined
        for (let layer = 0; layer < LAYERS.length; layer++) {
            const { spacing } = LAYERS[layer]
            const gx = Math.floor(x / spacing)
            const gy = Math.floor(y / spacing)
            for (let j = -1; j <= 1; j++) {
                for (let i = -1; i <= 1; i++) {
                    const stone = this.stone(layer, gx + i, gy + j)
                    if (!stone) continue
                    const dx = x - stone.x
                    const dy = y - stone.y
                    const u = (dx * stone.cos + dy * stone.sin) / stone.rx
                    const v = (-dx * stone.sin + dy * stone.cos) / stone.ry
                    // Each stone its own lumpy outline.
                    const around = Math.atan2(v, u)
                    const lumpy =
                        1 +
                        (mottle(Math.cos(around) * 1.5 + stone.seed * 40, Math.sin(around) * 1.5) -
                            0.5) *
                            0.35
                    const d = Math.hypot(u, v) * lumpy
                    if (d >= 1) continue
                    // Rounded, flatter on top than a ball, bedded well into the bank.
                    const lift = Math.min(stone.rx, stone.ry) * 0.7
                    const height = stone.base + lift * Math.pow(1 - d ** 2.4, 0.45) - lift * 0.38
                    if (best && height <= best.height) continue
                    best = this.stoneFace(x, y, stone, d, u, v, height)
                }
            }
        }
        return best
    }

    private stone(layer: number, gx: number, gy: number): Stone | null {
        const key = `${layer}:${gx}:${gy}`
        const known = this.stoneCache.get(key)
        if (known !== undefined) return known
        const { spacing, small, large, seed } = LAYERS[layer]
        const x = (gx + 0.15 + random(seed, gx, gy) * 0.7) * spacing
        const y = (gy + 0.15 + random(seed + 1, gx, gy) * 0.7) * spacing
        const wet = this.wet(x, y)
        const band = BAND
        const onBank = wet.d > -0.03 && wet.d < band - (layer === 0 ? 0.012 : 0)
        const near = this.floor.nearest(x, y)
        const onShoal =
            wet.fork &&
            wet.d < -0.07 &&
            near.inside > 0.09 &&
            this.mouth(x, y) < 0.3 &&
            Math.hypot(x, y) > 0.5
        const ringed = onShoal && random(seed + 9, gx, gy) > [0.86, 0.75, 0.6][layer]
        const skip = random(seed + 2, gx, gy) < [0.2, 0.05, 0.35][layer]
        let stone: Stone | null = null
        if ((onBank || ringed) && !skip && Math.hypot(x, y) > 0.36) {
            const size = small + (large - small) * random(seed + 3, gx, gy)
            const long = 1 + random(seed + 4, gx, gy) * 0.6
            const angle = random(seed + 5, gx, gy) * Math.PI
            const fall = smoothstep(band, 0, wet.d)
            const foot = this.footAt(x, y, wet.forkness)
            const base = ringed ? FORD_LEVEL - 0.006 : wet.d < 0 ? foot - 0.012 : foot * fall
            stone = {
                x,
                y,
                rx: size * Math.sqrt(long),
                ry: size / Math.sqrt(long),
                cos: Math.cos(angle),
                sin: Math.sin(angle),
                seed: random(seed + 6, gx, gy),
                base
            }
        }
        this.stoneCache.set(key, stone)
        return stone
    }

    // A stone's face: its own colour, mottled, sometimes a quartz vein; lichen on the dry tops,
    // dark and shining where the water wets it.
    private stoneFace(
        x: number,
        y: number,
        stone: Stone,
        d: number,
        u: number,
        v: number,
        height: number
    ): Surface {
        const kind = STONES[Math.floor(stone.seed * 997) % STONES.length]
        let color = scale(kind, 0.85 + ((stone.seed * 7919) % 1) * 0.22)
        const m = mottle(x * 70 + stone.seed * 50, y * 70)
        color = mix(
            scale(color, 0.85 + m * 0.25),
            COLOR.sand,
            smoothstep(0.6, 0.9, mottle(x * 30, y * 30 + stone.seed)) * 0.25
        )
        const speck = grit(x * 220 + stone.seed * 30, y * 220)
        if (speck.near < 0.1 && speck.id < 0.4)
            color = mix(color, speck.id < 0.2 ? COLOR.quartz : scale(kind, 0.55), 0.3)
        if ((stone.seed * 31) % 1 < 0.08) {
            const vein = Math.abs(u * 0.8 + v * 0.6 + (mottle(u * 3, v * 3) - 0.5) * 0.6)
            color = mix(color, COLOR.quartz, smoothstep(0.16, 0.05, vein) * 0.35)
        }
        const top = smoothstep(0.75, 0.2, d)
        const dry = height > -0.004
        if (dry && (stone.seed * 53) % 1 < 0.4) {
            const lichen = mottle(x * 160, y * 160 + stone.seed * 9)
            if (lichen > 0.62) color = mix(color, COLOR.lichen, 0.55 * top)
            color = mix(color, COLOR.moss, smoothstep(0.55, 0.95, d) * 0.3)
        }
        const wetness = smoothstep(0.004, -0.008, height)
        color = mix(color, scale(color, 0.55), wetness * 0.8)
        // Dirt clinging round its foot.
        color = mix(color, COLOR.dirtDeep, smoothstep(0.7, 1, d) * 0.45)
        return { height, color, gloss: 0.02 + 0.16 * wetness }
    }

    // The forks' water, clouded with blood round the valley and carried off down the east fork.
    private fordWater(x: number, y: number): Water {
        const m = this.mouth(x, y)
        const r = Math.hypot(x, y)
        if (m > 0) {
            return {
                level: FORD_LEVEL + (RIVER_LEVEL - FORD_LEVEL) * m,
                tint: mix(COLOR.ford, COLOR.river, m),
                density: 50 + (RIVER_WATER.density - 50) * m
            }
        }
        if (r > 2.6) return FORD_WATER
        const a = Math.atan2(y, x)
        const curl = clouds(Math.cos(a + r * 4) * 1.4 + 7, Math.sin(a + r * 4) * 1.4 + r * 2.5)
        const core = smoothstep(0.42, 0.1, r) * (0.55 + 0.45 * curl)
        const swirl = smoothstep(0.45, 0.7, curl) * smoothstep(0.75, 0.3, r)
        const down = Math.max(0, x)
        const width = 0.12 + down * 0.08
        const streak = clouds(x * 1.8, y * 9 + 30)
        const plume =
            smoothstep(width, width * 0.3, Math.abs(y + Math.sin(x * 3) * 0.05)) *
            smoothstep(2.4, 0.3, down) *
            smoothstep(0.35, 0.65, streak) *
            smoothstep(0.1, 0.35, x)
        const blood = clamp(Math.max(core, swirl * 0.8, plume * 0.75))
        return {
            level: FORD_LEVEL,
            tint: mix(COLOR.ford, COLOR.blood, blood),
            density: 50 + 450 * blood
        }
    }

    private static segmentDistance(x: number, y: number, a: Vec, b: Vec): number {
        const ex = b.x - a.x
        const ey = b.y - a.y
        const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey))
        return Math.hypot(x - a.x - ex * t, y - a.y - ey * t)
    }

    private static mixWater(a: Water, b: Water, t: number): Water {
        if (t <= 0) return a
        return {
            level: a.level + (b.level - a.level) * t,
            tint: mix(a.tint, b.tint, t),
            density: a.density + (b.density - a.density) * t
        }
    }
}

const FORD_WATER: Water = { level: FORD_LEVEL, tint: COLOR.ford, density: 50 }
const RIVER_WATER: Water = { level: RIVER_LEVEL, tint: COLOR.river, density: 24 }

function rippleHeight(x: number, y: number): number {
    const sideways = Math.abs(x) > Math.abs(y)
    const along = sideways ? y : x
    const across = sideways ? Math.abs(x) : Math.abs(y)
    return ripples(along * 6, across * 14) * 0.0028 + ripples(x * 26, y * 26) * 0.002
}

export function drawTridentTop(
    geometry: Geometry,
    pixels: number,
    turn: number,
    seen: boolean
): Raster {
    const land = new Riverlands(geometry)
    return paintSeenBoard(
        geometry,
        pixels,
        { ground: (x, y) => land.ground(x, y), ripple: rippleHeight },
        { turn, seen, grade: GRADE }
    )
}
