import { PyramidColor, PyramidSize } from '@tabletop/homeworlds'
import type { Point } from '@tabletop/common'
import { hull } from './hull.js'
import {
    add,
    type BoardView,
    cross,
    dot,
    normalize,
    project,
    scale,
    sub,
    type Vec3
} from './view.js'

// Looney Pyramids in table units (half a millimetre): a square base and a height, Small, Medium
// and Large nesting inside one another.
export const PYRAMID_BASE: Record<PyramidSize, number> = {
    [PyramidSize.Small]: 28.6,
    [PyramidSize.Medium]: 39.6,
    [PyramidSize.Large]: 50.8
}

export const PYRAMID_HEIGHT: Record<PyramidSize, number> = {
    [PyramidSize.Small]: 50.8,
    [PyramidSize.Medium]: 69.8,
    [PyramidSize.Large]: 89
}

// Standing as a star, turned about its upright axis; or lying on a face as a ship, its tip
// pointing `heading` radians round from straight away from the viewer.
export type RestingPose =
    { kind: 'star'; yaw: number; lift: number } | { kind: 'ship'; heading: number }
// Or `t` of the way through turning from one of those to another, as a piece in flight does.
export type PyramidPose =
    RestingPose | { kind: 'turning'; from: RestingPose; to: RestingPose; t: number }

export function slantHeight(size: PyramidSize): number {
    return Math.hypot(PYRAMID_HEIGHT[size], PYRAMID_BASE[size] / 2)
}

// How far a lying ship reaches across the table and away, pointing `heading` round.
export function shipFootprint(
    size: PyramidSize,
    heading: number
): { across: number; deep: number } {
    const length = slantHeight(size)
    const width = PYRAMID_BASE[size]
    const sin = Math.abs(Math.sin(heading))
    const cos = Math.abs(Math.cos(heading))
    return { across: length * sin + width * cos, deep: length * cos + width * sin }
}

type Quad = [Vec3, Vec3, Vec3, Vec3]
type Solid = { base: Quad; apex: Vec3 }

function mapQuad(quad: Readonly<Quad>, f: (point: Vec3) => Vec3): Quad {
    return [f(quad[0]), f(quad[1]), f(quad[2]), f(quad[3])]
}

function turn([x, y, z]: Vec3, angle: number): Vec3 {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return [x * cos - y * sin, x * sin + y * cos, z]
}

// The corners about the piece's footprint centre on the table.
export function solid(size: PyramidSize, pose: PyramidPose): Solid {
    if (pose.kind === 'turning') return turning(size, pose.from, pose.to, pose.t)
    const half = PYRAMID_BASE[size] / 2
    const height = PYRAMID_HEIGHT[size]
    if (pose.kind === 'star') {
        const corners: Quad = [
            [-half, -half, pose.lift],
            [half, -half, pose.lift],
            [half, half, pose.lift],
            [-half, half, pose.lift]
        ]
        return {
            base: [
                turn(corners[0], pose.yaw),
                turn(corners[1], pose.yaw),
                turn(corners[2], pose.yaw),
                turn(corners[3], pose.yaw)
            ],
            apex: [0, 0, height + pose.lift]
        }
    }
    // Lying on a face: that face's base edge on the table at the back, the tip ahead on the
    // table, and the open base standing up from the back edge, leaning forward as the face's
    // slope leans.
    const slant = slantHeight(size)
    const base = PYRAMID_BASE[size]
    const slope = Math.atan2(height, half)
    const back = -slant / 2
    const lean = base * Math.cos(slope)
    const top = base * Math.sin(slope)
    // Round the base the same way as a star's, so each face's pips sit towards the same corner.
    const corners: Quad = [
        [-half, back, 0],
        [-half, back + lean, top],
        [half, back + lean, top],
        [half, back, 0]
    ]
    return {
        base: [
            turn(corners[0], -pose.heading),
            turn(corners[1], -pose.heading),
            turn(corners[2], -pose.heading),
            turn(corners[3], -pose.heading)
        ],
        apex: turn([0, slant / 2, 0], -pose.heading)
    }
}

type Quaternion = readonly [number, number, number, number]

