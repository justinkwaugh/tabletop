import * as Type from 'typebox'

export enum Good {
    Burger = 'burger',
    Pizza = 'pizza',
    Soda = 'soda',
    Lemonade = 'lemonade',
    Beer = 'beer'
}

export const GOODS: readonly Good[] = [Good.Burger, Good.Pizza, Good.Soda, Good.Lemonade, Good.Beer]
export const FOODS: readonly Good[] = [Good.Burger, Good.Pizza]
export const DRINKS: readonly Good[] = [Good.Soda, Good.Lemonade, Good.Beer]

export function isDrink(good: Good): boolean {
    return DRINKS.includes(good)
}

export type Goods = Type.Static<typeof Goods>
export const Goods = Type.Object({
    [Good.Burger]: Type.Integer({ minimum: 0 }),
    [Good.Pizza]: Type.Integer({ minimum: 0 }),
    [Good.Soda]: Type.Integer({ minimum: 0 }),
    [Good.Lemonade]: Type.Integer({ minimum: 0 }),
    [Good.Beer]: Type.Integer({ minimum: 0 })
})

export function noGoods(): Goods {
    return { burger: 0, pizza: 0, soda: 0, lemonade: 0, beer: 0 }
}

export function goodsTotal(goods: Goods): number {
    return GOODS.reduce((total, good) => total + goods[good], 0)
}

export function goodsCover(stock: Goods, wanted: Goods): boolean {
    return GOODS.every((good) => stock[good] >= wanted[good])
}

export function addGoods(target: Goods, added: Goods) {
    for (const good of GOODS) target[good] += added[good]
}

export function removeGoods(target: Goods, removed: Goods) {
    for (const good of GOODS) target[good] -= removed[good]
}

export const GOOD_NAMES: Record<Good, string> = {
    [Good.Burger]: 'burger',
    [Good.Pizza]: 'pizza',
    [Good.Soda]: 'soda',
    [Good.Lemonade]: 'lemonade',
    [Good.Beer]: 'beer'
}
