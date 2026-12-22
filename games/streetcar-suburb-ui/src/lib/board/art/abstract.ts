// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The abstract set: moulded plastic discs for the houses, the takeable ones with the designer's
// house mark cut into their tops, and painted wooden cubes for the buildings, stacked by hand.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { fractal2, linear, mix, noise2, random, scale, type Raster, type Rgb } from './noise.js'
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
    type Material,
    type Projection,
    type Texture
} from './sdf.js'

// As shapes.ts: a disc's radius, and a cube's side, in space widths.
export const DISC_RADIUS = 0.31
export const DISC_HEIGHT = 0.13
const DISC_EDGE = 0.032
export const CUBE = 0.29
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

// The paint in the cut mark: pale on the dark discs, dark on the pale ones.
const INKS: Record<HouseColor, Material> = {
    [HouseColor.Blue]: plastic('#e8eef8', { specular: 0.1, sheen: 0.02 }),
    [HouseColor.Yellow]: plastic('#3b3220', { specular: 0.1, sheen: 0.02 }),
    [HouseColor.Black]: plastic('#d8d5ce', { specular: 0.1, sheen: 0.02 }),
    [HouseColor.White]: plastic('#4a4842', { specular: 0.1, sheen: 0.02 })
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
const MARK_SIZE = 0.16
const GROOVE = 0.013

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
    supersample?: number
): Raster {
    return renderSdf({
        field: discField(marked),
        materials: [PLASTICS[color], INKS[color]],
        projection,
        region: lookRegion(projection, LAMPLIGHT, DISC_RADIUS, DISC_HEIGHT),
        pixels,
        top: DISC_HEIGHT,
        reach: DISC_RADIUS,
        lighting: LAMPLIGHT,
        supersample
    })
}

// Each cube of a stack sits a little askew on the one below, as a hand stacks them; the same
// stack always leans the same way.
const STACK_TURN = (24 * Math.PI) / 180

function cubePlace(color: HouseColor, height: number, level: number) {
    const seed = HOUSE_COLORS_ORDER.indexOf(color) * 10 + height
    return {
        angle: STACK_TURN + (random(seed, level, 1) - 0.5) * 0.2,
        x: level === 0 ? 0 : (random(seed, level, 2) - 0.5) * 0.03,
        y: level === 0 ? 0 : (random(seed, level, 3) - 0.5) * 0.03
    }
}
const HOUSE_COLORS_ORDER = [HouseColor.Blue, HouseColor.Yellow, HouseColor.Black, HouseColor.White]

const grain = fractal2(noise2(61), 4)

function stackField(color: HouseColor, height: number): Field {
    const places = Array.from({ length: height }, (_, level) => cubePlace(color, height, level))
    return (p) => {
        let best = hit(Infinity, 0)
        for (let level = 0; level < height; level++) {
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
function woodTexture(color: HouseColor, height: number): Texture {
    const places = Array.from({ length: height }, (_, level) => cubePlace(color, height, level))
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
        return { albedo: mix(albedo, base, 0.35) }
    }
}

export function drawStack(
    color: HouseColor,
    height: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const top = height * CUBE + 0.02
    const reach = CUBE * 0.75
    return renderSdf({
        field: stackField(color, height),
        materials: [PAINTS[color]],
        texture: woodTexture(color, height),
        projection,
        region: lookRegion(projection, LAMPLIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: LAMPLIGHT,
        supersample
    })
}
