import { Good, goodsOf, type Goods } from './goods.js'

export const STARTING_DONKEYS = 3

export const STARTING_GOODS: Goods = goodsOf({
    [Good.Boards]: 5,
    [Good.Stone]: 1,
    [Good.Goose]: 2
})

export const EMPTY_TILES_BETWEEN_HOMES = 1

export const WEALTH: Partial<Record<Good, number>> = {
    [Good.Gold]: 10,
    [Good.Coins]: 40,
    [Good.Stock]: 120
}

export const ARTWORK_POINTS = 20
export const SMALLEST_SHOW = 3
