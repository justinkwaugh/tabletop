// The pieces: close helms of plate for two sides, after a painting of a stag-crested knight and
// a dragon-crested one. Each has a face plate hung on hinges at the temples, the sight a pit above
// it. The stag side's are bright steel, angular, the plate drawn to a jutting prow and rimmed in
// gold, a broad comb over the skull; its king's helm carries antlers. The dragon side's are black
// and rounder, the plate close over the face and edged in crimson, horns sweeping back and a
// short neck guard laced in crimson behind; its king's helm spreads bat wings. Every helm stands on a heavy gorget, which is what meets another piece
// in a slam. The Labyrinths' pillars are small stone towers, or, in the throne room, columns of
// black marble and gold or swords fused by a dragon's fire.
//
// Piece space is in cell widths: x to the right on screen, y towards the viewer, z up. Only the
// /looks page runs this; `pnpm run render-looks` saves what it draws.
import { clamp, fractal3, noise3, random, smoothstep, type Vec } from './noise.js'
import { smin, torus, type Field, type Hit } from './pieceLight.js'

// Each side's materials, by role: the helm's plate, its trim, its crest, the dark inside, the
// bare steel a cut lays open, and the dull steel of tarnish and scuffing, as the catalog orders
// each side's list.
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

// The marks of battle on one helm: cuts, where a blade glanced off and scored the plate to the
// bright steel, deepest where it bit and thinning as it slid; and dents, where a blow landed full.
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

// A helm's marks, laid by `seed` on the plate of its bare `helm`, found along bearings out from the
// middle of its skull. Only sound plate is marked, never the trim, the sight or a crest.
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
    // A way out from the middle where blows land: the face and brow and the sides, seldom the
    // back, which a knight keeps from his foe, and above the gorget.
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
        // Slide across the surface: turn the bearing through a short arc in a random way.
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

// A hit marked by a helm's scars: its surface carved by the cuts and pressed in by the dents, and
// shading to bare steel down in a cut.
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

// A helm's weathering, gentler than its scars: the plate dulled in soft patches of tarnish where
// it has gone unpolished, and scuffed in fine streaks, each set running its own way, as a blade's
// glancing or a fall's scrape leaves it. Every helm has its own, laid by `seed`.
type Streaks = { along: Vec; across: Vec; depth: Vec; grain: Noise; gather: Noise }
type Noise = (x: number, y: number, z: number) => number
type Weathering = { tarnish: Noise; streaks: Streaks[] }

