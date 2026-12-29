// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The abstract set: moulded plastic discs for the houses, the takeable ones with the designer's
// house mark engraved and painted into their tops, and painted wooden cubes for the buildings,
// stacked by hand. Each piece is drawn apart from its shadow, so the board can lift a piece off the
// shadow it leaves on the board; each cube of a stack is drawn alone too, to drop onto the stack.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { CUBE, type PyramidCount } from '../looks.js'
import { pyramidCubes, restingHeight, type CubePose } from '../pyramid.js'
import { cubePlace } from '../stacks.js'
import {
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    scale,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import {
    hit,
    LAMPLIGHT,
    lookRegion,
    nearer,
    renderSdf,
    roundBox,
    roundCylinder,
    segmentsDistance,
    turnedPoint,
    type Field,
    type LookLayer,
    type Material,
    type Projection,
    type Texture
} from './sdf.js'

// As shapes.ts: a disc's radius, in space widths; a cube's side is looks.ts's CUBE.
export const DISC_RADIUS = 0.31
export const DISC_HEIGHT = 0.13
const DISC_EDGE = 0.032
const CUBE_EDGE = 0.024

const plastic = (hex: string, rest: Partial<Material> = {}): Material => ({
    albedo: linear(hex),
    specular: 0.55,
    shininess: 90,
    sheen: 0.06,
    reflect: 0.1,
    ...rest
})

const PLASTICS: Record<HouseColor, Material> = {
    [HouseColor.Blue]: plastic('#2a62b8'),
    [HouseColor.Yellow]: plastic('#f2c21a'),
    [HouseColor.Black]: plastic('#1c1d21', { specular: 0.7, reflect: 0.14 }),
    [HouseColor.White]: plastic('#ece9e1', { specular: 0.4 })
}

// Paint laid into the cut of the mark: pale in the dark discs, dark in the pale ones.
const PAINTS_IN: Record<HouseColor, Material> = {
    [HouseColor.Blue]: plastic('#eef2f8', { specular: 0.15, sheen: 0.03 }),
    [HouseColor.Yellow]: plastic('#3a2f18', { specular: 0.15, sheen: 0.03 }),
    [HouseColor.Black]: plastic('#e4e1da', { specular: 0.15, sheen: 0.03 }),
    [HouseColor.White]: plastic('#3d3c38', { specular: 0.15, sheen: 0.03 })
}

const paint = (hex: string): Material => ({
    albedo: linear(hex),
    specular: 0.12,
    shininess: 28,
    sheen: 0.05,
    reflect: 0.05
})

const PAINTS: Record<HouseColor, Material> = {
    [HouseColor.Blue]: paint('#2c5fae'),
    [HouseColor.Yellow]: paint('#eab725'),
    [HouseColor.Black]: paint('#222326'),
    [HouseColor.White]: paint('#e9e5da')
}

// The designer's house mark, as segments over a square two units across, y up.
const HOUSE_MARK: [number, number, number, number][] = [
    [-0.62, -0.02, 0, 0.55],
    [0, 0.55, 0.62, -0.02],
    [-0.42, 0.14, -0.42, -0.55],
    [-0.42, -0.55, 0.42, -0.55],
    [0.42, -0.55, 0.42, 0.14],
    [-0.13, -0.55, -0.13, -0.18],
    [-0.13, -0.18, 0.13, -0.18],
    [0.13, -0.18, 0.13, -0.55],
    [0.24, 0.33, 0.24, 0.5],
    [0.24, 0.5, 0.36, 0.5],
    [0.36, 0.5, 0.36, 0.22]
]
const MARK_SIZE = 0.31
const GROOVE = 0.019

function discField(marked: boolean): Field {
    return (p) => {
        const body = roundCylinder(p, DISC_RADIUS, 0, DISC_HEIGHT, DISC_EDGE)
        if (!marked) return hit(body, 0)
        const along = segmentsDistance(p.x / MARK_SIZE, p.y / MARK_SIZE, HOUSE_MARK) * MARK_SIZE
        const groove = Math.hypot(along, p.z - DISC_HEIGHT) - GROOVE
        if (-groove > body) return hit(-groove, 1)
        return hit(body, 0)
    }
}

export function drawDisc(
    color: HouseColor,
    marked: boolean,
    projection: Projection,
    pixels: number,
    supersample?: number,
    layer?: LookLayer
): Raster {
    return renderSdf({
        field: discField(marked),
        materials: [PLASTICS[color], PAINTS_IN[color]],
        projection,
        region: lookRegion(projection, LAMPLIGHT, DISC_RADIUS, DISC_HEIGHT),
        pixels,
        top: DISC_HEIGHT,
        reach: DISC_RADIUS,
        lighting: LAMPLIGHT,
        supersample,
        layer
    })
}

const grain = fractal2(noise2(61), 4)

// How dark each colour's paint goes where one cube meets the next, which tells a stack's cubes apart
// where the light alone would not. Black can go no darker, so there the lip of the lower cube is a
// little paler instead. The top of a stack is left as the light finds it.
const JOINS: Record<HouseColor, number> = {
    [HouseColor.Blue]: 0.4,
    [HouseColor.Yellow]: 0.15,
    [HouseColor.Black]: 0,
    [HouseColor.White]: 0.6
}
const JOIN = 0.055
const LIP = { paint: linear('#80848e'), amount: 0.35, width: 0.03 }

// The cubes from level `from` up to `height`.
function stackField(color: HouseColor, height: number, variant: number, from = 0): Field {
    const places = Array.from({ length: height }, (_, level) => cubePlace(color, variant, level))
    return (p) => {
        let best = hit(Infinity, 0)
        for (let level = from; level < height; level++) {
            const place = places[level]
            const q = turnedPoint(p, place.angle, place.x, place.y)
            const z = q.z - (level + 0.5) * CUBE
            const half = CUBE / 2
            best = nearer(
                best,
                hit(roundBox({ x: q.x, y: q.y, z }, { x: half, y: half, z: half }, CUBE_EDGE), 0)
            )
        }
        return best
    }
}

// Painted wood: the grain shows faintly through the paint, along each cube's own sides.
function woodTexture(color: HouseColor, height: number, variant: number): Texture {
    const places = Array.from({ length: height }, (_, level) => cubePlace(color, variant, level))
    const base = PAINTS[color].albedo
    return (_, p, n) => {
        const level = Math.min(height - 1, Math.max(0, Math.floor(p.z / CUBE)))
        const place = places[level]
        const q = turnedPoint(p, place.angle, place.x, place.y)
        const across =
            Math.abs(n.z) > 0.7
                ? q.x + q.y * 0.15
                : q.z * 0.15 + (Math.abs(n.x) > Math.abs(n.y) ? q.y : q.x)
        const ring = grain(across * 6 + level * 3.1, (Math.abs(n.z) > 0.7 ? q.y : q.z) * 60)
        const albedo: Rgb = scale(base, 0.93 + 0.12 * ring)
        const painted = mix(albedo, base, 0.35)
        const up = p.z - (level + 0.5) * CUBE
        const near = (reach: number, width: number) => clamp((reach - (CUBE / 2 - width)) / width)
        const covered = level < height - 1
        if (color === HouseColor.Black) {
            const side = Math.max(Math.abs(q.x), Math.abs(q.y))
            const lip = covered ? Math.min(near(side, LIP.width), near(up, LIP.width)) : 0
            return { albedo: mix(painted, LIP.paint, LIP.amount * lip) }
        }
        const met = up > 0 ? (covered ? 1 : 0) : level > 0 ? 0.6 : 0
        return {
            albedo: scale(painted, 1 - JOINS[color] * met * near(Math.abs(up), JOIN) ** 1.5)
        }
    }
}

export function drawStack(
    color: HouseColor,
    height: number,
    variant: number,
    projection: Projection,
    pixels: number,
    supersample?: number,
    layer?: LookLayer
): Raster {
    return drawCubes(color, height, variant, 0, projection, pixels, supersample, layer)
}

// The cube at `level` of a variant's stacks, alone, where it lies on the stack.
export function drawCube(
    color: HouseColor,
    variant: number,
    level: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    return drawCubes(color, level + 1, variant, level, projection, pixels, supersample, 'piece')
}

function drawCubes(
    color: HouseColor,
    height: number,
    variant: number,
    from: number,
    projection: Projection,
    pixels: number,
    supersample?: number,
    layer?: LookLayer
): Raster {
    const top = height * CUBE + 0.02
    const reach = CUBE * 0.75
    return renderSdf({
        field: stackField(color, height, variant, from),
        materials: [PAINTS[color]],
        texture: woodTexture(color, height, variant),
        projection,
        region: lookRegion(projection, LAMPLIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: LAMPLIGHT,
        supersample,
        layer
    })
}

// A point as a cube lying in that pose has it, from its own middle and along its own sides.
function insideCube({ x, y, z, yaw, tilt }: CubePose, p: Vec): Vec {
    const q = turnedPoint(p, yaw, x, y)
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)]
    const up = p.z - z
    return { x: q.x * cos + up * sin, y: q.y, z: up * cos - q.x * sin }
}

