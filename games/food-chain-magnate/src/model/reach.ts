import type { Point } from '@tabletop/common'
import { employeeDefinition } from '../components/employees.js'
import type { CellKey } from '../components/map.js'
import type { Board } from './board.js'
import type { HydratedFoodChainGameState, Restaurant } from './gameState.js'
import type { Employee } from './playerState.js'

// A chain whose local or regional manager is at work runs drive-ins: every corner of each of
// its restaurants is an entrance for the turn.
export function hasDriveIn(state: HydratedFoodChainGameState, playerId: string): boolean {
    return hasDriveInAmong(state.getPlayerState(playerId).workers())
}

export function hasDriveInAmong(workers: readonly Employee[]): boolean {
    return workers.some((employee) => employeeDefinition(employee.type).restaurants !== undefined)
}

export function restaurantEntrances(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    openOnly: boolean
): Point[] {
    const driveIn = hasDriveIn(state, playerId)
    return state
        .restaurantsOf(playerId)
        .filter((restaurant: Restaurant) => restaurant.open || !openOnly)
        .flatMap((restaurant) => board.entrances(restaurant, driveIn))
}

// Where the range of a chain's staff is counted from: a coffee shop serves as well as a
// restaurant, and has an entrance on every side.
export function entrancesOf(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    openOnly: boolean
): Point[] {
    return [
        ...restaurantEntrances(state, board, playerId, openOnly),
        ...state.coffeeShopsOf(playerId).map((shop) => shop.cell)
    ]
}

export function playerRoads(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    openOnly: boolean
): Map<CellKey, number> {
    return board.roadDistances(entrancesOf(state, board, playerId, openOnly))
}
