// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    Dimension,
    StationType,
    draftLayout,
    emptyOrder,
    type BuildOrder
} from '@tabletop/horseless-carriage'
import { amendPlan, pushStage, type Selection } from '../model/stagedSelection.js'
import { scenario } from '../../testing/scenarios.js'
import { UPRIGHT } from './placing.js'
import {
    arrowCells,
    countArrows,
    isEmptyPlan,
    withArrow,
    withExpansion,
    withStation,
    withStationAt,
    withStationMoved,
    withoutStation
} from './planning.js'

const { factory } = scenario('first-year').getPlayerState('ann')
const BRAKES = StationType.Brakes

function brakesAt(x: number, y: number) {
    const { plan, id } = withStation(emptyOrder(), 1, BRAKES, { x, y, ...UPRIGHT })
    const arrow = { x, y: y - 1, dimension: Dimension.Safety, stationId: id }
    return { plan: withArrow(plan, arrow), id, arrow }
}

describe('a plan', () => {
    it('numbers its stations apart', () => {
        const first = withStation(emptyOrder(), 1, BRAKES, { x: 7, y: 3, ...UPRIGHT })
        const second = withStation(first.plan, 1, BRAKES, { x: 9, y: 3, ...UPRIGHT })
        expect(second.id).not.toBe(first.id)
        expect(second.plan.stations).toHaveLength(2)
    })

    it('takes the arrows of a station away with it', () => {
        const { plan, id } = brakesAt(8, 3)
        expect(isEmptyPlan(withoutStation(plan, id))).toBe(true)
    })

    it('moves the arrows along on their side', () => {
        const { plan, id } = brakesAt(8, 3)
        const [station] = plan.stations
        const moved = withStationAt(factory, plan, station, { x: 9, y: 5, ...UPRIGHT })
        expect(moved.stations).toEqual([{ ...station, x: 9, y: 5 }])
        expect(moved.indicators).toEqual([
            { x: 9, y: 4, dimension: Dimension.Safety, stationId: id }
        ])
        expect(countArrows(moved.indicators, id, Dimension.Safety)).toBe(1)
    })

    it('gives an arrow another side where its own has no room', () => {
        const { plan, id } = brakesAt(8, 3)
        const [station] = plan.stations
        const moved = withStationAt(factory, plan, station, { x: 9, y: 0, ...UPRIGHT })
        const [arrow] = moved.indicators
        expect(arrow.stationId).toBe(id)
        const free = arrowCells(draftLayout(factory, { ...moved, indicators: [] }), {
            ...station,
            x: 9,
            y: 0
        })
        expect(free).toContainEqual({ x: arrow.x, y: arrow.y })
    })

    it('has one floor or none', () => {
        const floor = { x: 0, y: -6, ...UPRIGHT }
        const plan = withExpansion(emptyOrder(), floor)
        expect(plan.expansion).toEqual(floor)
        expect(isEmptyPlan(withExpansion(plan, undefined))).toBe(true)
    })
})

describe('a piece that is moved', () => {
    const place = (x: number, y: number) => ({ x, y, ...UPRIGHT })
    const move = (id: string, x: number, y: number) => (plan: BuildOrder) =>
        withStationMoved(factory, plan, id, place(x, y))
    const first = withStation(emptyOrder(), 1, BRAKES, place(7, 3))
    const second = withStation(first.plan, 1, BRAKES, place(9, 5))
    const steps = (...plans: BuildOrder[]) =>
        plans.reduce<Selection>((selection, plan) => pushStage(selection, 'plan', plan), {})
    const history = ({ plan }: Selection) => {
        const values: BuildOrder[] = []
        for (let entry = plan; entry; entry = entry.previous) values.push(entry.value)
        return values.map(({ stations }) => stations.map(({ x, y }) => [x, y]))
    }

    it('lies in its new place in the plans that Undo goes back to', () => {
        const plans = steps(emptyOrder(), first.plan, second.plan)
        expect(history(amendPlan(plans, move(first.id, 7, 5)))).toEqual([
            [
                [7, 5],
                [9, 5]
            ],
            [[7, 5]],
            []
        ])
    })

    it('leaves the plans alone in which its new place is taken', () => {
        const plans = steps(first.plan, second.plan, withoutStation(second.plan, second.id))
        expect(history(amendPlan(plans, move(first.id, 9, 5)))).toEqual([
            [[9, 5]],
            [
                [7, 3],
                [9, 5]
            ],
            [[7, 3]]
        ])
    })
})
