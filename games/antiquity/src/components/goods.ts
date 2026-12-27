import * as Type from 'typebox'

export enum Good {
    Grain = 'grain',
    Olives = 'olives',
    Sheep = 'sheep',
    Fish = 'fish',
    Wine = 'wine',
    Pearls = 'pearls',
    Dye = 'dye',
    Gold = 'gold',
    Wood = 'wood',
    Stone = 'stone'
}

export const FOODS = [Good.Grain, Good.Olives, Good.Sheep, Good.Fish] as const
export const LUXURIES = [Good.Wine, Good.Pearls, Good.Dye, Good.Gold] as const
export const MATERIALS = [Good.Wood, Good.Stone] as const
export const GOODS: readonly Good[] = [...MATERIALS, ...FOODS, ...LUXURIES]

export enum GoodKind {
    Food = 'food',
    Luxury = 'luxury',
    Material = 'material'
}

const KINDS: Record<Good, GoodKind> = {
    [Good.Grain]: GoodKind.Food,
    [Good.Olives]: GoodKind.Food,
    [Good.Sheep]: GoodKind.Food,
    [Good.Fish]: GoodKind.Food,
    [Good.Wine]: GoodKind.Luxury,
    [Good.Pearls]: GoodKind.Luxury,
    [Good.Dye]: GoodKind.Luxury,
    [Good.Gold]: GoodKind.Luxury,
    [Good.Wood]: GoodKind.Material,
    [Good.Stone]: GoodKind.Material
}

export function goodKind(good: Good): GoodKind {
    return KINDS[good]
}

export function isFood(good: Good): boolean {
    return goodKind(good) === GoodKind.Food
}

export type GoodCounts = Type.Static<typeof GoodCounts>
export const GoodCounts = Type.Object({
    [Good.Grain]: Type.Number(),
    [Good.Olives]: Type.Number(),
    [Good.Sheep]: Type.Number(),
    [Good.Fish]: Type.Number(),
    [Good.Wine]: Type.Number(),
    [Good.Pearls]: Type.Number(),
    [Good.Dye]: Type.Number(),
    [Good.Gold]: Type.Number(),
    [Good.Wood]: Type.Number(),
    [Good.Stone]: Type.Number()
})

export function noGoods(): GoodCounts {
    return {
        [Good.Grain]: 0,
        [Good.Olives]: 0,
        [Good.Sheep]: 0,
        [Good.Fish]: 0,
        [Good.Wine]: 0,
        [Good.Pearls]: 0,
        [Good.Dye]: 0,
        [Good.Gold]: 0,
        [Good.Wood]: 0,
        [Good.Stone]: 0
    }
}

export function countGoods(goods: readonly Good[]): GoodCounts {
    const counts = noGoods()
    for (const good of goods) counts[good]++
    return counts
}

export function totalGoods(counts: GoodCounts, kind?: GoodKind): number {
    return GOODS.reduce(
        (sum, good) => sum + (kind === undefined || goodKind(good) === kind ? counts[good] : 0),
        0
    )
}

export function holdsGoods(held: GoodCounts, wanted: GoodCounts): boolean {
    return GOODS.every((good) => held[good] >= wanted[good])
}

export function addGoods(held: GoodCounts, gained: GoodCounts) {
    for (const good of GOODS) held[good] += gained[good]
}

export function removeGoods(held: GoodCounts, lost: GoodCounts) {
    for (const good of GOODS) held[good] -= lost[good]
}