function centreOf(points: readonly Vec3[]): Vec3 {
    return scale(
        points.reduce<Vec3>((sum, point) => add(sum, point), [0, 0, 0]),
        1 / points.length
    )
}

// A rotation as a quaternion, from the frames it carries one onto the other (Shepperd's method).
function quaternionOf(from: readonly Vec3[], to: readonly Vec3[]): Quaternion {
    const m = (row: number, column: number) =>
        to.reduce((sum, axis, index) => sum + axis[row]! * from[index]![column]!, 0)
    const trace = m(0, 0) + m(1, 1) + m(2, 2)
    if (trace > 0) {
        const s = Math.sqrt(trace + 1) * 2
        return [s / 4, (m(2, 1) - m(1, 2)) / s, (m(0, 2) - m(2, 0)) / s, (m(1, 0) - m(0, 1)) / s]
    }
    if (m(0, 0) > m(1, 1) && m(0, 0) > m(2, 2)) {
        const s = Math.sqrt(1 + m(0, 0) - m(1, 1) - m(2, 2)) * 2
        return [(m(2, 1) - m(1, 2)) / s, s / 4, (m(0, 1) + m(1, 0)) / s, (m(0, 2) + m(2, 0)) / s]
    }
    if (m(1, 1) > m(2, 2)) {
        const s = Math.sqrt(1 + m(1, 1) - m(0, 0) - m(2, 2)) * 2
        return [(m(0, 2) - m(2, 0)) / s, (m(0, 1) + m(1, 0)) / s, s / 4, (m(1, 2) + m(2, 1)) / s]
    }
    const s = Math.sqrt(1 + m(2, 2) - m(0, 0) - m(1, 1)) * 2
    return [(m(1, 0) - m(0, 1)) / s, (m(0, 2) + m(2, 0)) / s, (m(1, 2) + m(2, 1)) / s, s / 4]
}

// `t` of the way round the rotation, the short way.
function partway([w, x, y, z]: Quaternion, t: number): Quaternion {
    const sign = w < 0 ? -1 : 1
    const angle = 2 * Math.acos(Math.min(1, Math.abs(w)))
    const sin = Math.sin(angle / 2)
    if (sin < 1e-6) return [1, 0, 0, 0]
    const along = Math.sin((angle * t) / 2) / sin
    return [Math.cos((angle * t) / 2), x * sign * along, y * sign * along, z * sign * along]
}

function rotate([w, x, y, z]: Quaternion, v: Vec3): Vec3 {
    const axis: Vec3 = [x, y, z]
    const twice = scale(cross(axis, v), 2)
    return add(add(v, scale(twice, w)), cross(axis, twice))
}

// A piece turning between poses as one solid: its corners carried round about its middle, the
// short way, as its middle moves from one pose's to the other's. The turn may carry each corner
// onto another of the new pose's, the pyramid looking the same a quarter turned, so from halfway
// the corners take the order the new pose lists them in, ending on it exactly.
function turning(size: PyramidSize, from: RestingPose, to: RestingPose, t: number): Solid {
    const a = solid(size, from)
    const b = solid(size, to)
    const middleA = centreOf([...a.base, a.apex])
    const middleB = centreOf([...b.base, b.apex])
    const frame = (base: readonly Vec3[], apex: Vec3, corner: Vec3) => {
        const centre = centreOf(base)
        const up = normalize(sub(apex, centre))
        const out = normalize(sub(corner, centre))
        return [out, cross(up, out), up]
    }
    const fromFrame = frame(a.base, a.apex, a.base[0])
    // The pyramid looks the same turned a quarter about its axis: the least turn of the four.
    const whole = [0, 1, 2, 3]
        .map((index) => quaternionOf(fromFrame, frame(b.base, b.apex, b.base[index]!)))
        .reduce((best, turn) => (Math.abs(turn[0]) > Math.abs(best[0]) ? turn : best))
    const now = partway(whole, t)
    const middle = add(middleA, scale(sub(middleB, middleA), t))
    const carried = (point: Vec3) => add(middle, rotate(now, sub(point, middleA)))
    const base = mapQuad(a.base, carried)
    const apex = carried(a.apex)
    if (t < 0.5) return { base, apex }
    // Which of the old corners lands on each of the new pose's corners.
    const landed = a.base.map((point) => add(middleB, rotate(whole, sub(point, middleA))))
    const landsOn = (corner: Vec3) =>
        base[
            landed.reduce(
                (best, point, index) =>
                    Math.hypot(...sub(point, corner)) < Math.hypot(...sub(landed[best]!, corner))
                        ? index
                        : best,
                0
            )
        ]!
    return { base: mapQuad(b.base, landsOn), apex }
}

