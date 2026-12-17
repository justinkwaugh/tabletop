import { assertExists, distanceAxial } from '@tabletop/common'
import { homeStationId, sameCenter } from '../map/station.js'
import type { RailwayMap } from '../map/map.js'
import type {
    RevenueCenter,
    RouteBonus,
    RoutePayment,
    RouteResult,
    TrainRunningState
} from './route.js'
import type {
    FleetRejection,
    FleetRoute,
    FleetRules,
    FleetSettlement,
    FleetTrainPolicy,
    FreightChainPolicy
} from './fleetRules.js'
import type { RouteVisit } from './routeNetwork.js'
import type { TrainDefinition } from '../trains/train.js'
import { stopValue, type RouteRules } from './routeEvaluation.js'

export function fleetPaymentKey(fleet: FleetRules, center: RevenueCenter): string {
    const group =
        fleet.payOnce?.groups?.findIndex((stops) =>
            stops.some((stop) => sameCenter(stop, center))
        ) ?? -1
    return group >= 0 ? `group:${group}` : JSON.stringify([center.locationId, center.nodeId])
}

export function isMatchedEnd(fleet: FleetRules, center: RevenueCenter): boolean {
    return fleet.matchedEnds?.stops.some((stop) => sameCenter(stop, center)) ?? false
}

/** What a stop of a route is worth to its train, given all the stops the train calls at. */
export function routeStopValue(
    state: TrainRunningState,
    rules: RouteRules,
    companyId: string,
    stops: readonly RouteVisit[],
    visit: RouteVisit,
    train: TrainDefinition
): number {
    const { fleet } = rules
    const value = (stop: RouteVisit) => stopValue(state, rules, companyId, stop, stop.node, train)
    if (!fleet?.matchedEnds || !isMatchedEnd(fleet, visit)) return value(visit)
    const { offboardMultiple } = fleet.matchedEnds
    return Math.max(
        0,
        ...stops
            .filter((stop) => !isMatchedEnd(fleet, stop))
            .map((stop) => value(stop) * (stop.node.kind === 'offboard' ? offboardMultiple : 1))
    )
}

export function fleetRoot(
    state: TrainRunningState,
    companyId: string,
    fleet: FleetRules
): RevenueCenter | undefined {
    if (fleet.connectivity?.root !== 'home') return undefined
    const home = state.stations.find((station) => station.id === homeStationId(companyId))
    return home?.status === 'placed' ? home.position : undefined
}

export function fleetRouteReason(
    fleet: FleetRules,
    visits: readonly RouteVisit[]
): string | undefined {
    const shape = fleet.routeShape
    if (!shape) return undefined
    if (
        !shape.endKinds.includes(visits[0].node.kind) ||
        !shape.endKinds.includes(visits[visits.length - 1].node.kind)
    )
        return 'A run begins and ends at a large station or off the board.'
    if (visits.filter((visit) => visit.node.kind === 'city').length < (shape.minimumCities ?? 0))
        return 'The run does not visit enough large stations.'
    return undefined
}

export type FreightEnd = { locationId: string; offboard: boolean }
export function freightEnd(
    route: Pick<FleetRoute, 'locationIds'>,
    visit: RouteVisit,
    fleet: FleetRules
): FreightEnd {
    if (visit.node.kind !== 'offboard' || fleet.freightChains?.offboardDistance !== 'adjacent-hex')
        return { locationId: visit.locationId, offboard: false }
    const ids = route.locationIds
    const adjacent =
        ids[0] === visit.locationId
            ? ids.find((id) => id !== visit.locationId)
            : [...ids].reverse().find((id) => id !== visit.locationId)
    assertExists(adjacent, 'An off-board route end has an adjacent hex')
    return { locationId: adjacent, offboard: true }
}

export function freightHexes(map: RailwayMap, a: FreightEnd, b: FreightEnd): number {
    return Math.max(
        0,
        distanceAxial(
            map.location(a.locationId).coordinates,
            map.location(b.locationId).coordinates
        ) -
            1 +
            Number(a.offboard) +
            Number(b.offboard)
    )
}

