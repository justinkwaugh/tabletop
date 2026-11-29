import { describe, expect, it } from 'vitest'
import { stockStripLayout } from './stockStripLayout.js'

// 1860's five stock round choices: Buy, Sell, Start, Exchange, Privates.
const fiveChoices = { count: 5, labelsWidth: 231, turnActionWidth: 96, preferredPadding: 22 }
const choicesWidth = (padding: number) =>
    fiveChoices.labelsWidth + 2 * fiveChoices.count * padding + 4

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
        expect(choicesWidth(layout.padding) + fiveChoices.turnActionWidth).toBeLessThanOrEqual(474)
    })

    it('stacks the choices above the turn action when they cannot fit beside it', () => {
        const layout = stockStripLayout({ ...fiveChoices, stripWidth: 300 })
        expect(layout.arrangement).toBe('stacked')
        expect(choicesWidth(layout.padding)).toBeLessThanOrEqual(300)
    })

    it('keeps the choices on one row when there is no turn action to stack above', () => {
        expect(
            stockStripLayout({ ...fiveChoices, turnActionWidth: 0, stripWidth: 260 }).arrangement
        ).not.toBe('stacked')
    })

    it('keeps the smallest padding when even a row of its own is too narrow', () => {
        expect(stockStripLayout({ ...fiveChoices, stripWidth: 200 })).toEqual({
            arrangement: 'stacked',
            padding: 4
        })
    })
})
