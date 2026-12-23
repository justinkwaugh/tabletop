import {
    roadAttackOrders,
    type AttackSite,
    type HydratedNapoleonsTriumphGameState,
    type ProjectedUnit
} from '@tabletop/napoleons-triumph'
import { copyOf } from './stateCopy.js'

/** Rule 10: the cavalry came earlier in the turn by a road that does not join the one its attack would take. */
export interface OtherRoad {
    /** The locales the road it came by goes on to. */
    cameBy: number[]
    neededLocale: number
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

/** For units with no road attack to make: whether the road they came by is what stops them. */
export function otherRoadTaken(
    state: HydratedNapoleonsTriumphGameState,
    site: AttackSite,
    units: readonly ProjectedUnit[]
): OtherRoad | undefined {
    const arrival = units.find((unit) => unit.arrivedByRoad)?.arrivedByRoad
    if (!arrival || !mayAttackFreeOfItsRoad(state, site, units)) {
        return undefined
    }
    return {
        cameBy: state.map
            .adjacentLocales(arrival.locale)
            .filter((next) => state.map.traceRoad(arrival, [next]).length > 0),
        neededLocale: state.map.approach(site.attackApproach).neighbour
    }
}
