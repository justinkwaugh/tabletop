import { describe, expect, it } from 'vitest'
import { EmployeeType } from '../components/employees.js'
import { DRINKS, FOODS } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { GameLength, rulesOf } from '../definition/gameConfig.js'
import { goods, opening } from '../testing/position.js'
import { Board } from './board.js'
import { capacityOf, capacityPossible } from './capacity.js'
import type { Employee } from './playerState.js'

const FULL = rulesOf({})
const PLAIN = rulesOf({ game: GameLength.Introductory })

function chain() {
    const state = opening()
    const [first] = state.turnManager.turnOrder
    return { state, board: new Board(state), player: state.getPlayerState(first) }
}

let hired = 0

function hire(...types: EmployeeType[]): Employee[] {
    return types.map((type) => ({ id: `hired-${hired++}`, type }))
}

describe('what a chain can bring in', () => {
    it('is sure of what its cooks make', () => {
        const { state, board, player } = chain()
        const working = [EmployeeType.BurgerCook, EmployeeType.BurgerChef, EmployeeType.PizzaCook]
        expect(capacityOf(state, board, player, working, FULL)).toEqual({
            sure: goods({ burger: 11, pizza: 3 }),
            choices: [],
            trips: goods({})
        })
    })

    it('leaves the food of the kitchen trainees to be chosen, counted once between them', () => {
        const { state, board, player } = chain()
        const working = [EmployeeType.KitchenTrainee, EmployeeType.KitchenTrainee]
        expect(capacityOf(state, board, player, working, FULL)).toEqual({
            sure: goods({}),
            choices: [{ goods: FOODS, amount: 2 }],
            trips: goods({})
        })
    })

    it('leaves the drinks of an errand boy to be chosen, one more where the milestone is had', () => {
        const { state, board, player } = chain()
        const working = [EmployeeType.ErrandBoy, EmployeeType.KitchenTrainee]
        expect(capacityOf(state, board, player, working, PLAIN).choices).toEqual([
            { goods: DRINKS, amount: 1 },
            { goods: FOODS, amount: 1 }
        ])
        expect(capacityOf(state, board, player, working, FULL).choices).toEqual([
            { goods: DRINKS, amount: 2 },
            { goods: FOODS, amount: 1 }
        ])
        state.milestonesClosed.push(MilestoneId.FirstErrandBoy)
        expect(capacityOf(state, board, player, working, FULL).choices).toEqual([
            { goods: DRINKS, amount: 1 },
            { goods: FOODS, amount: 1 }
        ])
    })

    it('gives a road buyer the most sources of each drink that one route passes', () => {
        const { state, board, player } = chain()
        const working = [EmployeeType.CartOperator]
        expect(capacityOf(state, board, player, working, PLAIN)).toEqual({
            sure: goods({}),
            choices: [],
            trips: goods({ soda: 4, beer: 2 })
        })
        expect(capacityOf(state, board, player, working, FULL).trips).toEqual(
            goods({ soda: 4, lemonade: 2, beer: 2 })
        )
    })

    it('adds the milestones a chain holds to every buyer', () => {
        const { state, board, player } = chain()
        const working = [EmployeeType.TruckDriver, EmployeeType.TruckDriver]
        const plain = capacityOf(state, board, player, working, FULL).trips
        expect(plain).toEqual(goods({ soda: 12, lemonade: 6, beer: 6 }))
        player.milestones.push(MilestoneId.FirstErrandBoy)
        expect(capacityOf(state, board, player, working, FULL).trips).toEqual(
            goods({ soda: 16, lemonade: 8, beer: 8 })
        )
        player.milestones.push(MilestoneId.FirstCartOperator)
        const further = capacityOf(state, board, player, working, FULL).trips
        expect(further.beer).toBe(16)
    })

    it('brings in nothing by road or air before a restaurant is open', () => {
        const { state, board, player } = chain()
        for (const restaurant of state.restaurantsOf(player.playerId)) restaurant.open = false
        const working = [EmployeeType.TruckDriver, EmployeeType.ZeppelinPilot]
        expect(capacityOf(state, board, player, working, FULL).trips).toEqual(goods({}))
    })
})

describe('what a chain could bring in while the structures are face down', () => {
    it('puts the cards that bring in the most of each good in the slots there are', () => {
        const { state, board, player } = chain()
        player.employees = hire(
            EmployeeType.BurgerChef,
            EmployeeType.BurgerCook,
            EmployeeType.BurgerCook,
            EmployeeType.KitchenTrainee,
            EmployeeType.PizzaCook
        )
        expect(state.ceoSlotsOf(player)).toBe(3)
        expect(capacityPossible(state, board, player, FULL)).toEqual(
            goods({ burger: 14, pizza: 4 })
        )
    })

    it('counts the slots its managers would open', () => {
        const { state, board, player } = chain()
        player.employees = hire(
            EmployeeType.ManagementTrainee,
            EmployeeType.BurgerCook,
            EmployeeType.BurgerCook,
            EmployeeType.BurgerCook,
            EmployeeType.BurgerCook
        )
        expect(capacityPossible(state, board, player, FULL).burger).toBe(12)
    })

    it('counts a milestone that playing a buyer would bring', () => {
        const { state, board, player } = chain()
        player.employees = hire(EmployeeType.ErrandBoy, EmployeeType.CartOperator)
        expect(capacityPossible(state, board, player, PLAIN)).toEqual(
            goods({ soda: 5, lemonade: 1, beer: 3 })
        )
        expect(capacityPossible(state, board, player, FULL)).toEqual(
            goods({ soda: 8, lemonade: 5, beer: 5 })
        )
    })

    it('is nothing for a chain with only managers and marketeers to play', () => {
        const { state, board, player } = chain()
        player.employees = hire(EmployeeType.ManagementTrainee, EmployeeType.MarketingTrainee)
        expect(capacityPossible(state, board, player, FULL)).toEqual(goods({}))
    })
})
