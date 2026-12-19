// The pieces: close helms of plate for two sides, after a painting of a stag-crested knight and
// a dragon-crested one. Each has a face plate hung on hinges at the temples, the sight a pit above
// it, and stands on a heavy gorget, which is what meets another piece in a slam. The stag side's
// are bright steel, angular, the plate drawn to a jutting prow and rimmed in gold, a broad comb
// over the skull; its king's helm carries antlers. The dragon side's are gunmetal and streamlined,
// fluted over the crown and ribbed down the sides, the plate edged in crimson; its king's helm
// bears a flame and spreads dragon wings. Every helm is weathered. The Labyrinths' pillars are
// small stone towers, or, in the throne room, columns of black marble and gold or swords fused by
// a dragon's fire.
//
// Piece space is in cell widths: x to the right on screen, y towards the viewer, z up. Only the
// /looks page runs this; `pnpm run render-looks` saves what it draws.
import { clamp, fractal3, noise3, random, smoothstep, type Vec } from './noise.js'
import { smin, torus, type Field, type Hit } from './pieceLight.js'

export const PLATE = 0
export const TRIM = 1
export const CREST = 2
export const SHADOW = 3
export const SCAR = 4
export const WORN = 5

const hit = (distance: number, material: number): Hit => ({ distance, material })

function nearest(...hits: Hit[]): Hit {
    let best = hits[0]
    for (const candidate of hits) if (candidate.distance < best.distance) best = candidate
    return best
}

const wear = fractal3(noise3(131), 3)

type CloseHelm = { half: number; height: number }

function cone(p: Vec, a: Vec, ra: number, b: Vec, rb: number): number {
    const bx = b.x - a.x
    const by = b.y - a.y
    const bz = b.z - a.z
    const px = p.x - a.x
    const py = p.y - a.y
    const pz = p.z - a.z
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))
    const r = ra + (rb - ra) * t
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - r
}

function ellipsoid(p: Vec, c: Vec, r: Vec): number {
    const x = (p.x - c.x) / r.x
    const y = (p.y - c.y) / r.y
    const z = (p.z - c.z) / r.z
    const k0 = Math.hypot(x, y, z)
    const k1 = Math.hypot(x / r.x, y / r.y, z / r.z)
    return k1 === 0 ? -Math.min(r.x, r.y, r.z) : (k0 * (k0 - 1)) / k1
}

function weathered(d: number, p: Vec, amount = 0.002): number {
    if (d > 0.01) return d
    return d + (wear(p.x * 52, p.y * 52, p.z * 52) - 0.5) * amount
}

// A helm's plate roughened by wear, `amount` deep: in relief only, so that it shades the plate
// without fraying the soft edges of the shadows across it.
function rough(found: Hit, p: Vec, amount: number): Hit {
    if (found.distance > 0.01) return found
    return { ...found, relief: (wear(p.x * 52, p.y * 52, p.z * 52) - 0.5) * amount }
}

type Cut = { a: Vec; c: Vec; b: Vec; width: number; centre: Vec; reach: number }
type Dent = { at: Vec; radius: number; depth: number }
type Scars = { cuts: Cut[]; dents: Dent[] }

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const size = (v: Vec) => Math.hypot(v.x, v.y, v.z)
const along = (a: Vec, d: Vec, t: number): Vec => ({
    x: a.x + d.x * t,
    y: a.y + d.y * t,
    z: a.z + d.z * t
})

function scarsOn(bare: (p: Vec) => Hit[], { height }: CloseHelm, seed: number): Scars {
    const middle = { x: 0, y: 0, z: height * 0.5 }
    // The outer skin along a bearing: walked in from outside to the first solid, then narrowed
    // down, so that no mark lands on the inside of the sight or the hollow behind the plate.
    const solid = (d: Vec, t: number) => nearest(...bare(along(middle, d, t))).distance < 0
    const surface = (d: Vec): Vec | undefined => {
        let outside = 0.5
        while (outside > 0 && !solid(d, outside - 0.004)) outside -= 0.004
        if (outside <= 0) return undefined
        let inside = outside - 0.004
        for (let k = 0; k < 12; k++) {
            const t = (inside + outside) / 2
            if (solid(d, t)) inside = t
            else outside = t
        }
        return along(middle, d, outside)
    }
    const draw = (k: number, n: number) => random(seed, k, n)
    const bearing = (k: number): Vec => {
        const z = -0.1 + draw(k, 0) * 0.95
        const turn = Math.PI / 2 + (draw(k, 1) + draw(k, 7) - 1) * Math.PI * 0.75
        const r = Math.sqrt(1 - z * z)
        return { x: r * Math.cos(turn), y: r * Math.sin(turn), z }
    }
    // Whether a mark may be laid at a point of the skin: on the plate, and the plate solid well
    // below the mark's depth, so that none breaks through a thin plate into the hollow behind.
    const sound = (q: Vec) => {
        if (nearest(...bare(q)).material !== PLATE) return false
        const inwards = unit(sub(middle, q))
        return [0.004, 0.008, 0.012].every((depth) => {
            const below = nearest(...bare(along(q, inwards, depth)))
            return below.distance < 0 && below.material === PLATE
        })
    }
    const cuts: Cut[] = []
    const dents: Dent[] = []
    const count = (k: number, least: number, most: number) =>
        least + Math.floor(draw(k, 9) * (most - least + 1))
    for (let k = 0, tries = 0; cuts.length < count(1, 2, 4) && tries < 20; tries++, k++) {
        const d0 = bearing(100 + k)
        const start = surface(d0)
        if (start === undefined || !sound(start)) continue
        const spin = draw(100 + k, 2) * Math.PI * 2
        const side = unit({ x: -d0.y, y: d0.x, z: 0.001 })
        const up = unit({
            x: d0.y * side.z - d0.z * side.y,
            y: d0.z * side.x - d0.x * side.z,
            z: d0.x * side.y - d0.y * side.x
        })
        const length = 0.35 + draw(100 + k, 3) * 0.4
        const towards = (t: number) =>
            unit(
                along(
                    d0,
                    {
                        x: side.x * Math.cos(spin) + up.x * Math.sin(spin),
                        y: side.y * Math.cos(spin) + up.y * Math.sin(spin),
                        z: side.z * Math.cos(spin) + up.z * Math.sin(spin)
                    },
                    length * t
                )
            )
        const mid = surface(towards(0.5))
        const end = surface(towards(1))
        if (mid === undefined || end === undefined) continue
        const path = [0.25, 0.5, 0.75, 1].map((t) => surface(towards(t)))
        if (!path.every((q) => q !== undefined && sound(q))) continue
        // The blade's edge rides a little above the surface, so the cut is a shallow score, never
        // through a thin plate, and wider at the surface than it is deep.
        const width = 0.009 + draw(100 + k, 4) * 0.005
        const lift = width * 0.6
        const a = along(start, d0, lift)
        const m = along(mid, towards(0.5), lift)
        const b = along(end, towards(1), lift)
        const c = {
            x: 2 * m.x - (a.x + b.x) / 2,
            y: 2 * m.y - (a.y + b.y) / 2,
            z: 2 * m.z - (a.z + b.z) / 2
        }
        const reach = size(sub(a, b)) / 2 + width + 0.02
        cuts.push({ a, c, b, width, centre: along(a, sub(b, a), 0.5), reach })
    }
    for (let k = 0, tries = 0; dents.length < count(2, 1, 3) && tries < 20; tries++, k++) {
        const at = surface(bearing(200 + k))
        if (at === undefined || !sound(at)) continue
        dents.push({
            at,
            radius: 0.045 + draw(200 + k, 5) * 0.03,
            depth: 0.003 + draw(200 + k, 6) * 0.003
        })
    }
    return { cuts, dents }
}

