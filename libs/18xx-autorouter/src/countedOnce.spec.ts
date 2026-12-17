import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import {
    RouteEvaluation,
    createCityTileFace as city,
    createOffboardTileFace as offboard,
    createStagedTileRevenue as staged,
    createTownTileFace as town,
    type FleetRules,
    type FleetTrainPolicy,
    type RevenueCenter,
    type RouteRules,
    type TileFace,
    type TrainDistance,
    type TrainRunningState
} from '@tabletop/18xx'
import { Autorouter, routeProblemKey } from './autorouter.js'
import { exhaustiveFleetValue } from './testing/exhaustiveRevenue.js'
import { generated, random } from './testing/generatedFleet.js'
import { linePosition } from './testing/linePosition.js'

const router = await Autorouter.create(
    new Uint8Array(await readFile(new URL('../esm/solver.wasm', import.meta.url))).buffer
)

const EveryKind: FleetTrainPolicy = { repeats: ['city', 'town', 'offboard'] }
const Offboards: FleetTrainPolicy = { repeats: ['offboard'] }

function offboardStops(rules: RouteRules): RevenueCenter[] {
    return rules.map.definition.locations.flatMap(({ id, preprintedTile }) =>
        preprintedTile.nodes.flatMap((node) =>
            node.kind === 'offboard' ? [{ locationId: id, nodeId: node.id }] : []
        )
    )
}

/** Trains that count each city and town once among them, but for those named, as 1839's do. */
function countedOnce(
    kinds: readonly string[],
    repeating: readonly string[],
    matched: readonly RevenueCenter[]
): FleetRules {
    return {
        payOnce: {},
        matchedEnds: { stops: matched, offboardMultiple: 2 },
        trains: Object.fromEntries(
            kinds.map((kind) => [kind, repeating.includes(kind) ? EveryKind : Offboards])
        )
    }
}

function country(seed: number): { state: TrainRunningState; rules: RouteRules } {
    const kinds = Fleets[seed % Fleets.length]
    const { state, rules } = generated(seed, 1, kinds, undefined, 'countries')
    const next = random(seed)
    const matched = offboardStops(rules).filter(() => next() < 0.4)
    const barred = offboardStops(rules).filter(() => next() < 0.1)
    const isStop = (stops: readonly RevenueCenter[], center: RevenueCenter) =>
        stops.some((stop) => stop.locationId === center.locationId && stop.nodeId === center.nodeId)
    return {
        state,
        rules: {
            ...rules,
            requiresCity: () => seed % 3 === 0,
            minimumCitiesAndTowns: seed % 4 === 0 ? 0 : 2,
            stopAllowed: (_state, _companyId, center) => !isStop(barred, center),
            passesStations: () => seed % 5 === 0,
            fleet: countedOnce(kinds, seed % 2 ? ['R3'] : [], matched)
        }
    }
}

const Fleets: readonly (readonly string[])[] = [
    ['R2', 'R3'],
    ['S3', 'R3'],
    ['S3'],
    ['R2', 'R2', 'C2'],
    ['C2', 'P21'],
    ['P21', 'S3', 'R2'],
    ['R3', 'R3']
]

it('finds the best run that trying every combination finds, off-boards paying every train', () => {
    let matchedRuns = 0
    for (let seed = 1; seed <= 84; seed++) {
        const { state, rules } = country(seed)
        const solved = router.solve(state, rules, 'A')
        expect(solved.exhaustive, `seed ${seed}`).toBe(true)
        expect(solved.result.revenue, `seed ${seed}`).toBe(exhaustiveFleetValue(state, rules, 'A'))
        const matched = rules.fleet?.matchedEnds?.stops ?? []
        if (
            solved.result.routes.some((route) =>
                route.payments.some((payment) =>
                    matched.some((stop) => stop.locationId === payment.locationId)
                )
            )
        )
            matchedRuns++
    }
    expect(matchedRuns).toBeGreaterThan(5)
})

