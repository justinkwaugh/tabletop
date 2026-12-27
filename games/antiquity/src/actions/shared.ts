import { PlayerAction, assert } from '@tabletop/common'
import type { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import type { HydratedAntiquityPlayerState } from '../model/playerState.js'

export { PlayerAction }

export function assertNoProblem(problem: string | undefined): asserts problem is undefined {
    assert(problem === undefined, problem)
}

export function actingPlayer(
    state: HydratedAntiquityGameState,
    playerId: string,
    ...during: readonly MachineState[]
): HydratedAntiquityPlayerState {
    assert(during.includes(state.machineState), 'That is not possible now')
    assert(state.activePlayerIds.includes(playerId), 'It is not your turn')
    return state.getPlayerState(playerId)
}
