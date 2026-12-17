import { describe, expect, it } from 'vitest'
import { ActionSource, Prng } from '@tabletop/common'
import { isEndTurn } from '../actions/building.js'
import { draftTraining, takesTraining, turnTraining } from '../actions/staff.js'
import { EmployeeType } from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'
import { startingStructure, unusedManagerHires } from '../model/structure.js'
import { opening, staff } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

function firstWorkingDay(): Table {
    const table = new Table(2, 11)
    return table.playBotUntil(MachineState.Working, new Prng({ seed: 3, invocations: 0 }))
}

describe('the end of a working day', () => {
    it('comes by itself once nothing is left to do', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        const processed = table.act(playerId, {
            type: ActionType.Hire,
            employee: EmployeeType.KitchenTrainee
        })
        expect(processed.map((action) => [action.type, action.source])).toEqual([
            [ActionType.Hire, ActionSource.User],
            [ActionType.EndTurn, ActionSource.System]
        ])
        expect(table.state.machineState).toBe(MachineState.Working)
        expect(table.active).not.toBe(playerId)
    })

    it('remembers who a chain hired this turn, in order', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        table.edit(
            (state) =>
                void staff(
                    state,
                    playerId,
                    EmployeeType.RecruitingGirl,
                    EmployeeType.KitchenTrainee
                )
        )
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.Waitress })
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.ErrandBoy })
        const player = table.hydrated.getPlayerState(playerId)
        const hired = player.hired.map((id) => player.employee(id).type)
        expect(hired).toEqual([EmployeeType.Waitress, EmployeeType.ErrandBoy])
    })

    it('keeps the hire on record after the turn, until the next turn begins', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.Waitress })
        expect(table.active).not.toBe(playerId)
        expect(table.hydrated.getPlayerState(playerId).hired).toHaveLength(1)
        const random = new Prng({ seed: 5, invocations: 0 })
        table.playBotUntil(MachineState.Restructuring, random)
        expect(table.hydrated.players.flatMap((player) => player.hired)).toEqual([])
    })

    it('waits while an employee at work has yet to act', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        table.edit((state) => void staff(state, playerId, EmployeeType.KitchenTrainee))
        const processed = table.act(playerId, {
            type: ActionType.Hire,
            employee: EmployeeType.Waitress
        })
        expect(processed.map((action) => action.type)).toEqual([ActionType.Hire])
        expect(table.active).toBe(playerId)
    })

    it('waits while a trainer has someone on the beach to train', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        table.edit((state) => void staff(state, playerId, EmployeeType.Trainer))
        const processed = table.act(playerId, {
            type: ActionType.Hire,
            employee: EmployeeType.KitchenTrainee
        })
        expect(processed.map((action) => action.type)).toEqual([ActionType.Hire])
        expect(table.active).toBe(playerId)
    })
})

describe('hiring', () => {
    function trainees(table: Table, playerId: string): number {
        return table.hydrated
            .getPlayerState(playerId)
            .employees.filter((employee) => employee.type === EmployeeType.ManagementTrainee).length
    }

    it('brings the one card hired', () => {
        const table = firstWorkingDay()
        const playerId = table.active
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.ManagementTrainee })
        expect(trainees(table, playerId)).toBe(1)
        expect(table.hydrated.getPlayerState(playerId).milestones).toEqual([])
    })

    it('brings two management trainees more with the third hire of a turn, as a milestone', () => {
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
        expect(trainees(table, playerId)).toBe(0)
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.ManagementTrainee })
        expect(trainees(table, playerId)).toBe(3)
        expect(table.hydrated.getPlayerState(playerId).milestones).toEqual([
            MilestoneId.FirstToHireThree
        ])
    })
})

describe('what a drafted structure leaves its trainers to do', () => {
    it('finds someone on the beach who can be trained on', () => {
        const state = opening()
        const [player] = state.players
        const [trainer, trainee] = staff(
            state,
            player.playerId,
            EmployeeType.Trainer,
            EmployeeType.KitchenTrainee
        )
        expect(draftTraining(state, player, [trainer.id])).toEqual({ trainings: 1, taken: 1 })
        expect(draftTraining(state, player, [trainer.id, trainee.id])).toEqual({
            trainings: 1,
            taken: 0
        })
    })

    it('finds nobody among those with nowhere to go', () => {
        const state = opening()
        const [player] = state.players
        const [trainer] = staff(
            state,
            player.playerId,
            EmployeeType.Trainer,
            EmployeeType.Waitress,
            EmployeeType.BurgerChef
        )
        expect(draftTraining(state, player, [trainer.id])).toEqual({ trainings: 1, taken: 0 })
        expect(takesTraining(state, player, EmployeeType.Waitress, 1)).toBe(false)
        expect(takesTraining(state, player, EmployeeType.ErrandBoy, 1)).toBe(true)
    })

    it('has no trainings when no trainer goes to work', () => {
        const state = opening()
        const [player] = state.players
        staff(state, player.playerId, EmployeeType.Trainer, EmployeeType.KitchenTrainee)
        expect(draftTraining(state, player, [])).toEqual({ trainings: 0, taken: 0 })
    })

    it('counts the trainings left over when the beach is too small for them', () => {
        const state = opening()
        const [player] = state.players
        const [first, second] = staff(
            state,
            player.playerId,
            EmployeeType.Trainer,
            EmployeeType.Trainer,
            EmployeeType.ErrandBoy
        )
        expect(draftTraining(state, player, [first.id, second.id])).toEqual({
            trainings: 2,
            taken: 1
        })
    })

    it('gives one person to one trainer unless the salaries milestone is held', () => {
        const state = opening()
        const [player] = state.players
        const [first, second] = staff(
            state,
            player.playerId,
            EmployeeType.Trainer,
            EmployeeType.Trainer,
            EmployeeType.KitchenTrainee
        )
        expect(draftTraining(state, player, [first.id, second.id]).taken).toBe(1)
        player.milestones.push(MilestoneId.FirstToPayTwentyInSalaries)
        expect(draftTraining(state, player, [first.id, second.id]).taken).toBe(2)
    })

    it('lets a coach take one person two steps or two people one', () => {
        const state = opening()
        const [player] = state.players
        const [coach] = staff(
            state,
            player.playerId,
            EmployeeType.Coach,
            EmployeeType.KitchenTrainee
        )
        expect(draftTraining(state, player, [coach.id])).toEqual({ trainings: 2, taken: 2 })
    })
})

