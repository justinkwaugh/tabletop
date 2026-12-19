// The throne room of the Red Keep: a floor of cut marble slabs, cream, and red where the castle
// board's dark cells lie, light enough that a black helm stands out on it, the slabs meeting in
// their bevels with no joint between, inside a border of black marble with a gold-filled groove round it. The valley's slab is inlaid
// with the Seven's gold star on black marble.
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
import { starInlay, Floor, isDark, outlineDistance } from './boardLight.js'
import type { Ground } from './surface.js'
import { paintSeenBoard } from './seenSurface.js'

const COLOR = {
    marble: linear('#e4dac8'),
    marbleDeep: linear('#cfc3ad'),
    vein: linear('#8f877b'),
    rosso: linear('#b4503f'),
    rossoDeep: linear('#97402f'),
    rossoVein: linear('#e8c6aa'),
    black: linear('#1c1a1b'),
    blackDeep: linear('#0e0d0e'),
    gold: linear('#d0a03a'),
    goldDeep: linear('#8e6620'),
    rose: linear('#a8242a'),
    amber: linear('#d8823a')
}

const veinWarp = fractal2(noise2(7), 5)
const cloud = fractal2(noise2(19), 4)
const flecks = cellular(31)
const wear = fractal2(noise2(43), 3)

// The slabs' faces, as the castle floor's.
const SLAB = 0.03
// The wall round the floor: how high it stands, how far out from the cells its foot lies, and how
// far its inner face runs out as it rises.
const WALL = 0.12
const WALL_FOOT = 0.035
const WALL_FACE = 0.035

// Cut marble: each slab's polished face very nearly flat, bevelled softly down at its edges to
// meet its neighbours' bevels with no joint between, so the cells read by the shading alone.
const BEVEL = 0.05

// The floor is laid as the castle's, slabs bevelled up from their edges, inside a border of
// black marble with a groove round it, here filled with gold.
class ThroneRoom {
    readonly floor: Floor

    constructor(readonly geometry: Geometry) {
        this.floor = new Floor(geometry)
    }

    private slab(x: number, y: number, inside: number, seed: number): number {
        const rise = smoothstep(0, BEVEL, inside)
        return SLAB * rise + (cloud(x * 1.3 + seed, y * 1.3) - 0.5) * 0.004 * rise
    }

    ground(x: number, y: number): Ground {
        const place = this.floor.place(x, y)
        if (place.kind === 'off') return { height: 0, color: COLOR.black }
        const valley = this.geometry.cells[this.geometry.valley]
        if (place.kind === 'cell' && place.cell === this.geometry.valley) {
            const mark = ThroneRoom.roundel(x - valley.x, y - valley.y)
            if (mark && place.inside > 0.02) return mark
        }
        if (outlineDistance(this.geometry, x, y) < 0.028) {
            return { height: SLAB * 0.8, color: ThroneRoom.gold(x, y), gloss: 0.5 }
        }
        if (place.kind === 'rim') {
            // A wall of black marble round the floor for the pieces to strike: its inner face
            // rises steeply a little out from the gold line round the cells, its top rounded
            // over and running out to the board's edge.
            const rise = smoothstep(WALL_FOOT, WALL_FOOT + WALL_FACE, place.out)
            const floor = Math.min(this.slab(x, y, place.out, 900), SLAB)
            const height =
                (floor + (WALL - floor) * rise) * smoothstep(0, 0.03, place.inside) +
                (cloud(x * 1.3 + 900, y * 1.3) - 0.5) * 0.004 * rise
            const groove = Math.abs(place.inside - 0.12)
            if (groove < 0.016) {
                return {
                    height: height - 0.006 * (1 - groove / 0.016),
                    color: ThroneRoom.gold(x, y),
                    gloss: 0.5
                }
            }
            const warp = veinWarp(x * 2, y * 2)
            const vein = 1 - smoothstep(0, 0.04, Math.abs(Math.sin((x + y) * 4 + warp * 12)))
            const base = mix(COLOR.black, COLOR.blackDeep, cloud(x * 2, y * 2))
            return { height, color: mix(base, COLOR.goldDeep, vein * 0.5), gloss: 0.5 }
        }
        const seed = place.cell * 7.3
        const color = isDark(this.geometry, place.cell)
            ? ThroneRoom.rosso(x, y, seed)
            : ThroneRoom.marble(x, y, seed)
        return { height: this.slab(x, y, place.inside, seed), color, gloss: 0.3 }
    }

    // Marble cut from a different part of the block for each slab: veins wandering across it.
    private static marble(x: number, y: number, seed: number): Rgb {
        const warp = veinWarp(x * 1.4 + seed, y * 1.4 - seed)
        const line = Math.abs(Math.sin((x * 0.8 + y * 0.45) * 5 + warp * 11 + seed))
        const vein = 1 - smoothstep(0, 0.05, line)
        const fine = 1 - smoothstep(0, 0.025, Math.abs(Math.sin((x - y) * 9 + warp * 17)))
        const base = mix(COLOR.marble, COLOR.marbleDeep, cloud(x * 2 + seed, y * 2))
        return mix(base, COLOR.vein, Math.min(0.85, vein * 0.8 + fine * 0.25))
    }

    // Red marble, light enough that a black helm stands out on it, veined in cream.
    private static rosso(x: number, y: number, seed: number): Rgb {
        const warp = veinWarp(x * 1.6 - seed, y * 1.6 + seed)
        const line = Math.abs(Math.sin((x * 0.4 - y * 0.9) * 5 + warp * 10 + seed))
        const vein = 1 - smoothstep(0, 0.045, line)
        const base = mix(COLOR.rosso, COLOR.rossoDeep, cloud(x * 2.2 + seed, y * 2.2))
        const fleck = flecks(x * 40, y * 40)
        const speckled =
            fleck.near < 0.12 && fleck.id < 0.35 ? mix(base, COLOR.rossoDeep, 0.6) : base
        return mix(speckled, COLOR.rossoVein, vein * 0.7)
    }

    private static gold(x: number, y: number): Rgb {
        return mix(COLOR.goldDeep, COLOR.gold, 0.35 + 0.65 * wear(x * 30, y * 30))
    }

    // The valley's mark, inlaid flush so a soldier may slide across it: a roundel of black marble
    // ringed in gold, the Seven's star of gold lines on it, its points amber and a red rose in its
    // middle.
    private static roundel(dx: number, dy: number): Ground | undefined {
        const r = Math.hypot(dx, dy)
        if (r > 0.44) return undefined
        const face = SLAB + (cloud(dx * 1.3, dy * 1.3) - 0.5) * 0.002
        if (r > 0.415) return { height: face + 0.001, color: ThroneRoom.gold(dx, dy), gloss: 0.5 }
        const star = starInlay(dx, dy)
        if (star === 'gold')
            return { height: face + 0.002, color: ThroneRoom.gold(dx * 2, dy * 2), gloss: 0.5 }
        if (star === 'rose') return { height: face + 0.001, color: COLOR.rose, gloss: 0.7 }
        if (star === 'amber') return { height: face + 0.001, color: COLOR.amber, gloss: 0.7 }
        const base = mix(COLOR.black, COLOR.blackDeep, cloud(dx * 3, dy * 3))
        return { height: face, color: base, gloss: 0.5 }
    }
}

export function drawThroneTop(
    geometry: Geometry,
    pixels: number,
    turn: number,
    seen: boolean
): Raster {
    const room = new ThroneRoom(geometry)
    return paintSeenBoard(geometry, pixels, { ground: (x, y) => room.ground(x, y) }, { turn, seen })
}
