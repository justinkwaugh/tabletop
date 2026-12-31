import type { HydratedZarkCityGameState } from '../model/gameState.js'

// Whether it is the player's turn.
export function isTurnPlayer(state: HydratedZarkCityGameState, playerId: string): boolean {
    return state.turnManager.currentTurn()?.playerId === playerId
}
