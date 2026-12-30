import { shuffle, type ExplorationPopulation, type GameExploration } from '@tabletop/common'
import { ALL_CARDS, isNumberCard } from '../model/cards.js'
import type { ZarkCityProjectedState } from '../model/gameState.js'
import { MachineState } from './states.js'

// A hypothetical game knows the board, the discard pile, the starting cards still to be
// laid and the hands it was shown; every other card is dealt at random into the hidden hands and the
// draw pile. Hidden bids are made at random. While the bids are open every hand holds a number
// card, as the deal makes sure (initializer), so each hidden hand is dealt one first: a colour
// that has bid has one to have bid, and one yet to bid has one to bid.
export class ZarkCityGameExploration implements GameExploration<ZarkCityProjectedState> {
    createFromCanonicalState(state: ZarkCityProjectedState): ZarkCityProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        state,
        random
    }: ExplorationPopulation<ZarkCityProjectedState>): ZarkCityProjectedState {
        const result = structuredClone(state)
        const onBoard = new Set(result.board.territories.map((territory) => territory.cardId))
        const seen = new Set<number>([
            ...onBoard,
            ...result.discard,
            ...result.factions.flatMap((faction) => faction.hand ?? faction.starter ?? [])
        ])
        const unseen = ALL_CARDS.filter((cardId) => !seen.has(cardId))
        shuffle(unseen, random)
        for (const faction of result.factions) {
            if (faction.hand !== undefined) continue
            const known = faction.starter === undefined ? [] : [faction.starter]
            const bidding = result.machineState === MachineState.Bidding
            const number = bidding ? unseen.findIndex(isNumberCard) : -1
            const bidCard = number < 0 ? [] : unseen.splice(number, 1)
            const rest = faction.handCount - known.length - bidCard.length
            faction.hand = [...known, ...bidCard, ...unseen.splice(0, rest)]
            if (faction.hasBid && faction.bid === undefined) {
                faction.bid = faction.hand.find(isNumberCard)
            }
        }
        result.deck = { items: unseen, remaining: unseen.length }
        return result
    }
}
