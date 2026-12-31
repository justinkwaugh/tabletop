import type { HydratedZarcanaGameState } from '../model/gameState.js'

// Whether it is the player's turn.
export function isTurnPlayer(state: HydratedZarcanaGameState, playerId: string): boolean {
    return state.turnManager.currentTurn()?.playerId === playerId
}
