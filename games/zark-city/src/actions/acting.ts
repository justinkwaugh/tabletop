import type { HydratedZarkCityGameState } from '../model/gameState.js'

// The colour taking the turn, when the player controls it.
export function isTurnFaction(
    state: HydratedZarkCityGameState,
    playerId: string,
    factionId: number
): boolean {
    if (state.turnFactionId !== factionId) return false
    return state.faction(factionId).playerId === playerId
}
