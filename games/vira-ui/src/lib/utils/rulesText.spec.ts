import { describe, expect, it } from 'vitest'
import { Contracts } from '@tabletop/vira'
import { poolRows, rulesSections } from './rulesText.js'

describe('the rules reminder', () => {
    it('gives every contract its pool rates, in the first row or as an exception to it', () => {
        const [usual, ...exceptions] = poolRows({ tringel: true })
        for (const definition of Contracts) {
            const own = exceptions.filter(({ contracts }) =>
                contracts.includes(definition.contract)
            )
            expect(own.length).toBeLessThanOrEqual(1)
            const row = own[0] ?? usual
            expect(row?.first).toEqual(definition.pool)
            // A contract without a second exchange has no rates to disagree with the first row's.
            if (own.length > 0 || definition.secondExchangePool) {
                expect(row?.second).toEqual(definition.secondExchangePool)
            }
        }
    })

    it('lists as exceptions only contracts that pay otherwise', () => {
        const [usual, ...exceptions] = poolRows({ tringel: true })
        for (const { first, second } of exceptions) {
            expect({ first, second }).not.toEqual({ first: usual?.first, second: usual?.second })
        }
    })

    it('leaves out tringel in a game without it', () => {
        expect(poolRows({ tringel: false }).map((row) => row.label)).not.toContain('Tringel 9')
        const text = JSON.stringify(rulesSections({ tringel: false, totalDeals: 6 }))
        expect(text).not.toMatch(/tringel/i)
        expect(text).toContain('after 6 deals')
    })
})