function scarred(found: Hit, p: Vec, { cuts, dents }: Scars): Hit {
    let distance = found.distance
    if (distance > 0.05) return found
    for (const dent of dents) {
        const t = size(sub(p, dent.at)) / dent.radius
        if (t < 1) distance += dent.depth * (0.5 + 0.5 * Math.cos(Math.PI * t))
    }
    let groove = 1e3
    for (const cut of cuts)
        if (size(sub(p, cut.centre)) < cut.reach)
            groove = Math.min(groove, curve(p, cut.a, cut.c, cut.b, cut.width, cut.width * 0.4))
    distance = Math.max(distance, -groove)
    const by = clamp((0.003 - groove) / 0.004)
    return by > 0 ? { ...found, distance, blend: { material: SCAR, by } } : { ...found, distance }
}

type Streaks = { along: Vec; across: Vec; depth: Vec; grain: Noise; gather: Noise }
type Noise = (x: number, y: number, z: number) => number
type Weathering = { tarnish: Noise; streaks: Streaks[] }

function weatheringOf(seed: number): Weathering {
    const draw = (k: number) => random(seed, 300 + k)
    const streaks = [0, 1].map((k): Streaks => {
        const z = (draw(k * 4) * 2 - 1) * 0.5
        const turn = draw(k * 4 + 1) * Math.PI * 2
        const r = Math.sqrt(1 - z * z)
        const along = { x: r * Math.cos(turn), y: r * Math.sin(turn), z }
        const across = unit({ x: -along.y, y: along.x, z: 0.3 })
        const depth = unit({
            x: along.y * across.z - along.z * across.y,
            y: along.z * across.x - along.x * across.z,
            z: along.x * across.y - along.y * across.x
        })
        return {
            along,
            across,
            depth,
            grain: noise3(seed * 13 + 3 + k),
            gather: fractal3(noise3(seed * 13 + 7 + k), 2)
        }
    })
    return { tarnish: fractal3(noise3(seed * 13 + 1), 3), streaks }
}

const dotted = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z

const WEAR = {
    patch: [0.45, 0.74],
    gather: [0.45, 0.66],
    line: [0.64, 0.82],
    patchBy: 0.48,
    scuffBy: 0.58,
    press: 0.00022
} as const

function tarnished(found: Hit, p: Vec, { tarnish, streaks }: Weathering): Hit {
    if (found.material !== PLATE || found.distance > 0.01) return found
    const patch = smoothstep(...WEAR.patch, tarnish(p.x * 6, p.y * 6, p.z * 6))
    let scuff = 0
    const facing = unit({ x: p.x, y: p.y, z: p.z - 0.33 })
    for (const { along, across, depth, grain, gather } of streaks) {
        const line = grain(dotted(p, along) * 4, dotted(p, across) * 220, dotted(p, depth) * 25)
        const where = smoothstep(...WEAR.gather, gather(p.x * 5, p.y * 5, p.z * 5))
        const glancing =
            (1 - smoothstep(0.4, 0.7, Math.abs(dotted(facing, across)))) *
            (1 - smoothstep(0.5, 0.8, Math.abs(dotted(facing, along))))
        scuff = Math.max(scuff, smoothstep(...WEAR.line, line) * where * glancing)
    }
    const by = Math.max(patch * WEAR.patchBy, scuff * WEAR.scuffBy)
    if (by < 0.005) return found
    return {
        ...found,
        relief: (found.relief ?? 0) - scuff * WEAR.press,
        blend: { material: WORN, by }
    }
}

function battered(hits: Hit[], p: Vec, scars: Scars): Hit[] {
    return hits.map((found) => (found.material === CREST ? found : scarred(found, p, scars)))
}

function drum(p: Vec, radius: number, bottom: number, height: number, round: number): number {
    const dx = Math.hypot(p.x, p.y) - radius + round
    const dz = Math.abs(p.z - bottom - height / 2) - height / 2 + round
    return Math.min(Math.max(dx, dz), 0) + Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - round
}

// The distance to a polygon in a plane, iq's even-odd method.
function polygon(a: number, b: number, points: readonly [number, number][]): number {
    let d = (a - points[0][0]) ** 2 + (b - points[0][1]) ** 2
    let sign = 1
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i++) {
        const [xi, yi] = points[i]
        const [xj, yj] = points[j]
        const ex = xj - xi
        const ey = yj - yi
        const wx = a - xi
        const wy = b - yi
        const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey))
        d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        const c1 = b >= yi
        const c2 = b < yj
        const c3 = ex * wy > ey * wx
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign
    }
    return sign * Math.sqrt(d)
}

function curve(p: Vec, a: Vec, c: Vec, b: Vec, ra: number, rb: number, ease = 1): number {
    const at = (t: number): Vec => {
        const u = 1 - t
        return {
            x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
            y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
            z: u * u * a.z + 2 * u * t * c.z + t * t * b.z
        }
    }
    const steps = 6
    const radius = (t: number) => ra + (rb - ra) * t ** ease
    let d = 1e3
    for (let k = 0; k < steps; k++)
        d = Math.min(
            d,
            cone(p, at(k / steps), radius(k / steps), at((k + 1) / steps), radius((k + 1) / steps))
        )
    return d
}

function closeShell(p: Vec, { half, height }: CloseHelm): number {
    const skull = ellipsoid(
        p,
        { x: 0, y: -0.01, z: height * 0.6 },
        { x: half, y: half * 1.1, z: height * 0.42 }
    )
    const neck = height * 0.26
    const gorget = cone(
        p,
        { x: 0, y: 0, z: 0.012 },
        half * 1.1,
        { x: 0, y: 0, z: neck },
        half * 0.86
    )
    const foot = Math.max(gorget, -p.z)
    return smin(skull, foot, 0.06)
}

function skullOf(p: Vec, { half, height }: CloseHelm, grow = 0): number {
    return ellipsoid(
        p,
        { x: 0, y: -0.01, z: height * 0.6 },
        { x: half + grow, y: half * 1.1 + grow, z: height * 0.42 + grow }
    )
}

