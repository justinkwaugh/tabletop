import { PyramidSize } from '@tabletop/card-territory'
import { Color, type Point } from '@tabletop/common'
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

// The plastics the pyramids are drawn in: a colour's own, or its stand-in in the colorblind palette
// (pyramidPalette.svelte.ts).
export type PyramidColor =
    | Color.Red
    | Color.Yellow
    | Color.Green
    | Color.Blue
    | Color.Purple
    | Color.Black
    | 'vermilion'
    | 'lemon'
    | 'teal'
    | 'azure'
    | 'rose'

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
    // Turning on the table it rolls over an edge, never sinking into the cloth.
    const sunk = Math.min(0, ...[...a.base, a.apex].map((point) => carried(point)[2]))
    const raised = (point: Vec3) => add(carried(point), [0, 0, -sunk])
    const base = mapQuad(a.base, raised)
    const apex = raised(a.apex)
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
    [Color.Red]: { body: [232, 34, 30], deep: [138, 8, 16], lit: [255, 128, 104] },
    [Color.Yellow]: { body: [250, 208, 22], deep: [184, 124, 4], lit: [255, 244, 150] },
    [Color.Green]: { body: [30, 176, 62], deep: [6, 98, 34], lit: [128, 232, 130] },
    [Color.Blue]: { body: [52, 56, 214], deep: [22, 16, 128], lit: [128, 140, 255] },
    [Color.Purple]: { body: [150, 52, 206], deep: [72, 14, 116], lit: [212, 150, 255] },
    [Color.Black]: { body: [58, 56, 66], deep: [10, 10, 14], lit: [150, 150, 168] },
    vermilion: { body: [222, 98, 2], deep: [142, 52, 0], lit: [255, 170, 92] },
    lemon: { body: [244, 232, 66], deep: [176, 160, 16], lit: [255, 251, 176] },
    teal: { body: [0, 164, 120], deep: [0, 88, 64], lit: [112, 226, 190] },
    azure: { body: [0, 118, 184], deep: [0, 60, 104], lit: [112, 196, 244] },
    rose: { body: [210, 124, 172], deep: [132, 62, 102], lit: [248, 192, 224] }
}

const LIGHT: Vec3 = normalize([-0.5, 0.35, 0.8])
// How far a piece's shadow falls, as a share of where the light would cast it: at its full length a
// large piece's reached over the next card.
const SHADOW_REACH = 0.85

function between(from: number, to: number, share: number): number {
    return from + (to - from) * share
}

function mix(a: Rgb, b: Rgb, amount: number): Rgb {
    return [between(a[0], b[0], amount), between(a[1], b[1], amount), between(a[2], b[2], amount)]
}

function css([r, g, b]: Rgb): string {
    return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
}

// A face lit by how squarely it meets the light, from the plastic's deep tone up to its lit one.
function faceRgb(color: PyramidColor, normal: Vec3): Rgb {
    const plastic = PLASTIC[color]
    const light = Math.max(0, dot(normal, LIGHT))
    return light > 0.55
        ? mix(plastic.body, plastic.lit, (light - 0.55) / 0.45)
        : mix(plastic.deep, plastic.body, light / 0.55)
}

function faceColor(color: PyramidColor, normal: Vec3): string {
    return css(faceRgb(color, normal))
}

// The lit tone washed nearly white, for the pips.
export function plasticColor(color: PyramidColor, tone: 'body' | 'deep' | 'lit' | 'pale'): string {
    const plastic = PLASTIC[color]
    return css(tone === 'pale' ? mix(plastic.lit, [255, 255, 255], 0.6) : plastic[tone])
}

