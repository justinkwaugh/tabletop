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
const length = (v: Vec) => Math.hypot(v.x, v.y, v.z)
const cross = (a: Vec, b: Vec): Vec => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
})

function capsule(p: Vec, a: Vec, b: Vec, r: number): number {
    const pa = sub(p, a)
    const ba = sub(b, a)
    const h = clamp(dotv(pa, ba) / dotv(ba, ba))
    return Math.hypot(pa.x - ba.x * h, pa.y - ba.y * h, pa.z - ba.z * h) - r
}

// A capsule whose radius runs from `ra` at `a` to `rb` at `b`.
function roundCone(p: Vec, a: Vec, b: Vec, ra: number, rb: number): number {
    const ba = sub(b, a)
    const l2 = dotv(ba, ba)
    const rr = ra - rb
    const a2 = l2 - rr * rr
    const pa = sub(p, a)
    const y = dotv(pa, ba)
    const z = y - l2
    const x = add({ x: pa.x * l2, y: pa.y * l2, z: pa.z * l2 }, ba, -y)
    const x2 = dotv(x, x)
    const y2 = y * y * l2
    const z2 = z * z * l2
    const k = Math.sign(rr) * rr * rr * x2
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) / l2 - rb
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) / l2 - ra
    return (Math.sqrt((x2 * a2) / l2) + y * rr) / l2 - ra
}

function ellipsoid(p: Vec, c: Vec, r: Vec): number {
    const q = sub(p, c)
    const k0 = Math.hypot(q.x / r.x, q.y / r.y, q.z / r.z)
    const k1 = Math.hypot(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z))
    return k1 === 0 ? -Math.min(r.x, r.y, r.z) : (k0 * (k0 - 1)) / k1
}

// The point turned about the upright axis, so a figure faces a little aside.
// --- Bounds: what spares the renderer working out the parts of a figure far from a point -----
// A costly part lies inside a capsule round it, and beyond the capsule its distance is at least
// half the distance to the capsule: its blades, curls and folds take their distances short, but
// never by half. A part whose bound lies beyond the nearest part already found cannot be the
// nearest, so the field leaves it out and returns the very same distance and material.
type Bound = { a: Vec; b: Vec; radius: number }
// Room for the blends that swell a part a little past its pieces.
const BOUND_ROOM = 0.005
// Room for rounding, where an exact bound stands against a distance to leave a part out.
const EXACT = 1e-9
// The capsule from `a` to `b` round every ball, given by its centre and radius.
function boundOf(a: Vec, b: Vec, balls: readonly (readonly [Vec, number])[]): Bound {
    const radius = Math.max(...balls.map(([centre, reach]) => toSegment(centre, a, b) + reach))
    return { a, b, radius: radius + BOUND_ROOM }
}
// The distance from `p` to the segment from `a` to `b`, which may be a point, worked out
// without making vectors: bounds ask it often, of points mostly far from their parts.
function toSegment(p: Vec, a: Vec, b: Vec): number {
    const px = p.x - a.x
    const py = p.y - a.y
    const pz = p.z - a.z
    const bx = b.x - a.x
    const by = b.y - a.y
    const bz = b.z - a.z
    const span = bx * bx + by * by + bz * bz
    const h = span === 0 ? 0 : clamp((px * bx + py * by + pz * bz) / span)
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h)
}
const beyond = (p: Vec, { a, b, radius }: Bound) => (toSegment(p, a, b) - radius) * 0.5

function turned(p: Vec, angle: number): Vec {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z }
}

function pick(body: number, trim: number): Hit {
    return body <= trim ? { distance: body, material: BODY } : { distance: trim, material: TRIM }
}

// The third material, after the body and the trim: the stone the board's arrows are cut from.
export const ARROW_STONE = 2

function pickOf(body: number, trim: number, stone: number): Hit {
    return stone < Math.min(body, trim)
        ? { distance: stone, material: ARROW_STONE }
        : pick(body, trim)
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
const foot = lathe(FOOT)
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
// The archer's chiton alone, standing on FOOT_TOP: flaring a little where it meets the ground,
// its pleats running down to the floor.
const SKIRT_PLEATS = 13
const skirtCloth = lathe(
    [
        [0.19, FOOT_TOP - 0.012],
        [0.191, FOOT_TOP + 0.004],
        [0.185, FOOT_TOP + 0.03],
        [0.174, FOOT_TOP + 0.07],
        [0.157, 0.285],
        ...CHITON.slice(FOOT.length + 2)
    ],
    pleats(SKIRT_PLEATS, FOOT_TOP - 0.04, 0.58, 0.017, 0.005)
)
// Between the folds the hem lifts off the ground, so its edge waves with them.
function skirt(p: Vec): number {
    const angle = Math.atan2(p.y, p.x)
    const sway = 0.5 * Math.sin(FOOT_TOP * 11 + angle * 2)
    const groove = 0.5 + 0.5 * Math.cos(SKIRT_PLEATS * angle + sway)
    const hem = FOOT_TOP - 0.004 + 0.008 * groove * groove
    return Math.max(skirtCloth(p), hem - p.z)
}

// Her chiton's upper layer folded down over the belt and bloused to her hips.
const chitonFold = overfold(0.5, 0.6, 0.122, 0.072)
// The top of her skirt and of its overfold: both are turned, and so end there.
const SKIRT_TOP = Math.max(CHITON[CHITON.length - 1][1], 0.6)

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
const SIDE = { x: 0, y: 1, z: 0 }
const NOCK = { x: 0.0, y: 0.085, z: 0.835 }
const GRIP = add(NOCK, AIM, 0.33)
const BOW_LINE = add(GRIP, AIM, 0.012)
const BOW_THICK = 0.0125
// The arrow passes the bow on her thumb's side, resting on her thumb, its head clear of her fist.
const ARROW = normalize(sub(add(BOW_LINE, SIDE, BOW_THICK + 0.0065), NOCK))
const ARROW_HEAD = add(NOCK, ARROW, length(sub(BOW_LINE, NOCK)) + 0.033)
const ARROW_TIP = add(ARROW_HEAD, ARROW, 0.042)
const ARROW_ACROSS = normalize(add(SIDE, ARROW, -ARROW.y))
// Her chest turned a little towards the target, as an archer stands open, so her head turns no
// further over her bow shoulder than a neck can and her bow arm reaches forward of her back.
const OPEN = (15 * Math.PI) / 180
// Her shoulders a little forward of her middle, where the arms hang from a body, not its spine.
const SHOULDER_L = turned({ x: 0.088, y: 0.01, z: 0.745 }, -OPEN)
const SHOULDER_R = turned({ x: -0.088, y: 0.01, z: 0.745 }, -OPEN)
// The drawing elbow out behind her right shoulder, in line with the arrow, her upper arm and
// forearm as long as her bow arm's.
const ELBOW_R = { x: -0.174, y: 0.076, z: 0.821 }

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
    // A straight grip for her fist, the limbs curving from either end of it.
    const a = Math.max(0, (Math.abs(s) - 0.22) / 0.78)
    const out = 0.012 + 0.04 * Math.sin(Math.PI * a) - 0.045 * a * a
    return add(add(GRIP, LIMBS, 0.18 * s), AIM, out)
})
const BOW_BOX = {
    low: {
        x: Math.min(...bowPoints.map((q) => q.x), NOCK.x, ARROW_TIP.x) - 0.03,
        z: Math.min(...bowPoints.map((q) => q.z), NOCK.z, ARROW_TIP.z) - 0.03
    },
    high: {
        x: Math.max(...bowPoints.map((q) => q.x), NOCK.x, ARROW_TIP.x) + 0.03,
        z: Math.max(...bowPoints.map((q) => q.z), NOCK.z, ARROW_TIP.z) + 0.03
    }
}

