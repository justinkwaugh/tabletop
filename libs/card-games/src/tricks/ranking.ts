import { assertExists } from '@tabletop/common'
import type { CardPlay } from './trick.js'

// How Cards compare at one moment of a Round. A title builds it anew from its Ranking Context
// whenever that changes, even between two Tricks or two Contributions.
export type Ranking = {
    // The Effective Suit; a Card outside every suit, such as an Excuse or a Jester, has none.
    suitOf(cardId: string): string | undefined
    // Whether a Card takes the Trick from the one winning it so far.
    beats(challenger: string, best: string): boolean
}

// The usual comparison: the stronger Card of one suit, and any Trump over any other suit. Of two
// equally strong Cards the first stays ahead.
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
            return suit === suitOf(best)
                ? strength(challenger) > strength(best)
                : suit !== undefined && suit === trump
        }
    }
}

export function winningPlay<Play extends CardPlay>(
    plays: readonly Play[],
    { beats }: Pick<Ranking, 'beats'>
): Play {
    const [led, ...rest] = plays
    assertExists(led, 'An empty trick has no winner')
    return rest.reduce((best, play) => (beats(play.cardId, best.cardId) ? play : best), led)
}

// The suit to follow: that of the first Card that has one.
export function ledSuit(
    plays: readonly CardPlay[],
    { suitOf }: Pick<Ranking, 'suitOf'>
): string | undefined {
    return plays.map(({ cardId }) => suitOf(cardId)).find((suit) => suit !== undefined)
}