function weatheringOf(seed: number): Weathering {
    const draw = (k: number) => random(seed, 300 + k)
    const streaks = [0, 1].map((k): Streaks => {
        // Running round the helm more than up it, as a glancing blow or a scrape along the
        // ground would.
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

// A plate's hit weathered: shading towards the dull, worn steel in the tarnish and along the
// scuffs, the scuffs also pressed in a hair, in relief only.
// How heavily a helm is weathered: where its tarnish and scuffs begin and are full, as measures of
// their noise; how far they shade to the worn steel; and how deep the scuffs are pressed.
type Wear = {
    patch: [number, number]
    gather: [number, number]
    line: [number, number]
    patchBy: number
    scuffBy: number
    press: number
}
export const WEAR = {
    gentle: {
        patch: [0.5, 0.78],
        gather: [0.5, 0.7],
        line: [0.68, 0.85],
        patchBy: 0.3,
        scuffBy: 0.35,
        press: 0.00015
    },
    medium: {
        patch: [0.45, 0.74],
        gather: [0.45, 0.66],
        line: [0.64, 0.82],
        patchBy: 0.48,
        scuffBy: 0.58,
        press: 0.00022
    },
    strong: {
        patch: [0.4, 0.7],
        gather: [0.4, 0.62],
        line: [0.6, 0.8],
        patchBy: 0.65,
        scuffBy: 0.8,
        press: 0.0003
    }
} satisfies Record<string, Wear>

function tarnished(found: Hit, p: Vec, { tarnish, streaks }: Weathering, wear: Wear): Hit {
    if (found.material !== PLATE || found.distance > 0.01) return found
    const patch = smoothstep(...wear.patch, tarnish(p.x * 6, p.y * 6, p.z * 6))
    let scuff = 0
    // Roughly the way the helm's surface faces, out from the middle of its skull.
    const facing = unit({ x: p.x, y: p.y, z: p.z - 0.33 })
    for (const { along, across, depth, grain, gather } of streaks) {
        // Long along the stroke and fine across it, and gathered where the helm took the scrape.
        // Changing slowly through the plate's depth, so that a streak runs on where the surface
        // curves through it rather than chopping into dashes, yet breaks up where the surface
        // lies along it, rather than spreading into a broad smear.
        const line = grain(dotted(p, along) * 4, dotted(p, across) * 220, dotted(p, depth) * 25)
        const where = smoothstep(...wear.gather, gather(p.x * 5, p.y * 5, p.z * 5))
        // Each streak is a thin slab across the stroke, cut by the surface. Where the surface faces
        // across the stroke the slab lies along it, and the cut closes round into a ring; and
        // where it faces along the stroke the streak runs the wrong way. They fade out in both.
        const glancing =
            (1 - smoothstep(0.4, 0.7, Math.abs(dotted(facing, across)))) *
            (1 - smoothstep(0.5, 0.8, Math.abs(dotted(facing, along))))
        scuff = Math.max(scuff, smoothstep(...wear.line, line) * where * glancing)
    }
    const by = Math.max(patch * wear.patchBy, scuff * wear.scuffBy)
    if (by < 0.005) return found
    return {
        ...found,
        relief: (found.relief ?? 0) - scuff * wear.press,
        blend: { material: WORN, by }
    }
}

// A helm's hits battered by its scars: the plate and its trim, not its crest.
function battered(hits: Hit[], p: Vec, scars: Scars): Hit[] {
    return hits.map((found) => (found.material === CREST ? found : scarred(found, p, scars)))
}

// A cylinder standing on the board, `radius` round and `height` tall, its edges rounded by
// `round`.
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

// A cone along a bent path: from `a` through `m` to `b`, tapering from `ra` to `rb`.
function bent(p: Vec, a: Vec, m: Vec, b: Vec, ra: number, rb: number): number {
    const rm = (ra + rb) / 2
    return Math.min(cone(p, a, ra, m, rm), cone(p, m, rm, b, rb))
}

// A cone along a smooth curve: the quadratic from `a` towards `c` and on to `b`, tapering from
// `ra` to `rb`, evenly or, the greater `ease`, the more of its narrowing left to its end.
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

// A close helm's shell: the skull an egg over the brow, narrowing to the neck and flaring out
// again into a heavy gorget round its foot, which is what meets another piece in a slam.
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

// A comb arcing over the skull from brow to nape, wedge-shaped in section: broad where it meets
// the skull, narrowing to an edge `rise` above it. At the brow it rises out of the skull from
// nothing, from `from` up over `fade`, rather than ending sheer, which would cast a sharp sliver
// of shadow down the skull beside it.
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

// Antlers in a tall crescent from each temple: the beam runs out low and curves up, its tip
// turning in. One tine rises nearly upright from the top of the beam close by the head; the other
// three spring from the crescent's outer side, striking outward and hooking up at their points.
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
        // A tine runs straight to a knuckle, where it turns sharply into its main bend.
        const tine = (from: Vec, knuckle: Vec, toward: Vec, to: Vec, r: number) => {
            const rk = r * 0.75
            d = smin(d, cone(p, from, r, knuckle, rk), 0.012)
            d = smin(d, curve(p, knuckle, toward, to, rk, 0.004), 0.006)
        }
        // Close by the head, rising straight and then bowing out.
        tine(
            s(0.2, -0.04, -0.04),
            s(0.19, -0.03, 0.1),
            s(0.2, -0.02, 0.22),
            s(0.28, -0.01, 0.32),
            0.024
        )
        // Each striking out from the crescent, climbing `lift` for each unit out, to a knuckle,
        // then turning up through a bend gentler than a right angle, its upturned part no longer
        // than its outward run: the lowest longest and the most nearly level, the highest short
        // and climbing from the start.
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

// Bat wings with a web: from each side a spar sweeps up and out to the wrist, four fingers fan
// from it to sharp points, and the web between them is bitten into sharp scallops.
function webbedWings(p: Vec, root: Vec, size: number): { web: number; bones: number } {
    let web = 1e3
    let bones = 1e3
    const spread = 0.42
    const lean = 0.5
    const sweep = 0.5
    for (const side of [-1, 1]) {
        let e1 = { x: side * Math.cos(spread), y: 0, z: Math.sin(spread) }
        let e2 = { x: 0, y: -Math.sin(lean), z: Math.cos(lean) }
        const k = e2.x * e1.x + e2.y * e1.y + e2.z * e1.z
        e2 = { x: e2.x - k * e1.x, y: e2.y - k * e1.y, z: e2.z - k * e1.z }
        const l2 = Math.hypot(e2.x, e2.y, e2.z)
        e2 = { x: e2.x / l2, y: e2.y / l2, z: e2.z / l2 }
        // Swept back about the upright, so that no turn of the piece shows both wings edge on.
        const c = Math.cos(-side * sweep)
        const sn = Math.sin(-side * sweep)
        const swept = (v: Vec): Vec => ({ x: v.x * c - v.y * sn, y: v.x * sn + v.y * c, z: v.z })
        e1 = swept(e1)
        e2 = swept(e2)
        const n = {
            x: e1.y * e2.z - e1.z * e2.y,
            y: e1.z * e2.x - e1.x * e2.z,
            z: e1.x * e2.y - e1.y * e2.x
        }
        const o = { x: side * root.x, y: root.y, z: root.z }
        const d = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }
        const a = (d.x * e1.x + d.y * e1.y + d.z * e1.z) / size
        const b = (d.x * e2.x + d.y * e2.y + d.z * e2.z) / size
        // Cupped, the web bowing back the further out it reaches, the bones bowing with it.
        const cup = (pa: number, pb: number) => side * size * 0.14 * (pa * pa + 0.3 * pb * pb)
        const off = (d.x * n.x + d.y * n.y + d.z * n.z - cup(a, b)) / 1.15
        const at = (pa: number, pb: number) => ({
            x: o.x + (e1.x * pa + e2.x * pb) * size + n.x * cup(pa, pb),
            y: o.y + (e1.y * pa + e2.y * pb) * size + n.y * cup(pa, pb),
            z: o.z + (e1.z * pa + e2.z * pb) * size + n.z * cup(pa, pb)
        })
        const wrist: [number, number] = [0.42, 0.62]
        const tips: [number, number][] = [
            [0.66, 1.02],
            [1.02, 0.86],
            [1.16, 0.48],
            [0.98, 0.12]
        ]
        let flat = polygon(a, b, [[0, -0.04], [0.06, 0.3], wrist, ...tips, [0.36, -0.06]])
        // Sharp scallops: arcs bitten between each pair of tips, and between the last tip and the
        // body.
        const bites: [number, number][] = [
            [0.98, 1.12],
            [1.26, 0.76],
            [1.24, 0.22],
            [0.7, -0.14]
        ]
        bites.forEach(([ca, cb], i) => {
            const from = i < tips.length ? tips[i] : tips[tips.length - 1]
            const to = i + 1 < tips.length ? tips[i + 1] : [0.36, -0.06]
            const r = Math.hypot(from[0] - ca, from[1] - cb) * 0.98
            void to
            flat = Math.max(flat, -(Math.hypot(a - ca, b - cb) - r))
        })
        web = Math.min(web, Math.hypot(Math.max(flat, 0) * size, off) - 0.006)
        // The bones lie in the web, standing just proud of it as ridges.
        const r = 0.014
        bones = Math.min(
            bones,
            cone(p, at(0, 0), r * 1.6, at(...wrist), r * 1.2),
            ...tips.map((tip) =>
                bent(
                    p,
                    at(...wrist),
                    at((wrist[0] + tip[0]) / 2, (wrist[1] + tip[1]) / 2),
                    at(...tip),
                    r * 0.8,
                    0.009
                )
            ),
            ellipsoid(p, at(...wrist), { x: r * 1.6, y: r * 1.6, z: r * 1.6 }),
            // A hooked claw at the wrist.
            cone(p, at(...wrist), r * 0.9, at(wrist[0] - 0.06, wrist[1] + 0.16), 0.002)
        )
    }
    return { web, bones }
}

// A face plate hung on hinges at the temples, standing `jut` beyond the skull's front down its
// middle and drawn back to the skull at its sides: to a sharp prow, or `rounded` over; its top
// edge, the sight's lower lip, `slit` up the helm at the middle and rising `rise` for each unit
// out to the sides; its edges trimmed in a band `piping` wide; the sight above it `opening` tall.
// The height of the face plate's lower edge `x` out from the middle.
function chinOf({ half, height }: CloseHelm, x: number): number {
    return height * (0.21 + (0.2 * Math.abs(x)) / half)
}

type FacePlate = {
    jut: number
    rounded: boolean
    slit: number
    rise: number
    piping: number
    opening: number
}

// The plate, a shell standing off the face so that the sight above its top edge opens into a pit
// behind it; whether a point lies in that hollow; the edges a trim is laid along, all round its
// outline; the sight cut on into the skull at the sides, where the plate lies close; and the
// hinges' bosses.
// How far the trim stands proud of the sight's floor where the two meet.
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
    const swell = face.jut * (face.rounded ? out * (2 - out) : out) * clamp(p.y / (half * 0.6))
    const body = (skullOf(p, helm, 0.012) - swell) / 1.6
    // The back edge sweeps forward from the hinge down to the chin.
    const back = (half * 0.15 + (hinge - p.z) * 0.35 - p.y) * 0.94
    // The lower edge comes to a point under the prow and rises to either side, so that it ends
    // above where the gorget swells out beneath it, and shows its trim all along.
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
    rounded: false,
    slit: 0.64,
    rise: 0.08,
    piping: 0.012,
    opening: 0.03
}
const DRAGON_FACE: FacePlate = {
    jut: 0.035,
    rounded: true,
    slit: 0.64,
    rise: 0.05,
    piping: 0.006,
    opening: 0.03
}

// The stag's helm: a close helm of bright steel, a broad comb over the skull. Its face plate is
// drawn to a sharp prow jutting out beyond the skull, its top edge rimmed in gold, the sight a pit
// behind it, and it hangs on gold hinges at the temples.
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

// The dragon's helm: the close helm in gunmetal, rounder than the stag's, its face plate rounded
// close over the face, the sight a pit above it, hung on hinges at the temples, and a short neck
// guard of two lames round the back. Crimson is kept to edges, so that it outlines the forms
// rather than striping them: a fine line round the face plate's whole outline, along the lames'
// lower edges and round the gorget's foot.
function dragonHelm(p: Vec, helm: CloseHelm): Hit[] {
    const { half, height } = helm
    const { plate, hollow, edges, sight, hinges } = hingedPlate(p, helm, DRAGON_FACE)
    let shell = Math.min(closeShell(p, helm), plate)
    // The neck guard: two lames flaring out behind and at the sides, above the gorget.
    let lameEdges = 1e3
    const behind = p.y - half * 0.2
    for (let k = 0; k < 2; k++) {
        const top = height * (0.5 - k * 0.12)
        const bottom = top - height * 0.13
        const lame = cone(
            p,
            { x: 0, y: -0.01, z: bottom },
            half * (1.2 + k * 0.1),
            { x: 0, y: -0.01, z: top },
            half * (1.04 + k * 0.08)
        )
        shell = Math.min(shell, Math.max(lame, behind))
        lameEdges = Math.min(
            lameEdges,
            Math.max(Math.abs(p.z - bottom - 0.005) - 0.005, lame - 0.003, behind)
        )
    }
    const rim = Math.max(Math.abs(p.z - 0.014) - 0.008, closeShell(p, helm) - 0.006)
    return [
        rough(
            hit(Math.max(shell, -sight), opened(shell, sight, hollow) ? SHADOW : PLATE),
            p,
            0.0008
        ),
        hit(Math.max(Math.min(rim, lameEdges, edges, hinges), -sight - TRIM_PROUD), TRIM)
    ]
}

const unit = (v: Vec): Vec => {
    const l = Math.hypot(v.x, v.y, v.z)
    return { x: v.x / l, y: v.y / l, z: v.z / l }
}

// The sleek helm's skull, drawn out behind into a streamlined egg, and drawn forward over the
// visor to a blunt point, as the face plate below is to a sharper one.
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

// Its sight a little taller than the stag's, the plate's edge lowered to open it.
const SLEEK_FACE: FacePlate = {
    jut: 0.08,
    rounded: false,
    slit: 0.6,
    rise: 0.1,
    piping: 0.005,
    opening: 0.042
}

// Ribs standing proud of the skull's sides, radiating back from the hinge's boss like the vanes of
// a wing: each the band of skin within `width` of a ray from the boss, tapering as it runs out and
// sinking back into the skin at its end, and as it climbs towards the crown, rather than ending
// sheer.
// How the ribs stand: `reach` times their usual length, standing `stand` proud, `width` wide at
// the boss, sinking into the skull as they near the crown from `crown` of the half width out.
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
        // Narrowing to a point as it sinks, rather than ending in a rounded stub.
        const width = ribs.width * (1 - along) ** 0.7
        const height = ribs.stand * (1 - along * along) * crown
        d = Math.min(d, Math.max(ray - width, 0.035 - (y * by + z * bz), skin - height))
    }
    return Math.max(d, -skin - 0.01) / (1 + ribs.stand * 20)
}