describe('what the trainers at work find during the day', () => {
    it('counts those on the beach and what has been used', () => {
        const state = opening()
        const [player] = state.players
        const [trainer, trainee] = staff(
            state,
            player.playerId,
            EmployeeType.Trainer,
            EmployeeType.ErrandBoy
        )
        player.working = [trainer.id]
        const turn = state.workTurn()
        expect(turnTraining(state, player, turn)).toEqual({ trainings: 1, taken: 1 })
        player.working = [trainer.id, trainee.id]
        expect(turnTraining(state, player, turn)).toEqual({ trainings: 1, taken: 0 })
        turn.trainingsUsed[trainer.id] = 1
        expect(turnTraining(state, player, turn)).toEqual({ trainings: 0, taken: 0 })
    })
})

describe('where a new structure starts', () => {
    it('is with those who worked the turn before', () => {
        const state = opening()
        const [player] = state.players
        const workers = staff(state, player.playerId, EmployeeType.Waitress, EmployeeType.Trainer)
        player.previousWorking = workers.map((employee) => employee.id)
        player.working = []
        expect(startingStructure(state, player)).toEqual(workers.map((employee) => employee.id))
    })

    it('leaves out those who are gone or busy with a campaign', () => {
        const state = opening()
        const [player] = state.players
        const [waitress] = staff(state, player.playerId, EmployeeType.Waitress)
        player.previousWorking = [waitress.id, 'fired']
        player.working = []
        expect(startingStructure(state, player)).toEqual([waitress.id])
    })

    it('is with nobody when they no longer fit', () => {
        const state = opening()
        const [player] = state.players
        const managers = staff(
            state,
            player.playerId,
            ...Array<EmployeeType>(state.ceoSlotsOf(player) + 1).fill(
                EmployeeType.ManagementTrainee
            )
        )
        player.previousWorking = managers.map((employee) => employee.id)
        player.working = []
        expect(startingStructure(state, player)).toEqual([])
    })
})

describe('hires that lower the salaries when left unused', () => {
    function recruitingDay() {
        const table = firstWorkingDay()
        const playerId = table.active
        let manager = ''
        table.edit((state) => {
            const [hired] = staff(
                state,
                playerId,
                EmployeeType.RecruitingManager,
                EmployeeType.Trainer
            )
            manager = hired.id
        })
        return { table, playerId, manager }
    }

    it('are spent only after the CEO’s hire', () => {
        const { table, playerId, manager } = recruitingDay()
        const byManager = {
            type: ActionType.Hire,
            employee: EmployeeType.Waitress,
            recruiterId: manager
        }
        expect(() => table.act(playerId, byManager)).toThrow(
            'The CEO and the recruiting girls must hire first'
        )
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.Waitress })
        table.act(playerId, byManager)
        expect(unusedManagerHires(table.hydrated.getPlayerState(playerId))).toBe(1)
    })

    it('come back when a card hired from an empty deck is not trained on', () => {
        const { table, playerId, manager } = recruitingDay()
        table.edit((state) => {
            state.supply[EmployeeType.KitchenTrainee] = 0
        })
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.Waitress })
        table.act(playerId, { type: ActionType.Hire, employee: EmployeeType.KitchenTrainee })
        expect(table.hydrated.getPlayerState(playerId).recruits[manager]).toBe(1)

        const [ended] = table.act(playerId, { type: ActionType.EndTurn })
        expect(isEndTurn(ended) && ended.metadata).toEqual({
            untrained: [EmployeeType.KitchenTrainee]
        })
        const player = table.hydrated.getPlayerState(playerId)
        expect(player.employees.map((employee) => employee.type)).not.toContain(
            EmployeeType.KitchenTrainee
        )
        expect(player.recruits).toEqual({ ceo: 1 })
        expect(unusedManagerHires(player)).toBe(2)
    })
})