type Rgb = readonly [number, number, number]

// The translucent plastic: the colour light takes through it, its deep tone where the plastic is
// thick, and how light its lit faces get.
const PLASTIC: Record<PyramidColor, { body: Rgb; deep: Rgb; lit: Rgb }> = {
    [PyramidColor.Red]: { body: [232, 34, 30], deep: [138, 8, 16], lit: [255, 128, 104] },
    [PyramidColor.Yellow]: { body: [250, 208, 22], deep: [184, 124, 4], lit: [255, 244, 150] },
    [PyramidColor.Green]: { body: [30, 176, 62], deep: [6, 98, 34], lit: [128, 232, 130] },
    [PyramidColor.Blue]: { body: [52, 56, 214], deep: [22, 16, 128], lit: [128, 140, 255] }
}

const LIGHT: Vec3 = normalize([-0.5, 0.35, 0.8])

function mix(a: Rgb, b: Rgb, amount: number): Rgb {
    const blend = (from: number, to: number) => from + (to - from) * amount
    return [blend(a[0], b[0]), blend(a[1], b[1]), blend(a[2], b[2])]
}

function css([r, g, b]: Rgb): string {
    return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
}

// A face lit by how squarely it meets the light, from the plastic's deep tone up to its lit one.
function faceColor(color: PyramidColor, normal: Vec3): string {
    const plastic = PLASTIC[color]
    const light = Math.max(0, dot(normal, LIGHT))
    return light > 0.55
        ? css(mix(plastic.body, plastic.lit, (light - 0.55) / 0.45))
        : css(mix(plastic.deep, plastic.body, light / 0.55))
}

// The lit tone washed nearly white, for the pips.
export function plasticColor(color: PyramidColor, tone: 'body' | 'deep' | 'lit' | 'pale'): string {
    const plastic = PLASTIC[color]
    return css(tone === 'pale' ? mix(plastic.lit, [255, 255, 255], 0.6) : plastic[tone])
}

// The plastic of a pip's hollow: its far wall turned towards the light, its near wall away, and
// its floor as the face.
function hollowWalls(color: PyramidColor, normal: Vec3): PipWalls {
    const inFace = sub(LIGHT, scale(normal, dot(LIGHT, normal)))
    const lightward = normalize(inFace)
    const turned = (sign: number) =>
        add(scale(normal, Math.cos(WALL_TILT)), scale(lightward, sign * Math.sin(WALL_TILT)))
    return {
        lit: faceColor(color, turned(1)),
        shadow: faceColor(color, turned(-1)),
        floor: faceColor(color, normal)
    }
}

const WALL_TILT = (55 * Math.PI) / 180

export type Face = { points: string; fill: string; facing: boolean }
export type PipWalls = { lit: string; shadow: string; floor: string }
// A teardrop pressed into a face: its round end's centre on screen, the mapping of a unit
// teardrop onto the screen, the way towards the light in the teardrop's own terms, and the
// plastic of its walls.
export type Pip = {
    x: number
    y: number
    axes: string
    lightward: Point
    walls: PipWalls
}

export type PyramidDrawing = {
    // Faces turned away first, seen through the ones facing the viewer.
    faces: Face[]
    // The plastic's edges, thicker and so deeper in colour.
    edges: { d: string; facing: boolean }[]
    // The size's teardrops near the base of each face turned to the viewer.
    pips: Pip[]
    // The inside of the hollow, its faces seen through the walls.
    inner: Face[]
    // The thick rim round the open base, between the outer and inner edges.
    rim: string
    // The open base, where it faces the viewer: a lying ship pointing away shows its hollow.
    mouth?: string
    // The shadow the piece casts on the table, light coloured by the plastic.
    shadow: string
    // The outline on screen, for hit areas.
    outline: string
}

