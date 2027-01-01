import { assertExists } from '@tabletop/common'
import type { CardContribution } from './trick.js'

// How Cards compare at one moment of a Round. A title builds it anew from its Ranking Context
// whenever that changes, even between two Tricks or two Contributions.
export type Ranking = {
    // The Effective Suit; a Card outside every suit, such as an Excuse or a Jester, has none.
    suitOf(cardId: string): string | undefined
    // Whether a Card takes the Trick from the one winning it so far.
    beats(challenger: string, best: string): boolean
}

// The usual comparison: the stronger Card of one suit, and any Trump over any other suit. Of two
// equally strong Cards the first stays ahead. A Card outside every suit loses to any Card of a suit.
export function rankingBy({
    suitOf,
    strength,
    trump
}: {
    readonly suitOf: (cardId: string) => string | undefined
    readonly strength: (cardId: string) => number
    readonly trump?: string
}): Ranking {
    return {
        suitOf,
        beats: (challenger, best) => {
            const suit = suitOf(challenger)
            const bestSuit = suitOf(best)
            if (suit === bestSuit) {
                return strength(challenger) > strength(best)
            }
            return suit !== undefined && (bestSuit === undefined || suit === trump)
        }
    }
}

export function winningContribution<Added extends CardContribution>(
    plays: readonly Added[],
    { beats }: Pick<Ranking, 'beats'>
): Added {
    const [led, ...rest] = plays
    assertExists(led, 'An empty trick has no winner')
    return rest.reduce((best, play) => (beats(play.cardId, best.cardId) ? play : best), led)
}

// The suit to follow: that of the first Card that has one.
export function ledSuit(
    plays: readonly CardContribution[],
    { suitOf }: Pick<Ranking, 'suitOf'>
): string | undefined {
    return plays.map(({ cardId }) => suitOf(cardId)).find((suit) => suit !== undefined)
}
