// The throne room of the Red Keep: a floor of cut marble slabs, cream, and red where the castle
// board's dark cells lie, light enough that a black helm stands out on it, jointed in dark grout,
// inside a border of black marble with a gold-filled groove round it. The valley's slab is inlaid
// with a gold crown on black marble. The same turned half round.
// Only the /looks page runs this.
import type { Geometry } from '@tabletop/kings-valley'
import {
    cellular,
    fractal2,
    linear,
    mix,
    noise2,
    smoothstep,
    type Raster,
    type Rgb
} from './noise.js'
import { crownInlay, Floor, isDark, outlineDistance } from './boardLight.js'
import { paintBoard, type Ground } from './surface.js'
import type { JointStyle } from '../looks.js'

const COLOR = {
    marble: linear('#e4dac8'),
    marbleDeep: linear('#cfc3ad'),
    vein: linear('#8f877b'),
    rosso: linear('#b4503f'),
    rossoDeep: linear('#97402f'),
    rossoVein: linear('#e8c6aa'),
    grout: linear('#2b2522'),
    mortar: linear('#a99d8b'),
    black: linear('#1c1a1b'),
    blackDeep: linear('#0e0d0e'),
    gold: linear('#d0a03a'),
    goldDeep: linear('#8e6620'),
    ruby: linear('#8e1a20')
}

const veinWarp = fractal2(noise2(7), 5)
const cloud = fractal2(noise2(19), 4)
const flecks = cellular(31)
const wear = fractal2(noise2(43), 3)

// The slabs' faces, as the castle floor's.
const SLAB = 0.03

// Marble cut from a different part of the block for each slab: veins wandering across it.
function marble(x: number, y: number, seed: number): Rgb {
    const warp = veinWarp(x * 1.4 + seed, y * 1.4 - seed)
    const line = Math.abs(Math.sin((x * 0.8 + y * 0.45) * 5 + warp * 11 + seed))
    const vein = 1 - smoothstep(0, 0.05, line)
    const fine = 1 - smoothstep(0, 0.025, Math.abs(Math.sin((x - y) * 9 + warp * 17)))
    const base = mix(COLOR.marble, COLOR.marbleDeep, cloud(x * 2 + seed, y * 2))
    return mix(base, COLOR.vein, Math.min(0.85, vein * 0.8 + fine * 0.25))
}

// Red marble, light enough that a black helm stands out on it, veined in cream.
function rosso(x: number, y: number, seed: number): Rgb {
    const warp = veinWarp(x * 1.6 - seed, y * 1.6 + seed)
    const line = Math.abs(Math.sin((x * 0.4 - y * 0.9) * 5 + warp * 10 + seed))
    const vein = 1 - smoothstep(0, 0.045, line)
    const base = mix(COLOR.rosso, COLOR.rossoDeep, cloud(x * 2.2 + seed, y * 2.2))
    const fleck = flecks(x * 40, y * 40)
    const speckled = fleck.near < 0.12 && fleck.id < 0.35 ? mix(base, COLOR.rossoDeep, 0.6) : base
    return mix(speckled, COLOR.rossoVein, vein * 0.7)
}

function gold(x: number, y: number): Rgb {
    return mix(COLOR.goldDeep, COLOR.gold, 0.35 + 0.65 * wear(x * 30, y * 30))
}

// The valley's mark, inlaid flush so a soldier may slide across it: a roundel of black marble
// ringed in gold, a gold crown set with rubies on it, the same from either end of the board.
function roundel(dx: number, dy: number): Ground | undefined {
    const r = Math.hypot(dx, dy)
    if (r > 0.44) return undefined
    const face = SLAB + (cloud(dx * 1.3, dy * 1.3) - 0.5) * 0.002
    if (r > 0.415) return { height: face + 0.001, color: gold(dx, dy), gloss: 0.5 }
    const crown = crownInlay(dx, dy)
    if (crown.gold > 0.9) return { height: face + 0.002, color: gold(dx * 2, dy * 2), gloss: 0.5 }
    if (crown.gold > 0) return { height: face + 0.001, color: COLOR.ruby, gloss: 0.7 }
    const base = mix(COLOR.black, COLOR.blackDeep, cloud(dx * 3, dy * 3))
    return { height: face, color: base, gloss: 0.5 }
}

