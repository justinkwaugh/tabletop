// Amazons being tried, each a piece field for /looks?amazons to draw side by side: queens with
// Staunton's turned base, dressed as the Greek amazons of the statues and the vases.
import { clamp, normalize, smoothstep, type Vec } from './noise.js'
import { BODY, lathe, smin, sphere, torus, TRIM, type Field, type Hit } from './pieceLight.js'

export type AmazonDesign = { label: string; field: Field; radius: number; top: number }

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const add = (a: Vec, b: Vec, t: number): Vec => ({
    x: a.x + b.x * t,
    y: a.y + b.y * t,
    z: a.z + b.z * t
})
const dotv = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z

function capsule(p: Vec, a: Vec, b: Vec, r: number): number {
    const pa = sub(p, a)
    const ba = sub(b, a)
    const h = clamp(dotv(pa, ba) / dotv(ba, ba))
    return Math.hypot(pa.x - ba.x * h, pa.y - ba.y * h, pa.z - ba.z * h) - r
}

function ellipsoid(p: Vec, c: Vec, r: Vec): number {
    const q = sub(p, c)
    const k0 = Math.hypot(q.x / r.x, q.y / r.y, q.z / r.z)
    const k1 = Math.hypot(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z))
    return k1 === 0 ? -Math.min(r.x, r.y, r.z) : (k0 * (k0 - 1)) / k1
}

// The point turned about the upright axis, so a figure faces a little aside.
function turned(p: Vec, angle: number): Vec {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z }
}

function pick(body: number, trim: number): Hit {
    return body <= trim ? { distance: body, material: BODY } : { distance: trim, material: TRIM }
}

// Staunton's foot: a turned base with a bead round its top.
const FOOT: [number, number][] = [
    [0.27, 0.0],
    [0.3, 0.02],
    [0.3, 0.055],
    [0.27, 0.078],
    [0.245, 0.092],
    [0.238, 0.115],
    [0.21, 0.13],
    [0.18, 0.148]
]
const bead = (p: Vec) => torus(p, 0.104, 0.252, 0.015)
const FOOT_TOP = 0.15

// Cloth falling in pleats from a belt: grooves round the body, deepest at the hem, wavering a
// little as they fall.
function pleats(count: number, hem: number, belt: number, deep: number, shallow: number) {
    return (angle: number, z: number) => {
        const depth =
            (shallow + (deep - shallow) * smoothstep(belt, hem + 0.05, z)) *
            smoothstep(hem - 0.004, hem + 0.02, z)
        const sway = 0.5 * Math.sin(z * 11 + angle * 2)
        return depth * (0.5 + 0.5 * Math.cos(count * angle + sway))
    }
}

// A coronet round an upright axis: a shell flaring from `low` to `rim`, rising into spear points.
function coronet(
    p: Vec,
    centre: { x: number; y: number },
    low: number,
    rim: number,
    points: number,
    from: number,
    to: number,
    reach: number,
    thick: number
): number {
    const x = p.x - centre.x
    const y = p.y - centre.y
    const rho = Math.hypot(x, y)
    const t = clamp((p.z - low) / (rim - low))
    const shell = Math.abs(rho - (from + (to - from) * t)) - thick
    const angle = Math.atan2(y, x) + Math.PI / 2
    const sector = (angle / (2 * Math.PI)) * points
    const across = Math.abs(sector - Math.round(sector)) * 2
    const leaf = Math.max(0, 1 - across * 1.9)
    return Math.max(shell, low - p.z, p.z - (rim + reach * leaf ** 1.5))
}

// The chiton's upper layer folded down over the belt, ending in a hem of its own.
function overfold(hem: number, belt: number, flare: number, waist: number) {
    const fold = lathe(
        [
            [flare - 0.004, hem],
            [flare, hem + 0.015],
            [(flare + waist) / 2 + 0.004, (hem + belt) / 2],
            [waist + 0.006, belt]
        ],
        pleats(11, hem, belt, 0.014, 0.004)
    )
    return fold
}

// --- A · A Staunton queen in a chiton ------------------------------------------------------------