function pointsOf(points: readonly Point[]): string {
    return points.map(({ x, y }) => `${round(x)},${round(y)}`).join(' ')
}

function round(value: number): number {
    return Math.round(value * 100) / 100
}

// Faces turned further from the viewer than this show no pips, unless no face is turned nearer.
const PIP_LEAST_FACING = 0.3

// One size on every pyramid, as in Looney Labs' drawings: the round end's radius, the gap between
// neighbours, and how far the round end sits above the base, in table units.
const PIP_RADIUS = 3.5
const PIP_GAP = 1.4
const PIP_LIFT = 3.6
// As in the drawings: a Small's one pip centred, a row ending at the middle of the face.
const ROW_END_LEFT_OF_MIDDLE: Record<PyramidSize, number> = {
    [PyramidSize.Small]: 0,
    [PyramidSize.Medium]: 1.5,
    [PyramidSize.Large]: 0.8
}
// A face seen slantwise squashes its teardrops to slivers, which no longer read as teardrops.
const PIP_LEAST_WIDTH = 0.75
const PIP_MOST_LEAN = 0.5

// The unit teardrop: a round end of radius 1 about the origin, its point TEARDROP_TIP up local y.
const TEARDROP_TIP = 2.4
const TANGENT_X = Math.sqrt(TEARDROP_TIP * TEARDROP_TIP - 1) / TEARDROP_TIP
const TANGENT_Y = 1 / TEARDROP_TIP
const TEARDROP_PATH = `M0 ${TEARDROP_TIP}L${round(TANGENT_X)} ${round(TANGENT_Y)}A1 1 0 1 0 ${round(-TANGENT_X)} ${round(TANGENT_Y)}Z`

// SVG's matrix(a b c d 0 0): local x to (a, b), local y to (c, d).
type Linear = { a: number; b: number; c: number; d: number }

// Towards the light on screen, which falls from the upper left.
const TOWARD_LIGHT: Point = { x: -0.6, y: -0.8 }

// The unit teardrop onto the screen, from the face's along and up directions there (per table
// unit): its point exactly up the face, perpendicular to the base however the face turns, no
// narrower across that than PIP_LEAST_WIDTH of its size, and leaning with the face by no more than
// PIP_MOST_LEAN of its width.
function teardropAxes(along: Point, up: Point): Linear {
    const upLength = Math.hypot(up.x, up.y)
    const axis = { x: up.x / upLength, y: up.y / upLength }
    const across = { x: -axis.y, y: axis.x }
    const least = PIP_LEAST_WIDTH * Math.max(upLength, Math.hypot(along.x, along.y))
    const width = along.x * across.x + along.y * across.y
    const wide = Math.sign(width || 1) * Math.max(Math.abs(width), least)
    const most = Math.abs(wide) * PIP_MOST_LEAN
    const lean = Math.max(-most, Math.min(most, along.x * axis.x + along.y * axis.y))
    const tall = Math.max(upLength, least)
    return {
        a: (lean * axis.x + wide * across.x) * PIP_RADIUS,
        b: (lean * axis.y + wide * across.y) * PIP_RADIUS,
        c: axis.x * tall * PIP_RADIUS,
        d: axis.y * tall * PIP_RADIUS
    }
}

// How far a teardrop reaches from its round end's centre in a direction on screen: it is the hull
// of its round end and its point.
function reach({ a, b, c, d }: Linear, toward: Point): number {
    const roundEnd = Math.hypot(a * toward.x + b * toward.y, c * toward.x + d * toward.y)
    const point = TEARDROP_TIP * (c * toward.x + d * toward.y)
    return Math.max(roundEnd, point)
}

// The clearance between a teardrop and the same teardrop moved by `step` on screen: the widest gap
// any direction finds between them, negative where they overlap.
function clearance(axes: Linear, step: Point): number {
    let widest = -Infinity
    for (let index = 0; index < SEPARATING_DIRECTIONS; index++) {
        const turn = (index / SEPARATING_DIRECTIONS) * Math.PI
        const u = { x: Math.cos(turn), y: Math.sin(turn) }
        const gap =
            Math.abs(step.x * u.x + step.y * u.y) -
            reach(axes, u) -
            reach(axes, { x: -u.x, y: -u.y })
        widest = Math.max(widest, gap)
    }
    return widest
}