// Cut marble, crisply jointed: each slab bevelled up from its joint, its polished face very
// nearly flat. The joints are still being chosen between (board/lookTrials.svelte.ts): dark
// grout, a gold strip, pale mortar, a tight hairline, or none, the slabs meeting in their bevels.
type Jointing = {
    width: number
    bevel: number
    height: number
    gloss: number
    color: (x: number, y: number) => Rgb
}

const JOINTINGS: Record<JointStyle, Jointing> = {
    grout: { width: 0.018, bevel: 0.06, height: 0, gloss: 0, color: () => COLOR.grout },
    gold: { width: 0.014, bevel: 0.06, height: SLAB * 0.45, gloss: 0.5, color: gold },
    mortar: { width: 0.012, bevel: 0.06, height: 0, gloss: 0, color: () => COLOR.mortar },
    tight: { width: 0.005, bevel: 0.035, height: 0, gloss: 0, color: () => COLOR.grout },
    soft: { width: 0, bevel: 0.05, height: 0, gloss: 0, color: () => COLOR.grout }
}

// The floor is laid as the castle's: slabs bevelled up from sunken joints, inside a border of
// black marble with a groove round it, here filled with gold.
class ThroneRoom {
    readonly floor: Floor

    constructor(
        readonly geometry: Geometry,
        private readonly joints: Jointing
    ) {
        this.floor = new Floor(geometry)
    }

    private slab(x: number, y: number, inside: number, seed: number): number {
        const { width, bevel } = this.joints
        if (inside < width) return 0
        const rise = smoothstep(width, width + bevel, inside)
        return SLAB * rise + (cloud(x * 1.3 + seed, y * 1.3) - 0.5) * 0.004 * rise
    }

    private joint(x: number, y: number, height: number): Ground {
        const { color, gloss } = this.joints
        return { height: Math.max(height, this.joints.height), color: color(x, y), gloss }
    }

    ground(x: number, y: number): Ground {
        const place = this.floor.place(x, y)
        if (place.kind === 'off') return { height: 0, color: COLOR.black }
        const valley = this.geometry.cells[this.geometry.valley]
        if (place.kind === 'cell' && place.cell === this.geometry.valley) {
            const mark = roundel(x - valley.x, y - valley.y)
            if (mark && place.inside > this.joints.width + 0.02) return mark
        }
        if (outlineDistance(this.geometry, x, y) < 0.028) {
            return { height: SLAB * 0.8, color: gold(x, y), gloss: 0.5 }
        }
        if (place.kind === 'rim') {
            const height = Math.min(
                this.slab(x, y, place.out, 900),
                SLAB * smoothstep(0, 0.05, place.inside)
            )
            if (place.out < this.joints.width) return this.joint(x, y, height)
            const groove = Math.abs(place.inside - 0.12)
            if (groove < 0.016) {
                return {
                    height: height - 0.006 * (1 - groove / 0.016),
                    color: gold(x, y),
                    gloss: 0.5
                }
            }
            const warp = veinWarp(x * 2, y * 2)
            const vein = 1 - smoothstep(0, 0.04, Math.abs(Math.sin((x + y) * 4 + warp * 12)))
            const base = mix(COLOR.black, COLOR.blackDeep, cloud(x * 2, y * 2))
            return { height, color: mix(base, COLOR.goldDeep, vein * 0.5), gloss: 0.5 }
        }
        if (place.inside < this.joints.width) return this.joint(x, y, 0)
        const seed = place.cell * 7.3
        const color = isDark(this.geometry, place.cell) ? rosso(x, y, seed) : marble(x, y, seed)
        return { height: this.slab(x, y, place.inside, seed), color, gloss: 0.3 }
    }
}

export function drawThroneTop(geometry: Geometry, pixels: number, joints: JointStyle): Raster {
    const room = new ThroneRoom(geometry, JOINTINGS[joints])
    return paintBoard(geometry, pixels, { ground: (x, y) => room.ground(x, y) })
}