const QUEEN: [number, number][] = [
    ...FOOT,
    [0.17, 0.17],
    [0.148, 0.26],
    [0.126, 0.37],
    [0.108, 0.48],
    [0.096, 0.58],
    [0.092, 0.64],
    [0.104, 0.69],
    [0.13, 0.745],
    [0.14, 0.78],
    [0.12, 0.81],
    [0.09, 0.83]
]
const queen = lathe(QUEEN, pleats(18, FOOT_TOP, 0.64, 0.015, 0.003))
const queenFold = overfold(0.5, 0.645, 0.132, 0.094)

const stauntonQueen: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.31
    if (reach > 0.05) return { distance: reach, material: BODY }
    const dress = queen(p)
    let body = smin(dress, bead(p), 0.01)
    body = Math.min(body, queenFold(p))
    // The dome inside the coronet.
    body = Math.min(body, sphere(p, { x: 0, y: 0, z: 0.925 }, 0.088))
    let trim = torus(p, 0.645, 0.093, 0.016)
    trim = Math.min(trim, torus(p, 0.82, 0.122, 0.02))
    trim = Math.min(trim, torus(p, 0.852, 0.1, 0.015))
    trim = Math.min(trim, coronet(p, { x: 0, y: 0 }, 0.85, 1.0, 8, 0.1, 0.172, 0.085, 0.015))
    trim = Math.min(trim, capsule(p, { x: 0, y: 0, z: 1.0 }, { x: 0, y: 0, z: 1.07 }, 0.016))
    trim = Math.min(trim, sphere(p, { x: 0, y: 0, z: 1.1 }, 0.034))
    return pick(body, trim)
}

// --- B · After the Mattei amazon: an archer drawing her bow ---------------------------

const CHITON: [number, number][] = [
    ...FOOT,
    [0.168, 0.168],
    [0.155, 0.25],
    [0.138, 0.35],
    [0.118, 0.45],
    [0.1, 0.53],
    [0.078, 0.6]
]
const chiton = lathe(CHITON, pleats(13, FOOT_TOP, 0.58, 0.02, 0.005))
const chitonFold = overfold(0.43, 0.6, 0.142, 0.072)

function figure(p: Vec, torsoAt: number) {
    const torso = ellipsoid(p, { x: 0, y: 0, z: torsoAt }, { x: 0.094, y: 0.07, z: 0.1 })
    const shoulders = capsule(
        p,
        { x: -0.082, y: 0, z: torsoAt + 0.07 },
        { x: 0.082, y: 0, z: torsoAt + 0.07 },
        0.032
    )
    let body = smin(torso, shoulders, 0.04)
    body = smin(
        body,
        capsule(p, { x: 0, y: 0, z: torsoAt + 0.07 }, { x: 0, y: 0.008, z: torsoAt + 0.16 }, 0.027),
        0.02
    )
    return { torso, body }
}

const head = (p: Vec, z: number) =>
    ellipsoid(p, { x: 0, y: 0.012, z }, { x: 0.058, y: 0.062, z: 0.07 })

// She shoots up along +x, on the arc the arrows fly: a right-handed archer, her left shoulder to
// the target and her chest to +y, drawing to the right of her chin so the string runs just clear
// of her cheek, her arms a person's length. Her arms keep the archer's level T, and she leans
// back from the waist to raise the shot, as archers do.
const LEAN = (25 * Math.PI) / 180
const WAIST = { x: 0, y: 0, z: 0.6 }
const AIM = normalize({ x: 0.985, y: 0, z: 0.174 })
// Along the bow, square to the aim.
const LIMBS = { x: -AIM.z, y: 0, z: AIM.x }
const NOCK = { x: 0.0, y: 0.085, z: 0.835 }
const GRIP = add(NOCK, AIM, 0.3)
const SHOULDER_L = { x: 0.088, y: 0, z: 0.75 }
const SHOULDER_R = { x: -0.088, y: 0, z: 0.75 }
// The drawing elbow out behind her right shoulder, in line with the arrow.
const ELBOW_R = { x: -0.205, y: 0.05, z: 0.8 }

// A point of the leaning upper body, found in the body as it stands before it leans.
function leaned(p: Vec): Vec {
    const c = Math.cos(LEAN)
    const s = Math.sin(LEAN)
    const x = p.x - WAIST.x
    const z = p.z - WAIST.z
    return { x: WAIST.x + x * c + z * s, y: p.y, z: WAIST.z - x * s + z * c }
}

