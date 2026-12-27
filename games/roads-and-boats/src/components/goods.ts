import * as Type from 'typebox'

export enum Good {
    Trunks = 'trunks',
    Boards = 'boards',
    Stone = 'stone',
    Clay = 'clay',
    Fuel = 'fuel',
    Paper = 'paper',
    Gold = 'gold',
    Iron = 'iron',
    Coins = 'coins',
    Stock = 'stock',
    Goose = 'goose',
    Marble = 'marble',
    Pearl = 'pearl',
    Bomb = 'bomb',
    Manager = 'manager',
    Carving = 'carving',
    Ring = 'ring',
    Sketch = 'sketch',
    Pottery = 'pottery',
    Statue = 'statue'
}

export const GOODS: readonly Good[] = Object.values(Good)

export const WOOD = [Good.Boards, Good.Trunks] as const

export const ARTWORKS = [
    Good.Carving,
    Good.Ring,
    Good.Sketch,
    Good.Pottery,
    Good.Statue
] as const satisfies readonly Good[]

export function isArtwork(good: Good): boolean {
    return ARTWORKS.some((artwork) => artwork === good)
}

export type GoodAmount = Type.Static<typeof GoodAmount>
export const GoodAmount = Type.Object({
    good: Type.Enum(Good),
    count: Type.Integer({ minimum: 1 })
})

export type Goods = Type.Static<typeof Goods>
export const Goods = Type.Array(GoodAmount)

export function goodsOf(counts: Partial<Record<Good, number>>): Goods {
    return GOODS.flatMap((good) => {
        const count = counts[good] ?? 0
        return count > 0 ? [{ good, count }] : []
    })
}

export function countIn(goods: readonly GoodAmount[], good: Good): number {
    return goods.reduce((sum, amount) => (amount.good === good ? sum + amount.count : sum), 0)
}

export function totalIn(goods: readonly GoodAmount[]): number {
    return goods.reduce((sum, { count }) => sum + count, 0)
}

export function mergeGoods(...lists: readonly (readonly GoodAmount[])[]): Goods {
    const counts: Partial<Record<Good, number>> = {}
    for (const { good, count } of lists.flat()) counts[good] = (counts[good] ?? 0) + count
    return goodsOf(counts)
}

export function timesGoods(goods: readonly GoodAmount[], times: number): Goods {
    return goods.map(({ good, count }) => ({ good, count: count * times }))
}

export function addGood(goods: readonly GoodAmount[], good: Good): Goods {
    return mergeGoods(goods, [{ good, count: 1 }])
}
