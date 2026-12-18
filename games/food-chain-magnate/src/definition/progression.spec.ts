import { describe, expect, it } from 'vitest'
import { Module } from '../components/modules.js'
import { openReserve } from '../model/bank.js'
import { opening } from '../testing/position.js'
import { rulesOf } from './gameConfig.js'
import { FoodChainProgression } from './progression.js'

const progression = new FoodChainProgression()

describe('how far the game has come', () => {
    it('is the first bank paid out for the first half', () => {
        const state = opening(3)
        state.bank = 75

        expect(progression.progress(state).fraction).toBe(0.25)
    })

    it('is the money of the reserve cards paid out for the second half', () => {
        const state = opening(3)
        state.bank = 0
        state.players.forEach((player, index) => (player.reserve = [100, 300, 300][index]))
        openReserve(state, rulesOf({}))
        state.bank = 350

        expect(progression.progress(state).fraction).toBe(0.75)
    })

    it('counts what price cards add to the bank, not the prices on them', () => {
        const config = { [Module.ReservePrices]: true }
        const state = opening(3, config)
        state.bank = 0
        state.players.forEach((player, index) => (player.reserve = [20, 5, 5][index]))
        openReserve(state, rulesOf(config))

        expect(progression.progress(state).fraction).toBe(0.5)
        state.bank = 450
        expect(progression.progress(state).fraction).toBe(0.625)
    })
})
