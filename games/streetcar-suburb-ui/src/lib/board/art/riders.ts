// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// What rides a new stretch of line as it is laid: a toy streetcar in its line's red, cream round its
// windows, with a pale clerestory and a trolley pole; and on the bike paths a cyclist in cream,
// to stand out from the path, under a purple helmet. Each is drawn at every heading a ride turns through, and the cyclist at each
// step of the pedals.
import { clamp, type Raster, type Vec } from './noise.js'
import {
    hit,
    lookRegion,
    nearer,
    renderSdf,
    turnedPoint,
    type Field,
    type Hit,
    type Projection
} from './sdf.js'
import { soft, softTexture } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'
import { headingAngle, PEDAL_STEPS } from '../looks.js'
import { STREETCAR } from '../townSizes.js'

// Sizes are in space widths: along the way, across it to the left, and up.
const CAR = { paint: 0, cream: 1, glass: 2, dark: 3, lamp: 4 } as const
const CAR_PAINTS = ['#d42f2a', '#f6ecd2', '#33424f', '#2b2a2c', '#fff3bd']

function distance(p: Vec, a: Vec, b: Vec): number {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
    const at = { x: p.x - a.x, y: p.y - a.y, z: p.z - a.z }
    const t = clamp(
        (at.x * d.x + at.y * d.y + at.z * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z || 1)
    )
    return Math.hypot(at.x - d.x * t, at.y - d.y * t, at.z - d.z * t)
}

function streetcar(p: Vec): Hit {
    const { halfLength, halfWidth } = STREETCAR
    const corner = 0.034
    const qx = Math.abs(p.x) - halfLength + corner
    const qy = Math.abs(p.y) - halfWidth + corner
    // How far outside the car's body, in plan; its ends are rounded.
    const out =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner
    const slab = (reach: number, z0: number, z1: number, round: number) => {
        const side = out - reach + round
        const rise = Math.abs(p.z - (z0 + z1) / 2) - (z1 - z0) / 2 + round
        return (
            Math.min(Math.max(side, rise), 0) +
            Math.hypot(Math.max(side, 0), Math.max(rise, 0)) -
            round
        )
    }
    let result = hit(
        Math.max(slab(-0.014, 0, 0.04, 0.004), Math.abs(Math.abs(p.x) - 0.085) - 0.05),
        CAR.dark
    )
    result = nearer(result, hit(slab(0, 0.022, 0.105, 0.008), CAR.paint))
    result = nearer(result, hit(slab(0.004, 0.1, 0.111, 0.003), CAR.cream))
    // The windows, between cream posts: five to a side, and one across each end.
    const along = (p.x / (2 * halfLength - 0.04)) * 5
    const onSide = Math.abs(p.x) < halfLength - 0.02
    const post = onSide
        ? Math.abs(along - Math.round(along)) > 0.38
        : Math.abs(p.y) > halfWidth - 0.03
    const window = p.z > 0.118 && p.z < 0.16
    result = nearer(
        result,
        hit(slab(-0.004, 0.1, 0.172, 0.002), window && !post ? CAR.glass : CAR.cream)
    )
    result = nearer(result, hit(slab(0.009, 0.168, 0.188, 0.009), CAR.paint))
    // The clerestory down the roof.
    const cx = Math.max(Math.abs(p.x) - halfLength + 0.05, 0)
    const cy = Math.max(Math.abs(p.y) - 0.012, 0)
    const clerestory = Math.max(Math.hypot(cx, cy) - 0.02, 0.18 - p.z, p.z - 0.204)
    result = nearer(result, hit(clerestory, CAR.cream))
    for (const end of [-1, 1]) {
        const lamp = Math.hypot(p.x - end * (halfLength + 0.001), p.y, p.z - 0.07) - 0.013
        result = nearer(result, hit(lamp, CAR.lamp))
    }
    const pole = distance(p, { x: 0.01, y: 0, z: 0.2 }, { x: -0.17, y: 0, z: 0.3 }) - 0.0055
    result = nearer(result, hit(pole, CAR.dark))
    return hit(result.distance * 0.9, result.material)
}

const BIKE = { tyre: 0, frame: 1, legs: 2, jersey: 3, skin: 4, helmet: 5 } as const
const BIKE_PAINTS = ['#26272b', '#f7f3e6', '#3b3550', '#f8f1dc', '#e2ab84', '#8f45bb']
const WHEEL = { radius: 0.056, tyre: 0.0095, at: 0.092 }
const HUB = WHEEL.radius + WHEEL.tyre
const PEDALS = { x: 0.004, z: 0.066, crank: 0.032 }
const HIP = { x: -0.05, z: 0.2 }
const LEG = 0.079