function wedgeComb(
    p: Vec,
    helm: CloseHelm,
    rise: number,
    base: number,
    from: number,
    fade: number
): number {
    const out = skullOf(p, helm)
    const grown = clamp((p.z - from) / fade)
    const swell = grown * (2 - grown)
    // The wedge's measure changes faster than distance across its sloping flanks and up its fade,
    // so it is taken shorter to keep the march from overshooting into it, which would leave a
    // ragged sliver of false shadow down the flank.
    const steep = Math.hypot(1, base / rise, (2 * base) / fade)
    const wedge = (Math.abs(p.x) - base * swell * (1 - clamp(out / rise))) / steep
    return Math.max(
        wedge,
        skullOf(p, helm, rise * swell),
        -out - 0.02,
        helm.height * 0.42 - p.z,
        -p.y - helm.half * 1.05
    )
}

function sweepingAntlers(p: Vec, top: number): number {
    let d = 1e3
    for (const side of [-1, 1]) {
        const s = (x: number, y: number, z: number) => ({ x: side * x, y, z: top + z })
        const beam = [
            s(0.12, -0.02, -0.08),
            s(0.23, -0.04, -0.05),
            s(0.33, -0.06, 0.01),
            s(0.4, -0.08, 0.13),
            s(0.42, -0.1, 0.3),
            s(0.39, -0.11, 0.46),
            s(0.31, -0.12, 0.6)
        ]
        const radii = [0.062, 0.05, 0.04, 0.032, 0.025, 0.018, 0.008]
        for (let k = 0; k < beam.length - 1; k++)
            d = smin(d, cone(p, beam[k], radii[k], beam[k + 1], radii[k + 1]), 0.012)
        const tine = (from: Vec, knuckle: Vec, toward: Vec, to: Vec, r: number) => {
            const rk = r * 0.75
            d = smin(d, cone(p, from, r, knuckle, rk), 0.012)
            d = smin(d, curve(p, knuckle, toward, to, rk, 0.004), 0.006)
        }
        tine(
            s(0.2, -0.04, -0.04),
            s(0.19, -0.03, 0.1),
            s(0.2, -0.02, 0.22),
            s(0.28, -0.01, 0.32),
            0.024
        )
        const hook = (from: Vec, out: number, lift: number, r: number) => {
            const at = (x: number, z: number) => ({
                x: from.x + side * x,
                y: from.y,
                z: from.z + z
            })
            const run = out * 0.6
            tine(
                from,
                at(run, run * lift),
                at(run + out * 0.22, run * lift + out * 0.12),
                at(out, run * lift + out * 0.5),
                r
            )
        }
        hook(s(0.235, -0.045, -0.045), 0.23, -0.1, 0.023)
        hook(s(0.4, -0.08, 0.14), 0.19, 0.08, 0.02)
        hook(s(0.42, -0.105, 0.33), 0.14, 0.4, 0.017)
    }
    return d
}

function chinOf({ half, height }: CloseHelm, x: number): number {
    return height * (0.21 + (0.2 * Math.abs(x)) / half)
}

type FacePlate = {
    jut: number
    slit: number
    rise: number
    piping: number
    opening: number
}

const TRIM_PROUD = 0.0015

function hingedPlate(
    p: Vec,
    helm: CloseHelm,
    face: FacePlate
): { plate: number; hollow: boolean; edges: number; sight: number; hinges: number } {
    const { half, height } = helm
    const hinge = height * 0.6
    const top = height * face.slit + Math.abs(p.x) * face.rise
    const out = clamp(1 - Math.abs(p.x) / (half * 0.75))
    const swell = face.jut * out * clamp(p.y / (half * 0.6))
    const body = (skullOf(p, helm, 0.012) - swell) / 1.6
    const back = (half * 0.15 + (hinge - p.z) * 0.35 - p.y) * 0.94
    const bottom = (chinOf(helm, p.x) - p.z) / Math.hypot(1, (0.2 * height) / half)
    const envelope = Math.max(body, back, bottom, p.z - top)
    const plate = Math.max(envelope, -body - 0.009)
    const edges = Math.max(plate - 0.003, Math.min(top - p.z, -back, -bottom) - face.piping)
    // The sight's floor lies a hair below the trim's top, so that the two never share a plane and
    // the trim's top edge stays clean against the dark.
    const floor = top + 0.003 - TRIM_PROUD
    const sight = Math.max(
        Math.abs(p.z - floor - face.opening / 2) - face.opening / 2,
        half * 0.2 - p.y,
        Math.abs(p.x) - half * 0.85
    )
    let hinges = 1e3
    for (const side of [-1, 1]) {
        hinges = Math.min(
            hinges,
            ellipsoid(
                p,
                { x: side * (half * 0.97 + 0.008), y: half * 0.1, z: hinge },
                { x: 0.016, y: 0.026, z: 0.026 }
            )
        )
    }
    // The pit behind the plate: everything within its inner face and up to the sight, so that the
    // skull seen through the sight is dark right down to the plate's edge.
    const hollow = Math.max(body + 0.006, back, bottom, p.z - top - 0.004) < 0
    return {
        plate,
        hollow,
        edges,
        sight,
        hinges
    }
}

// Whether a helm's surface is the inside of an opening cut into it: where the cut, not the plate's
// own skin, makes the surface, or within the pit behind the plate. Judged by which of the two makes
// the surface rather than by how near the cut is, so that the dark ends exactly at the opening's
// lip, wherever the ray is stopped short of it.
function opened(skin: number, cut: number, hollow: boolean): boolean {
    return hollow || -cut >= skin
}

const STAG_FACE: FacePlate = {
    jut: 0.06,
    slit: 0.64,
    rise: 0.08,
    piping: 0.012,
    opening: 0.03
}

function stagHelm(p: Vec, helm: CloseHelm): Hit[] {
    const bare = closeShell(p, helm)
    const { plate, hollow, edges, sight, hinges } = hingedPlate(p, helm, STAG_FACE)
    const comb = wedgeComb(
        p,
        helm,
        0.045,
        0.075,
        helm.height * (STAG_FACE.slit + 0.08),
        helm.height * 0.2
    )
    let shell = Math.min(bare, plate)
    shell = smin(shell, comb, 0.01)
    const rim = Math.max(Math.abs(p.z - 0.03) - 0.024, bare - 0.014)
    return [
        rough(
            hit(Math.max(shell, -sight), opened(shell, sight, hollow) ? SHADOW : PLATE),
            p,
            0.0008
        ),
        hit(Math.max(Math.min(rim, edges, hinges), -sight - TRIM_PROUD), TRIM)
    ]
}

const unit = (v: Vec): Vec => {
    const l = Math.hypot(v.x, v.y, v.z)
    return { x: v.x / l, y: v.y / l, z: v.z / l }
}

