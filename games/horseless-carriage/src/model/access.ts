import { Dimension } from '../components/dimensions.js'
import { STATIONS, StationKind, type StationType } from '../components/stations.js'
import type { HydratedHorselessGameState } from './gameState.js'

/**
 * How far up a track a player may build: their own research, or as far as others have come. The
 * first in engineering order needs one other player, the second needs two, and so on.
 */
export function accessibleLevel(
    state: HydratedHorselessGameState,
    playerId: string,
    dimension: Dimension
): number {
    const others = state.players
        .filter((player) => player.playerId !== playerId)
        .map((player) => player.level(dimension))
        .toSorted((a, b) => b - a)
    const shared = others[state.engineeringOrder.indexOf(playerId)] ?? 0
    return Math.max(state.getPlayerState(playerId).level(dimension), shared)
}

export function indicatorLimit(
    state: HydratedHorselessGameState,
    playerId: string,
    type: StationType,
    dimension: Dimension
): number {
    const station = STATIONS[type]
    if (station.kind !== StationKind.Technology) return 0
    const access = accessibleLevel(state, playerId, dimension)
    return station.slots.filter((slot) => slot.dimension === dimension && slot.level <= access)
        .length
}

export function hasAccess(
    state: HydratedHorselessGameState,
    playerId: string,
    type: StationType
): boolean {
    const station = STATIONS[type]
    return (
        station.kind !== StationKind.Technology ||
        station.slots.some(
            ({ dimension, level }) => level <= accessibleLevel(state, playerId, dimension)
        )
    )
}