// A fiery crest's design, drawn flat in the measures across the skull and back over it from the
// brow: a `core` lying on the forehead, an ellipse at `x`, `y`, `rx` across and `ry` back; the
// licks streaming from it, each a curve from `a` towards `m` and on to `b`, narrowing from `ra` to
// `rb`, those `mirror`ed drawn on both sides; and its `cup`, the foot gathered off the visor's
// edge, rounded `round` across the middle, its sides rising `slope` steeply from it.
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

// Three tall tongues, each wavering twice as it rises, as a candle's flame does in a draught. Its
// foot is gathered gently, a broad rounded base whose sides rise softly off the visor.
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

// A fiery crest on the brow, in low relief as a sculptor would lay it, of the given design, drawn
// `scale` times its size. It is raised from the skin, highest at its root and thinning towards
// the licks' points.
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

// Dragon wings, clean and stylised, set on the visor's hinge and swept back along the helm's sides,
// standing nearly upright. A short arm bows back from the hinge and forward again to the wrist,
// where the wing kinks into its long, thick leading spine, arching up and over to its point far
// behind. Three more spines fan back from the wrist, level, falling and falling steeply, and the
// web spans them, its trailing edge bitten into scallops between their points and the lesser
// points between them. The web is no flat sheet: it cups out from the helm the further back it
// reaches, and each panel between two spines is furled, rising to a fold midway between them that
// runs out to its lesser point. The web meets the spines, the arm and the knuckle at the wrist in a
// fillet, so they, in crimson, grow out of it.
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
    // The trailing edge, from the leading spine's point to the tail running down behind the hinge.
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
    // A scallop between each pair of points along the trailing edge: a disc through both, standing
    // beyond the edge, so that it bites an arc a third as deep as half the span.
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
    // The spines in turn round from the leading one to the arm, each panel between two of them.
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
        // Cupped out from the helm the further back it reaches.
        const off = rel.x * normal.x + rel.y * normal.y + rel.z * normal.z - (0.12 * u * u) / size
        const flat = { x: u, y: v, z: 0 }
        const q = { x: u, y: v, z: off }
        let shape = polygon(u, v, outline)
        for (const bite of bites)
            shape = Math.max(shape, bite.r - Math.hypot(u - bite.x, v - bite.y))
        // The furl: across the panel the point lies in, the web rises from each spine to a fold
        // midway between them, growing from nothing at the wrist. The panel is the one between
        // the two neighbouring spines nearest the point, so that the troughs follow the spines'
        // curves exactly.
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

