import {
    opensMore,
    type Monument,
    type Offer,
    type RaisesLeftOpen,
    type Ritual
} from '@tabletop/great-zimbabwe'

export enum GoodsAim {
    KeepOpen = 'open',
    Cheapest = 'cheapest'
}

export type RitualTradeOff =
    | { kind: 'keeps'; monuments: Monument[]; extra: number; cheapestCost: number }
    | { kind: 'blocks'; monuments: Monument[]; byCattle: boolean; keepOpenCost?: number }

export type TradeOffChoices = {
    ritual: Ritual
    raises: RaisesLeftOpen
    aim: GoodsAim
    cheapest: readonly Offer[]
    keepingOpen: readonly Offer[]
    leftOpenWithoutPresses: readonly Monument[]
}

function without(monuments: readonly Monument[], left: readonly Monument[]): Monument[] {
    const kept = new Set(left.map((monument) => monument.cell))
    return monuments.filter((monument) => !kept.has(monument.cell))
}

export function ritualTradeOff({
    ritual,
    raises,
    aim,
    cheapest,
    keepingOpen,
    leftOpenWithoutPresses
}: TradeOffChoices): RitualTradeOff | undefined {
    const paid = (goods: readonly Offer[]) =>
        goods.reduce((sum, offer) => sum + offer.cost, 0) - ritual.plaqueShare(goods)
    const leftByCheapest = raises.leftOpen(cheapest)
    const leftByKeeping = raises.leftOpen(keepingOpen)
    const [shown, leftByShown] =
        aim === GoodsAim.Cheapest ? [cheapest, leftByCheapest] : [keepingOpen, leftByKeeping]
    const blocking = (best: readonly Monument[]) => ({
        kind: 'blocks' as const,
        monuments: without(best, leftByShown),
        byCattle: raises.goodsLeftForIgnoringCattle(shown, best)
    })
    const keepingLeavesMore = opensMore(leftByKeeping, leftByCheapest)
    if (aim === GoodsAim.Cheapest && keepingLeavesMore) {
        return { ...blocking(leftByKeeping), keepOpenCost: paid(keepingOpen) }
    }
    if (opensMore(leftOpenWithoutPresses, leftByShown)) return blocking(leftOpenWithoutPresses)
    if (!keepingLeavesMore) return undefined
    return {
        kind: 'keeps',
        monuments: without(leftByKeeping, leftByCheapest),
        extra: paid(keepingOpen) - paid(cheapest),
        cheapestCost: paid(cheapest)
    }
}