const SEPARATING_DIRECTIONS = 180

// How far apart, as a share of the drawings' spacing and no further than `most`, a row's teardrops
// must stand to keep half the gap clear of each other: a row seen running away from the viewer
// spreads along its face before its teardrops shrink.
function spreadToClear(axes: Linear, step: Point, margin: number, most: number): number {
    const at = (share: number) => ({ x: step.x * share, y: step.y * share })
    if (most <= 1 || clearance(axes, step) >= margin) return 1
    if (clearance(axes, at(most)) < margin) return most
    let overlaps = 1
    let fits = most
    for (let index = 0; index < 20; index++) {
        const share = (overlaps + fits) / 2
        if (clearance(axes, at(share)) >= margin) fits = share
        else overlaps = share
    }
    return fits
}

// A teardrop widened past the face's own foreshortening, shrunk back only as far as it must be to
// keep half the gap clear of its neighbour `step` along the row, as the true projection always is.
function keptClearOfNeighbours(axes: Linear, step: Point, margin: number): Linear {
    const scaled = (share: number): Linear => ({
        a: axes.a * share,
        b: axes.b * share,
        c: axes.c * share,
        d: axes.d * share
    })
    if (clearance(axes, step) >= margin) return axes
    let fits = 0
    let overlaps = 1
    for (let index = 0; index < 20; index++) {
        const share = (fits + overlaps) / 2
        if (clearance(scaled(share), step) >= margin) fits = share
        else overlaps = share
    }
    return scaled(fits)
}

// How much higher up its face a widened teardrop must sit to keep half the lift clear of the base,
// as the true projection always is, in table units.
function liftClearOfBase(axes: Linear, along: Point, up: Point): number {
    const alongLength = Math.hypot(along.x, along.y)
    const row = { x: along.x / alongLength, y: along.y / alongLength }
    const rise = row.x * up.y - row.y * up.x
    const toBase = { x: row.y * Math.sign(rise), y: -row.x * Math.sign(rise) }
    return Math.max(0, reach(axes, toBase) / Math.abs(rise) - PIP_RADIUS - PIP_LIFT / 2)
}

// Where along the base a row may start and end so that its end pips keep half the gap clear of the
// face's sides, on screen: a row lifted up the face meets them sooner.
function rowBetweenSides(
    axes: Linear,
    rowStart: Point,
    along: Point,
    sides: readonly [Point, Point][],
    middle: Point
): { least: number; most: number } {
    const margin = (PIP_GAP / 2) * Math.hypot(along.x, along.y)
    let least = -Infinity
    let most = Infinity
    for (const [corner, apex] of sides) {
        const edge = { x: apex.x - corner.x, y: apex.y - corner.y }
        const inward0 = { x: -edge.y, y: edge.x }
        const sign = Math.sign(
            (middle.x - corner.x) * inward0.x + (middle.y - corner.y) * inward0.y
        )
        const length = Math.hypot(inward0.x, inward0.y)
        const inward = { x: (inward0.x * sign) / length, y: (inward0.y * sign) / length }
        const start = (rowStart.x - corner.x) * inward.x + (rowStart.y - corner.y) * inward.y
        const rate = along.x * inward.x + along.y * inward.y
        const bound = (reach(axes, { x: -inward.x, y: -inward.y }) + margin - start) / rate
        if (rate > 0) least = Math.max(least, bound)
        else most = Math.min(most, bound)
    }
    return { least, most }
}

function lightwardOf({ a, b, c, d }: Linear): Point {
    const det = a * d - b * c
    const x = (d * TOWARD_LIGHT.x - c * TOWARD_LIGHT.y) / det
    const y = (-b * TOWARD_LIGHT.x + a * TOWARD_LIGHT.y) / det
    const length = Math.hypot(x, y)
    return { x: x / length, y: y / length }
}