// Preview only: ways to dress the dark knights' crowns and pierce their face plates, to be judged.
export type Crown = 'bare' | 'fluted' | 'flutedAll'
export type Vents = 'round' | 'slots'
let crownTried: Crown = 'bare'
let ventsTried: Vents = 'slots'
let bandTried = false
export function tryCrown(crown: Crown, vents: Vents, band: boolean) {
    crownTried = crown
    ventsTried = vents
    bandTried = band
}

// Where a sleek skull's brow plate ends, as a bearing round the skull from straight up towards
// the face: furthest back over the middle, sweeping forward and down to the temples, so that its
// edge comes to a point over the crown. The king's lies further back, behind his flame.
function browEdge(x: number, { half }: CloseHelm, king: boolean): number {
    return (king ? 0.15 : 0.4) + 0.8 * (Math.abs(x) / half)
}

// The bearing of a point round a sleek skull from straight up, towards the face, and its reach
// out from the line the bearing turns about.
function bearingOf(p: Vec, { height }: CloseHelm) {
    const y = p.y + 0.035
    const z = p.z - height * 0.45
    return { bearing: Math.atan2(y, z), reach: Math.hypot(y, z) }
}

// The crown plate, laid over a sleek skull behind its brow and standing a little proud of it,
// overlapping the brow with a rolled lip along its pointed front edge.
function crownPlate(p: Vec, helm: CloseHelm, king: boolean): number {
    const skin = sleekSkull(p, helm)
    if (skin > 0.03) return skin
    const { bearing, reach } = bearingOf(p, helm)
    const ahead = (bearing - browEdge(p.x, helm, king)) * reach
    const plate = Math.max(skin - CROWN_PLATE, ahead, -skin - 0.012)
    const lip = Math.hypot(ahead, skin - CROWN_PLATE + 0.002) - 0.0065
    return Math.min(plate, lip)
}
const CROWN_PLATE = 0.008

