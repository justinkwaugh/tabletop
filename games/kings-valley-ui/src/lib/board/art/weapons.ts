// Robert's warhammer and Rhaegar's longsword where they fell in the Trident's valley, crosswise,
// as heights over the bed and the colours of what lies uppermost. Each lies on its side, so the
// hammer shows its head in profile: a square-faced hammer one way, a beak curving back the other,
// and a long spike out past the haft's end, all of blackened iron on a long black haft gripped in
// rings at its foot. The sword is long and slender, its blade ridged down the middle and bright at
// the edges, the guard gilt, the pommel a gold wheel set with a ruby.
import { fractal2, linear, mix, smoothstep, noise2, type Rgb } from './noise.js'
import type { WeaponKind } from '../looks.js'

const COLOR = {
    steel: linear('#e2ded0'),
    steelDeep: linear('#7d7f80'),
    iron: linear('#26272b'),
    ironWorn: linear('#6d6f75'),
    gold: linear('#d6a845'),
    goldDeep: linear('#7a5a1e'),
    ruby: linear('#9a1820'),
    blood: linear('#8a1015'),
    bloodDeep: linear('#4a0609'),
    rubyLight: linear('#e0505a'),
    leather: linear('#2c2019'),
    leatherDeep: linear('#130d09')
}

const grain = fractal2(noise2(103), 3)
// Rhaegar's blood: clotted in blotches over the hammer's head, run in streaks down the blade.
const clot = fractal2(noise2(211), 4)
const streak = fractal2(noise2(223), 3)

// A point in a frame laid along a line from `a` in direction `d` (a unit vector): how far along,
// and how far across.
function frame(x: number, y: number, a: [number, number], d: [number, number]) {
    const u = (x - a[0]) * d[0] + (y - a[1]) * d[1]
    const v = (x - a[0]) * -d[1] + (y - a[1]) * d[0]
    return { u, v }
}

function unit(x: number, y: number): [number, number] {
    const l = Math.hypot(x, y)
    return [x / l, y / l]
}

// A round bar's height at `across` from its middle, `radius` thick; negative outside.
function bar(across: number, radius: number): number {
    return across < radius ? Math.sqrt(radius * radius - across * across) : -1
}

// The nearest point to (x, y) on a quadratic curve from p0 through p1's pull to p2: how far along
// it (0 to 1) and how far off it.
function nearestOnCurve(
    x: number,
    y: number,
    p0: [number, number],
    p1: [number, number],
    p2: [number, number]
) {
    const off = (t: number) => {
        const s = 1 - t
        const cx = s * s * p0[0] + 2 * s * t * p1[0] + t * t * p2[0]
        const cy = s * s * p0[1] + 2 * s * t * p1[1] + t * t * p2[1]
        return Math.hypot(x - cx, y - cy)
    }
    // Roughly along it, then closer in round the nearest.
    let best = { t: 0, d: Infinity }
    for (let i = 0; i <= 24; i++) {
        const d = off(i / 24)
        if (d < best.d) best = { t: i / 24, d }
    }
    for (let step = 1 / 48; step > 1e-4; step /= 2) {
        for (const t of [best.t - step, best.t + step]) {
            const c = Math.min(1, Math.max(0, t))
            const d = off(c)
            if (d < best.d) best = { t: c, d }
        }
    }
    return best
}

export type Weapon = { height: number; color: Rgb; gloss: number }

// How the hammer lies: from the foot of its haft, along it, the head's middle `HEAD` on and its
// spike's point `HAMMER` on; and how the sword lies, from its pommel's end, `SWORD` long. The
// sword crosses the haft `CROSSING` up from its foot, below the head.
const HAMMER_WAY = unit(1, 0.92)
const SWORD_WAY = unit(1, -1.02)
const HEAD = 0.78
const HEAD_SIZE = 1.4
export const HAMMER = HEAD + 0.12 * HEAD_SIZE
const HAFT = 0.0145
export const SWORD = 0.88
const CROSSING = 0.42
const HAMMER_FOOT: [number, number] = [(-HAMMER / 2) * HAMMER_WAY[0], (-HAMMER / 2) * HAMMER_WAY[1]]
const SWORD_END: [number, number] = [
    HAMMER_FOOT[0] + CROSSING * HAMMER_WAY[0] - (SWORD / 2) * SWORD_WAY[0],
    HAMMER_FOOT[1] + CROSSING * HAMMER_WAY[1] - (SWORD / 2) * SWORD_WAY[1]
]
const GUARD = 0.17
// How high the sword lies over the hammer.
const OVER = 0.03

// How much larger than the measures above both are drawn on the board, thickness and all.
const SCALE = 1.2

// What lies uppermost at a point, as each part is laid over it: its height, colour and gloss, and
// how much of Rhaegar's blood is on it, 0 to 1. The blood's clots are placed by `x` and `y`.
class Pile {
    best: Weapon | undefined

