import { describe, expect, it } from 'vitest'
import { Decision } from '@tabletop/wabash-cannonball'
import { decisionStep } from './decisions.js'

describe('a Decision button’s place on its track', () => {
    it('reads the box its marker stands on, counted from 1, of the boxes before End', () => {
        expect(
            decisionStep({ decision: Decision.Capitalization, marker: 0, end: 3, available: true })
        ).toBe('1 of 3')
        expect(
            decisionStep({ decision: Decision.Expansion, marker: 2, end: 5, available: true })
        ).toBe('3 of 5')
    })

    it('reads the last box before End as its place, with no arrow', () => {
        expect(
            decisionStep({ decision: Decision.Development, marker: 3, end: 4, available: true })
        ).toBe('4 of 4')
    })

    it('reads At End for a marker already there', () => {
        expect(
            decisionStep({ decision: Decision.Capitalization, marker: 3, end: 3, available: false })
        ).toBe('At End')
    })
})
