// Robert's warhammer and Rhaegar's longsword where they fell in the Trident's valley, crosswise,
// as heights over the bed and the colours of what lies uppermost. Each lies on its side, so the
// hammer shows its head in profile: a square-faced hammer one way, a beak curving back the other,
// and a long spike out past the haft's end, all of blackened iron on a long black haft gripped in
// rings at its foot. The sword is long and slender, its blade ridged down the middle and bright at
// the edges, the guard gilt, the pommel a gold wheel set with a ruby.
import { fractal2, linear, mix, smoothstep, noise2, type Rgb } from './noise.js'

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
const HAMMER = HEAD + 0.12 * HEAD_SIZE
const HAFT = 0.0145
const SWORD = 0.88
const CROSSING = 0.42
const HAMMER_FOOT: [number, number] = [(-HAMMER / 2) * HAMMER_WAY[0], (-HAMMER / 2) * HAMMER_WAY[1]]
const SWORD_END: [number, number] = [
    HAMMER_FOOT[0] + CROSSING * HAMMER_WAY[0] - (SWORD / 2) * SWORD_WAY[0],
    HAMMER_FOOT[1] + CROSSING * HAMMER_WAY[1] - (SWORD / 2) * SWORD_WAY[1]
]
const GUARD = 0.17

// How much larger than the measures above both are drawn, thickness and all.
const SCALE = 1.2

