import { assert, type ExplorationPopulation, type GameExploration } from '@tabletop/common'
import { CARD_KINDS, cardCount, noCards, type CardCounts } from '../model/cards.js'
import { HydratedDrawDeck } from '../model/drawDeck.js'
import { HydratedPrairieGameState, type PrairieProjectedState } from '../model/gameState.js'
import { drawDeckCounts, personalHand } from '../model/setup.js'

// The cards left in the Draw deck, by kind, from what is public: every card not dealt, less
// those drawn, which are the used cards not played from a hand.
export function remainingDeckCounts(state: PrairieProjectedState): CardCounts {
    const playerCount = state.players.length
    const dealt = personalHand(playerCount)
    const undealt = drawDeckCounts(playerCount)
    const counts = noCards()
    for (const kind of CARD_KINDS) {
        const played = state.players.reduce(
            (sum, player) => sum + dealt[kind] - player.hand[kind],
            0
        )
        counts[kind] = undealt[kind] - (state.used[kind] - played)
        assert(counts[kind] >= 0, 'More cards were drawn than the Draw deck held')
    }
    return counts
}

// An exploration fills the hidden Draw deck with the cards it must still hold, in a fresh
// order, so the branch cannot foresee the real game's draws.
export class PrairieGameExploration implements GameExploration<PrairieProjectedState> {
    createFromCanonicalState(state: PrairieProjectedState): PrairieProjectedState {
        const hydrated = new HydratedPrairieGameState(state)
        hydrated.drawDeck.shuffle(hydrated.getProtectedPrng().random)
        return hydrated.dehydrate()
    }

    createFromProjectedState({
        state,
        random
    }: ExplorationPopulation<PrairieProjectedState>): PrairieProjectedState {
        const counts = remainingDeckCounts(state)
        assert(
            cardCount(counts) === state.drawDeck.remaining,
            'The Draw deck count does not match the cards left'
        )
        const drawDeck = HydratedDrawDeck.fromCounts(counts)
        drawDeck.shuffle(random)
        return { ...structuredClone(state), drawDeck: drawDeck.dehydrate() }
    }
}
