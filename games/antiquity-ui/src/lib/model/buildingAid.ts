import {
    BUILDINGS,
    BuildingType,
    CITY_COST,
    HOUSE_NUMBERS,
    INN_COST,
    MAX_CITIES,
    PRODUCER_KINDS,
    ProducerKind,
    costOf,
    houseCost,
    isLimitedBuilding,
    mayBeFree,
    producerCost,
    relaxedCost,
    type Cost,
    type HydratedAntiquityGameState,
    type HydratedAntiquityPlayerState
} from '@tabletop/antiquity'
import type { Settlement } from '$lib/map/landShapes.js'

export type AidBuilding = {
    building: BuildingType
    cost: Cost
    built: number
    mayBuildAnother: boolean
    left?: number
}

export type AidSettlement = {
    kind: Settlement
    cost: Cost
    built: number
    mayBuildAnother: boolean
}

export type AidProducer = {
    kind: ProducerKind
    cost: Cost
    seeded: boolean
    freeSeedEachRound: boolean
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

export function aidSettlements(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState | undefined
): AidSettlement[] {
    const estate = player?.cities
    const cities = estate?.cityIds.length ?? 0
    const inns = state.countryside.inns.filter(({ playerId }) => playerId === player?.playerId)
    return [
        { kind: 'inn', cost: INN_COST, built: inns.length, mayBuildAnother: true },
        {
            kind: 'city',
            cost: estate ? relaxedCost(estate, CITY_COST) : CITY_COST,
            built: cities,
            mayBuildAnother: cities < MAX_CITIES
        }
    ]
}

export function aidProducers(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState | undefined
): AidProducer[] {
    const sparesSeed = player?.cities.works(BuildingType.Biology) ?? false
    const fisheriesLeft = state.countryside.fisheriesLeft()
    return PRODUCER_KINDS.map((kind) => {
        const seeded = kind === ProducerKind.Farm
        const limited = kind === ProducerKind.Fishery
        return {
            kind,
            cost: producerCost(kind),
            seeded,
            freeSeedEachRound: seeded && sparesSeed,
            mayBuildAnother: !limited || fisheriesLeft > 0,
            ...(limited ? { left: fisheriesLeft } : {})
        }
    })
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