type Candidate = { route: FleetRoute; index: number; policy: FleetTrainPolicy }
type ChainEnd = { owner: Candidate; visit: RouteVisit }
type Chain = { members: Candidate[]; ends: [ChainEnd, ChainEnd] }

function chain(runs: Candidate[]): Chain | undefined {
    const ends = runs.flatMap((owner) => [
        { owner, visit: owner.route.visits[0] },
        { owner, visit: owner.route.visits[owner.route.visits.length - 1] }
    ])
    const degree = (end: ChainEnd) =>
        ends.filter((other) => sameCenter(end.visit, other.visit)).length
    if (ends.some((end) => degree(end) > 2)) return undefined
    const outer = ends.filter((end) => degree(end) === 1)
    if (outer.length !== 2) return undefined
    const members: Candidate[] = []
    let at = outer[0]
    while (!members.includes(at.owner)) {
        members.push(at.owner)
        const opposite = ends.find((end) => end.owner === at.owner && end !== at)!
        const next = ends.find(
            (end) => end.owner !== at.owner && sameCenter(end.visit, opposite.visit)
        )
        if (!next) break
        at = next
    }
    return members.length === runs.length ? { members, ends: [outer[0], outer[1]] } : undefined
}

function partitions<T>(items: readonly T[]): T[][][] {
    if (!items.length) return [[]]
    const [first, ...rest] = items
    return partitions(rest).flatMap((blocks) => [
        [[first], ...blocks],
        ...blocks.map((_, index) =>
            blocks.map((block, at) => (at === index ? [first, ...block] : block))
        )
    ])
}

function freightGroups(runs: Candidate[]): Chain[][] {
    const required = runs.filter((entry) => entry.policy.freight === 'required')
    const optional = runs.filter((entry) => entry.policy.freight === 'optional')
    const anchors = required.length && optional.length ? optional : [undefined]
    const result: Chain[][] = []
    for (const anchor of anchors) {
        const main = required.length ? chain([...required, ...(anchor ? [anchor] : [])]) : undefined
        if (required.length && (!chain(required) || !main)) continue
        for (const blocks of partitions(optional.filter((entry) => entry !== anchor))) {
            const chains = blocks.map(chain)
            if (chains.some((entry) => !entry)) continue
            result.push([...(main ? [main] : []), ...chains.filter((entry) => entry !== undefined)])
        }
    }
    return result
}

function joined(
    routes: readonly FleetRoute[],
    state: TrainRunningState,
    companyId: string,
    fleet: FleetRules
): string | undefined {
    if (!fleet.connectivity) return undefined
    const root = fleetRoot(state, companyId, fleet)
    const start = root
        ? routes.findIndex((route) => route.visits.some((visit) => sameCenter(visit, root)))
        : 0
    if (start < 0) return 'One run must include the company’s home station.'
    const reached = new Set([start])
    for (let grew = true; grew;) {
        grew = false
        for (const [index, route] of routes.entries()) {
            if (reached.has(index)) continue
            if (
                [...reached].some((other) =>
                    route.visits.some(
                        (visit) =>
                            meetsAt(fleet, visit) &&
                            routes[other].visits.some((v) => sameCenter(v, visit))
                    )
                )
            ) {
                reached.add(index)
                grew = true
            }
        }
    }
    return reached.size === routes.length ? undefined : 'Every run must meet another at a station.'
}

/** Whether runs may meet at the stop, by the kinds the fleet's connectivity names. */
export function meetsAt(fleet: FleetRules, visit: RouteVisit): boolean {
    const at = fleet.connectivity?.at
    return typeof at === 'string' ? visit.node.kind === at : !!at?.includes(visit.node.kind)
}

