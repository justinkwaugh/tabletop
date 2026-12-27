import { describe, expect, it } from 'vitest'
import {
    EmployeeType,
    WorkStep,
    type HydratedFoodChainGameState
} from '@tabletop/food-chain-magnate'
import { opening, staff } from '@tabletop/food-chain-magnate/testing'
import { hasManualStagedSelection } from '@tabletop/frontend-components'
import { WorkStageOrder, selected } from '../model/selection.js'
import { openWork, restagedWork, stepWithWork } from './workDay.js'

function atWork(...types: EmployeeType[]) {
    const state = opening(3)
    const playerId = state.activePlayerIds[0]
    const employees = staff(state, playerId, ...types)
    return { state, employees, player: state.getPlayerState(playerId), turn: state.workTurn() }
}

function restaged(
    position: ReturnType<typeof atWork>,
    step: WorkStep,
    subject?: string
): ReturnType<typeof restagedWork> {
    const { state, player, turn } = position
    return restagedWork(state, player, turn, { step, subject })
}

function held(state: HydratedFoodChainGameState): WorkStep | undefined {
    const playerId = state.activePlayerIds[0]
    return stepWithWork(state, state.getPlayerState(playerId), state.workTurn())
}

describe('where an undone action of the working day leaves the table', () => {
    it('shows the first step with work left when nothing is chosen', () => {
        expect(held(atWork(EmployeeType.CartOperator).state)).toBe(WorkStep.Recruit)
    })

    it('keeps a later step on screen with the buyer who was sent chosen again', () => {
        const position = atWork(EmployeeType.CartOperator, EmployeeType.CartOperator)
        const [first] = position.employees
        const work = restaged(position, WorkStep.Supplies, first.id)
        expect(selected(work, 'step')).toBe(WorkStep.Supplies)
        expect(selected(work, 'subject')).toBe(first.id)
    })

    it('stages nothing for a step the table shows anyway', () => {
        const position = atWork(EmployeeType.CartOperator)
        const work = restaged(position, WorkStep.Recruit)
        expect(work).toEqual({})
        expect(hasManualStagedSelection(work, WorkStageOrder)).toBe(false)
    })

    it('leaves a marketeer who is alone to be chosen for the player', () => {
        const alone = atWork(EmployeeType.MarketingTrainee)
        const one = restaged(alone, WorkStep.Marketing, alone.employees[0].id)
        expect(selected(one, 'step')).toBe(WorkStep.Marketing)
        expect(selected(one, 'subject')).toBeUndefined()

        const pair = atWork(EmployeeType.MarketingTrainee, EmployeeType.MarketingTrainee)
        const two = restaged(pair, WorkStep.Marketing, pair.employees[1].id)
        expect(selected(two, 'subject')).toBe(pair.employees[1].id)
    })

    it('stages nothing for a step the turn has passed', () => {
        const position = atWork(EmployeeType.CartOperator, EmployeeType.CartOperator)
        position.turn.step = WorkStep.Houses
        expect(restaged(position, WorkStep.Supplies, position.employees[0].id)).toEqual({})
    })
})

describe('a coffee shop the last training of the day brings', () => {
    function afterLastTraining() {
        const position = atWork(EmployeeType.CartOperator)
        position.turn.step = WorkStep.Train
        position.turn.coffeeShopsDue = { ranged: 0, anywhere: 1 }
        return position
    }

    it('keeps the Train step on screen until it is placed', () => {
        const { state, player, turn } = afterLastTraining()
        expect(openWork(state, player, turn, WorkStep.Train)).toBe(1)
        expect(held(state)).toBe(WorkStep.Train)

        turn.coffeeShopsDue = { ranged: 0, anywhere: 0 }
        expect(held(state)).toBe(WorkStep.Supplies)
    })

    it('does not hold the day up when it fits nowhere', () => {
        const position = afterLastTraining()
        position.state.restaurants = []
        position.state.coffeeShops = []
        position.turn.coffeeShopsDue = { ranged: 1, anywhere: 0 }
        expect(held(position.state)).toBe(WorkStep.Supplies)
    })
})
