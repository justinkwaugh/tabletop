import {
    CEO_SLOTS,
    RESERVE_PRICE_BANK_PER_PLAYER,
    UNIT_PRICE,
    reserveCard,
    reserveCeoSlots,
    reserveMoney,
    reserveUnitPrice,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState,
    type OpenedReserve
} from '@tabletop/food-chain-magnate'
import { money } from './staff.js'

// What the reserve does when the bank first breaks.
export type ReserveOutcome = { total: number; ceoSlots: number; unitPrice: number }

export type ReserveView =
    | ({ kind: 'opened'; cards: number[] } & ReserveOutcome)
    | ({ kind: 'seen'; cards: number[]; own?: number } & ReserveOutcome)
    | { kind: 'own'; cards: number[]; own: number }
    | { kind: 'hidden'; cards: number[] }

function outcomeOf(cards: number[], prices: boolean): ReserveOutcome {
    return prices
        ? {
              total: reserveMoney(cards, true),
              ceoSlots: CEO_SLOTS,
              unitPrice: reserveUnitPrice(cards)
          }
        : {
              total: reserveMoney(cards, false),
              ceoSlots: reserveCeoSlots(cards),
              unitPrice: UNIT_PRICE
          }
}

export function reserveView(
    state: HydratedFoodChainGameState,
    viewer: HydratedFoodChainPlayerState | undefined,
    prices = false
): ReserveView {
    if (state.reserve) {
        const { cards, ceoSlots, unitPrice, added } = state.reserve
        return { kind: 'opened', cards, total: added, ceoSlots, unitPrice }
    }
    const seen = viewer?.reservesSeen
    if (seen) {
        return { kind: 'seen', cards: seen, ...outcomeOf(seen, prices), own: viewer.reserve }
    }
    if (viewer?.reserve !== undefined) {
        return { kind: 'own', cards: [viewer.reserve], own: viewer.reserve }
    }
    return { kind: 'hidden', cards: [] }
}

export function reserveCardText(amount: number, prices: boolean): string {
    return prices
        ? `adds ${money(RESERVE_PRICE_BANK_PER_PLAYER)}, food and drink at ${money(amount)}`
        : `adds ${money(amount)}, ${reserveCard(amount).ceoSlots} CEO slots`
}

// What the opened reserve changed, to follow "The reserve adds".
export function reserveNews(opened: OpenedReserve): string {
    const change = opened.setsPrice
        ? `food and drink cost ${money(opened.unitPrice)} from now on`
        : `every CEO has ${opened.ceoSlots} slots from now on`
    return `${money(opened.added)}, and ${change}`
}