const cubeDistance = (cube: CubePose, p: Vec) =>
    roundBox(insideCube(cube, p), { x: CUBE / 2, y: CUBE / 2, z: CUBE / 2 }, CUBE_EDGE)

const TOUCH = { reach: 0.035, amount: 0.75 }

// Painted wood on cubes that lie anyhow, its paint darker where a cube touches another.
function lyingWood(color: HouseColor, cubes: readonly CubePose[]): Texture {
    const base = PAINTS[color].albedo
    return (_, p, n) => {
        const [own, ...others] = cubes
            .map((cube, index) => ({ cube, index, distance: cubeDistance(cube, p) }))
            .toSorted((a, b) => a.distance - b.distance)
        const q = insideCube(own.cube, p)
        const facing = turnedPoint(n, own.cube.yaw)
        const onTop = Math.abs(q.z) > CUBE * 0.465
        const across = onTop
            ? q.x + q.y * 0.15
            : q.z * 0.15 + (Math.abs(facing.x) > Math.abs(facing.y) ? q.y : q.x)
        const ring = grain(across * 6 + own.index * 3.1, (onTop ? q.y : q.z) * 60)
        const painted = mix(scale(base, 0.93 + 0.12 * ring), base, 0.35)
        const gap = Math.min(...others.map(({ distance }) => distance), TOUCH.reach)
        const touch = (1 - gap / TOUCH.reach) ** 1.5
        if (color === HouseColor.Black) {
            return { albedo: mix(painted, LIP.paint, LIP.amount * touch) }
        }
        return { albedo: scale(painted, 1 - JOINS[color] * TOUCH.amount * touch) }
    }
}