const BOW_LIMBS_BOUND = boundOf(
    bowPoints[0],
    bowPoints[bowPoints.length - 1],
    bowPoints.map((point) => [point, BOW_THICK])
)

// The bow and its arrow, leaving out its limbs or the arrow where they lie beyond `nearest`.
function drawnBow(p: Vec, nearest = Infinity): { bow: number; arrow: number } {
    const outside = Math.max(
        BOW_BOX.low.x - p.x,
        p.x - BOW_BOX.high.x,
        BOW_BOX.low.z - p.z,
        p.z - BOW_BOX.high.z,
        Math.abs(p.y - NOCK.y) - 0.045
    )
    if (outside > 0.02) return { bow: outside, arrow: outside }
    // The string drawn back to a point at the nock.
    const first = bowPoints[0]
    const last = bowPoints[bowPoints.length - 1]
    let bow = Math.min(capsule(p, first, NOCK, 0.0035), capsule(p, last, NOCK, 0.0035))
    if (beyond(p, BOW_LIMBS_BOUND) <= nearest) {
        for (let i = 0; i < bowPoints.length - 1; i++) {
            const middle = Math.abs(i / (bowPoints.length - 2) - 0.5) * 2
            const thick = BOW_THICK - 0.0055 * middle
            bow = Math.min(bow, capsule(p, bowPoints[i], bowPoints[i + 1], thick))
        }
    }
    if (beyond(p, ARROW_BOUND) > nearest) return { bow, arrow: Infinity }
    // The arrow's butt on the string, its fletching ahead of her fingers and its head past her fist.
    let arrow = capsule(p, add(NOCK, ARROW, 0.004), ARROW_HEAD, 0.005)
    arrow = Math.min(arrow, arrowHead(p))
    arrow = Math.min(arrow, vanes(p, FLETCH_AT, ARROW, LIMBS, ARROW_ACROSS, FLETCHING, 0.0014))
    return { bow, arrow }
}

// A Scythian head of three blades, barbed at the back and narrowing to its point, and the three
// feathers of an arrow's fletching, each an outline in (along the arrow, out from it).
type Outline = [number, number][]
const HEAD_OUTLINE: Outline = [
    [-0.006, 0],
    [-0.006, 0.0055],
    [0, 0.0105],
    [0.042, 0]
]
const FLETCHING: Outline = [
    [0, 0],
    [0, 0.0095],
    [0.04, 0.0075],
    [0.048, 0]
]
const FLETCH_AT = add(NOCK, ARROW, 0.026)
// Its shaft, its head and its fletching.
const ARROW_BOUND = boundOf(NOCK, ARROW_TIP, [
    [NOCK, 0.005],
    [ARROW_TIP, 0.005],
    [add(ARROW_HEAD, ARROW, -0.008), 0.0117],
    [FLETCH_AT, 0.011],
    [add(FLETCH_AT, ARROW, 0.048), 0.011]
])

// Three blades round an arrow at `base`, pointing along `along`, one of them towards `up`.
function vanes(
    p: Vec,
    base: Vec,
    along: Vec,
    up: Vec,
    across: Vec,
    shape: Outline,
    thickness: number
): number {
    const d = sub(p, base)
    const t = dotv(d, along)
    const u = dotv(d, up)
    const v = dotv(d, across)
    // Folded onto the nearest blade.
    const sector = (2 * Math.PI) / 3
    const angle = Math.atan2(v, u)
    const turn = angle - sector * Math.round(angle / sector)
    const radial = Math.hypot(u, v)
    return Math.max(
        outline(shape, t, radial * Math.cos(turn)),
        Math.abs(radial * Math.sin(turn)) - thickness
    )
}

function arrowHead(p: Vec): number {
    const blades = vanes(p, ARROW_HEAD, ARROW, LIMBS, ARROW_ACROSS, HEAD_OUTLINE, 0.0012)
    // Its socket, round where the blades meet.
    const socket = roundCone(
        p,
        add(ARROW_HEAD, ARROW, -0.008),
        add(ARROW_HEAD, ARROW, 0.024),
        0.0048,
        0.0018
    )
    return Math.min(blades, socket)
}