function sleekSkull(p: Vec, { half, height }: CloseHelm, grow = 0): number {
    const egg = ellipsoid(
        p,
        { x: 0, y: -0.035, z: height * 0.6 },
        { x: half * 0.94 + grow, y: half * 1.24 + grow, z: height * 0.42 + grow }
    )
    // Smoothly in every direction, so that it raises no seam where it begins or ends: across the
    // brow from a softened ridge down the middle, and back from the front to the crown.
    const smooth = (t: number) => clamp(t) * clamp(t) * (3 - 2 * clamp(t))
    const out = smooth(1 - Math.hypot(p.x, 0.012) / (half * 0.8))
    const swell = 0.035 * out * smooth(p.y / (half * 0.7))
    return (egg - swell) / 1.25
}

const SLEEK_FACE: FacePlate = {
    jut: 0.08,
    slit: 0.6,
    rise: 0.1,
    piping: 0.005,
    opening: 0.042
}

type Ribs = { reach: number; stand: number; width: number; crown: number }
const SLEEK_RIBS: Ribs = { reach: 1, stand: 0.016, width: 0.0125, crown: 0.36 }

function radiatingRibs(p: Vec, helm: CloseHelm, hub: { y: number; z: number }, ribs: Ribs): number {
    const skin = sleekSkull(p, helm)
    if (skin > 0.03) return skin
    const y = p.y - hub.y
    const z = p.z - hub.z
    const crown = clamp((Math.abs(p.x) - helm.half * ribs.crown) / (helm.half * 0.3))
    let d = 1e3
    for (const [angle, short] of [
        [-0.85, 0.15],
        [-0.45, 0.2],
        [-0.05, 0.24],
        [0.35, 0.24],
        [0.75, 0.2],
        [1.15, 0.15]
    ]) {
        const length = short * ribs.reach
        const by = -Math.cos(angle)
        const bz = Math.sin(angle)
        const t = clamp((y * by + z * bz) / length)
        const along = clamp((y * by + z * bz - 0.035) / (length - 0.035))
        const ray = Math.hypot(y - by * length * t, z - bz * length * t)
        const width = ribs.width * (1 - along) ** 0.7
        const height = ribs.stand * (1 - along * along) * crown
        d = Math.min(d, Math.max(ray - width, 0.035 - (y * by + z * bz), skin - height))
    }
    return Math.max(d, -skin - 0.01) / (1 + ribs.stand * 20)
}

type Lick = {
    a: [number, number]
    m: [number, number]
    b: [number, number]
    ra: number
    rb: number
    mirror?: boolean
}
type Flame = {
    core: { x: number; y: number; rx: number; ry: number }
    licks: Lick[]
    cup: { slope: number; round: number }
}

const tongue = (
    a: [number, number],
    m: [number, number],
    b: [number, number],
    ra: number,
    rb = 0.002,
    mirror = false
): Lick => ({ a, m, b, ra, rb, mirror })

const SINUOUS: Flame = {
    core: { x: 0, y: 0.021, rx: 0.036, ry: 0.032 },
    licks: [
        tongue([0, 0], [0.04, 0.07], [0.005, 0.12], 0.024, 0.012),
        tongue([0.005, 0.12], [-0.03, 0.165], [0.01, 0.22], 0.012),
        tongue([0.0264, 0.008], [0.0592, 0.056], [0.045, 0.1], 0.018, 0.009, true),
        tongue([0.045, 0.1], [0.03, 0.135], [0.07, 0.165], 0.009, 0.002, true),
        tongue([0.0452, 0.015], [0.0738, 0.04], [0.0792, 0.088], 0.0126, 0.002, true)
    ],
    cup: { slope: 0.6, round: 0.035 }
}

function flameCrest(p: Vec, helm: CloseHelm, scale: number, design: Flame): number {
    const skin = sleekSkull(p, helm)
    if (skin > 0.03) return skin
    const centre = { y: -0.035, z: helm.height * 0.6 }
    const brow = 1.4
    const back = (brow - Math.atan2(p.y - centre.y, p.z - centre.z)) * 0.25
    const flat = { x: p.x / scale, y: back / scale, z: 0 }
    const at = ([x, y]: [number, number], side: number) => ({ x: x * side, y, z: 0 })
    const licks = (all: Lick[], from: number) => {
        let shape = from
        for (const lick of all)
            for (const side of lick.mirror ? [-1, 1] : [1])
                shape = smin(
                    shape,
                    curve(
                        flat,
                        at(lick.a, side),
                        at(lick.m, side),
                        at(lick.b, side),
                        lick.ra,
                        lick.rb
                    ),
                    0.012
                )
        return shape
    }
    const { core } = design
    const shape = licks(
        design.licks,
        ellipsoid(flat, { x: core.x, y: core.y, z: 0 }, { x: core.rx, y: core.ry, z: 1 })
    )
    const { slope, round } = design.cup
    const footed = Math.max(
        shape,
        (slope * (Math.hypot(flat.x, round) - round) - flat.y) / Math.hypot(1, slope)
    )
    const raised = 0.012 - clamp(back / scale / 0.2) * 0.008
    return Math.max((footed * scale) / 1.2, skin - raised, -skin - 0.006)
}

