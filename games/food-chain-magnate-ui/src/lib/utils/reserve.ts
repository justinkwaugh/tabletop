import {
    reserveCeoSlots,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState
} from '@tabletop/food-chain-magnate'

export type ReserveView =
    | { kind: 'opened'; cards: number[]; total: number; ceoSlots: number }
    | { kind: 'seen'; cards: number[]; total: number; ceoSlots: number; own?: number }
    | { kind: 'own'; cards: number[]; own: number }
    | { kind: 'hidden'; cards: number[] }

function sum(cards: readonly number[]): number {
    return cards.reduce((total, amount) => total + amount, 0)
}

export function reserveView(
    state: HydratedFoodChainGameState,
    viewer: HydratedFoodChainPlayerState | undefined
): ReserveView {
    if (state.reserve) {
        const { cards, ceoSlots } = state.reserve
        return { kind: 'opened', cards, total: sum(cards), ceoSlots }
    }
    const seen = viewer?.reservesSeen
    if (seen) {
        return {
            kind: 'seen',
            cards: seen,
            total: sum(seen),
            ceoSlots: reserveCeoSlots(seen),
            own: viewer.reserve
        }
    }
    if (viewer?.reserve !== undefined) {
        return { kind: 'own', cards: [viewer.reserve], own: viewer.reserve }
    }
    return { kind: 'hidden', cards: [] }
}