// Signed distance to a convex outline, given clockwise in (t, r).
function outline(shape: Outline, t: number, r: number): number {
    let inside = -Infinity
    let edge = Infinity
    for (let i = 0; i < shape.length; i++) {
        const [ax, ay] = shape[i]
        const [bx, by] = shape[(i + 1) % shape.length]
        const ex = bx - ax
        const ey = by - ay
        const span = Math.hypot(ex, ey)
        inside = Math.max(inside, ((r - ay) * ex - (t - ax) * ey) / span)
        const h = clamp(((t - ax) * ex + (r - ay) * ey) / (span * span))
        edge = Math.min(edge, Math.hypot(t - ax - ex * h, r - ay - ey * h))
    }
    return inside > 0 ? edge : inside
}

// A quiver hanging down her back, gold round its mouth, arrows standing out of it behind her
// right shoulder where her drawing hand can reach them.
const QUIVER = { low: { x: -0.015, y: -0.088, z: 0.56 }, high: { x: -0.06, y: -0.092, z: 0.84 } }
const QUIVER_AXIS = normalize(sub(QUIVER.high, QUIVER.low))
const QUIVER_LENGTH = length(sub(QUIVER.high, QUIVER.low))
const QUIVER_RADIUS = 0.021
const QUIVER_WALL = 0.003
// The arrows in it, fanned a little as they lean on its rim.
const QUIVER_ARROWS = [
    { x: 0.007, y: 0, z: 0 },
    { x: -0.004, y: 0.007, z: 0 },
    { x: -0.004, y: -0.007, z: 0 }
].map((offset) => {
    const from = add(add(QUIVER.high, QUIVER_AXIS, -0.05), offset, 1)
    const to = add(add(from, QUIVER_AXIS, 0.15), offset, 1.4)
    // Nock uppermost, pointing down into the quiver.
    const along = normalize(sub(from, to))
    const up = normalize(cross(along, { x: 1, y: 0, z: 0 }))
    return { from, to, along, up, across: cross(along, up) }
})
// Its outside, an open tube with a rounded foot.
function quiverOuter(p: Vec): number {
    const t = dotv(sub(p, QUIVER.low), QUIVER_AXIS)
    return Math.max(capsule(p, QUIVER.low, QUIVER.high, QUIVER_RADIUS), t - QUIVER_LENGTH)
}
function quiver(p: Vec): { case: number; outer: number; mouth: number; arrows: number } {
    const d = sub(p, QUIVER.low)
    const t = dotv(d, QUIVER_AXIS)
    const radial = length(add(d, QUIVER_AXIS, -t))
    const outer = quiverOuter(p)
    const hollow = Math.max(radial - QUIVER_RADIUS + QUIVER_WALL, 0.03 - t)
    const caseDistance = Math.max(outer, -hollow)
    const mouth = Math.max(
        Math.abs(radial - QUIVER_RADIUS + QUIVER_WALL * 0.5) - QUIVER_WALL * 0.5 - 0.0035,
        Math.abs(t - QUIVER_LENGTH + 0.008) - 0.009
    )
    let arrows = Infinity
    for (const { from, to, along, up, across } of QUIVER_ARROWS) {
        arrows = Math.min(arrows, capsule(p, from, to, 0.0045))
        arrows = Math.min(
            arrows,
            vanes(p, add(to, along, 0.006), along, up, across, FLETCHING, 0.0014)
        )
    }
    return { case: caseDistance, outer, mouth, arrows }
}

// The chiton's top, as the wounded amazons wear it: its front and back drawn up to a pin on top
// of her right shoulder, the one that drops as she leans, leaving the top of that shoulder bare
// and her side under the arm. Its top edge falls from the pin across her front and back, and
// steeply between her breasts to under her left, which it leaves bare with her left shoulder, so
// nothing lies across the bow side for the string to catch. Its other edge falls from the pin
// straight down her side, to stop above the belt.
const neckline = (x: number) => 0.63 + 0.21 * smoothstep(0.05, -0.045, x)
// How steeply the top edge falls from the pin towards her neck.
const NECK_FALL = 1.2
// How bunched the cloth is round the pin.
const GATHER = 0.009
// The deepest her top's folds go, a bound drape() never exceeds: its fan, and the cloth puffed
// and creased round the pin.
const DRAPE_FOLDS = 0.0032 + 1.7 * GATHER + EXACT

// How far outside the cloth's edge, along the neckline before it is pinned.
function belowNeckline(upper: Vec): number {
    const slope = (neckline(upper.x + 0.002) - neckline(upper.x - 0.002)) / 0.004
    return (upper.z - neckline(upper.x)) / Math.sqrt(1 + slope * slope)
}

// The chiton's top over `body`, drawn up to the pin, or not yet, as it lies over both shoulders
// before the pin is put where it sits on them.
function drape(upper: Vec, body: number, pinned: boolean): number {
    if (!pinned) return Math.max(body - 0.008, belowNeckline(upper))
    const at = pinAt()
    const edge = (x: number) => smin(at.z - NECK_FALL * (x - at.x), neckline(x), 0.02)
    const slope = (edge(upper.x + 0.002) - edge(upper.x - 0.002)) / 0.004
    const top = (upper.z - edge(upper.x)) / Math.sqrt(1 + slope * slope)
    const side = smin(at.x - upper.x, standing(upper).z - BELT_Z - 0.016, 0.012)
    const below = Math.max(top, side)
    // Folds fanning down from the pin, and bunched round it: puffed in a ring about it, creased
    // in ridges running into it.
    const fan = Math.atan2(upper.z - at.z, upper.x - at.x)
    const fromPin = Math.hypot(upper.x - at.x, upper.z - at.z)
    const d = sub(upper, at)
    const r = length(d)
    const round = Math.atan2(dotv(d, cross(PIN_NORMAL, { x: 1, y: 0, z: 0 })), d.x)
    const ring = (r / 0.016) * Math.exp(1 - r / 0.016)
    const folds =
        0.0032 * Math.cos(16 * fan) * smoothstep(0.02, 0.08, fromPin) +
        GATHER * ring +
        0.7 * GATHER * Math.cos(9 * round) * smoothstep(0.006, 0.02, r) * Math.exp(-r / 0.05)
    // Its creases steepen it, so the distance to it is taken short.
    const cloth = Math.max((body - 0.008 - folds) * 0.55, below)
    // Its hem rolled along the edge.
    const hem = Math.max(body - 0.0135, Math.abs(below) - 0.0065)
    return Math.min(cloth, hem)
}

