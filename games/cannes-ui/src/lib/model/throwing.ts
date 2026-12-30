import {
    countItems,
    Genre,
    Good,
    type Item,
    ITEMS,
    type SomeStock,
    type Stock
} from '@tabletop/cannes'

const LEAST_WORTH_FIRST: readonly Item[] = [
    Good.Chip,
    Good.Beer,
    Good.People,
    Good.Computer,
    Good.Effects,
    Good.Script,
    Good.Star,
    Genre.SciFi,
    Genre.Girlie,
    Genre.Action
]

// In the order chosen: the one chosen longest ago is the first to be kept after all, so that any
// choice can be reached.
export type Thrown = readonly Item[]

export function stockOf(thrown: Thrown): SomeStock {
    const stock: SomeStock = {}
    for (const item of thrown) stock[item] = (stock[item] ?? 0) + 1
    return stock
}

export function defaultThrown(schedule: Stock, count: number): Thrown {
    return LEAST_WORTH_FIRST.flatMap((item) =>
        Array.from({ length: schedule[item] }, () => item)
    ).slice(0, count)
}

export function isThrowOf(schedule: Stock, thrown: Thrown, count: number): boolean {
    const stock = stockOf(thrown)
    return (
        countItems(stock) === count && ITEMS.every((item) => (stock[item] ?? 0) <= schedule[item])
    )
}

export function keepInstead(schedule: Stock, thrown: Thrown, kept: Item): Thrown {
    const stock = stockOf(thrown)
    const other = LEAST_WORTH_FIRST.find(
        (item) => item !== kept && schedule[item] > (stock[item] ?? 0)
    )
    return other ? [other, ...thrown.toSpliced(thrown.indexOf(kept), 1)] : thrown
}

export function throwInstead(thrown: Thrown, unwanted: Item): Thrown {
    return [...thrown.slice(1), unwanted]
}
