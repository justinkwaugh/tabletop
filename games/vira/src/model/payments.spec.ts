import { describe, expect, it } from 'vitest'
import { SuitCategory } from '../components/cards.js'
import { Contract, definitionOf } from '../components/contracts.js'
import {
    isOutcomeSettled,
    Outcome,
    outcomeOf,
    poolShares,
    settle,
    surrenderOutcome
} from './payments.js'

const begar = definitionOf(Contract.Begar)
const solo9 = definitionOf(Contract.Solo9)
const petite = definitionOf(Contract.SoloPetiteMisar)

describe('the outcome', () => {
    it('is won at the number of tricks bid or more', () => {
        expect(outcomeOf(begar, 6)).toBe(Outcome.Won)
        expect(outcomeOf(begar, 10)).toBe(Outcome.Won)
    })

    it('is a simple loss one trick short and codille two or more short', () => {
        expect(outcomeOf(begar, 5)).toBe(Outcome.Simple)
        expect(outcomeOf(begar, 4)).toBe(Outcome.Codille)
    })

    it('in misär is a simple loss at one trick and codille at two', () => {
        expect(outcomeOf(petite, 0)).toBe(Outcome.Won)
        expect(outcomeOf(petite, 1)).toBe(Outcome.Simple)
        expect(outcomeOf(petite, 2)).toBe(Outcome.Codille)
    })
})

describe('when the outcome is settled', () => {
    it('once the declarer has enough tricks', () => {
        expect(isOutcomeSettled(begar, 6, 4)).toBe(true)
        expect(isOutcomeSettled(begar, 5, 4)).toBe(false)
    })

    it('once the declarer can no longer avoid a codille', () => {
        expect(isOutcomeSettled(begar, 1, 3)).toBe(true)
        expect(isOutcomeSettled(begar, 2, 3)).toBe(false)
    })

    it('in misär only at a second trick or the end', () => {
        expect(isOutcomeSettled(petite, 1, 5)).toBe(false)
        expect(isOutcomeSettled(petite, 2, 5)).toBe(true)
        expect(isOutcomeSettled(petite, 0, 0)).toBe(true)
    })
})

describe('settlement', () => {
    it('pays a winner betar from the pool and pinnar by the trumps', () => {
        expect(settle(solo9, Outcome.Won, SuitCategory.Preference, false)).toEqual({
            outcome: Outcome.Won,
            poolBetar: 1,
            pinnarPerOpponent: 8
        })
    })

    it('charges the same pinnar for a simple loss and a codille, and doubles the betar', () => {
        expect(settle(solo9, Outcome.Simple, SuitCategory.Common, false)).toMatchObject({
            poolBetar: -1,
            pinnarPerOpponent: -2
        })
        expect(settle(solo9, Outcome.Codille, SuitCategory.Common, false)).toMatchObject({
            poolBetar: -2,
            pinnarPerOpponent: -2
        })
    })

    it('after omköp, pays nothing from the pool for a win and 3 or 5 betar for a loss', () => {
        expect(settle(begar, Outcome.Won, SuitCategory.Preference, true).poolBetar).toBe(0)
        expect(settle(begar, Outcome.Simple, SuitCategory.Common, true).poolBetar).toBe(-3)
        expect(settle(begar, Outcome.Codille, SuitCategory.Common, true).poolBetar).toBe(-5)
    })

    it('surrenders a solo as codille and an exchanged contract as a simple loss', () => {
        expect(surrenderOutcome(solo9)).toBe(Outcome.Codille)
        expect(surrenderOutcome(petite)).toBe(Outcome.Codille)
        expect(surrenderOutcome(begar)).toBe(Outcome.Simple)
        expect(surrenderOutcome(definitionOf(Contract.Vira))).toBe(Outcome.Simple)
    })
})

describe('sharing the pool', () => {
    function share(poolBetar: number, a: number, b: number, c: number) {
        return poolShares(poolBetar, [
            { playerId: 'a', balance: a },
            { playerId: 'b', balance: b },
            { playerId: 'c', balance: c }
        ])
    }

    it('gives a third each and the odd pinnar to the lowest balance', () => {
        // 4 betar are 32 pinnar: 10 each and 2 over.
        expect(share(4, 10, -30, -12)).toEqual({ a: 10, b: 12, c: 10 })
        // 5 betar are 40 pinnar: 13 each and 1 over.
        expect(share(5, 10, -30, -12)).toEqual({ a: 13, b: 14, c: 13 })
    })

    it('splits two odd pinnar between the two lowest when both would lift the last', () => {
        expect(share(4, 10, -13, -12)).toEqual({ a: 10, b: 11, c: 11 })
    })

    it('gives both odd pinnar to the last when that only draws level', () => {
        expect(share(4, 10, -14, -12)).toEqual({ a: 10, b: 12, c: 10 })
    })

    it('gives one odd pinne to the leader when two tie for last', () => {
        expect(share(5, -5, 9, -5)).toEqual({ a: 13, b: 14, c: 13 })
    })

    it('shares nothing from an empty pool', () => {
        expect(share(0, 3, -3, 0)).toEqual({ a: 0, b: 0, c: 0 })
    })
})