function dragonWings(p: Vec, root: Vec, size: number): { wing: number; spines: number } {
    let wing = 1e3
    let spines = 1e3
    const at = (u: number, v: number): Vec => ({ x: u * size, y: v * size, z: 0 })
    type Bone = { from: Vec; bend: Vec; to: Vec; ra: number; rb: number }
    const foot = at(0, 0)
    const wrist = at(-0.02, 0.44)
    const arm: Bone = { from: foot, bend: at(0.15, 0.18), to: wrist, ra: 0.018, rb: 0.017 }
    const leading: Bone = {
        from: wrist,
        bend: at(0.22, 1.05),
        to: at(0.87, 0.76),
        ra: 0.018,
        rb: 0.008
    }
    const level: Bone = {
        from: wrist,
        bend: at(0.42, 0.52),
        to: at(0.88, 0.4),
        ra: 0.012,
        rb: 0.0065
    }
    const falling: Bone = {
        from: wrist,
        bend: at(0.36, 0.27),
        to: at(0.74, 0.0),
        ra: 0.012,
        rb: 0.0065
    }
    const low: Bone = {
        from: wrist,
        bend: at(0.3, 0.22),
        to: at(0.5, -0.12),
        ra: 0.012,
        rb: 0.0065
    }
    const along = ({ from, bend, to }: Bone, t: number): [number, number] => {
        const s = 1 - t
        return [
            s * s * from.x + 2 * s * t * bend.x + t * t * to.x,
            s * s * from.y + 2 * s * t * bend.y + t * t * to.y
        ]
    }
    const trailing = [
        leading.to,
        at(0.8, 0.57),
        level.to,
        at(0.76, 0.2),
        falling.to,
        at(0.64, -0.05),
        low.to,
        at(0.28, -0.14)
    ]
    const steps = [0.25, 0.5, 0.75]
    const outline: [number, number][] = [
        [foot.x, foot.y],
        ...steps.map((t) => along(arm, t)),
        [wrist.x, wrist.y],
        ...steps.map((t) => along(leading, t)),
        ...trailing.map((q): [number, number] => [q.x, q.y])
    ]
    const bites = trailing.slice(1).map((to, i) => {
        const from = trailing[i]
        const half = Math.hypot(to.x - from.x, to.y - from.y) / 2
        const depth = half * 0.35
        const r = (half * half + depth * depth) / (2 * depth)
        let nx = from.y - to.y
        let ny = to.x - from.x
        const mx = (from.x + to.x) / 2
        const my = (from.y + to.y) / 2
        if (nx * (mx - wrist.x) + ny * (my - wrist.y) < 0) {
            nx = -nx
            ny = -ny
        }
        const l = Math.hypot(nx, ny)
        return { x: mx + (nx / l) * (r - depth), y: my + (ny / l) * (r - depth), r }
    })
    const fan = [leading, level, falling, low, arm]
    for (const side of [-1, 1]) {
        const o = { x: side * root.x, y: root.y, z: root.z }
        const rel = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }
        // Far from the wing's reach, the distance to a ball round it will do.
        const reach = Math.hypot(rel.x, rel.y, rel.z) - size * 1.2
        if (reach > 0.02) {
            wing = Math.min(wing, reach)
            spines = Math.min(spines, reach)
            continue
        }
        const back = unit({ x: side * 0.08, y: -1, z: 0.05 })
        const up = unit({ x: -side * 0.15, y: 0, z: 1 })
        let normal = unit({
            x: back.y * up.z - back.z * up.y,
            y: back.z * up.x - back.x * up.z,
            z: back.x * up.y - back.y * up.x
        })
        if (normal.x * side < 0) normal = { x: -normal.x, y: -normal.y, z: -normal.z }
        const u = rel.x * back.x + rel.y * back.y + rel.z * back.z
        const v = rel.x * up.x + rel.y * up.y + rel.z * up.z
        const off = rel.x * normal.x + rel.y * normal.y + rel.z * normal.z - (0.12 * u * u) / size
        const flat = { x: u, y: v, z: 0 }
        const q = { x: u, y: v, z: off }
        let shape = polygon(u, v, outline)
        for (const bite of bites)
            shape = Math.max(shape, bite.r - Math.hypot(u - bite.x, v - bite.y))
        const near = fan.map((k) => curve(flat, k.from, k.bend, k.to, 0, 0))
        let panel = 0
        for (let k = 1; k + 1 < fan.length; k++)
            if (near[k] + near[k + 1] < near[panel] + near[panel + 1]) panel = k
        const across = near[panel] / (near[panel] + near[panel + 1] + 1e-6)
        const out = clamp(Math.hypot(u - wrist.x, v - wrist.y) / size / 0.3)
        const fold = 0.015 * out * (1 - Math.abs(2 * across - 1))
        const web = Math.max(shape, Math.abs(off - fold) - 0.0022) / 1.4
        const bone = (k: Bone) => curve(q, k.from, k.bend, k.to, k.ra, k.rb) / 1.1
        const knuckle = (Math.hypot(u - wrist.x, v - wrist.y, off) - 0.02) / 1.1
        const red = Math.min(
            bone(arm),
            bone(leading),
            bone(level),
            bone(falling),
            bone(low),
            knuckle
        )
        // Filleted into the spines well below their surfaces, so the crimson stays on top out to
        // their points, even where the march stops a little short of them.
        wing = Math.min(wing, smin(web, red + 0.004, 0.005))
        spines = Math.min(spines, red)
    }
    return { wing, spines }
}

function bearingOf(p: Vec, { height }: CloseHelm) {
    const y = p.y + 0.035
    const z = p.z - height * 0.45
    return { bearing: Math.atan2(y, z), reach: Math.hypot(y, z) }
}

const flameBack = (p: Vec, { height }: CloseHelm) =>
    (1.4 - Math.atan2(p.y + 0.035, p.z - height * 0.6)) * 0.25

function flameHull(p: Vec, helm: CloseHelm, scale: number): number {
    const x = Math.abs(p.x) / scale
    const y = flameBack(p, helm) / scale
    const rod = (ax: number, ay: number, bx: number, by: number, r: number) => {
        const t = clamp(
            ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)
        )
        return Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - r
    }
    const hull = smin(
        smin(rod(0, 0.02, 0.01, 0.23, 0.02), rod(0.03, 0.02, 0.07, 0.17, 0.018), 0.05),
        rod(0.045, 0.02, 0.08, 0.09, 0.016),
        0.05
    )
    return hull * scale
}

// How the flutes over a sleek crown taper to their tips: over `TAPER` times `BROW_TAPER` at the
// brow; and on the king, over `TAPER` times `FLAME_TAPER`, ending `FLAME_GAP` inside the outline
// round his flame. The two are matched by eye, so that a flute parted round the flame ends as
// those at the knights' brows do.
const TAPER = 0.035
const BROW_TAPER = 1.6
const FLAME_TAPER = 1.8
const FLAME_GAP = -0.024

function flutedCrown(p: Vec, helm: CloseHelm, king: boolean): number {
    const skin = sleekSkull(p, helm)
    if (skin > 0.03) return skin
    const { half, height } = helm
    const { bearing, reach } = bearingOf(p, helm)
    const lengthwise =
        clamp(((0.82 - bearing) * reach) / (TAPER * BROW_TAPER)) *
        clamp((p.z - height * 0.52) / (height * 0.1)) *
        (king ? clamp((flameHull(p, helm, 1.15) - FLAME_GAP) / (TAPER * FLAME_TAPER)) : 1)
    const turn = Math.atan2(p.x, p.z - height * 0.3)
    const round = Math.hypot(p.x, p.z - height * 0.3)
    const pitch = 0.2
    const k = clamp(Math.round(turn / pitch), -2, 2)
    const across = (turn - k * pitch) * round
    const thin = Math.abs(k) === 2
    const fade = thin ? 1 : 1 - smoothstep(half * 0.35, half * 0.7, Math.abs(p.x))
    // Where a flute fades out it sinks wholly below the skin, rather than lying flush along it,
    // where the blend with the skin would raise a faint ghost of it.
    const grown = lengthwise * fade
    const rise = k === 0 ? 0.009 : thin ? 0.0035 : 0.0055
    const stand = rise * grown - 0.005 * (1 - grown)
    const r = thin ? 0.0025 : 0.004
    return Math.hypot(across, skin + r) - r - stand
}

