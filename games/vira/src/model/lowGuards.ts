import { card, Rank, Suits, suitOf } from '../components/cards.js'

const PipValues: ReadonlyMap<Rank, number> = new Map([
    [Rank.Two, 2],
    [Rank.Three, 3],
    [Rank.Four, 4],
    [Rank.Five, 5],
    [Rank.Six, 6],
    [Rank.Seven, 7],
    [Rank.Eight, 8],
    [Rank.Nine, 9],
    [Rank.Ten, 10]
])

// Gallardo: a 2, a 4 with one lower card of its suit, a 6 with two, an 8 with three, or a 10 with
// four (five-card low guards count, a ruling). Each suit's smallest guard is its top card and the
// lowest cards under it that it needs, lowest first.
function guardOf(cardIds: readonly string[]): string[] | undefined {
    const valued = cardIds
        .flatMap((cardId) => {
            const value = PipValues.get(card(cardId).rank)
            return value === undefined ? [] : [{ cardId, value }]
        })
        .sort((a, b) => a.value - b.value)
    for (const top of [2, 4, 6, 8, 10]) {
        const guard = valued.find(({ value }) => value === top)
        const lower = valued.filter(({ value }) => value < top).slice(0, top / 2 - 1)
        if (guard && lower.length === top / 2 - 1) {
            return [...lower, guard].map(({ cardId }) => cardId)
        }
    }
    return undefined
}

// The low guards the hand holds, one per suit at most: each guard's cards, lowest first.
export function lowGuards(hand: readonly string[]): string[][] {
    return Suits.flatMap((suit) => {
        const guard = guardOf(hand.filter((cardId) => suitOf(cardId) === suit))
        return guard ? [guard] : []
    })
}

// The number of suits in which the hand holds a low guard.
export function lowGuardSuits(hand: readonly string[]): number {
    return lowGuards(hand).length
}