// The plastic of a pip's hollow: its far wall turned towards the light, its near wall away, and
// its floor the face's colour, deeper. As the style's `dark` says, the near wall and the floor are
// darker than the plastic itself, or they would fade into a bright face, the wall by more so that
// the hollow keeps its depth. Its `glint` lights the far wall even on a face turned from the light.
function hollowWalls(
    color: PyramidColor,
    normal: Vec3,
    steepness: number,
    style: PipStyle
): PipWalls {
    const plastic = PLASTIC[color]
    const inFace = sub(LIGHT, scale(normal, dot(LIGHT, normal)))
    const lightward = normalize(inFace)
    const turned = (sign: number) =>
        add(scale(normal, Math.cos(WALL_TILT)), scale(lightward, sign * Math.sin(WALL_TILT)))
    const dark = between(style.dark, STEEP_DARK, steepness)
    const darkened = (tone: Rgb, blackness: number) =>
        mix(tone, mix(plastic.deep, [0, 0, 0], blackness), dark)
    const farWall = mix(faceRgb(color, turned(1)), plastic.body, STEEP_LIT_DULLED * steepness)
    const unlit = Math.min(1, Math.max(0, -dot(normal, LIGHT)) / 0.4)
    return {
        lit: css(mix(farWall, plastic.lit, UNLIT_LIGHTENED * style.glint * unlit)),
        shadow: css(darkened(faceRgb(color, turned(-1)), WALL_BLACKNESS)),
        floor: css(
            darkened(mix(faceRgb(color, normal), plastic.deep, FLOOR_DEPTH), FLOOR_BLACKNESS)
        )
    }
}

const WALL_TILT = (55 * Math.PI) / 180
const FLOOR_DEPTH = 0.4
const WALL_BLACKNESS = 0.45
const FLOOR_BLACKNESS = 0.315
const STEEP_DARK = 0.6
const STEEP_LIT_DULLED = 0.25
const UNLIT_LIGHTENED = 0.45

