import {
    BuildingType,
    FORCED_LABOUR_TAKES,
    GRANARY_REDUCTION,
    GoodKind,
    isFood,
    pollutionBill,
    totalGoods,
    type HydratedAntiquityGameState,
    type HydratedAntiquityPlayerState
} from '@tabletop/antiquity'

export type Forecast = {
    held: number
    kept: number
    famine: number
    food: number
    granary: number
    graves: number
    pollution: number
}

// Takes food to be kept first, so the famine is never told worse than it need be.
export function forecast(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState
): Forecast {
    const estate = player.cities
    const held = totalGoods(estate.goods)
    const kept = Math.min(held, estate.storageRoom())
    const forced = estate.works(BuildingType.ForcedLabour)
    const harvested = state.countryside
        .producersOf(player.playerId)
        .filter(({ good }) => isFood(good))
        .reduce(
            (sum, { stock }) =>
                sum + (forced ? Math.min(FORCED_LABOUR_TAKES, stock.length) - 1 : 1),
            0
        )
    const food = Math.min(kept, totalGoods(estate.goods, GoodKind.Food)) + harvested
    const fountains = (player.plan?.built() ?? []).filter(
        ({ type }) => type === BuildingType.Fountain
    ).length
    const famine = Math.max(0, state.famine - fountains)
    const granary = estate.works(BuildingType.Granary) ? GRANARY_REDUCTION : 0
    return {
        held,
        kept,
        famine,
        food,
        granary,
        graves: Math.max(0, famine - food - granary),
        pollution: pollutionBill(player).total
    }
}
