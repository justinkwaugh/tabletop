import {
    RESERVE_PRICE_BANK_PER_PLAYER,
    reserveCard,
    reserveOutcome,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState,
    type ReserveCards,
    type ReserveOutcome
} from '@tabletop/food-chain-magnate'
import { money } from './staff.js'

// The cards a viewer knows of and what they do when the bank first breaks.
type KnownReserve = { cards: number[]; total: number; ceoSlots: number; unitPrice: number }

export type ReserveView =
    | ({ kind: 'opened' } & KnownReserve)
    | ({ kind: 'seen'; own?: number } & KnownReserve)
    | { kind: 'own'; cards: number[]; own: number }
    | { kind: 'hidden'; cards: number[] }

function known(reserve: ReserveCards): KnownReserve {
    const { cards, added, ceoSlots, unitPrice } = reserveOutcome(reserve)
    return { cards, total: added, ceoSlots, unitPrice }
}

export function reserveView(
    state: HydratedFoodChainGameState,
    viewer: HydratedFoodChainPlayerState | undefined,
    prices = false
): ReserveView {
    if (state.reserve) return { kind: 'opened', ...known(state.reserve) }
    const seen = viewer?.reservesSeen
    if (seen) {
        return { kind: 'seen', ...known({ cards: seen, setsPrice: prices }), own: viewer.reserve }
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
export function reserveNews(opened: ReserveOutcome): string {
    const change = opened.setsPrice
        ? `food and drink cost ${money(opened.unitPrice)} from now on`
        : `every CEO has ${opened.ceoSlots} slots from now on`
    return `${money(opened.added)}, and ${change}`
}
