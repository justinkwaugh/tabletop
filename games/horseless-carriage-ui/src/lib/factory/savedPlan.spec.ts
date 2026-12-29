import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Dimension, type BuildOrder } from '@tabletop/horseless-carriage'
import { SavedPlans, type PlanOwner } from './savedPlan.js'

function planAt(x: number): BuildOrder {
    return { stations: [], indicators: [{ stationId: 'a', x, y: 2, dimension: Dimension.Speed }] }
}
const PLAN = planAt(1)
const ANN: PlanOwner = {
    gameId: 'game',
    playerId: 'ann',
    year: 3,
    handedIn: undefined,
    isScenario: false
}

beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => kept.set(key, value)
    })
})
afterEach(() => vi.unstubAllGlobals())

it('keeps the plan of a game for its player and year, through a reload', () => {
    new SavedPlans().keep(ANN, PLAN)
    const reloaded = new SavedPlans()
    expect(reloaded.find(ANN)).toEqual(PLAN)
    expect(reloaded.find({ ...ANN, year: 4 })).toBeUndefined()
    expect(reloaded.find({ ...ANN, playerId: 'ben' })).toBeUndefined()
})

it('keeps the plan of a scenario only while its table is open', () => {
    const scenario = { ...ANN, isScenario: true }
    const plans = new SavedPlans()
    plans.keep(scenario, PLAN)
    expect(plans.find(scenario)).toEqual(PLAN)
    expect(new SavedPlans().find(scenario)).toBeUndefined()
})

it('keeps the plans of a game and of an exploration of it apart', () => {
    const plans = new SavedPlans()
    plans.keep(ANN, PLAN)
    plans.keep({ ...ANN, gameId: 'exploration' }, planAt(5))
    expect(plans.find(ANN)).toEqual(PLAN)
})

it('gives way to a plan that was handed in later, until that one is changed', () => {
    const plans = new SavedPlans()
    plans.keep(ANN, PLAN)
    const returned = { ...ANN, handedIn: planAt(7) }
    expect(plans.find(returned)).toBeUndefined()
    plans.keep(returned, planAt(8))
    expect(plans.find(returned)).toEqual(planAt(8))
    expect(new SavedPlans().find({ ...ANN, handedIn: planAt(7) })).toEqual(planAt(8))
})
