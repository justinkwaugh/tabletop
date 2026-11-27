import { Color, assertExists } from '@tabletop/common'
import {
    BALTIMORE,
    FORT_WAYNE,
    HexKind,
    NEW_YORK,
    PHILADELPHIA,
    WASHINGTON,
    mapHex,
    type HexId
} from './map.js'

export enum RailroadId {
    PA = 'PA',
    BO = 'BO',
    NYC = 'NYC',
    CO = 'CO',
    Wabash = 'Wabash'
}

export type RailroadDefinition = {
    id: RailroadId
    name: string
    abbreviation: string
    color: Color
    startHexId: HexId
    startIncome: number
    shares: number
    cubes: number
}

export const MAX_TRACK_PER_EXPANSION = 3

const START_CUBE_AND_INCOME_MARKER = 2
const WABASH_INCOME_WITH_FORT_WAYNE_DEVELOPED = 3

export const RAILROADS: readonly RailroadDefinition[] = [
    {
        id: RailroadId.PA,
        name: 'Pennsylvania',
        abbreviation: 'PA',
        color: Color.Red,
        startHexId: PHILADELPHIA,
        startIncome: 7,
        shares: 3,
        cubes: 21
    },
    {
        id: RailroadId.BO,
        name: 'Baltimore & Ohio',
        abbreviation: 'B&O',
        color: Color.Blue,
        startHexId: BALTIMORE,
        startIncome: 6,
        shares: 4,
        cubes: 23
    },
    {
        id: RailroadId.NYC,
        name: 'New York Central',
        abbreviation: 'NYC',
        color: Color.Green,
        startHexId: NEW_YORK,
        startIncome: 8,
        shares: 5,
        cubes: 25
    },
    {
        id: RailroadId.CO,
        name: 'Chesapeake & Ohio',
        abbreviation: 'C&O',
        color: Color.Yellow,
        startHexId: WASHINGTON,
        startIncome: 5,
        shares: 6,
        cubes: 27
    },
    {
        id: RailroadId.Wabash,
        name: 'Wabash',
        abbreviation: 'Wabash',
        color: Color.Black,
        startHexId: FORT_WAYNE,
        startIncome: 1,
        shares: 2,
        cubes: 12
    }
]

export const RAILROAD_IDS: readonly RailroadId[] = RAILROADS.map((railroad) => railroad.id)

export const EASTERN_RAILROAD_IDS: readonly RailroadId[] = RAILROAD_IDS.filter(
    (id) => id !== RailroadId.Wabash
)

export const OPENING_AUCTION_ORDER: readonly RailroadId[] = [
    RailroadId.PA,
    RailroadId.BO,
    RailroadId.CO,
    RailroadId.NYC
]

export function railroadDefinition(id: RailroadId): RailroadDefinition {
    const definition = RAILROADS.find((railroad) => railroad.id === id)
    assertExists(definition, `Unknown railroad ${id}`)
    return definition
}

// Fort Wayne, where the Wabash opens, is a city any railroad may enter (Wabash opens).
export function startCityRailroad(hexId: HexId): RailroadId | undefined {
    if (mapHex(hexId).kind !== HexKind.StartCity) {
        return undefined
    }
    return RAILROADS.find((railroad) => railroad.startHexId === hexId)?.id
}

export function buildableCubes(id: RailroadId): number {
    return railroadDefinition(id).cubes - START_CUBE_AND_INCOME_MARKER
}

export function wabashOpeningIncome(fortWayneDeveloped: boolean): number {
    return fortWayneDeveloped
        ? WABASH_INCOME_WITH_FORT_WAYNE_DEVELOPED
        : railroadDefinition(RailroadId.Wabash).startIncome
}
