import { describe, expect, it } from 'vitest'
import { Decision } from '@tabletop/wabash-cannonball'
import { decisionLabel } from './decisions.js'

describe('a Decision’s accessible name', () => {
    it('names the Decision and the box its marker stands on, counted from 1, of the boxes before End', () => {
        expect(
            decisionLabel({ decision: Decision.Capitalization, marker: 0, end: 3, available: true })
        ).toBe('Capitalization, 1 of 3')
        expect(
            decisionLabel({ decision: Decision.Expansion, marker: 2, end: 5, available: true })
        ).toBe('Expansion, 3 of 5')
    })

    it('names the last box before End as its place', () => {
        expect(
            decisionLabel({ decision: Decision.Development, marker: 3, end: 4, available: true })
        ).toBe('Development, 4 of 4')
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