export type Face = { points: string; fill: string; facing: boolean }
export type PipWalls = { lit: string; shadow: string; floor: string }
// A teardrop pressed into a face: its round end's centre on screen, the mapping of a unit
// teardrop onto the screen, the way towards the light in the teardrop's own terms, the plastic of
// its walls, and how steeply its face is seen (`steepnessOf`).
export type Pip = {
    x: number
    y: number
    axes: Linear
    lightward: Point
    walls: PipWalls
    steepness: number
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

// Faces turned further from the viewer than this show no pips, unless no face is turned nearer: seen
// within about five degrees of edge on, they would only smear along the face's edge.
const PIP_LEAST_FACING = 0.08

// One size on every pyramid, as in Looney Labs' drawings: the round end's radius, the gap between
// neighbours, and how far the round end sits above the base, in table units. A Small's one pip is
// centred; a longer row starts by the left corner, `start` along the base to its first pip, and
// leaves the right of the face empty.
type PipRow = { radius: number; gap: number; lift: number; start: number }

// The row with its pips `larger` times that size. Larger ones stand closer together and to the base,
// and further along it, to stay as clear of the edge between two faces. So do those on a steep face,
// for their points, longer up the face, to clear its side.
function pipRow(larger: number, steepness: number): PipRow {
    const more = larger - 1
    return {
        radius: 4 * larger,
        gap: 0.8 - 1.5 * more,
        lift: between(3.5 - 5.5 * more, 2.4, steepness),
        start: between(9.8 + 6 * more, 11.8, steepness)
    }
}

// How a pyramid's pips are drawn, to show as clearly whichever way it lies and is seen: how many
// times the usual size, how dark the hollow is (from 0, the plastic's own deep tone, to 1), and how
// far the glint is moved to sit full round the round end (0 to 1).
type PipStyle = { larger: number; dark: number; glint: number }
const LYING: PipStyle = { larger: 1, dark: 0.5, glint: 1 }
const STANDING_FRONT: PipStyle = { larger: 1, dark: 0, glint: 0 }
const STANDING_SIDE: PipStyle = LYING
// From straight above, the same size on every pyramid.
const LARGER_FROM_ABOVE = 1.05
const STANDING_FROM_ABOVE: PipStyle = { larger: LARGER_FROM_ABOVE, dark: 0.75, glint: 1 }
const LYING_FROM_ABOVE: PipStyle = { ...LYING, larger: LARGER_FROM_ABOVE }

function styleBetween(from: PipStyle, to: PipStyle, share: number): PipStyle {
    return {
        larger: between(from.larger, to.larger, share),
        dark: between(from.dark, to.dark, share),
        glint: between(from.glint, to.glint, share)
    }
}

// The style of a face turned to the viewer by `facing`, the cosine of the angle between: a standing
// pyramid's front is above FRONT_FACING, its side below SIDE_FACING. Between styles on a pyramid
// turning from standing to lying or back, by how far over its axis is.
const FRONT_FACING = 0.72
const SIDE_FACING = 0.58

function pipStyleOf(view: BoardView, axis: Vec3, facing: number): PipStyle {
    const over = Math.min(1, 1 - axis[2])
    if (view.flat) return styleBetween(STANDING_FROM_ABOVE, LYING_FROM_ABOVE, over)
    const turned = (FRONT_FACING - facing) / (FRONT_FACING - SIDE_FACING)
    const side = Math.min(1, Math.max(0, turned))
    return styleBetween(styleBetween(STANDING_FRONT, STANDING_SIDE, side), LYING, over)
}

// A face seen steeply squashes its teardrops flat, which no longer read as teardrops: each is drawn
// out up its face to at least this share of its width. Less from straight above, where every face of
// a standing pyramid is that steep and longer ones crowd a Small.
const PIP_LEAST_TALL = 0.75
const PIP_LEAST_TALL_FROM_ABOVE = 0.5
// The most any is drawn out, about what the steepest face at rest needs: further, those on a turning
// pyramid's face as it passes edge on would stick out past its tip.
const PIP_MOST_STRETCHED = 2.65
const PIP_MOST_STRETCHED_FROM_ABOVE = 1.9

// The unit teardrop: a round end of radius 1 about the origin, its point TEARDROP_TIP up local y.
const TEARDROP_TIP = 2.4
const TANGENT_X = Math.sqrt(TEARDROP_TIP * TEARDROP_TIP - 1) / TEARDROP_TIP
const TANGENT_Y = 1 / TEARDROP_TIP
const TEARDROP_PATH = `M0 ${TEARDROP_TIP}L${round(TANGENT_X)} ${round(TANGENT_Y)}A1 1 0 1 0 ${round(-TANGENT_X)} ${round(TANGENT_Y)}Z`

// SVG's matrix(a b c d 0 0): local x to (a, b), local y to (c, d).
export type Linear = { a: number; b: number; c: number; d: number }

function matrixOf({ a, b, c, d }: Linear): string {
    return `matrix(${round(a)} ${round(b)} ${round(c)} ${round(d)} 0 0)`
}

// A pip's teardrop on the screen as points, its round end about `at`.
export function teardropOn(at: Point, { a, b, c, d }: Linear): Point[] {
    const low = Math.asin(1 / TEARDROP_TIP)
    const roundEnd = Array.from({ length: 13 }, (_, step): [number, number] => {
        const angle = low - ((Math.PI + 2 * low) * step) / 12
        return [Math.cos(angle), Math.sin(angle)]
    })
    const outline: [number, number][] = [[0, TEARDROP_TIP], ...roundEnd]
    return outline.map(([x, y]) => ({ x: at.x + a * x + c * y, y: at.y + b * x + d * y }))
}

// Towards the light on screen, which falls from the upper left.
const TOWARD_LIGHT: Point = { x: -0.6, y: -0.8 }

// 1 on a face the tilted view sees as steeply as the top of a pyramid pointing away, 0 on the rest,
// and between the two while a turning pyramid's face passes from one to the other, from the face's
// along and up directions on screen (per table unit).
function steepnessOf(view: BoardView, along: Point, up: Point): number {
    const tall = Math.hypot(up.x, up.y) / Math.hypot(along.x, along.y)
    return view.flat ? 0 : Math.min(1, Math.max(0, (0.65 - tall) / 0.1))
}

// How many times longer than the face's own foreshortening a teardrop is drawn up the face, from the
// face's along and up directions on screen (per table unit). Never wider, so it never meets its
// neighbours.
function stretchUp(view: BoardView, along: Point, up: Point): number {
    const least = view.flat ? PIP_LEAST_TALL_FROM_ABOVE : PIP_LEAST_TALL
    const most = view.flat ? PIP_MOST_STRETCHED_FROM_ABOVE : PIP_MOST_STRETCHED
    const needed = (least * Math.hypot(along.x, along.y)) / Math.hypot(up.x, up.y)
    return Math.min(most, Math.max(1, needed))
}

function lightwardOf({ a, b, c, d }: Linear): Point {
    const det = a * d - b * c
    const x = (d * TOWARD_LIGHT.x - c * TOWARD_LIGHT.y) / det
    const y = (-b * TOWARD_LIGHT.x + a * TOWARD_LIGHT.y) / det
    const length = Math.hypot(x, y)
    return { x: x / length, y: y / length }
}

// Teardrops whose round ends lie towards the light have the glint slide thinly round one side. The
// light is taken as falling on them from the point, as it does on the near side of a standing
// pyramid, for as thick a glint about the round end.
const FROM_POINT = { across: 0.42, up: 0.91 }

function litFromPoint(light: Point, share: number): Point {
    const across = Math.min(FROM_POINT.across, Math.max(-FROM_POINT.across, light.x))
    const x = between(light.x, across, share)
    const y = between(light.y, FROM_POINT.up, share)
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
    style: PipStyle,
    wallsAt: (steepness: number) => PipWalls
): Pip[] {
    const length = Math.hypot(...sub(to, from))
    const along = normalize(sub(to, from))
    const up = normalize(sub(apex, scale(add(from, to), 0.5)))
    const onScreen = (offset: Vec3): Point => {
        const start = project(view, from)
        const end = project(view, add(from, offset))
        return { x: end.x - start.x, y: end.y - start.y }
    }
    const alongOnScreen = onScreen(along)
    const upOnScreen = onScreen(up)
    const stretch = stretchUp(view, alongOnScreen, upOnScreen)
    const steepness = steepnessOf(view, alongOnScreen, upOnScreen)
    const { radius, gap, lift, start } = pipRow(style.larger, steepness)
    const spacing = radius * 2 + gap
    const height = lift + radius * stretch
    const first = size === PyramidSize.Small ? length / 2 : start
    const axes: Linear = {
        a: alongOnScreen.x * radius,
        b: alongOnScreen.y * radius,
        c: upOnScreen.x * radius * stretch,
        d: upOnScreen.y * radius * stretch
    }
    const pip = {
        // Not a matrix offset: Firefox leaves one out of the CSS zoom the board is drawn under.
        axes,
        lightward: litFromPoint(lightwardOf(axes), style.glint * (1 - steepness)),
        walls: wallsAt(steepness),
        steepness
    }
    return Array.from({ length: size }, (_, index) => {
        const centre = add(add(from, scale(along, first + index * spacing)), scale(up, height))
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
    const toViewer = normalize(view.toViewer)
    const facingBy = sides.map((side) => dot(side.normal, toViewer))
    const most = Math.max(...facingBy)
    const axis = normalize(sub(apex, centre))
    const pips = sides
        .filter((_, index) => {
            const facing = facingBy[index] ?? 0
            return facing > 0 && (facing >= PIP_LEAST_FACING || facing === most)
        })
        .flatMap(({ from, to, normal }) => {
            const style = pipStyleOf(view, axis, dot(normal, toViewer))
            return pipsOn(view, size, from, to, apex, style, (steepness) =>
                hollowWalls(color, normal, steepness, style)
            )
        })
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
    const fall = SHADOW_REACH / LIGHT[2]
    const cast = corners.map(([x, y, z]) =>
        project(view, [x - LIGHT[0] * fall * z, y - LIGHT[1] * fall * z, 0])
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
    tag: 'polygon' | 'path'
    attrs: Readonly<Record<string, string | number>>
    // Part of a pip.
    pip?: true
}

const OUTLINE_WIDTH = 1.5

// The most pips a pyramid shows: every face's, of a Large.
const MOST_PIPS = 4 * PyramidSize.Large

// The hollow inside the cut's edge, shrunk about the teardrop's middle.
const HOLLOW = 'translate(0 0.056) scale(0.86)'

// A teardrop within the hollow: its round end's radius, how far that sits up towards the point and
// towards the light, and where its point is. One whose point falls short of the hollow's leaves a
// thin band of the hollow showing up both its sides.
type Inset = { radius: number; up: number; lightward: number; tip: number }

const GLINT: Inset = { radius: 0.9, up: 0.23, lightward: -0.09, tip: 2.4 }
const NEAR_WALL: Inset = { radius: 0.77, up: 0.29, lightward: 0.09, tip: 2.08 }
const FLOOR: Inset = { radius: 0.63, up: 0.63, lightward: -0.055, tip: 2.06 }
// Higher on a face seen steeply, for a thicker light at the round end.
const STEEP_NEAR_WALL: Inset = { radius: 0.77, up: 0.4, lightward: 0.11, tip: 2.1 }
const STEEP_FLOOR: Inset = { radius: 0.62, up: 0.68, lightward: 0, tip: 2.07 }

function insetPartway(from: Inset, to: Inset, share: number): Inset {
    return {
        radius: between(from.radius, to.radius, share),
        up: between(from.up, to.up, share),
        lightward: between(from.lightward, to.lightward, share),
        tip: between(from.tip, to.tip, share)
    }
}

function insetInHollow(light: Point, { radius, up, lightward, tip }: Inset): string {
    const x = light.x * lightward
    const y = up + light.y * lightward
    const c = -x / TEARDROP_TIP
    const d = (tip - y) / TEARDROP_TIP
    return `${HOLLOW} translate(${round(x)} ${round(y)}) matrix(${round(radius)} 0 ${round(c)} ${round(d)} 0 0)`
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
            pip: true,
            attrs: {
                d: pip ? TEARDROP_PATH : '',
                transform: pip ? `translate(${pip.x} ${pip.y}) ${matrixOf(pip.axes)} ${inner}` : '',
                fill,
                'fill-opacity': opacity
            }
        })
        const lightward = pip?.lightward ?? { x: 0, y: 0 }
        const walls = pip?.walls ?? { lit: body, shadow: deep, floor: body }
        const steepness = pip?.steepness ?? 0
        const nearWall = insetPartway(NEAR_WALL, STEEP_NEAR_WALL, steepness)
        const floor = insetPartway(FLOOR, STEEP_FLOOR, steepness)
        // The cut's edge, then the hollow: its far wall lit, with a glint, thick at the round end
        // and a thin line up both sides to the point, its near wall in shadow, and its floor.
        return [
            teardrop('', body, 0.9),
            teardrop(HOLLOW, walls.lit, 1),
            teardrop(insetInHollow(lightward, GLINT), pale, 0.8),
            teardrop(insetInHollow(lightward, nearWall), walls.shadow, 1),
            teardrop(insetInHollow(lightward, floor), walls.floor, 0.85)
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
        // The far ones no wider than the outline, whose corners their round ends would show past.
        ...drawing.edges.map((edge): PyramidSlot => ({
            tag: 'path',
            attrs: {
                d: edge.d,
                stroke: edge.facing ? lit : deep,
                'stroke-opacity': edge.facing ? 0.75 : 0.5,
                'stroke-width': edge.facing ? 1.1 : OUTLINE_WIDTH,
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
                'stroke-width': OUTLINE_WIDTH,
                'stroke-opacity': 0.95,
                'stroke-linejoin': 'round'
            }
        },
        ...pad(drawing.pips, MOST_PIPS).flatMap(pip)
    ]
}
