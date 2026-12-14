// The pieces: close helms of plate for two sides, after a painting of a stag-crested knight and
// a dragon-crested one. The stag side's helms are bright steel, rimmed in gold, the visor peaked
// and cut with one sight, a wedge comb arcing over the skull; its king's helm carries antlers.
// The dragon side's are black, laced and piped in crimson, a short neck guard behind; its king's
// helm spreads bat wings. Every helm stands on a heavy gorget, which is what meets another piece
// in a slam. The Labyrinths' pillars are small stone towers, or, in the throne room, columns of
// black marble and gold or swords fused by a dragon's fire.
//
// Piece space is in cell widths: x to the right on screen, y towards the viewer, z up. Only the
// /looks page runs this; `pnpm run render-looks` saves what it draws.
import { clamp, fractal3, noise3, random, type Vec } from './noise.js'
import { smin, torus, type Field, type Hit } from './pieceLight.js'

// Each side's materials, by role: the helm's plate, its trim, its crest, the dark inside, as the
// catalog orders each side's list.
export const PLATE = 0
export const TRIM = 1
export const CREST = 2
export const SHADOW = 3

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
// the skull, narrowing to an edge `rise` above it.
function wedgeComb(p: Vec, helm: CloseHelm, rise: number, base: number): number {
    const out = skullOf(p, helm)
    const wedge = Math.abs(p.x) - base * (1 - clamp(out / rise))
    return Math.max(
        wedge,
        skullOf(p, helm, rise),
        -out - 0.02,
        helm.height * 0.42 - p.z,
        -p.y - helm.half * 1.05
    )
}

// A close helm with a visor drawn to a peak down its middle: the shell, the visor and the visor's
// own distance, for cutting slits into it.
function peakedVisor(p: Vec, helm: CloseHelm): number {
    const { half, height } = helm
    return Math.max(
        Math.abs(p.x) * 0.75 + (p.y - half * 1.18) * 0.66,
        Math.abs(p.z - height * 0.55) - height * 0.22,
        -p.y + half * 0.2,
        skullOf(p, helm) - 0.05
    )
}