function sleekHelm(p: Vec, helm: CloseHelm, king: boolean): Hit[] {
    const { half, height } = helm
    const neck = height * 0.26
    const foot = Math.max(
        cone(p, { x: 0, y: 0, z: 0.012 }, half * 1.1, { x: 0, y: 0, z: neck }, half * 0.86),
        -p.z
    )
    const bare = smin(sleekSkull(p, helm), foot, 0.06)
    const { plate, hollow, edges, sight } = hingedPlate(p, helm, SLEEK_FACE)
    let shell = Math.min(bare, plate)
    const hubAt = { y: half * 0.05, z: height * 0.6 }
    const hub = ellipsoid(
        p,
        { x: Math.sign(p.x || 1) * half * 0.93, y: hubAt.y, z: hubAt.z },
        { x: 0.018, y: 0.032, z: 0.032 }
    )
    shell = smin(shell, radiatingRibs(p, helm, hubAt, SLEEK_RIBS), 0.004)
    shell = smin(shell, flutedCrown(p, helm, king), 0.003)
    const slots = breathingSlots(p, helm)
    const cut = Math.min(sight, slots)
    const rim = Math.max(Math.abs(p.z - 0.03) - 0.024, foot - 0.014)
    const face = rough(
        hit(Math.max(shell, -cut), opened(shell, cut, hollow) ? SHADOW : PLATE),
        p,
        0.0006
    )
    const hits = [face, hit(Math.max(Math.min(rim, edges, hub), -sight - TRIM_PROUD, -slots), TRIM)]
    if (king) {
        hits.push(hit(Math.max(flameCrest(p, helm, 1.15, SINUOUS), -sight), CREST))
        const { wing, spines } = dragonWings(
            p,
            { x: half * 0.93 + 0.014, y: hubAt.y, z: hubAt.z },
            0.45
        )
        hits.push(hit(wing, PLATE), hit(spines, TRIM))
    }
    return hits
}

function breathingSlots(p: Vec, helm: CloseHelm): number {
    const { half, height } = helm
    const ax = Math.abs(p.x) - 0.024
    const sx = ax - Math.round(ax / 0.025) * 0.025
    const rows = [height * 0.47, height * 0.37]
    const row = Math.abs(p.z - rows[0]) < Math.abs(p.z - rows[1]) ? 0 : 1
    const qx = Math.abs(sx) - 0.0058
    const qz = Math.abs(p.z - rows[row]) - 0.0105
    const slot = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)
    return Math.max(
        slot,
        0.016 - Math.abs(p.x),
        Math.abs(p.x) - half * (row === 0 ? 0.75 : 0.5),
        -skullOf(p, helm, 0.006)
    )
}

const SOLDIER_HELM: CloseHelm = { half: 0.19, height: 0.56 }
const KING_HELM: CloseHelm = { half: 0.2, height: 0.6 }

type HelmDesign = {
    hits: (p: Vec, of: CloseHelm) => Hit[]
    of: CloseHelm
    radius: number
    top: number
}

const HELM_DESIGNS = {
    stagSoldier: { hits: stagHelm, of: SOLDIER_HELM, radius: 0.3, top: 0.68 },
    stagKing: {
        hits: (p, of) => [...stagHelm(p, of), hit(sweepingAntlers(p, of.height * 0.9), CREST)],
        of: KING_HELM,
        radius: 0.6,
        top: 1.28
    },
    sleekSoldier: {
        hits: (p, of) => sleekHelm(p, of, false),
        of: SOLDIER_HELM,
        radius: 0.34,
        top: 0.78
    },
    sleekKing: { hits: (p, of) => sleekHelm(p, of, true), of: KING_HELM, radius: 0.62, top: 1.2 }
} satisfies Record<string, HelmDesign>

export type HelmName = keyof typeof HELM_DESIGNS

const tower: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.34
    if (reach > 0.05) return hit(reach, PLATE)
    let stone = drum(p, 0.28, 0, 0.66, 0.02)
    stone = Math.min(stone, drum(p, 0.31, 0.6, 0.08, 0.015))
    stone = Math.min(stone, drum(p, 0.31, 0, 0.06, 0.015))
    const angle = Math.atan2(p.y, p.x)
    const merlon = Math.abs((((angle / (2 * Math.PI)) * 8 + 8.25) % 1) - 0.5) < 0.22
    const parapet = Math.max(
        drum(p, 0.31, 0.6, merlon ? 0.2 : 0.12, 0.012),
        0.24 - Math.hypot(p.x, p.y)
    )
    stone = Math.min(
        Math.max(stone, -(0.24 - Math.hypot(p.x, p.y)) - (p.z > 0.62 ? 0 : 1)),
        parapet
    )
    if (stone < 0.01) {
        const course = (p.z * 14) % 1
        const block = ((angle / (2 * Math.PI)) * 12 + (Math.floor(p.z * 14) % 2) * 0.5 + 12) % 1
        stone +=
            0.004 * Math.max(clamp(1 - course / 0.08), clamp(1 - Math.min(block, 1 - block) / 0.04))
        stone = weathered(stone, p, 0.003)
    }
    return hit(stone, PLATE)
}

function block(p: Vec, half: Vec, bottom: number, round: number): number {
    const qx = Math.abs(p.x) - half.x + round
    const qy = Math.abs(p.y) - half.y + round
    const qz = Math.abs(p.z - bottom - half.z) - half.z + round
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0))
    return outside + Math.min(Math.max(qx, qy, qz), 0) - round
}

const column: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.42
    if (reach > 0.05) return hit(reach, PLATE)
    const rho = Math.hypot(p.x, p.y)
    const plinth = block(p, { x: 0.27, y: 0.27, z: 0.04 }, 0, 0.012)
    const abacus = drum(p, 0.235, 0.9, 0.05, 0.012)
    const t = clamp((p.z - 0.1) / 0.75)
    const flutes = Math.max(0, Math.cos(Math.atan2(p.y, p.x) * 16)) ** 2 * 0.012
    const shaft = Math.max(rho - (0.19 - 0.025 * t) + flutes, 0.1 - p.z, p.z - 0.86)
    const echinus = Math.max(
        rho - (0.17 + 0.07 * clamp((p.z - 0.84) / 0.06) ** 0.7),
        0.84 - p.z,
        p.z - 0.905
    )
    let marble = Math.min(plinth, shaft, abacus, echinus)
    marble = weathered(marble, p, 0.0012)
    const gold = Math.min(
        torus(p, 0.095, 0.2, 0.022),
        torus(p, 0.83, 0.172, 0.016),
        torus(p, 0.95, 0.215, 0.018)
    )
    return nearest(hit(marble, PLATE), hit(gold, TRIM))
}

type PillarSword = {
    hilt: Vec
    along: Vec
    edge: Vec
    flat: Vec
    length: number
    width: number
    thick: number
    point: number
    taper: number
    quillons: number
    bow: Vec
    slump: Vec
}

type SwordRing = {
    count: number
    phase: number
    at: number
    shortest: number
    tallest: number
    width: number
    gather: number
}

type Mound = {
    radius: number
    height: number
    core: number
    smooth: number
    flare: number
    swell: number
    pool: number
}

export type SwordPillarRecipe = {
    mound: Mound
    spiral: number
    turn: number
    broadness: number
    thickness: number
    point: number
    taper: number
    quillons: number
    fused: number
    scorched: number
    bend: number
    rings: SwordRing[]
}

