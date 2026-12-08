import { describe, expect, it } from 'vitest'
import { MachineState, PlanKind, emptyPlan, isPlanningState } from '@tabletop/dicke-kartoffeln'
import { playUntil, startingTable, submit } from '$lib/testing/sessionHarness.js'
import { planSealedNow } from './planReplay.js'

describe('a plan replayed in a later year', () => {
    it('is sealed with the farmers planning now', () => {
        const firstYear = submit(startingTable(), 'p1', emptyPlan(PlanKind.TakeCompost))
        const kept = firstYear.actions[0]
        expect(kept.simultaneousGroupId).toBe(`1-${MachineState.TakingCompost}`)

        const secondYear = playUntil(
            firstYear,
            (table) =>
                table.state.years.series.length === 2 && isPlanningState(table.state.machineState)
        )

        expect(planSealedNow(secondYear.state, kept)).toEqual({
            ...kept,
            simultaneousGroupId: `2-${secondYear.state.machineState}`
        })
    })

    it('leaves any other action as it was recorded', () => {
        const table = playUntil(startingTable(), (played) =>
            played.actions.some((action) => action.playerId === undefined)
        )
        const systemAction = table.actions.find((action) => action.playerId === undefined)

        expect(systemAction && planSealedNow(table.state, systemAction)).toBeUndefined()
    })
})
