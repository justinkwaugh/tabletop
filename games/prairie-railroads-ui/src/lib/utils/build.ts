import {
    DOUBLE_LINK_COST,
    LINK_COST,
    type HydratedPrairieGameState,
    type PrairieMap,
    type RailroadId
} from '@tabletop/prairie-railroads'

export type BuildPrice = { label: string; cost: number }

// The prices of the builds the railroad may make: a drawn Construct Track lays one segment
// only, with no Western Build.
export function buildPrices(
    state: HydratedPrairieGameState,
    railroadId: RailroadId,
    singleOnly: boolean
): BuildPrice[] {
    const prices: BuildPrice[] = []
    if (state.singleBuilds(railroadId).length > 0) {
        prices.push({ label: '1 segment', cost: LINK_COST })
    }
    if (!singleOnly && state.doubleBuilds(railroadId).length > 0) {
        prices.push({ label: '2 segments', cost: DOUBLE_LINK_COST })
    }
    if (!singleOnly && state.westernBuildOptions(railroadId).length > 0) {
        prices.push({ label: 'Western Build', cost: state.westernBuildCost() })
    }
    return prices
}

export type LinkChip = { linkId: string; gain: number }

// What each lit segment would add to its railroad's income.
export function linkChips(state: HydratedPrairieGameState, linkIds: readonly string[]): LinkChip[] {
    return linkIds.map((linkId) => ({ linkId, gain: state.buildIncomeGain(linkId) }))
}

export function linkName(map: PrairieMap, linkId: string): string {
    return map
        .link(linkId)
        .ends.map((cityId) => map.city(cityId).name)
        .join('–')
}
