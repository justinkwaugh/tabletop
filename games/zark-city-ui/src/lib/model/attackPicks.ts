import type { PyramidSize } from '@tabletop/card-territory'
import { attackPoints, attackTotal, isAce, isNumberCard, paysFor } from '@tabletop/zark-city'

// Picking the face cards and aces an attack spends. Each card spent has to be needed, so a king, enough
// for any pyramid, never goes with another card. `hand` is the player's, `sizes` those in reach.

// The most cards an attack ever needs: three worth one each.
const MOST_CARDS = 3

export function attackCards(hand: readonly number[]): number[] {
    return hand.filter((cardId) => !isNumberCard(cardId) && attackPoints(cardId) > 0)
}

// The smallest pyramid in reach that the cards picked, or they and more of the hand, pay for.
export function leastPaid(
    picks: readonly number[],
    hand: readonly number[],
    sizes: Iterable<PyramidSize>
): PyramidSize | undefined {
    const rest = attackCards(hand).filter((cardId) => !picks.includes(cardId))
    const pays = (cardIds: readonly number[], from: number, size: PyramidSize): boolean =>
        (cardIds.length > 0 && paysFor(cardIds, size)) ||
        (cardIds.length < MOST_CARDS &&
            rest.some(
                (cardId, index) => index >= from && pays([...cardIds, cardId], index + 1, size)
            ))
    return [...sizes].toSorted((a, b) => a - b).find((size) => pays(picks, 0, size))
}

// The cards picked once a card is added to them: the weaker ones it leaves unneeded go back. It is not
// picked at all when it is the one not needed, or when the hand has too little for any in reach.
export function pickedWith(
    picks: readonly number[],
    cardId: number,
    hand: readonly number[],
    sizes: Iterable<PyramidSize>
): number[] | undefined {
    const reach = [...sizes]
    const kept = picks.toSorted((a, b) => attackPoints(b) - attackPoints(a))
    for (;;) {
        const whole = [...kept, cardId]
        if (leastPaid(whole, hand, reach) !== undefined) {
            return whole.toSorted((a, b) => orderOf(picks, a) - orderOf(picks, b))
        }
        const weakest = kept.pop()
        if (weakest === undefined || attackPoints(weakest) >= attackPoints(cardId)) return undefined
    }
}

// The order cards were picked in, a new one last.
function orderOf(picks: readonly number[], cardId: number): number {
    const at = picks.indexOf(cardId)
    return at < 0 ? picks.length : at
}

// What the cards picked can attack, for the prompt.
export type AttackOffer = {
    strength: number
    // The sizes in reach they pay for as they are, and whether that is every size in reach.
    sizes: PyramidSize[]
    all: boolean
    // What could be added to them, and the least strength that would then pay for one.
    more: 'face cards' | 'an ace' | undefined
    needs: PyramidSize | undefined
}

export function attackOffer(
    picks: readonly number[],
    hand: readonly number[],
    inReach: Iterable<PyramidSize>
): AttackOffer {
    const reach = [...new Set(inReach)].toSorted((a, b) => a - b)
    const sizes = reach.filter((size) => paysFor(picks, size))
    const added = attackCards(hand).filter(
        (cardId) =>
            !picks.includes(cardId) && leastPaid([...picks, cardId], hand, reach) !== undefined
    )
    return {
        strength: attackTotal(picks),
        sizes,
        all: sizes.length === reach.length,
        more: added.length === 0 ? undefined : added.every(isAce) ? 'an ace' : 'face cards',
        needs: leastPaid(picks, hand, reach)
    }
}