// The pip count of each size, in a row just above the base of the face.
function pipsOn(
    view: BoardView,
    size: PyramidSize,
    from: Vec3,
    to: Vec3,
    apex: Vec3,
    walls: PipWalls
): Pip[] {
    const length = Math.hypot(...sub(to, from))
    const along = normalize(sub(to, from))
    const up = normalize(sub(apex, scale(add(from, to), 0.5)))
    const normal = cross(along, up)
    const spacing = PIP_RADIUS * 2 + PIP_GAP
    const last = length / 2 - ROW_END_LEFT_OF_MIDDLE[size]
    const onScreen = (offset: Vec3): Point => {
        const start = project(view, from)
        const end = project(view, add(from, offset))
        return { x: end.x - start.x, y: end.y - start.y }
    }
    const alongOnScreen = onScreen(along)
    const upOnScreen = onScreen(up)
    const widened = teardropAxes(alongOnScreen, upOnScreen)
    const height = PIP_LIFT + PIP_RADIUS + liftClearOfBase(widened, alongOnScreen, upOnScreen)
    const lifted = add(add(from, scale(up, height)), scale(normal, 0.4))
    const tip = project(view, apex)
    const room = rowBetweenSides(
        widened,
        project(view, lifted),
        alongOnScreen,
        [
            [project(view, from), tip],
            [project(view, to), tip]
        ],
        project(view, scale(add(add(from, to), apex), 1 / 3))
    )
    const end = Math.min(last, room.most)
    const step = { x: alongOnScreen.x * spacing, y: alongOnScreen.y * spacing }
    const margin = (PIP_GAP / 2) * Math.hypot(alongOnScreen.x, alongOnScreen.y)
    const spread =
        size > PyramidSize.Small
            ? spreadToClear(
                  widened,
                  step,
                  margin,
                  (room.most - room.least) / (spacing * (size - 1))
              )
            : 1
    const spaced = spacing * spread
    const axes =
        size > PyramidSize.Small
            ? keptClearOfNeighbours(widened, { x: step.x * spread, y: step.y * spread }, margin)
            : widened
    const span = spaced * (size - 1)
    const first = Math.max(room.least, Math.min(end - span, room.most - span))
    const pip = {
        // Not a matrix offset: Firefox leaves one out of the CSS zoom the board is drawn under.
        axes: `matrix(${round(axes.a)} ${round(axes.b)} ${round(axes.c)} ${round(axes.d)} 0 0)`,
        lightward: lightwardOf(axes),
        walls
    }
    return Array.from({ length: size }, (_, index) => {
        const centre = add(
            add(add(from, scale(along, first + index * spaced)), scale(up, height)),
            scale(normal, 0.4)
        )
        const { x, y } = project(view, centre)
        return { x: round(x), y: round(y), ...pip }
    })
}

// The plastic is thick: about a tenth of the base, so edges and the base's rim show as bands.
const WALL_SHARE = 0.1

// The hollow inside, the solid shrunk about its insphere's centre so the walls are equally thick.
function hollowOf(size: PyramidSize, { base, apex }: Solid): Solid {
    const half = PYRAMID_BASE[size] / 2
    const height = PYRAMID_HEIGHT[size]
    const slant = Math.hypot(height, half)
    const volume = (4 * half * half * height) / 3
    const surface = 4 * half * half + 4 * half * slant
    const inradius = (3 * volume) / surface
    const shrink = 1 - (PYRAMID_BASE[size] * WALL_SHARE) / inradius
    const middle = scale(add(add(base[0], base[1]), add(base[2], base[3])), 0.25)
    const centre = add(middle, scale(sub(apex, middle), inradius / height))
    const toward = (corner: Vec3) => add(centre, scale(sub(corner, centre), shrink))
    return {
        base: [toward(base[0]), toward(base[1]), toward(base[2]), toward(base[3])],
        apex: toward(apex)
    }
}

