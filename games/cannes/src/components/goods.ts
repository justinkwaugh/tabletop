import * as Type from 'typebox'

export enum Good {
    People = 'people',
    Beer = 'beer',
    Chip = 'chip',
    Computer = 'computer',
    Script = 'script',
    Effects = 'effects',
    Star = 'star'
}

export enum Genre {
    Action = 'action',
    Girlie = 'girlie',
    SciFi = 'sciFi'
}

export type Item = Good | Genre

export const GOODS: readonly Good[] = Object.values(Good)
export const GENRES: readonly Genre[] = Object.values(Genre)
export const ITEMS: readonly Item[] = [...GOODS, ...GENRES]

export const PRE_RELEASE_GOODS = [Good.Script, Good.Star, Good.Effects] as const
export type PreReleaseGood = (typeof PRE_RELEASE_GOODS)[number]
export const PreReleaseGoodSchema = Type.Union([
    Type.Literal(Good.Script),
    Type.Literal(Good.Star),
    Type.Literal(Good.Effects)
])

const Count = Type.Integer({ minimum: 0 })

export type MovieCounts = Type.Static<typeof MovieCounts>
export const MovieCounts = Type.Object({
    [Genre.Action]: Count,
    [Genre.Girlie]: Count,
    [Genre.SciFi]: Count
})

export type Stock = Type.Static<typeof Stock>
export const Stock = Type.Object({
    [Good.People]: Count,
    [Good.Beer]: Count,
    [Good.Chip]: Count,
    [Good.Computer]: Count,
    [Good.Script]: Count,
    [Good.Effects]: Count,
    [Good.Star]: Count,
    ...MovieCounts.properties
})

export type SomeStock = Type.Static<typeof SomeStock>
export const SomeStock = Type.Partial(Stock)

export function emptyStock(): Stock {
    return {
        people: 0,
        beer: 0,
        chip: 0,
        computer: 0,
        script: 0,
        effects: 0,
        star: 0,
        action: 0,
        girlie: 0,
        sciFi: 0
    }
}

export function countItems(stock: SomeStock): number {
    return ITEMS.reduce((sum, item) => sum + (stock[item] ?? 0), 0)
}

export function holds(stock: Stock, wanted: SomeStock): boolean {
    return ITEMS.every((item) => stock[item] >= (wanted[item] ?? 0))
}

export function isGenre(item: Item): item is Genre {
    return GENRES.some((genre) => genre === item)
}
