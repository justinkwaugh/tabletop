import { BuildingType } from '../components/buildings.js'
import { noGoods, type GoodCounts } from '../components/goods.js'
import type { Building, HydratedEstate } from '../model/estate.js'
import type { PlacedTile } from '../model/map.js'
import { HydratedCountryside } from '../model/countryside.js'

export function goods(some: Partial<GoodCounts>): GoodCounts {
    return { ...noGoods(), ...some }
}

type Spot = Partial<Pick<Building, 'turn' | 'manned' | 'size' | 'saint' | 'house' | 'cityId'>>

export function put(
    estate: HydratedEstate,
    type: BuildingType,
    x: number,
    y: number,
    spot: Spot = {}
): Building {
    const { house, size, saint } = spot
    const building: Building = {
        id: estate.newBuildingId(type, house),
        type,
        x,
        y,
        cityId: spot.cityId ?? estate.cityIds[0],
        turn: spot.turn ?? 0,
        manned: spot.manned ?? false,
        ...(house === undefined ? {} : { house }),
        ...(size ? { size } : {}),
        ...(saint ? { saint } : {})
    }
    const problem = estate.placementProblem(building, building)
    if (problem) throw Error(`${type} at ${x},${y}: ${problem}`)
    estate.buildings.push(building)
    return building
}

export function countrysideOf(tiles: PlacedTile[]): HydratedCountryside {
    return new HydratedCountryside({
        tiles,
        cities: [],
        inns: [],
        producers: [],
        producersBuilt: 0,
        cleared: [],
        polluted: [],
        counters: [],
        ranges: []
    })
}
