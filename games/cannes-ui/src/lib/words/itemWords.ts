import { Genre, Good, ITEMS, type Item, type SomeStock } from '@tabletop/cannes'

const NAMES: Record<Item, [one: string, many: string]> = {
    [Good.People]: ['person', 'people'],
    [Good.Beer]: ['beer', 'beers'],
    [Good.Chip]: ['chip', 'chips'],
    [Good.Computer]: ['computer', 'computers'],
    [Good.Script]: ['script', 'scripts'],
    [Good.Effects]: ['special effect', 'special effects'],
    [Good.Star]: ['star', 'stars'],
    [Genre.Action]: ['action movie', 'action movies'],
    [Genre.Girlie]: ['girlie movie', 'girlie movies'],
    [Genre.SciFi]: ['sci-fi movie', 'sci-fi movies']
}

export const GENRE_NAMES: Record<Genre, string> = {
    [Genre.Action]: 'Action',
    [Genre.Girlie]: 'Girlie',
    [Genre.SciFi]: 'Sci-fi'
}

export function itemName(item: Item, count = 1): string {
    return NAMES[item][count === 1 ? 0 : 1]
}

export function titled(name: string): string {
    return name.charAt(0).toUpperCase() + name.slice(1)
}

export function counted(item: Item, count: number): string {
    return `${count} ${itemName(item, count)}`
}

export function withArticle(item: Item): string {
    const name = itemName(item)
    return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`
}

export function listed(words: readonly string[]): string {
    return new Intl.ListFormat('en', { type: 'conjunction' }).format(words)
}

export function stockWords(stock: SomeStock): string {
    return listed(
        ITEMS.flatMap((item) => {
            const count = stock[item] ?? 0
            return count > 0 ? [counted(item, count)] : []
        })
    )
}

export function movieWords(count: number): string {
    return count === 1 ? 'movie' : 'movies'
}