function cross(a: Vec, b: Vec): Vec {
    return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

function normal(v: Vec): Vec {
    const length = Math.hypot(v.x, v.y, v.z)
    return { x: v.x / length, y: v.y / length, z: v.z / length }
}

function moundHeight(mound: Mound, r: number): number {
    return mound.height * Math.sqrt(Math.max(0, 1 - (r / mound.radius) ** 2))
}

function pillarSwords(recipe: SwordPillarRecipe): PillarSword[] {
    return recipe.rings.flatMap((ring, g) =>
        Array.from({ length: ring.count }, (_, k) => {
            const n = g * 32 + k
            const around =
                ((k + ring.phase + (random(41, n) - 0.5) * 0.4) / Math.max(1, ring.count)) *
                2 *
                Math.PI
            const out = { x: Math.cos(around), y: Math.sin(around), z: 0 }
            const round = { x: -out.y, y: out.x, z: 0 }
            const at = ring.at * (0.9 + random(43, n) * 0.2)
            const length = ring.shortest + random(61, n) * (ring.tallest - ring.shortest)
            const hilt = { x: out.x * at, y: out.y * at, z: 0 }
            const reaches = around + recipe.spiral * length * (0.85 + random(71, n) * 0.3)
            const inward = at * (1 - ring.gather * (0.6 + random(73, n) * 0.8))
            const tip = { x: Math.cos(reaches) * inward, y: Math.sin(reaches) * inward }
            const sweep = { x: tip.x - hilt.x, y: tip.y - hilt.y }
            const sweeping = Math.hypot(sweep.x, sweep.y)
            const bowed = at > 0 && sweeping > 0 ? (-recipe.bend * length) / sweeping : 0
            const bow = { x: sweep.x * bowed, y: sweep.y * bowed, z: 0 }
            const leant = { x: sweep.x - bow.x, y: sweep.y - bow.y }
            const rise = Math.sqrt(Math.max(0.01, length * length - leant.x ** 2 - leant.y ** 2))
            const along = normal({
                x: leant.x + (random(47, n) - 0.5) * 0.04,
                y: leant.y + (random(53, n) - 0.5) * 0.04,
                z: rise
            })
            const twist = (random(59, n) - 0.5) * 2 * recipe.turn
            const facing = {
                x: round.x * Math.cos(twist) + out.x * Math.sin(twist),
                y: round.y * Math.cos(twist) + out.y * Math.sin(twist),
                z: 0
            }
            const flat = normal(cross(along, facing))
            const broad = random(67, n)
            const width = ring.width * (1 + (broad * 2 - 1) * recipe.broadness)
            const sunk = recipe.quillons > 0 ? 0.01 : 0.04
            return {
                hilt: { ...hilt, z: moundHeight(recipe.mound, at) - sunk },
                along,
                edge: cross(flat, along),
                flat,
                length,
                width,
                thick: width * recipe.thickness,
                point: width * recipe.point * (1.2 - broad * 0.4),
                taper: recipe.taper * (1.6 - broad * 1.2),
                quillons: ring.width * recipe.quillons,
                bow,
                slump: normal({
                    x: along.x - out.x * (along.x * out.x + along.y * out.y + recipe.mound.flare),
                    y: along.y - out.y * (along.x * out.x + along.y * out.y + recipe.mound.flare),
                    z: along.z
                })
            }
        })
    )
}

function pillarSword(p: Vec, sword: PillarSword) {
    const from = { x: p.x - sword.hilt.x, y: p.y - sword.hilt.y, z: p.z - sword.hilt.z }
    const run = clamp(
        (from.x * sword.along.x + from.y * sword.along.y + from.z * sword.along.z) / sword.length
    )
    const o = {
        x: from.x - sword.bow.x * run * run,
        y: from.y - sword.bow.y * run * run,
        z: from.z
    }
    const a = o.x * sword.along.x + o.y * sword.along.y + o.z * sword.along.z
    const b = o.x * sword.edge.x + o.y * sword.edge.y + o.z * sword.edge.z
    const c = o.x * sword.flat.x + o.y * sword.flat.y + o.z * sword.flat.z
    const L = sword.length
    const width = sword.width
    const toPoint = Math.max(0, L - a)
    const up = clamp(a / L)
    const pointing = Math.min(1, toPoint / sword.point)
    const half = width * (1 - sword.taper * up) * pointing * (1.4 - 0.4 * pointing) + 0.002
    const thick = sword.thick * (1 - 0.45 * up) * Math.min(1, toPoint / (sword.point * 1.5)) + 0.001
    const bevel = half * 0.45
    const flats = Math.max(
        Math.abs(c) - thick,
        ((Math.abs(b) - half) * thick + Math.abs(c) * bevel) / Math.hypot(thick, bevel)
    )
    const across = half * 0.25
    const depth = thick * 0.45
    const bore = (across * across + depth * depth) / (2 * depth)
    const channel = Math.hypot(b, Math.abs(c) - (thick - depth + bore)) - bore
    const running = clamp((toPoint - sword.point * 1.2) / 0.08) * clamp(a / 0.04)
    const cut = -channel - (1 - running) * 0.03
    const section = Math.max(flats, cut)
    const grooved = cut > flats
    // The bow stretches space, so distances are taken shorter to march safely.
    const safe = 0.8 / (1 + (2 * Math.hypot(sword.bow.x, sword.bow.y)) / L)
    const blade = Math.max(section, -a, a - L) * safe
    if (sword.quillons === 0) return { blade, grooved, guard: 1e3 }
    const outward = Math.min(1, Math.abs(b) / sword.quillons)
    const bar =
        Math.hypot(Math.max(Math.abs(b) - sword.quillons, 0), c, a + 0.014) -
        (0.017 - 0.006 * outward)
    const knob = Math.hypot(Math.abs(b) - sword.quillons, c, a + 0.014) - 0.02
    const grip = Math.max(Math.hypot(b, c) - 0.016, a + 0.02, -a - 0.15)
    return { blade, grooved, guard: Math.min(bar, knob, grip) * 0.8 }
}

function meltedRun(p: Vec, sword: PillarSword, swell: number, stop: number): number {
    const o = { x: p.x - sword.hilt.x, y: p.y - sword.hilt.y, z: p.z - sword.hilt.z }
    const floor = sword.hilt.z / sword.slump.z
    const a = o.x * sword.slump.x + o.y * sword.slump.y + o.z * sword.slump.z
    const depth = floor * stop
    const fall = clamp(Math.min(-a, depth) / floor)
    const half = sword.width * swell * (1.1 + 0.5 * fall)
    const thick = sword.thick * swell * (2 + 2.5 * fall)
    const off = {
        x: o.x - sword.slump.x * a,
        y: o.y - sword.slump.y * a,
        z: o.z - sword.slump.z * a
    }
    const b = (off.x * sword.edge.x + off.y * sword.edge.y + off.z * sword.edge.z) / half
    const c = (off.x * sword.flat.x + off.y * sword.flat.y + off.z * sword.flat.z) / thick
    const across = (Math.hypot(b, c) - 1) * thick
    const beyond = -a - depth
    const run = beyond > 0 ? Math.hypot(beyond, Math.max(across, 0)) : across
    return Math.max(run, a - 0.03) * 0.8
}

export function swordPillarOf(recipe: SwordPillarRecipe): Field {
    const swords = pillarSwords(recipe)
    const { mound } = recipe
    const top =
        Math.max(...swords.map((sword) => sword.hilt.z + sword.along.z * sword.length)) + 0.05
    const reach = swords.map((sword) => sword.length + Math.hypot(sword.bow.x, sword.bow.y) + 0.1)
    const spread = Math.max(
        mound.radius * 1.2,
        ...swords.flatMap((sword) =>
            [
                Math.hypot(
                    sword.hilt.x - (sword.slump.x * sword.hilt.z) / sword.slump.z,
                    sword.hilt.y - (sword.slump.y * sword.hilt.z) / sword.slump.z
                ),
                Math.hypot(
                    sword.hilt.x + sword.along.x * sword.length + sword.bow.x,
                    sword.hilt.y + sword.along.y * sword.length + sword.bow.y
                )
            ].map((r) => r + sword.width * 2.4 * mound.swell)
        )
    )
    const runs = swords.filter((sword) => Math.hypot(sword.hilt.x, sword.hilt.y) > 0)
    const below = Math.max(...swords.map((sword) => sword.hilt.z)) + 0.08
    return (p) => {
        const bound = Math.max(Math.hypot(p.x, p.y) - spread, p.z - top)
        if (bound > 0.05) return hit(bound, PLATE)
        let melt = ellipsoid(
            p,
            { x: 0, y: 0, z: 0 },
            {
                x: mound.radius * mound.core,
                y: mound.radius * mound.core,
                z: mound.height * mound.core
            }
        )
        if (p.z < below) {
            const stop = mound.pool > 0 ? 0.7 : 1
            for (const sword of runs)
                melt = smin(melt, meltedRun(p, sword, mound.swell, stop), mound.smooth)
            if (mound.pool > 0) {
                const pool = ellipsoid(
                    p,
                    { x: 0, y: 0, z: 0 },
                    {
                        x: mound.radius * mound.pool,
                        y: mound.radius * mound.pool,
                        z: mound.height * 0.3
                    }
                )
                melt = smin(melt, pool, mound.smooth)
            }
        }
        melt = weathered(melt, p, 0.002)
        let blades = 1e3
        let grooved = false
        let guards = 1e3
        for (let k = 0; k < swords.length; k++) {
            const sword = swords[k]
            const near = Math.hypot(p.x - sword.hilt.x, p.y - sword.hilt.y, p.z - sword.hilt.z)
            if (near - reach[k] > Math.min(blades, guards)) continue
            const part = pillarSword(p, sword)
            if (part.blade < blades) {
                blades = part.blade
                grooved = part.grooved
            }
            guards = Math.min(guards, part.guard)
        }
        if (guards < blades && guards < melt) return hit(guards, CREST)
        const fused = recipe.fused > 0 ? smin(melt, blades, recipe.fused) : Math.min(melt, blades)
        const by = clamp((melt - blades) / recipe.scorched)
        return {
            distance: fused,
            material: PLATE,
            blend: { material: grooved ? CREST : TRIM, by }
        }
    }
}

const swordPillar = swordPillarOf({
    mound: {
        radius: 0.26,
        height: 0.12,
        core: 0.8,
        smooth: 0.035,
        flare: 0.1,
        swell: 1.5,
        pool: 1.05
    },
    spiral: 2.3,
    turn: 0.6,
    broadness: 0.45,
    thickness: 0.25,
    point: 3.2,
    taper: 0.2,
    quillons: 0,
    fused: 0.06,
    scorched: 0.12,
    bend: 0.1,
    rings: [
        { count: 1, phase: 0, at: 0, shortest: 0.85, tallest: 0.85, width: 0.045, gather: 0 },
        {
            count: 4,
            phase: 0,
            at: 0.0975,
            shortest: 0.72,
            tallest: 0.84,
            width: 0.042,
            gather: 0.05
        },
        {
            count: 6,
            phase: 0.5,
            at: 0.1755,
            shortest: 0.62,
            tallest: 0.77,
            width: 0.04,
            gather: 0.05
        },
        {
            count: 8,
            phase: 0.25,
            at: 0.247,
            shortest: 0.54,
            tallest: 0.68,
            width: 0.038,
            gather: 0.05
        }
    ]
})

export type PieceShape = { field: Field; radius: number; top: number }

function grown(field: Field, by: number): Field {
    return (p) => {
        const hit = field({ x: p.x / by, y: p.y / by, z: p.z / by })
        return {
            ...hit,
            distance: hit.distance * by,
            relief: hit.relief === undefined ? undefined : hit.relief * by
        }
    }
}

// The helms are modelled with a king's foot 0.475 of a square across and grown so that it stands 0.7
// across, bold enough to read beside the pillars. A soldier is grown with its king, so the two keep
// their sizes to each other.
const HELM_GROWTH = 0.7 / 0.475

function helm(field: Field, radius: number, top: number): PieceShape {
    return {
        field: grown(field, HELM_GROWTH),
        radius: radius * HELM_GROWTH,
        top: top * HELM_GROWTH
    }
}

type Marking = (bare: (p: Vec) => Hit[], helm: CloseHelm) => (hits: Hit[], p: Vec) => Hit[]

function markedHelm(name: HelmName, marking: Marking): PieceShape {
    const { hits, of, radius, top }: HelmDesign = HELM_DESIGNS[name]
    const mark = marking((p) => hits(p, of), of)
    return helm(
        (p) => {
            const reach = Math.max(Math.hypot(p.x, p.y) - radius, p.z - top)
            if (reach > 0.05) return hit(reach, PLATE)
            return nearest(...mark(hits(p, of), p))
        },
        radius,
        top
    )
}

export function weatheredHelm(name: HelmName, seed: number): PieceShape {
    const weathering = weatheringOf(seed)
    return markedHelm(name, () => (hits, p) => hits.map((found) => tarnished(found, p, weathering)))
}

// Preview only: a helm scarred as `seed` lays it, set aside for the gentler weathering but kept
// to be judged again.
export function scarredHelm(name: HelmName, seed: number): PieceShape {
    return markedHelm(name, (bare, of) => {
        const scars = scarsOn(bare, of, seed)
        return (hits, p) => battered(hits, p, scars)
    })
}

export const TOWER: PieceShape = { field: tower, radius: 0.34, top: 0.84 }
export const COLUMN: PieceShape = { field: column, radius: 0.42, top: 0.96 }
// The thicket is grown to fill its square, its melted foot reaching nearly to the square's edges,
// where the slimmer stone tower and marble column stand clear of theirs: 0.95 of the square across.
export const THICKET: PieceShape = { field: grown(swordPillar, 1.52), radius: 0.7, top: 1.83 }
