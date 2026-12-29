import { shuffle, type ExplorationPopulation, type GameExploration } from '@tabletop/common'
import { isFaceDown } from '../model/board.js'
import { deckCards } from '../model/cards.js'
import type { ZarcanaProjectedState } from '../model/gameState.js'
import { extraCardsFromConfig } from './config.js'

// A hypothetical game knows the board's face-up cards, the discard pile and the hands and
// face-down cards it was shown; every other card is dealt at random into the hidden hands, the
// hidden face-down cards and the draw pile, the rest set aside. Hidden bids count as holding
// back.
export class ZarcanaGameExploration implements GameExploration<ZarcanaProjectedState> {
    createFromCanonicalState(state: ZarcanaProjectedState): ZarcanaProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        game,
        state,
        random
    }: ExplorationPopulation<ZarcanaProjectedState>): ZarcanaProjectedState {
        const result = structuredClone(state)
        const seen = new Set<number>([
            ...result.board.territories.flatMap((territory) =>
                territory.layers.flatMap((layer) => (isFaceDown(layer) ? [] : [layer]))
            ),
            ...result.discard,
            ...result.hiddenCards.flatMap((card) =>
                card.cardId === undefined ? [] : [card.cardId]
            ),
            ...result.factions.flatMap((faction) => faction.hand ?? [])
        ])
        const unseen = deckCards(extraCardsFromConfig(game.config)).filter(
            (cardId) => !seen.has(cardId)
        )
        shuffle(unseen, random)
        for (const faction of result.factions) {
            if (faction.hand === undefined) faction.hand = unseen.splice(0, faction.handCount)
        }
        for (const card of result.hiddenCards) {
            if (card.cardId === undefined) card.cardId = unseen.splice(0, 1)[0]
        }
        const items = unseen.splice(0, result.deck.remaining)
        result.deck = { items, remaining: items.length }
        return result
    }
}