// A rounded block about `centre`, its half sizes along the bow's limbs, the aim and her side.
function block(p: Vec, centre: Vec, half: Vec, round: number): number {
    const d = sub(p, centre)
    const ox = Math.abs(dotv(d, LIMBS)) - (half.x - round)
    const oy = Math.abs(dotv(d, AIM)) - (half.y - round)
    const oz = Math.abs(dotv(d, SIDE)) - (half.z - round)
    return (
        Math.hypot(Math.max(ox, 0), Math.max(oy, 0), Math.max(oz, 0)) +
        Math.min(Math.max(ox, oy, oz), 0) -
        round
    )
}

// A finger curled round an upright rod through `centre` (the bow's grip, or the string), `up`
// along it, sweeping from angle `from` to `to` measured from the aim towards her side.
function curled(p: Vec, centre: Vec, up: number, bend: number, from: number, to: number) {
    const d = sub(p, centre)
    const u = dotv(d, LIMBS) - up
    const a = dotv(d, AIM)
    const b = dotv(d, SIDE)
    const angle = Math.atan2(b, a)
    if (angle >= from && angle <= to) return Math.hypot(Math.hypot(a, b) - bend, u) - FINGER
    let end = Infinity
    for (const at of [from, to]) {
        end = Math.min(
            end,
            Math.hypot(a - bend * Math.cos(at), b - bend * Math.sin(at), u) - FINGER
        )
    }
    return end
}
const FINGER = 0.0052
const at = (base: Vec, aim: number, limbs: number, side: number): Vec =>
    add(add(add(base, AIM, aim), LIMBS, limbs), SIDE, side)

// A finger or thumb bent at its joints through `points`, narrowing from `r` to `tip`.
function jointed(p: Vec, points: Vec[], r: number, tip: number): number {
    let d = Infinity
    const last = points.length - 1
    for (let i = 0; i < last; i++) {
        const from = r + ((tip - r) * i) / last
        const to = r + ((tip - r) * (i + 1)) / last
        d = Math.min(d, roundCone(p, points[i], points[i + 1], from, to))
    }
    return d
}

// Her left hand round the bow's grip, the back of her hand towards her back: her fingers wrap
// the grip from the target's side and end just round its front, and her thumb lies along the
// front above them, pointing at the target, the arrow resting on it.
const BOW_WRIST = at(BOW_LINE, -0.032, -0.03, -0.016)
const BOW_PALM = {
    centre: at(BOW_LINE, -0.01, -0.032, -0.017),
    half: { x: 0.022, y: 0.016, z: 0.0085 }
}
const BOW_BEND = BOW_THICK + FINGER - 0.0008
// Each finger's height up the grip, and how far round it reaches.
const BOW_FINGERS = [
    [-0.017, 0.6],
    [-0.0275, 0.75],
    [-0.038, 0.75],
    [-0.048, 0.65]
]
const BOW_THUMB = [
    at(BOW_LINE, -0.022, -0.026, 0.004),
    at(BOW_LINE, -0.008, -0.012, 0.0195),
    at(BOW_LINE, 0.012, -0.009, 0.0185)
]
function bowHand(q: Vec): number {
    let hand = block(q, BOW_PALM.centre, BOW_PALM.half, 0.0055)
    for (const [up, to] of BOW_FINGERS) {
        hand = smin(hand, curled(q, BOW_LINE, up, BOW_BEND, -1.8, to), 0.003)
    }
    const thumb = jointed(q, BOW_THUMB, 0.0066, 0.0052)
    return smin(hand, thumb, 0.003)
}

// Her right hand drawing with the pinch of the vases, a loose fist behind the nock with its back
// turned out: the arrow's butt held between the side of her bent first finger, under it, and the
// pad of her thumb lying along it on top, the rest of her fingers curled into her palm below.
const DRAW_WRIST = at(NOCK, -0.044, -0.019, 0.004)
const DRAW_FINGERS = [
    // Down the knuckles from the first finger: height, how far forward the knuckle, radius,
    // length and how hard the finger bends at its knuckle.
    { limbs: -0.0095, aim: -0.006, r: 0.0047, size: 1, bend: 50 },
    { limbs: -0.0185, aim: -0.0055, r: 0.0049, size: 1.06, bend: 55 },
    { limbs: -0.0275, aim: -0.0075, r: 0.0046, size: 0.98, bend: 60 },
    { limbs: -0.036, aim: -0.0105, r: 0.0041, size: 0.8, bend: 65 }
].map(({ limbs, aim, r, size, bend }) => {
    const points = [{ aim, side: 0.009 }]
    // Each joint turns the finger further from pointing at the target towards her face.
    for (const [degrees, long] of [
        [bend, 0.017],
        [bend + 90, 0.011],
        [bend + 145, 0.009]
    ]) {
        const turn = (degrees * Math.PI) / 180
        const last = points[points.length - 1]
        points.push({
            aim: last.aim + Math.cos(turn) * long * size,
            side: last.side - Math.sin(turn) * long * size
        })
    }
    return {
        r,
        knuckle: at(NOCK, aim, limbs, 0.009),
        joints: points.map((point) => at(NOCK, point.aim, limbs, point.side))
    }
})
const DRAW_PALM = {
    centre: at(NOCK, -0.024, -0.0225, 0.0045),
    half: { x: 0.0175, y: 0.016, z: 0.0065 }
}
// Her thumb from the heel of her hand, its pad on the arrow's butt.
const DRAW_THUMB = [
    at(NOCK, -0.032, -0.002, -0.001),
    at(NOCK, -0.018, 0.0065, -0.002),
    at(NOCK, -0.007, 0.0095, -0.001),
    at(NOCK, 0.003, 0.0095, 0.0)
]
function drawHand(q: Vec): number {
    let hand = block(q, DRAW_PALM.centre, DRAW_PALM.half, 0.0055)
    for (const { r, knuckle, joints } of DRAW_FINGERS) {
        hand = smin(hand, sphere(q, knuckle, r + 0.0009), 0.004)
        hand = smin(hand, jointed(q, joints, r, r * 0.82), 0.0025)
    }
    const thumb = jointed(q, DRAW_THUMB, 0.0066, 0.0044)
    return smin(hand, thumb, 0.004)
}