it('proves runs on larger maps, each checked by the game', () => {
    for (let seed = 1; seed <= 4; seed++) {
        const kinds = ['R3', 'C2', 'S3']
        const { state, rules } = generated(seed, 2, kinds, undefined, 'countries')
        const fleet = countedOnce(kinds, ['R3'], offboardStops(rules).slice(0, 2))
        const solved = router.solve(state, { ...rules, fleet, minimumCitiesAndTowns: 2 }, 'A')
        expect(solved.exhaustive, `seed ${seed}`).toBe(true)
    }
})

const offboardOf = (sides: readonly (0 | 3)[], amount: number): TileFace => {
    const face = offboard(sides, staged([['yellow', amount]]))
    return { ...face, nodes: face.nodes.map((node) => ({ ...node, uncounted: true })) }
}

/** An off-board, the home city, a town and an off-board: what one route from end to end visits. */
function line(
    fleet: FleetRules,
    trains: readonly TrainDistance[],
    stopGroups: Readonly<Record<number, string>> = {}
) {
    const position = linePosition(
        [
            offboardOf([0], 30),
            city('yellow', [3, 0], 20, 1),
            town('yellow', [[3, 0]], 10),
            offboardOf([3], 0)
        ],
        trains,
        stopGroups,
        { minimumCitiesAndTowns: 2, fleet }
    )
    position.state.stations = [
        {
            id: 'home',
            companyId: 'A',
            status: 'placed',
            position: { locationId: '1', nodeId: 'city', slot: 0 }
        }
    ]
    return position
}

const two: TrainDistance = { measure: 'revenue-centers', maximum: 2 }
const matchedEnds = {
    stops: [{ locationId: '3', nodeId: 'offboard' }],
    offboardMultiple: 2
}

const matching: FleetRules = { payOnce: {}, matchedEnds, trains: { '0': Offboards } }

it('reaches both off-boards beyond a train’s distance, the matched one for twice the other', () => {
    const { state, rules } = line(matching, [two])
    const solved = router.solve(state, rules, 'A')
    expect(solved.exhaustive).toBe(true)
    expect(solved.result.revenue).toBe(30 + 20 + 10 + 60)
})

it('runs no train to two off-boards of one country, nor a limited one to two of any', () => {
    const oneCountry = line(matching, [two], { 0: 'black', 3: 'black' })
    expect(router.solve(oneCountry.state, oneCountry.rules, 'A').result.revenue).toBe(30 + 20 + 10)
    const limited = line(matching, [{ ...two, offboardLimit: 1 }])
    expect(router.solve(limited.state, limited.rules, 'A').result.revenue).toBe(30 + 20 + 10)
})

it('counts an off-board apart from the cities of a train with extra towns', () => {
    const position = linePosition(
        [
            city('yellow', [0], 20, 1),
            town('yellow', [[3, 0]], 10),
            city('yellow', [3, 0], 40, 1),
            offboardOf([3], 50)
        ],
        [{ measure: 'revenue-centers', maximum: 2, extraTowns: 1 }],
        {},
        { minimumCitiesAndTowns: 2, fleet: { payOnce: {}, trains: { '0': Offboards } } }
    )
    expect(router.solve(position.state, position.rules, 'A').result.revenue).toBe(120)
})

it('keys a company’s runs by its repeated stops, matched ends and off-board limits', () => {
    const keys = [
        line(matching, [two]),
        line({ ...matching, trains: { '0': EveryKind } }, [two]),
        line({ ...matching, matchedEnds: { ...matchedEnds, offboardMultiple: 3 } }, [two]),
        line(matching, [{ ...two, offboardLimit: 1 }])
    ].map(({ state, rules }) => routeProblemKey(state, rules, 'A'))
    expect(new Set(keys).size).toBe(keys.length)
})

it('refuses stops repeated by a train whose paying stops are limited', () => {
    const limited: FleetTrainPolicy = {
        ...EveryKind,
        payingStopLimit: { count: 1, kinds: ['city'] }
    }
    const { state, rules } = line({ payOnce: {}, trains: { '0': limited } }, [two])
    expect(() => router.solve(state, rules, 'A')).toThrow('Unsupported fleet train policy')
})

it('runs nothing with no trains', () => {
    const { state, rules } = line(matching, [])
    expect(router.solve(state, rules, 'A').result.routes).toEqual([])
    expect(new RouteEvaluation(state, rules).cannotRun('A')).toBe(true)
})
