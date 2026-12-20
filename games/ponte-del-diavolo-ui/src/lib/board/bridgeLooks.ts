// The bridges' masonry, shaded pixel by pixel: brick walls and underside, a ring of Istrian arch
// stones with a keystone, a band of Istrian stone along the walls' tops, and steps of brick
// framed in Istrian stone. Each block's joints are sunk and its arrises worn and chipped, its
// face rough and pitted like the tiles', and lit by the board's light. Looks only: the bridges'
// pictures are drawn ahead of time.
import type { Vec } from './pieces.js'
import { dot, unit, type BridgeFace, type BridgeLook } from './bridgeShape.js'
import {
    chips,
    clamp,
    erosion,
    linear,
    mix,
    pitDepth,
    roughness,
    smoothstep,
    srgb,
    tint,
    turned,
    type Rgb
} from './stoneTexture.js'

const WHITE: Rgb = [1, 1, 1]
// Bricks warmer and paler than the tiles', in light mortar; and Istrian stone.
const BRICKS: Rgb[] = ['#c98d64', '#b97a54', '#d29c74', '#ad6c4c', '#c4845a', '#d8a682'].map(linear)
const BRICK_MORTAR = linear('#d6ccb9')
const ISTRIAN = { light: linear('#ece8de'), dark: linear('#d5cfc1'), mortar: linear('#b3ada1') }

// Sizes in squares: a brick's course and length; the stones at the front of each tread, and
// the broad threshold slab at the foot; the curbs along the steps' sides; the blocks of the
// risers and nosings.
const BRICK_COURSE = 0.026
const BRICK_LENGTH = 0.075
const NOSING = 0.08
const THRESHOLD = 0.1
const CURB = 0.085
const STONE_BLOCK = 0.17
// Joints: half their width, the worn arris beside them, and how deep they are sunk.
const JOINT = 0.0035
const ARRIS = 0.009
const SUNK = 0.006
// Finite differences across the surface, in squares.
const EPS = 0.0025
// How large the pits are, against the tiles'.
const PIT_SCALE = 1.3

export type LookContext = { sun: Vec; look: BridgeLook; seed: number }

function hash(a: number, b: number, seed: number): number {
    let h =
        Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(seed | 0, 2246822519)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
}

// The nearest joint, in squares, which block a point is on, and whether it is Istrian stone.
type Hit = { joint: number; block: number; stone: boolean }

// Bricks in stretcher bond, each course half a brick on from the last.
function brickwork(u: number, v: number, seed: number): Hit {
    const course = Math.floor(v / BRICK_COURSE)
    const fv = v / BRICK_COURSE - course
    const x = u / BRICK_LENGTH + (course % 2) * 0.5
    const k = Math.floor(x)
    const fu = x - k
    return {
        joint: Math.min(Math.min(fu, 1 - fu) * BRICK_LENGTH, Math.min(fv, 1 - fv) * BRICK_COURSE),
        block: hash(k, course * 13 + 5, seed),
        stone: false
    }
}

// Which step a point at height `z` on the walk is on, 0 at the foot.
function levelOf(z: number, look: BridgeLook): number {
    const { steps } = look
    return Math.round((z - steps.from) / steps.rise + steps.tilt / 2)
}

// The distance along the bridge to the nearest riser.
function toRiser(u: number, look: BridgeLook): number {
    return Math.min(...look.steps.risers.map((r) => Math.abs(u - r.at)))
}

// A tread: brick laid across the walk, framed in Istrian stone, a nosing along its front edge
// and a curb along each side, one block a step; the foot's front stone the threshold slab.
function tread(u: number, v: number, z: number, context: LookContext): Hit {
    const { look, seed } = context
    const level = levelOf(z, look)
    // How far the point lies up the tread from its front edge.
    let front = Infinity
    if (level <= 0) {
        front = Math.min(u - look.steps.start, look.steps.end - u)
    } else {
        for (const riser of look.steps.risers) {
            const ahead = riser.climbs ? u - riser.at : riser.at - u
            if (ahead >= 0 && ahead < front) front = ahead
        }
    }
    const side = look.halfWidth - Math.abs(v)
    const nosing = level <= 0 ? THRESHOLD : NOSING
    if (front < nosing) {
        const x = v / STONE_BLOCK + (level % 2) * 0.5
        const k = Math.floor(x)
        const fx = x - k
        return {
            joint: Math.min(Math.min(fx, 1 - fx) * STONE_BLOCK, nosing - front, side + JOINT),
            block: hash(k, level + 110, seed),
            stone: true
        }
    }
    if (side < CURB) {
        return {
            joint: Math.min(toRiser(u, look), CURB - side),
            block: hash(level * 7, (v > 0 ? 1 : 0) + 130, seed),
            stone: true
        }
    }
    const brick = brickwork(v, u, seed)
    return { ...brick, joint: Math.min(brick.joint, front - nosing, side - CURB) }
}