// The bow arm all but straight out to the grip, its elbow turned down and a little out as an
// archer's is and bent just short of locking, and the drawing arm folded hard. Each narrows from
// the shoulder to the wrist, the point of its elbow showing.
const BOW_REACH = normalize(sub(BOW_WRIST, SHOULDER_L))
const ELBOW_DROP = normalize(
    add({ x: 0, y: -0.4, z: -1 }, BOW_REACH, 0.4 * BOW_REACH.y + BOW_REACH.z)
)
const ELBOW_L = add(add(SHOULDER_L, sub(BOW_WRIST, SHOULDER_L), 0.5), ELBOW_DROP, 0.016)
// The point of an elbow, outside its bend.
function elbowPoint(shoulder: Vec, elbow: Vec, wrist: Vec): Vec {
    const inside = add(normalize(sub(shoulder, elbow)), normalize(sub(wrist, elbow)), 1)
    return add(elbow, normalize(inside), -0.011)
}
const ELBOW_POINT_L = elbowPoint(SHOULDER_L, ELBOW_L, BOW_WRIST)
const ELBOW_POINT_R = elbowPoint(SHOULDER_R, ELBOW_R, DRAW_WRIST)
function arms(q: Vec): number {
    const bowUpper = roundCone(q, SHOULDER_L, ELBOW_L, 0.029, 0.021)
    const bowFore = roundCone(q, ELBOW_L, BOW_WRIST, 0.021, 0.0155)
    const bowArm = smin(smin(bowUpper, bowFore, 0.006), sphere(q, ELBOW_POINT_L, 0.01), 0.008)
    const upper = roundCone(q, SHOULDER_R, ELBOW_R, 0.029, 0.021)
    const fore = roundCone(q, ELBOW_R, DRAW_WRIST, 0.021, 0.0155)
    const drawArm = smin(smin(upper, fore, 0.006), sphere(q, ELBOW_POINT_R, 0.01), 0.008)
    return Math.min(bowArm, drawArm)
}

const HEAD = { x: 0.012, y: 0.004, z: 0.89 }
const HAIR = { x: 0.069, y: 0.063, z: 0.077 }
// Where her hair is gathered at her nape, from the middle of her head.
const KNOT = { x: -0.06, y: 0, z: -0.038 }

// Her curls, close over her head from the hairline, gathered in a low knot at her nape.
function hair(q: Vec): number {
    const d = sub(q, HEAD)
    const curls =
        Math.cos(160 * (d.x + 0.5 * d.z)) *
        Math.cos(160 * (d.y - 0.4 * d.x)) *
        Math.cos(160 * (d.z + 0.3 * d.y))
    let cover = ellipsoid(d, { x: -0.004, y: 0, z: 0.004 }, HAIR)
    // Clear of her face below the hairline, and of her neck.
    cover = Math.max(cover, -Math.max(0.012 - d.x, d.z - 0.024))
    cover = Math.max(cover, -0.018 - 0.026 * smoothstep(0, -0.045, d.x) - d.z)
    const knot = ellipsoid(d, KNOT, { x: 0.026, y: 0.03, z: 0.022 })
    return (smin(cover, knot, 0.012) - 0.0035 * (0.5 + 0.5 * curls)) * 0.7
}

// The radius of her hair round her head, at `angle` from the front and `height` above its middle.
function hairRadius(angle: number, height: number): number {
    const across = 1 / Math.hypot(Math.cos(angle) / HAIR.x, Math.sin(angle) / HAIR.y)
    return across * Math.sqrt(Math.max(0, 1 - (height / HAIR.z) ** 2)) + 0.004
}

// The stephane of Hera and the queens on the vases: a slim gold diadem set back on her curls,
// rising to a pointed crescent over her brow, its edge rolled.
function stephane(q: Vec): number {
    const x = q.x - HEAD.x
    const y = q.y - HEAD.y
    const angle = Math.atan2(y, x)
    const rho = Math.hypot(x, y)
    const front = (0.5 + 0.5 * Math.cos(angle)) ** 4
    // Lower behind, so it slants up over her brow as a tiara does.
    const low = 0.906 + 0.016 * (0.5 + 0.5 * Math.cos(angle))
    const rise = low + 0.006 + 0.034 * front
    const z = clamp(q.z, low, rise)
    // Leaning out a little as it rises, off her curls.
    const surface = hairRadius(angle, z - HEAD.z) + 0.001 + 0.25 * (z - low)
    const blade = Math.max(Math.abs(rho - surface) - 0.003, low - q.z, q.z - rise)
    const rimAt = hairRadius(angle, rise - HEAD.z) + 0.001 + 0.25 * (rise - low)
    const rim = Math.hypot(rho - rimAt, q.z - rise) - 0.0042
    return Math.min(blade, rim)
}

// Her body in its clothes, without her head, arms or quiver: `q` the point as she leans, `t` as
// she also turns open, which her quiver and what she wears on it turn with.
function dressed(p: Vec, pinned = true): { q: Vec; t: Vec; dress: number } {
    const q = leaned(p)
    const t = turned(q, OPEN)
    const { body: figured } = figure(t, 0.68)
    // A soft bust, set apart and standing out, so her front reads from her back.
    const bust = Math.min(
        sphere(t, { x: 0.047, y: 0.05, z: 0.695 }, 0.034),
        sphere(t, { x: -0.047, y: 0.05, z: 0.695 }, 0.034)
    )
    const upper = smin(figured, bust, 0.02)
    // Her waist, narrowing from the hips to the ribs, so the dress meets her without a ledge.
    const waist = ellipsoid(t, { x: 0, y: 0, z: 0.615 }, { x: 0.07, y: 0.055, z: 0.06 })
    const torso = smin(upper, waist, 0.04)
    // Her skirt and its overfold end at the belt, so above it they lie no nearer than their
    // height below her; blended into her body by 0.03, they leave it as it is when farther
    // than that from it, and are not worked out.
    const dress =
        p.z - SKIRT_TOP > torso + 0.03 + EXACT
            ? torso
            : smin(Math.min(skirt(p), chitonFold(p)), torso, 0.03)
    // Her top lies over her torso, out by its cloth less its deepest folds.
    const topBound = Math.min((torso - 0.008 - DRAPE_FOLDS) * 0.55, torso - 0.0135)
    return { q, t, dress: topBound > dress ? dress : Math.min(dress, drape(t, torso, pinned)) }
}

