import * as Type from 'typebox'
import { RAILROADS, SHARES_PER_RAILROAD } from './railroads.js'
import { railroadLinkIds, type TrackState } from './track.js'
import { RailroadId } from '../maps/types.js'

export type GrowthState = TrackState & { grown: readonly string[] }

export function cityIncome(state: GrowthState, cityId: string): number {
    const city = state.map.city(cityId)
    return state.grown.includes(cityId) ? city.grownIncome : city.baseIncome
}

export function linkIncome(state: GrowthState, linkId: string): number {
    const [a, b] = state.map.link(linkId).ends
    return cityIncome(state, a) + cityIncome(state, b)
}

export function railroadIncome(state: GrowthState, railroadId: RailroadId): number {
    return railroadLinkIds(state, railroadId).reduce(
        (sum, linkId) => sum + linkIncome(state, linkId),
        0
    )
}

export type IncomeGain = Type.Static<typeof IncomeGain>
export const IncomeGain = Type.Object({
    railroadId: Type.Enum(RailroadId),
    gain: Type.Number()
})

// What a city growing adds to the income of each railroad serving it: its step up, once for
// every segment of the railroad touching it.
export function growthIncomeGains(state: GrowthState, cityId: string): IncomeGain[] {
    const city = state.map.city(cityId)
    const step = city.grownIncome - city.baseIncome
    return RAILROADS.map((railroad) => ({
        railroadId: railroad.id,
        gain:
            step *
            railroadLinkIds(state, railroad.id).filter((linkId) =>
                state.map.link(linkId).ends.includes(cityId)
            ).length
    })).filter((entry) => entry.gain > 0)
}

export function dividendPerShare(income: number): number {
    return Math.ceil(income / SHARES_PER_RAILROAD)
}

export function finalPayoffPerShare(value: number, income: number, sharesSold: number): number {
    return sharesSold === 0 ? 0 : Math.ceil((value + income) / sharesSold)
}

// Every auction starts at a fifth of the railroad's value, and a share is never sold for
// nothing: a railroad still worth nothing starts at $1.
export const SMALLEST_BID = 1

export function minimumBid(value: number): number {
    return Math.max(SMALLEST_BID, Math.ceil(value / SHARES_PER_RAILROAD))
}