// A Scythian bow at full draw: the grip near the string's line, each limb bulging out towards
// the aim and its tip bent back towards her, as the amazons' bows are painted on the vases.
const bowPoints: Vec[] = Array.from({ length: 21 }, (_, i) => {
    const s = (i / 20) * 2 - 1
    const a = Math.abs(s)
    const out = 0.012 + 0.04 * Math.sin(Math.PI * a) - 0.045 * a * a
    return add(add(GRIP, LIMBS, 0.18 * s), AIM, out)
})
const BOW_BOX = {
    low: {
        x: Math.min(...bowPoints.map((q) => q.x), NOCK.x) - 0.03,
        z: Math.min(...bowPoints.map((q) => q.z), NOCK.z) - 0.03
    },
    high: {
        x: Math.max(...bowPoints.map((q) => q.x), NOCK.x) + 0.03,
        z: Math.max(...bowPoints.map((q) => q.z), NOCK.z) + 0.03
    }
}

function drawnBow(p: Vec): { bow: number; arrow: number } {
    const outside = Math.max(
        BOW_BOX.low.x - p.x,
        p.x - BOW_BOX.high.x,
        BOW_BOX.low.z - p.z,
        p.z - BOW_BOX.high.z,
        Math.abs(p.y - NOCK.y) - 0.03
    )
    if (outside > 0.02) return { bow: outside, arrow: outside }
    let bow = Infinity
    for (let i = 0; i < bowPoints.length - 1; i++) {
        const middle = Math.abs(i / (bowPoints.length - 2) - 0.5) * 2
        bow = Math.min(bow, capsule(p, bowPoints[i], bowPoints[i + 1], 0.011 - 0.005 * middle))
    }
    // The string drawn back to a point at the nock.
    const first = bowPoints[0]
    const last = bowPoints[bowPoints.length - 1]
    bow = Math.min(bow, capsule(p, first, NOCK, 0.0035), capsule(p, last, NOCK, 0.0035))
    // The arrow on the string, its head past the grip and its fletching at the nock.
    const head = add(NOCK, AIM, 0.27)
    let arrow = capsule(p, NOCK, head, 0.0055)
    arrow = Math.min(arrow, capsule(p, head, add(head, AIM, 0.035), 0.002) - 0.008)
    const fletch = add(NOCK, AIM, 0.03)
    arrow = Math.min(
        arrow,
        Math.max(capsule(p, NOCK, add(fletch, AIM, 0.02), 0.014), Math.abs(p.y - NOCK.y) - 0.003)
    )
    return { bow, arrow }
}

// A quiver hanging down her back, gold round its mouth, arrows standing out of it behind her
// right shoulder where her drawing hand can reach them.
const QUIVER = { low: { x: -0.015, y: -0.088, z: 0.56 }, high: { x: -0.06, y: -0.092, z: 0.84 } }
function quiver(p: Vec): { case: number; mouth: number; arrows: number } {
    const caseDistance = capsule(p, QUIVER.low, QUIVER.high, 0.02)
    const axis = normalize(sub(QUIVER.high, QUIVER.low))
    const mouth = Math.max(
        caseDistance - 0.005,
        Math.abs(dotv(sub(p, add(QUIVER.high, axis, -0.012)), axis)) - 0.008
    )
    let arrows = Infinity
    for (const [dx, dy] of [
        [0, 0],
        [0.014, 0.01],
        [-0.012, 0.012]
    ]) {
        const from = { x: QUIVER.high.x + dx, y: QUIVER.high.y + dy, z: QUIVER.high.z }
        arrows = Math.min(arrows, capsule(p, from, add(from, axis, 0.09), 0.006))
        // Its fletching.
        arrows = Math.min(
            arrows,
            ellipsoid(p, add(from, axis, 0.075), { x: 0.005, y: 0.012, z: 0.022 })
        )
    }
    return { case: caseDistance, mouth, arrows }
}

