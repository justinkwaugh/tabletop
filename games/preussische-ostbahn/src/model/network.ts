import { assertExists } from '@tabletop/common'
import { SpaceKind, type OstbahnMap } from '../components/map.js'
import { railroadDefinition } from '../components/maps.js'
import {
    Ability,
    CITIES_PER_BONUS,
    RailroadId,
    SHARES_PER_RAILROAD
} from '../components/railroads.js'
import type { RailroadState } from './railroadState.js'

export function findRailroad(railroads: readonly RailroadState[], id: RailroadId): RailroadState {
    const railroad = railroads.find((candidate) => candidate.id === id)
    assertExists(railroad, `Unknown railroad ${id}`)
    return railroad
}

export function occupants(railroads: readonly RailroadState[], spaceId: string): RailroadId[] {
    return railroads
        .filter((railroad) => railroad.track.includes(spaceId))
        .map((railroad) => railroad.id)
}

export function cubesLeft(railroad: RailroadState): number {
    return railroadDefinition(railroad.id).track - railroad.track.length
}

export function unsoldShares(railroad: RailroadState): number {
    return SHARES_PER_RAILROAD - railroad.owners.length
}

export function homeSpaceId(railroad: RailroadState): string | undefined {
    return railroad.track[0]
}

export function cityIds(map: OstbahnMap, railroad: RailroadState): string[] {
    return railroad.track.filter((spaceId) => map.isCity(spaceId))
}

export function hasBuiltApproach(map: OstbahnMap, railroad: RailroadState): boolean {
    return railroad.track.some((spaceId) => map.space(spaceId).kind === SpaceKind.Approach)
}

export function railroadIncome(map: OstbahnMap, railroad: RailroadState): number {
    const values = cityIds(map, railroad).map((spaceId) => map.cityValue(spaceId))
    const total = values.reduce((sum, value) => sum + value, 0)
    switch (railroadDefinition(railroad.id).ability) {
        case Ability.DoubleCity:
            return total + Math.max(0, ...values)
        case Ability.CityBonus:
            return total + Math.floor(values.length / CITIES_PER_BONUS)
        default:
            return total
    }
}

export function paysDividends(railroad: RailroadState): boolean {
    const termini = railroadDefinition(railroad.id).termini ?? []
    return termini.every((spaceId) => railroad.track.includes(spaceId))
}

export function directConnections(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    id: RailroadId
): RailroadId[] {
    const cities = cityIds(map, findRailroad(railroads, id))
    return railroads
        .filter((other) => other.id !== id && cities.some((city) => other.track.includes(city)))
        .map((other) => other.id)
}

export function sharesHeld(railroad: RailroadState, playerId: string): number {
    return railroad.owners.filter((owner) => owner === playerId).length
}

export function playerIncome(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    playerId: string
): number {
    return railroads.reduce(
        (sum, railroad) => sum + sharesHeld(railroad, playerId) * railroadIncome(map, railroad),
        0
    )
}
