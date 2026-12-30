import type { Dimension, HydratedHorselessGameState } from '@tabletop/horseless-carriage'

export type Spot = { x: number; y: number }

// Where the seven cards lie on the picture of a track.
export const PLATE = { width: 1250, height: 310 }
// The pointer of the minimum stands out over the plate.
export const POINTER_ROOM = 14
export const CARD = { first: 125, step: 166.6, width: 151, top: 22, height: 214 }
// The room of one marker, so that a press beside a piece never moves its neighbor.
export const SPOT = { width: 49, height: 48 }

export function levelMiddle(level: number): number {
    return CARD.first + level * CARD.step
}

function spotsAt(level: number, count: number): Spot[] {
    const perRow = count === 4 ? 2 : 3
    const rows = Math.ceil(count / perRow)
    return Array.from({ length: count }, (_unused, index) => {
        const row = Math.floor(index / perRow)
        const inRow = Math.min(perRow, count - row * perRow)
        return {
            x: levelMiddle(level) + ((index % perRow) - (inRow - 1) / 2) * SPOT.width,
            y: rows === 1 ? 194 : 160 + row * SPOT.height
        }
    })
}

/** A free place on a card for a marker to come, over those that lie there. */
export function arrivalSpot(
    state: HydratedHorselessGameState,
    dimension: Dimension,
    level: number
): Spot {
    const count = state.players.filter((player) => player.level(dimension) === level).length
    const top = Math.min(...spotsAt(level, count).map(({ y }) => y))
    return { x: levelMiddle(level), y: count === 0 ? 194 : top - SPOT.height }
}

/** Where every player's marker lies on a track, those at one level beside each other. */
export function markerSpots(
    state: HydratedHorselessGameState,
    dimension: Dimension
): Map<string, Spot> {
    const byLevel = Map.groupBy(state.inEngineeringOrder(), (player) => player.level(dimension))
    return new Map(
        [...byLevel].flatMap(([level, players]) => {
            const spots = spotsAt(level, players.length)
            return players.map(({ playerId }, index): [string, Spot] => [playerId, spots[index]])
        })
    )
}

export function minimumSpot(state: HydratedHorselessGameState, dimension: Dimension): Spot {
    return { x: levelMiddle(state.minimums[dimension]), y: 12 }
}
