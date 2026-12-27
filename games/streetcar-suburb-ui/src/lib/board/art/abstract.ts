// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The abstract set: moulded plastic discs for the houses, the takeable ones with the designer's
// house mark engraved and painted into their tops, and painted wooden cubes for the buildings,
// stacked by hand. Each piece is drawn apart from its shadow, so the board can lift a piece off the
// shadow it leaves on the board; each cube of a stack is drawn alone too, to drop onto the stack.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { CUBE } from '../looks.js'
import {
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    random,
    scale,
    type Raster,
    type Rgb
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

// Each cube of a stack sits a little askew on the one below, as a hand stacks them. Each stack is
// drawn in several variants, the board choosing one by the building's id, so no two neighbours need
// lean alike; a variant's lower cubes lie as they do in its shorter stacks, so a cube dropped onto
// a shorter stack makes the taller.
const STACK_TURN = (24 * Math.PI) / 180
const TWIST = { least: 0.09, more: 0.07 }

function cubePlace(color: HouseColor, variant: number, level: number) {
    const seed = HOUSE_COLORS_ORDER.indexOf(color) * 100 + variant * 10
    const base = (random(seed, 9, 9) - 0.5) * 0.5
    // Turned one way and then the other, never quite square on the cube below, so each cube shows
    // its corners past its neighbours'.
    const way = (random(seed, 8, 8) < 0.5 ? 1 : -1) * (level % 2 === 0 ? 1 : -1)
    return {
        angle: STACK_TURN + base + way * (TWIST.least + random(seed, level, 1) * TWIST.more),
        x: level === 0 ? 0 : (random(seed, level, 2) - 0.5) * 0.04,
        y: level === 0 ? 0 : (random(seed, level, 3) - 0.5) * 0.04
    }
}
const HOUSE_COLORS_ORDER = [HouseColor.Blue, HouseColor.Yellow, HouseColor.Black, HouseColor.White]

const grain = fractal2(noise2(61), 4)

// How each colour's paint takes the light at a cube's edges, worn a little paler there, and how
// dark it goes where one cube meets the next: the pale paint has only the joins to tell its cubes
// apart, the dark ones their edges.
const EDGES: Record<HouseColor, { worn: Rgb; edge: number; join: number }> = {
    [HouseColor.Blue]: { worn: linear('#6f9fe0'), edge: 0.45, join: 0.35 },
    [HouseColor.Yellow]: { worn: linear('#f6d45c'), edge: 0.2, join: 0.15 },
    [HouseColor.Black]: { worn: linear('#80848e'), edge: 0.5, join: 0 },
    [HouseColor.White]: { worn: linear('#ffffff'), edge: 0, join: 0.6 }
}
const RIM = 0.03
const JOIN = 0.055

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
        const { worn, edge, join } = EDGES[color]
        const up = p.z - (level + 0.5) * CUBE
        const near = (reach: number, width: number) => clamp((reach - (CUBE / 2 - width)) / width)
        const [side, other] = [Math.abs(q.x), Math.abs(q.y)]
        // The edges round its top, and more faintly the upright ones; never those at its foot.
        const top = Math.min(near(Math.max(side, other), RIM), near(up, RIM))
        const upright = near(Math.min(side, other), RIM) * 0.6
        const lit = mix(painted, worn, edge * Math.max(top, upright))
        const met = up > 0 ? (level < height - 1 ? 1 : 0) : level > 0 ? 0.6 : 0
        const seam = met * near(Math.abs(up), JOIN) ** 1.5
        return { albedo: scale(lit, 1 - join * seam * (1 - edge * top)) }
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