function drawLying(
    color: HouseColor,
    cubes: readonly CubePose[],
    { top, reach }: { top: number; reach: number },
    projection: Projection,
    pixels: number,
    supersample?: number,
    layer?: LookLayer
): Raster {
    return renderSdf({
        field: (p) => hit(Math.min(...cubes.map((cube) => cubeDistance(cube, p))), 0),
        materials: [PAINTS[color]],
        texture: lyingWood(color, cubes),
        projection,
        region: lookRegion(projection, LAMPLIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: LAMPLIGHT,
        supersample,
        layer
    })
}

// The first so many cubes of a pyramid, in the order they are put down.
export function drawPyramid(
    color: HouseColor,
    variant: number,
    count: PyramidCount,
    projection: Projection,
    pixels: number,
    supersample?: number,
    layer?: LookLayer
): Raster {
    const { right, left, top } = pyramidCubes(variant)
    const size = { top: (count === 3 ? 2 : 1) * CUBE + 0.02, reach: 0.38 }
    const cubes = [right, left, top].slice(0, count)
    return drawLying(color, cubes, size, projection, pixels, supersample, layer)
}

// A cube alone in the middle of its lot, flat on the ground or up on its edge.
export function drawLoneCube(
    color: HouseColor,
    yaw: number,
    tilt: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const cube = { x: 0, y: 0, z: restingHeight(tilt), yaw, tilt }
    const size = { top: 2 * cube.z + 0.02, reach: CUBE }
    return drawLying(color, [cube], size, projection, pixels, supersample, 'piece')
}
