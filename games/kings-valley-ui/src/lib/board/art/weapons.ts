// Robert's warhammer and Rhaegar's longsword where they fell in the Trident's valley, crosswise,
// as heights over the bed and the colours of what lies uppermost. A first look, to be drawn
// closer to the weapons as the songs tell them.
import { fractal2, linear, mix, noise2, smoothstep, type Rgb } from './noise.js'

const COLOR = {
    steel: linear('#d4d8dc'),
    steelDeep: linear('#6f757b'),
    iron: linear('#34353a'),
    ironWorn: linear('#7a7c80'),
    gold: linear('#d0a447'),
    goldDeep: linear('#7a5a1e'),
    wood: linear('#6b4423'),
    woodDeep: linear('#3e2512'),
    leather: linear('#3a2517'),
    leatherDeep: linear('#1e130b')
}

const grain = fractal2(noise2(103), 3)

// A point in a frame laid along a line: how far along from `a`, and how far across.
function frame(x: number, y: number, a: [number, number], b: [number, number]) {
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const length = Math.hypot(ex, ey)
    const u = ((x - a[0]) * ex + (y - a[1]) * ey) / length
    const v = ((x - a[0]) * -ey + (y - a[1]) * ex) / length
    return { u, v, length }
}

// A round bar's height at `across` from its middle, `radius` thick.
function bar(across: number, radius: number): number {
    return across < radius ? Math.sqrt(radius * radius - across * across) : -1
}

export type Weapon = { height: number; color: Rgb; gloss: number }

// Robert's warhammer and Rhaegar's longsword where they fell, crosswise, by height above the bed.
export function weapons(px: number, py: number): Weapon | undefined {
    const dx = px / 1.12
    const dy = py / 1.12
    let best: Weapon | undefined
    const lay = (height: number, color: Rgb, gloss: number) => {
        if (height > 0 && (best === undefined || height > best.height))
            best = { height, color, gloss }
    }
    // The hammer: an ash haft bound in leather at the grip, an iron head with a flat face one way
    // and a spike the other.
    const h = frame(dx, dy, [-0.25, -0.24], [0.17, 0.2])
    if (h.u > 0 && h.u < h.length) {
        const r = bar(Math.abs(h.v), 0.016)
        if (r >= 0) {
            const gripped = h.u < 0.15
            if (gripped) {
                const wrap = Math.abs(Math.sin(h.u * 380 + h.v * 60))
                lay(r + 0.0015 * wrap, mix(COLOR.leatherDeep, COLOR.leather, wrap), 0.15)
            } else {
                const g = grain(h.u * 8, h.v * 300)
                lay(r, mix(COLOR.woodDeep, COLOR.wood, 0.4 + g * 0.6), 0.2)
            }
        }
    }
    {
        const along = h.u - h.length
        const thick = 0.05
        if (Math.abs(along) < thick && h.v > -0.1 && h.v < 0.065) {
            const inset = Math.min(thick - Math.abs(along), h.v + 0.1, 0.065 - h.v)
            // Chamfered edges, a top swelling to the middle, and a raised band where the haft
            // goes through.
            const chamfer = smoothstep(0, 0.02, inset)
            const swell = 1 - (along / thick) ** 2
            const band = Math.abs(h.v) < 0.022 ? 0.004 : 0
            const face = h.v < -0.085 ? 0.003 * smoothstep(-0.085, -0.1, h.v) : 0
            const height = 0.022 + 0.018 * chamfer + 0.006 * swell * chamfer + band + face
            const worn = (1 - chamfer) * 0.9 + (band > 0 ? 0.25 : 0)
            lay(height, mix(COLOR.iron, COLOR.ironWorn, worn + grain(dx * 90, dy * 90) * 0.15), 0.6)
        }
        // Iron langets down the haft from the head.
        if (h.u > h.length - 0.14 && h.u < h.length && Math.abs(h.v) < 0.008) {
            lay(0.019, mix(COLOR.iron, COLOR.ironWorn, 0.5), 0.6)
        }
        if (h.v >= 0.065 && h.v < 0.18) {
            const reach = (h.v - 0.065) / 0.115
            const half = thick * 0.8 * (1 - reach)
            if (Math.abs(along) < half) {
                const ridge = 1 - Math.abs(along) / half
                lay(
                    0.034 * (1 - reach * 0.6) * (0.45 + ridge * 0.55),
                    mix(COLOR.iron, COLOR.ironWorn, ridge * 0.7),
                    0.65
                )
            }
        }
    }
    // The sword, lying over the hammer: wheel pommel, wire-bound grip, a gilt crossguard, and a
    // blade with a fuller down its middle.
    const s = frame(dx, dy, [-0.27, 0.25], [0.26, -0.27])
    const len = s.length
    const a = Math.abs(s.v)
    const over = 0.03
    {
        const d = Math.hypot(s.u - 0.028, s.v)
        const r = bar(d, 0.028)
        if (r >= 0) {
            const rim = smoothstep(0.016, 0.026, d)
            lay(over + r * 0.6, mix(COLOR.gold, COLOR.goldDeep, rim * 0.5), 0.7)
        }
    }
    if (s.u > 0.05 && s.u < 0.15) {
        const r = bar(a, 0.013)
        if (r >= 0) {
            const wire = Math.abs(Math.sin(s.u * 520))
            lay(over + r + wire * 0.001, mix(COLOR.leatherDeep, COLOR.leather, wire * 0.7), 0.25)
        }
    }
    {
        const r = bar(Math.abs(s.u - 0.16), 0.011)
        const span = 0.085 + (a > 0.072 ? 0.004 : 0)
        if (r >= 0 && a < span) {
            const knob = smoothstep(0.065, 0.08, a)
            lay(over + r * (1 + knob * 0.5), mix(COLOR.goldDeep, COLOR.gold, 0.6 + r * 30), 0.75)
        }
    }
    if (s.u > 0.17 && s.u < len) {
        const half = 0.027 * Math.min(1, (len - s.u) / 0.13)
        if (a < half) {
            const across = a / half
            let height = over * 0.55 + 0.008 * (1 - across * across)
            const fuller = s.u < 0.5 && a < 0.007
            if (fuller) height -= 0.003 * (1 - (a / 0.007) ** 2)
            const edge = smoothstep(0.7, 0.95, across)
            lay(height, mix(COLOR.steelDeep, COLOR.steel, fuller ? 0.35 : 0.55 + edge * 0.45), 0.85)
        }
    }
    return best
}
