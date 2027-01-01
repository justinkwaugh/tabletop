import { ExtraActionHandSize, HandSize, type ActionCardKind } from '@tabletop/feudum'
import type { DraftedHand } from './handDraft.svelte.js'

/** R-3.3 */
export type FifthCardRefusal = 'saltpeter' | 'sulfur'

export type HandPress =
    { readonly hand: DraftedHand } | { readonly refused: FifthCardRefusal | 'full' }

/** R-3.3 */
export interface PouchHoldings {
    readonly saltpeter: boolean
    readonly sulfur: boolean
}

/** R-3.1, R-3.3 */
export function pressHandCard(
    hand: DraftedHand,
    kind: ActionCardKind,
    holds: PouchHoldings
): HandPress {
    const { cards, pouchGood } = hand
    if (cards.includes(kind)) {
        const kept = cards.filter((card) => card !== kind)
        return {
            hand: {
                cards: kept,
                ...(pouchGood && pouchGood !== 'saltpeter' ? { pouchGood } : {})
            }
        }
    }
    if (cards.length < HandSize) {
        return { hand: { cards: [...cards, kind], ...(pouchGood ? { pouchGood } : {}) } }
    }
    if (cards.length >= ExtraActionHandSize) {
        return { refused: 'full' }
    }
    if (pouchGood === 'sulfur') {
        return { refused: 'sulfur' }
    }
    return holds.saltpeter
        ? { hand: { cards: [...cards, kind], pouchGood: 'saltpeter' } }
        : { refused: 'saltpeter' }
}

/** R-3.3 Refused once a fifth card spends a saltpeter. */
export function pressSulfur(hand: DraftedHand, holds: PouchHoldings): DraftedHand | undefined {
    const { cards, pouchGood } = hand
    if (pouchGood === 'sulfur') {
        return { cards }
    }
    return holds.sulfur && cards.length <= HandSize ? { cards, pouchGood: 'sulfur' } : undefined
}

/** R-3.3 */
export function saltpeterCard(hand: DraftedHand): ActionCardKind | undefined {
    return hand.pouchGood === 'saltpeter' ? hand.cards[HandSize] : undefined
}
