import { MODES } from '../components/modes.js'
import {
    BEDFELLOWS_REGIONS_NEEDED,
    CAPABILITY_CARDS,
    Capability,
    LEGENDARY_VICTORY_UNITS
} from '../components/khyberKnives.js'
import { HIGHEST_RANK, cardDefinition } from '../components/cards.js'
import { REGIONS } from '../components/regions.js'
import type { HydratedPaxGameState } from './gameState.js'
import { rulerOf } from './influence.js'
import { rankOf, type HydratedPaxPlayerState } from './playerState.js'

export function regionsShown(player: HydratedPaxPlayerState): number {
    return new Set(player.tableau.map(({ cardId }) => cardDefinition(cardId).region)).size
}

// Whether what wakes a capability holds now. Critical Intelligence wakes with a change of loyalty and
// Koh-i-Noor with a payment, so for them it never does.
export function isEarned(
    state: HydratedPaxGameState,
    player: HydratedPaxPlayerState,
    capability: Capability
): boolean {
    const { stars } = CAPABILITY_CARDS[capability]
    if (stars) return MODES.every((mode) => player.stars(mode) >= (stars[mode] ?? 0))
    switch (capability) {
        case Capability.Dungeon:
            return REGIONS.some((region) => rulerOf(state, region) === player)
        case Capability.LegendaryVictory:
            return (
                state.turnPlayerId() === player.playerId &&
                (state.turn.eliminated ?? 0) >= LEGENDARY_VICTORY_UNITS
            )
        case Capability.Trustworthy:
            return player.loyaltyCard !== undefined
        case Capability.StrangeBedfellows:
            return regionsShown(player) >= BEDFELLOWS_REGIONS_NEEDED
        default:
            return false
    }
}

// Rule J7.2: the tableau cards that a capability can still give a star.
export function augmentable(player: HydratedPaxPlayerState): number[] {
    return player.tableau.filter((card) => rankOf(card) < HIGHEST_RANK).map(({ cardId }) => cardId)
}