// Preview only: whether the king's flutes run on to the brow, parting round his flame.
let partedTried = false
let thinTried = false
// How long the flutes taper at the brow, and short of the king's flame, as multiples of the
// knight's first taper; and how far inside the outline round his flame they end.
let browTaper = 1.6
let hullTaper = 1.8
let hullGap = -0.024
export function tryParted(parted: boolean, thin: boolean, taper = 1.6, hull = 1.8, gap = -0.024) {
    partedTried = parted
    thinTried = thin
    browTaper = taper
    hullTaper = hull
    hullGap = gap
}

// How far back over a sleek skull from the brow a point lies, in the measure the king's flame is
// drawn in.
const flameBack = (p: Vec, { height }: CloseHelm) =>
    (1.4 - Math.atan2(p.y + 0.035, p.z - height * 0.6)) * 0.25

// How far a point lies from the outline drawn round the king's flame, in the measures it is drawn
// in: a rod from its foot to each tip, melted together so that the gaps between the licks are
// filled, and the outline runs smooth round them. His flutes part round it, and so end cleanly
// short of the flame, never in among its licks.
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

// Flutes running from the brow back over the crown, each a rod half sunk in the skin, set evenly
// round the line from brow to nape, with the middle one standing tallest as a spine: over the top
// alone, or `all` round and down the back to the neck, in place of the ribs.
function flutedCrown(p: Vec, helm: CloseHelm, king: boolean, all: boolean): number {
    const skin = sleekSkull(p, helm)
    if (skin > 0.03) return skin
    const { half, height } = helm
    const { bearing, reach } = bearingOf(p, helm)
    const parted = partedTried && !bandTried
    const start = (bandTried ? browEdge(p.x, helm, king) : king && !parted ? 0.3 : 0.85) - 0.03
    const low = height * (all ? 0.3 : 0.52)
    // Each flute tapers to its tip over the same length, whether it ends at the brow or short of
    // the king's flame.
    const taper = 0.035
    const lengthwise =
        clamp(((start - bearing) * reach) / (taper * browTaper)) *
        clamp((p.z - low) / (height * 0.1)) *
        (parted ? clamp((flameHull(p, helm, 1.15) - hullGap) / (taper * hullTaper)) : 1)
    const turn = Math.atan2(p.x, p.z - height * 0.3)
    const round = Math.hypot(p.x, p.z - height * 0.3)
    const pitch = 0.2
    const most = all ? 8 : 4
    const k = clamp(Math.round(turn / pitch), -most, most)
    const across = (turn - k * pitch) * round
    // With `thinTried`, the third flute out on either side runs its full length, thinner, rather
    // than fading out down the sides as the rest do.
    const thin = thinTried && !all && Math.abs(k) === 2
    const fade =
        all || thin
            ? 1
            : thinTried && Math.abs(k) > 2
              ? 0
              : 1 - smoothstep(half * 0.35, half * 0.7, Math.abs(p.x))
    // Where a flute fades out it sinks wholly below the skin, rather than lying flush along it,
    // where the blend with the skin would raise a faint ghost of it.
    const grown = lengthwise * fade
    const rise = k === 0 ? 0.009 : thin ? 0.0035 : 0.0055
    const stand = rise * grown - 0.005 * (1 - grown)
    const r = thin ? 0.0025 : 0.004
    if (!bandTried) return Math.hypot(across, skin + r) - r - stand
    // Standing on the crown plate, and ending under its lip.
    const rod = Math.hypot(across, skin - CROWN_PLATE + 0.004) - 0.004 - stand
    return Math.max(rod, (bearing - start) * bearingOf(p, helm).reach)
}

