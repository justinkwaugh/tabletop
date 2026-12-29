import { PlayerAction, assert } from '@tabletop/common'
import type { MachineState } from '../definition/states.js'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import type { HydratedHorselessPlayerState } from '../model/playerState.js'

export { PlayerAction }

export function assertNoProblem(problem: string | undefined): asserts problem is undefined {
    assert(problem === undefined, problem)
}

export function actingPlayer(
    state: HydratedHorselessGameState,
    playerId: string,
    during: MachineState
): HydratedHorselessPlayerState {
    assert(state.machineState === during, 'That is not possible now')
    assert(state.activePlayerIds.includes(playerId), 'It is not your turn')
    return state.getPlayerState(playerId)
}
