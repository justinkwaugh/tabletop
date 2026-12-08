import { describe, expect, it } from 'vitest'
import { RailroadId } from '../maps/types.js'
import { built, fixtureMap } from '../testing/state.js'
import {
    cityIncome,
    dividendPerShare,
    finalPayoffPerShare,
    growthIncomeGains,
    linkIncome,
    minimumBid,
    railroadIncome
} from './economy.js'

const { CRIP, ATSF } = RailroadId

function economyState(grown: string[] = []) {
    return {
        map: fixtureMap,
        grown,
        track: [...built(CRIP, 'ash-birch', 'birch-cedar', 'cedar-elm'), ...built(ATSF, 'elm-fir')],
        westernBuilds: []
    }
}

describe('a city’s income', () => {
    it('is its base income until it grows, then its grown income', () => {
        expect(cityIncome(economyState(), 'cedar')).toBe(2)
        expect(cityIncome(economyState(['cedar']), 'cedar')).toBe(3)
    })
})

describe('a railroad’s income', () => {
    it('adds the incomes of both cities of every segment it has built', () => {
        expect(linkIncome(economyState(), 'birch-cedar')).toBe(1 + 2)
        expect(railroadIncome(economyState(), CRIP)).toBe(0 + 1 + (1 + 2) + (2 + 3))
    })

    it('counts a city once for every one of its segments touching it', () => {
        expect(railroadIncome(economyState(['cedar']), CRIP)).toBe(
            railroadIncome(economyState(), CRIP) + 2
        )
    })
})

describe('growth', () => {
    it('raises a $2 city to $3, adding $1 for each touching segment of each railroad', () => {
        expect(growthIncomeGains(economyState(), 'cedar')).toEqual([{ railroadId: CRIP, gain: 2 }])
        expect(growthIncomeGains(economyState(), 'elm')).toEqual([
            { railroadId: CRIP, gain: 1 },
            { railroadId: ATSF, gain: 1 }
        ])
    })

    it('raises nobody’s income at a city no railroad reaches', () => {
        expect(growthIncomeGains(economyState(), 'hazel')).toEqual([])
    })
})

describe('dividends', () => {
    it('pay income divided by five, rounded up, a share: $61 of income pays $13', () => {
        expect(dividendPerShare(61)).toBe(13)
        expect(dividendPerShare(60)).toBe(12)
        expect(dividendPerShare(0)).toBe(0)
    })
})

describe('the final payoff', () => {
    it('pays value plus income divided by the shares sold, rounded up, a share', () => {
        expect(finalPayoffPerShare(40, 13, 3)).toBe(18)
        expect(finalPayoffPerShare(100, 25, 5)).toBe(25)
    })
})

describe('the minimum bid', () => {
    it('is a fifth of the railroad’s value, and never less than $1', () => {
        expect(minimumBid(40)).toBe(8)
        expect(minimumBid(5)).toBe(1)
        expect(minimumBid(0)).toBe(1)
    })
})
