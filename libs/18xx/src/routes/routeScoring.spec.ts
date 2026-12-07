import { describe, expect, it } from 'vitest'
import {
    bonusRoute,
    payingRouteStops,
    routeStopBonuses,
    type RouteRevenuePolicy,
    type RouteRevenueStop,
    type RouteShape
} from './routeScoring.js'

const stop = (locationId: string, amount: number) => ({
    locationId,
    nodeId: 'city',
    amount,
    bonus: 0,
    companyStation: locationId === 'home'
})

// A 2/4 train runs home, a cheap town, a hub worth a bonus with the coast, and the coast.
const visits = [stop('home', 30), stop('hub', 10), stop('mid', 40), stop('coast', 20)]
const bonus = { from: { hub: 50 }, to: { coast: 0 } }
const policy: RouteRevenuePolicy = {
    payingStopLimit: 3,
    requirePayingStation: true,
    connectionBonuses: [bonus]
}

describe('route bonuses for N/M trains', () => {
    it('count only paid stops by default', () => {
        const paid = [visits[0], visits[2], visits[3]]
        const route = bonusRoute(visits, paid, policy)
        expect(routeStopBonuses(route.stops, policy, route.shape)).toEqual([])
    })

    it('count every stop between the first and last paid along the route', () => {
        const along = { ...policy, bonusesAlongRoute: true as const }
        const paid = [visits[0], visits[2], visits[3]]
        const route = bonusRoute(visits, paid, along)
        expect(route.stops.map((entry) => entry.locationId)).toEqual([
            'home',
            'hub',
            'mid',
            'coast'
        ])
        expect(routeStopBonuses(route.stops, along, route.shape)).toEqual([
            { locationId: 'hub', amount: 50 }
        ])
        // So the train pays home, mid and the coast and still earns the hub's bonus.
        expect(payingRouteStops(visits, along).map((entry) => entry.locationId)).toEqual([
            'home',
            'mid',
            'coast'
        ])
    })

    it('drop stops skipped off an end, which no longer end the route', () => {
        const along = {
            payingStopLimit: 2,
            connectionBonuses: [{ ...bonus, destinationAtEnd: true as const }],
            bonusesAlongRoute: true as const
        }
        const paid = [visits[1], visits[2]]
        const route = bonusRoute(visits, paid, along, { ends: [visits[0], visits[3]] })
        expect(route.stops.map((entry) => entry.locationId)).toEqual(['hub', 'mid'])
        expect(routeStopBonuses(route.stops, along, route.shape)).toEqual([])
    })
})

