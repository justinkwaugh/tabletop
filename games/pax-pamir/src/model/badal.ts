import { assert } from '@tabletop/common'
import { HIGHEST_RANK } from '../components/cards.js'
import type { HydratedPaxGameState } from './gameState.js'
import type { HydratedPaxPlayerState } from './playerState.js'

export const BADAL_TOKENS = 10

// Badal tokens nobody holds.
export function badalLeft(state: HydratedPaxGameState): number {
    return BADAL_TOKENS - state.players.reduce((sum, player) => sum + (player.badal ?? 0), 0)
}

// The players a victim may take a token from once the bank has none.
export function badalHolders(
    state: HydratedPaxGameState,
    victimId: string
): HydratedPaxPlayerState[] {
    return state
        .playersAfter(victimId)
        .map((playerId) => state.getPlayerState(playerId))
        .filter((player) => player.playerId !== victimId && (player.badal ?? 0) > 0)
}

// How many tokens a player can spend on one action of a card.
export function badalUsable(state: HydratedPaxGameState, playerId: string, cardId: number): number {
    const held = state.getPlayerState(playerId).badal ?? 0
    return Math.min(held, HIGHEST_RANK - state.rankOf(cardId))
}

// Rule I2.3: a card acts with one star more for each token, which goes back to the bank.
export function actingRank(state: HydratedPaxGameState, cardId: number, badal = 0): number {
    return state.rankOf(cardId) + badal
}

export function spendBadal(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number,
    badal = 0
): number {
    if (badal > 0) {
        assert(
            badal <= badalUsable(state, playerId, cardId),
            'You cannot spend that many Badal tokens on that card'
        )
        const player = state.getPlayerState(playerId)
        player.badal = (player.badal ?? 0) - badal
    }
    return actingRank(state, cardId, badal)
}
