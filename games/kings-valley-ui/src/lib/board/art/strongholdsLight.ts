// Storm's End against Dragonstone: each side's half of the board is its own seat. The Stag's half
// is rain-wet grey granite, puddled, its slate-blue cells where the castle board's dark ones lie;
// the Dragon's is polished black basalt, its marked cells cracked through to embers, its joints
// glowing faintly. They meet at a ragged seam across the middle row, under the valley's gold
// crown. Not the same turned half round, so drawn from each end. Only the /looks page runs this.
import { Color } from '@tabletop/common'
import type { Geometry } from '@tabletop/kings-valley'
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
    type Rgb
} from './noise.js'
import { crownInlay, Floor, isDark, outlineDistance } from './boardLight.js'
import { paintBoard, type Ground, type Water } from './surface.js'

const COLOR = {
    granite: linear('#5d656d'),
    graniteDeep: linear('#484f57'),
    slate: linear('#36414c'),
    slateDeep: linear('#29323b'),
    speckDark: linear('#30353a'),
    speckLight: linear('#b9bdc0'),
    wetJoint: linear('#1e2226'),
    puddle: linear('#4e5a66'),
    basalt: linear('#3d3738'),
    basaltDeep: linear('#2a2526'),
    ember: linear('#e0612a'),
    emberDeep: linear('#7c1a0e'),
    glow: linear('#4a140b'),
    gold: linear('#d0a03a'),
    goldDeep: linear('#9c7224'),
    ruby: linear('#8e1a20')
}

const swell = fractal2(noise2(3), 4)
const seamNoise = fractal2(noise2(11), 5)
const puddles = fractal2(noise2(23), 4)
const specks = cellular(41)
const fine = cellular(43)
const cracks = cellular(59)
const scales = cellular(67)

const SLAB = 0.03
const JOINT = 0.024
const PUDDLE: Water = { level: SLAB + 0.002, tint: COLOR.puddle, density: 260 }

// Which seat a point of the plan belongs to: the Stag's near half or the Dragon's far half, by a
// ragged line across the middle. Negative on the Stag's side.
function seam(x: number, y: number): number {
    return y + (seamNoise(x * 1.8, 3.1) - 0.5) * 0.5 + (seamNoise(x * 9, 7.7) - 0.5) * 0.06
}

function granite(x: number, y: number, slate: boolean, seed: number): Rgb {
    let base = slate
        ? mix(COLOR.slate, COLOR.slateDeep, swell(x * 1.5 + seed, y * 1.5))
        : mix(COLOR.granite, COLOR.graniteDeep, swell(x * 1.5 + seed, y * 1.5))
    const speck = specks(x * 70, y * 70)
    if (speck.near < 0.2)
        base = mix(base, speck.id < 0.5 ? COLOR.speckDark : COLOR.speckLight, 0.55)
    const grit = fine(x * 160, y * 160)
    return scale(base, 0.9 + grit.id * 0.18)
}

class Strongholds {
    readonly floor: Floor

    constructor(readonly geometry: Geometry) {
        this.floor = new Floor(geometry)
    }

    // The two seats meet at the seam: the Stag's on the near side of it, the Dragon's beyond.
    ground(x: number, y: number): Ground {
        const place = this.floor.place(x, y)
        if (place.kind === 'off') return { height: 0, color: COLOR.basaltDeep }
        const across = seam(x, y)
        const side = across < 0 ? Color.White : Color.Black
        if (outlineDistance(this.geometry, x, y) < 0.028) {
            return {
                height: SLAB,
                color: mix(COLOR.goldDeep, COLOR.gold, swell(x * 30, y * 30)),
                gloss: 0.4
            }
        }
        // The seam: a crack between the two, embers showing in it on the Dragon's side.
        if (Math.abs(across) < 0.022) {
            const glow = smoothstep(0.022, 0, Math.abs(across - 0.006))
            return { height: 0, color: mix(COLOR.wetJoint, COLOR.emberDeep, glow * 0.8) }
        }
        if (place.kind === 'rim') return this.rim(x, y, side, place.inside)
        if (place.cell === this.geometry.valley) {
            const c = this.geometry.cells[place.cell]
            const crown = crownInlay(x - c.x, y - c.y)
            if (crown.gold > 0) {
                const color =
                    crown.gold < 0.9
                        ? COLOR.ruby
                        : mix(COLOR.goldDeep, COLOR.gold, swell(x * 40, y * 40))
                return { height: SLAB + crown.height, color, gloss: 0.5 }
            }
        }
        const seed = place.cell * 13.1
        const marked = isDark(this.geometry, place.cell)
        return side === Color.White
            ? this.stormsEnd(x, y, place.inside, marked, seed)
            : this.dragonstone(x, y, place.inside, marked, seed)
    }