export function drawPyramid(
    view: BoardView,
    color: PyramidColor,
    size: PyramidSize,
    pose: PyramidPose
): PyramidDrawing {
    const outer = solid(size, pose)
    const { base, apex } = outer
    const hollow = hollowOf(size, outer)
    const centre = scale(add(add(base[0], base[1]), add(base[2], base[3])), 0.25)
    const sides = base.map((from, index) => {
        const to = base[(index + 1) % base.length]
        let normal = normalize(cross(sub(to, from), sub(apex, from)))
        // Outward, away from the base's middle.
        if (dot(normal, sub(from, centre)) < 0) normal = scale(normal, -1)
        return { from, to, normal, facing: dot(normal, view.toViewer) > 0 }
    })
    const faces: Face[] = sides
        .map((side) => ({
            points: pointsOf([side.from, side.to, apex].map((corner) => project(view, corner))),
            // A face seen from inside shows its inner side, lit from the other way.
            fill: faceColor(color, side.facing ? side.normal : scale(side.normal, -1)),
            facing: side.facing
        }))
        .toSorted((a, b) => Number(a.facing) - Number(b.facing))
    const line = (a: Vec3, b: Vec3) => {
        const p = project(view, a)
        const q = project(view, b)
        return `M${round(p.x)} ${round(p.y)}L${round(q.x)} ${round(q.y)}`
    }
    const edges = [
        ...sides.map((side, index) => ({
            d: line(side.from, apex),
            facing: side.facing || (sides.at(index - 1)?.facing ?? false)
        })),
        ...sides.map((side) => ({ d: line(side.from, side.to), facing: side.facing }))
    ].toSorted((a, b) => Number(a.facing) - Number(b.facing))
    // Pips on the faces turned well towards the viewer: one seen nearly edge on would only
    // smear them along its edge.
    const toViewer = normalize(view.toViewer)
    const facingBy = sides.map((side) => dot(side.normal, toViewer))
    const most = Math.max(...facingBy)
    const pips = sides
        .filter((_, index) => {
            const facing = facingBy[index] ?? 0
            return facing > 0 && (facing >= PIP_LEAST_FACING || facing === most)
        })
        .flatMap((side) =>
            pipsOn(view, size, side.from, side.to, apex, hollowWalls(color, side.normal))
        )
    const inner: Face[] = hollow.base.map((from, index) => {
        const to = hollow.base[(index + 1) % hollow.base.length]
        const side = sides[index]
        return {
            points: pointsOf([from, to, hollow.apex].map((corner) => project(view, corner))),
            fill: faceColor(color, side ? scale(side.normal, -1) : [0, 0, 1]),
            facing: side?.facing ?? false
        }
    })
    const loop = (corners: readonly Vec3[]) =>
        corners
            .map((corner) => project(view, corner))
            .map((point, index) => `${index === 0 ? 'M' : 'L'}${round(point.x)} ${round(point.y)}`)
            .join('') + 'Z'
    const rim = loop(base) + loop(hollow.base)
    let baseNormal = normalize(cross(sub(base[1], base[0]), sub(base[3], base[0])))
    if (dot(baseNormal, sub(apex, centre)) > 0) baseNormal = scale(baseNormal, -1)
    const mouthFacing = dot(baseNormal, view.toViewer) > 0.05
    const corners = [...base, apex]
    // Cast along the light onto the table.
    const cast = corners.map(([x, y, z]) =>
        project(view, [x - (LIGHT[0] / LIGHT[2]) * z, y - (LIGHT[1] / LIGHT[2]) * z, 0])
    )
    return {
        faces,
        inner,
        rim,
        edges,
        pips,
        ...(mouthFacing
            ? { mouth: pointsOf(hollow.base.map((corner) => project(view, corner))) }
            : {}),
        shadow: pointsOf(hull(cast)),
        outline: pointsOf(hull(corners.map((corner) => project(view, corner))))
    }
}

// One SVG element of a drawn pyramid, with every attribute it is drawn with.
export type PyramidSlot = {
    tag: 'polygon' | 'path' | 'circle'
    attrs: Readonly<Record<string, string | number>>
}

// The most pips a pyramid shows: every face's, of a Large.
const MOST_PIPS = 4 * PyramidSize.Large

// The hollow inside the cut's edge, shrunk about the teardrop's middle.
const HOLLOW = 'translate(0 0.056) scale(0.86)'

// A teardrop sharing the hollow's point, shrunk towards it by `shrink`, its round end moved
// `shift` towards the light: a band between it and the hollow's outline is widest at the round
// end and gone at the point, as a wall of the cut.
function towardsPoint(lightward: Point, shrink: number, shift: number): string {
    const vx = lightward.x * shift
    const vy = lightward.y * shift
    const tx = shrink * vx
    const ty = shrink * vy + (1 - shrink) * TEARDROP_TIP
    const c = (-shrink * vx) / TEARDROP_TIP
    const d = shrink * (1 - vy / TEARDROP_TIP)
    return `translate(${round(tx)} ${round(ty)}) matrix(${round(shrink)} 0 ${round(c)} ${round(d)} 0 0)`
}

