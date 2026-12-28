import { card, strength, Suit } from '@tabletop/vira'

const BlockSize = 100
// Black and red suits alternate, so neighbouring blocks are told apart at a glance.
const SuitOrder: readonly Suit[] = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds]

// A hand in suit blocks, with the trumps last once they are named. Within a block the cards run from
// low to high, left to right, or the other way round when `highToLow`.
export function sortHand(
    cardIds: readonly string[],
    trump: Suit | undefined,
    highToLow: boolean
): string[] {
    const blocks =
        trump === undefined ? SuitOrder : [...SuitOrder.filter((suit) => suit !== trump), trump]
    const key = (cardId: string) => {
        const value = strength(cardId)
        return (
            blocks.indexOf(card(cardId).suit) * BlockSize + (highToLow ? BlockSize - value : value)
        )
    }
    return cardIds.toSorted((a, b) => key(a) - key(b))
}

// A sorted hand in one row, or in two once it has more than `limit` cards: parted between two suits
// if that leaves no row over the limit, as near the middle as can be, or else in the middle.
export function handRows(cardIds: readonly string[], limit = Infinity): string[][] {
    if (cardIds.length <= limit) {
        return [[...cardIds]]
    }
    const middle = Math.ceil(cardIds.length / 2)
    const betweenSuits = cardIds
        .map((_, index) => index)
        .filter(
            (index) =>
                index > 0 &&
                Math.max(index, cardIds.length - index) <= limit &&
                card(cardIds[index]).suit !== card(cardIds[index - 1]).suit
        )
        .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))
    const split = betweenSuits[0] ?? middle
    return [cardIds.slice(0, split), cardIds.slice(split)]
}
