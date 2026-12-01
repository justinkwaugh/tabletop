import type { RevenueCenter, RouteBonus, RoutePayment } from './route.js'

export interface RouteRevenueStop extends RoutePayment {
    bonus: number
    /** What earned the stop's bonus, by the ids the title names. */
    bonusSourceIds?: readonly string[]
    companyStation: boolean
    /** Called at without counting toward the train's distance, as 18USA's rural junctions are. */
    uncounted?: true
    /** A tokened-out city the train runs through on its own allowance, which pays nothing. */
    blockedPass?: true
}

export type PaidConnectionBonus = {
    from: Readonly<Record<string, number>>
    to: Readonly<Record<string, number>>
    /** Where a location has several stops, the one of them that earns its amount. */
    nodeIds?: Readonly<Record<string, string>>
    /**
     * One route of a run earns the bonus, the one it is worth most to, as one train a turn doubles
     * an 1822 destination (§5.11.5). The bonus names its source.
     */
    oncePerRun?: true
    sourceId?: string
    arrowIds?: readonly string[]
    /** The destination counts only as a paid end of the route, such as a port it ends in. */
    destinationAtEnd?: true
    /**
     * Places the route must also stop at for the bonus, as 18USA's Great Northern pays $30 more
     * to the train that runs Seattle and Chicago besides Fargo and Helena (P17).
     */
    requires?: readonly string[]
}

/**
 * A bonus for running from a paid stop at one of `from` and extending the route, beyond its
 * counted stops, along track of its own to one of `to` (1833NE's interconnections).
 */
export type Interconnection = {
    from: readonly string[]
    to: readonly string[]
    amount: number
    sourceId?: string
    arrowIds?: readonly string[]
}

/**
 * A stop worth more by the best value among the route's other paying stops, such as a location
 * equal to the largest revenue on its route. ``ignoredLocationIds`` never count as that best value.
 */
export type BestStopBonus = {
    locationIds: readonly string[]
    ignoredLocationIds?: readonly string[]
    sourceId?: string
}

/**
 * A bonus by how many of the listed places one route stops at, as 1848's K-K bonus (§10.4).
 * ``amounts`` gives what a route earns for each count from none; a count past its end earns
 * its last. The amounts never fall as the count grows.
 */
export type StopCountBonus = {
    locationIds: readonly string[]
    amounts: readonly number[]
    sourceId?: string
}

export type RouteRevenuePolicy = {
    /** How many of the stops counting toward the train pay; stops it calls at uncounted always pay. */
    payingStopLimit?: number
    /**
     * The train may run through one tokened-out city, which then pays nothing, as 18USA's P19
     * switcher treats one city as plain track.
     */
    passesBlockedCity?: true
    requirePayingStation?: true
    connectionBonuses?: readonly PaidConnectionBonus[]
    interconnections?: readonly Interconnection[]
    stopCountBonus?: StopCountBonus
    /**
     * Bonuses count every stop the route runs from its first paid stop to its last, which are its
     * ends: stops an N/M train passes without paying stay on its route, those skipped off an
     * end do not (1833NE §6.66). Otherwise bonuses count only paid stops.
     */
    bonusesAlongRoute?: true
}

/** Where a route ends, and where its extension reaches, for bonuses that depend on them. */
export type RouteShape = {
    ends: readonly RevenueCenter[]
    extensionLocationId?: string
}

function isEnd(stop: RevenueCenter, shape: RouteShape | undefined): boolean {
    return (
        !shape ||
        shape.ends.some((end) => end.locationId === stop.locationId && end.nodeId === stop.nodeId)
    )
}

function bonusSources(
    sourceId: string | undefined,
    arrowIds: readonly string[] | undefined
): Pick<RouteBonus, 'sourceIds' | 'arrowIds'> {
    return {
        ...(sourceId ? { sourceIds: [sourceId] } : {}),
        ...(arrowIds?.length ? { arrowIds: [...arrowIds] } : {})
    }
}

/** The best interconnection a route's paid stops and extension earn; one per route. */
export function routeInterconnectionBonus(
    stops: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape: RouteShape | undefined
): RouteBonus | undefined {
    const destination = shape?.extensionLocationId
    if (!destination) return undefined
    return (policy.interconnections ?? []).reduce<RouteBonus | undefined>(
        (best, interconnection) =>
            interconnection.amount > 0 &&
            interconnection.to.includes(destination) &&
            stops.some((stop) => interconnection.from.includes(stop.locationId)) &&
            (!best || interconnection.amount > best.amount)
                ? {
                      locationId: destination,
                      amount: interconnection.amount,
                      ...bonusSources(interconnection.sourceId, interconnection.arrowIds)
                  }
                : best,
        undefined
    )
}