// The sleek helm: an alternative for the dark side, streamlined, gunmetal, ribs standing proud of
// its sides and radiating back from the boss on which its angular face plate hangs. The plate
// juts to a prow and is pierced with breathing holes, and fine crimson piping runs round its
// outline. The king's helm alone bears a fiery crest licking up from the brow, and spreads dragon
// wings.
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
    if (crownTried !== 'flutedAll')
        shell = smin(shell, radiatingRibs(p, helm, hubAt, SLEEK_RIBS), 0.004)
    if (crownTried !== 'bare')
        shell = smin(shell, flutedCrown(p, helm, king, crownTried === 'flutedAll'), 0.003)
    if (bandTried) shell = smin(shell, crownPlate(p, helm, king), 0.002)
    // Breathing holes pierced through the plate where it stands off the face, in a grid.
    const pitch = 0.024
    const fx = p.x - Math.round(p.x / pitch) * pitch
    const fz = p.z - Math.round(p.z / pitch) * pitch
    let holes = Math.max(
        Math.hypot(fx, fz) - 0.0065,
        Math.abs(p.x) - half * 0.42,
        chinOf(helm, p.x) + height * 0.04 - p.z,
        p.z - height * SLEEK_FACE.slit + 0.03,
        -skullOf(p, helm, 0.006)
    )
    if (ventsTried === 'slots') {
        // Two rows of upright slots either side of the prow, the lower row the shorter.
        const ax = Math.abs(p.x) - 0.024
        const sx = ax - Math.round(ax / 0.025) * 0.025
        const rows = [height * 0.47, height * 0.37]
        const row = Math.abs(p.z - rows[0]) < Math.abs(p.z - rows[1]) ? 0 : 1
        const qx = Math.abs(sx) - 0.0058
        const qz = Math.abs(p.z - rows[row]) - 0.0105
        const slot = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)
        holes = Math.max(
            slot,
            0.016 - Math.abs(p.x),
            Math.abs(p.x) - half * (row === 0 ? 0.75 : 0.5),
            -skullOf(p, helm, 0.006)
        )
    }
    const cut = Math.min(sight, holes)
    const rim = Math.max(Math.abs(p.z - 0.03) - 0.024, foot - 0.014)
    const face = rough(
        hit(Math.max(shell, -cut), opened(shell, cut, hollow) ? SHADOW : PLATE),
        p,
        0.0006
    )
    const hits = [
        face,
        // The hinge's boss in the trim, as the stag's is.
        hit(Math.max(Math.min(rim, edges, hub), -sight - TRIM_PROUD, -holes), TRIM)
    ]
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

const SOLDIER_HELM: CloseHelm = { half: 0.19, height: 0.56 }
const KING_HELM: CloseHelm = { half: 0.2, height: 0.6 }

const stagSoldier: Field = (p) => {
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.3, p.z - 0.68)
    if (reach > 0.05) return hit(reach, PLATE)
    return nearest(...stagHelm(p, SOLDIER_HELM))
}

const stagKing: Field = (p) => {
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.6, p.z - 1.3)
    if (reach > 0.05) return hit(reach, PLATE)
    return nearest(
        ...stagHelm(p, KING_HELM),
        hit(sweepingAntlers(p, KING_HELM.height * 0.9), CREST)
    )
}

const dragonSoldier: Field = (p) => {
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.38, p.z - 0.7)
    if (reach > 0.05) return hit(reach, PLATE)
    return nearest(...dragonHelm(p, SOLDIER_HELM))
}

const sleekSoldier: Field = (p) => {
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.34, p.z - 0.78)
    if (reach > 0.05) return hit(reach, PLATE)
    return nearest(...sleekHelm(p, SOLDIER_HELM, false))
}

const sleekKing: Field = (p) => {
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.62, p.z - 1.2)
    if (reach > 0.05) return hit(reach, PLATE)
    return nearest(...sleekHelm(p, KING_HELM, true))
}

const dragonKing: Field = (p) => {
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.7, p.z - 1.25)
    if (reach > 0.05) return hit(reach, PLATE)
    const { web, bones } = webbedWings(p, { x: 0.15, y: -0.04, z: KING_HELM.height * 0.66 }, 0.42)
    return nearest(...dragonHelm(p, KING_HELM), hit(web, CREST), hit(bones, PLATE))
}

// A pillar of the Labyrinth: a squat round tower of dressed stone, its parapet crenellated.
const tower: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.34
    if (reach > 0.05) return hit(reach, PLATE)
    let stone = drum(p, 0.28, 0, 0.66, 0.02)
    stone = Math.min(stone, drum(p, 0.31, 0.6, 0.08, 0.015))
    stone = Math.min(stone, drum(p, 0.31, 0, 0.06, 0.015))
    // The merlons: the parapet cut down between them.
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
    // Courses of stone: shallow joints round it and between blocks.
    if (stone < 0.01) {
        const course = (p.z * 14) % 1
        const block = ((angle / (2 * Math.PI)) * 12 + (Math.floor(p.z * 14) % 2) * 0.5 + 12) % 1
        stone +=
            0.004 * Math.max(clamp(1 - course / 0.08), clamp(1 - Math.min(block, 1 - block) / 0.04))
        stone = weathered(stone, p, 0.003)
    }
    return hit(stone, PLATE)
}

// A box standing on the board, centred over the piece's base, `half` its half sizes, its edges
// rounded by `round`.
function block(p: Vec, half: Vec, bottom: number, round: number): number {
    const qx = Math.abs(p.x) - half.x + round
    const qy = Math.abs(p.y) - half.y + round
    const qz = Math.abs(p.z - bottom - half.z) - half.z + round
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0))
    return outside + Math.min(Math.max(qx, qy, qz), 0) - round
}

// A pillar of the throne room: a fluted column of black marble on a square plinth, a gold torus
// at its foot and a gold-rimmed round abacus on top.
const column: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.42
    if (reach > 0.05) return hit(reach, PLATE)
    const rho = Math.hypot(p.x, p.y)
    const plinth = block(p, { x: 0.27, y: 0.27, z: 0.04 }, 0, 0.012)
    const abacus = drum(p, 0.235, 0.9, 0.05, 0.012)
    // The shaft narrows a little as it rises, sixteen flutes cut down it.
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

// A sword of the sword pillar: its guard at `hilt`, fused into the mound; its blade running
// `length` along `along`, the blade's width along `edge` and its thickness along `flat`, and
// bowed aside by `bow` at its point, more the nearer the point; its quillons `quillons` long each
// side, and its grip sunk in the metal below; its foot melted and run down along `slump`.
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