// A drawing as the elements Pyramid.svelte lays down, in order. Translucent plastic: the far
// faces show through the near ones, the edges deeper in colour where the plastic is thick, the
// pips pressed into the faces. A turning piece is `padded` to the same elements in every pose,
// empty where a pose has none, so its frames can be written straight to the elements it has.
export function pyramidSlots(
    drawing: PyramidDrawing,
    color: PyramidColor,
    padded: boolean
): PyramidSlot[] {
    const deep = plasticColor(color, 'deep')
    const lit = plasticColor(color, 'lit')
    const pale = plasticColor(color, 'pale')
    const body = plasticColor(color, 'body')
    const pad = <T>(items: readonly T[], length: number): (T | undefined)[] =>
        padded ? Array.from({ length }, (_, index) => items[index]) : [...items]
    const face = (side: Face | undefined, opacity: number): PyramidSlot => ({
        tag: 'polygon',
        attrs: { points: side?.points ?? '', fill: side?.fill ?? 'none', 'fill-opacity': opacity }
    })
    const pip = (pip: Pip | undefined): PyramidSlot[] => {
        const teardrop = (inner: string, fill: string, opacity: number): PyramidSlot => ({
            tag: 'path',
            attrs: {
                d: pip ? TEARDROP_PATH : '',
                transform: pip ? `translate(${pip.x} ${pip.y}) ${pip.axes} ${inner}` : '',
                fill,
                'fill-opacity': opacity
            }
        })
        const lightward = pip?.lightward ?? { x: 0, y: 0 }
        const walls = pip?.walls ?? { lit: body, shadow: deep, floor: body }
        const hollow = (shrink: number, shift: number) =>
            `${HOLLOW} ${towardsPoint(lightward, shrink, shift)}`
        // The cut's edge, then the hollow: its far wall lit, with a glint, its near wall in
        // shadow, and its floor.
        return [
            teardrop('', body, 0.9),
            teardrop(HOLLOW, walls.lit, 1),
            teardrop(hollow(0.904, -0.096), pale, 0.8),
            teardrop(hollow(0.84, 0.16), walls.shadow, 1),
            teardrop(hollow(0.7, -0.08), walls.floor, 0.85)
        ]
    }
    if (drawing.pips.length > MOST_PIPS) throw Error('A pyramid shows more pips than it has')
    return [
        // Far walls first: their outer faces, then the hollow's faces in front of them.
        ...pad(
            drawing.faces.filter((side) => !side.facing),
            4
        ).map((side) => face(side, 0.72)),
        ...drawing.inner.map((side) => face(side, side.facing ? 0.3 : 0.42)),
        // The thick rim round the open base, deep where the plastic is seen edge on.
        {
            tag: 'path',
            attrs: { d: drawing.rim, fill: deep, 'fill-opacity': 0.75, 'fill-rule': 'evenodd' }
        },
        // Looking into the hollow: darker inside the rim.
        ...(padded || drawing.mouth
            ? [face({ points: drawing.mouth ?? '', fill: deep, facing: true }, 0.4)]
            : []),
        ...pad(
            drawing.faces.filter((side) => side.facing),
            4
        ).map((side) => face(side, 0.5)),
        ...drawing.edges.map((edge): PyramidSlot => ({
            tag: 'path',
            attrs: {
                d: edge.d,
                stroke: edge.facing ? lit : deep,
                'stroke-opacity': edge.facing ? 0.75 : 0.5,
                'stroke-width': edge.facing ? 1.1 : 2.4,
                'stroke-linecap': 'round',
                fill: 'none'
            }
        })),
        // The piece's silhouette, so stacked and touching pyramids read apart.
        {
            tag: 'polygon',
            attrs: {
                points: drawing.outline,
                fill: 'none',
                stroke: deep,
                'stroke-width': 1.5,
                'stroke-opacity': 0.95,
                'stroke-linejoin': 'round'
            }
        },
        ...pad(drawing.pips, MOST_PIPS).flatMap(pip)
    ]
}
