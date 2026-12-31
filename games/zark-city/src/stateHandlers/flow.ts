import { MachineState } from '../definition/states.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'

export function turnHolder(state: HydratedZarkCityGameState): string {
    return state.turnFaction().playerId
}

// A turn starts with a card drawn, while there is one to draw.
export function beginTurn(state: HydratedZarkCityGameState, playerId: string): MachineState {
    state.turnManager.startTurn(playerId, state.actionCount)
    state.activePlayerIds = [playerId]
    return state.drawableCount() > 0 ? MachineState.Drawing : MachineState.ChoosingOption
}

// After the turn's option: down to six cards, then a power block wins, the mover's first.
export function afterOption(state: HydratedZarkCityGameState): MachineState {
    const { id: factionId, playerId } = state.turnFaction()
    if (state.excess(factionId) > 0) return MachineState.Discarding
    state.turnManager.endTurn(state.actionCount)
    const winner = state.findWinner(factionId)
    if (winner !== undefined) {
        state.finish(winner)
        return MachineState.EndOfGame
    }
    return beginTurn(state, state.nextPlayerId(playerId))
}
