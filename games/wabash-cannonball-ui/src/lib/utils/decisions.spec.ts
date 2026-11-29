import { describe, expect, it } from 'vitest'
import { Decision } from '@tabletop/wabash-cannonball'
import { decisionStep } from './decisions.js'

describe('a Decision button’s step', () => {
    it('reads where the marker would go', () => {
        expect(
            decisionStep({ decision: Decision.Expansion, marker: 2, end: 5, available: true })
        ).toBe('→ 3 of 5')
    })

    it('reads End when the marker would reach it', () => {
        expect(
            decisionStep({ decision: Decision.Development, marker: 3, end: 4, available: true })
        ).toBe('→ End')
    })

    it('reads At End for a marker already there', () => {
        expect(
            decisionStep({ decision: Decision.Capitalization, marker: 3, end: 3, available: false })
        ).toBe('At End')
    })
})