describe('paying stop limits', () => {
    it('choose among the stops that count, paying uncounted ones besides and blocked passes never', () => {
        const junction = { ...stop('junction', 10), uncounted: true as const }
        const passed = { ...stop('passed', 90), blockedPass: true as const }
        const run = [stop('home', 30), junction, stop('mid', 40), passed, stop('coast', 20)]
        expect(
            payingRouteStops(run, { payingStopLimit: 2 }).map((entry) => entry.locationId)
        ).toEqual(['home', 'junction', 'mid'])
        expect(payingRouteStops(run, {}).map((entry) => entry.locationId)).toEqual([
            'home',
            'junction',
            'mid',
            'coast'
        ])
    })

    it('matches brute-force selection across randomized policies and handles 30-stop 8E routes', () => {
        let seed = 0x1880beef
        const next = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
            return seed
        }
        const below = (n: number) => next() % n
        const oneIn = (n: number) => below(n) === 0

        const score = (
            run: readonly RouteRevenueStop[],
            paid: readonly RouteRevenueStop[],
            pol: RouteRevenuePolicy,
            sh?: RouteShape
        ) => {
            if (!paid.length) return -1
            const route = bonusRoute(run, paid, pol, sh)
            return (
                paid.reduce((sum, s) => sum + s.amount + s.bonus, 0) +
                routeStopBonuses(route.stops, pol, route.shape).reduce(
                    (sum, b) => sum + b.amount,
                    0
                )
            )
        }

        const bruteForce = (
            run: readonly RouteRevenueStop[],
            pol: RouteRevenuePolicy,
            sh?: RouteShape
        ): number => {
            const paying = run.filter((s) => !s.blockedPass)
            const counted = paying.filter((s) => !s.uncounted)
            const count = pol.payingStopLimit ?? counted.length
            if (counted.length <= count) return score(run, paying, pol, sh)
            let bestVal = -1
            const reqStation = pol.requirePayingStation && run.some((s) => s.companyStation)
            const rec = (chosen: RouteRevenueStop[], start: number) => {
                if (chosen.length === count) {
                    const stops = paying.filter((s) => s.uncounted || chosen.includes(s))
                    if (reqStation && !stops.some((s) => s.companyStation)) return
                    const val = score(run, stops, pol, sh)
                    if (val > bestVal) bestVal = val
                    return
                }
                for (let i = start; i <= counted.length - (count - chosen.length); i++)
                    rec([...chosen, counted[i]], i + 1)
            }
            rec([], 0)
            return bestVal
        }

        for (let c = 0; c < 1000; c++) {
            const n = 2 + below(8)
            const locs = Array.from({ length: 1 + below(n) }, (_, i) => `L${i}`)
            const run: RouteRevenueStop[] = Array.from({ length: n }, (_, i) => ({
                locationId: locs[below(locs.length)],
                nodeId: `n${i}`,
                amount: below(10) * 10,
                bonus: oneIn(4) ? 20 : 0,
                companyStation: oneIn(4),
                ...(oneIn(5) ? { uncounted: true as const } : {}),
                ...(oneIn(6) ? { blockedPass: true as const } : {})
            }))
            const pol: RouteRevenuePolicy = {
                payingStopLimit: below(n + 1),
                ...(oneIn(2) ? { requirePayingStation: true as const } : {}),
                ...(oneIn(2) ? { bonusesAlongRoute: true as const } : {})
            }
            if (oneIn(2)) {
                pol.connectionBonuses = Array.from({ length: 1 + below(2) }, () => {
                    const from: Record<string, number> = {}
                    const to: Record<string, number> = {}
                    for (const l of locs) {
                        if (oneIn(3)) from[l] = below(4) * 10
                        if (oneIn(3)) to[l] = below(4) * 10
                    }
                    return {
                        from,
                        to,
                        ...(oneIn(3) ? { destinationAtEnd: true as const } : {}),
                        ...(oneIn(2) ? { requires: [locs[below(locs.length)]] } : {})
                    }
                })
            }
            if (oneIn(3)) {
                pol.interconnections = [
                    {
                        from: locs.filter(() => oneIn(3)),
                        to: ['EXT'],
                        amount: (1 + below(5)) * 10
                    }
                ]
            }
            if (oneIn(3)) {
                const amounts = [0]
                for (let k = 0; k < 4; k++)
                    amounts.push(amounts[amounts.length - 1] + below(4) * 10)
                pol.stopCountBonus = {
                    locationIds: locs.filter(() => oneIn(2)),
                    amounts
                }
            }
            const sh: RouteShape | undefined = oneIn(2)
                ? {
                      ends: [run[0], run[run.length - 1]],
                      ...(oneIn(2) ? { extensionLocationId: 'EXT' } : {})
                  }
                : undefined
            const fastPaid = payingRouteStops(run, pol, sh)
            const fastVal = fastPaid.length ? score(run, fastPaid, pol, sh) : -1
            const bruteVal = bruteForce(run, pol, sh)
            expect(fastVal).toBe(bruteVal)
        }

        const longRun: RouteRevenueStop[] = Array.from({ length: 30 }, (_, i) => ({
            locationId: i === 0 ? 'A3' : i === 29 ? 'A15' : `C${i}`,
            nodeId: 'city',
            amount: ((i % 7) + 1) * 10,
            bonus: 0,
            companyStation: i === 15
        }))
        const longPolicy: RouteRevenuePolicy = {
            payingStopLimit: 8,
            requirePayingStation: true,
            connectionBonuses: [{ from: { A3: 0 }, to: { A15: 50 } }],
            bonusesAlongRoute: true
        }
        const selected = payingRouteStops(longRun, longPolicy)
        expect(selected.length).toBe(8)
        expect(selected.some((s) => s.companyStation)).toBe(true)
    })
})
