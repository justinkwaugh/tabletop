import { expect, it } from 'vitest'
import { HexOrientation } from '@tabletop/common'
import { RailwayMap } from '../map/map.js'
import { TileSet } from '../tiles/inventory.js'
import {
    createCityTileFace as city,
    createOffboardTileFace as offboard,
    createStagedTileRevenue as staged,
    createTownTileFace as town
} from '../tiles/faces.js'
import type { TileFace } from '../tiles/tile.js'
import type { TrainDistance } from '../trains/train.js'
import { TrainDepot } from '../trains/trainDepot.js'
import { RouteEvaluation, type RouteRules } from './routeEvaluation.js'
import type { FleetRules, FleetTrainPolicy, RevenueKind } from './fleetRules.js'
import type { RevenueCenter, RoutePath, TrainRunningState, TrainRoute } from './route.js'
import { applyTrainRun } from './runTrains.js'

// A line of hexes: home city, a town, another city.
const line: TileFace[] = [
    city('yellow', [0], 20, 1),
    town('yellow', [[3, 0]], 10),
    city('yellow', [3], 30, 1)
]
const fullRoutePaths = [
    { locationId: '0', pathId: 'edge-0' },
    { locationId: '1', pathId: 'town-edge-3' },
    { locationId: '1', pathId: 'town-edge-0' },
    { locationId: '2', pathId: 'edge-3' }
]

function position(
    rules: Partial<RouteRules> = {},
    faces: readonly TileFace[] = line,
    paths: readonly RoutePath[] = fullRoutePaths,
    distance: TrainDistance = { measure: 'revenue-centers', maximum: 3 }
) {
    const map = new RailwayMap({
        id: 'line',
        name: 'Line',
        orientation: HexOrientation.Flat,
        locations: faces.map((preprintedTile, r) => ({
            id: String(r),
            coordinates: { q: 0, r },
            preprintedTile,
            buildable: true
        }))
    })
    const tileSet = new TileSet({ id: 'empty', entries: [] }, [])
    const depot = new TrainDepot({
        id: 'trains',
        trains: [{ id: '3', name: '3', price: 100, distance }],
        supply: [{ definitionId: '3', count: 2 }]
    })
    const state: TrainRunningState = {
        bank: {},
        companies: [{ id: 'A', kind: 'major', shareCount: 10 }],
        cash: [
            { owner: { kind: 'bank' }, amount: 1000 },
            { owner: { kind: 'company', companyId: 'A' }, amount: 50 }
        ],
        certificates: [],
        certificatePools: [],
        stations: [
            {
                id: 'home',
                companyId: 'A',
                status: 'placed',
                position: { locationId: '0', nodeId: 'city', slot: 0 }
            }
        ],
        stationReservations: [],
        tileInventory: tileSet.createInventory(),
        trainInventory: depot.createInventory(),
        phaseId: 'yellow',
        routeStep: { companyId: 'A' }
    }
    for (let i = 0; i < 2; i++) {
        const train = depot.nextTrain(state.trainInventory, '3')!
        depot.purchase(state.trainInventory, train.id, train.definitionId, {
            kind: 'company',
            companyId: 'A'
        })
    }
    const routeRules: RouteRules = {
        map,
        tileSet,
        depot,
        revenueStage: (state) => [state.phaseId],
        requiresCity: () => false,
        ...rules
    }
    const [first, second] = state.trainInventory.trains.map((train): TrainRoute => ({
        trainId: train.id,
        start: { locationId: '0', nodeId: 'city' },
        paths: [...paths]
    }))
    return { state, rules: routeRules, first, second }
}

const payOnce: FleetRules = {
    sharedTrack: true,
    payOnce: {},
    trains: { '3': { hexSubsidy: 5 } }
}

it('lets a fleet’s trains share track only where its rules allow, settling them together', () => {
    const ordinary = position()
    expect(
        new RouteEvaluation(ordinary.state, ordinary.rules).evaluate('A', [
            ordinary.first,
            ordinary.second
        ]).reason
    ).toContain('share track')
    const separate = position({ fleet: { ...payOnce, sharedTrack: undefined } })
    expect(
        new RouteEvaluation(separate.state, separate.rules).evaluate('A', [
            separate.first,
            separate.second
        ]).reason
    ).toContain('share track')
    const shared = position({ fleet: payOnce })
    const result = new RouteEvaluation(shared.state, shared.rules).evaluate('A', [
        shared.first,
        shared.second
    ]).result
    expect(result?.routes.map((route) => route.revenue)).toEqual([60, 0])
    expect(result?.revenue).toBe(60)
    expect(result?.subsidy).toBe(15)
    expect(result?.routes[1].payments).toEqual([])
})

it('requires the home and connected runs only when declared', () => {
    const { state, rules, first } = position({
        fleet: { connectivity: { at: 'city', root: 'home' } }
    })
    state.stations.push({
        id: 'A:home',
        companyId: 'A',
        status: 'placed',
        position: { locationId: 'missing', nodeId: 'city', slot: 0 }
    })
    expect(new RouteEvaluation(state, rules).evaluate('A', [first]).reason).toContain('home')
    expect(new RouteEvaluation(state, rules).evaluate('A', []).result?.revenue).toBe(0)
})