// The chiton's top, pinned on her right shoulder, the one that drops as she leans, and slanting
// down under her left arm, so nothing lies across the bow side for the string to catch.
function drape(upper: Vec, body: number): number {
    const edge = 0.726 - 1.23 * upper.x
    const below = (upper.z - edge) * 0.63
    // Folds falling from the pin.
    const folds = 0.003 * Math.cos(90 * (upper.x * 0.5 + upper.z))
    const cloth = Math.max(body - 0.008 - folds, below)
    // Its hem rolled along the slant.
    const hem = Math.max(body - 0.012, Math.abs(below) - 0.005)
    return Math.min(cloth, hem)
}

const matteiArcher: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.34
    if (reach > 0.05) return { distance: reach, material: BODY }
    const q = leaned(p)
    let dress = smin(chiton(p), bead(p), 0.01)
    dress = Math.min(dress, chitonFold(p))
    const { body: upper } = figure(q, 0.68)
    // Her waist, narrowing from the hips to the ribs, so the dress meets her without a ledge.
    const waist = ellipsoid(q, { x: 0, y: 0, z: 0.615 }, { x: 0.07, y: 0.055, z: 0.06 })
    const torso = smin(upper, waist, 0.04)
    dress = smin(dress, torso, 0.03)
    dress = Math.min(dress, drape(q, torso))
    let body = dress
    // Her head turned to look along the arrow, her hair knotted behind.
    body = Math.min(
        body,
        ellipsoid(q, { x: 0.012, y: 0.004, z: 0.89 }, { x: 0.062, y: 0.056, z: 0.07 })
    )
    body = Math.min(body, sphere(q, { x: -0.048, y: -0.008, z: 0.915 }, 0.032))
    // The bow arm all but straight out to the grip, bent a little at the elbow.
    const elbowL = add(add(SHOULDER_L, sub(GRIP, SHOULDER_L), 0.5), { x: 0, y: -1, z: 0 }, 0.012)
    body = smin(body, capsule(q, SHOULDER_L, elbowL, 0.026), 0.015)
    body = smin(body, capsule(q, elbowL, GRIP, 0.022), 0.01)
    body = Math.min(body, ellipsoid(q, GRIP, { x: 0.024, y: 0.022, z: 0.024 }))
    body = smin(body, capsule(q, SHOULDER_R, ELBOW_R, 0.026), 0.015)
    body = smin(body, capsule(q, ELBOW_R, NOCK, 0.022), 0.01)
    body = Math.min(body, sphere(q, add(NOCK, AIM, -0.012), 0.022))
    const { case: quiverCase, mouth, arrows } = quiver(q)
    const { bow, arrow } = drawnBow(q)
    body = Math.min(body, quiverCase, arrows, arrow)
    // A belt drawn tight round the dress at her waist.
    let trim = Math.max(dress - 0.007, -dress - 0.004, Math.abs(p.z - 0.597) - 0.007)
    trim = Math.min(
        trim,
        coronet(q, { x: 0.012, y: 0.004 }, 0.925, 0.95, 7, 0.064, 0.07, 0.04, 0.009)
    )
    trim = Math.min(trim, bow, mouth)
    return pick(body, trim)
}

// The design turned to face `heading`, a direction on the board in radians from +x towards the
// viewer: what it faces, an archer aims along.
export function facing(design: AmazonDesign, heading: number): AmazonDesign {
    return { ...design, field: (p) => design.field(turned(p, -heading)) }
}

// --- C · Penthesilea, as she fights Achilles on the vase: helmet, shield and spear --------------

const SHIELD = {
    centre: { x: -0.155, y: 0.07, z: 0.5 },
    normal: normalize({ x: -0.5, y: 0.86, z: 0.08 }),
    radius: 0.15
}
const SPEAR = { x: 0.19, y: 0.035 }
// Bronze lappets hanging from the cuirass.
const lappets = lathe(
    [
        [0.135, 0.5],
        [0.122, 0.54],
        [0.105, 0.6]
    ],
    (angle) => 0.03 * smoothstep(0.55, 0.85, 0.5 + 0.5 * Math.cos(12 * angle))
)