export function routeConnectionBonuses(
    stops: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): RouteBonus[] {
    return (policy.connectionBonuses ?? []).flatMap(
        ({ from, to, nodeIds, sourceId, arrowIds, destinationAtEnd, requires }) => {
            if (
                requires?.some(
                    (locationId) => !stops.some((stop) => stop.locationId === locationId)
                )
            )
                return []
            const best = (values: Readonly<Record<string, number>>, atEnd?: true) =>
                stops.reduce<RouteBonus | undefined>((selected, stop) => {
                    if (atEnd && !isEnd(stop, shape)) return selected
                    const nodeId = nodeIds?.[stop.locationId]
                    if (nodeId !== undefined && nodeId !== stop.nodeId) return selected
                    const amount = values[stop.locationId]
                    return amount !== undefined && (!selected || amount > selected.amount)
                        ? {
                              locationId: stop.locationId,
                              amount,
                              ...bonusSources(sourceId, arrowIds)
                          }
                        : selected
                }, undefined)
            const origin = best(from)
            const destination = best(to, destinationAtEnd)
            return origin && destination
                ? [origin, destination].filter((bonus) => bonus.amount > 0)
                : []
        }
    )
}

/** What a stop count bonus pays for the listed places among the route's stops, at the last of them. */
export function routeStopCountBonus(
    stops: readonly RouteRevenueStop[],
    bonus: StopCountBonus | undefined
): RouteBonus | undefined {
    if (!bonus) return undefined
    const listed = stops.filter((stop) => bonus.locationIds.includes(stop.locationId))
    const counted = new Set(listed.map((stop) => stop.locationId)).size
    const amount = bonus.amounts[Math.min(counted, bonus.amounts.length - 1)] ?? 0
    const last = listed.at(-1)
    return last && amount > 0
        ? { locationId: last.locationId, amount, ...bonusSources(bonus.sourceId, undefined) }
        : undefined
}

/**
 * Every bonus a route's paid stops earn: its connection bonuses, its stop count bonus and its
 * interconnection.
 */
export function routeStopBonuses(
    stops: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): RouteBonus[] {
    const interconnection = routeInterconnectionBonus(stops, policy, shape)
    const counted = routeStopCountBonus(stops, policy.stopCountBonus)
    return [
        ...routeConnectionBonuses(stops, policy, shape),
        ...(counted ? [counted] : []),
        ...(interconnection ? [interconnection] : [])
    ]
}

/** The stops and ends a route's bonuses count, given the stops it is paid for. */
export function bonusRoute(
    visits: readonly RouteRevenueStop[],
    paid: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): { stops: readonly RouteRevenueStop[]; shape?: RouteShape } {
    if (!policy.bonusesAlongRoute || !paid.length)
        return { stops: paid, ...(shape ? { shape } : {}) }
    const first = visits.indexOf(paid[0])
    const last = visits.indexOf(paid[paid.length - 1])
    const stops = visits.slice(first, last + 1)
    return {
        stops,
        shape: { ...shape, ends: [stops[0], stops[stops.length - 1]] }
    }
}

export function routeBestStopBonuses(
    stops: readonly RouteRevenueStop[],
    bonuses: readonly BestStopBonus[]
): RouteBonus[] {
    return bonuses.flatMap(({ locationIds, ignoredLocationIds = [], sourceId }) => {
        const stop = stops.find((stop) => locationIds.includes(stop.locationId))
        if (!stop) return []
        const amount = Math.max(
            0,
            ...stops
                .filter(
                    (other) =>
                        !locationIds.includes(other.locationId) &&
                        !ignoredLocationIds.includes(other.locationId)
                )
                .map((other) => other.amount)
        )
        return amount > 0
            ? [
                  {
                      locationId: stop.locationId,
                      amount,
                      ...(sourceId ? { sourceIds: [sourceId] } : {})
                  }
              ]
            : []
    })
}

export function payingRouteStops(
    visits: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): readonly RouteRevenueStop[] {
    // The limit chooses among the stops that count toward the train; the others always pay, and a
    // city run through on the train's own allowance never does.
    const paying = visits.filter((stop) => !stop.blockedPass)
    const counted = paying.filter((stop) => !stop.uncounted)
    const count = policy.payingStopLimit ?? counted.length
    if (counted.length <= count) return paying
    let best: readonly RouteRevenueStop[] = []
    let revenue = -1
    const requiresStation =
        policy.requirePayingStation && visits.some((stop) => stop.companyStation)
    function select(chosen: RouteRevenueStop[], start: number): void {
        if (chosen.length === count) {
            const stops = paying.filter((stop) => stop.uncounted || chosen.includes(stop))
            if (requiresStation && !stops.some((stop) => stop.companyStation)) return
            const route = bonusRoute(visits, stops, policy, shape)
            const value =
                stops.reduce((sum, stop) => sum + stop.amount + stop.bonus, 0) +
                routeStopBonuses(route.stops, policy, route.shape).reduce(
                    (sum, bonus) => sum + bonus.amount,
                    0
                )
            if (value > revenue) {
                best = stops
                revenue = value
            }
            return
        }
        for (let i = start; i <= counted.length - (count - chosen.length); i++)
            select([...chosen, counted[i]], i + 1)
    }
    select([], 0)
    return best
}
