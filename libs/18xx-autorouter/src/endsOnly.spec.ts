import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import {
    RouteEvaluation,
    createCityTileFace as city,
    createOffboardTileFace as offboard,
    trainRoutesOf,
    usesStationAt,
    type RevenueCenter,
    type RoutePath,
    type RouteRules,
    type TileFace,
    type TrainDistance,
    type TrainRunningState
} from '@tabletop/18xx'
import { Autorouter } from './autorouter.js'
import { exhaustiveRevenue } from './testing/exhaustiveRevenue.js'
import { generated } from './testing/generatedFleet.js'
import { linePosition } from './testing/linePosition.js'

const router = await Autorouter.create(
    new Uint8Array(await readFile(new URL('../esm/solver.wasm', import.meta.url))).buffer
)

/** A train in the manner of 1848's 2E: it calls only at its ends, its station and Alice Springs. */
const Ghan: TrainDistance = { measure: 'cities-and-offboards', maximum: 2, endsOnly: true }
const Two: TrainDistance = { measure: 'cities-and-offboards', maximum: 2 }
const AliceSprings = '3'

/** The ends-only train runs from one of its company's stations to Alice Springs. */
function ghanRules(aliceSprings = AliceSprings): Partial<RouteRules> {
    return {
        endsRoutes: (state, companyId, center, train) =>
            !train?.distance.endsOnly ||
            center.locationId === aliceSprings ||
            usesStationAt(state, companyId, center.locationId, center.nodeId),
        requiredLocations: (train) => (train.distance.endsOnly ? [aliceSprings] : undefined)
    }
}

/**
 * The company's station (£40), a city (£10), its second station (£20) and Alice Springs (£60), an
 * offboard, on a line of hexes.
 */
function ghanLine(trains: readonly TrainDistance[], rules = ghanRules()) {
    const faces: TileFace[] = [
        city('yellow', [0], 40, 1),
        city('yellow', [3, 0], 10, 1),
        city('yellow', [3, 0], 20, 1),
        offboard([3], { kind: 'fixed', amount: 60 })
    ]
    const position = linePosition(faces, trains, {}, rules)
    position.state.stations.push({
        id: 'second',
        companyId: 'A',
        status: 'placed',
        position: { locationId: '2', nodeId: 'city', slot: 0 }
    })
    return position
}

/** A route along the line from one hex's stop to another's: south across side 0, north across 3. */
function along(from: number, to: number): { start: RevenueCenter; paths: RoutePath[] } {
    const [out, back] = from < to ? ['edge-0', 'edge-3'] : ['edge-3', 'edge-0']
    const step = from < to ? 1 : -1
    const paths: RoutePath[] = [{ locationId: String(from), pathId: out }]
    for (let hex = from + step; hex !== to; hex += step)
        paths.push(
            { locationId: String(hex), pathId: back },
            { locationId: String(hex), pathId: out }
        )
    paths.push({ locationId: String(to), pathId: back })
    const nodeId = String(from) === AliceSprings ? 'offboard' : 'city'
    return { start: { locationId: String(from), nodeId }, paths }
}

function visitsOf(
    routes: { trainId: string; visits: readonly RevenueCenter[] }[],
    trainId: string
) {
    return routes
        .find((route) => route.trainId === trainId)
        ?.visits.map((visit) => visit.locationId)
}

