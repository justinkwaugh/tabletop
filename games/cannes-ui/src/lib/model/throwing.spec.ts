// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { emptyStock, Genre, Good, type Item, type Stock } from '@tabletop/cannes'
import { defaultThrown, isThrowOf, keepInstead, stockOf, throwInstead } from './throwing.js'

const week: Stock = { ...emptyStock(), chip: 2, people: 3, star: 1, action: 1 }

describe('throwing away what does not fit the week', () => {
    it('starts with the goods that took the least work', () => {
        expect(stockOf(defaultThrown(week, 2))).toEqual({ chip: 2 })
        expect(stockOf(defaultThrown(week, 4))).toEqual({ chip: 2, people: 2 })
    })

    it('keeps the number right when the player chooses otherwise', () => {
        const kept = keepInstead(week, defaultThrown(week, 2), Good.Chip)
        expect(stockOf(kept)).toEqual({ chip: 1, people: 1 })
        const without = throwInstead(kept, Good.Star)
        expect(stockOf(without)).toEqual({ chip: 1, star: 1 })
        expect(isThrowOf(week, without, 2)).toBe(true)
    })

    it('lets the player throw away any two things, movies too', () => {
        const stock: Stock = { ...emptyStock(), chip: 2, beer: 3, people: 1, star: 1, action: 1 }
        const kinds: Item[] = [Good.Chip, Good.Beer, Good.People, Good.Star, Genre.Action]
        for (const first of kinds) {
            for (const second of kinds) {
                const wanted = [first, second]
                if (!isThrowOf(stock, wanted, 2)) continue
                let thrown = defaultThrown(stock, 2)
                for (let press = 0; press < 4; press++) {
                    const missing = wanted.find(
                        (item) =>
                            (stockOf(thrown)[item] ?? 0) <
                            wanted.filter((other) => other === item).length
                    )
                    if (missing) thrown = throwInstead(thrown, missing)
                }
                expect(stockOf(thrown)).toEqual(stockOf(wanted))
            }
        }
    })

    it('does not outlast a change of the goods', () => {
        expect(isThrowOf(week, [Good.Chip, Good.Chip], 3)).toBe(false)
        expect(isThrowOf({ ...week, chip: 1 }, [Good.Chip, Good.Chip], 2)).toBe(false)
    })
})