// Robert's warhammer and Rhaegar's longsword where they fell, crosswise, by height above the bed.
export function weapons(px: number, py: number): Weapon | undefined {
    const x = px / SCALE
    const y = py / SCALE
    let best: Weapon | undefined
    // How bloodied what is laid next is, 0 to 1.
    let blood = 0
    const lay = (height: number, color: Rgb, gloss: number) => {
        if (height > 0 && (best === undefined || height * SCALE > best.height)) {
            const wet = mix(COLOR.bloodDeep, COLOR.blood, clot(x * 90, y * 90))
            best = {
                height: height * SCALE,
                color: mix(color, wet, blood * 0.92),
                gloss: gloss + (0.85 - gloss) * blood
            }
        }
    }
    const iron = (worn: number) =>
        mix(COLOR.iron, COLOR.ironWorn, Math.min(1, worn + grain(x * 90, y * 90) * 0.12))

    // The hammer.
    const h = frame(x, y, HAMMER_FOOT, HAMMER_WAY)
    // A knob at the haft's foot, then the grip in raised rings, then the bare haft up into the
    // head.
    {
        const r = bar(Math.hypot(h.u - 0.016, h.v), 0.026)
        if (r >= 0) lay(r, iron(0.15 + r * 12), 0.6)
    }
    if (h.u > 0.02 && h.u < HEAD) {
        const gripped = h.u < 0.17
        const rings = gripped ? 0.5 + 0.5 * Math.cos(h.u * 260) : 0
        const r = bar(Math.abs(h.v), HAFT + (gripped ? 0.0025 + rings * 0.0015 : 0))
        if (r >= 0) {
            if (gripped) lay(r, mix(COLOR.leatherDeep, COLOR.leather, rings), 0.3)
            else {
                // Blood run a little way down the haft from the head.
                const below = HEAD - h.u
                blood = smoothstep(0.5, 0.56, streak(h.u * 9, h.v * 80) + 0.12 - below * 1.4)
                lay(r, iron(0.05 + grain(h.u * 6, h.v * 40) * 0.1), 0.55)
                blood = 0
            }
        }
    }
    {
        // The hammer to the left of the haft as it runs up to the head, the beak to the right.
        // Drawn at its own size, `HEAD_SIZE` times the haft's measure.
        const along = (h.u - HEAD) / HEAD_SIZE
        const v = -h.v / HEAD_SIZE
        // The head bloodied all over in blotches, most of all on the hammer's face.
        const face = smoothstep(-0.04, -0.1, v)
        blood = smoothstep(0.5, 0.56, clot(x * 26, y * 26) + 0.04 + face * 0.18)
        // Chamfered iron: a flat top `top` high, sloping off over `bevel` to its outline, `inset`
        // inside it, and worn bright along the edges.
        const plate = (inset: number, top: number, bevel = 0.014) => {
            if (inset <= 0) return
            const rise = smoothstep(0, bevel, inset)
            lay(top * (0.55 + 0.45 * rise), iron((1 - rise) * 0.75), 0.65)
        }
        // The socket the haft runs through, a collar either side of it, and langets down the haft.
        plate(Math.min(0.042 - Math.abs(along), 0.034 - Math.abs(v)), 0.044)
        if (Math.abs(Math.abs(along) - 0.048) < 0.007 && Math.abs(v) < 0.026) {
            lay(0.036 + bar(Math.abs(Math.abs(along) - 0.048), 0.007) * 0.5, iron(0.4), 0.65)
        }
        if (along < -0.042 && along > -0.13 && Math.abs(v) < HAFT * 0.5) {
            lay(HAFT + 0.004, iron(0.45), 0.65)
        }
        // The hammer: a short thick neck out from the socket, flaring to a broad, heavy square
        // face.
        if (v < -0.03 && v > -0.105) {
            const out = (-v - 0.03) / 0.075
            const half = 0.036 + 0.018 * smoothstep(0.3, 1, out)
            plate(Math.min(half - Math.abs(along), v + 0.105), 0.048, 0.012)
        }
        // The beak: out the other way from the socket, curving back towards the haft's foot to
        // its point.
        if (v > 0.02 && v < 0.15 && along > -0.09 && along < 0.05) {
            const c = nearestOnCurve(along, v, [0.0, 0.03], [0.008, 0.1], [-0.05, 0.135])
            const half = 0.034 * (1 - c.t) ** 0.8 + 0.001
            if (c.d < half) {
                const ridge = 1 - c.d / half
                lay(
                    0.042 * (1 - c.t * 0.5) * (0.5 + 0.5 * ridge),
                    iron(0.15 + (1 - ridge) * 0.6),
                    0.7
                )
            }
        }
        // The spike out past the haft's end, square and ridged, to a short stout point.
        if (along > 0.04 && along < 0.12) {
            const reach = (along - 0.04) / 0.08
            const half = 0.024 * (1 - reach) ** 0.9 + 0.001
            if (Math.abs(v) < half) {
                const ridge = 1 - Math.abs(v) / half
                lay(
                    0.04 * (1 - reach * 0.55) * (0.5 + 0.5 * ridge),
                    iron(0.1 + (1 - ridge) * 0.65),
                    0.7
                )
            }
        }
    }

    blood = 0

    // The sword, lying over the hammer.
    const s = frame(x, y, SWORD_END, SWORD_WAY)
    const a = Math.abs(s.v)
    const over = 0.03
    // The pommel: a gold wheel with a ruby in its middle.
    {
        const d = Math.hypot(s.u - 0.026, s.v)
        const r = bar(d, 0.026)
        if (r >= 0) {
            if (d < 0.011) {
                const shine = smoothstep(0.011, 0, Math.hypot(s.u - 0.023, s.v + 0.004))
                lay(
                    over + 0.022 + bar(d, 0.011) * 0.4,
                    mix(COLOR.ruby, COLOR.rubyLight, shine * 0.6),
                    0.9
                )
            } else {
                const rim = smoothstep(0.014, 0.026, d)
                lay(over + r * 0.7, mix(COLOR.gold, COLOR.goldDeep, rim * 0.6), 0.75)
            }
        }
    }
    // The grip, bound in black leather.
    if (s.u > 0.05 && s.u < GUARD - 0.008) {
        const r = bar(a, 0.0125 - 0.002 * Math.abs((s.u - 0.105) / 0.06))
        if (r >= 0) {
            const wrap = 0.5 + 0.5 * Math.sin(s.u * 420 + s.v * 160)
            lay(over + r + wrap * 0.001, mix(COLOR.leatherDeep, COLOR.leather, wrap), 0.3)
        }
    }
    // The guard: a gilt bar across, its ends curving a little up the blade to knobbed tips.
    {
        const bend = 2.2 * s.v * s.v
        const r = bar(Math.abs(s.u - GUARD - bend), 0.009)
        if (r >= 0 && a < 0.1) {
            const knob = a > 0.088 ? bar(Math.hypot(s.u - GUARD - bend, a - 0.093), 0.012) : -1
            const height = Math.max(r, knob)
            lay(over + height * 1.2, mix(COLOR.goldDeep, COLOR.gold, 0.45 + height * 40), 0.8)
        }
    }
    // The blade: long and slender, tapering a little all its length and then to its point, a
    // ridge down its middle and its edges ground bright.
    if (s.u > GUARD + 0.006 && s.u < SWORD) {
        const along = (s.u - GUARD) / (SWORD - GUARD)
        const half = (0.034 - 0.009 * along) * Math.min(1, (SWORD - s.u) / 0.16) ** 0.8
        if (a < half) {
            const across = a / half
            const height = over * 0.55 + 0.009 * (1 - across)
            const edge = smoothstep(0.72, 0.95, across)
            const ridge = 1 - smoothstep(0, 0.12, across)
            const shine = 0.5 + 0.3 * ridge + 0.45 * edge - 0.15 * smoothstep(0.1, 0.4, across)
            // Blood streaked along the blade, more of it towards the point.
            const reach = smoothstep(0.3, 1, along)
            blood = smoothstep(0.52, 0.58, streak(s.u * 7, s.v * 110) - 0.12 + reach * 0.22)
            lay(height, mix(COLOR.steelDeep, COLOR.steel, Math.min(1, shine)), 0.9)
        }
    }
    return best
}
