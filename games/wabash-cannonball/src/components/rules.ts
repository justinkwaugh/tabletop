import { assert, assertExists } from '@tabletop/common'
import { DETROIT, PITTSBURGH, WHEELING, type HexId } from './map.js'

export enum Decision {
    Capitalization = 'Capitalization',
    Development = 'Development',
    Expansion = 'Expansion'
}

export const DECISIONS: readonly Decision[] = [
    Decision.Capitalization,
    Decision.Development,
    Decision.Expansion
]

export const DECISION_STEPS_TO_END: Readonly<Record<Decision, number>> = {
    [Decision.Capitalization]: 3,
    [Decision.Development]: 4,
    [Decision.Expansion]: 5
}

export const INDUSTRIAL_CITIES = [DETROIT, WHEELING, PITTSBURGH] as const
export type IndustrialCity = (typeof INDUSTRIAL_CITIES)[number]

export const INDUSTRIAL_CITY_TRACKS: Readonly<Record<IndustrialCity, readonly number[]>> = {
    [DETROIT]: [1, 2, 3, 4, 5, 6, 7, 8],
    [WHEELING]: [3, 4, 5, 6],
    [PITTSBURGH]: [4, 6, 8]
}

export const DEVELOPMENT_CUBES = 20

export const MINE_INCOME = 1
export const MINE_DEVELOPMENT_GAIN = 2
export const TIMBER_DEVELOPMENT_PAYMENT = 2

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
const STARTING_CASH_TO_SHARE = 120

// Setup: each player starts with $120 divided by the number of players.
export function startingCash(playerCount: number): number {
    assert(
        playerCount >= MIN_PLAYERS && playerCount <= MAX_PLAYERS,
        `Wabash Cannonball has no setup for ${playerCount} players`
    )
    return STARTING_CASH_TO_SHARE / playerCount
}

// Development: an industrial city pays the value of its box on its track.
export function industrialIncome(city: IndustrialCity, step: number): number {
    const income = INDUSTRIAL_CITY_TRACKS[city][step]
    assertExists(income, `${city} has no step ${step}`)
    return income
}

export function industrialCityAt(hexId: HexId): IndustrialCity {
    const city = INDUSTRIAL_CITIES.find((candidate) => candidate === hexId)
    assertExists(city, `${hexId} is no industrial city`)
    return city
}