    constructor(
        private readonly x: number,
        private readonly y: number,
        private readonly scale: number
    ) {}

    lay(height: number, color: Rgb, gloss: number, blood = 0) {
        if (height <= 0) return
        if (this.best !== undefined && height * this.scale <= this.best.height) return
        const wet = mix(COLOR.bloodDeep, COLOR.blood, clot(this.x * 90, this.y * 90))
        this.best = {
            height: height * this.scale,
            color: mix(color, wet, blood * 0.92),
            gloss: gloss + (0.85 - gloss) * blood
        }
    }
}

// Blackened iron, worn bright by `worn`, its grain placed by `x` and `y`.
function iron(worn: number, x: number, y: number): Rgb {
    return mix(COLOR.iron, COLOR.ironWorn, Math.min(1, worn + grain(x * 90, y * 90) * 0.12))
}

// Robert's warhammer, `u` up the haft from its foot and `v` across it, bloodied or clean; noise
// is placed by `x` and `y`.
function hammer(pile: Pile, u: number, v: number, x: number, y: number, bloodied: boolean) {
    const blooded = (amount: number) => (bloodied ? amount : 0)
    // A knob at the haft's foot, then the grip in raised rings, then the bare haft up into the
    // head.
    {
        const r = bar(Math.hypot(u - 0.016, v), 0.026)
        if (r >= 0) pile.lay(r, iron(0.15 + r * 12, x, y), 0.6)
    }
    if (u > 0.02 && u < HEAD) {
        const gripped = u < 0.17
        const rings = gripped ? 0.5 + 0.5 * Math.cos(u * 260) : 0
        const r = bar(Math.abs(v), HAFT + (gripped ? 0.0025 + rings * 0.0015 : 0))
        if (r >= 0) {
            if (gripped) pile.lay(r, mix(COLOR.leatherDeep, COLOR.leather, rings), 0.3)
            else {
                // Blood run a little way down the haft from the head.
                const below = HEAD - u
                const blood = smoothstep(0.5, 0.56, streak(u * 9, v * 80) + 0.12 - below * 1.4)
                pile.lay(r, iron(0.05 + grain(u * 6, v * 40) * 0.1, x, y), 0.55, blooded(blood))
            }
        }
    }
    // The hammer to the left of the haft as it runs up to the head, the beak to the right. Drawn
    // at its own size, `HEAD_SIZE` times the haft's measure.
    const along = (u - HEAD) / HEAD_SIZE
    const w = -v / HEAD_SIZE
    // The head bloodied all over in blotches, most of all on the hammer's face.
    const face = smoothstep(-0.04, -0.1, w)
    const blood = blooded(smoothstep(0.5, 0.56, clot(x * 26, y * 26) + 0.04 + face * 0.18))
    // Chamfered iron: a flat top `top` high, sloping off over `bevel` to its outline, `inset`
    // inside it, and worn bright along the edges.
    const plate = (inset: number, top: number, bevel = 0.014) => {
        if (inset <= 0) return
        const rise = smoothstep(0, bevel, inset)
        pile.lay(top * (0.55 + 0.45 * rise), iron((1 - rise) * 0.75, x, y), 0.65, blood)
    }
    // The socket the haft runs through, a collar either side of it, and langets down the haft.
    plate(Math.min(0.042 - Math.abs(along), 0.034 - Math.abs(w)), 0.044)
    if (Math.abs(Math.abs(along) - 0.048) < 0.007 && Math.abs(w) < 0.026) {
        pile.lay(
            0.036 + bar(Math.abs(Math.abs(along) - 0.048), 0.007) * 0.5,
            iron(0.4, x, y),
            0.65,
            blood
        )
    }
    if (along < -0.042 && along > -0.13 && Math.abs(w) < HAFT * 0.5) {
        pile.lay(HAFT + 0.004, iron(0.45, x, y), 0.65, blood)
    }
    // The hammer: a short thick neck out from the socket, flaring to a broad, heavy square face.
    if (w < -0.03 && w > -0.105) {
        const out = (-w - 0.03) / 0.075
        const half = 0.036 + 0.018 * smoothstep(0.3, 1, out)
        plate(Math.min(half - Math.abs(along), w + 0.105), 0.048, 0.012)
    }
    // The beak: out the other way from the socket, curving back towards the haft's foot to its
    // point.
    if (w > 0.02 && w < 0.15 && along > -0.09 && along < 0.05) {
        const c = nearestOnCurve(along, w, [0.0, 0.03], [0.008, 0.1], [-0.05, 0.135])
        const half = 0.034 * (1 - c.t) ** 0.8 + 0.001
        if (c.d < half) {
            const ridge = 1 - c.d / half
            pile.lay(
                0.042 * (1 - c.t * 0.5) * (0.5 + 0.5 * ridge),
                iron(0.15 + (1 - ridge) * 0.6, x, y),
                0.7,
                blood
            )
        }
    }
    // The spike out past the haft's end, square and ridged, to a short stout point.
    if (along > 0.04 && along < 0.12) {
        const reach = (along - 0.04) / 0.08
        const half = 0.024 * (1 - reach) ** 0.9 + 0.001
        if (Math.abs(w) < half) {
            const ridge = 1 - Math.abs(w) / half
            pile.lay(
                0.04 * (1 - reach * 0.55) * (0.5 + 0.5 * ridge),
                iron(0.1 + (1 - ridge) * 0.65, x, y),
                0.7,
                blood
            )
        }
    }
}

