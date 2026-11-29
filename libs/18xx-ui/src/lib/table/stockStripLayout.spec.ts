import { describe, expect, it } from 'vitest'
import { stockStripLayout } from './stockStripLayout.js'

// 1860's five stock round choices: Buy, Sell, Start, Exchange, Privates.
const fiveChoices = { count: 5, labelsWidth: 231, turnActionWidth: 96, preferredPadding: 22 }

describe('stockStripLayout', () => {
    it('centres the choices with their preferred padding when there is room', () => {
        expect(stockStripLayout({ ...fiveChoices, stripWidth: 900 })).toEqual({
            arrangement: 'centred',
            padding: 22
        })
    })

    it('moves the choices beside the turn action when they cannot stay centred', () => {
        const layout = stockStripLayout({ ...fiveChoices, stripWidth: 474 })
        expect(layout.arrangement).toBe('beside')
        // Every choice and the turn action fit on the line.
        expect(231 + 2 * 5 * layout.padding + 4 + 96).toBeLessThanOrEqual(474)
    })

    it('stacks the choices above the turn action when they cannot fit beside it', () => {
        const layout = stockStripLayout({ ...fiveChoices, stripWidth: 300 })
        expect(layout.arrangement).toBe('stacked')
        expect(231 + 2 * 5 * layout.padding + 4).toBeLessThanOrEqual(300)
    })

    it('keeps the smallest padding when even a row of its own is too narrow', () => {
        expect(stockStripLayout({ ...fiveChoices, stripWidth: 200 })).toEqual({
            arrangement: 'stacked',
            padding: 4
        })
    })
})
