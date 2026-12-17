import { describe, expect, it } from 'vitest'
import { EmployeeType } from '../components/employees.js'
import { Good } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { opening, staff } from '../testing/position.js'
import { drawsSalary, paydayProblem, salaryBill } from './payday.js'
import { excess, hiringCapacity, joinProblem, structureFit } from './structure.js'

describe('the company structure', () => {
    it('takes as many cards as the CEO has slots', () => {
        const three = Array<EmployeeType>(3).fill(EmployeeType.Waitress)
        expect(structureFit(three, 3).fits).toBe(true)
        expect(structureFit([...three, EmployeeType.Waitress], 3).fits).toBe(false)
        expect(structureFit(three, 2).fits).toBe(false)
    })

    it('counts a manager against the CEO and adds the manager’s own slots', () => {
        const fit = structureFit(
            [
                EmployeeType.ManagementTrainee,
                EmployeeType.Waitress,
                EmployeeType.Waitress,
                EmployeeType.Waitress,
                EmployeeType.KitchenTrainee
            ],
            3
        )
        expect(fit).toEqual({ managers: 1, staff: 4, slots: 5, fits: true })
        expect(
            structureFit(
                [EmployeeType.ManagementTrainee, ...Array(5).fill(EmployeeType.Waitress)],
                3
            ).fits
        ).toBe(false)
    })

    it('lets a card join only where there is room for it', () => {
        const waitresses = Array<EmployeeType>(3).fill(EmployeeType.Waitress)
        expect(joinProblem(waitresses.slice(0, 2), EmployeeType.Waitress, 3)).toBeUndefined()
        expect(joinProblem(waitresses, EmployeeType.Waitress, 3)).toBe('There is no open slot')
        const managers = Array<EmployeeType>(3).fill(EmployeeType.ManagementTrainee)
        expect(joinProblem(managers, EmployeeType.ManagementTrainee, 3)).toBe(
            'The CEO has no slot for another manager'
        )
    })

    it('lets a manager come back to a structure left with more staff than slots', () => {
        const left = [
            EmployeeType.ManagementTrainee,
            ...Array<EmployeeType>(5).fill(EmployeeType.Waitress)
        ]
        const fit = structureFit(left, 3)
        expect(fit.fits).toBe(false)
        expect(excess(fit)).toBe(1)
        expect(joinProblem(left, EmployeeType.Waitress, 3)).toBe('There is no open slot')
        expect(joinProblem(left, EmployeeType.ManagementTrainee, 3)).toBeUndefined()
        expect(excess(structureFit([...left, EmployeeType.ManagementTrainee], 3))).toBe(0)
    })

    it('lets managers report to the CEO alone', () => {
        const managers = Array<EmployeeType>(4).fill(EmployeeType.ManagementTrainee)
        expect(structureFit(managers, 3).fits).toBe(false)
        expect(structureFit(managers.slice(0, 3), 3)).toMatchObject({ slots: 9, fits: true })
        expect(structureFit(managers, 4).fits).toBe(true)
    })

    it('hires once for the CEO and once more for every hire on a card at work', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        expect(hiringCapacity(player)).toBe(1)
        staff(state, first, EmployeeType.RecruitingGirl, EmployeeType.RecruitingManager)
        expect(hiringCapacity(player)).toBe(4)
        player.working = []
        expect(hiringCapacity(player)).toBe(1)
    })
})

describe('payday', () => {
    it('pays nobody on an entry-level card', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        staff(
            state,
            first,
            EmployeeType.ManagementTrainee,
            EmployeeType.KitchenTrainee,
            EmployeeType.BurgerCook,
            EmployeeType.JuniorVicePresident
        )
        expect(salaryBill(player, [])).toMatchObject({
            salaried: 2,
            gross: 10,
            discount: 0,
            due: 10
        })
    })

    it('pays the employees on the beach as well as those at work', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        staff(state, first, EmployeeType.BurgerCook, EmployeeType.PizzaCook)
        player.working = []
        expect(salaryBill(player, []).due).toBe(10)
    })

    it('takes $5 off for each hire a recruiting manager left unused', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        const [manager] = staff(
            state,
            first,
            EmployeeType.RecruitingManager,
            EmployeeType.BurgerCook,
            EmployeeType.PizzaCook
        )
        expect(salaryBill(player, [])).toMatchObject({ gross: 15, discount: 10, due: 5 })
        player.recruits[manager.id] = 1
        expect(salaryBill(player, [])).toMatchObject({ discount: 5, due: 10 })
        expect(salaryBill(player, [manager.id])).toMatchObject({ gross: 10, discount: 0, due: 10 })
    })

    it('never pays a chain for its discounts', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        player.milestones.push(MilestoneId.FirstToTrain)
        staff(state, first, EmployeeType.BurgerCook, EmployeeType.HrDirector)
        expect(salaryBill(player, [])).toMatchObject({
            salaried: 2,
            gross: 10,
            discount: 10,
            due: 0
        })
    })

    it('pays marketeers nothing once the chain has placed the first billboard', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        const [manager, cook] = staff(
            state,
            first,
            EmployeeType.CampaignManager,
            EmployeeType.BurgerCook
        )
        expect(drawsSalary(player, manager)).toBe(true)
        player.milestones.push(MilestoneId.FirstBillboard)
        expect(drawsSalary(player, manager)).toBe(false)
        expect(drawsSalary(player, cook)).toBe(true)
    })

    it('makes a chain let employees go until it can pay', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        const [burgers, pizzas] = staff(
            state,
            first,
            EmployeeType.BurgerCook,
            EmployeeType.PizzaCook
        )
        player.cash = 5
        expect(paydayProblem(state, player, [])).toBeDefined()
        expect(paydayProblem(state, player, [burgers.id])).toBeUndefined()
        expect(paydayProblem(state, player, [burgers.id, burgers.id])).toBeDefined()
        expect(paydayProblem(state, player, ['nobody'])).toBeDefined()
        player.cash = 10
        expect(paydayProblem(state, player, [])).toBeUndefined()
        expect(paydayProblem(state, player, [pizzas.id])).toBeUndefined()
    })

    it('keeps a busy marketeer until everyone else on a salary is gone and it still cannot pay', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const player = state.getPlayerState(first)
        const [marketeer, cook] = staff(
            state,
            first,
            EmployeeType.CampaignManager,
            EmployeeType.BurgerCook
        )
        player.working = [cook.id]
        state.campaigns.push({
            tile: 1,
            playerId: first,
            round: 1,
            marketeerId: marketeer.id,
            good: Good.Burger,
            turns: 2,
            cell: { x: 0, y: 0 }
        })
        player.cash = 5
        expect(paydayProblem(state, player, [marketeer.id])).toBeDefined()
        expect(paydayProblem(state, player, [cook.id])).toBeUndefined()
        player.cash = 0
        expect(paydayProblem(state, player, [cook.id])).toBeDefined()
        expect(paydayProblem(state, player, [cook.id, marketeer.id])).toBeUndefined()

        // A campaign that never ends keeps its marketeer only while no salary is saved by
        // letting them go.
        const [campaign] = state.campaigns
        campaign.turns = undefined
        expect(paydayProblem(state, player, [cook.id, marketeer.id])).toBeUndefined()
        player.milestones.push(MilestoneId.FirstBillboard)
        expect(paydayProblem(state, player, [cook.id, marketeer.id])).toBe(
            'A marketeer on a permanent campaign who draws no salary cannot be let go'
        )
    })
})