// Rhaegar's longsword, `u` along it from its pommel's end and `v` across it, bloodied or clean.
function sword(pile: Pile, u: number, v: number, bloodied: boolean) {
    const a = Math.abs(v)
    // The pommel: a gold wheel with a ruby in its middle.
    {
        const d = Math.hypot(u - 0.026, v)
        const r = bar(d, 0.026)
        if (r >= 0) {
            if (d < 0.011) {
                const shine = smoothstep(0.011, 0, Math.hypot(u - 0.023, v + 0.004))
                pile.lay(
                    OVER + 0.022 + bar(d, 0.011) * 0.4,
                    mix(COLOR.ruby, COLOR.rubyLight, shine * 0.6),
                    0.9
                )
            } else {
                const rim = smoothstep(0.014, 0.026, d)
                pile.lay(OVER + r * 0.7, mix(COLOR.gold, COLOR.goldDeep, rim * 0.6), 0.75)
            }
        }
    }
    // The grip, bound in black leather.
    if (u > 0.05 && u < GUARD - 0.008) {
        const r = bar(a, 0.0125 - 0.002 * Math.abs((u - 0.105) / 0.06))
        if (r >= 0) {
            const wrap = 0.5 + 0.5 * Math.sin(u * 420 + v * 160)
            pile.lay(OVER + r + wrap * 0.001, mix(COLOR.leatherDeep, COLOR.leather, wrap), 0.3)
        }
    }
    // The guard: a gilt bar across, its ends curving a little up the blade to knobbed tips.
    {
        const bend = 2.2 * v * v
        const r = bar(Math.abs(u - GUARD - bend), 0.009)
        if (r >= 0 && a < 0.1) {
            const knob = a > 0.088 ? bar(Math.hypot(u - GUARD - bend, a - 0.093), 0.012) : -1
            const height = Math.max(r, knob)
            pile.lay(OVER + height * 1.2, mix(COLOR.goldDeep, COLOR.gold, 0.45 + height * 40), 0.8)
        }
    }
    // The blade: long and slender, tapering a little all its length and then to its point, a
    // ridge down its middle and its edges ground bright.
    if (u > GUARD + 0.006 && u < SWORD) {
        const along = (u - GUARD) / (SWORD - GUARD)
        const half = (0.034 - 0.009 * along) * Math.min(1, (SWORD - u) / 0.16) ** 0.8
        if (a < half) {
            const across = a / half
            const height = OVER * 0.55 + 0.009 * (1 - across)
            const edge = smoothstep(0.72, 0.95, across)
            const ridge = 1 - smoothstep(0, 0.12, across)
            const shine = 0.5 + 0.3 * ridge + 0.45 * edge - 0.15 * smoothstep(0.1, 0.4, across)
            // Blood streaked along the blade, more of it towards the point.
            const reach = smoothstep(0.3, 1, along)
            const blood = smoothstep(0.52, 0.58, streak(u * 7, v * 110) - 0.12 + reach * 0.22)
            pile.lay(
                height,
                mix(COLOR.steelDeep, COLOR.steel, Math.min(1, shine)),
                0.9,
                bloodied ? blood : 0
            )
        }
    }
}

// Robert's warhammer and Rhaegar's longsword where they fell, crosswise, by height above the bed.
export function weapons(px: number, py: number): Weapon | undefined {
    const x = px / SCALE
    const y = py / SCALE
    const pile = new Pile(x, y, SCALE)
    const h = frame(x, y, HAMMER_FOOT, HAMMER_WAY)
    hammer(pile, h.u, h.v, x, y, true)
    // The sword, lying over the hammer.
    const s = frame(x, y, SWORD_END, SWORD_WAY)
    sword(pile, s.u, s.v, true)
    return pile.best
}

// One weapon on its own and clean, `u` along it from the foot of the hammer's haft or the
// sword's pommel and `v` across it.
export function weaponAlone(kind: WeaponKind, u: number, v: number): Weapon | undefined {
    const pile = new Pile(u, v, 1)
    if (kind === 'hammer') hammer(pile, u, v, u, v, false)
    else sword(pile, u, v, false)
    return pile.best
}
