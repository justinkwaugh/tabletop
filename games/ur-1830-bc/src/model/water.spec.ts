import { describe, expect, it } from 'vitest'
import { Era, WaterworkKind } from '../components/eras.js'
import { KingdomId } from '../components/kingdoms.js'
import {
    PRINTED_CANALS,
    RIVER_COURSES,
    RiverId,
    canalId,
    isRiver,
    neighbours,
    type CanalId,
    type HexId
} from '../components/map.js'
import { Table } from '../testing/table.js'
import { RainStage, type HydratedUrGameState, type Waterwork } from './gameState.js'
import {
    allocationProblem,
    applyAllocation,
    flowWater,
    forcedAllocation,
    pendingFrame,
    usableWater,
    wetCanals
} from './water.js'

// A river area and a run of land areas leading away from it, clear of other rivers and of the
// board's own canals.
function runFromRiver(length: number): { river: HexId; land: HexId[] } {
    const printed = new Set(PRINTED_CANALS.flatMap((id) => id.split('-')))
    const grow = (path: HexId[]): HexId[] | undefined => {
        if (path.length === length + 1) return path
        for (const next of neighbours(path[path.length - 1])) {
            if (isRiver(next) || printed.has(next) || path.includes(next)) continue
            if (path.slice(0, -1).some((earlier) => neighbours(earlier).includes(next))) continue
            const found = grow([...path, next])
            if (found) return found
        }
        return undefined
    }
    for (const river of RIVER_COURSES[RiverId.One]) {
        const path = grow([river])
        if (path) return { river, land: path.slice(1) }
    }
    throw Error('No run of land beside river one')
}

const { river, land } = runFromRiver(4)
const [a, b, c, d] = land
const run: CanalId[] = [canalId(river, a), canalId(a, b), canalId(b, c), canalId(c, d)]

function waterwork(hexId: HexId, kind: WaterworkKind, era: Era): Waterwork {
    return { hexId, kind, era, kingdomId: KingdomId.Akkad }
}

function wetOf(waterworks: Waterwork[]): CanalId[] {
    const wet = wetCanals({ canals: run, waterworks })
    return run.filter((id) => wet.has(id))
}

describe('canals water can reach', () => {
    it('are dry without a reservoir', () => {
        expect(wetOf([waterwork(a, WaterworkKind.Pump, Era.Two)])).toEqual([])
    })

    it('run one step from a reservoir onto land', () => {
        expect(wetOf([waterwork(river, WaterworkKind.Reservoir, Era.One)])).toEqual([run[0]])
    })

    it('run as far as a fed pump reaches', () => {
        const reservoir = waterwork(river, WaterworkKind.Reservoir, Era.One)
        expect(wetOf([reservoir, waterwork(a, WaterworkKind.Pump, Era.Two)])).toEqual(
            run.slice(0, 3)
        )
    })

    it('stop at another pump, which pumps on with its own reach', () => {
        const reservoir = waterwork(river, WaterworkKind.Reservoir, Era.One)
        const mill = waterwork(a, WaterworkKind.Pump, Era.Millennium)
        expect(wetOf([reservoir, mill, waterwork(b, WaterworkKind.Pump, Era.One)])).toEqual(
            run.slice(0, 3)
        )
    })

    it('include the canals of a mill fed through another pump', () => {
        const reservoir = waterwork(river, WaterworkKind.Reservoir, Era.One)
        const pump = waterwork(a, WaterworkKind.Pump, Era.One)
        expect(wetOf([reservoir, pump, waterwork(b, WaterworkKind.Pump, Era.Millennium)])).toEqual(
            run
        )
    })
})

// A rainy season in which a reservoir on the river holds three water, with a pump on the first
// land of the run; the players own the pump's land and the next.
function rainAtReservoir(): HydratedUrGameState {
    const state = new Table(3).hydrated
    const [owner] = state.seatOrder
    state.canals = [...run]
    state.waterworks = [
        waterwork(river, WaterworkKind.Reservoir, Era.Three),
        waterwork(a, WaterworkKind.Pump, Era.One)
    ]
    state.land = {
        [a]: { playerId: owner, flipped: false },
        [b]: { playerId: owner, flipped: false }
    }
    state.rain = {
        stage: RainStage.RiverOne,
        reached: river,
        water: 0,
        atJunctionFour: 0,
        atJunctionFive: 0,
        frames: [{ id: river, hexId: river, amount: 3, visited: [], decided: false }],
        irrigated: []
    }
    return state
}