// Antlers sweeping out from the temples and curving up in a crescent, long slender tines rising
// from the beam's upper side, the last two forking at its tip.
function sweepingAntlers(p: Vec, top: number): number {
    let d = 1e3
    for (const side of [-1, 1]) {
        const s = (x: number, y: number, z: number) => ({ x: side * x, y, z: top + z })
        const beam = [
            s(0.12, -0.02, -0.08),
            s(0.25, -0.04, -0.02),
            s(0.37, -0.07, 0.07),
            s(0.45, -0.1, 0.2),
            s(0.47, -0.12, 0.36),
            s(0.42, -0.13, 0.52)
        ]
        const radii = [0.038, 0.032, 0.027, 0.022, 0.017, 0.012]
        for (let k = 0; k < beam.length - 1; k++)
            d = smin(d, cone(p, beam[k], radii[k], beam[k + 1], radii[k + 1]), 0.01)
        const tine = (from: Vec, mid: Vec, to: Vec, r: number) => {
            d = smin(d, bent(p, from, mid, to, r, 0.004), 0.008)
        }
        tine(beam[1], s(0.27, 0.06, 0.06), s(0.24, 0.13, 0.2), 0.018)
        tine(beam[2], s(0.36, 0.0, 0.2), s(0.31, -0.01, 0.34), 0.016)
        tine(beam[3], s(0.42, -0.06, 0.33), s(0.37, -0.07, 0.47), 0.014)
        tine(beam[4], s(0.5, -0.1, 0.47), s(0.53, -0.1, 0.6), 0.012)
        tine(beam[5], s(0.39, -0.12, 0.6), s(0.33, -0.12, 0.67), 0.011)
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
    for (const side of [-1, 1]) {
        const e1 = { x: side * Math.cos(spread), y: 0, z: Math.sin(spread) }
        let e2 = { x: 0, y: -Math.sin(lean), z: Math.cos(lean) }
        const k = e2.x * e1.x + e2.y * e1.y + e2.z * e1.z
        e2 = { x: e2.x - k * e1.x, y: e2.y - k * e1.y, z: e2.z - k * e1.z }
        const l2 = Math.hypot(e2.x, e2.y, e2.z)
        e2 = { x: e2.x / l2, y: e2.y / l2, z: e2.z / l2 }
        const n = {
            x: e1.y * e2.z - e1.z * e2.y,
            y: e1.z * e2.x - e1.x * e2.z,
            z: e1.x * e2.y - e1.y * e2.x
        }
        const o = { x: side * root.x, y: root.y, z: root.z }
        const d = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }
        const a = (d.x * e1.x + d.y * e1.y + d.z * e1.z) / size
        const b = (d.x * e2.x + d.y * e2.y + d.z * e2.z) / size
        const off = d.x * n.x + d.y * n.y + d.z * n.z
        const at = (pa: number, pb: number) => ({
            x: o.x + (e1.x * pa + e2.x * pb) * size,
            y: o.y + (e1.y * pa + e2.y * pb) * size,
            z: o.z + (e1.z * pa + e2.z * pb) * size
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
        const r = 0.011
        bones = Math.min(
            bones,
            cone(p, at(0, 0), r * 1.5, at(...wrist), r * 1.2),
            ...tips.map((tip) => cone(p, at(...wrist), r, at(...tip), 0.006)),
            ellipsoid(p, at(...wrist), { x: r * 1.4, y: r * 1.4, z: r * 1.4 })
        )
    }
    return { web, bones }
}

function stagHelm(p: Vec, helm: CloseHelm): Hit[] {
    const { half, height } = helm
    const visor = peakedVisor(p, helm)
    let shell = smin(closeShell(p, helm), visor, 0.01)
    shell = smin(shell, wedgeComb(p, helm, 0.05, 0.032), 0.008)
    const sight = Math.max(
        Math.abs(p.z - height * 0.63) - 0.014,
        Math.abs(p.x) - half * 0.85,
        -p.y + half * 0.25
    )
    let breaths = 1e3
    for (let k = 0; k < 3; k++) {
        breaths = Math.min(
            breaths,
            Math.max(
                Math.abs(p.z - height * (0.44 - k * 0.045)) - 0.007,
                Math.abs(Math.abs(p.x) - half * 0.4) - half * 0.16,
                -p.y + half * 0.25
            )
        )
    }
    const dark = sight < 0.004 || breaths < 0.004
    shell = Math.max(shell, -sight, -breaths)
    // Gold round the gorget's rim.
    const rim = Math.max(Math.abs(p.z - 0.03) - 0.024, closeShell(p, helm) - 0.014)
    return [hit(weathered(shell, p, 0.0008), dark ? SHADOW : PLATE), hit(rim, TRIM)]
}

// The dragon's helm: the same close helm in black, its comb crimson, a short neck guard of two
// lames laced in crimson round the back, and a red-lacquered visor peaked down its middle with two
// slits slanting to the peak.
function dragonHelm(p: Vec, helm: CloseHelm): Hit[] {
    const { half, height } = helm
    // The visor takes the whole front of the face, standing a little proud, and its peak.
    const prow = peakedVisor(p, helm)
    const visor = Math.max(
        Math.min(skullOf(p, helm, 0.006), prow),
        Math.abs(p.z - height * 0.55) - height * 0.22,
        -p.y + half * 0.2
    )
    let shell = closeShell(p, helm)
    // The neck guard: two lames flaring out behind and at the sides, above the gorget.
    let lacing = 1e3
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
        lacing = Math.min(
            lacing,
            Math.max(Math.abs(p.z - bottom - 0.01) - 0.008, lame - 0.006, behind)
        )
    }
    let face = visor
    let dark = false
    let piping = 1e3
    for (const side of [-1, 1]) {
        const slit = Math.max(
            Math.abs(p.z - height * 0.62 + side * p.x * 0.4) - 0.011,
            Math.abs(p.x - side * half * 0.42) - half * 0.3,
            -p.y + half * 0.25
        )
        if (slit < 0) {
            face = Math.max(face, -slit)
            dark = true
        }
        // Crimson piping round each slit's mouth.
        piping = Math.min(
            piping,
            Math.max(Math.abs(slit - 0.006) - 0.006, visor - 0.008, -visor - 0.02)
        )
    }
    const rim = Math.max(Math.abs(p.z - 0.03) - 0.024, closeShell(p, helm) - 0.014)
    return [
        hit(weathered(Math.min(shell, face), p, 0.0008), dark ? SHADOW : PLATE),
        hit(Math.min(piping, rim, lacing), TRIM)
    ]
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
    const reach = Math.max(Math.hypot(p.x, p.y) - 0.32, p.z - 0.7)
    if (reach > 0.05) return hit(reach, PLATE)
    return nearest(...dragonHelm(p, SOLDIER_HELM))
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
        return { ...hit, distance: hit.distance * by }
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
    dragonSoldier: helm(dragonSoldier, 0.32, 0.7)
} satisfies Record<string, PieceShape>

export const TOWER: PieceShape = { field: tower, radius: 0.34, top: 0.84 }
export const COLUMN: PieceShape = { field: column, radius: 0.42, top: 0.96 }
// The thicket is grown to fill its square, its melted foot reaching nearly to the square's edges,
// where the slimmer stone tower and marble column stand clear of theirs: 0.95 of the square across.
export const THICKET: PieceShape = { field: grown(swordPillar, 1.52), radius: 0.7, top: 1.83 }