describe('a train that calls only at its route’s ends', () => {
    it('is routed with the other trains to their joint best, which neither alone first finds', () => {
        const { state, rules } = ghanLine([Ghan, Two])
        const { result, exhaustive } = router.solve(state, rules, 'A')
        expect(exhaustive).toBe(true)
        expect(result.revenue).toBe(130)
        expect(result.revenue).toBe(exhaustiveRevenue(state, rules, 'A'))
        expect(visitsOf(result.routes, '0')).toEqual(['2', '3'])
        expect(visitsOf(result.routes, '1')).toEqual(['0', '1'])
        // Alone, the 2E runs over all the track, leaving the 2-train nothing (£100 in all), and
        // the 2-train takes Alice Springs, which every 2E route needs (£80 in all).
        const alone = (train: TrainDistance) => {
            const position = ghanLine([train])
            return router.solve(position.state, position.rules, 'A').result
        }
        const ghanAlone = alone(Ghan)
        expect(ghanAlone.revenue).toBe(100)
        expect(visitsOf(ghanAlone.routes, '0')).toEqual(['0', '1', '2', '3'])
        const twoAlone = alone(Two)
        expect(twoAlone.revenue).toBe(80)
        expect(visitsOf(twoAlone.routes, '0')).toEqual(['2', '3'])
    })

    it('runs through a second station of its company without counting it', () => {
        const { state, rules } = ghanLine([Ghan])
        const evaluation = new RouteEvaluation(state, rules)
        const route = { trainId: '0', ...along(0, 3) }
        const { result } = evaluation.evaluateRoute('A', route)
        expect(result?.revenue).toBe(100)
        expect(result?.distance).toBe(2)
        expect(result?.visits.map((visit) => visit.locationId)).toEqual(['0', '1', '2', '3'])
        expect(result?.payments.map((payment) => payment.locationId)).toEqual(['0', '3'])
        expect(evaluation.optionalStops('A', route)).toEqual([])
    })

    it('ends only at its company’s stations and Alice Springs, which it never runs through', () => {
        const { state, rules } = ghanLine([Ghan])
        const evaluation = new RouteEvaluation(state, rules)
        expect(evaluation.evaluateRoute('A', { trainId: '0', ...along(3, 1) }).reason).toBe(
            'A route may not begin or end there.'
        )
        expect(evaluation.evaluateRoute('A', { trainId: '0', ...along(0, 2) }).reason).toBe(
            'The 0 train must run to its destination.'
        )
        // Beyond Alice Springs, a city the route could only reach through it.
        const faces: TileFace[] = [
            city('yellow', [0], 40, 1),
            offboard([3, 0], { kind: 'fixed', amount: 60 }),
            city('yellow', [3], 20, 1)
        ]
        const beyond = linePosition(faces, [Ghan], {}, ghanRules('1'))
        beyond.state.stations.push({
            id: 'second',
            companyId: 'A',
            status: 'placed',
            position: { locationId: '2', nodeId: 'city', slot: 0 }
        })
        const through = new RouteEvaluation(beyond.state, beyond.rules).evaluateRoute('A', {
            trainId: '0',
            ...along(0, 2)
        })
        expect(through.reason).toBe('The route cannot pass through a blocked city or offboard.')
    })

    it('counts its company’s station only at one of its ends', () => {
        // Any stop may end a route here, but a route from the city counts no station.
        const { state, rules } = ghanLine([Ghan], {
            requiredLocations: (train) => (train.distance.endsOnly ? [AliceSprings] : undefined)
        })
        state.stations.splice(0, 1)
        const evaluation = new RouteEvaluation(state, rules)
        expect(evaluation.evaluateRoute('A', { trainId: '0', ...along(1, 3) }).reason).toBe(
            'The route must include a station of this company.'
        )
        const { result, exhaustive } = router.solve(state, rules, 'A')
        expect(exhaustive).toBe(true)
        expect(result.revenue).toBe(80)
        expect(visitsOf(result.routes, '0')).toEqual(['2', '3'])
    })

    it('finds the best run trying every combination finds, on generated maps', () => {
        let passing = 0
        for (let seed = 1; seed <= 40; seed++) {
            const base = generated(seed, 1, seed % 2 ? ['E2', 'R2'] : ['E2', 'R3', 'R2'])
            const offboards = base.rules.map.definition.locations
                .filter((location) => location.preprintedTile.nodes[0]?.kind === 'offboard')
                .map((location) => location.id)
            const second = base.rules.map.definition.locations.find(
                (location) =>
                    location.id !== '0,0' &&
                    location.preprintedTile.nodes[0]?.kind === 'city' &&
                    !base.state.stations.some(
                        (station) =>
                            station.status === 'placed' &&
                            station.position.locationId === location.id
                    )
            )
            const state: TrainRunningState = {
                ...base.state,
                stations: [
                    ...base.state.stations,
                    ...(second
                        ? [
                              {
                                  id: 'A:second',
                                  companyId: 'A',
                                  status: 'placed' as const,
                                  position: { locationId: second.id, nodeId: 'city', slot: 0 }
                              }
                          ]
                        : [])
                ]
            }
            const rules: RouteRules = {
                ...base.rules,
                endsRoutes: (state, companyId, center, train) =>
                    !train?.distance.endsOnly ||
                    offboards.includes(center.locationId) ||
                    usesStationAt(state, companyId, center.locationId, center.nodeId),
                requiredLocations: (train) =>
                    train.distance.endsOnly && offboards.length ? offboards : undefined
            }
            const solved = router.solve(state, rules, 'A', { timeLimitMs: 30_000 })
            expect(solved.exhaustive, `seed ${seed}`).toBe(true)
            expect(solved.result.revenue, `seed ${seed}`).toBe(exhaustiveRevenue(state, rules, 'A'))
            const evaluation = new RouteEvaluation(state, rules)
            if (
                trainRoutesOf(solved.result).some((route) => {
                    const evaluated = evaluation.evaluateFleetRoute('A', route).route
                    return evaluated?.train.distance.endsOnly && evaluated.visits.length > 2
                })
            )
                passing++
        }
        expect(passing).toBeGreaterThan(3)
    })
})
