import type { GrowthState } from './economy.js'

export const GROWTH_DIE_SIDES = 6

// Two dice read as tens then units pick the growth chart's row.
export function growthRoll([tens, units]: readonly [number, number]): number {
    return tens * 10 + units
}

// The row's primary city grows unless it has grown, else its secondary; undefined when both
// have grown.
export function rolledCity(state: GrowthState, roll: number): string | undefined {
    const row = state.map.growthRow(roll)
    return [row.primaryId, row.secondaryId].find((cityId) => !state.grown.includes(cityId))
}

// With both of the row's cities grown, any primary city on the chart that has not grown may
// grow; once every primary has grown, any secondary that has not.
export function growthChoices(state: GrowthState): string[] {
    const ungrown = (cityIds: readonly string[]) =>
        [...new Set(cityIds)].filter((cityId) => !state.grown.includes(cityId))
    const primaries = ungrown(state.map.growthChart.map((row) => row.primaryId))
    return primaries.length > 0
        ? primaries
        : ungrown(state.map.growthChart.map((row) => row.secondaryId))
}