function paidChoices(entry: Candidate): RouteVisit[][] {
    const { payingKinds, payingStopLimit: limit } = entry.policy
    const payable = entry.route.stops.filter(
        (visit) => !payingKinds || payingKinds.includes(visit.node.kind)
    )
    if (!limit) return [payable]
    const limited = payable.filter((visit) => limit.kinds.includes(visit.node.kind))
    if (limited.length <= limit.count) return [payable]
    const unlimited = payable.filter((visit) => !limit.kinds.includes(visit.node.kind))
    const choices: RouteVisit[][] = []
    const choose = (start: number, selected: RouteVisit[]) => {
        if (selected.length === limit.count) return void choices.push([...unlimited, ...selected])
        for (let index = start; index <= limited.length - (limit.count - selected.length); index++)
            choose(index + 1, [...selected, limited[index]])
    }
    choose(0, [])
    return choices
}

export function settleFleetRoutes(
    state: TrainRunningState,
    rules: RouteRules,
    companyId: string,
    routes: readonly FleetRoute[]
): FleetSettlement | FleetRejection {
    const fleet = rules.fleet
    assertExists(fleet, 'Fleet settlement requires a declared policy')
    const reason = joined(routes, state, companyId, fleet)
    if (reason) return { reason }
    const candidates = routes.map((route, index): Candidate => ({
        route,
        index,
        policy: fleet.trains?.[route.train.id] ?? {}
    }))
    const freight = candidates.filter((entry) => entry.policy.freight)
    const groupings = freightGroups(freight)
    if (!groupings.length)
        return { reason: 'Freight trains must join end to end without closing a loop.' }
    const others = candidates.filter((entry) => !entry.policy.freight)
    /** A stop's payment is the fleet's once, unless its train counts it whoever else does. */
    const paymentKey = (owner: Candidate, visit: RouteVisit) =>
        fleet.payOnce && !owner.policy.repeats?.includes(visit.node.kind)
            ? fleetPaymentKey(fleet, visit)
            : `${owner.index}:${fleetPaymentKey(fleet, visit)}`
    /**
     * The payments of runs whose matched ends are worth only the stops their own train counts
     * (§16.2 of 1839, the designer): a stop runs share is given whichever way earns the most.
     */
    /** What a stop pays its run, valued among the stops the run's train counts. */
    const stopPayment = (
        owner: Candidate,
        counted: Candidate['route']['stops'],
        visit: RouteVisit
    ): RoutePayment => ({
        locationId: visit.locationId,
        nodeId: visit.nodeId,
        amount: routeStopValue(state, rules, companyId, counted, visit, owner.route.train)
    })
    type Paid = { visit: RouteVisit; payment: RoutePayment }
    const matchedPayments = (visits: readonly (readonly RouteVisit[])[]): Paid[][] => {
        const claims = new Map<string, number[]>()
        others.forEach((entry, index) => {
            for (const visit of visits[index]) {
                const key = paymentKey(entry, visit)
                claims.set(key, [...(claims.get(key) ?? []), index])
            }
        })
        const contested = [...claims].filter(([, claimants]) => claimants.length > 1)
        const owners = new Map<string, number>()
        let most: { payments: Paid[][]; revenue: number } | undefined
        const settle = () =>
            others.map((entry, index) => {
                const owns = (visit: RouteVisit) =>
                    (owners.get(paymentKey(entry, visit)) ?? index) === index
                const counted = entry.route.stops.filter(owns)
                return visits[index]
                    .filter(owns)
                    .map((visit) => ({ visit, payment: stopPayment(entry, counted, visit) }))
            })
        const assign = (position: number) => {
            if (position < contested.length) {
                const [key, claimants] = contested[position]
                for (const claimant of claimants) {
                    owners.set(key, claimant)
                    assign(position + 1)
                }
                return
            }
            const payments = settle()
            const revenue = payments.flat().reduce((sum, { payment }) => sum + payment.amount, 0)
            if (!most || revenue > most.revenue) most = { payments, revenue }
        }
        assign(0)
        assertExists(most, 'A fleet has a way to count its stops')
        return most.payments
    }
    const choices = others.map(paidChoices)
    let best: { routes: RouteResult[]; revenue: number } | undefined
    const pay = (visits: RouteVisit[][], chains: Chain[]) => {
        const payments = candidates.map((): RoutePayment[] => [])
        const bonuses = candidates.map((): RouteBonus[] => [])
        const paid = new Map<string, { index: number; payment: RoutePayment }>()
        const record = (owner: Candidate, visit: RouteVisit, payment: RoutePayment) => {
            paid.set(paymentKey(owner, visit), { index: owner.index, payment })
            payments[owner.index].push(payment)
        }
        const stop = (owner: Candidate, visit: RouteVisit) => {
            const payment = stopPayment(owner, owner.route.stops, visit)
            const previous = paid.get(paymentKey(owner, visit))
            if (previous && previous.payment.amount >= payment.amount) return
            if (previous)
                payments[previous.index].splice(
                    payments[previous.index].indexOf(previous.payment),
                    1
                )
            record(owner, visit, payment)
        }
        if (fleet.matchedEnds)
            matchedPayments(visits).forEach((owned, index) =>
                owned.forEach(({ visit, payment }) => record(others[index], visit, payment))
            )
        else others.forEach((entry, index) => visits[index].forEach((visit) => stop(entry, visit)))
        const distances = new Map<string, { index: number; bonus: RouteBonus }>()
        for (const group of chains) {
            const policy: FreightChainPolicy | undefined = fleet.freightChains
            assertExists(policy, 'Freight trains require a chain policy')
            for (const end of group.ends) stop(end.owner, end.visit)
            const [a, b] = group.ends.map(({ owner, visit }) =>
                freightEnd(owner.route, visit, fleet)
            )
            const rate = Math.max(
                policy.bonusPerHex,
                ...(policy.endRates ?? [])
                    .filter((rate) =>
                        group.ends.some((end) =>
                            rate.stops.some((stop) => sameCenter(stop, end.visit))
                        )
                    )
                    .map((rate) => rate.bonusPerHex)
            )
            const amount = freightHexes(rules.map, a, b) * rate
            const index = group.members[0].index
            const key = fleet.payOnce
                ? JSON.stringify(group.ends.map((end) => fleetPaymentKey(fleet, end.visit)).sort())
                : String(index)
            if (amount > (distances.get(key)?.bonus.amount ?? 0))
                distances.set(key, {
                    index,
                    bonus: { locationId: group.ends[0].visit.locationId, amount }
                })
        }
        for (const { index, bonus } of distances.values()) bonuses[index].push(bonus)
        const settled = candidates.map((entry): RouteResult => {
            const { bonuses: _bonuses, ...base } = entry.route.result
            const own = payments[entry.index].filter((payment) => payment.amount > 0)
            const extra = bonuses[entry.index]
            return {
                ...base,
                payments: own,
                ...(extra.length ? { bonuses: extra } : {}),
                revenue: [...own, ...extra].reduce((sum, payment) => sum + payment.amount, 0)
            }
        })
        const revenue = settled.reduce((sum, route) => sum + route.revenue, 0)
        if (!best || revenue > best.revenue) best = { routes: settled, revenue }
    }
    const choose = (position: number, visits: RouteVisit[][]) => {
        if (position === others.length)
            return void groupings.forEach((chains) => pay(visits, chains))
        for (const selected of choices[position]) choose(position + 1, [...visits, selected])
    }
    choose(0, [])
    assertExists(best, 'A legal fleet has a settlement')
    const subsidies = new Map<string, number>()
    for (const { route, policy } of candidates)
        for (const hex of route.locationIds)
            subsidies.set(hex, Math.max(subsidies.get(hex) ?? 0, policy.hexSubsidy ?? 0))
    const subsidy = [...subsidies.values()].reduce((sum, amount) => sum + amount, 0)
    return { routes: best.routes, ...(subsidy ? { subsidy } : {}) }
}
