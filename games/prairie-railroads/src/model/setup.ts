import { assertExists } from '@tabletop/common'
import { CARD_TOTALS, CardKind, type CardCounts } from './cards.js'

const STARTING_CASH: Readonly<Record<number, number>> = { 3: 80, 4: 70, 5: 60 }

const PERSONAL_HANDS: Readonly<Record<number, CardCounts>> = {
    3: { [CardKind.ConstructTrack]: 10, [CardKind.OfferStock]: 6, [CardKind.PayDividends]: 2 },
    4: { [CardKind.ConstructTrack]: 8, [CardKind.OfferStock]: 5, [CardKind.PayDividends]: 1 },
    5: { [CardKind.ConstructTrack]: 6, [CardKind.OfferStock]: 4, [CardKind.PayDividends]: 1 }
}

export function startingCash(playerCount: number): number {
    const cash = STARTING_CASH[playerCount]
    assertExists(cash, `No starting cash for ${playerCount} players`)
    return cash
}

export function personalHand(playerCount: number): CardCounts {
    const hand = PERSONAL_HANDS[playerCount]
    assertExists(hand, `No personal hand for ${playerCount} players`)
    return { ...hand }
}

// Every card not dealt to a player is shuffled into the Draw deck.
export function drawDeckCounts(playerCount: number): CardCounts {
    const hand = personalHand(playerCount)
    const undealt = (kind: CardKind) => CARD_TOTALS[kind] - playerCount * hand[kind]
    return {
        [CardKind.ConstructTrack]: undealt(CardKind.ConstructTrack),
        [CardKind.OfferStock]: undealt(CardKind.OfferStock),
        [CardKind.PayDividends]: undealt(CardKind.PayDividends)
    }
}