// Her clothes and quiver together, as a belt drawn round both sees them.
const girthOf = (dress: number, quiverOuter: number) => smin(dress, quiverOuter, 0.025)

// Her belt, gold, drawn round her clothes and her quiver together so it holds the quiver to her
// back: flat, with medallions spaced round it, one at her front, twice as tall as the belt is
// broad so they stand out of its edges, but hardly thicker, each laid on the belt where it lies.
const BELT_Z = 0.597
const MEDALLIONS = 8
const MEDALLION_STEP = (2 * Math.PI) / MEDALLIONS
// The cloth at the belt is the same pinned or not; unpinned, it is there before the pin is.
const beltGirth = (p: Vec) => {
    const { t, dress } = dressed(p, false)
    return girthOf(dress, quiver(t).outer)
}
const MEDALLION_AT = Array.from({ length: MEDALLIONS }, (_, k) => {
    const toward = { x: Math.sin(k * MEDALLION_STEP), y: Math.cos(k * MEDALLION_STEP), z: 0 }
    let inside = 0
    let outside = 0.2
    for (let i = 0; i < 30; i++) {
        const middle = (inside + outside) / 2
        if (beltGirth(add({ x: 0, y: 0, z: BELT_Z }, toward, middle)) < 0) inside = middle
        else outside = middle
    }
    const centre = add({ x: 0, y: 0, z: BELT_Z }, toward, inside + 0.0025)
    const e = 0.002
    const slope = (axis: Vec) => beltGirth(add(centre, axis, e)) - beltGirth(add(centre, axis, -e))
    const out = normalize({
        x: slope({ x: 1, y: 0, z: 0 }),
        y: slope({ x: 0, y: 1, z: 0 }),
        z: slope({ x: 0, y: 0, z: 1 })
    })
    const along = normalize(cross({ x: 0, y: 0, z: 1 }, out))
    return { centre, out, along, up: cross(out, along) }
})
function belt(p: Vec, girth: number): number {
    const strap = Math.max(girth - 0.0025, -girth - 0.004, Math.abs(p.z - BELT_Z) - 0.011)
    const k = Math.round(Math.atan2(p.x, p.y) / MEDALLION_STEP)
    const { centre, out, along, up } = MEDALLION_AT[(k + MEDALLIONS) % MEDALLIONS]
    const d = sub(p, centre)
    const above = dotv(d, out)
    const across = Math.hypot(dotv(d, along), dotv(d, up))
    const disc =
        Math.hypot(Math.max(across - 0.0228, 0), Math.max(Math.abs(above + 0.001) - 0.0018, 0)) -
        0.0009
    const rim = Math.hypot(across - 0.0225, above - 0.0013) - 0.0009
    const boss = Math.hypot(across, above - 0.0006) - 0.003
    // The belt passes behind each one, not through its face.
    const behind = Math.max(strap, 0.022 - across)
    return Math.min(behind, smin(Math.min(disc, rim), boss, 0.0015))
}

// The point of her body given as she turns open, where it is as she stands.
function standing(t: Vec): Vec {
    const q = turned(t, -OPEN)
    const c = Math.cos(LEAN)
    const s = Math.sin(LEAN)
    const x = q.x - WAIST.x
    const z = q.z - WAIST.z
    return { x: WAIST.x + x * c - z * s, y: q.y, z: WAIST.z + x * s + z * c }
}

// A woven cord: round, swelling and narrowing along its length as its plies twist.
const PLY = 0.007
const woven = (r: number, along: number, phase: number) =>
    r * (1 + 0.18 * Math.cos((2 * Math.PI * along) / PLY + phase))

// A woven cord through `points`.
function cordThrough(p: Vec, points: Vec[], r: number, phase: number): number {
    let nearest = Infinity
    let run = 0
    for (let i = 0; i + 1 < points.length; i++) {
        const a = points[i]
        const ba = sub(points[i + 1], a)
        const span = length(ba)
        const pa = sub(p, a)
        const h = clamp(dotv(pa, ba) / (span * span))
        const off = length(add(pa, ba, -h))
        nearest = Math.min(nearest, off - woven(r, run + h * span, phase))
        run += span
    }
    return nearest
}

// The quiver hangs from a loop of woven cord, wound twice round it below its mouth and passing
// up over her right shoulder to loop round the pin.
const LOOP_CORD = 0.0026
const LOOP_ON_QUIVER = add(QUIVER.low, QUIVER_AXIS, QUIVER_LENGTH - 0.035)
const LOOP_ROUND = normalize(cross(QUIVER_AXIS, { x: 1, y: 0, z: 0 }))
const LOOP_SHOULDER = { x: -0.07, y: 0, z: 0.75 }
const clothAt = (p: Vec, pinned = true) => dressed(standing(p), pinned).dress
// On the cloth over her shoulder, `degrees` round from her front towards her back, about a line
// across her through `centre`.
function onShoulder(centre: Vec, degrees: number, lift: number, pinned = true): Vec {
    const angle = (degrees * Math.PI) / 180
    const out = { x: 0, y: Math.cos(angle), z: Math.sin(angle) }
    let inside = 0
    let outside = 0.1
    for (let k = 0; k < 30; k++) {
        const middle = (inside + outside) / 2
        if (clothAt(add(centre, out, middle), pinned) < 0) inside = middle
        else outside = middle
    }
    return add(centre, out, inside + lift)
}