// One ring of swords about the pillar: `count` of them, turned `phase` of a step round, their
// guards `at` out from the middle, between `shortest` and `tallest` long, `width` wide, their
// points drawn in by `gather` of their guards' distance out.
type SwordRing = {
    count: number
    phase: number
    at: number
    shortest: number
    tallest: number
    width: number
    gather: number
}

// The mound the swords stand in: `radius` across and `height` high; a smooth core `core` of that
// size, and every sword's foot run down into it, blended over `smooth`, following the twist down
// and spreading `flare` outward for each unit it falls, so that the mound flares out from under
// the swords as a cone; each run `swell` times as wide and thick as it would slump alone, so that
// round a wider mound the runs still close up into one; and where the runs met the floor, a low
// pool of melt `pool` of the mound's radius across, so that its foot is one clean edge.
type Mound = {
    radius: number
    height: number
    core: number
    smooth: number
    flare: number
    swell: number
    pool: number
}

// How the sword pillar is made: a mound of melted steel, `mound`, the swords fused into its face
// in `rings`, each reaching `spiral` radians further round the middle for each unit of its length,
// its point as far out as its guard or nearer, so that together they twist up as a flame without
// any point turning outward, as the rods of a twisted basket do; each bowed by `bend` of its
// length, leaning harder round off its foot and curling up into its point, so that it spirals
// up; each turned about its own length at random by up to `turn`; their blades as much as `broadness` broader or narrower than their ring's, so that broadswords
// stand among slender ones; each blade `thickness` of its width thick and narrowing to its point
// over the last `point` of its half widths, and narrowing by `taper` from the guard to the
// point's foot; their quillons `quillons` of their blades' half widths long, or no guards at all
// when it is 0; the molten steel run `fused` up their blades, and the fire's scorching
// `scorched` further up them, the steel shading from the scorched mound to bright.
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

// The mound's face at `r` out from the middle.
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
            // Its point further round, as far out or nearer in: a chord across the pillar, not
            // a tangent off it.
            const reaches = around + recipe.spiral * length * (0.85 + random(71, n) * 0.3)
            const inward = at * (1 - ring.gather * (0.6 + random(73, n) * 0.8))
            const tip = { x: Math.cos(reaches) * inward, y: Math.sin(reaches) * inward }
            const sweep = { x: tip.x - hilt.x, y: tip.y - hilt.y }
            // Bowed against the way it sweeps, so that it leans harder off its foot and curls up
            // into its point, the point still where the straight blade's would be.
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
            // Turned about its length: square to the way round, give or take.
            const twist = (random(59, n) - 0.5) * 2 * recipe.turn
            const facing = {
                x: round.x * Math.cos(twist) + out.x * Math.sin(twist),
                y: round.y * Math.cos(twist) + out.y * Math.sin(twist),
                z: 0
            }
            const flat = normal(cross(along, facing))
            // Broad blades run parallel nearly to a short point, as a broadsword's; slender ones
            // narrow all their length to a long one, as a longsword's.
            const broad = random(67, n)
            const width = ring.width * (1 + (broad * 2 - 1) * recipe.broadness)
            // Bare blades are sunk deeper, their tangs lost in the steel.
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
                // The melt follows the twist down, not the blade's lean in or out, and spreads.
                slump: normal({
                    x: along.x - out.x * (along.x * out.x + along.y * out.y + recipe.mound.flare),
                    y: along.y - out.y * (along.x * out.x + along.y * out.y + recipe.mound.flare),
                    z: along.z
                })
            }
        })
    )
}

// One sword: its blade, bevelled at its edges with a fuller down each face, narrowing to its point;
// its guard, a bar thickest at the middle with a knob at each end; and its grip.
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
    // The edges swell a little as they run into the point, rather than meeting it straight.
    const pointing = Math.min(1, toPoint / sword.point)
    const half = width * (1 - sword.taper * up) * pointing * (1.4 - 0.4 * pointing) + 0.002
    // Thickest at the guard and thinning to the point, as a forged blade does.
    const thick = sword.thick * (1 - 0.45 * up) * Math.min(1, toPoint / (sword.point * 1.5)) + 0.001
    // Flat faces ground down to a bevel along each edge, so that each edge catches its own line
    // of light, as a sword's does.
    const bevel = half * 0.45
    const flats = Math.max(
        Math.abs(c) - thick,
        ((Math.abs(b) - half) * thick + Math.abs(c) * bevel) / Math.hypot(thick, bevel)
    )
    // And a fuller cut down the middle of each face, a rounded channel a quarter of the blade
    // wide, running out before the point and at the guard. Its steel is duller than the polished
    // faces, as it is on a real blade.
    const across = half * 0.25
    const depth = thick * 0.45
    const bore = (across * across + depth * depth) / (2 * depth)
    const channel = Math.hypot(b, Math.abs(c) - (thick - depth + bore)) - bore
    const running = clamp((toPoint - sword.point * 1.2) / 0.08) * clamp(a / 0.04)
    const cut = -channel - (1 - running) * 0.03
    const section = Math.max(flats, cut)
    // Duller only where the channel is cut, not on the faces beside it or past its ends.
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

