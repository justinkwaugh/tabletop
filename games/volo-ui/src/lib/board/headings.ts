// Which way each pebble points, as a direction index clockwise from north.
import type { AxialCoordinates } from '@tabletop/common'

// A bird faces the way it last flew, which the board records; one that has not flown yet faces a
// way of its own, picked from the point it was added on.
export function restingHeading({ q, r }: AxialCoordinates): number {
    return (((q * 7 + r * 13) % 6) + 6) % 6
}
