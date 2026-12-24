import { cardDefinition, tableauDefinition } from '../components/cards.js'
import { Headline } from '../components/khyberKnives.js'
import { Region } from '../components/regions.js'
import type { HydratedPaxGameState } from './gameState.js'
import { rulerOf } from './influence.js'
import type { HydratedPaxPlayerState } from './playerState.js'

export type TaxBase = {
    players: { playerId: string; rupees: number }[]
    cards: { cardId: number; rupees: number }[]
}

function hasCardOf(player: HydratedPaxPlayerState, region: Region): boolean {
    return player.tableau.some(({ cardId }) => cardDefinition(cardId).region === region)
}

// Rule E11.3–4: players with a card of the region, for what they hold beyond their shelter, and
// market cards of the region.
export function taxBase(state: HydratedPaxGameState, playerId: string, region: Region): TaxBase {
    const players = state
        .playersAfter(playerId)
        .map((otherId) => state.getPlayerState(otherId))
        .filter(
            (player) =>
                player.playerId !== playerId &&
                hasCardOf(player, region) &&
                player.taxableRupees() > 0
        )
        .map((player) => ({ playerId: player.playerId, rupees: player.taxableRupees() }))
    const cards = state.market
        .flat()
        .flatMap((card) =>
            card !== null && card.rupees > 0 && tableauDefinition(card.cardId)?.region === region
                ? [{ cardId: card.cardId, rupees: card.rupees }]
                : []
        )
    return { players, cards }
}

// Rule E11.2: only the ruler of the card's region may tax there.
export function taxProblem(
    state: HydratedPaxGameState,
    playerId: string,
    cardId: number
): string | undefined {
    const { region } = cardDefinition(cardId)
    if (region === Region.Punjab && state.headline(Headline.FamineInIndia)) {
        return 'Nobody can tax in Punjab during the famine'
    }
    return rulerOf(state, region)?.playerId === playerId ? undefined : 'You do not rule that region'
}
