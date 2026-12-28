import { Good, lessGood, totalIn, type Goods } from '@tabletop/roads-and-boats'

export const WORTH: readonly Good[] = [
    Good.Trunks,
    Good.Clay,
    Good.Boards,
    Good.Stone,
    Good.Goose,
    Good.Fuel,
    Good.Paper,
    Good.Marble,
    Good.Iron,
    Good.Pearl,
    Good.Bomb,
    Good.Gold,
    Good.Manager,
    Good.Carving,
    Good.Sketch,
    Good.Pottery,
    Good.Ring,
    Good.Statue,
    Good.Coins,
    Good.Stock
]

export function byGood(a: { good: Good }, b: { good: Good }): number {
    return WORTH.indexOf(a.good) - WORTH.indexOf(b.good)
}

export function byWorth(goods: Goods): Goods {
    return goods.toSorted(byGood)
}

export function cheapest(goods: Goods, wanted: number): Goods {
    const chosen: Goods = []
    for (const { good, count } of byWorth(goods)) {
        const part = Math.min(count, wanted - totalIn(chosen))
        if (part > 0) chosen.push({ good, count: part })
    }
    return chosen
}

export function oneLess(goods: Goods, good: Good): Goods {
    return lessGood(goods, good, 1)
}

export function lessGoods(goods: Goods, others: Goods): Goods {
    return others.reduce((left, { good, count }) => lessGood(left, good, count), goods)
}