it('declares paying kinds and separate payment allowances', () => {
    const { state, rules, first } = position({
        fleet: {
            trains: {
                '3': {
                    payingStopLimit: { count: 1, kinds: ['city'] }
                }
            }
        }
    })
    const result = new RouteEvaluation(state, rules).evaluate('A', [first]).result
    expect(result?.revenue).toBe(40)
    expect(result?.routes[0].payments.map((payment) => payment.locationId).sort()).toEqual([
        '1',
        '2'
    ])
})

it('omits a subsidy of nothing and keeps fleets apart from the longest route’s bonus', () => {
    const { state, rules, first } = position({ fleet: {} })
    expect(new RouteEvaluation(state, rules).evaluate('A', [first]).result).not.toHaveProperty(
        'subsidy'
    )
    expect(
        () => new RouteEvaluation(state, { ...rules, longestRouteBonusPerStop: () => 10 })
    ).toThrow('longest route')
})

it('checks a complete route’s shape and asks about each stop with the running train', () => {
    const shaped = position({
        fleet: { routeShape: { endKinds: ['city', 'offboard'] } }
    })
    const running = new RouteEvaluation(shaped.state, shaped.rules)
    expect(running.evaluate('A', [shaped.first]).result?.revenue).toBe(60)
    expect(
        running.evaluate('A', [{ ...shaped.first, paths: fullRoutePaths.slice(0, 2) }]).reason
    ).toContain('large station')
    expect(
        running.evaluateRoute('A', { ...shaped.first, paths: fullRoutePaths.slice(0, 2) }, false)
            .result
    ).toBeDefined()
    const asked: (string | undefined)[] = []
    const closed = position({
        stopAllowed: (_state, _companyId, center, train) => {
            asked.push(train?.id)
            return center.locationId !== '1' || train?.id !== '3'
        }
    })
    expect(
        new RouteEvaluation(closed.state, closed.rules).evaluate('A', [closed.first]).reason
    ).toContain('may not use')
    expect(asked).toContain('3')
    expect(asked).not.toContain(undefined)
})

it('pays a run’s subsidy from the bank to the treasury, and nothing without one', () => {
    const { state, rules, first, second } = position({ fleet: payOnce })
    const result = new RouteEvaluation(state, rules).evaluate('A', [first, second]).result!
    applyTrainRun(state, result)
    expect(state.routeStep?.result).toEqual(result)
    expect(state.companies[0].lastRunRevenue).toBe(60)
    expect(state.cash.map((cash) => cash.amount)).toEqual([985, 65])
    const ordinary = position()
    const run = new RouteEvaluation(ordinary.state, ordinary.rules).evaluate('A', [
        ordinary.first
    ]).result!
    expect(run).not.toHaveProperty('subsidy')
    applyTrainRun(ordinary.state, run)
    expect(ordinary.state.cash.map((cash) => cash.amount)).toEqual([1000, 50])
    expect(ordinary.state.companies[0].lastRunRevenue).toBe(60)
})

it('pays a train the stops it repeats whatever the others count', () => {
    const run = (repeats: readonly RevenueKind[] | undefined) => {
        const policy: FleetTrainPolicy = repeats ? { repeats } : {}
        const { state, rules, first, second } = position({
            fleet: { sharedTrack: true, payOnce: {}, trains: { '3': policy } }
        })
        return new RouteEvaluation(state, rules).evaluate('A', [first, second]).result
    }
    expect(run(undefined)?.routes.map((route) => route.revenue)).toEqual([60, 0])
    expect(run(['town'])?.routes.map((route) => route.revenue)).toEqual([60, 10])
    expect(run(['town'])?.routes[1].payments.map((payment) => payment.locationId)).toEqual(['1'])
    expect(run(['city', 'town'])?.routes.map((route) => route.revenue)).toEqual([60, 60])
})

it('neither blocks nor is blocked by a repeated stop, whichever train ran first', () => {
    const { state, rules, first, second } = position({
        fleet: { sharedTrack: true, payOnce: {}, trains: { R: { repeats: ['city', 'town'] } } }
    })
    const depot = new TrainDepot({
        ...rules.depot.definition,
        trains: [
            ...rules.depot.definition.trains,
            { ...rules.depot.trainDefinition('3'), id: 'R', name: 'R' }
        ]
    })
    state.trainInventory.trains[0].definitionId = 'R'
    const evaluation = new RouteEvaluation(state, { ...rules, depot })
    for (const routes of [
        [first, second],
        [second, first]
    ])
        expect(
            evaluation.evaluate('A', routes).result?.routes.map((route) => route.revenue)
        ).toEqual([60, 60])
})

