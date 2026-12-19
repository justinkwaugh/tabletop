import * as Type from 'typebox'
import {
    CEO_SLOTS,
    RESERVE_PRICE_BANK_PER_PLAYER,
    UNIT_PRICE,
    reserveCard,
    reservePriceWins
} from '../components/setup.js'

// The number most cards show, and the higher number when two are shown equally often.
export function reserveCeoSlots(cards: readonly number[]): number {
    return mostChosen(
        cards.map((amount) => reserveCard(amount).ceoSlots),
        (a, b) => b - a
    )
}

export function reserveUnitPrice(cards: readonly number[]): number {
    return mostChosen(cards, reservePriceWins)
}

// Price cards add the same to the bank whatever they show; the others add what they show.
export function reserveMoney(cards: readonly number[], prices: boolean): number {
    return prices
        ? RESERVE_PRICE_BANK_PER_PLAYER * cards.length
        : cards.reduce((total, amount) => total + amount, 0)
}

function mostChosen(
    votes: readonly number[],
    amongEquals: (a: number, b: number) => number
): number {
    const counts = new Map<number, number>()
    for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || amongEquals(a[0], b[0]))[0][0]
}

// What a set of reserve cards does when the bank first breaks.
export type ReserveOutcome = Type.Static<typeof ReserveOutcome>
export const ReserveOutcome = Type.Object({
    cards: Type.Array(Type.Integer()),
    // Whether the cards decide the price of an item rather than the CEO's slots.
    setsPrice: Type.Boolean(),
    ceoSlots: Type.Integer(),
    // What an item costs before any chain's own pricing, from then on.
    unitPrice: Type.Integer(),
    // The money the reserve puts into the bank.
    added: Type.Integer()
})

export type ReserveCards = { cards: readonly number[]; setsPrice: boolean }

export function reserveOutcome({ cards, setsPrice }: ReserveCards): ReserveOutcome {
    return {
        cards: [...cards],
        setsPrice,
        ceoSlots: setsPrice ? CEO_SLOTS : reserveCeoSlots(cards),
        unitPrice: setsPrice ? reserveUnitPrice(cards) : UNIT_PRICE,
        added: reserveMoney(cards, setsPrice)
    }
}
