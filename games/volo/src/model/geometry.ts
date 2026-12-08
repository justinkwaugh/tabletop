import {
    addAxial,
    ClockwiseFlatHexDirections,
    coordinatesToNumber,
    distanceAxial,
    FlatNeighborOffsets,
    HexOrientation,
    hexSpiralPattern,
    sameCoordinates,
    scaleAxial,
    type AxialCoordinates
} from '@tabletop/common'

// The sky: a hexagon of seven points a side (radius 6) without its six corners and its centre,
// 120 points. Points are line crossings; each has up to six neighbours along the lines.
export const SKY_RADIUS = 6

// Clockwise from north: N, NE, SE, S, SW, NW.
export const DIRECTIONS: readonly AxialCoordinates[] = ClockwiseFlatHexDirections.map(
    (direction) => FlatNeighborOffsets[direction]
)

export const CENTRE: AxialCoordinates = { q: 0, r: 0 }

export const CORNERS: readonly AxialCoordinates[] = DIRECTIONS.map((direction) =>
    scaleAxial(direction, SKY_RADIUS)
)

function isCorner(coords: AxialCoordinates): boolean {
    return CORNERS.some((corner) => sameCoordinates(corner, coords))
}

// Only whole coordinates name a point; a fraction or a far-off value is no point at all.
export function isPoint(coords: AxialCoordinates): boolean {
    return (
        Number.isInteger(coords.q) &&
        Number.isInteger(coords.r) &&
        distanceAxial(coords, CENTRE) <= SKY_RADIUS &&
        !sameCoordinates(coords, CENTRE) &&
        !isCorner(coords)
    )
}

export const POINTS: readonly AxialCoordinates[] = Array.from(
    hexSpiralPattern({ radius: SKY_RADIUS, orientation: HexOrientation.Flat })()
).filter(isPoint)

export const POINT_COUNT = POINTS.length

const INDEX_BY_KEY = new Map(POINTS.map((coords, index) => [coordinatesToNumber(coords), index]))

// A point's number, as the UI keys points and stages its choices.
export function pointKey(coords: AxialCoordinates): number {
    return coordinatesToNumber(coords)
}

// A point's place in POINTS, or undefined off the sky.
export function pointIndex(coords: AxialCoordinates): number | undefined {
    return isPoint(coords) ? INDEX_BY_KEY.get(coordinatesToNumber(coords)) : undefined
}

// For each point and direction, the index of the next point that way, or -1 at the edge, a
// corner or the centre hole.
export const STEP: readonly (readonly number[])[] = POINTS.map((coords) =>
    DIRECTIONS.map((direction) => pointIndex(addAxial(coords, direction)) ?? -1)
)

export const NEIGHBOURS: readonly (readonly number[])[] = STEP.map((steps) =>
    steps.filter((next) => next >= 0)
)

// The three line directions a line of birds can lie along: N, NE and SE (with their opposites).
export const AXES = [0, 1, 2] as const

export function opposite(direction: number): number {
    return (direction + 3) % 6
}