const uncounted = (face: TileFace): TileFace => ({
    ...face,
    nodes: face.nodes.map((node) => ({ ...node, uncounted: true }))
})
// An off-board, the home city, a town and an off-board worth what the route makes it.
const betweenOffboards: TileFace[] = [
    uncounted(offboard([0], staged([['yellow', 30]]))),
    city('yellow', [3, 0], 20, 1),
    town('yellow', [[3, 0]], 10),
    uncounted(offboard([3], staged([['yellow', 0]])))
]
const toHome = [{ locationId: '1', pathId: 'edge-0' }]
const toMatched = [
    ...toHome,
    { locationId: '2', pathId: 'town-edge-3' },
    { locationId: '2', pathId: 'town-edge-0' },
    { locationId: '3', pathId: 'edge-3' }
]
const fromOffboard = [
    { locationId: '0', pathId: 'edge-0' },
    { locationId: '1', pathId: 'edge-3' },
    ...toMatched
]
const matchedStops: RevenueCenter[] = [{ locationId: '3', nodeId: 'offboard' }]
function betweenOffboardsPosition(
    fleet: FleetRules,
    distance: TrainDistance,
    faces: TileFace[] = betweenOffboards
) {
    const { state, rules, first, second } = position(
        { fleet, minimumCitiesAndTowns: 2 },
        faces,
        [],
        distance
    )
    state.stations[0] = {
        id: 'home',
        companyId: 'A',
        status: 'placed',
        position: { locationId: '1', nodeId: 'city', slot: 0 }
    }
    const home = { locationId: '1', nodeId: 'city' }
    const outside = { locationId: '0', nodeId: 'offboard' }
    return {
        evaluation: new RouteEvaluation(state, rules),
        inland: { ...first, start: home, paths: toMatched },
        through: { ...first, start: outside, paths: fromOffboard },
        beside: { ...second, start: outside, paths: fromOffboard }
    }
}
const two: TrainDistance = { measure: 'revenue-centers', maximum: 2 }

it('makes a matched end worth its route’s best stop, or a multiple of the other off-board', () => {
    const fleet: FleetRules = {
        sharedTrack: true,
        payOnce: {},
        matchedEnds: { stops: matchedStops, offboardMultiple: 2 },
        trains: { '3': { repeats: ['offboard'] } }
    }
    const { evaluation, inland, through, beside } = betweenOffboardsPosition(fleet, two)
    expect(evaluation.evaluateRoute('A', inland).result?.revenue).toBe(20 + 10 + 20)
    expect(evaluation.evaluate('A', [inland]).result?.revenue).toBe(20 + 10 + 20)
    expect(evaluation.evaluate('A', [through]).result?.revenue).toBe(30 + 20 + 10 + 60)
    expect(evaluation.evaluate('A', [inland, beside]).result?.routes).toMatchObject([
        { revenue: 20 + 10 + 20 },
        { revenue: 30 + 60 }
    ])
})

it('makes a matched end worth only the stops its own train counts, shared ones given once', () => {
    const fleet: FleetRules = {
        sharedTrack: true,
        payOnce: {},
        matchedEnds: { stops: matchedStops, offboardMultiple: 2 },
        trains: { '3': { repeats: ['offboard'] } }
    }
    // The far off-board is worth ƒ5, twice that ƒ10, below the home city's ƒ20.
    const cheap = [uncounted(offboard([0], staged([['yellow', 5]]))), ...betweenOffboards.slice(1)]
    const { evaluation, inland, beside } = betweenOffboardsPosition(fleet, two, cheap)
    const result = evaluation.evaluate('A', [inland, beside]).result
    // One train counts the home city and the town, and its matched end is worth ƒ20; the
    // other's is worth only what it counts itself, twice the ƒ5 off-board.
    expect(result?.revenue).toBe(20 + 10 + 20 + (5 + 10))
    expect(result?.routes.map((route) => route.revenue)).toEqual([20 + 10 + 20, 5 + 10])
})

it('counts off-boards toward neither a train’s distance nor the least cities and towns', () => {
    const { evaluation, inland } = betweenOffboardsPosition({ payOnce: {} }, two)
    expect(evaluation.evaluateRoute('A', inland).result?.distance).toBe(2)
    const short = betweenOffboardsPosition({ payOnce: {} }, { ...two, maximum: 1 })
    expect(short.evaluation.evaluateRoute('A', short.inland).reason).toContain('distance')
    const alone = {
        ...inland,
        paths: [
            { locationId: '1', pathId: 'edge-3' },
            { locationId: '0', pathId: 'edge-0' }
        ]
    }
    expect(evaluation.evaluateRoute('A', alone).reason).toContain('at least 2 cities or towns')
})

it('runs a train to no more off-boards than its limit', () => {
    const { evaluation, inland, through } = betweenOffboardsPosition(
        { payOnce: {} },
        { ...two, offboardLimit: 1 }
    )
    expect(evaluation.evaluateRoute('A', inland).result?.revenue).toBe(30)
    expect(evaluation.evaluateRoute('A', through).reason).toContain('only one off-board')
})
