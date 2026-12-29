import type { HydratedZarcanaGameState } from '../model/gameState.js'

// The colour taking the turn, when the player controls it.
export function isTurnFaction(
    state: HydratedZarcanaGameState,
    playerId: string,
    factionId: number
): boolean {
    if (state.turnFactionId !== factionId) return false
    return state.faction(factionId).playerId === playerId
}
