import { describe, expect, it } from 'vitest'
import { Decision } from '@tabletop/wabash-cannonball'
import { decisionLabel } from './decisions.js'

describe('a Decision’s accessible name', () => {
    it('names the Decision and how many of its times before End it has been taken', () => {
        expect(
            decisionLabel({ decision: Decision.Capitalization, marker: 0, end: 3, available: true })
        ).toBe('Capitalization, 0 of 3')
        expect(
            decisionLabel({ decision: Decision.Expansion, marker: 2, end: 5, available: true })
        ).toBe('Expansion, 2 of 5')
    })

    it('names a Decision one short of End by its count', () => {
        expect(
            decisionLabel({ decision: Decision.Development, marker: 3, end: 4, available: true })
        ).toBe('Development, 3 of 4')
    })

    it('says at End for a marker already there', () => {
        expect(
            decisionLabel({
                decision: Decision.Capitalization,
                marker: 3,
                end: 3,
                available: false
            })
        ).toBe('Capitalization, at End')
    })
})
