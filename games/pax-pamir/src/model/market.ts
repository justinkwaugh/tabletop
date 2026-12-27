import * as Type from 'typebox'
import { assert } from '@tabletop/common'
import { isTopple, tableauDefinition } from '../components/cards.js'
import { asHeadline } from '../components/khyberKnives.js'
import { MARKET_COLUMNS } from '../components/setup.js'
import { Mode } from '../components/modes.js'

export type MarketCard = Type.Static<typeof MarketCard>
export const MarketCard = Type.Object({
    cardId: Type.Integer(),
    rupees: Type.Integer({ minimum: 0 })
})

// Two rows, each from the free column to the dearest, with null where a card has been bought.
export type Market = Type.Static<typeof Market>
export const Market = Type.Array(Type.Array(Type.Union([MarketCard, Type.Null()])))

export type MarketSlot = { row: number; column: number; card: MarketCard }

export function marketSlots(market: Market): MarketSlot[] {
    return market.flatMap((cards, row) =>
        cards.flatMap((card, column) => (card === null ? [] : [{ row, column, card }]))
    )
}

export function slotOf(market: Market, cardId: number): MarketSlot | undefined {
    return marketSlots(market).find((slot) => slot.card.cardId === cardId)
}

// Rules F1 and J6.1: Patriots, Topples and Headlines still in the free column when a turn ends slip
// off the market.
export function lapsingCards(market: Market): MarketSlot[] {
    return marketSlots(market).filter(
        ({ column, card }) =>
            column === 0 &&
            (isTopple(card.cardId) ||
                asHeadline(card.cardId) !== undefined ||
                tableauDefinition(card.cardId)?.patriot !== undefined)
    )
}

export type Payment = { cardId: number; amount: number }

export function rupeesPerCard(regime: Mode): number {
    return regime === Mode.Military ? 2 : 1
}

// Rule E3.8: a payment due on a vacant space goes to the card in the same column of the other
// row, or if that is vacant too to the next card along its own row.
function payeeFor(
    market: Market,
    row: number,
    column: number,
    bought: number
): MarketCard | undefined {
    const candidates = [
        market[row][column],
        market[1 - row][column],
        ...market[row].slice(column + 1)
    ]
    return candidates.find((card) => card !== null && card.cardId !== bought) ?? undefined
}

export function purchasePayments(market: Market, regime: Mode, slot: MarketSlot): Payment[] {
    const amount = rupeesPerCard(regime)
    return Array.from({ length: slot.column }, (_, column) =>
        payeeFor(market, slot.row, column, slot.card.cardId)
    ).flatMap((card) => (card ? [{ cardId: card.cardId, amount }] : []))
}

export function purchasePrice(market: Market, regime: Mode, slot: MarketSlot): number {
    return purchasePayments(market, regime, slot).reduce((sum, { amount }) => sum + amount, 0)
}

// The market cards that take one rupee each of a cost, and the two of which the player chooses one
// where both stand level for the last rupee.
export type Due = { sure: number[]; either: number[] }

// Costs of special actions go one rupee to a card, to the rightmost cards of both rows.
export function rightmostDue(market: Market, cost: number): Due {
    const slots = marketSlots(market).toSorted((a, b) => b.column - a.column)
    const paid = slots.slice(0, cost)
    const last = paid.at(-1)
    const next = slots[cost]
    const idOf = ({ card }: MarketSlot) => card.cardId
    return last && next && last.column === next.column
        ? { sure: paid.slice(0, -1).map(idOf), either: [last, next].map(idOf) }
        : { sure: paid.map(idOf), either: [] }
}

// The single rupee of the Afghan Favor's baggage train goes to the rightmost card of either row.
export function rowEndDue(market: Market): Due {
    const ends = market.flatMap((cards) => cards.findLast((card) => card !== null)?.cardId ?? [])
    return ends.length > 1 ? { sure: [], either: ends } : { sure: ends, either: [] }
}

export function paymentsOf({ sure, either }: Due, payeeId: number | undefined): Payment[] {
    const chosen = either.filter((cardId) => cardId === payeeId)
    assert(either.length === 0 || chosen.length > 0, 'Choose the card that takes the last rupee')
    return [...sure, ...chosen].map((cardId) => ({ cardId, amount: 1 }))
}

export function emptyRow(): (MarketCard | null)[] {
    return Array.from({ length: MARKET_COLUMNS }, () => null)
}