// The pin, on top of her right shoulder: found on the cloth before it is drawn up to the pin,
// which needs to know where the pin is.
const PIN_DEGREES = 72
const PIN_NORMAL = {
    x: 0,
    y: Math.cos((PIN_DEGREES * Math.PI) / 180),
    z: Math.sin((PIN_DEGREES * Math.PI) / 180)
}
const PIN_RING = 0.011
let pinFound: Vec | undefined
function pinAt(): Vec {
    pinFound ??= onShoulder(LOOP_SHOULDER, PIN_DEGREES, 0, false)
    return pinFound
}

// The cord's loop round the pin, lying on the cloth bunched about it.
function pinLoop(): Vec[] {
    const v = cross(PIN_NORMAL, { x: 1, y: 0, z: 0 })
    const ring = Array.from({ length: 16 }, (_, k) => {
        const a = (k * 2 * Math.PI) / 16
        const at = add(
            add(pinAt(), { x: 1, y: 0, z: 0 }, PIN_RING * Math.cos(a)),
            v,
            PIN_RING * Math.sin(a)
        )
        const centre = { ...LOOP_SHOULDER, x: at.x }
        const degrees = (Math.atan2(at.z - centre.z, at.y - centre.y) * 180) / Math.PI
        return onShoulder(centre, degrees, LOOP_CORD * 0.8)
    })
    return [...ring, ring[0]]
}

const PIN_LOOP = pinLoop()
const LOOP_STRANDS = [-1, 1].map((side) => {
    const x = LOOP_SHOULDER.x + side * 0.0045
    const centre = { ...LOOP_SHOULDER, x }
    const onCloth = (degrees: number, lift: number) => onShoulder(centre, degrees, lift)
    const leavingFor = (toward: Vec) => {
        const along = sub(toward, LOOP_ON_QUIVER)
        const round = normalize(add(along, QUIVER_AXIS, -dotv(along, QUIVER_AXIS)))
        return add(
            add(LOOP_ON_QUIVER, round, QUIVER_RADIUS + LOOP_CORD),
            { x: 1, y: 0, z: 0 },
            side * 0.0045
        )
    }
    const clear = (a: Vec, b: Vec) =>
        Array.from({ length: 24 }, (_, i) => add(a, sub(b, a), (i + 1) / 25)).every(
            (p) => clothAt(p) > LOOP_CORD * 0.5
        )
    // Drawn taut, it runs straight from the quiver to where it first meets her shoulder behind
    // the pin, then lies over it.
    const last = PIN_DEGREES + 24
    let touches = 150
    for (let degrees = 150; degrees >= last; degrees -= 2) {
        const at = onCloth(degrees, LOOP_CORD * 0.8)
        if (clear(leavingFor(at), at)) touches = degrees
    }
    const over = [touches]
    for (let degrees = touches - 18; degrees > last; degrees -= 18) over.push(degrees)
    if (touches > last) over.push(last)
    const resting = over.map((degrees) => onCloth(degrees, LOOP_CORD * 0.8))
    // Down to the loop round the pin, meeting it on her side of it.
    const end = resting[resting.length - 1]
    const meet = PIN_LOOP.reduce((best, at) =>
        length(sub(at, end)) < length(sub(best, end)) ? at : best
    )
    return [leavingFor(resting[0]), ...resting, add(meet, { x: 1, y: 0, z: 0 }, side * 0.003)]
})
function quiverLoop(t: Vec): number {
    const d = sub(t, LOOP_ON_QUIVER)
    const axial = dotv(d, QUIVER_AXIS)
    const across = add(d, QUIVER_AXIS, -axial)
    const radial = length(across)
    const round =
        Math.atan2(dotv(across, cross(QUIVER_AXIS, LOOP_ROUND)), dotv(across, LOOP_ROUND)) *
        (QUIVER_RADIUS + LOOP_CORD)
    let cord = Infinity
    for (const turn of [-1, 1]) {
        const off = Math.hypot(radial - QUIVER_RADIUS - LOOP_CORD * 0.7, axial - turn * 0.0027)
        cord = Math.min(cord, off - woven(LOOP_CORD, round, turn * 1.5))
    }
    for (const [i, strand] of [...LOOP_STRANDS, PIN_LOOP].entries()) {
        cord = Math.min(cord, cordThrough(t, strand, LOOP_CORD, i * Math.PI))
    }
    return cord
}

// The pin: a gold disc, domed a little, standing on the cloth bunched round it.
function brooch(t: Vec): number {
    const d = sub(t, add(pinAt(), PIN_NORMAL, 0.002 + 0.8 * GATHER))
    const a = dotv(d, PIN_NORMAL)
    const radial = length(add(d, PIN_NORMAL, -a))
    const disc = Math.hypot(Math.max(radial - 0.007, 0), Math.max(Math.abs(a) - 0.001, 0)) - 0.0025
    return Math.min(disc, sphere(d, add({ x: 0, y: 0, z: 0 }, PIN_NORMAL, 0.001), 0.0045))
}

// --- Her bounds: each costly part of her in a capsule (Bounds, above) --------------------------

// The corners of a block() about `centre`.
const cornersOf = (centre: Vec, half: Vec): [Vec, number][] =>
    [-1, 1].flatMap((i) =>
        [-1, 1].flatMap((j) =>
            [-1, 1].map((k): [Vec, number] => [
                add(add(add(centre, LIMBS, i * half.x), AIM, j * half.y), SIDE, k * half.z),
                0
            ])
        )
    )
