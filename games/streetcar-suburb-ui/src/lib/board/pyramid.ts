import { CUBE, TOPPLE_TILTS } from './looks.js'

// Three of the abstract set's cubes in a pyramid, two side by side on the ground and the third across
// them: how they lie, for their pictures and for what they cover, and how they are put up.

// The middle of a cube, in space widths from its lot's middle in plan and `z` up; the way it faces,
// and how far it is toppled over to its left, in radians.
export type CubePose = { x: number; y: number; z: number; yaw: number; tilt: number }

const HALF = CUBE / 2
const RADIANS = Math.PI / 180
// How far each of the two on the ground stands from the middle.
const APART = HALF + 0.008
// Each variant's pair stands along its own line and its cubes face their own ways, in degrees. Every
// second cube faces the same way, so that one set of pictures shows it toppling.
const SECOND_FACES = 20.5
const LEANS = [
    { along: 17, right: 16, top: 26 },
    { along: 24.5, right: 25, top: 14 }
]

// In the order they are put down.
export function pyramidCubes(variant: number): { right: CubePose; left: CubePose; top: CubePose } {
    const { along, right, top } = LEANS[variant]
    const across = { x: Math.cos(along * RADIANS) * APART, y: Math.sin(along * RADIANS) * APART }
    return {
        right: { ...across, z: HALF, yaw: right * RADIANS, tilt: 0 },
        left: { x: -across.x, y: -across.y, z: HALF, yaw: SECOND_FACES * RADIANS, tilt: 0 },
        top: { x: 0, y: 0, z: CUBE + HALF, yaw: top * RADIANS, tilt: 0 }
    }
}

// How high a cube's middle is as it rests on the ground, on its edge while it is tilted.
export function restingHeight(tilt: number): number {
    return HALF * (Math.cos(tilt) + Math.sin(tilt))
}

// A cube is dropped from `height` and hops once where it lands.
export const CUBE_DROP = { height: 0.6, fall: 0.2, hop: 0.1, hopHeight: 0.05 }
// The second cube lands on the first so far out that it topples off, turning about its edge until it
// slips and falls beside it with a smaller hop. The third is dropped as it settles.
const TOPPLE = { overhang: 0.17, time: 0.32, slips: 0.65, slipsAt: 62 * RADIANS, kick: 0.03 }
const BUMP = { time: 0.08, height: 0.012 }

const SECOND_AT = CUBE_DROP.fall + CUBE_DROP.hop
const TOPPLES_AT = SECOND_AT + CUBE_DROP.fall
const BESIDE_AT = TOPPLES_AT + TOPPLE.time
const THIRD_AT = BESIDE_AT + 0.02
export const PYRAMID_TIME = THIRD_AT + CUBE_DROP.fall + CUBE_DROP.hop

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const hopped = (t: number) => 4 * t * (1 - t)

// `lift` is up the screen, over where the cube is; the rest is where its middle is.
type MovingCube = { x: number; y: number; z: number; lift: number; opacity: number }

function dropped({ x, y, z }: CubePose, at: number): MovingCube {
    const fallen = clamp01(at / CUBE_DROP.fall)
    const hop = clamp01((at - CUBE_DROP.fall) / CUBE_DROP.hop)
    return {
        x,
        y,
        z,
        lift: CUBE_DROP.height * (1 - fallen * fallen) + CUBE_DROP.hopHeight * hopped(hop),
        opacity: clamp01(at / (CUBE_DROP.fall * 0.4))
    }
}

// The second cube `t` of the way through toppling: how far its middle is out from the first's, and up.
export function toppling(t: number): { out: number; z: number; tilt: number } {
    const lean = clamp01(t / TOPPLE.slips) ** 2 * TOPPLE.slipsAt
    const fall = clamp01((t - TOPPLE.slips) / (1 - TOPPLE.slips))
    const past = TOPPLE.overhang - HALF
    const out = HALF + past * Math.cos(lean) + HALF * Math.sin(lean)
    const z = CUBE + HALF * Math.cos(lean) - past * Math.sin(lean)
    const tilt = lean + (Math.PI / 2 - TOPPLE.slipsAt) * fall
    if (fall === 0) return { out, z, tilt }
    return {
        out: out + (2 * APART - out) * fall + TOPPLE.kick * Math.sin(Math.PI * fall),
        z: Math.max(restingHeight(tilt), z + (HALF - z) * (0.55 * fall + 0.45 * fall * fall)),
        tilt
    }
}

export type PyramidWork = {
    right: MovingCube
    // `step` is the picture nearest its tilt.
    left: MovingCube & { step: number }
    top: MovingCube
    // How much of the shadow of each count of cubes shows.
    shades: [number, number, number]
    // How much of the two on the ground as they are drawn together shows over each alone, and whether
    // all three stand as they are drawn together.
    paired: number
    finished: boolean
}

// The pyramid so many seconds into going up.
export function pyramidAt(variant: number, at: number): PyramidWork {
    const { right, left, top } = pyramidCubes(variant)
    const t = clamp01((at - TOPPLES_AT) / TOPPLE.time)
    const { out, z, tilt } = toppling(t)
    const along = { x: (left.x - right.x) / (2 * APART), y: (left.y - right.y) / (2 * APART) }
    const falling = dropped(
        { ...left, x: right.x + along.x * out, y: right.y + along.y * out, z },
        Math.min(at, TOPPLES_AT) - SECOND_AT
    )
    const bump = hopped(clamp01((at - BESIDE_AT) / BUMP.time)) * BUMP.height
    const nearest = TOPPLE_TILTS.reduce(
        (best, step, k) => (Math.abs(step - tilt) < Math.abs(TOPPLE_TILTS[best] - tilt) ? k : best),
        0
    )
    // Quarter over, a cube looks as it did.
    const step = t === 1 ? 0 : nearest
    const third = clamp01((at - THIRD_AT) / CUBE_DROP.fall) ** 2
    return {
        right: dropped(right, at),
        left: { ...falling, lift: falling.lift + bump, step },
        top: dropped(top, at - THIRD_AT),
        shades: [clamp01(at / CUBE_DROP.fall) ** 2 * (1 - t), t * (1 - third), third],
        paired: clamp01((at - BESIDE_AT) / BUMP.time),
        finished: at >= PYRAMID_TIME
    }
}