    // Granite flags, rain-wet, rainwater standing in the hollows.
    private stormsEnd(x: number, y: number, inside: number, slate: boolean, seed: number): Ground {
        if (inside < JOINT) return { height: 0, color: COLOR.wetJoint, gloss: 0.6 }
        const bevel = smoothstep(JOINT, JOINT + 0.06, inside)
        const hollow = smoothstep(0.55, 0.75, puddles(x * 2.2 + seed, y * 2.2)) * bevel
        const height = SLAB * bevel - hollow * 0.006 + (swell(x * 20, y * 20) - 0.5) * 0.002
        return {
            height,
            color: scale(granite(x, y, slate, seed), 0.82),
            gloss: 0.35,
            water: hollow > 0.05 ? PUDDLE : undefined
        }
    }

    // Black basalt, polished; the marked cells cracked through to embers; the joints aglow.
    private dragonstone(
        x: number,
        y: number,
        inside: number,
        cracked: boolean,
        seed: number
    ): Ground {
        if (inside < JOINT) {
            const glow = smoothstep(0, JOINT, inside)
            return { height: 0, color: mix(COLOR.glow, COLOR.basaltDeep, glow * 0.7) }
        }
        const bevel = smoothstep(JOINT, JOINT + 0.05, inside)
        const base = mix(COLOR.basalt, COLOR.basaltDeep, swell(x * 1.2 + seed, y * 1.2))
        if (cracked) {
            const crack = cracks(x * 5 + seed, y * 5)
            if (crack.edge < 0.05 && inside > JOINT + 0.02) {
                const heat = 1 - crack.edge / 0.05
                return { height: SLAB * 0.4, color: mix(COLOR.emberDeep, COLOR.ember, heat ** 2) }
            }
            const glass = mix(base, linear('#2a1414'), 0.5)
            return { height: SLAB * bevel, color: glass, gloss: 0.9 }
        }
        return { height: SLAB * bevel, color: base, gloss: 0.5 }
    }

    // Each seat's border: wet grey blocks on the Stag's side, black stone carved in scales on the
    // Dragon's.
    private rim(x: number, y: number, side: Color, inside: number): Ground {
        const lip = smoothstep(0, 0.05, inside)
        if (side === Color.White) {
            // Blocks laid along the border, each a cell long, wet joints between.
            const along = Math.abs(x) > Math.abs(y) ? y : x
            const block = Math.floor(along + 0.5)
            const joint = Math.min(Math.abs(along + 0.5 - Math.round(along + 0.5)), inside, 0.2)
            if (joint < JOINT / 2) return { height: 0, color: COLOR.wetJoint, gloss: 0.6 }
            const bevel = smoothstep(JOINT / 2, JOINT / 2 + 0.05, joint)
            const stone = scale(granite(x, y, false, block), 0.75 + random(block, 5) * 0.2)
            return { height: SLAB * lip * bevel, color: stone, gloss: 0.4 }
        }
        const plate = scales(x * 9, y * 9)
        const dome = clamp(plate.edge / 0.3)
        return {
            height: SLAB * lip * (0.6 + 0.4 * Math.sqrt(dome)),
            color: mix(COLOR.basaltDeep, COLOR.basalt, dome),
            gloss: 0.35
        }
    }
}

export function drawStrongholdsTop(geometry: Geometry, pixels: number, turned: boolean): Raster {
    const land = new Strongholds(geometry)
    return paintBoard(geometry, pixels, { ground: (x, y) => land.ground(x, y) }, turned)
}