// Where a sword's foot melted and ran: its blade carrying on down from its foot, `stop` of the way
// to the floor, the way it twists, slumped, thickened and widened a little as it ran, still flat as a blade is.
function meltedRun(p: Vec, sword: PillarSword, swell: number, stop: number): number {
    const o = { x: p.x - sword.hilt.x, y: p.y - sword.hilt.y, z: p.z - sword.hilt.z }
    const floor = sword.hilt.z / sword.slump.z
    const a = o.x * sword.slump.x + o.y * sword.slump.y + o.z * sword.slump.z
    const depth = floor * stop
    const fall = clamp(Math.min(-a, depth) / floor)
    const half = sword.width * swell * (1.1 + 0.5 * fall)
    const thick = sword.thick * swell * (2 + 2.5 * fall)
    // Across the run, square to the way it slumps.
    const off = {
        x: o.x - sword.slump.x * a,
        y: o.y - sword.slump.y * a,
        z: o.z - sword.slump.z * a
    }
    const b = (off.x * sword.edge.x + off.y * sword.edge.y + off.z * sword.edge.z) / half
    const c = (off.x * sword.flat.x + off.y * sword.flat.y + off.z * sword.flat.z) / thick
    const across = (Math.hypot(b, c) - 1) * thick
    // Rounded off where it stopped, as a drip does.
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
    // As far out as any blade or melted foot reaches, with its width and more to spare.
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
        // The mound: the swords' feet run molten and set, a low core with every sword's melt
        // winding down into it.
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
            // With a pool to take them, the runs stop short of the floor.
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
        // The molten steel runs up the blades' feet where they were fused, and its scorching
        // further, the steel shading from the mound's up into the blades' own.
        const fused = recipe.fused > 0 ? smin(melt, blades, recipe.fused) : Math.min(melt, blades)
        const by = clamp((melt - blades) / recipe.scorched)
        return {
            distance: fused,
            material: PLATE,
            blend: { material: grooved ? CREST : TRIM, by }
        }
    }
}

// A pillar of the throne room's Labyrinth: bare blades, broadswords and longswords, fused by a
// dragon's fire into a mound of their own melted feet, the tallest in the middle, each reaching
// further round as it rises and curling up into its point so that together they spiral up as a
// flame, an open crown of points to the sky and none turned outward.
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

// A shape grown about the foot of its upright, every measure of it by `by`.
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

export const HELMS = {
    stagKing: helm(stagKing, 0.6, 1.28),
    stagSoldier: helm(stagSoldier, 0.3, 0.68),
    dragonKing: helm(dragonKing, 0.7, 1.22),
    dragonSoldier: helm(dragonSoldier, 0.38, 0.7),
    sleekKing: helm(sleekKing, 0.62, 1.2),
    sleekSoldier: helm(sleekSoldier, 0.34, 0.78)
} satisfies Record<string, PieceShape>

type HelmName = 'stagSoldier' | 'stagKing' | 'sleekSoldier' | 'sleekKing'
// A way of marking a helm's hits at a point, made once for the helm from its bare hits.
type Marking = (bare: (p: Vec) => Hit[], helm: CloseHelm) => (hits: Hit[], p: Vec) => Hit[]

// Preview only: each side's helms marked, by a seed's scars or its weathering, to be judged.
function markedHelm(name: HelmName, marking: Marking): PieceShape {
    const shaped = (
        build: (p: Vec, of: CloseHelm) => Hit[],
        of: CloseHelm,
        radius: number,
        top: number,
        extra: (p: Vec) => Hit[] = () => []
    ) => {
        const mark = marking((p) => build(p, of), of)
        return helm(
            (p) => {
                const reach = Math.max(Math.hypot(p.x, p.y) - radius, p.z - top)
                if (reach > 0.05) return hit(reach, PLATE)
                return nearest(...mark(build(p, of), p), ...extra(p))
            },
            radius,
            top
        )
    }
    switch (name) {
        case 'stagSoldier':
            return shaped(stagHelm, SOLDIER_HELM, 0.3, 0.68)
        case 'stagKing':
            return shaped(stagHelm, KING_HELM, 0.6, 1.28, (p) => [
                hit(sweepingAntlers(p, KING_HELM.height * 0.9), CREST)
            ])
        case 'sleekSoldier':
            return shaped((p, of) => sleekHelm(p, of, false), SOLDIER_HELM, 0.34, 0.78)
        case 'sleekKing':
            return shaped((p, of) => sleekHelm(p, of, true), KING_HELM, 0.62, 1.2)
    }
}

export function scarredHelm(name: HelmName, seed: number): PieceShape {
    return markedHelm(name, (bare, of) => {
        const scars = scarsOn(bare, of, seed)
        return (hits, p) => battered(hits, p, scars)
    })
}

export function weatheredHelm(name: HelmName, seed: number, wear: Wear = WEAR.medium): PieceShape {
    const weathering = weatheringOf(seed)
    return markedHelm(
        name,
        () => (hits, p) => hits.map((found) => tarnished(found, p, weathering, wear))
    )
}

export const TOWER: PieceShape = { field: tower, radius: 0.34, top: 0.84 }
export const COLUMN: PieceShape = { field: column, radius: 0.42, top: 0.96 }
// The thicket is grown to fill its square, its melted foot reaching nearly to the square's edges,
// where the slimmer stone tower and marble column stand clear of theirs: 0.95 of the square across.
export const THICKET: PieceShape = { field: grown(swordPillar, 1.52), radius: 0.7, top: 1.83 }
