import {
    roadAttackOrders,
    type AttackSite,
    type HydratedNapoleonsTriumphGameState,
    type ProjectedUnit
} from '@tabletop/napoleons-triumph'
import { copyOf } from './stateCopy.js'

/** Rule 10: a road move earlier in the turn brought the cavalry by a road that does not join the one its attack would take. */
export interface OtherRoad {
    /** The locales the road it came by goes on to. */
    cameBy: number[]
    needed: number
}

function mayAttackFreeOfItsRoad(
    state: HydratedNapoleonsTriumphGameState,
    site: AttackSite,
    units: readonly ProjectedUnit[]
): boolean {
    const freed = copyOf(state)
    const riders = units.map((unit) => freed.unit(unit.id))
    for (const rider of riders) {
        rider.arrivedByRoad = undefined
    }
    return roadAttackOrders(freed, site, riders).length > 0
}

export function otherRoadTaken(
    state: HydratedNapoleonsTriumphGameState,
    site: AttackSite,
    units: readonly ProjectedUnit[]
): OtherRoad | undefined {
    const arrival = units.find((unit) => unit.arrivedByRoad)?.arrivedByRoad
    if (
        !arrival ||
        roadAttackOrders(state, site, units).length > 0 ||
        !mayAttackFreeOfItsRoad(state, site, units)
    ) {
        return undefined
    }
    return {
        cameBy: state.map
            .adjacentLocales(arrival.locale)
            .filter((next) => state.map.traceRoad(arrival, [next]).length > 0),
        needed: state.map.approach(site.attackApproach).neighbour
    }
}