// In her leaning frame: her head, hair and stephane; each hand.
const HEAD_BOUND = boundOf(HEAD, add(HEAD, KNOT, 1), [
    [HEAD, 0.1],
    [add(HEAD, KNOT, 1), 0.035]
])
const BOW_HAND_BOUND = boundOf(add(BOW_LINE, LIMBS, BOW_FINGERS[0][0]), BOW_WRIST, [
    ...cornersOf(BOW_PALM.centre, BOW_PALM.half),
    ...BOW_FINGERS.map(([up]): [Vec, number] => [add(BOW_LINE, LIMBS, up), BOW_BEND + FINGER]),
    ...BOW_THUMB.map((point): [Vec, number] => [point, 0.0066])
])
const DRAW_HAND_BOUND = boundOf(DRAW_THUMB[0], DRAW_THUMB[DRAW_THUMB.length - 1], [
    ...cornersOf(DRAW_PALM.centre, DRAW_PALM.half),
    ...DRAW_FINGERS.flatMap(({ r, knuckle, joints }) => [
        [knuckle, r + 0.0009] as const,
        ...joints.map((point) => [point, r] as const)
    ]),
    ...DRAW_THUMB.map((point): [Vec, number] => [point, 0.0066])
])
// In her open frame: her quiver with its arrows, and the cord it hangs from.
const QUIVER_TOP = QUIVER_ARROWS.reduce((sum, { to }) => add(sum, to, 1 / 3), {
    x: 0,
    y: 0,
    z: 0
})
const QUIVER_BOUND = boundOf(QUIVER.low, QUIVER_TOP, [
    [QUIVER.low, QUIVER_RADIUS + 0.004],
    [add(QUIVER.low, QUIVER_AXIS, QUIVER_LENGTH + 0.001), QUIVER_RADIUS + 0.004],
    ...QUIVER_ARROWS.flatMap(({ from, to, along }): [Vec, number][] => [
        [from, 0.0045],
        [to, 0.0045],
        [add(to, along, 0.006), 0.011],
        [add(to, along, 0.054), 0.011]
    ])
])
const LOOP_BOUND = boundOf(LOOP_ON_QUIVER, pinAt(), [
    [LOOP_ON_QUIVER, QUIVER_RADIUS + 2 * LOOP_CORD + 0.003],
    ...[...LOOP_STRANDS, PIN_LOOP].flat().map((point): [Vec, number] => [point, LOOP_CORD * 1.2])
])
const BROOCH_BOUND = boundOf(pinAt(), pinAt(), [[pinAt(), 0.0095 + 0.002 + GATHER]])
// The belt, about her as she stands: within its medallions' reach of BELT_Z.
const beyondBelt = (p: Vec) => (Math.abs(p.z - BELT_Z) - 0.03) * 0.5

// The archer standing with her hem at FOOT_TOP.
function archer(p: Vec): { body: number; trim: number; stone: number } {
    const { q, t, dress } = dressed(p)
    // Her head turned to look along the arrow.
    const headBound = beyond(q, HEAD_BOUND)
    const head =
        headBound > dress
            ? dress
            : Math.min(dress, ellipsoid(q, HEAD, { x: 0.062, y: 0.056, z: 0.07 }), hair(q))
    // Her hands grow from her wrists, but are kept from melting into her body.
    const limbs = arms(q)
    let body = smin(head, limbs, 0.015)
    const { bow, arrow } = drawnBow(q, body)
    let trim = bow
    let stone = arrow
    const nearest = () => Math.min(body, trim, stone)
    if (beyond(t, BROOCH_BOUND) <= nearest()) trim = Math.min(trim, brooch(t))
    // Blended with her arms, a hand reaches no nearer than a quarter of the blend short of them.
    const bowBound = beyond(q, BOW_HAND_BOUND)
    const drawBound = beyond(q, DRAW_HAND_BOUND)
    if (Math.min(limbs, bowBound, drawBound) - 0.003 <= nearest()) {
        const [near, far] = bowBound <= drawBound ? [bowHand, drawHand] : [drawHand, bowHand]
        let hand = near(q)
        if (Math.max(bowBound, drawBound) <= hand) hand = Math.min(hand, far(q))
        body = Math.min(body, smin(limbs, hand, 0.012))
    }
    if (headBound <= nearest()) trim = Math.min(trim, stephane(q))
    if (beyond(t, LOOP_BOUND) <= nearest()) trim = Math.min(trim, quiverLoop(t))
    let outer: number | undefined
    if (beyond(t, QUIVER_BOUND) <= nearest()) {
        const held = quiver(t)
        outer = held.outer
        body = Math.min(body, held.case)
        trim = Math.min(trim, held.mouth)
        stone = Math.min(stone, held.arrows)
    }
    if (beyondBelt(p) <= nearest()) {
        trim = Math.min(trim, belt(p, girthOf(dress, outer ?? quiverOuter(t))))
    }
    return { body, trim, stone }
}

// She stands with her hem on the board, with nothing under her.
const matteiArcher: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - 0.34
    if (reach > 0.05) return { distance: reach, material: BODY }
    const { body, trim, stone } = archer({ x: p.x, y: p.y, z: p.z + FOOT_TOP })
    return pickOf(body, trim, stone)
}

// How much bigger than a Staunton queen an archer stands, so she fills more of her square.
const ARCHER_SIZE = 1.35

function grown(design: AmazonDesign): AmazonDesign {
    const k = ARCHER_SIZE
    return {
        ...design,
        field: (p) => {
            const hit = design.field({ x: p.x / k, y: p.y / k, z: p.z / k })
            return { distance: hit.distance * k, material: hit.material }
        },
        radius: design.radius * k,
        top: design.top * k
    }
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

// The board's amazon.
export const ARCHER = grown({
    label: 'B · Mattei amazon drawing her bow, in a stephane',
    field: matteiArcher,
    radius: 0.35,
    top: 1.04
})

// The middle of the arrow on her string as she stands grown, for the board's flight to start
// from. board/nockedArrow.ts keeps a copy, so the game reads it without this module.
export const NOCKED_ARROW = {
    middle: add(
        { x: 0, y: 0, z: 0 },
        add(NOCK, ARROW, length(sub(ARROW_TIP, NOCK)) / 2),
        ARCHER_SIZE
    )
}

export const AMAZON_DESIGNS: Record<string, AmazonDesign> = {
    A: { label: 'A · Staunton queen in a chiton', field: stauntonQueen, radius: 0.31, top: 1.15 },
    B: ARCHER,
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
