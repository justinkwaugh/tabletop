import { describe, expect, it } from 'vitest'
import { FRAMED_STONES, STACK_STEP, labelFontSize, viewFor } from './geometry.js'
import { pieceTop } from './stackLayout.js'

describe('the board frame', () => {
    const view = viewFor(6, false, 0, true)
    const farRow = view.center({ col: 2, row: 5 }).y
    const top = (stones: number, stance: 'flat' | 'capstone') =>
        pieceTop(view, farRow, (stones - 1) * STACK_STEP, stance)

    it('keeps room for a framed stack with a capstone on the far row', () => {
        expect(view.raiseFor([top(FRAMED_STONES + 1, 'capstone')])).toBe(0)
    })

    it('rises over a taller stack on the far row, as far as it stands out', () => {
        const tall = top(12, 'flat')
        const raise = view.raiseFor([tall])
        expect(raise).toBeGreaterThan(0)
        expect(view.raised(raise).y).toBeLessThan(tall)
        expect(view.raised(raise).height).toBe(view.frame.height + raise)
    })

    it('stays put with nothing standing out, and rises over a point above it', () => {
        expect(view.raiseFor([])).toBe(0)
        expect(view.raiseFor([view.frame.y - 40])).toBeGreaterThan(40)
    })
})

describe('coordinate labels', () => {
    it('grow on the board as it is shown smaller, within their range', () => {
        expect(labelFontSize(1)).toBe(16)
        expect(labelFontSize(0.5)).toBe(22)
        expect(labelFontSize(0.1)).toBe(30)
    })
})