// The pattern on a surface at (u, v), and, on the walk, `z` the height.
function pattern(face: BridgeFace, u: number, v: number, z: number, context: LookContext): Hit {
    const { look, seed } = context
    switch (face.surface) {
        case 'wall':
            return brickwork(u, v, seed)
        case 'soffit':
            return brickwork(v, u, seed)
        case 'band': {
            // The outer faces of the steps' side curbs, jointed at the risers.
            const level = look.steps.risers.filter((r) => (r.climbs ? u > r.at : u < r.at)).length
            return { joint: toRiser(u, look), block: hash(level, 60, seed), stone: true }
        }
        case 'ring': {
            const width = look.voussoirs.arc / look.voussoirs.count
            const k = Math.floor(u / width)
            const fu = u / width - k
            return {
                joint: Math.min(
                    Math.min(fu, 1 - fu) * width,
                    Math.max(0, look.ring - v),
                    v + JOINT
                ),
                block: hash(k, 99, seed),
                stone: true
            }
        }
        case 'riser': {
            // Each riser one row of Istrian blocks, their joints staggered step to step.
            const level = levelOf(z, look)
            const x = u / STONE_BLOCK + (level % 2) * 0.5
            const k = Math.floor(x)
            const fx = x - k
            return {
                joint: Math.min(fx, 1 - fx) * STONE_BLOCK,
                block: hash(k, level + 90, seed),
                stone: true
            }
        }
        case 'deck':
            return tread(u, v, z, context)
    }
}

function pits(u: number, v: number, block: number): number {
    return pitDepth(u * PIT_SCALE + block * 173, v * PIT_SCALE + block * 91, 1)
}

// How far a point's face stands below its block's face, weathered like the tiles: rough grain,
// pits, broad shallow hollows worn by the weather, each block in its own way, and its arrises
// worn round unevenly and chipped beside the sunk joints.
function height(face: BridgeFace, u: number, v: number, z: number, context: LookContext): number {
    const hit = pattern(face, u, v, z, context)
    const ox = hit.block * 173
    const oy = hit.block * 91
    const arris = ARRIS * (1 + 0.9 * (chips(u * 30 + ox, v * 30 + oy) - 0.4))
    const joint = SUNK * (1 - smoothstep(JOINT, JOINT + Math.max(0.002, arris), hit.joint))
    const rough = (turned(roughness, u * 20 + ox, v * 20 + oy) - 0.5) * 0.004
    const worn = smoothstep(0.45, 0.8, turned(erosion, u * 10 + ox, v * 10 + oy)) * 0.008
    return rough - joint - pits(u, v, hit.block) - worn
}

// A pixel's colour, from 0 to 255 in each channel.
export function shadeBridge(
    face: BridgeFace,
    u: number,
    v: number,
    z: number,
    context: LookContext
): [number, number, number] {
    const { sun } = context
    const hit = pattern(face, u, v, z, context)
    const normal = face.normal
    const h0 = height(face, u, v, z, context)
    const hu = (height(face, u + EPS, v, z, context) - h0) / EPS
    const hv = (height(face, u, v + EPS, z, context) - h0) / EPS
    const tu = face.tangentU
    const tv = face.tangentV
    const lu = dot(tu, tu) || 1
    const lv = dot(tv, tv) || 1
    const n = unit({
        x: normal.x - (hu * tu.x) / lu - (hv * tv.x) / lv,
        y: normal.y - (hu * tu.y) / lu - (hv * tv.y) / lv,
        z: normal.z - (hu * tu.z) / lu - (hv * tv.z) / lv
    })
    const inJoint = 1 - smoothstep(JOINT * 0.5, JOINT * 1.5, hit.joint)
    const hollow = Math.min(1, pits(u, v, hit.block) / 0.006)
    const occlusion = Math.max(inJoint, hollow) * 0.12

    let base = hit.stone
        ? mix(ISTRIAN.light, ISTRIAN.dark, hit.block * 0.5)
        : BRICKS[Math.floor(hit.block * BRICKS.length)]
    const grain = (tint(u * 30 + hit.block * 50, v * 30) - 0.5) * (hit.stone ? 0.05 : 0.1)
    base = mix(base, grain > 0 ? WHITE : [0, 0, 0], Math.abs(grain))
    base = mix(base, hit.stone ? ISTRIAN.mortar : BRICK_MORTAR, inJoint * 0.8)
    let color: Rgb
    if (normal.z > 0.5) {
        // Faces open to the sky, shaded as the tiles' tops: lighter turned to the light,
        // darker turned from it.
        const shade = dot(n, sun) / sun.z - 1 - occlusion
        const shadow: Rgb = [base[0] * 0.35, base[1] * 0.33, base[2] * 0.32]
        color =
            shade >= 0
                ? mix(base, WHITE, Math.min(0.6, shade * 0.55))
                : mix(base, shadow, Math.min(1, -shade * 0.9))
    } else {
        // Walls, risers and the arch's underside, shaded as the tiles' sides: lit by how they
        // face the light, a share `ambient` of a top in shade, and their relief showing by the
        // light's change across it and by a soft light from the sky, even in shade.
        const ambient = face.surface === 'soffit' ? 0.5 : 0.66
        const facing = Math.max(0, dot(normal, sun))
        const relief = (dot(n, sun) - dot(normal, sun)) * 0.45 + (n.z - normal.z) * 0.35 - occlusion
        const lit = (ambient + (1 - ambient) * (facing / sun.z)) * (1 + relief)
        const k = lit <= 1 ? Math.max(0, lit) ** 2.2 : lit
        color =
            k <= 1
                ? [base[0] * k, base[1] * k, base[2] * k]
                : mix(base, WHITE, Math.min(0.6, k - 1))
    }
    return [
        Math.round(srgb(clamp(color[0])) * 255),
        Math.round(srgb(clamp(color[1])) * 255),
        Math.round(srgb(clamp(color[2])) * 255)
    ]
}
