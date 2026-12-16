import * as Type from 'typebox'
import { isKing, kingOf, Suit, Suits, SuitSchema } from '../components/cards.js'

export const FourthKing = 'fourthKing'

// A named suit's king, or "the fourth king" without naming its suit.
export type CalledKing = Suit | typeof FourthKing
export const CalledKingSchema = Type.Union([SuitSchema, Type.Literal(FourthKing)])

// Declarer may call any king, their own included, and then plays alone against three without the
// others knowing (Pagat; ruleset 3). Holding exactly three, they may instead call the fourth without
// naming it; holding all four, they must name one of their own. Under earlier rulesets
// (`ownKings` false) declarer may not call a king of their own, so holding all four leaves none.
export function callableKings(hand: readonly string[], ownKings: boolean): CalledKing[] {
    const missing = Suits.filter((suit) => !hand.includes(kingOf(suit)))
    const named = ownKings ? [...Suits] : missing
    return missing.length === 1 ? [...named, FourthKing] : named
}

// After "the fourth king" declarer holds the other three, so any king that is not declarer's is the
// called one.
export function isCalledKing(called: CalledKing, cardId: string, declarersCard: boolean): boolean {
    return called === FourthKing ? isKing(cardId) && !declarersCard : cardId === kingOf(called)
}
