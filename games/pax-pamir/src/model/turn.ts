import { ACTIONS_PER_TURN } from '../components/setup.js'
import type { HydratedPaxGameState } from './gameState.js'
import { buyProblem, discardProblem } from './limits.js'
import { marketSlots } from './market.js'
import { availablePowers } from './powers.js'
import { availableSpecials } from './specials.js'

// Rule E1.1: two actions are due, free ones included, unless the player has none left to take.
export function mustAct(state: HydratedPaxGameState, playerId: string): boolean {
    if (state.turn.taken >= ACTIONS_PER_TURN) return false
    const discards =
        !discardProblem(state, playerId) && state.getPlayerState(playerId).hand.length > 0
    return (
        discards ||
        marketSlots(state.market).some(({ card }) => !buyProblem(state, playerId, card.cardId)) ||
        availableSpecials(state, playerId).length > 0 ||
        availablePowers(state, playerId).length > 0
    )
}
