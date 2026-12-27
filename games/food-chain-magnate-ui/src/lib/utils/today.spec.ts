import { describe, expect, it } from 'vitest'
import {
    Board,
    EmployeeType,
    FOODS,
    MachineState,
    draftLowersPrices,
    draftPrice,
    rulesOf,
    unitPrice
} from '@tabletop/food-chain-magnate'
import { goods, opening, staff } from '@tabletop/food-chain-magnate/testing'
import { capacityToday, priceNotes, workdayOf } from './today.js'

function table() {
    const state = opening(3)
    const [first, second, third] = state.turnManager.turnOrder
    state.activePlayerIds = [second]
    return { state, first, second, third }
}

describe('where a chain stands in the working day', () => {
    it('has worked, is at work, or has its turn ahead, by the order of business', () => {
        const { state, first, second, third } = table()
        expect(workdayOf(state, first)).toBe('done')
        expect(workdayOf(state, second)).toBe('now')
        expect(workdayOf(state, third)).toBe('ahead')
    })

    it('has everything ahead while the order of business is chosen', () => {
        const { state, first } = table()
        state.machineState = MachineState.OrderOfBusiness
        expect(workdayOf(state, first)).toBe('ahead')
    })

    it('has no working day in the other phases', () => {
        const { state, second } = table()
        state.machineState = MachineState.Dinnertime
        expect(workdayOf(state, second)).toBeUndefined()
    })
})

describe('what moves a price', () => {
    it('is nothing for a chain with no pricing staff', () => {
        const { state, first } = table()
        expect(priceNotes(state.getPlayerState(first).workers(), false)).toEqual([])
    })

    it('sums the staff of one kind and names each kind', () => {
        const { state, first } = table()
        staff(
            state,
            first,
            EmployeeType.PricingManager,
            EmployeeType.PricingManager,
            EmployeeType.DiscountManager,
            EmployeeType.LuxuriesManager
        )
        expect(priceNotes(state.getPlayerState(first).workers(), false)).toEqual([
            { label: 'pricing', amount: -2 },
            { label: 'discount', amount: -3 },
            { label: 'luxury', amount: 10 }
        ])
    })

    it('counts a pricing manager twice on the night shift, as the price does', () => {
        const { state, first } = table()
        const player = state.getPlayerState(first)
        staff(state, first, EmployeeType.PricingManager, EmployeeType.NightShiftManager)
        const notes = priceNotes(player.workers(), false)

        expect(notes).toEqual([{ label: 'pricing', amount: -2 }])
        expect(state.basePrice() + notes[0].amount).toBe(unitPrice(state, player))
    })

    it('leaves out pricing staff on the beach', () => {
        const { state, first } = table()
        const player = state.getPlayerState(first)
        staff(state, first, EmployeeType.LuxuriesManager)
        player.working = []
        expect(priceNotes(player.workers(), false)).toEqual([])
    })

    it('adds the lower-prices milestone', () => {
        expect(priceNotes([], true)).toEqual([{ label: 'milestone', amount: -1 }])
    })

    it('adds up to the price of a face-down chart that takes the lower-prices milestone', () => {
        const { state, first } = table()
        const player = state.getPlayerState(first)
        staff(state, first, EmployeeType.PricingManager)
        const workers = player.workers()
        const lowered = draftLowersPrices(state, player, workers, rulesOf({}))
        const notes = priceNotes(workers, lowered)

        expect(notes).toEqual([
            { label: 'pricing', amount: -1 },
            { label: 'milestone', amount: -1 }
        ])
        const total = notes.reduce((sum, note) => sum + note.amount, state.basePrice())
        expect(total).toBe(draftPrice(state, player, player.working, rulesOf({})))
    })
})

describe('what a chain can still bring in today', () => {
    it('counts those still to act', () => {
        const { state, second } = table()
        const [cook] = staff(state, second, EmployeeType.BurgerCook, EmployeeType.KitchenTrainee)
        const board = new Board(state)
        const player = state.getPlayerState(second)
        expect(capacityToday(state, board, player, 'ahead', rulesOf({}))).toEqual({
            sure: goods({ burger: 3 }),
            choices: [{ goods: FOODS, amount: 1 }],
            trips: goods({})
        })
        state.workTurn().acted.push(cook.id)
        expect(capacityToday(state, board, player, 'now', rulesOf({})).sure).toEqual(goods({}))
        expect(capacityToday(state, board, player, 'done', rulesOf({})).choices).toEqual([])
    })
})