function cyclist(p: Vec, step: number): Hit {
    const at = (x: number, y: number, z: number): Vec => ({ x, y, z })
    let result = hit(Infinity, BIKE.tyre)
    const add = (d: number, material: number) => (result = nearer(result, hit(d, material)))
    for (const x of [-WHEEL.at, WHEEL.at]) {
        const ring = Math.hypot(p.x - x, p.z - HUB) - WHEEL.radius
        add(Math.hypot(ring, p.y) - WHEEL.tyre, BIKE.tyre)
        // Its spokes, as a thin pale disc would catch the light.
        add(Math.max(ring + 0.004, Math.abs(p.y) - 0.002), BIKE.frame)
    }
    const saddle = at(-0.05, 0, 0.17)
    const head = at(0.066, 0, 0.17)
    const bottom = at(PEDALS.x, 0, PEDALS.z)
    const tubes: [Vec, Vec][] = [
        [at(-WHEEL.at, 0, HUB), bottom],
        [bottom, head],
        [saddle, bottom],
        [saddle, head],
        [saddle, at(-WHEEL.at, 0, HUB)],
        [head, at(WHEEL.at, 0, HUB)],
        [head, at(0.076, 0, 0.196)]
    ]
    for (const [a, b] of tubes) add(distance(p, a, b) - 0.0085, BIKE.frame)
    add(distance(p, at(0.076, -0.05, 0.196), at(0.076, 0.05, 0.196)) - 0.008, BIKE.tyre)
    add(distance(p, at(-0.068, 0, 0.178), at(-0.03, 0, 0.18)) - 0.014, BIKE.tyre)
    for (const side of [-1, 1]) {
        const turn = (2 * Math.PI * step) / PEDAL_STEPS + (side > 0 ? Math.PI : 0)
        const foot = at(
            PEDALS.x + PEDALS.crank * Math.cos(turn),
            side * 0.026,
            PEDALS.z - PEDALS.crank * Math.sin(turn)
        )
        // The knee lies ahead of the line from hip to foot, as far as the leg's length bends it.
        const dx = foot.x - HIP.x
        const dz = foot.z - HIP.z
        const reach = Math.hypot(dx, dz)
        const bend = Math.sqrt(Math.max(0, LEG * LEG - (reach * reach) / 4))
        const knee = at(
            (HIP.x + foot.x) / 2 - (dz / reach) * bend,
            side * 0.03,
            (HIP.z + foot.z) / 2 + (dx / reach) * bend
        )
        add(distance(p, at(HIP.x, side * 0.02, HIP.z), knee) - 0.017, BIKE.legs)
        add(distance(p, knee, foot) - 0.013, BIKE.legs)
        add(distance(p, foot, at(foot.x + 0.02, foot.y, foot.z)) - 0.012, BIKE.tyre)
        add(
            distance(p, at(0.022, side * 0.04, 0.29), at(0.04, side * 0.055, 0.24)) - 0.014,
            BIKE.jersey
        )
        add(
            distance(p, at(0.04, side * 0.055, 0.24), at(0.076, side * 0.045, 0.202)) - 0.011,
            BIKE.skin
        )
    }
    const torso = distance(p, at(HIP.x, 0, HIP.z + 0.012), at(0.016, 0, 0.292)) - 0.034
    const shoulders = distance(p, at(0.018, -0.034, 0.294), at(0.018, 0.034, 0.294)) - 0.022
    add(Math.min(torso, shoulders), BIKE.jersey)
    const face = Math.hypot(p.x - 0.054, p.y, p.z - 0.35) - 0.032
    add(face, BIKE.skin)
    const cap = Math.max(
        Math.hypot((p.x - 0.05) * 0.86, p.y, p.z - 0.354) - 0.04,
        0.353 + (p.x - 0.05) * 0.25 - p.z
    )
    add(cap, BIKE.helmet)
    return hit(result.distance * 0.9, result.material)
}

function drawRider(
    field: Field,
    paints: readonly string[],
    heading: number,
    size: { reach: number; top: number },
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const angle = headingAngle(heading)
    return renderSdf({
        field: (p) => field(turnedPoint(p, angle)),
        materials: paints.map(soft),
        texture: softTexture,
        projection,
        region: lookRegion(projection, TOWN_LIGHT, size.reach, size.top),
        pixels,
        ...size,
        lighting: TOWN_LIGHT,
        supersample
    })
}

export function drawStreetcar(
    heading: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const size = { reach: 0.22, top: 0.31 }
    return drawRider(streetcar, CAR_PAINTS, heading, size, projection, pixels, supersample)
}

export function drawCyclist(
    heading: number,
    step: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const size = { reach: 0.17, top: 0.4 }
    const field: Field = (p) => cyclist(p, step)
    return drawRider(field, BIKE_PAINTS, heading, size, projection, pixels, supersample)
}
