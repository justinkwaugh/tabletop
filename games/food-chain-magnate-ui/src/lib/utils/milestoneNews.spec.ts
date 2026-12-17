import { describe, expect, it } from 'vitest'
import { Prng, assertExists } from '@tabletop/common'
import {
    ActionType,
    EmployeeType,
    MILESTONE_IDS,
    milestoneDefinition,
    MachineState,
    MilestoneId
} from '@tabletop/food-chain-magnate'
import { Table, staff } from '@tabletop/food-chain-magnate/testing'
import { milestonesReached } from './history.js'
import { MILESTONE_CHIP_NAMES, milestoneEffect, milestoneNews } from './milestoneNews.js'

function firstWorkingDay(chains = 2): Table {
    const table = new Table(chains, 11)
    return table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
}

describe('the milestones the table is told about', () => {
    it('names a milestone and who reached it as soon as the action brings it', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        table.edit(
            (state) =>
                void staff(
                    state,
                    playerId,
                    EmployeeType.RecruitingGirl,
                    EmployeeType.RecruitingGirl
                )
        )
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.KitchenTrainee })
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.ErrandBoy })
        expect(milestoneNews(table.processed, 'this')).toEqual([])
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.ManagementTrainee })
        expect(milestoneNews(table.processed, 'this')).toEqual([
            { milestone: MilestoneId.FirstToHireThree, playerIds: [playerId], fresh: true }
        ])
    })

    it('keeps it for the turn, fresh to a table with no seat while that chain goes on', () => {
        const table = firstWorkingDay(3)
        const playerId = table.active
        table.edit(
            (state) =>
                void staff(
                    state,
                    playerId,
                    EmployeeType.RecruitingGirl,
                    EmployeeType.RecruitingGirl,
                    EmployeeType.RecruitingGirl
                )
        )
        for (const employee of [
            EmployeeType.KitchenTrainee,
            EmployeeType.ErrandBoy,
            EmployeeType.Waitress,
            EmployeeType.Waitress
        ]) {
            table.act(playerId, { type: ActionType.Hire, employee })
        }
        const next = table.active
        expect(next).not.toBe(playerId)
        expect(milestoneNews(table.processed, 'this')).toEqual([
            { milestone: MilestoneId.FirstToHireThree, playerIds: [playerId], fresh: true }
        ])
        table.act(next, { type: ActionType.Hire, employee: EmployeeType.Waitress })
        expect(milestoneNews(table.processed, 'this')).toEqual([
            { milestone: MilestoneId.FirstToHireThree, playerIds: [playerId], fresh: false }
        ])
    })

    it('stays fresh for a chain that has not moved since', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        const other = table.hydrated.players.find((player) => player.playerId !== playerId)
        assertExists(other, 'a second chain')
        table.edit(
            (state) =>
                void staff(
                    state,
                    playerId,
                    EmployeeType.RecruitingGirl,
                    EmployeeType.RecruitingGirl,
                    EmployeeType.RecruitingGirl
                )
        )
        for (const employee of [
            EmployeeType.KitchenTrainee,
            EmployeeType.ErrandBoy,
            EmployeeType.Waitress,
            EmployeeType.Waitress
        ]) {
            table.act(playerId, { type: ActionType.Hire, employee })
        }
        expect(milestoneNews(table.processed, 'this', other.playerId)).toEqual([
            { milestone: MilestoneId.FirstToHireThree, playerIds: [playerId], fresh: true }
        ])
        expect(milestoneNews(table.processed, 'this', playerId)).toEqual([
            { milestone: MilestoneId.FirstToHireThree, playerIds: [playerId], fresh: false }
        ])
    })

    it('starts afresh after a clean up, and tells the turn just ended when asked', () => {
        const table = new Table(3, 11)
        const random = new Prng({ seed: 7, invocations: 0 })
        table.playBotUntil(MachineState.Payday, random, 4000)
        table.playBotUntil(MachineState.Restructuring, random, 4000)
        const first = table.processed.flatMap((action) =>
            milestonesReached(action).map((reached) => reached.milestone)
        )
        expect(first.length).toBeGreaterThan(0)
        expect(milestoneNews(table.processed, 'this')).toEqual([])
        const told = milestoneNews(table.processed, 'last').map((news) => news.milestone)
        expect(told).toEqual([...new Set(first)])

        const turn = table.processed.length
        table.playBotUntil(MachineState.Payday, random, 4000)
        table.playBotUntil(MachineState.Restructuring, random, 4000)
        const second = table.processed
            .slice(turn)
            .flatMap((action) => milestonesReached(action).map((reached) => reached.milestone))
        expect(milestoneNews(table.processed, 'last').map((news) => news.milestone)).toEqual([
            ...new Set(second)
        ])
    })

    it('words what a milestone gives for the chain that reads it', () => {
        expect(milestoneEffect(MilestoneId.FirstToLowerPrices, true)).toBe(
            'Your prices are $1 lower.'
        )
        expect(milestoneEffect(MilestoneId.FirstToLowerPrices, false)).toBe(
            'Their prices are $1 lower.'
        )
        for (const id of MILESTONE_IDS) {
            expect(milestoneEffect(id, false)).not.toMatch(/\byou(r)?\b/i)
        }
    })

    it('names every milestone for a chip as a first, shorter than its printed name', () => {
        for (const id of MILESTONE_IDS) {
            if (milestoneDefinition(id).name.startsWith('First')) {
                expect(MILESTONE_CHIP_NAMES[id]).toMatch(/^1st /)
            }
            expect(MILESTONE_CHIP_NAMES[id].length).toBeLessThan(
                milestoneDefinition(id).name.length
            )
        }
    })
})
