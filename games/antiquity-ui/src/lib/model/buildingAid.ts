import {
    BUILDINGS,
    BuildingType,
    HOUSE_NUMBERS,
    costOf,
    houseCost,
    isLimitedBuilding,
    mayBeFree,
    type Cost,
    type HydratedAntiquityGameState,
    type HydratedAntiquityPlayerState
} from '@tabletop/antiquity'

export type AidBuilding = {
    building: BuildingType
    cost: Cost
    built: number
    mayBuildAnother: boolean
    left?: number
}

export type AidHouse = { house: number; cost: Cost; built: boolean }

export function aidBuilding(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState | undefined,
    building: BuildingType
): AidBuilding {
    const estate = player?.cities
    const left = player ? state.supplyFor(player, building) : state.supplyLeft(building)
    return {
        building,
        cost: estate ? costOf(estate, { building }) : BUILDINGS[building].cost,
        built: estate?.ofType(building).length ?? 0,
        mayBuildAnother: left > 0 && (estate?.mayStillBuild(building) ?? true),
        ...(isLimitedBuilding(building) ? { left } : {})
    }
}

export function aidHouses(player: HydratedAntiquityPlayerState | undefined): AidHouse[] {
    if (!player) {
        return HOUSE_NUMBERS.map((house) => ({ house, cost: houseCost(house), built: false }))
    }
    const { cities: estate, plan } = player
    const standing = estate.houseNumbers()
    return HOUSE_NUMBERS.map((house) => {
        const built = standing.includes(house)
        const free = !built && mayBeFree(estate, plan?.freeHousesBelow ?? [], house)
        const choice = { building: BuildingType.House, house, ...(free ? { free } : {}) }
        return { house, cost: costOf(estate, choice), built }
    })
}
