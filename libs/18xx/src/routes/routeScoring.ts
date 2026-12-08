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

function matchesBonusNode(bonus: PaidConnectionBonus, stop: RouteRevenueStop): boolean {
    const nodeId = bonus.nodeIds?.[stop.locationId]
    return nodeId === undefined || nodeId === stop.nodeId
}

function isBonusDestination(
    bonus: PaidConnectionBonus,
    stop: RouteRevenueStop,
    alongRoute: boolean,
    shape: RouteShape | undefined
): boolean {
    return (
        (alongRoute || !bonus.destinationAtEnd || isEnd(stop, shape)) &&
        matchesBonusNode(bonus, stop) &&
        bonus.to[stop.locationId] !== undefined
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
    return (policy.connectionBonuses ?? []).flatMap((bonus) => {
        const { from, to, sourceId, arrowIds, destinationAtEnd, requires } = bonus
        if (requires?.some((locationId) => !stops.some((stop) => stop.locationId === locationId)))
            return []
        const best = (values: Readonly<Record<string, number>>, atEnd?: true) =>
            stops.reduce<RouteBonus | undefined>((selected, stop) => {
                if (atEnd && !isEnd(stop, shape)) return selected
                if (!matchesBonusNode(bonus, stop)) return selected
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
            ? [origin, destination].filter((entry) => entry.amount > 0)
            : []
    })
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
        const stop = stops.find((entry) => locationIds.includes(entry.locationId))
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

type IndexedStop = {
    idx: number
    stop: RouteRevenueStop
    rev: number
}

type ActiveBonuses = {
    activeConnections: readonly PaidConnectionBonus[]
    activeInterconnections: readonly Interconnection[]
    stopCountBonus: StopCountBonus | undefined
    hasStopCountBonus: boolean
    maxBonusBound: number
}

type BestSelection = {
    stops: readonly RouteRevenueStop[]
    value: number
}

function compareByRevenue(a: IndexedStop, b: IndexedStop): number {
    return b.rev - a.rev || a.idx - b.idx
}

function stopBonusAmount(
    stops: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): number {
    return routeStopBonuses(stops, policy, shape).reduce((sum, bonus) => sum + bonus.amount, 0)
}

function selectTopK(
    sorted: readonly IndexedStop[],
    k: number,
    needStation: boolean,
    filter?: (entry: IndexedStop) => boolean
): { sum: number; picked: IndexedStop[] } | undefined {
    if (k === 0) return needStation ? undefined : { sum: 0, picked: [] }
    const picked: IndexedStop[] = []
    let sum = 0
    let hasStation = !needStation
    for (const entry of sorted) {
        if (filter && !filter(entry)) continue
        if (picked.length < k) {
            picked.push(entry)
            sum += entry.rev
            if (entry.stop.companyStation) hasStation = true
            if (picked.length === k && hasStation) return { sum, picked }
        } else if (entry.stop.companyStation) {
            const removed = picked.pop()
            if (!removed) return undefined
            picked.push(entry)
            return { sum: sum - removed.rev + entry.rev, picked }
        }
    }
    return undefined
}

function buildPaidStops(
    paying: readonly RouteRevenueStop[],
    picked: readonly IndexedStop[]
): RouteRevenueStop[] {
    const chosen = new Set(picked.map((entry) => entry.idx))
    return paying.filter((stop, idx) => stop.uncounted || chosen.has(idx))
}

function findActiveBonuses(
    bonusPool: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): ActiveBonuses {
    const alongRoute = Boolean(policy.bonusesAlongRoute)
    const activeConnections = (policy.connectionBonuses ?? []).filter((bonus) => {
        if (bonus.requires?.some((loc) => !bonusPool.some((stop) => stop.locationId === loc)))
            return false
        const hasFrom = bonusPool.some(
            (stop) => matchesBonusNode(bonus, stop) && bonus.from[stop.locationId] !== undefined
        )
        const hasTo = bonusPool.some((stop) => isBonusDestination(bonus, stop, alongRoute, shape))
        return hasFrom && hasTo
    })
    const extensionLocationId = shape?.extensionLocationId
    const activeInterconnections =
        extensionLocationId !== undefined
            ? (policy.interconnections ?? []).filter(
                  (interconnection) =>
                      interconnection.amount > 0 &&
                      interconnection.to.includes(extensionLocationId) &&
                      bonusPool.some((stop) => interconnection.from.includes(stop.locationId))
              )
            : []
    const stopCountBonus = policy.stopCountBonus
    const hasStopCountBonus = Boolean(
        stopCountBonus &&
        stopCountBonus.amounts.some((amount) => amount > 0) &&
        bonusPool.some((stop) => stopCountBonus.locationIds.includes(stop.locationId))
    )

    let maxBonusBound = 0
    for (const bonus of activeConnections) {
        let maxFrom = 0
        let maxTo = 0
        for (const stop of bonusPool) {
            if (!matchesBonusNode(bonus, stop)) continue
            const fromAmount = bonus.from[stop.locationId]
            if (fromAmount !== undefined && fromAmount > maxFrom) maxFrom = fromAmount
            if (isBonusDestination(bonus, stop, alongRoute, shape)) {
                const toAmount = bonus.to[stop.locationId]
                if (toAmount !== undefined && toAmount > maxTo) maxTo = toAmount
            }
        }
        maxBonusBound += maxFrom + maxTo
    }
    if (activeInterconnections.length) {
        maxBonusBound += Math.max(...activeInterconnections.map((entry) => entry.amount))
    }
    if (hasStopCountBonus && stopCountBonus) {
        maxBonusBound += Math.max(0, ...stopCountBonus.amounts)
    }

    return {
        activeConnections,
        activeInterconnections,
        stopCountBonus,
        hasStopCountBonus,
        maxBonusBound
    }
}

function stopCountBonusAmount(bonus: StopCountBonus, locationCount: number): number {
    return locationCount > 0
        ? (bonus.amounts[Math.min(locationCount, bonus.amounts.length - 1)] ?? 0)
        : 0
}

function bestStopCountBonusNoStation(
    bonus: StopCountBonus,
    coveredLocations: ReadonlySet<string>,
    pool: readonly IndexedStop[],
    remaining: number
): { sum: number; picked: IndexedStop[] } {
    const listed = new Set(bonus.locationIds)
    const coveredCount = coveredLocations.size
    if (remaining === 0) {
        return { sum: stopCountBonusAmount(bonus, coveredCount), picked: [] }
    }
    const seen = new Set<string>()
    const representatives: IndexedStop[] = []
    const rest: IndexedStop[] = []
    for (const entry of pool) {
        const loc = entry.stop.locationId
        if (listed.has(loc) && !coveredLocations.has(loc) && !seen.has(loc)) {
            seen.add(loc)
            representatives.push(entry)
        } else {
            rest.push(entry)
        }
    }
    const repPrefix = new Array<number>(representatives.length + 1).fill(0)
    for (let i = 0; i < representatives.length; i++)
        repPrefix[i + 1] = repPrefix[i] + representatives[i].rev
    const restPrefix = new Array<number>(rest.length + 1).fill(0)
    for (let i = 0; i < rest.length; i++) restPrefix[i + 1] = restPrefix[i] + rest[i].rev

    const minReps = Math.max(0, remaining - rest.length)
    const maxReps = Math.min(remaining, representatives.length)
    let bestVal = -Infinity
    let bestK = minReps
    for (let k = minReps; k <= maxReps; k++) {
        const val =
            repPrefix[k] + restPrefix[remaining - k] + stopCountBonusAmount(bonus, coveredCount + k)
        if (val > bestVal) {
            bestVal = val
            bestK = k
        }
    }
    return {
        sum: bestVal,
        picked: [...representatives.slice(0, bestK), ...rest.slice(0, remaining - bestK)]
    }
}

function completeStopCountBonusPool(
    bonus: StopCountBonus,
    coveredLocations: ReadonlySet<string>,
    pool: readonly IndexedStop[],
    remaining: number,
    needStation: boolean
): { sum: number; picked: IndexedStop[] } | undefined {
    if (remaining === 0) {
        return needStation
            ? undefined
            : { sum: stopCountBonusAmount(bonus, coveredLocations.size), picked: [] }
    }
    if (!needStation) {
        return bestStopCountBonusNoStation(bonus, coveredLocations, pool, remaining)
    }

    const listed = new Set(bonus.locationIds)
    let best: { sum: number; picked: IndexedStop[] } | undefined
    let triedPlain = false
    const triedLocs = new Set<string>()
    for (let pos = 0; pos < pool.length; pos++) {
        const entry = pool[pos]
        if (!entry.stop.companyStation) continue
        const loc = entry.stop.locationId
        const isNewMarked = listed.has(loc) && !coveredLocations.has(loc)
        if (isNewMarked) {
            if (triedLocs.has(loc)) continue
            triedLocs.add(loc)
        } else {
            if (triedPlain) continue
            triedPlain = true
        }
        const nextCovered = new Set(coveredLocations)
        if (isNewMarked) nextCovered.add(loc)
        const subPool = [...pool.slice(0, pos), ...pool.slice(pos + 1)]
        const rest = bestStopCountBonusNoStation(bonus, nextCovered, subPool, remaining - 1)
        const sum = entry.rev + rest.sum
        if (!best || sum > best.sum) {
            best = { sum, picked: [entry, ...rest.picked] }
        }
    }
    return best
}

function solveBonusesAlongRoute(
    visits: readonly RouteRevenueStop[],
    paying: readonly RouteRevenueStop[],
    counted: readonly IndexedStop[],
    count: number,
    uncountedSum: number,
    uncountedStation: boolean,
    uncountedFirst: number | undefined,
    uncountedLast: number | undefined,
    requiresStation: boolean,
    greedyStopSum: number,
    policy: RouteRevenuePolicy,
    shape: RouteShape | undefined,
    best: BestSelection
): readonly RouteRevenueStop[] {
    const len = paying.length
    const countedPrefix = new Array<number>(len + 1).fill(0)
    for (let i = 0; i < len; i++) {
        countedPrefix[i + 1] = countedPrefix[i] + (paying[i].uncounted ? 0 : 1)
    }
    const leftMax = uncountedFirst ?? len - 1
    const rightMin = uncountedLast ?? 0
    for (let left = 0; left <= leftMax; left++) {
        const leftStop = paying[left]
        const pickLeft = !leftStop.uncounted
        const leftRev = pickLeft ? leftStop.amount + leftStop.bonus : 0
        const leftStation = uncountedStation || leftStop.companyStation
        for (let right = Math.max(rightMin, left); right < len; right++) {
            const rightStop = paying[right]
            const pickRight = right > left && !rightStop.uncounted
            const endPicks = (pickLeft ? 1 : 0) + (pickRight ? 1 : 0)
            if (endPicks > count) continue
            const remaining = count - endPicks
            const innerCounted =
                right > left + 1 ? countedPrefix[right] - countedPrefix[left + 1] : 0
            if (innerCounted < remaining) continue

            const route = bonusRoute(visits, [leftStop, rightStop], policy, shape)
            const bonusValue = stopBonusAmount(route.stops, policy, route.shape)
            if (greedyStopSum + bonusValue <= best.value) continue

            const need = requiresStation && !(leftStation || rightStop.companyStation)
            const inner = selectTopK(
                counted,
                remaining,
                need,
                (entry) => entry.idx > left && entry.idx < right
            )
            if (!inner) continue
            const rightRev = pickRight ? rightStop.amount + rightStop.bonus : 0
            const total = uncountedSum + leftRev + rightRev + inner.sum + bonusValue
            if (total > best.value) {
                const picked = [...inner.picked]
                if (pickLeft) picked.push({ idx: left, stop: leftStop, rev: leftRev })
                if (pickRight) picked.push({ idx: right, stop: rightStop, rev: rightRev })
                best.value = total
                best.stops = buildPaidStops(paying, picked)
            }
        }
    }
    return best.stops
}

function solveBonusesPaidOnly(
    paying: readonly RouteRevenueStop[],
    counted: readonly IndexedStop[],
    count: number,
    uncountedSum: number,
    uncountedStation: boolean,
    requiresStation: boolean,
    greedyStopSum: number,
    active: ActiveBonuses,
    policy: RouteRevenuePolicy,
    shape: RouteShape | undefined,
    best: BestSelection
): readonly RouteRevenueStop[] {
    const uncountedStops = paying.filter((stop) => stop.uncounted)
    const participatesInBonus = (stop: RouteRevenueStop): boolean => {
        for (const bonus of active.activeConnections) {
            if (bonus.requires?.includes(stop.locationId)) return true
            if (matchesBonusNode(bonus, stop) && bonus.from[stop.locationId] !== undefined)
                return true
            if (isBonusDestination(bonus, stop, false, shape)) return true
        }
        return active.activeInterconnections.some((ic) => ic.from.includes(stop.locationId))
    }

    const bonusStops: IndexedStop[] = []
    const otherStops: IndexedStop[] = []
    for (const entry of counted) {
        if (participatesInBonus(entry.stop)) bonusStops.push(entry)
        else otherStops.push(entry)
    }

    const connectionPolicy: RouteRevenuePolicy = {
        ...policy,
        stopCountBonus: undefined
    }
    const maxStopCountBonus =
        active.hasStopCountBonus && active.stopCountBonus
            ? Math.max(0, ...active.stopCountBonus.amounts)
            : 0
    const forced: IndexedStop[] = []

    const complete = (
        bonusIndex: number,
        forcedRev: number,
        hasStation: boolean,
        fixedConnectionBonus: number
    ): void => {
        const remaining = count - forced.length
        const need = requiresStation && !hasStation
        const pool = [...bonusStops.slice(bonusIndex), ...otherStops].sort(compareByRevenue)

        if (!active.hasStopCountBonus || !active.stopCountBonus) {
            const picked = selectTopK(pool, remaining, need)
            if (!picked) return
            const total = uncountedSum + forcedRev + fixedConnectionBonus + picked.sum
            if (total > best.value) {
                best.value = total
                best.stops = buildPaidStops(paying, [...forced, ...picked.picked])
            }
            return
        }

        const listed = new Set(active.stopCountBonus.locationIds)
        const covered = new Set<string>()
        for (const stop of uncountedStops) {
            if (listed.has(stop.locationId)) covered.add(stop.locationId)
        }
        for (const entry of forced) {
            if (listed.has(entry.stop.locationId)) covered.add(entry.stop.locationId)
        }

        const completed = completeStopCountBonusPool(
            active.stopCountBonus,
            covered,
            pool,
            remaining,
            need
        )
        if (!completed) return
        const total = uncountedSum + forcedRev + fixedConnectionBonus + completed.sum
        if (total > best.value) {
            best.value = total
            best.stops = buildPaidStops(paying, [...forced, ...completed.picked])
        }
    }

    const branch = (bonusIndex: number, forcedRev: number, hasStation: boolean): void => {
        const remaining = count - forced.length
        if (remaining > bonusStops.length - bonusIndex + otherStops.length) return

        const fixedStops = [...uncountedStops, ...forced.map((entry) => entry.stop)]
        const availStops = [
            ...fixedStops,
            ...bonusStops.slice(bonusIndex).map((entry) => entry.stop)
        ]
        const fixedConnectionBonus = stopBonusAmount(fixedStops, connectionPolicy, shape)
        const availConnectionBonus = stopBonusAmount(availStops, connectionPolicy, shape)
        if (greedyStopSum + availConnectionBonus + maxStopCountBonus <= best.value) return

        if (
            bonusIndex === bonusStops.length ||
            remaining === 0 ||
            availConnectionBonus === fixedConnectionBonus
        ) {
            complete(bonusIndex, forcedRev, hasStation, fixedConnectionBonus)
            return
        }

        const item = bonusStops[bonusIndex]
        forced.push(item)
        branch(bonusIndex + 1, forcedRev + item.rev, hasStation || item.stop.companyStation)
        forced.pop()

        branch(bonusIndex + 1, forcedRev, hasStation)
    }

    branch(0, 0, uncountedStation)
    return best.stops
}

export function payingRouteStops(
    visits: readonly RouteRevenueStop[],
    policy: RouteRevenuePolicy,
    shape?: RouteShape
): readonly RouteRevenueStop[] {
    // The limit chooses among the stops that count toward the train; the others always pay, and a
    // city run through on the train's own allowance never does.
    const paying = visits.filter((stop) => !stop.blockedPass)
    const counted: IndexedStop[] = []
    let uncountedSum = 0
    let uncountedStation = false
    let uncountedFirst: number | undefined
    let uncountedLast: number | undefined
    for (let idx = 0; idx < paying.length; idx++) {
        const stop = paying[idx]
        if (stop.uncounted) {
            uncountedSum += stop.amount + stop.bonus
            if (stop.companyStation) uncountedStation = true
            if (uncountedFirst === undefined) uncountedFirst = idx
            uncountedLast = idx
        } else {
            counted.push({ idx, stop, rev: stop.amount + stop.bonus })
        }
    }
    const count = policy.payingStopLimit ?? counted.length
    if (counted.length <= count) return paying

    const requiresStation = Boolean(
        policy.requirePayingStation && visits.some((stop) => stop.companyStation)
    )
    const needStation = requiresStation && !uncountedStation

    if (count === 0) {
        if (needStation) return []
        const uncountedStops = paying.filter((stop) => stop.uncounted)
        const route = bonusRoute(visits, uncountedStops, policy, shape)
        const value = uncountedSum + stopBonusAmount(route.stops, policy, route.shape)
        return value > -1 ? uncountedStops : []
    }

    counted.sort(compareByRevenue)

    const greedy = selectTopK(counted, count, needStation)
    if (!greedy) return []
    const greedyStopSum = uncountedSum + greedy.sum
    const greedyPaid = buildPaidStops(paying, greedy.picked)
    const greedyRoute = bonusRoute(visits, greedyPaid, policy, shape)
    const greedyValue =
        greedyStopSum + stopBonusAmount(greedyRoute.stops, policy, greedyRoute.shape)

    const active = findActiveBonuses(policy.bonusesAlongRoute ? visits : paying, policy, shape)
    if (
        !active.activeConnections.length &&
        !active.activeInterconnections.length &&
        !active.hasStopCountBonus
    ) {
        return greedyValue > -1 ? greedyPaid : []
    }

    const best: BestSelection = {
        stops: greedyValue > -1 ? greedyPaid : [],
        value: Math.max(-1, greedyValue)
    }
    if (greedyStopSum + active.maxBonusBound <= best.value) return best.stops

    if (policy.bonusesAlongRoute) {
        return solveBonusesAlongRoute(
            visits,
            paying,
            counted,
            count,
            uncountedSum,
            uncountedStation,
            uncountedFirst,
            uncountedLast,
            requiresStation,
            greedyStopSum,
            policy,
            shape,
            best
        )
    }

    return solveBonusesPaidOnly(
        paying,
        counted,
        count,
        uncountedSum,
        uncountedStation,
        requiresStation,
        greedyStopSum,
        active,
        policy,
        shape,
        best
    )
}