function shield(p: Vec): { face: number; rim: number } {
    const { centre, normal, radius } = SHIELD
    const q = sub(p, centre)
    const h = dotv(q, normal)
    const across = Math.hypot(q.x - normal.x * h, q.y - normal.y * h, q.z - normal.z * h)
    // Dished towards the viewer.
    const bulge = h + 1.3 * across * across - 0.02
    const face = Math.max(across - radius, Math.abs(bulge) - 0.011)
    const rimAt = 1.3 * radius * radius - 0.02
    const rim = Math.hypot(across - radius, h + rimAt) - 0.015
    const boss = sphere(p, add(centre, normal, 0.02), 0.026)
    // A ring of studs round the boss.
    const ring = Math.abs(across - 0.085) - 0.008
    const studs = Math.max(ring, Math.abs(bulge - 0.012) - 0.006)
    return { face, rim: Math.min(rim, boss, studs) }
}

function helmet(p: Vec): number {
    const shell = ellipsoid(p, { x: 0, y: 0.006, z: 0.902 }, { x: 0.066, y: 0.072, z: 0.076 })
    // Open below the brow at the front, to the face.
    const brow = Math.max(0.89 - p.z, p.y - 0.0)
    const cap = Math.max(shell, -brow, 0.85 - p.z)
    // The crest, a tall arc front to back, and its plume falling behind.
    const arc = (Math.hypot((p.y + 0.015) / 0.12, (p.z - 0.945) / 0.105) - 1) * 0.1
    const crest = Math.max(Math.abs(p.x) - 0.014, arc, 0.95 - p.z)
    const plume = capsule(p, { x: 0, y: -0.125, z: 0.98 }, { x: 0, y: -0.15, z: 0.85 }, 0.018)
    return Math.min(cap, crest, plume)
}

const penthesilea: Field = (point) => {
    const reach = Math.hypot(point.x, point.y) - 0.33
    if (reach > 0.05) return { distance: reach, material: BODY }
    // Turned to her right, shield first.
    const p = turned(point, -0.6)
    let body = smin(chiton(p), bead(p), 0.01)
    const { torso, body: upper } = figure(p, 0.68)
    body = smin(body, upper, 0.03)
    body = Math.min(body, head(p, 0.89))
    const { face, rim } = shield(p)
    body = Math.min(body, face)
    // The right hand grips the spear; the left is behind the shield.
    const shoulderR = { x: 0.088, y: 0, z: 0.75 }
    const elbowR = { x: 0.15, y: 0.05, z: 0.65 }
    const hand = { x: SPEAR.x, y: SPEAR.y, z: 0.73 }
    body = smin(body, capsule(p, shoulderR, elbowR, 0.025), 0.015)
    body = smin(body, capsule(p, elbowR, hand, 0.022), 0.01)
    body = Math.min(body, sphere(p, hand, 0.024))
    body = smin(
        body,
        capsule(p, { x: -0.088, y: 0, z: 0.75 }, { x: -0.14, y: 0.03, z: 0.6 }, 0.025),
        0.015
    )
    let trim = Math.max(torso - 0.008, 0.6 - p.z, p.z - 0.785)
    trim = Math.min(trim, lappets(p))
    trim = Math.min(trim, helmet(p))
    trim = Math.min(trim, rim)
    trim = Math.min(
        trim,
        capsule(p, { x: SPEAR.x, y: SPEAR.y, z: 0.14 }, { x: SPEAR.x, y: SPEAR.y, z: 1.1 }, 0.012)
    )
    trim = Math.min(
        trim,
        ellipsoid(p, { x: SPEAR.x, y: SPEAR.y, z: 1.16 }, { x: 0.026, y: 0.009, z: 0.075 })
    )
    return pick(body, trim)
}

// --- C2 · Penthesilea nearer the vase: a short chiton, bare legs in greaves, a fuller crest -----

const foot = lathe(FOOT)
const shortChiton = lathe(
    [
        [0.13, 0.455],
        [0.134, 0.47],
        [0.122, 0.515],
        [0.108, 0.555],
        [0.096, 0.59]
    ],
    pleats(14, 0.455, 0.59, 0.016, 0.005)
)
// Her left leg forward, towards the foe.
const LEGS = [
    {
        hip: { x: -0.045, y: 0.0, z: 0.5 },
        knee: { x: -0.052, y: 0.045, z: 0.33 },
        ankle: { x: -0.056, y: 0.03, z: 0.175 }
    },
    {
        hip: { x: 0.045, y: 0.0, z: 0.5 },
        knee: { x: 0.058, y: -0.012, z: 0.33 },
        ankle: { x: 0.062, y: -0.03, z: 0.175 }
    }
]

