import {
    flatHexCoordsToCenterPoint,
    sameCoordinates,
    type AxialCoordinates
} from '@tabletop/common'
import { DIRECTIONS, flightTargets, pointKey, type Flight } from '@tabletop/volo'

const UNIT = { xRadius: 1, yRadius: 1 }

// The bird of a flying line that leads the way: the one furthest along the direction of flight.
// The lines of the sky never cross a direction at right angles, so one bird always leads, and
// where it lands is a point no other flight of the same line reaches.
export function leadingIndex(flight: Flight): number {
    const direction = flatHexCoordsToCenterPoint(DIRECTIONS[flight.direction], UNIT)
    const along = (coords: AxialCoordinates) => {
        const point = flatHexCoordsToCenterPoint(coords, UNIT)
        return point.x * direction.x + point.y * direction.y
    }
    return along(flight.line[0]) >= along(flight.line[flight.line.length - 1])
        ? 0
        : flight.line.length - 1
}

// Where a flight is marked for the player to tap: the leading bird's landing point.
export function flightMark(flight: Flight): AxialCoordinates {
    return flightTargets(flight)[leadingIndex(flight)]
}

export function sameLine(a: readonly AxialCoordinates[], b: readonly AxialCoordinates[]): boolean {
    if (a.length !== b.length) return false
    const keys = new Set(a.map(pointKey))
    return b.every((coords) => keys.has(pointKey(coords)))
}

export function lineEnds(line: readonly AxialCoordinates[]): AxialCoordinates[] {
    const first = line[0]
    const last = line[line.length - 1]
    return line.length === 1 || sameCoordinates(first, last) ? [first] : [first, last]
}

// The points from one end of a straight line of points to the other, both included.
export function pointsBetween(
    start: AxialCoordinates,
    end: AxialCoordinates
): AxialCoordinates[] | undefined {
    const dq = end.q - start.q
    const dr = end.r - start.r
    const steps = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr))
    if (steps === 0) return [start]
    const step = { q: dq / steps, r: dr / steps }
    const straight = DIRECTIONS.some(
        (direction) => direction.q === step.q && direction.r === step.r
    )
    if (!straight) return undefined
    return Array.from({ length: steps + 1 }, (_, index) => ({
        q: start.q + step.q * index,
        r: start.r + step.r * index
    }))
}
