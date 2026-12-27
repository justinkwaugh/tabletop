import { describe, expect, it } from 'vitest'
import { EmployeeType, Module } from '@tabletop/food-chain-magnate'
import { opening, staff } from '@tabletop/food-chain-magnate/testing'
import { hireOffers, mayHire } from './hiring.js'

const ONE_PER_CHAIN = [EmployeeType.KimchiMaster, EmployeeType.NightShiftManager]

function offersTo(...held: EmployeeType[]) {
    const state = opening(4, { [Module.Kimchi]: true, [Module.NightShift]: true })
    const playerId = state.activePlayerIds[0]
    staff(state, playerId, ...held)
    const offers = hireOffers(state, state.getPlayerState(playerId), state.workTurn())
    return (type: EmployeeType) => {
        const offer = offers.find((candidate) => candidate.type === type)
        if (!offer) throw new Error(`${type} is not on offer`)
        return offer
    }
}

describe('the cards on offer in the Hire step', () => {
    it.each(ONE_PER_CHAIN)('offers a %s to a chain without one', (type) => {
        expect(mayHire(offersTo()(type))).toBe(true)
    })

    it.each(ONE_PER_CHAIN)('offers no second %s while the supply has more', (type) => {
        const offer = offersTo(type)(type)
        expect(offer.stock).toBeGreaterThan(0)
        expect(offer.limitReached).toBe(true)
        expect(mayHire(offer)).toBe(false)
    })

    it('offers any number of a card with no limit', () => {
        const offer = offersTo(EmployeeType.Waitress)(EmployeeType.Waitress)
        expect(mayHire(offer)).toBe(true)
    })

    it.each([
        { stars: true, offered: true },
        { stars: false, offered: false }
    ])('lends a waitress from an empty deck: $offered with movie stars $stars', (game) => {
        const state = opening(4, { [Module.MovieStars]: game.stars })
        const playerId = state.activePlayerIds[0]
        staff(state, playerId, EmployeeType.Trainer)
        state.supply[EmployeeType.Waitress] = 0
        const offer = hireOffers(state, state.getPlayerState(playerId), state.workTurn()).find(
            (candidate) => candidate.type === EmployeeType.Waitress
        )
        expect(offer?.borrowed).toBe(game.offered)
    })
})
