import * as Type from 'typebox'

export enum Good {
    Burger = 'burger',
    Pizza = 'pizza',
    Soda = 'soda',
    Lemonade = 'lemonade',
    Beer = 'beer',
    Coffee = 'coffee',
    Kimchi = 'kimchi',
    Sushi = 'sushi',
    Noodles = 'noodles'
}

// The goods a campaign can advertise, which are the only ones a house ever asks for.
export const GOODS: readonly Good[] = [Good.Burger, Good.Pizza, Good.Soda, Good.Lemonade, Good.Beer]
export const FOODS: readonly Good[] = [Good.Burger, Good.Pizza]
export const DRINKS: readonly Good[] = [Good.Soda, Good.Lemonade, Good.Beer]
// What a chain can stock besides: nobody asks for these, and each is sold by a rule of its own.
export const SPECIALTIES: readonly Good[] = [Good.Coffee, Good.Kimchi, Good.Sushi, Good.Noodles]
export const STOCK_GOODS: readonly Good[] = [...GOODS, ...SPECIALTIES]

export function isDrink(good: Good): boolean {
    return DRINKS.includes(good)
}

export function isAdvertised(good: Good): boolean {
    return GOODS.includes(good)
}

export type Goods = Type.Static<typeof Goods>
export const Goods = Type.Object({
    [Good.Burger]: Type.Integer({ minimum: 0 }),
    [Good.Pizza]: Type.Integer({ minimum: 0 }),
    [Good.Soda]: Type.Integer({ minimum: 0 }),
    [Good.Lemonade]: Type.Integer({ minimum: 0 }),
    [Good.Beer]: Type.Integer({ minimum: 0 }),
    [Good.Coffee]: Type.Integer({ minimum: 0 }),
    [Good.Kimchi]: Type.Integer({ minimum: 0 }),
    [Good.Sushi]: Type.Integer({ minimum: 0 }),
    [Good.Noodles]: Type.Integer({ minimum: 0 })
})

export function noGoods(): Goods {
    return {
        burger: 0,
        pizza: 0,
        soda: 0,
        lemonade: 0,
        beer: 0,
        coffee: 0,
        kimchi: 0,
        sushi: 0,
        noodles: 0
    }
}

export function goodsOf(good: Good, count: number): Goods {
    return { ...noGoods(), [good]: count }
}

export function goodsTotal(goods: Goods): number {
    return STOCK_GOODS.reduce((total, good) => total + goods[good], 0)
}

export function goodsCover(stock: Goods, wanted: Goods): boolean {
    return STOCK_GOODS.every((good) => stock[good] >= wanted[good])
}

export function addGoods(target: Goods, added: Goods) {
    for (const good of STOCK_GOODS) target[good] += added[good]
}

export function removeGoods(target: Goods, removed: Goods) {
    for (const good of STOCK_GOODS) target[good] -= removed[good]
}

export const GOOD_NAMES: Record<Good, string> = {
    [Good.Burger]: 'burger',
    [Good.Pizza]: 'pizza',
    [Good.Soda]: 'soda',
    [Good.Lemonade]: 'lemonade',
    [Good.Beer]: 'beer',
    [Good.Coffee]: 'coffee',
    [Good.Kimchi]: 'kimchi',
    [Good.Sushi]: 'sushi',
    [Good.Noodles]: 'noodles'
}