describe('dividing the water (docs/rulings.md)', () => {
    it('uses all of a reservoir’s water at once (t3210605)', () => {
        const state = rainAtReservoir()
        const { frame } = pendingFrame(state)
        expect(
            allocationProblem(state, frame, { irrigate: [], forward: [{ hexId: a, amount: 1 }] })
        ).toBe('All the water that can be used must be used')
        expect(
            allocationProblem(state, frame, { irrigate: [], forward: [{ hexId: a, amount: 2 }] })
        ).toBeUndefined()
    })

    it('sends a pump no more water than it can use', () => {
        const state = rainAtReservoir()
        const { frame } = pendingFrame(state)
        expect(usableWater(state, frame)).toBe(2)
        expect(
            allocationProblem(state, frame, { irrigate: [], forward: [{ hexId: a, amount: 3 }] })
        ).toBe('More water than that pump can use')
    })

    it('waters land and a dead-end pump without sending water there to come back', () => {
        const state = rainAtReservoir()
        const [owner] = state.seatOrder
        const end = neighbours(river).find(
            (hexId) =>
                !isRiver(hexId) &&
                !land.includes(hexId) &&
                !PRINTED_CANALS.some((id) => id.split('-').includes(hexId))
        )
        if (!end) throw Error('No second land beside the reservoir')
        state.canals = [canalId(river, a), canalId(river, end)]
        state.waterworks = [
            waterwork(river, WaterworkKind.Reservoir, Era.Three),
            waterwork(end, WaterworkKind.Pump, Era.Three)
        ]
        state.land[end] = { playerId: owner, flipped: false }

        expect(forcedAllocation(state, pendingFrame(state).frame)).toEqual({
            irrigate: [a],
            forward: [{ hexId: end, amount: 1 }]
        })
        const { steps } = flowWater(state)
        expect(steps.filter((step) => step.kind === 'returned')).toEqual([
            { kind: 'returned', hexId: river, amount: 1 }
        ])
        expect(state.rain?.irrigated.map((entry) => entry.hexId)).toEqual([a, end])
    })

    it('sends pumps their water in the order they are listed (open question 1)', () => {
        const state = rainAtReservoir()
        state.waterworks.push(waterwork(c, WaterworkKind.Pump, Era.One))
        applyAllocation(state, 0, {
            irrigate: [],
            forward: [
                { hexId: c, amount: 1 },
                { hexId: a, amount: 2 }
            ]
        })
        expect(pendingFrame(state).frame).toMatchObject({ hexId: c, amount: 1, parentId: river })
    })

    it('lets what a reservoir cannot place run downstream (2003 rules; 2e 6.1)', () => {
        const state = rainAtReservoir()
        const { steps } = flowWater(state)

        expect(steps.filter((step) => step.kind === 'returned')).toEqual([
            { kind: 'returned', hexId: river, amount: 1 }
        ])
        expect(state.rain?.irrigated.map((entry) => entry.hexId)).toEqual([a, b])
    })

    it('divides water a pump gives back again (2003 rules; 2e 6.1)', () => {
        // More than the pump can use: games recorded before pumps were capped could send it.
        const state = rainAtReservoir()
        applyAllocation(state, 0, { irrigate: [], forward: [{ hexId: a, amount: 3 }] })
        const { steps } = flowWater(state)

        expect(steps.filter((step) => step.kind === 'returned')).toEqual([
            { kind: 'returned', hexId: a, amount: 1, toHexId: river },
            { kind: 'returned', hexId: river, amount: 1 }
        ])
        expect(state.rain?.irrigated.map((entry) => entry.hexId)).toEqual([a, b])
    })

    it('keeps land a pump still to divide was sent water for', () => {
        // Pumps at a and c each hold one water from the reservoir; both reach only b. The pump at
        // a divides first and must leave b to the water sent to c.
        const state = rainAtReservoir()
        const [owner] = state.seatOrder
        state.waterworks.push(waterwork(c, WaterworkKind.Pump, Era.One))
        state.land = { [b]: { playerId: owner, flipped: false } }
        const sent = { visited: [], decided: false, parentId: river }
        state.rain!.frames = [
            { id: river, hexId: river, amount: 0, visited: [], decided: true },
            { id: `${river}>${c}`, hexId: c, amount: 1, ...sent },
            { id: `${river}>${a}`, hexId: a, amount: 1, ...sent }
        ]
        const { frame } = pendingFrame(state)

        expect(usableWater(state, frame)).toBe(0)
        expect(allocationProblem(state, frame, { irrigate: [b], forward: [] })).toBe(
            'That land is out of reach'
        )
        flowWater(state)
        expect(state.rain?.irrigated).toEqual([{ hexId: b, kingdomId: KingdomId.Akkad }])
    })
})
