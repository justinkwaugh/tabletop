import { SpaceKind, TERRAIN_COST, Terrain, type OstbahnMap } from '../components/map.js'
import { maxTrackPerExpansion, railroadDefinition } from '../components/maps.js'
import { Ability, EXPANSION_SPENDING_LIMIT, RailroadId } from '../components/railroads.js'
import { cubesLeft, findRailroad, occupants } from './network.js'
import type { RailroadState } from './railroadState.js'

export type ExpansionTally = {
    built: number
    spent: number
    freeRuralCost: number
}

export const FRESH_EXPANSION: ExpansionTally = { built: 0, spent: 0, freeRuralCost: 0 }

export function isRural(map: OstbahnMap, spaceId: string): boolean {
    return map.space(spaceId).kind === SpaceKind.Rural
}

function abilityAdjustment(ability: Ability | undefined, terrain: Terrain): number {
    switch (ability) {
        case Ability.CheaperTrack:
            return -1
        case Ability.CheaperRoughTrack:
            return terrain === Terrain.Plains ? 0 : -1
        case Ability.DearerTrack:
            return 1
        default:
            return 0
    }
}

export function entryCost(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    railroadId: RailroadId,
    spaceId: string
): number {
    const space = map.space(spaceId)
    const ability = railroadDefinition(railroadId).ability
    const penalty =
        space.kind === SpaceKind.City && ability !== Ability.NoCityPenalty
            ? occupants(railroads, spaceId).filter((id) => id !== railroadId).length
            : 0
    const cost = TERRAIN_COST[space.terrain] + penalty
    return Math.max(0, cost + abilityAdjustment(ability, space.terrain))
}

export function hasRoom(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    spaceId: string
): boolean {
    return occupants(railroads, spaceId).length < map.capacity(spaceId)
}

export function canEnter(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    network: readonly string[],
    spaceId: string
): boolean {
    if (!map.isSpace(spaceId) || network.includes(spaceId)) {
        return false
    }
    if (!map.neighbors(spaceId).some((neighbor) => network.includes(neighbor))) {
        return false
    }
    if (!hasRoom(map, railroads, spaceId)) {
        return false
    }
    return (
        map.space(spaceId).kind !== SpaceKind.Approach ||
        !network.some((built) => map.space(built).kind === SpaceKind.Approach)
    )
}

// The free rural track is always the railroad's dearest one this Expansion, whatever order it
// builds in: each rural track is charged so that the running total never includes that one.
export function trackCharge(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    railroadId: RailroadId,
    spaceId: string,
    tally: ExpansionTally
): number {
    const cost = entryCost(map, railroads, railroadId, spaceId)
    if (railroadDefinition(railroadId).ability !== Ability.FreeRural || !isRural(map, spaceId)) {
        return cost
    }
    return cost > tally.freeRuralCost ? tally.freeRuralCost : cost
}

export function canBuild(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    railroadId: RailroadId,
    spaceId: string,
    tally: ExpansionTally
): boolean {
    const railroad = findRailroad(railroads, railroadId)
    if (tally.built >= maxTrackPerExpansion(railroadId) || cubesLeft(railroad) === 0) {
        return false
    }
    if (!canEnter(map, railroads, railroad.track, spaceId)) {
        return false
    }
    const charge = trackCharge(map, railroads, railroadId, spaceId, tally)
    if (charge > railroad.treasury) {
        return false
    }
    return (
        railroadDefinition(railroadId).ability !== Ability.FiveDollarMax ||
        tally.spent + charge <= EXPANSION_SPENDING_LIMIT
    )
}

export function buildChoices(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    railroadId: RailroadId,
    tally: ExpansionTally
): string[] {
    const network = findRailroad(railroads, railroadId).track
    const frontier = new Set(network.flatMap((spaceId) => map.neighbors(spaceId)))
    return [...frontier].filter((spaceId) => canBuild(map, railroads, railroadId, spaceId, tally))
}

export function canExpand(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    railroadId: RailroadId
): boolean {
    return buildChoices(map, railroads, railroadId, FRESH_EXPANSION).length > 0
}

export function tallyAfter(
    map: OstbahnMap,
    railroads: readonly RailroadState[],
    railroadId: RailroadId,
    spaceId: string,
    tally: ExpansionTally
): ExpansionTally {
    const charge = trackCharge(map, railroads, railroadId, spaceId, tally)
    const rural =
        railroadDefinition(railroadId).ability === Ability.FreeRural && isRural(map, spaceId)
    return {
        built: tally.built + 1,
        spent: tally.spent + charge,
        freeRuralCost: rural
            ? Math.max(tally.freeRuralCost, entryCost(map, railroads, railroadId, spaceId))
            : tally.freeRuralCost
    }
}
