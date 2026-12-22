import {
    cardId,
    isTrump,
    ledSuit,
    Rank,
    strength,
    Suit,
    Suits,
    Trump,
    type Ranking
} from '@tabletop/doppelkopf'

const { Clubs, Spades, Hearts, Diamonds } = Suit

// The plain suits alternating colour, by the suit that is all trumps.
const PlainSuits: Readonly<Record<Suit, readonly Suit[]>> = {
    [Clubs]: [Hearts, Spades, Diamonds],
    [Spades]: [Hearts, Clubs, Diamonds],
    [Hearts]: [Clubs, Diamonds, Spades],
    [Diamonds]: [Clubs, Hearts, Spades]
}
const AllSuits: readonly Suit[] = [Clubs, Hearts, Spades, Diamonds]
const BlockSize = 100

// A hand in blocks, the trumps and then each suit. Within a block the cards run from the strongest
// to the weakest, left to right, or the other way round when `lowToHigh`.
export function sortHand(
    cardIds: readonly string[],
    lowToHigh: boolean,
    ranking: Ranking
): string[] {
    const trumpSuit = Suits.find((suit) => isTrump(cardId(suit, Rank.King, 1), ranking))
    const blocks = [Trump, ...(trumpSuit === undefined ? AllSuits : PlainSuits[trumpSuit])]
    const key = (id: string) => {
        const block = blocks.indexOf(ledSuit(id, ranking))
        const rank = strength(id, ranking)
        return block * BlockSize + (lowToHigh ? rank : BlockSize - rank)
    }
    return cardIds.toSorted((a, b) => key(a) - key(b) || a.localeCompare(b))
}
