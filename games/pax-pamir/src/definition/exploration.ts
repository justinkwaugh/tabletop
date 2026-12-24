import {
    assertExists,
    shuffle,
    type ExplorationPopulation,
    type GameExploration
} from '@tabletop/common'
import { CARDS, isTopple } from '../components/cards.js'
import { imagineDeck } from '../components/deck.js'
import { LOYALTY_CARDS, deckSize, loyaltyCard } from '../components/setup.js'
import type { PaxProjectedState } from '../model/gameState.js'
import { MachineState } from './states.js'

function cardsSeen(state: PaxProjectedState): Set<number> {
    return new Set([
        ...state.discards,
        ...state.market.flat().flatMap((card) => (card ? [card.cardId] : [])),
        ...state.players.flatMap((player) => [
            ...player.hand,
            ...player.prizes,
            ...player.tableau.map(({ cardId }) => cardId)
        ]),
        ...(state.topple === undefined ? [] : [state.topple])
    ])
}

// A hypothetical game deals the cards nobody has seen into the rest of the deck afresh, with the
// Topples still to come in their stacks, and gives the players yet to declare some loyalty.
export class PaxGameExploration implements GameExploration<PaxProjectedState> {
    createFromCanonicalState(state: PaxProjectedState): PaxProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        state,
        random
    }: ExplorationPopulation<PaxProjectedState>): PaxProjectedState {
        const result = structuredClone(state)
        const seen = cardsSeen(result)
        const unseen = CARDS.map((card) => card.id).filter((cardId) => !seen.has(cardId))
        result.deck.items = imagineDeck(
            unseen,
            deckSize(result.players.length),
            [...seen].filter(isTopple).length,
            result.deck.remaining,
            random
        )
        if (result.machineState === MachineState.ChoosingLoyalty) {
            const known = result.players.map((player) => player.dealt)
            const undealt = LOYALTY_CARDS.map((card) => card.id).filter((id) => !known.includes(id))
            shuffle(undealt, random)
            for (const player of result.players) {
                player.dealt ??= undealt.pop()
                if (result.activePlayerIds.includes(player.playerId)) continue
                assertExists(player.dealt, 'There is a Loyalty card for every player')
                const [side] = loyaltyCard(player.dealt).sides
                player.chosenEmpire ??= side.empire
            }
        }
        return result
    }
}