function legs(p: Vec): { legs: number; greaves: number } {
    let near = Infinity
    let greaves = Infinity
    for (const { hip, knee, ankle } of LEGS) {
        const shin = capsule(p, knee, ankle, 0.024)
        near = Math.min(near, capsule(p, hip, knee, 0.03), shin)
        near = Math.min(
            near,
            ellipsoid(p, add(ankle, { x: 0, y: 1, z: 0 }, 0.02), { x: 0.024, y: 0.04, z: 0.02 })
        )
        greaves = Math.min(greaves, Math.max(shin - 0.005, p.z - 0.315, 0.2 - p.z))
    }
    return { legs: near, greaves }
}

function plumedHelmet(p: Vec): number {
    const shell = ellipsoid(p, { x: 0, y: 0.006, z: 0.902 }, { x: 0.066, y: 0.072, z: 0.076 })
    const brow = Math.max(0.89 - p.z, p.y - 0.0)
    const cap = Math.max(shell, -brow, 0.85 - p.z)
    // A crest of horsehair, widening as it rises, sweeping back into a plume down her back.
    const arc = (Math.hypot((p.y + 0.02) / 0.125, (p.z - 0.945) / 0.11) - 1) * 0.1
    const width = 0.011 + 0.014 * smoothstep(0.95, 1.05, p.z)
    const crest = Math.max(Math.abs(p.x) - width, arc, 0.95 - p.z)
    const plume = capsule(p, { x: 0, y: -0.13, z: 0.96 }, { x: 0, y: -0.16, z: 0.78 }, 0.02)
    return Math.min(cap, smin(crest, plume, 0.03))
}

const penthesileaLegs: Field = (point) => {
    const reach = Math.hypot(point.x, point.y) - 0.33
    if (reach > 0.05) return { distance: reach, material: BODY }
    const p = turned(point, -0.6)
    let body = smin(foot(p), bead(p), 0.01)
    body = Math.min(body, shortChiton(p))
    const { legs: legDistance, greaves } = legs(p)
    body = Math.min(body, legDistance)
    const { torso, body: upper } = figure(p, 0.68)
    body = smin(body, upper, 0.03)
    body = Math.min(body, head(p, 0.89))
    const { face, rim } = shield(p)
    body = Math.min(body, face)
    const shoulderR = { x: 0.088, y: 0, z: 0.75 }
    const elbowR = { x: 0.15, y: 0.05, z: 0.65 }
    const hand = { x: SPEAR.x, y: SPEAR.y, z: 0.73 }
    body = smin(body, capsule(p, shoulderR, elbowR, 0.025), 0.015)
    body = smin(body, capsule(p, elbowR, hand, 0.022), 0.01)
    body = Math.min(body, sphere(p, hand, 0.024))
    body = smin(
        body,
        capsule(p, { x: -0.088, y: 0, z: 0.75 }, { x: -0.14, y: 0.03, z: 0.6 }, 0.025),
        0.015
    )
    let trim = Math.max(torso - 0.008, 0.6 - p.z, p.z - 0.785)
    trim = Math.min(trim, lappets(p), greaves, plumedHelmet(p), rim)
    trim = Math.min(
        trim,
        capsule(p, { x: SPEAR.x, y: SPEAR.y, z: 0.14 }, { x: SPEAR.x, y: SPEAR.y, z: 1.1 }, 0.012)
    )
    trim = Math.min(
        trim,
        ellipsoid(p, { x: SPEAR.x, y: SPEAR.y, z: 1.16 }, { x: 0.026, y: 0.009, z: 0.075 })
    )
    return pick(body, trim)
}

export const AMAZON_DESIGNS: Record<string, AmazonDesign> = {
    A: { label: 'A · Staunton queen in a chiton', field: stauntonQueen, radius: 0.31, top: 1.15 },
    B: { label: 'B · Mattei amazon drawing her bow', field: matteiArcher, radius: 0.35, top: 1.17 },
    C: {
        label: 'C · Penthesilea: helmet, shield, spear',
        field: penthesilea,
        radius: 0.34,
        top: 1.25
    },
    C2: {
        label: 'C2 · Penthesilea: short chiton, greaves, plumed crest',
        field: penthesileaLegs,
        radius: 0.34,
        top: 1.25
    }
}
