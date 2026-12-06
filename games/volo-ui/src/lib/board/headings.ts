// Which way each pebble points, as a direction index clockwise from north.
import type { AxialCoordinates, GameAction } from '@tabletop/common'
import { isFly } from '@tabletop/volo'

// Each bird faces the way it last flew; one that has not flown yet faces a way of its own,
// picked from the point it was added on.
export function lastHeadings(actions: readonly GameAction[]): Map<number, number> {
    const headings = new Map<number, number>()
    for (const action of actions) {
        if (!isFly(action)) continue
        for (const id of action.metadata?.birdIds ?? []) headings.set(id, action.direction)
    }
    return headings
}

export function restingHeading({ q, r }: AxialCoordinates): number {
    return (((q * 7 + r * 13) % 6) + 6) % 6
}
