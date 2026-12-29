import { Suit, suitName, suitOf } from '@tabletop/card-territory'
import { type SuitIcon, suitIcon } from '../board/icons.js'
import { cardRules } from '../board/cardRules.js'

export type PileGroup = {
    key: string
    label: string
    // The suit's power, for its coin; none for the major arcana.
    power?: SuitIcon
    cards: number[]
}

// The suits in the order the power guide lists them.
const SUIT_ORDER = [Suit.Cups, Suit.Rods, Suit.Discs, Suit.Swords] as const

// Cards laid out to read: the major arcana by number, then each suit ace to king, leaving out
// the groups with no cards. Card ids already run in that order within each group.
export function pileGroups(cardIds: readonly number[]): PileGroup[] {
    if (cardRules.pileGroups) return cardRules.pileGroups(cardIds)
    const sorted = [...cardIds].sort((a, b) => a - b)
    const groups: PileGroup[] = [
        {
            key: 'major',
            label: 'Major arcana',
            cards: sorted.filter((cardId) => suitOf(cardId) === undefined)
        },
        ...SUIT_ORDER.map((suit) => ({
            key: suit,
            label: suitName(suit),
            power: suitIcon(suit),
            cards: sorted.filter((cardId) => suitOf(cardId) === suit)
        }))
    ]
    return groups.filter((group) => group.cards.length > 0)
}

// Cards in rows of `most` at most, the rows as even as they can be: fourteen in rows of
// thirteen make two of seven, not thirteen and one.
export function evenRows<T>(cards: readonly T[], most: number): T[][] {
    const count = Math.ceil(cards.length / most)
    const rows: T[][] = []
    let start = 0
    for (let row = 0; row < count; row++) {
        const size = Math.ceil((cards.length - start) / (count - row))
        rows.push(cards.slice(start, start + size))
        start += size
    }
    return rows
}
