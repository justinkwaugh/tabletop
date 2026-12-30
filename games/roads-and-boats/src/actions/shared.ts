import { PlayerAction, assert } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { HeldUpError, blockers, producersOn } from '../model/conflicts.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { mustAnnounce } from '../model/managers.js'
import { acceptOrder, isPaused } from '../model/order.js'
import type { Phase } from '../model/phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from '../model/playerState.js'
import type { TileId } from '../model/tiles.js'

export { PlayerAction }

export function assertNoProblem(problem: string | undefined): asserts problem is undefined {
    assert(problem === undefined, problem)
}

export function actingPlayer(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    ...during: readonly MachineState[]
): HydratedRoadsAndBoatsPlayerState {
    assert(during.includes(state.machineState), 'That is not possible now')
    assert(state.isActivePlayer(playerId), 'It is not your turn')
    return state.getPlayerState(playerId)
}

// Whoever acts in a phase has accepted the order of play for it.
export function actInTurn(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string
): HydratedRoadsAndBoatsPlayerState {
    const player = actingPlayer(state, playerId, MachineState.Working)
    assert(!isPaused(state, playerId), 'The order of play is about to be set')
    acceptOrder(state, player)
    player.begun = true
    return player
}

export function actInPhase(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    ...phases: readonly Phase[]
): HydratedRoadsAndBoatsPlayerState {
    const { phase } = actingPlayer(state, playerId, MachineState.Working)
    assert(phases.includes(phase), 'That belongs to another phase')
    return actInTurn(state, playerId)
}

export function assertUncontested(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    tiles: readonly TileId[]
) {
    if (tiles.length === 0) return
    const ahead = blockers(state, playerId, tiles)
    if (ahead.length === 0) return
    throw new HeldUpError(ahead, 'Somebody who could play before you can still get there')
}

export function assertMayProduce(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    tiles: readonly TileId[]
) {
    assert(!mustAnnounce(state, playerId, tiles), 'Say first whether your manager works there')
    assertUncontested(state, playerId, tiles)
}

export function assertNobodyProduces(
    state: HydratedRoadsAndBoatsGameState,
    playerId: string,
    tiles: readonly TileId[]
) {
    const producers = producersOn(state, playerId, tiles)
    if (producers.length === 0) return
    throw new HeldUpError(producers, 'Somebody there is still producing')
}
